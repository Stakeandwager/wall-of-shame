-- WOS — Migration 0001: foundation schema
--
-- Hard rules enforced here, in the database, so no application bug can bypass them:
--   * Revisions and audit history are append-only (no UPDATE; no DELETE except demonstration purge).
--   * An attribution's status can only change when tied to a new editorial review by a named editor.
--   * An incident can only be published when tied to an editorial review by a named editor.
--   * Every casualty figure must cite an evidence source and explain its uncertainty.
--   * Demonstration records carry is_demonstration = true and separate identifiers (WOS-DEMO-...).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------
CREATE TYPE editor_role AS ENUM ('editor', 'senior_editor', 'admin');
CREATE TYPE actor_type AS ENUM (
  'individual', 'armed_group', 'government', 'state_institution',
  'corporation', 'other_organisation', 'unknown'
);
CREATE TYPE attribution_status AS ENUM ('established', 'alleged', 'disputed', 'unresolved', 'rejected');
CREATE TYPE date_precision AS ENUM ('day', 'month', 'year', 'decade', 'century', 'approximate', 'unknown');
CREATE TYPE publication_status AS ENUM ('draft', 'published', 'withdrawn');
CREATE TYPE review_status AS ENUM ('pending', 'accepted', 'rejected');
CREATE TYPE casualty_kind AS ENUM ('confirmed', 'estimated', 'reported', 'disputed');
CREATE TYPE source_type AS ENUM (
  'news_report', 'official_report', 'court_judgment', 'inquiry_finding', 'ngo_report',
  'academic', 'eyewitness', 'archive', 'other'
);
CREATE TYPE source_relationship_type AS ENUM ('republishes', 'same_original', 'cites');
CREATE TYPE incident_relationship_type AS ENUM ('duplicate_of', 'part_of', 'related');
CREATE TYPE submission_kind AS ENUM ('new_incident', 'additional_information', 'correction');
CREATE TYPE submission_status AS ENUM (
  'received', 'awaiting_review', 'under_review', 'more_information_requested',
  'accepted', 'rejected_or_withdrawn'
);
CREATE TYPE review_decision AS ENUM (
  'start_review', 'request_more_information', 'accept', 'reject',
  'set_attribution_status', 'publish_incident', 'withdraw_incident', 'accept_source', 'reject_source',
  'record_casualty_figure', 'create_attribution', 'edit_incident'
);

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
CREATE FUNCTION wos_touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- Append-only guard. Rows may never be updated. Rows may only be deleted when they are
-- demonstration rows AND the session has explicitly enabled the demonstration purge.
CREATE FUNCTION wos_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'WOS: % is append-only; rows cannot be updated', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_demonstration AND current_setting('wos.demo_purge', true) = 'on' THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'WOS: % is append-only; rows cannot be deleted', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- ---------------------------------------------------------------------------
-- Reference data: cause categories (taxonomy, not incident data)
-- ---------------------------------------------------------------------------
CREATE TABLE causes (
  slug        text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]+$'),
  name        text NOT NULL UNIQUE,
  description text NOT NULL,
  sort_order  int  NOT NULL
);

INSERT INTO causes (slug, name, description, sort_order) VALUES
  ('war-and-conflict', 'War and Conflict', 'Deaths resulting from armed conflict between states or organised armed groups.', 1),
  ('terrorism', 'Terrorism', 'Deaths from attacks that the evidence shows were intended to intimidate a population or coerce a government for political, religious or ideological ends. Not every killing is terrorism.', 2),
  ('homicide', 'Homicide', 'Unlawful killings of one person by another, outside armed conflict.', 3),
  ('state-violence', 'State Violence', 'Deaths caused by state agents or institutions, including in custody, during protests or through executions.', 4),
  ('industrial-incidents-and-disasters', 'Industrial Incidents and Disasters', 'Deaths from workplace, industrial, transport and infrastructure failures.', 5),
  ('disease-and-epidemics', 'Disease and Epidemics', 'Deaths from disease outbreaks, epidemics and pandemics.', 6),
  ('environmental-causes', 'Environmental Causes', 'Deaths from pollution, contamination and environmental degradation.', 7),
  ('natural-disasters', 'Natural Disasters', 'Deaths from earthquakes, floods, storms, droughts and other natural hazards.', 8),
  ('other-and-unknown', 'Other and Unknown Causes', 'Deaths whose cause does not fit another category or is not yet known.', 9);

-- ---------------------------------------------------------------------------
-- Editors
-- ---------------------------------------------------------------------------
CREATE TABLE editors (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            citext NOT NULL UNIQUE,
  display_name     text NOT NULL CHECK (length(trim(display_name)) > 0),
  role             editor_role NOT NULL DEFAULT 'editor',
  active           boolean NOT NULL DEFAULT true,
  is_demonstration boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Incidents
-- ---------------------------------------------------------------------------
CREATE SEQUENCE incident_public_seq;
CREATE SEQUENCE incident_demo_seq;

CREATE TABLE incidents (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wos_id                   text NOT NULL UNIQUE,
  title                    text NOT NULL CHECK (length(trim(title)) > 0),
  cause_slug               text NOT NULL REFERENCES causes(slug),
  date_start               date,
  date_end                 date,
  date_precision           date_precision NOT NULL DEFAULT 'unknown',
  date_reported            date,
  country_code             char(2) CHECK (country_code ~ '^[A-Z]{2}$'),
  location                 text,
  description              text NOT NULL DEFAULT '',
  casualty_uncertainty     text NOT NULL DEFAULT '',
  editorial_notes          text NOT NULL DEFAULT '',
  publication_status       publication_status NOT NULL DEFAULT 'draft',
  published_at             timestamptz,
  published_by_review_id   uuid,
  is_demonstration         boolean NOT NULL DEFAULT false,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  -- The Daily Register covers incidents that occurred on or after 1 January 2027.
  -- A historical incident submitted in 2027 stays historical: this depends on the incident date only.
  register text GENERATED ALWAYS AS (
    CASE WHEN date_start IS NOT NULL AND date_start >= DATE '2027-01-01' THEN 'daily' ELSE 'historical' END
  ) STORED,
  search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(location, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) STORED,
  CHECK (date_end IS NULL OR date_start IS NULL OR date_end >= date_start),
  CHECK ((publication_status = 'published') = (published_at IS NOT NULL AND published_by_review_id IS NOT NULL)
         OR publication_status = 'withdrawn'),
  CHECK (wos_id ~ '^WOS-(I|DEMO-I)-[0-9]{6}$'),
  CHECK (is_demonstration = (wos_id LIKE 'WOS-DEMO-%'))
);
CREATE INDEX incidents_cause_idx ON incidents (cause_slug) WHERE publication_status = 'published';
CREATE INDEX incidents_date_idx ON incidents (date_start);
CREATE INDEX incidents_search_idx ON incidents USING gin (search);
CREATE INDEX incidents_title_trgm_idx ON incidents USING gin (title gin_trgm_ops);
CREATE TRIGGER incidents_touch BEFORE UPDATE ON incidents FOR EACH ROW EXECUTE FUNCTION wos_touch_updated_at();

CREATE FUNCTION wos_assign_incident_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.wos_id IS NULL THEN
    IF NEW.is_demonstration THEN
      NEW.wos_id := 'WOS-DEMO-I-' || lpad(nextval('incident_demo_seq')::text, 6, '0');
    ELSE
      NEW.wos_id := 'WOS-I-' || lpad(nextval('incident_public_seq')::text, 6, '0');
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER incidents_assign_id BEFORE INSERT ON incidents FOR EACH ROW EXECUTE FUNCTION wos_assign_incident_id();

-- Permanent identifiers never change.
CREATE FUNCTION wos_freeze_identifier() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.wos_id IS DISTINCT FROM OLD.wos_id OR NEW.is_demonstration IS DISTINCT FROM OLD.is_demonstration THEN
    RAISE EXCEPTION 'WOS: permanent identifiers and demonstration flags cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER incidents_freeze_id BEFORE UPDATE ON incidents FOR EACH ROW EXECUTE FUNCTION wos_freeze_identifier();

CREATE TABLE incident_relationships (
  incident_id         uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  related_incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  relationship        incident_relationship_type NOT NULL,
  note                text NOT NULL DEFAULT '',
  created_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (incident_id, related_incident_id, relationship),
  CHECK (incident_id <> related_incident_id)
);

-- ---------------------------------------------------------------------------
-- Actors
-- ---------------------------------------------------------------------------
CREATE SEQUENCE actor_public_seq;
CREATE SEQUENCE actor_demo_seq;

CREATE TABLE actors (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wos_id           text NOT NULL UNIQUE,
  name             text NOT NULL CHECK (length(trim(name)) > 0),
  actor_type       actor_type NOT NULL,
  description      text NOT NULL DEFAULT '',
  -- Allegations about living people require heightened review (see docs/editorial-policy.md).
  is_living_person boolean NOT NULL DEFAULT false,
  is_demonstration boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (wos_id ~ '^WOS-(A|DEMO-A)-[0-9]{6}$'),
  CHECK (is_demonstration = (wos_id LIKE 'WOS-DEMO-%')),
  CHECK (is_living_person = false OR actor_type = 'individual')
);
CREATE TRIGGER actors_touch BEFORE UPDATE ON actors FOR EACH ROW EXECUTE FUNCTION wos_touch_updated_at();
CREATE TRIGGER actors_freeze_id BEFORE UPDATE ON actors FOR EACH ROW EXECUTE FUNCTION wos_freeze_identifier();

CREATE FUNCTION wos_assign_actor_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.wos_id IS NULL THEN
    IF NEW.is_demonstration THEN
      NEW.wos_id := 'WOS-DEMO-A-' || lpad(nextval('actor_demo_seq')::text, 6, '0');
    ELSE
      NEW.wos_id := 'WOS-A-' || lpad(nextval('actor_public_seq')::text, 6, '0');
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER actors_assign_id BEFORE INSERT ON actors FOR EACH ROW EXECUTE FUNCTION wos_assign_actor_id();

-- ---------------------------------------------------------------------------
-- Submissions and editorial reviews
-- ---------------------------------------------------------------------------
CREATE TABLE submissions (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference              text NOT NULL UNIQUE DEFAULT ('SUB-' || upper(encode(gen_random_bytes(8), 'hex'))),
  kind                   submission_kind NOT NULL,
  incident_id            uuid REFERENCES incidents(id) ON DELETE RESTRICT,
  status                 submission_status NOT NULL DEFAULT 'received',
  -- What the submitter proposes. Free-form but validated by the application.
  payload                jsonb NOT NULL,
  -- PRIVATE. Never rendered on public pages. Optional: anonymous submissions are allowed.
  submitter_contact      text,
  submitter_is_anonymous boolean NOT NULL DEFAULT true,
  is_demonstration       boolean NOT NULL DEFAULT false,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'new_incident' OR incident_id IS NOT NULL),
  CHECK (submitter_is_anonymous = (submitter_contact IS NULL))
);
CREATE INDEX submissions_status_idx ON submissions (status, created_at);
CREATE TRIGGER submissions_touch BEFORE UPDATE ON submissions FOR EACH ROW EXECUTE FUNCTION wos_touch_updated_at();

-- Allowed submission status transitions. Nothing moves to 'accepted' except from 'under_review',
-- which only an editor can start.
CREATE FUNCTION wos_guard_submission_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status <> 'received' THEN
    RAISE EXCEPTION 'WOS: new submissions must start as received' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'received' AND NEW.status IN ('awaiting_review', 'rejected_or_withdrawn')) OR
      (OLD.status = 'awaiting_review' AND NEW.status IN ('under_review', 'rejected_or_withdrawn')) OR
      (OLD.status = 'under_review' AND NEW.status IN ('more_information_requested', 'accepted', 'rejected_or_withdrawn')) OR
      (OLD.status = 'more_information_requested' AND NEW.status IN ('awaiting_review', 'rejected_or_withdrawn'))
    ) THEN
      RAISE EXCEPTION 'WOS: submission cannot move from % to %', OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER submissions_guard_status BEFORE INSERT OR UPDATE ON submissions
  FOR EACH ROW EXECUTE FUNCTION wos_guard_submission_status();

-- Corrections are submissions of kind 'correction'.
CREATE VIEW correction_requests AS
  SELECT * FROM submissions WHERE kind = 'correction';

CREATE TABLE editorial_reviews (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  editor_id        uuid NOT NULL REFERENCES editors(id),
  submission_id    uuid REFERENCES submissions(id) ON DELETE RESTRICT,
  incident_id      uuid REFERENCES incidents(id) ON DELETE RESTRICT,
  decision         review_decision NOT NULL,
  note             text NOT NULL DEFAULT '',
  is_demonstration boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (submission_id IS NOT NULL OR incident_id IS NOT NULL)
);
CREATE TRIGGER editorial_reviews_append_only BEFORE UPDATE OR DELETE ON editorial_reviews
  FOR EACH ROW EXECUTE FUNCTION wos_append_only();

ALTER TABLE incidents
  ADD CONSTRAINT incidents_published_by_review_fk FOREIGN KEY (published_by_review_id) REFERENCES editorial_reviews(id);

-- Publishing requires a 'publish_incident' review recorded against this incident.
CREATE FUNCTION wos_guard_publication() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r editorial_reviews%ROWTYPE;
BEGIN
  IF NEW.publication_status = 'published'
     AND (TG_OP = 'INSERT' OR OLD.publication_status IS DISTINCT FROM 'published') THEN
    SELECT * INTO r FROM editorial_reviews WHERE id = NEW.published_by_review_id;
    IF NOT FOUND OR r.decision <> 'publish_incident' OR r.incident_id IS DISTINCT FROM NEW.id THEN
      RAISE EXCEPTION 'WOS: an incident can only be published by an editor''s publish_incident review'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.published_by_review_id IS NOT DISTINCT FROM OLD.published_by_review_id THEN
      RAISE EXCEPTION 'WOS: republishing a withdrawn incident requires a new publish_incident review'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER incidents_guard_publication BEFORE INSERT OR UPDATE ON incidents
  FOR EACH ROW EXECUTE FUNCTION wos_guard_publication();

-- ---------------------------------------------------------------------------
-- Evidence sources
-- ---------------------------------------------------------------------------
CREATE TABLE evidence_sources (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id              uuid NOT NULL REFERENCES incidents(id) ON DELETE RESTRICT,
  title                    text NOT NULL CHECK (length(trim(title)) > 0),
  publisher                text NOT NULL DEFAULT '',
  url                      text CHECK (url IS NULL OR url ~ '^https?://'),
  source_type              source_type NOT NULL,
  published_on             date,
  -- An official inquiry finding or court judgment. Set only by an editor.
  is_authoritative_finding boolean NOT NULL DEFAULT false,
  -- Whether this source supports the incident facts (date, place, deaths). A source may instead
  -- (or also) support a responsibility claim, via attribution_sources. The two are scored separately.
  supports_incident_facts  boolean NOT NULL DEFAULT true,
  review_status            review_status NOT NULL DEFAULT 'pending',
  -- PRIVATE editorial notes about the source. Never rendered publicly.
  private_note             text NOT NULL DEFAULT '',
  submitted_via            uuid REFERENCES submissions(id) ON DELETE RESTRICT,
  is_demonstration         boolean NOT NULL DEFAULT false,
  created_at               timestamptz NOT NULL DEFAULT now(),
  CHECK (is_authoritative_finding = false OR source_type IN ('court_judgment', 'inquiry_finding', 'official_report'))
);
CREATE INDEX evidence_sources_incident_idx ON evidence_sources (incident_id);

-- Relationships between sources. 'republishes' and 'same_original' mean the two sources
-- are NOT independent: they count once towards evidence strength.
CREATE TABLE source_relationships (
  source_id         uuid NOT NULL REFERENCES evidence_sources(id) ON DELETE CASCADE,
  related_source_id uuid NOT NULL REFERENCES evidence_sources(id) ON DELETE CASCADE,
  relationship      source_relationship_type NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, related_source_id, relationship),
  CHECK (source_id <> related_source_id)
);

-- ---------------------------------------------------------------------------
-- Casualty reports — figures are never combined; each stands with its own source.
-- ---------------------------------------------------------------------------
CREATE TABLE casualty_reports (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id        uuid NOT NULL REFERENCES incidents(id) ON DELETE RESTRICT,
  kind               casualty_kind NOT NULL,
  figure_low         integer NOT NULL CHECK (figure_low >= 0),
  figure_high        integer NOT NULL,
  -- Missing people are not deaths unless established. A 'confirmed' figure can never include them.
  includes_missing   boolean NOT NULL DEFAULT false,
  evidence_source_id uuid NOT NULL REFERENCES evidence_sources(id) ON DELETE RESTRICT,
  uncertainty_note   text NOT NULL CHECK (length(trim(uncertainty_note)) > 0),
  review_status      review_status NOT NULL DEFAULT 'pending',
  is_demonstration   boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (figure_high >= figure_low),
  CHECK (kind <> 'confirmed' OR includes_missing = false),
  CHECK (kind <> 'confirmed' OR figure_low = figure_high)
);
CREATE INDEX casualty_reports_incident_idx ON casualty_reports (incident_id);

-- ---------------------------------------------------------------------------
-- Attributions — responsibility claims, kept separate from incident facts.
-- ---------------------------------------------------------------------------
CREATE TABLE attributions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id        uuid NOT NULL REFERENCES incidents(id) ON DELETE RESTRICT,
  actor_id           uuid NOT NULL REFERENCES actors(id) ON DELETE RESTRICT,
  role               text NOT NULL DEFAULT 'responsible party',
  status             attribution_status NOT NULL DEFAULT 'alleged',
  status_explanation text NOT NULL DEFAULT '',
  last_review_id     uuid REFERENCES editorial_reviews(id),
  is_demonstration   boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (incident_id, actor_id, role)
);
CREATE TRIGGER attributions_touch BEFORE UPDATE ON attributions FOR EACH ROW EXECUTE FUNCTION wos_touch_updated_at();

CREATE TABLE attribution_sources (
  attribution_id     uuid NOT NULL REFERENCES attributions(id) ON DELETE CASCADE,
  evidence_source_id uuid NOT NULL REFERENCES evidence_sources(id) ON DELETE RESTRICT,
  PRIMARY KEY (attribution_id, evidence_source_id)
);

-- Allegations never automatically become established facts:
-- any status other than 'alleged'/'unresolved' at creation, and ANY change of status later,
-- must be accompanied by a new 'set_attribution_status' review by an editor.
CREATE FUNCTION wos_guard_attribution_status() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r editorial_reviews%ROWTYPE;
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.status NOT IN ('alleged', 'unresolved'))
     OR (TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status) THEN
    IF NEW.last_review_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.last_review_id IS NOT DISTINCT FROM OLD.last_review_id) THEN
      RAISE EXCEPTION 'WOS: attribution status can only change through a new editorial review'
        USING ERRCODE = 'check_violation';
    END IF;
    SELECT * INTO r FROM editorial_reviews WHERE id = NEW.last_review_id;
    IF NOT FOUND OR r.decision <> 'set_attribution_status' OR r.incident_id IS DISTINCT FROM NEW.incident_id THEN
      RAISE EXCEPTION 'WOS: attribution status review must be a set_attribution_status review for this incident'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER attributions_guard_status BEFORE INSERT OR UPDATE ON attributions
  FOR EACH ROW EXECUTE FUNCTION wos_guard_attribution_status();

-- ---------------------------------------------------------------------------
-- Revisions — public correction history. Append-only.
-- ---------------------------------------------------------------------------
CREATE TABLE revisions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id         uuid NOT NULL REFERENCES incidents(id) ON DELETE RESTRICT,
  revision_number     integer NOT NULL CHECK (revision_number > 0),
  editor_id           uuid NOT NULL REFERENCES editors(id),
  editorial_review_id uuid NOT NULL REFERENCES editorial_reviews(id),
  change_summary      text NOT NULL CHECK (length(trim(change_summary)) > 0),
  before_state        jsonb NOT NULL,
  after_state         jsonb NOT NULL,
  is_demonstration    boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (incident_id, revision_number)
);
CREATE TRIGGER revisions_append_only BEFORE UPDATE OR DELETE ON revisions
  FOR EACH ROW EXECUTE FUNCTION wos_append_only();

-- ---------------------------------------------------------------------------
-- Audit log — every editorial and system action. Append-only. Private.
-- ---------------------------------------------------------------------------
CREATE TABLE audit_log (
  id               bigserial PRIMARY KEY,
  at               timestamptz NOT NULL DEFAULT now(),
  editor_id        uuid REFERENCES editors(id),
  actor_label      text NOT NULL,
  action           text NOT NULL,
  entity_type      text NOT NULL,
  entity_id        text NOT NULL,
  details          jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_demonstration boolean NOT NULL DEFAULT false
);
CREATE INDEX audit_log_entity_idx ON audit_log (entity_type, entity_id, at);
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION wos_append_only();

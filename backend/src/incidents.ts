import type { Queryable } from "./db";
import {
  assessEvidence,
  type StarAssessment,
  type StarRelationship,
  type StarSource,
} from "./evidence-stars";
import { groupCasualtyReports, type CasualtyReport } from "./casualties";

export interface Cause {
  slug: string;
  name: string;
  description: string;
  publishedRecords: number;
}

export interface IncidentSummary {
  wosId: string;
  title: string;
  causeSlug: string;
  dateStart: string | null;
  dateEnd: string | null;
  datePrecision: string;
  countryCode: string | null;
  location: string | null;
  register: "historical" | "daily";
  isDemonstration: boolean;
  updatedAt: string;
}

export interface PublicSource {
  id: string;
  title: string;
  publisher: string;
  url: string | null;
  sourceType: string;
  publishedOn: string | null;
  isAuthoritativeFinding: boolean;
  repeatsEarlierReport: boolean;
}

export interface PublicAttribution {
  id: string;
  actorWosId: string;
  actorName: string;
  actorType: string;
  role: string;
  status: "established" | "alleged" | "disputed" | "unresolved" | "rejected";
  statusExplanation: string;
  evidence: StarAssessment;
  sources: PublicSource[];
}

export interface PublicRevision {
  revisionNumber: number;
  createdAt: string;
  changeSummary: string;
  editorName: string;
}

export interface PublicIncident extends IncidentSummary {
  id: string;
  description: string;
  casualtyUncertainty: string;
  editorialNotes: string;
  dateReported: string | null;
  publishedAt: string | null;
  causeName: string;
  casualtyGroups: ReturnType<typeof groupCasualtyReports>;
  sources: PublicSource[];
  evidence: StarAssessment;
  attributions: PublicAttribution[];
  revisions: PublicRevision[];
}

export interface VisibilityOptions {
  /** Whether demonstration records may be returned. Must be false in production. */
  includeDemonstration: boolean;
}

const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v));

function toSummary(r: Record<string, unknown>): IncidentSummary {
  return {
    wosId: r.wos_id as string,
    title: r.title as string,
    causeSlug: r.cause_slug as string,
    dateStart: (r.date_start as string | null) ?? null,
    dateEnd: (r.date_end as string | null) ?? null,
    datePrecision: r.date_precision as string,
    countryCode: (r.country_code as string | null) ?? null,
    location: (r.location as string | null) ?? null,
    register: r.register as "historical" | "daily",
    isDemonstration: r.is_demonstration as boolean,
    updatedAt: iso(r.updated_at),
  };
}

const demoFilter = (opts: VisibilityOptions, alias = "i") =>
  opts.includeDemonstration ? "TRUE" : `${alias}.is_demonstration = false`;

/** Cause categories with counts of published REAL records. Demonstration records never count. */
export async function listCauses(db: Queryable): Promise<Cause[]> {
  const { rows } = await db.query(
    `SELECT c.slug, c.name, c.description,
            count(i.id) FILTER (WHERE i.publication_status = 'published' AND NOT i.is_demonstration)::int AS n
       FROM causes c LEFT JOIN incidents i ON i.cause_slug = c.slug
      GROUP BY c.slug ORDER BY c.sort_order`,
  );
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    description: r.description,
    publishedRecords: r.n,
  }));
}

export async function getCause(
  db: Queryable,
  slug: string,
): Promise<Omit<Cause, "publishedRecords"> | null> {
  const { rows } = await db.query("SELECT slug, name, description FROM causes WHERE slug = $1", [
    slug,
  ]);
  return rows[0] ?? null;
}

export async function listPublishedIncidents(
  db: Queryable,
  opts: VisibilityOptions & {
    causeSlug?: string;
    register?: "historical" | "daily";
    limit?: number;
  },
): Promise<IncidentSummary[]> {
  const params: unknown[] = [];
  const where = ["i.publication_status = 'published'", demoFilter(opts)];
  if (opts.causeSlug) {
    params.push(opts.causeSlug);
    where.push(`i.cause_slug = $${params.length}`);
  }
  if (opts.register) {
    params.push(opts.register);
    where.push(`i.register = $${params.length}`);
  }
  params.push(opts.limit ?? 100);
  const { rows } = await db.query(
    `SELECT i.* FROM incidents i WHERE ${where.join(" AND ")}
      ORDER BY i.date_start DESC NULLS LAST, i.wos_id LIMIT $${params.length}`,
    params,
  );
  return rows.map(toSummary);
}

export async function searchIncidents(
  db: Queryable,
  query: string,
  opts: VisibilityOptions,
): Promise<IncidentSummary[]> {
  const q = query.trim().slice(0, 200);
  if (!q) return [];
  const { rows } = await db.query(
    `SELECT i.*, ts_rank(i.search, websearch_to_tsquery('english', $1)) AS rank
       FROM incidents i
      WHERE i.publication_status = 'published' AND ${demoFilter(opts)}
        AND (i.search @@ websearch_to_tsquery('english', $1)
             OR i.search @@ websearch_to_tsquery('simple', $1)
             OR i.wos_id = upper($1))
      ORDER BY rank DESC, i.wos_id LIMIT 50`,
    [q],
  );
  return rows.map(toSummary);
}

/** Public statistics. Demonstration records are ALWAYS excluded, in every environment. */
export async function publicStatistics(
  db: Queryable,
): Promise<{ publishedIncidents: number; historical: number; daily: number }> {
  const { rows } = await db.query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE register = 'historical')::int AS historical,
            count(*) FILTER (WHERE register = 'daily')::int AS daily
       FROM incidents WHERE publication_status = 'published' AND NOT is_demonstration`,
  );
  const r = rows[0];
  return { publishedIncidents: r.total, historical: r.historical, daily: r.daily };
}

async function loadSources(db: Queryable, incidentId: string) {
  const { rows: sources } = await db.query(
    `SELECT id, title, publisher, url, source_type, published_on, is_authoritative_finding, review_status,
            supports_incident_facts
       FROM evidence_sources WHERE incident_id = $1 ORDER BY published_on NULLS LAST, created_at`,
    [incidentId],
  );
  const { rows: rels } = await db.query(
    `SELECT sr.source_id, sr.related_source_id, sr.relationship FROM source_relationships sr
       JOIN evidence_sources s ON s.id = sr.source_id WHERE s.incident_id = $1`,
    [incidentId],
  );
  const relationships: StarRelationship[] = rels.map((r) => ({
    sourceId: r.source_id,
    relatedSourceId: r.related_source_id,
    relationship: r.relationship,
  }));
  return { sources, relationships };
}

function toPublicSource(
  r: Record<string, unknown>,
  relationships: StarRelationship[],
): PublicSource {
  return {
    id: r.id as string,
    title: r.title as string,
    publisher: r.publisher as string,
    url: (r.url as string | null) ?? null,
    sourceType: r.source_type as string,
    publishedOn: (r.published_on as string | null) ?? null,
    isAuthoritativeFinding: r.is_authoritative_finding as boolean,
    repeatsEarlierReport: relationships.some(
      (x) =>
        x.sourceId === r.id &&
        (x.relationship === "republishes" || x.relationship === "same_original"),
    ),
  };
}

const toStarSource = (r: Record<string, unknown>): StarSource => ({
  id: r.id as string,
  reviewStatus: r.review_status as StarSource["reviewStatus"],
  isAuthoritativeFinding: r.is_authoritative_finding as boolean,
});

/**
 * Full public view of a published incident. Returns null if it does not exist, is not published,
 * or is a demonstration record while demonstrations are hidden.
 * Private fields (submitter contact, private source notes, audit log) are never selected here.
 */
export async function getPublicIncident(
  db: Queryable,
  wosId: string,
  opts: VisibilityOptions,
): Promise<PublicIncident | null> {
  const { rows } = await db.query(
    `SELECT i.*, c.name AS cause_name FROM incidents i JOIN causes c ON c.slug = i.cause_slug
      WHERE i.wos_id = $1 AND i.publication_status = 'published' AND ${demoFilter(opts)}`,
    [wosId],
  );
  const r = rows[0];
  if (!r) return null;

  const { sources, relationships } = await loadSources(db, r.id);
  // Incident evidence and attribution evidence are scored separately.
  const incidentSources = sources.filter((s) => s.supports_incident_facts);
  const evidence = assessEvidence(incidentSources.map(toStarSource), relationships);

  const { rows: casualtyRows } = await db.query(
    `SELECT cr.*, es.title AS source_title, es.publisher AS source_publisher
       FROM casualty_reports cr JOIN evidence_sources es ON es.id = cr.evidence_source_id
      WHERE cr.incident_id = $1 ORDER BY cr.created_at`,
    [r.id],
  );
  const casualtyReports: CasualtyReport[] = casualtyRows.map((c) => ({
    id: c.id,
    kind: c.kind,
    figureLow: c.figure_low,
    figureHigh: c.figure_high,
    includesMissing: c.includes_missing,
    uncertaintyNote: c.uncertainty_note,
    sourceTitle: c.source_title,
    sourcePublisher: c.source_publisher,
    reviewStatus: c.review_status,
  }));

  const { rows: attrRows } = await db.query(
    `SELECT a.*, ac.wos_id AS actor_wos_id, ac.name AS actor_name, ac.actor_type
       FROM attributions a JOIN actors ac ON ac.id = a.actor_id
      WHERE a.incident_id = $1 ${opts.includeDemonstration ? "" : "AND NOT ac.is_demonstration"}
      ORDER BY a.created_at`,
    [r.id],
  );
  const attributions: PublicAttribution[] = [];
  for (const a of attrRows) {
    const { rows: links } = await db.query(
      "SELECT evidence_source_id FROM attribution_sources WHERE attribution_id = $1",
      [a.id],
    );
    const ids = new Set(links.map((l) => l.evidence_source_id as string));
    const own = sources.filter((s) => ids.has(s.id));
    attributions.push({
      id: a.id,
      actorWosId: a.actor_wos_id,
      actorName: a.actor_name,
      actorType: a.actor_type,
      role: a.role,
      status: a.status,
      statusExplanation: a.status_explanation,
      evidence: assessEvidence(own.map(toStarSource), relationships),
      sources: own
        .filter((s) => s.review_status === "accepted")
        .map((s) => toPublicSource(s, relationships)),
    });
  }

  const { rows: revRows } = await db.query(
    `SELECT rv.revision_number, rv.created_at, rv.change_summary, e.display_name
       FROM revisions rv JOIN editors e ON e.id = rv.editor_id
      WHERE rv.incident_id = $1 ORDER BY rv.revision_number DESC`,
    [r.id],
  );

  return {
    ...toSummary(r),
    id: r.id,
    description: r.description,
    casualtyUncertainty: r.casualty_uncertainty,
    editorialNotes: r.editorial_notes,
    dateReported: r.date_reported ?? null,
    publishedAt: r.published_at ? iso(r.published_at) : null,
    causeName: r.cause_name,
    casualtyGroups: groupCasualtyReports(casualtyReports),
    sources: incidentSources
      .filter((s) => s.review_status === "accepted")
      .map((s) => toPublicSource(s, relationships)),
    evidence,
    attributions,
    revisions: revRows.map((v) => ({
      revisionNumber: v.revision_number,
      createdAt: iso(v.created_at),
      changeSummary: v.change_summary,
      editorName: v.display_name,
    })),
  };
}

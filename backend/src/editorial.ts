import type pg from "pg";
import { withTransaction, type Queryable } from "./db";
import { audit } from "./audit";
import { WosError } from "./errors";
import { requireRole, hasRole, type Editor } from "./editors";
import { assessEvidence, type StarRelationship } from "./evidence-stars";
import { proposedChangesSchema, type ProposedChanges, type SubmittedSource } from "./validation";
import { findPossibleDuplicates, type DuplicateCandidate } from "./duplicates";
import type { SubmissionStatus } from "./submissions";

type ReviewDecision =
  | "start_review"
  | "request_more_information"
  | "accept"
  | "reject"
  | "set_attribution_status"
  | "publish_incident"
  | "withdraw_incident"
  | "accept_source"
  | "reject_source"
  | "record_casualty_figure"
  | "create_attribution"
  | "edit_incident";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function guardDemonstrationBoundary(editor: Editor, recordIsDemonstration: boolean): void {
  // A demonstration editor account can never touch real records.
  if (editor.isDemonstration && !recordIsDemonstration) {
    throw new WosError(
      "demonstration_blocked",
      "Demonstration accounts cannot act on real records",
    );
  }
}

async function recordReview(
  c: Queryable,
  editor: Editor,
  r: {
    decision: ReviewDecision;
    submissionId?: string | null;
    incidentId?: string | null;
    note: string;
    isDemonstration: boolean;
  },
): Promise<string> {
  const { rows } = await c.query(
    `INSERT INTO editorial_reviews (editor_id, submission_id, incident_id, decision, note, is_demonstration)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      editor.id,
      r.submissionId ?? null,
      r.incidentId ?? null,
      r.decision,
      r.note,
      r.isDemonstration,
    ],
  );
  return rows[0].id;
}

/** A complete picture of an incident's public record, stored before and after every change. */
export async function snapshotIncident(
  c: Queryable,
  incidentId: string,
): Promise<Record<string, unknown>> {
  const { rows } = await c.query(
    `SELECT wos_id, title, cause_slug, date_start, date_end, date_precision, date_reported, country_code,
            location, description, casualty_uncertainty, editorial_notes, publication_status
       FROM incidents WHERE id = $1`,
    [incidentId],
  );
  const { rows: sources } = await c.query(
    `SELECT id, title, source_type, review_status, is_authoritative_finding, supports_incident_facts
       FROM evidence_sources WHERE incident_id = $1 ORDER BY created_at, id`,
    [incidentId],
  );
  const { rows: casualties } = await c.query(
    `SELECT id, kind, figure_low, figure_high, includes_missing, review_status
       FROM casualty_reports WHERE incident_id = $1 ORDER BY created_at, id`,
    [incidentId],
  );
  const { rows: attributions } = await c.query(
    `SELECT a.id, ac.wos_id AS actor, a.role, a.status FROM attributions a
       JOIN actors ac ON ac.id = a.actor_id WHERE a.incident_id = $1 ORDER BY a.created_at, a.id`,
    [incidentId],
  );
  return { incident: rows[0] ?? null, sources, casualties, attributions };
}

async function recordRevision(
  c: Queryable,
  editor: Editor,
  r: {
    incidentId: string;
    reviewId: string;
    summary: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
    isDemonstration: boolean;
  },
): Promise<number> {
  // The incident row is locked by the caller, so revision numbers cannot collide.
  const { rows } = await c.query(
    `INSERT INTO revisions (incident_id, revision_number, editor_id, editorial_review_id, change_summary,
                            before_state, after_state, is_demonstration)
     VALUES ($1, (SELECT coalesce(max(revision_number), 0) + 1 FROM revisions WHERE incident_id = $1),
             $2, $3, $4, $5, $6, $7)
     RETURNING revision_number`,
    [
      r.incidentId,
      editor.id,
      r.reviewId,
      r.summary,
      JSON.stringify(r.before),
      JSON.stringify(r.after),
      r.isDemonstration,
    ],
  );
  return rows[0].revision_number;
}

async function lockIncident(c: Queryable, incidentId: string) {
  const { rows } = await c.query("SELECT * FROM incidents WHERE id = $1 FOR UPDATE", [incidentId]);
  if (!rows[0]) throw new WosError("not_found", "Incident not found");
  return rows[0];
}

async function lockSubmission(c: Queryable, submissionId: string) {
  const { rows } = await c.query("SELECT * FROM submissions WHERE id = $1 FOR UPDATE", [
    submissionId,
  ]);
  if (!rows[0]) throw new WosError("not_found", "Submission not found");
  return rows[0] as {
    id: string;
    reference: string;
    kind: "new_incident" | "additional_information" | "correction";
    incident_id: string | null;
    status: SubmissionStatus;
    payload: Record<string, unknown>;
    is_demonstration: boolean;
  };
}

function requireStatus(
  actual: SubmissionStatus,
  allowed: SubmissionStatus[],
  action: string,
): void {
  if (!allowed.includes(actual)) {
    throw new WosError(
      "invalid_state",
      `Cannot ${action} a submission that is ${actual.replace(/_/g, " ")}`,
    );
  }
}

function requireNote(note: string, min: number, what: string): string {
  const n = note.trim();
  if (n.length < min)
    throw new WosError("validation", `${what} must be at least ${min} characters`);
  return n;
}

async function insertSources(
  c: Queryable,
  incidentId: string,
  sources: SubmittedSource[],
  acceptedIndexes: Set<number>,
  submissionId: string | null,
  isDemonstration: boolean,
): Promise<string[]> {
  const ids: string[] = [];
  for (const [i, s] of sources.entries()) {
    const { rows } = await c.query(
      `INSERT INTO evidence_sources (incident_id, title, publisher, url, source_type, published_on,
                                     review_status, submitted_via, is_demonstration)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        incidentId,
        s.title,
        s.publisher ?? "",
        s.url ?? null,
        s.source_type,
        s.published_on ?? null,
        acceptedIndexes.has(i) ? "accepted" : "pending",
        submissionId,
        isDemonstration,
      ],
    );
    ids.push(rows[0].id);
  }
  return ids;
}

const EDITABLE_FIELDS: (keyof ProposedChanges)[] = [
  "title",
  "description",
  "location",
  "date_start",
  "date_end",
  "casualty_uncertainty",
];

async function applyIncidentChanges(
  c: Queryable,
  incident: Record<string, unknown>,
  changes: ProposedChanges,
) {
  const next = { ...incident, ...changes } as Record<string, unknown>;
  if (next.date_start && next.date_end && String(next.date_end) < String(next.date_start)) {
    throw new WosError("validation", "The end date cannot be before the start date");
  }
  const sets: string[] = [];
  const params: unknown[] = [incident.id];
  for (const f of EDITABLE_FIELDS) {
    if (changes[f] !== undefined) {
      params.push(changes[f]);
      sets.push(`${f} = $${params.length}`);
    }
  }
  if (sets.length) await c.query(`UPDATE incidents SET ${sets.join(", ")} WHERE id = $1`, params);
}

// ---------------------------------------------------------------------------
// Submission review
// ---------------------------------------------------------------------------

export async function startReview(
  db: pg.Pool,
  editor: Editor,
  submissionId: string,
): Promise<void> {
  await withTransaction(db, async (c) => {
    const sub = await lockSubmission(c, submissionId);
    guardDemonstrationBoundary(editor, sub.is_demonstration);
    requireStatus(sub.status, ["awaiting_review"], "start reviewing");
    await recordReview(c, editor, {
      decision: "start_review",
      submissionId,
      incidentId: sub.incident_id,
      note: "",
      isDemonstration: sub.is_demonstration,
    });
    await c.query("UPDATE submissions SET status = 'under_review' WHERE id = $1", [submissionId]);
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "submission.review_started",
      entityType: "submission",
      entityId: sub.reference,
      isDemonstration: sub.is_demonstration,
    });
  });
}

export async function requestMoreInformation(
  db: pg.Pool,
  editor: Editor,
  submissionId: string,
  note: string,
): Promise<void> {
  const text = requireNote(note, 10, "The request to the submitter");
  await withTransaction(db, async (c) => {
    const sub = await lockSubmission(c, submissionId);
    guardDemonstrationBoundary(editor, sub.is_demonstration);
    requireStatus(sub.status, ["under_review"], "request more information on");
    await recordReview(c, editor, {
      decision: "request_more_information",
      submissionId,
      incidentId: sub.incident_id,
      note: text,
      isDemonstration: sub.is_demonstration,
    });
    await c.query("UPDATE submissions SET status = 'more_information_requested' WHERE id = $1", [
      submissionId,
    ]);
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "submission.more_information_requested",
      entityType: "submission",
      entityId: sub.reference,
      isDemonstration: sub.is_demonstration,
    });
  });
}

export async function rejectSubmission(
  db: pg.Pool,
  editor: Editor,
  submissionId: string,
  note: string,
): Promise<void> {
  const text = requireNote(note, 10, "The reason for rejection");
  await withTransaction(db, async (c) => {
    const sub = await lockSubmission(c, submissionId);
    guardDemonstrationBoundary(editor, sub.is_demonstration);
    requireStatus(sub.status, ["under_review", "more_information_requested"], "reject");
    await recordReview(c, editor, {
      decision: "reject",
      submissionId,
      incidentId: sub.incident_id,
      note: text,
      isDemonstration: sub.is_demonstration,
    });
    await c.query("UPDATE submissions SET status = 'rejected_or_withdrawn' WHERE id = $1", [
      submissionId,
    ]);
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "submission.rejected",
      entityType: "submission",
      entityId: sub.reference,
      details: { reason: text },
      isDemonstration: sub.is_demonstration,
    });
  });
}

export interface AcceptDecision {
  note: string;
  /** For corrections and additional information: the changes the editor approves (may differ from proposed). */
  approvedChanges?: ProposedChanges;
  /** Indexes of submitted sources the editor has checked and accepts. Others are stored as pending. */
  acceptedSourceIndexes?: number[];
  /** For new incidents: the cause category the editor assigns. */
  causeSlug?: string;
}

/**
 * Accepts a submission. For a correction or additional information, the approved changes are
 * applied to the incident and recorded in its revision history. For a new incident, a DRAFT
 * record is created — it is not public until a senior editor publishes it.
 */
export async function acceptSubmission(
  db: pg.Pool,
  editor: Editor,
  submissionId: string,
  decision: AcceptDecision,
): Promise<{ incidentId: string; revisionNumber: number }> {
  const note = requireNote(decision.note, 10, "The editorial note");
  const changesParsed = proposedChangesSchema.safeParse(decision.approvedChanges ?? {});
  if (!changesParsed.success) {
    throw new WosError("validation", changesParsed.error.issues[0]?.message ?? "Invalid changes");
  }
  const changes = changesParsed.data;
  const accepted = new Set(decision.acceptedSourceIndexes ?? []);

  return withTransaction(db, async (c) => {
    const sub = await lockSubmission(c, submissionId);
    guardDemonstrationBoundary(editor, sub.is_demonstration);
    requireStatus(sub.status, ["under_review"], "accept");
    const payload = sub.payload as { sources?: SubmittedSource[] } & Record<string, unknown>;
    const sources = payload.sources ?? [];
    for (const i of accepted) {
      if (!Number.isInteger(i) || i < 0 || i >= sources.length) {
        throw new WosError("validation", `There is no submitted source number ${i + 1}`);
      }
    }

    let incidentId: string;
    let summary: string;
    let before: Record<string, unknown>;

    if (sub.kind === "new_incident") {
      const causeSlug =
        decision.causeSlug ?? (payload.cause_slug as string | undefined) ?? "other-and-unknown";
      const { rows: causeRows } = await c.query("SELECT 1 FROM causes WHERE slug = $1", [
        causeSlug,
      ]);
      if (!causeRows[0]) throw new WosError("validation", "Unknown cause category");
      const { rows } = await c.query(
        `INSERT INTO incidents (title, cause_slug, date_start, date_end, date_precision, country_code,
                                location, description, is_demonstration)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [
          changes.title ?? payload.title,
          causeSlug,
          changes.date_start ?? payload.date_start ?? null,
          changes.date_end ?? payload.date_end ?? null,
          (changes.date_start ?? payload.date_start) ? "day" : "unknown",
          payload.country_code ?? null,
          changes.location ?? payload.location ?? null,
          changes.description ?? payload.description,
          sub.is_demonstration,
        ],
      );
      incidentId = rows[0].id;
      before = { incident: null, sources: [], casualties: [], attributions: [] };
      await c.query("UPDATE submissions SET incident_id = $1 WHERE id = $2", [
        incidentId,
        submissionId,
      ]);
      summary = `Draft record created from submission ${sub.reference}. ${note}`;
    } else {
      incidentId = sub.incident_id!;
      const incident = await lockIncident(c, incidentId);
      before = await snapshotIncident(c, incidentId);
      await applyIncidentChanges(c, incident, changes);
      const changed = EDITABLE_FIELDS.filter((f) => changes[f] !== undefined);
      summary =
        `${sub.kind === "correction" ? "Correction" : "Additional information"} accepted from ${sub.reference}` +
        (changed.length ? ` (changed: ${changed.join(", ").replace(/_/g, " ")})` : "") +
        (accepted.size ? `; ${accepted.size} source(s) accepted` : "") +
        `. ${note}`;
    }

    await insertSources(c, incidentId, sources, accepted, sub.id, sub.is_demonstration);
    const reviewId = await recordReview(c, editor, {
      decision: "accept",
      submissionId,
      incidentId,
      note,
      isDemonstration: sub.is_demonstration,
    });
    const after = await snapshotIncident(c, incidentId);
    const revisionNumber = await recordRevision(c, editor, {
      incidentId,
      reviewId,
      summary,
      before,
      after,
      isDemonstration: sub.is_demonstration,
    });
    await c.query("UPDATE submissions SET status = 'accepted' WHERE id = $1", [submissionId]);
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "submission.accepted",
      entityType: "submission",
      entityId: sub.reference,
      details: {
        incidentId,
        revisionNumber,
        changedFields: Object.keys(changes),
        acceptedSources: [...accepted],
      },
      isDemonstration: sub.is_demonstration,
    });
    return { incidentId, revisionNumber };
  });
}

// ---------------------------------------------------------------------------
// Incident-level editorial actions
// ---------------------------------------------------------------------------

async function loadIncidentEvidence(c: Queryable, incidentId: string, sourceIds?: string[]) {
  const { rows: sources } = await c.query(
    `SELECT id, review_status, is_authoritative_finding, supports_incident_facts
       FROM evidence_sources WHERE incident_id = $1`,
    [incidentId],
  );
  const { rows: rels } = await c.query(
    `SELECT sr.source_id, sr.related_source_id, sr.relationship FROM source_relationships sr
       JOIN evidence_sources s ON s.id = sr.source_id WHERE s.incident_id = $1`,
    [incidentId],
  );
  const relationships: StarRelationship[] = rels.map((r) => ({
    sourceId: r.source_id,
    relatedSourceId: r.related_source_id,
    relationship: r.relationship,
  }));
  const pool = sourceIds
    ? sources.filter((s) => sourceIds.includes(s.id))
    : sources.filter((s) => s.supports_incident_facts);
  return assessEvidence(
    pool.map((s) => ({
      id: s.id,
      reviewStatus: s.review_status,
      isAuthoritativeFinding: s.is_authoritative_finding,
    })),
    relationships,
  );
}

/** Publishing makes a record public. Requires a senior editor and at least one accepted source. */
export async function publishIncident(
  db: pg.Pool,
  editor: Editor,
  incidentId: string,
  note: string,
): Promise<number> {
  requireRole(editor, "senior_editor", "Publishing an incident");
  const text = requireNote(note, 10, "The publication note");
  return withTransaction(db, async (c) => {
    const incident = await lockIncident(c, incidentId);
    guardDemonstrationBoundary(editor, incident.is_demonstration);
    if (incident.publication_status === "published") {
      throw new WosError("invalid_state", "This incident is already published");
    }
    if (!String(incident.description).trim()) {
      throw new WosError(
        "validation",
        "An incident needs a description before it can be published",
      );
    }
    const evidence = await loadIncidentEvidence(c, incidentId);
    if (evidence.stars < 1) {
      throw new WosError(
        "insufficient_evidence",
        "At least one accepted source supporting the incident is required before publication",
      );
    }
    const before = await snapshotIncident(c, incidentId);
    const reviewId = await recordReview(c, editor, {
      decision: "publish_incident",
      incidentId,
      note: text,
      isDemonstration: incident.is_demonstration,
    });
    await c.query(
      `UPDATE incidents SET publication_status = 'published', published_at = now(), published_by_review_id = $2
        WHERE id = $1`,
      [incidentId, reviewId],
    );
    const after = await snapshotIncident(c, incidentId);
    const revisionNumber = await recordRevision(c, editor, {
      incidentId,
      reviewId,
      summary: `Published. ${text}`,
      before,
      after,
      isDemonstration: incident.is_demonstration,
    });
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "incident.published",
      entityType: "incident",
      entityId: incident.wos_id,
      details: { evidenceStars: evidence.stars },
      isDemonstration: incident.is_demonstration,
    });
    return revisionNumber;
  });
}

export async function withdrawIncident(
  db: pg.Pool,
  editor: Editor,
  incidentId: string,
  note: string,
): Promise<void> {
  requireRole(editor, "senior_editor", "Withdrawing an incident");
  const text = requireNote(note, 10, "The reason for withdrawal");
  await withTransaction(db, async (c) => {
    const incident = await lockIncident(c, incidentId);
    guardDemonstrationBoundary(editor, incident.is_demonstration);
    if (incident.publication_status !== "published") {
      throw new WosError("invalid_state", "Only published incidents can be withdrawn");
    }
    const before = await snapshotIncident(c, incidentId);
    const reviewId = await recordReview(c, editor, {
      decision: "withdraw_incident",
      incidentId,
      note: text,
      isDemonstration: incident.is_demonstration,
    });
    await c.query("UPDATE incidents SET publication_status = 'withdrawn' WHERE id = $1", [
      incidentId,
    ]);
    await recordRevision(c, editor, {
      incidentId,
      reviewId,
      summary: `Withdrawn from public view. ${text}`,
      before,
      after: await snapshotIncident(c, incidentId),
      isDemonstration: incident.is_demonstration,
    });
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "incident.withdrawn",
      entityType: "incident",
      entityId: incident.wos_id,
      isDemonstration: incident.is_demonstration,
    });
  });
}

export interface SourceReview {
  accept: boolean;
  note: string;
  /** Only senior editors may mark a court judgment or official inquiry as an authoritative finding. */
  isAuthoritativeFinding?: boolean;
  supportsIncidentFacts?: boolean;
  /** Other sources on this incident that this one merely repeats (not independent). */
  repeatsSourceIds?: string[];
}

export async function reviewSource(
  db: pg.Pool,
  editor: Editor,
  sourceId: string,
  r: SourceReview,
): Promise<void> {
  const text = requireNote(r.note, 5, "The source review note");
  if (r.isAuthoritativeFinding)
    requireRole(editor, "senior_editor", "Marking an authoritative finding");
  await withTransaction(db, async (c) => {
    const { rows } = await c.query("SELECT * FROM evidence_sources WHERE id = $1", [sourceId]);
    const src = rows[0];
    if (!src) throw new WosError("not_found", "Source not found");
    const incident = await lockIncident(c, src.incident_id);
    guardDemonstrationBoundary(editor, incident.is_demonstration);
    const before = await snapshotIncident(c, incident.id);
    const reviewId = await recordReview(c, editor, {
      decision: r.accept ? "accept_source" : "reject_source",
      incidentId: incident.id,
      note: text,
      isDemonstration: incident.is_demonstration,
    });
    await c.query(
      `UPDATE evidence_sources SET review_status = $2, is_authoritative_finding = $3,
              supports_incident_facts = coalesce($4, supports_incident_facts)
        WHERE id = $1`,
      [
        sourceId,
        r.accept ? "accepted" : "rejected",
        Boolean(r.accept && r.isAuthoritativeFinding),
        r.supportsIncidentFacts ?? null,
      ],
    );
    for (const other of r.repeatsSourceIds ?? []) {
      const { rows: o } = await c.query("SELECT incident_id FROM evidence_sources WHERE id = $1", [
        other,
      ]);
      if (!o[0] || o[0].incident_id !== incident.id) {
        throw new WosError("validation", "A repeated source must belong to the same incident");
      }
      await c.query(
        `INSERT INTO source_relationships (source_id, related_source_id, relationship)
         VALUES ($1, $2, 'republishes') ON CONFLICT DO NOTHING`,
        [sourceId, other],
      );
    }
    await recordRevision(c, editor, {
      incidentId: incident.id,
      reviewId,
      summary: `Source ${r.accept ? "accepted" : "rejected"}: "${src.title}". ${text}`,
      before,
      after: await snapshotIncident(c, incident.id),
      isDemonstration: incident.is_demonstration,
    });
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: r.accept ? "source.accepted" : "source.rejected",
      entityType: "evidence_source",
      entityId: sourceId,
      details: {
        repeats: r.repeatsSourceIds ?? [],
        authoritative: Boolean(r.isAuthoritativeFinding),
      },
      isDemonstration: incident.is_demonstration,
    });
  });
}

export interface CasualtyFigureInput {
  incidentId: string;
  kind: "confirmed" | "estimated" | "reported" | "disputed";
  figureLow: number;
  figureHigh: number;
  includesMissing: boolean;
  evidenceSourceId: string;
  uncertaintyNote: string;
}

/** Records one casualty figure, tied to one accepted source. Figures are never merged. */
export async function recordCasualtyFigure(
  db: pg.Pool,
  editor: Editor,
  f: CasualtyFigureInput,
): Promise<void> {
  const note = requireNote(f.uncertaintyNote, 10, "The uncertainty explanation");
  if (
    !Number.isInteger(f.figureLow) ||
    !Number.isInteger(f.figureHigh) ||
    f.figureLow < 0 ||
    f.figureHigh < f.figureLow
  ) {
    throw new WosError("validation", "Figures must be whole numbers, low ≤ high");
  }
  if (f.kind === "confirmed" && (f.includesMissing || f.figureLow !== f.figureHigh)) {
    throw new WosError(
      "validation",
      "A confirmed figure is a single number and cannot include missing people",
    );
  }
  await withTransaction(db, async (c) => {
    const incident = await lockIncident(c, f.incidentId);
    guardDemonstrationBoundary(editor, incident.is_demonstration);
    const { rows } = await c.query(
      "SELECT incident_id, review_status FROM evidence_sources WHERE id = $1",
      [f.evidenceSourceId],
    );
    if (!rows[0] || rows[0].incident_id !== f.incidentId || rows[0].review_status !== "accepted") {
      throw new WosError(
        "validation",
        "A casualty figure must cite an accepted source for this incident",
      );
    }
    const before = await snapshotIncident(c, f.incidentId);
    const reviewId = await recordReview(c, editor, {
      decision: "record_casualty_figure",
      incidentId: f.incidentId,
      note,
      isDemonstration: incident.is_demonstration,
    });
    await c.query(
      `INSERT INTO casualty_reports (incident_id, kind, figure_low, figure_high, includes_missing,
                                     evidence_source_id, uncertainty_note, review_status, is_demonstration)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'accepted', $8)`,
      [
        f.incidentId,
        f.kind,
        f.figureLow,
        f.figureHigh,
        f.includesMissing,
        f.evidenceSourceId,
        note,
        incident.is_demonstration,
      ],
    );
    await recordRevision(c, editor, {
      incidentId: f.incidentId,
      reviewId,
      summary: `${f.kind[0]!.toUpperCase()}${f.kind.slice(1)} casualty figure recorded.`,
      before,
      after: await snapshotIncident(c, f.incidentId),
      isDemonstration: incident.is_demonstration,
    });
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "casualty_figure.recorded",
      entityType: "incident",
      entityId: incident.wos_id,
      details: { kind: f.kind, low: f.figureLow, high: f.figureHigh },
      isDemonstration: incident.is_demonstration,
    });
  });
}

// ---------------------------------------------------------------------------
// Actors and attributions
// ---------------------------------------------------------------------------

export interface ActorInput {
  name: string;
  actorType:
    | "individual"
    | "armed_group"
    | "government"
    | "state_institution"
    | "corporation"
    | "other_organisation"
    | "unknown";
  description?: string;
  isLivingPerson?: boolean;
}

export async function createActor(
  db: pg.Pool,
  editor: Editor,
  a: ActorInput,
  opts: { isDemonstration: boolean },
): Promise<{ id: string; wosId: string }> {
  if (editor.isDemonstration && !opts.isDemonstration) {
    throw new WosError(
      "demonstration_blocked",
      "Demonstration accounts cannot create real records",
    );
  }
  if (!a.name.trim()) throw new WosError("validation", "Actor name is required");
  return withTransaction(db, async (c) => {
    const { rows } = await c.query(
      `INSERT INTO actors (name, actor_type, description, is_living_person, is_demonstration)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, wos_id`,
      [
        a.name.trim(),
        a.actorType,
        a.description ?? "",
        a.isLivingPerson ?? false,
        opts.isDemonstration,
      ],
    );
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "actor.created",
      entityType: "actor",
      entityId: rows[0].wos_id,
      isDemonstration: opts.isDemonstration,
    });
    return { id: rows[0].id, wosId: rows[0].wos_id };
  });
}

/** Records a responsibility claim. It always starts as 'alleged' (or 'unresolved' for unknown actors). */
export async function createAttribution(
  db: pg.Pool,
  editor: Editor,
  a: { incidentId: string; actorId: string; role: string; sourceIds: string[]; note: string },
): Promise<string> {
  const note = requireNote(a.note, 10, "The attribution note");
  return withTransaction(db, async (c) => {
    const incident = await lockIncident(c, a.incidentId);
    guardDemonstrationBoundary(editor, incident.is_demonstration);
    const { rows: actorRows } = await c.query("SELECT * FROM actors WHERE id = $1", [a.actorId]);
    const actor = actorRows[0];
    if (!actor) throw new WosError("not_found", "Actor not found");
    if (actor.is_demonstration !== incident.is_demonstration) {
      throw new WosError(
        "demonstration_blocked",
        "Demonstration and real records cannot be linked",
      );
    }
    const before = await snapshotIncident(c, a.incidentId);
    const reviewId = await recordReview(c, editor, {
      decision: "create_attribution",
      incidentId: a.incidentId,
      note,
      isDemonstration: incident.is_demonstration,
    });
    const status = actor.actor_type === "unknown" ? "unresolved" : "alleged";
    const { rows } = await c.query(
      `INSERT INTO attributions (incident_id, actor_id, role, status, status_explanation, is_demonstration)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        a.incidentId,
        a.actorId,
        a.role.trim() || "responsible party",
        status,
        note,
        incident.is_demonstration,
      ],
    );
    const attributionId = rows[0].id;
    for (const sid of a.sourceIds) {
      const { rows: s } = await c.query("SELECT incident_id FROM evidence_sources WHERE id = $1", [
        sid,
      ]);
      if (!s[0] || s[0].incident_id !== a.incidentId) {
        throw new WosError("validation", "Attribution sources must belong to the same incident");
      }
      await c.query(
        "INSERT INTO attribution_sources (attribution_id, evidence_source_id) VALUES ($1, $2)",
        [attributionId, sid],
      );
    }
    await recordRevision(c, editor, {
      incidentId: a.incidentId,
      reviewId,
      summary: `Responsibility claim recorded against ${actor.wos_id} with status "${status}".`,
      before,
      after: await snapshotIncident(c, a.incidentId),
      isDemonstration: incident.is_demonstration,
    });
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "attribution.created",
      entityType: "attribution",
      entityId: attributionId,
      details: { actor: actor.wos_id, status },
      isDemonstration: incident.is_demonstration,
    });
    return attributionId;
  });
}

/**
 * Changes an attribution's status. Rules:
 *  - Always requires a written explanation and creates a review, revision and audit entry.
 *  - 'established' requires a senior editor AND attribution evidence of at least two stars
 *    (multiple independent sources) or an authoritative finding.
 *  - 'established' against a living individual additionally requires an admin.
 */
export async function setAttributionStatus(
  db: pg.Pool,
  editor: Editor,
  attributionId: string,
  status: "established" | "alleged" | "disputed" | "unresolved" | "rejected",
  explanation: string,
): Promise<void> {
  const text = requireNote(explanation, 20, "The explanation for this status");
  await withTransaction(db, async (c) => {
    const { rows } = await c.query(
      `SELECT a.*, ac.is_living_person, ac.wos_id AS actor_wos_id FROM attributions a
         JOIN actors ac ON ac.id = a.actor_id WHERE a.id = $1`,
      [attributionId],
    );
    const attr = rows[0];
    if (!attr) throw new WosError("not_found", "Attribution not found");
    const incident = await lockIncident(c, attr.incident_id);
    guardDemonstrationBoundary(editor, incident.is_demonstration);
    if (attr.status === status)
      throw new WosError("invalid_state", `Attribution is already ${status}`);

    if (status === "established") {
      requireRole(editor, "senior_editor", "Establishing responsibility");
      if (attr.is_living_person && !hasRole(editor, "admin")) {
        throw new WosError(
          "forbidden",
          "Establishing responsibility of a living person requires an admin",
        );
      }
      const { rows: links } = await c.query(
        "SELECT evidence_source_id FROM attribution_sources WHERE attribution_id = $1",
        [attributionId],
      );
      const evidence = await loadIncidentEvidence(
        c,
        attr.incident_id,
        links.map((l) => l.evidence_source_id),
      );
      if (evidence.stars < 2) {
        throw new WosError(
          "insufficient_evidence",
          `Responsibility cannot be established on ${evidence.stars}-star evidence; two or more independent accepted sources or an authoritative finding are required`,
        );
      }
    }

    const before = await snapshotIncident(c, attr.incident_id);
    const reviewId = await recordReview(c, editor, {
      decision: "set_attribution_status",
      incidentId: attr.incident_id,
      note: text,
      isDemonstration: incident.is_demonstration,
    });
    await c.query(
      `UPDATE attributions SET status = $2, status_explanation = $3, last_review_id = $4 WHERE id = $1`,
      [attributionId, status, text, reviewId],
    );
    await recordRevision(c, editor, {
      incidentId: attr.incident_id,
      reviewId,
      summary: `Responsibility status for ${attr.actor_wos_id} changed from "${attr.status}" to "${status}".`,
      before,
      after: await snapshotIncident(c, attr.incident_id),
      isDemonstration: incident.is_demonstration,
    });
    await audit(c, {
      editorId: editor.id,
      actorLabel: editor.displayName,
      action: "attribution.status_changed",
      entityType: "attribution",
      entityId: attributionId,
      details: { from: attr.status, to: status },
      isDemonstration: incident.is_demonstration,
    });
  });
}

// ---------------------------------------------------------------------------
// Editorial dashboard reads (editors only — these include private fields)
// ---------------------------------------------------------------------------

export interface QueueItem {
  id: string;
  reference: string;
  kind: string;
  status: SubmissionStatus;
  incidentWosId: string | null;
  title: string;
  createdAt: string;
  isDemonstration: boolean;
}

export async function listQueue(
  db: Queryable,
  opts: { includeDemonstration: boolean; includeClosed?: boolean },
): Promise<QueueItem[]> {
  const { rows } = await db.query(
    `SELECT s.id, s.reference, s.kind, s.status, s.created_at, s.is_demonstration, i.wos_id,
            coalesce(s.payload->>'title', i.title, '(untitled)') AS title
       FROM submissions s LEFT JOIN incidents i ON i.id = s.incident_id
      WHERE ($1 OR NOT s.is_demonstration)
        AND ($2 OR s.status NOT IN ('accepted', 'rejected_or_withdrawn'))
      ORDER BY s.created_at`,
    [opts.includeDemonstration, opts.includeClosed ?? false],
  );
  return rows.map((r) => ({
    id: r.id,
    reference: r.reference,
    kind: r.kind,
    status: r.status,
    incidentWosId: r.wos_id,
    title: r.title,
    createdAt: r.created_at.toISOString(),
    isDemonstration: r.is_demonstration,
  }));
}

export interface SubmissionDetail extends QueueItem {
  payload: Record<string, unknown>;
  submitterContact: string | null;
  incidentId: string | null;
  possibleDuplicates: DuplicateCandidate[];
  reviews: { decision: string; note: string; editorName: string; at: string }[];
  auditTrail: { action: string; actorLabel: string; at: string }[];
}

export async function getSubmissionDetail(
  db: Queryable,
  id: string,
): Promise<SubmissionDetail | null> {
  const { rows } = await db.query(
    `SELECT s.*, i.wos_id, i.title AS incident_title FROM submissions s
       LEFT JOIN incidents i ON i.id = s.incident_id WHERE s.id = $1`,
    [id],
  );
  const s = rows[0];
  if (!s) return null;
  const { rows: reviews } = await db.query(
    `SELECT r.decision, r.note, r.created_at, e.display_name FROM editorial_reviews r
       JOIN editors e ON e.id = r.editor_id WHERE r.submission_id = $1 ORDER BY r.created_at`,
    [id],
  );
  const { rows: trail } = await db.query(
    `SELECT action, actor_label, at FROM audit_log WHERE entity_type = 'submission' AND entity_id = $1 ORDER BY id`,
    [s.reference],
  );
  const payload = s.payload as Record<string, unknown>;
  const possibleDuplicates =
    s.kind === "new_incident"
      ? await findPossibleDuplicates(db, {
          title: String(payload.title ?? ""),
          dateStart: (payload.date_start as string) ?? null,
          countryCode: (payload.country_code as string) ?? null,
          excludeId: s.incident_id ?? undefined,
          includeDemonstration: s.is_demonstration,
        })
      : [];
  return {
    id: s.id,
    reference: s.reference,
    kind: s.kind,
    status: s.status,
    incidentWosId: s.wos_id,
    incidentId: s.incident_id,
    title: String(payload.title ?? s.incident_title ?? "(untitled)"),
    createdAt: s.created_at.toISOString(),
    isDemonstration: s.is_demonstration,
    payload,
    submitterContact: s.submitter_contact,
    possibleDuplicates,
    reviews: reviews.map((r) => ({
      decision: r.decision,
      note: r.note,
      editorName: r.display_name,
      at: r.created_at.toISOString(),
    })),
    auditTrail: trail.map((t) => ({
      action: t.action,
      actorLabel: t.actor_label,
      at: t.at.toISOString(),
    })),
  };
}

export interface EditorIncidentView {
  id: string;
  wosId: string;
  title: string;
  publicationStatus: "draft" | "published" | "withdrawn";
  isDemonstration: boolean;
  location: string | null;
  dateStart: string | null;
  evidence: ReturnType<typeof assessEvidence>;
  sources: {
    id: string;
    title: string;
    publisher: string;
    url: string | null;
    sourceType: string;
    reviewStatus: "pending" | "accepted" | "rejected";
    isAuthoritativeFinding: boolean;
    supportsIncidentFacts: boolean;
    repeats: string[];
  }[];
  casualties: {
    kind: string;
    figureLow: number;
    figureHigh: number;
    includesMissing: boolean;
    sourceTitle: string;
  }[];
  attributions: {
    id: string;
    actorName: string;
    actorWosId: string;
    isLivingPerson: boolean;
    role: string;
    status: string;
    evidence: ReturnType<typeof assessEvidence>;
  }[];
  actors: { id: string; wosId: string; name: string }[];
}

export async function listIncidentsForEditor(
  db: Queryable,
  opts: { includeDemonstration: boolean },
): Promise<
  {
    id: string;
    wosId: string;
    title: string;
    publicationStatus: string;
    isDemonstration: boolean;
  }[]
> {
  const { rows } = await db.query(
    `SELECT id, wos_id, title, publication_status, is_demonstration FROM incidents
      WHERE ($1 OR NOT is_demonstration) ORDER BY updated_at DESC LIMIT 200`,
    [opts.includeDemonstration],
  );
  return rows.map((r) => ({
    id: r.id,
    wosId: r.wos_id,
    title: r.title,
    publicationStatus: r.publication_status,
    isDemonstration: r.is_demonstration,
  }));
}

export async function getIncidentForEditor(
  db: Queryable,
  id: string,
): Promise<EditorIncidentView | null> {
  const { rows } = await db.query("SELECT * FROM incidents WHERE id = $1", [id]);
  const i = rows[0];
  if (!i) return null;
  const { rows: sources } = await db.query(
    "SELECT * FROM evidence_sources WHERE incident_id = $1 ORDER BY created_at, id",
    [id],
  );
  const { rows: rels } = await db.query(
    `SELECT sr.* FROM source_relationships sr JOIN evidence_sources s ON s.id = sr.source_id WHERE s.incident_id = $1`,
    [id],
  );
  const { rows: cas } = await db.query(
    `SELECT cr.*, es.title AS source_title FROM casualty_reports cr
       JOIN evidence_sources es ON es.id = cr.evidence_source_id WHERE cr.incident_id = $1 ORDER BY cr.created_at`,
    [id],
  );
  const { rows: attrs } = await db.query(
    `SELECT a.*, ac.name, ac.wos_id AS actor_wos_id, ac.is_living_person FROM attributions a
       JOIN actors ac ON ac.id = a.actor_id WHERE a.incident_id = $1 ORDER BY a.created_at`,
    [id],
  );
  const { rows: actors } = await db.query(
    "SELECT id, wos_id, name FROM actors WHERE is_demonstration = $1 ORDER BY name LIMIT 500",
    [i.is_demonstration],
  );
  const relationships: StarRelationship[] = rels.map((r) => ({
    sourceId: r.source_id,
    relatedSourceId: r.related_source_id,
    relationship: r.relationship,
  }));
  const star = (list: typeof sources) =>
    assessEvidence(
      list.map((s) => ({
        id: s.id,
        reviewStatus: s.review_status,
        isAuthoritativeFinding: s.is_authoritative_finding,
      })),
      relationships,
    );
  const attributions = [];
  for (const a of attrs) {
    const { rows: links } = await db.query(
      "SELECT evidence_source_id FROM attribution_sources WHERE attribution_id = $1",
      [a.id],
    );
    const ids = new Set(links.map((l) => l.evidence_source_id));
    attributions.push({
      id: a.id,
      actorName: a.name,
      actorWosId: a.actor_wos_id,
      isLivingPerson: a.is_living_person,
      role: a.role,
      status: a.status,
      evidence: star(sources.filter((s) => ids.has(s.id))),
    });
  }
  return {
    id: i.id,
    wosId: i.wos_id,
    title: i.title,
    publicationStatus: i.publication_status,
    isDemonstration: i.is_demonstration,
    location: i.location,
    dateStart: i.date_start,
    evidence: star(sources.filter((s) => s.supports_incident_facts)),
    sources: sources.map((s) => ({
      id: s.id,
      title: s.title,
      publisher: s.publisher,
      url: s.url,
      sourceType: s.source_type,
      reviewStatus: s.review_status,
      isAuthoritativeFinding: s.is_authoritative_finding,
      supportsIncidentFacts: s.supports_incident_facts,
      repeats: rels
        .filter((r) => r.source_id === s.id && r.relationship !== "cites")
        .map((r) => r.related_source_id),
    })),
    casualties: cas.map((c) => ({
      kind: c.kind,
      figureLow: c.figure_low,
      figureHigh: c.figure_high,
      includesMissing: c.includes_missing,
      sourceTitle: c.source_title,
    })),
    attributions,
    actors: actors.map((a) => ({ id: a.id, wosId: a.wos_id, name: a.name })),
  };
}

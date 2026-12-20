import type pg from "pg";
import { withTransaction, type Queryable } from "./db";
import { audit } from "./audit";
import { WosError } from "./errors";
import { isProduction } from "./env";
import { submissionSchema, type ParsedSubmission } from "./validation";
import { findPossibleDuplicates, type DuplicateCandidate } from "./duplicates";

export type SubmissionStatus =
  | "received"
  | "awaiting_review"
  | "under_review"
  | "more_information_requested"
  | "accepted"
  | "rejected_or_withdrawn";

export interface SubmissionReceipt {
  reference: string;
  status: SubmissionStatus;
}

export interface SubmissionOptions {
  /** Whether feedback may target demonstration incidents (never in production). */
  includeDemonstration: boolean;
  /**
   * Engineering use only: marks a new-incident submission as demonstration data.
   * Refused in production. Never exposed through the public website.
   */
  asDemonstration?: boolean;
}

/**
 * Accepts a public submission. It is stored privately and enters the editorial queue.
 * Nothing a visitor submits is ever published automatically.
 */
export async function createSubmission(
  db: pg.Pool,
  rawInput: unknown,
  opts: SubmissionOptions,
): Promise<SubmissionReceipt & { possibleDuplicates: DuplicateCandidate[] }> {
  const parsed = submissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new WosError(
      "validation",
      first ? `${first.path.join(".") || "submission"}: ${first.message}` : "Invalid submission",
    );
  }
  const input: ParsedSubmission = parsed.data;

  return withTransaction(db, async (c) => {
    let incidentId: string | null = null;
    let isDemonstration = false;
    if (opts.asDemonstration) {
      if (isProduction()) {
        throw new WosError(
          "demonstration_blocked",
          "Demonstration data cannot be created in production",
        );
      }
      if (input.kind !== "new_incident") {
        throw new WosError(
          "validation",
          "Only new-incident submissions can be marked as demonstration",
        );
      }
      isDemonstration = true;
    }
    if (input.kind !== "new_incident") {
      const { rows } = await c.query(
        `SELECT id, is_demonstration FROM incidents
          WHERE wos_id = $1 AND publication_status = 'published'`,
        [input.incident_wos_id],
      );
      const inc = rows[0];
      if (!inc || (inc.is_demonstration && !opts.includeDemonstration)) {
        throw new WosError("not_found", "That incident is not in the public register");
      }
      incidentId = inc.id;
      isDemonstration = inc.is_demonstration;
    }

    // Strip transport-only fields; keep the rest as the private payload.
    const { contact, confirms_adult: _a, website: _w, ...payload } = input;
    const { rows } = await c.query(
      `INSERT INTO submissions (kind, incident_id, payload, submitter_contact, submitter_is_anonymous, is_demonstration)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, reference`,
      [
        input.kind,
        incidentId,
        JSON.stringify({ ...payload, responses: [] }),
        contact ?? null,
        !contact,
        isDemonstration,
      ],
    );
    const sub = rows[0];
    await audit(c, {
      actorLabel: "public submitter",
      action: "submission.received",
      entityType: "submission",
      entityId: sub.reference,
      details: { kind: input.kind, anonymous: !contact },
      isDemonstration,
    });

    const possibleDuplicates =
      input.kind === "new_incident"
        ? await findPossibleDuplicates(c, {
            title: input.title,
            dateStart: input.date_start ?? null,
            countryCode: input.country_code ?? null,
            includeDemonstration: isDemonstration,
          })
        : [];

    await c.query("UPDATE submissions SET status = 'awaiting_review' WHERE id = $1", [sub.id]);
    await audit(c, {
      actorLabel: "system",
      action: "submission.queued",
      entityType: "submission",
      entityId: sub.reference,
      details: { possibleDuplicates: possibleDuplicates.map((d) => d.wosId) },
      isDemonstration,
    });
    return { reference: sub.reference, status: "awaiting_review" as const, possibleDuplicates };
  });
}

/** The submitter answers an editor's request for more information, using their reference. */
export async function respondToInformationRequest(
  db: pg.Pool,
  reference: string,
  message: string,
): Promise<SubmissionReceipt> {
  const text = message.trim();
  if (text.length < 5 || text.length > 20000) {
    throw new WosError("validation", "Response must be between 5 and 20,000 characters");
  }
  return withTransaction(db, async (c) => {
    const sub = await lockByReference(c, reference);
    if (sub.status !== "more_information_requested") {
      throw new WosError("invalid_state", "This submission is not waiting for more information");
    }
    await c.query(
      `UPDATE submissions
          SET payload = jsonb_set(payload, '{responses}', coalesce(payload->'responses', '[]'::jsonb) || $2::jsonb),
              status = 'awaiting_review'
        WHERE id = $1`,
      [sub.id, JSON.stringify([{ at: new Date().toISOString(), message: text }])],
    );
    await audit(c, {
      actorLabel: "public submitter",
      action: "submission.responded",
      entityType: "submission",
      entityId: reference,
      isDemonstration: sub.is_demonstration,
    });
    return { reference, status: "awaiting_review" as const };
  });
}

export async function withdrawSubmission(
  db: pg.Pool,
  reference: string,
): Promise<SubmissionReceipt> {
  return withTransaction(db, async (c) => {
    const sub = await lockByReference(c, reference);
    if (!["received", "awaiting_review", "more_information_requested"].includes(sub.status)) {
      throw new WosError("invalid_state", "This submission can no longer be withdrawn");
    }
    await c.query("UPDATE submissions SET status = 'rejected_or_withdrawn' WHERE id = $1", [
      sub.id,
    ]);
    await audit(c, {
      actorLabel: "public submitter",
      action: "submission.withdrawn",
      entityType: "submission",
      entityId: reference,
      isDemonstration: sub.is_demonstration,
    });
    return { reference, status: "rejected_or_withdrawn" as const };
  });
}

/** What a submitter can see about their own submission: status only, never editor identities or notes. */
export async function submissionStatusForSubmitter(
  db: Queryable,
  reference: string,
): Promise<{ reference: string; status: SubmissionStatus; requestNote: string | null } | null> {
  const { rows } = await db.query(
    `SELECT s.reference, s.status,
            (SELECT r.note FROM editorial_reviews r WHERE r.submission_id = s.id
               AND r.decision = 'request_more_information' ORDER BY r.created_at DESC LIMIT 1) AS request_note
       FROM submissions s WHERE s.reference = $1`,
    [reference.trim().toUpperCase()],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    reference: r.reference,
    status: r.status,
    requestNote: r.status === "more_information_requested" ? r.request_note : null,
  };
}

async function lockByReference(c: Queryable, reference: string) {
  const { rows } = await c.query(
    "SELECT id, status, is_demonstration FROM submissions WHERE reference = $1 FOR UPDATE",
    [reference.trim().toUpperCase()],
  );
  if (!rows[0]) throw new WosError("not_found", "No submission with that reference");
  return rows[0] as { id: string; status: SubmissionStatus; is_demonstration: boolean };
}

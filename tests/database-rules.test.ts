/**
 * Hard rules enforced by the database itself, independent of application code.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { freshDatabase, makeEditor, fixtureSubmission } from "./helpers";
import { createSubmission } from "../backend/src/submissions";
import { acceptSubmission, startReview } from "../backend/src/editorial";

let db: pg.Pool;
let incidentId: string;
let submissionId: string;

beforeAll(async () => {
  db = await freshDatabase();
  const editor = await makeEditor(db, "editor");
  const receipt = await createSubmission(db, fixtureSubmission(), { includeDemonstration: false });
  submissionId = (
    await db.query("SELECT id FROM submissions WHERE reference = $1", [receipt.reference])
  ).rows[0].id;
  await startReview(db, editor, submissionId);
  ({ incidentId } = await acceptSubmission(db, editor, submissionId, {
    note: "Accepted for database rule tests.",
    acceptedSourceIndexes: [0],
  }));
});
afterAll(async () => db.end());

const rejects = (p: Promise<unknown>, pattern: RegExp) => expect(p).rejects.toThrow(pattern);

describe("database hard rules", () => {
  it("revisions cannot be edited or deleted", async () => {
    await rejects(db.query("UPDATE revisions SET change_summary = 'x'"), /append-only/);
    await rejects(db.query("DELETE FROM revisions"), /append-only/);
  });

  it("audit history cannot be edited or deleted", async () => {
    await rejects(db.query("UPDATE audit_log SET action = 'x'"), /append-only/);
    await rejects(db.query("DELETE FROM audit_log"), /append-only/);
  });

  it("editorial reviews cannot be edited or deleted", async () => {
    await rejects(db.query("UPDATE editorial_reviews SET note = 'x'"), /append-only/);
    await rejects(db.query("DELETE FROM editorial_reviews"), /append-only/);
  });

  it("the demonstration purge switch cannot delete real history", async () => {
    const c = await db.connect();
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL wos.demo_purge = 'on'");
      await expect(c.query("DELETE FROM revisions")).rejects.toThrow(/append-only/);
    } finally {
      await c.query("ROLLBACK");
      c.release();
    }
  });

  it("an incident cannot be published without an editor's publish review", async () => {
    await rejects(
      db.query(
        "UPDATE incidents SET publication_status = 'published', published_at = now() WHERE id = $1",
        [incidentId],
      ),
      /check|publish/i,
    );
    const { rows } = await db.query(
      "SELECT id FROM editorial_reviews WHERE decision = 'accept' LIMIT 1",
    );
    await rejects(
      db.query(
        "UPDATE incidents SET publication_status = 'published', published_at = now(), published_by_review_id = $2 WHERE id = $1",
        [incidentId, rows[0].id],
      ),
      /publish_incident review/,
    );
  });

  it("an allegation cannot be inserted as established or changed without a review", async () => {
    const actor = (
      await db.query(
        "INSERT INTO actors (name, actor_type) VALUES ('Fixture Org', 'other_organisation') RETURNING id",
      )
    ).rows[0].id;
    await rejects(
      db.query(
        "INSERT INTO attributions (incident_id, actor_id, status) VALUES ($1, $2, 'established')",
        [incidentId, actor],
      ),
      /editorial review/,
    );
    const attr = (
      await db.query(
        "INSERT INTO attributions (incident_id, actor_id) VALUES ($1, $2) RETURNING id",
        [incidentId, actor],
      )
    ).rows[0].id;
    await rejects(
      db.query("UPDATE attributions SET status = 'established' WHERE id = $1", [attr]),
      /editorial review/,
    );
  });

  it("submissions cannot skip review and jump to accepted", async () => {
    const r = await createSubmission(
      db,
      fixtureSubmission({ title: "Second fixture event in Testville" }),
      { includeDemonstration: false },
    );
    await rejects(
      db.query("UPDATE submissions SET status = 'accepted' WHERE reference = $1", [r.reference]),
      /cannot move/,
    );
    await rejects(
      db.query(
        "INSERT INTO submissions (kind, payload, status) VALUES ('new_incident', '{}', 'accepted')",
      ),
      /must start as received/,
    );
  });

  it("a confirmed figure cannot include missing people or be a range", async () => {
    const src = (
      await db.query("SELECT id FROM evidence_sources WHERE incident_id = $1 LIMIT 1", [incidentId])
    ).rows[0].id;
    await rejects(
      db.query(
        `INSERT INTO casualty_reports (incident_id, kind, figure_low, figure_high, includes_missing, evidence_source_id, uncertainty_note)
         VALUES ($1, 'confirmed', 3, 3, true, $2, 'n')`,
        [incidentId, src],
      ),
      /check constraint/,
    );
    await rejects(
      db.query(
        `INSERT INTO casualty_reports (incident_id, kind, figure_low, figure_high, evidence_source_id, uncertainty_note)
         VALUES ($1, 'confirmed', 3, 5, $2, 'n')`,
        [incidentId, src],
      ),
      /check constraint/,
    );
  });

  it("every casualty figure needs a source and an uncertainty explanation", async () => {
    await rejects(
      db.query(
        `INSERT INTO casualty_reports (incident_id, kind, figure_low, figure_high, uncertainty_note)
                VALUES ($1, 'reported', 1, 2, 'n')`,
        [incidentId],
      ),
      /not-null|null value/,
    );
    const src = (
      await db.query("SELECT id FROM evidence_sources WHERE incident_id = $1 LIMIT 1", [incidentId])
    ).rows[0].id;
    await rejects(
      db.query(
        `INSERT INTO casualty_reports (incident_id, kind, figure_low, figure_high, evidence_source_id, uncertainty_note)
                VALUES ($1, 'reported', 1, 2, $2, '  ')`,
        [incidentId, src],
      ),
      /check constraint/,
    );
  });

  it("permanent identifiers cannot be changed", async () => {
    await rejects(
      db.query("UPDATE incidents SET wos_id = 'WOS-I-999999' WHERE id = $1", [incidentId]),
      /permanent identifiers/,
    );
    await rejects(
      db.query("UPDATE incidents SET is_demonstration = true WHERE id = $1", [incidentId]),
      /permanent identifiers/,
    );
  });

  it("issues sequential permanent identifiers and separate demonstration identifiers", async () => {
    const { rows } = await db.query("SELECT wos_id FROM incidents WHERE id = $1", [incidentId]);
    expect(rows[0].wos_id).toBe("WOS-I-000001");
    const demo = await db.query(
      "INSERT INTO incidents (title, cause_slug, is_demonstration) VALUES ('Demo row', 'homicide', true) RETURNING wos_id",
    );
    expect(demo.rows[0].wos_id).toMatch(/^WOS-DEMO-I-\d{6}$/);
  });

  it("assigns the register by incident date: 1 Jan 2027 onward is daily, earlier is historical", async () => {
    const ins = async (d: string | null) =>
      (
        await db.query(
          "INSERT INTO incidents (title, cause_slug, date_start) VALUES ('Register test', 'homicide', $1) RETURNING register",
          [d],
        )
      ).rows[0].register;
    expect(await ins("2026-12-31")).toBe("historical");
    expect(await ins("2027-01-01")).toBe("daily");
    expect(await ins(null)).toBe("historical");
  });

  it("a historical incident submitted in 2027 stays historical", async () => {
    const { rows } = await db.query(
      `INSERT INTO incidents (title, cause_slug, date_start, created_at) VALUES ('Old event found later', 'homicide', '1912-04-15', '2027-03-01')
       RETURNING register`,
    );
    expect(rows[0].register).toBe("historical");
  });

  it("rejects an end date before the start date", async () => {
    await rejects(
      db.query(
        "INSERT INTO incidents (title, cause_slug, date_start, date_end) VALUES ('Bad dates', 'homicide', '2000-02-02', '2000-01-01')",
      ),
      /check constraint/,
    );
  });
});

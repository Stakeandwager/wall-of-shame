import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { freshDatabase, fixtureSubmission, makeEditor } from "./helpers";
import type { Editor } from "../backend/src/editors";
import { createSubmission } from "../backend/src/submissions";
import {
  acceptSubmission,
  createActor,
  createAttribution,
  publishIncident,
  reviewSource,
  setAttributionStatus,
  startReview,
} from "../backend/src/editorial";
import {
  getPublicIncident,
  publicStatistics,
  searchIncidents,
  listPublishedIncidents,
} from "../backend/src/incidents";
import { findPossibleDuplicates } from "../backend/src/duplicates";

let db: pg.Pool;
let editor: Editor, senior: Editor, admin: Editor, demoEditor: Editor;
let incidentId: string;
let wosId: string;
let sources: { id: string; title: string }[];

const visible = { includeDemonstration: false };

beforeAll(async () => {
  db = await freshDatabase();
  editor = await makeEditor(db, "editor");
  senior = await makeEditor(db, "senior_editor");
  admin = await makeEditor(db, "admin");
  demoEditor = await makeEditor(db, "admin", { isDemonstration: true });
  const r = await createSubmission(
    db,
    fixtureSubmission({ contact: "private-submitter@example.test" }),
    visible,
  );
  const subId = (await db.query("SELECT id FROM submissions WHERE reference = $1", [r.reference]))
    .rows[0].id;
  await startReview(db, editor, subId);
  ({ incidentId } = await acceptSubmission(db, editor, subId, {
    note: "Accepted as a draft for testing.",
  }));
  wosId = (await db.query("SELECT wos_id FROM incidents WHERE id = $1", [incidentId])).rows[0]
    .wos_id;
  sources = (
    await db.query("SELECT id, title FROM evidence_sources WHERE incident_id = $1 ORDER BY title", [
      incidentId,
    ])
  ).rows;
});
afterAll(async () => db.end());

describe("publication", () => {
  it("accepted new incidents are drafts and not public", async () => {
    expect(await getPublicIncident(db, wosId, visible)).toBeNull();
  });

  it("an ordinary editor cannot publish", async () => {
    await expect(publishIncident(db, editor, incidentId, "Trying to publish.")).rejects.toThrow(
      /senior editor/,
    );
  });

  it("a senior editor cannot publish without an accepted source", async () => {
    await expect(
      publishIncident(db, senior, incidentId, "Publishing with no sources."),
    ).rejects.toThrow(/accepted source/);
  });

  it("a demonstration account cannot act on real records", async () => {
    await expect(
      reviewSource(db, demoEditor, sources[0]!.id, { accept: true, note: "demo editor" }),
    ).rejects.toThrow(/Demonstration accounts/);
  });

  it("only senior editors may mark an authoritative finding", async () => {
    await expect(
      reviewSource(db, editor, sources[0]!.id, {
        accept: true,
        isAuthoritativeFinding: true,
        note: "authoritative",
      }),
    ).rejects.toThrow(/senior editor/);
  });

  it("a senior editor publishes once a source is accepted", async () => {
    await reviewSource(db, editor, sources[0]!.id, {
      accept: true,
      note: "Checked fixture source A.",
    });
    await publishIncident(db, senior, incidentId, "Fixture published for permission tests.");
    const page = (await getPublicIncident(db, wosId, visible))!;
    expect(page.evidence.stars).toBe(1);
    expect((await publicStatistics(db)).publishedIncidents).toBe(1);
  });
});

describe("attribution", () => {
  let livingAttr: string;
  let orgAttr: string;

  beforeAll(async () => {
    await reviewSource(db, editor, sources[1]!.id, {
      accept: true,
      note: "Checked fixture source B.",
    });
    const person = await createActor(
      db,
      senior,
      { name: "Fixture Person", actorType: "individual", isLivingPerson: true },
      { isDemonstration: false },
    );
    const org = await createActor(
      db,
      senior,
      { name: "Fixture Organisation", actorType: "other_organisation" },
      { isDemonstration: false },
    );
    livingAttr = await createAttribution(db, editor, {
      incidentId,
      actorId: person.id,
      role: "operator",
      sourceIds: [sources[0]!.id, sources[1]!.id],
      note: "Fixture allegation against a living person.",
    });
    orgAttr = await createAttribution(db, editor, {
      incidentId,
      actorId: org.id,
      role: "owner",
      sourceIds: [sources[0]!.id, sources[1]!.id],
      note: "Fixture allegation against an organisation.",
    });
  });

  it("new attributions always start as alleged", async () => {
    const page = (await getPublicIncident(db, wosId, visible))!;
    expect(page.attributions.map((a) => a.status)).toEqual(["alleged", "alleged"]);
  });

  it("an ordinary editor cannot establish responsibility", async () => {
    await expect(
      setAttributionStatus(
        db,
        editor,
        orgAttr,
        "established",
        "Two independent sources agree on this.",
      ),
    ).rejects.toThrow(/senior editor/);
  });

  it("a senior editor can establish responsibility on two independent sources", async () => {
    await setAttributionStatus(
      db,
      senior,
      orgAttr,
      "established",
      "Two independent checked sources agree on this.",
    );
    const page = (await getPublicIncident(db, wosId, visible))!;
    expect(page.attributions.find((a) => a.id === orgAttr)!.status).toBe("established");
  });

  it("establishing responsibility of a living person requires an admin", async () => {
    await expect(
      setAttributionStatus(
        db,
        senior,
        livingAttr,
        "established",
        "Two independent checked sources agree.",
      ),
    ).rejects.toThrow(/requires an admin/);
    await setAttributionStatus(
      db,
      admin,
      livingAttr,
      "disputed",
      "The individual disputes this; recorded as disputed.",
    );
    const page = (await getPublicIncident(db, wosId, visible))!;
    expect(page.attributions.find((a) => a.id === livingAttr)!.status).toBe("disputed");
  });

  it("status changes require a written explanation", async () => {
    await expect(
      setAttributionStatus(db, admin, livingAttr, "unresolved", "short"),
    ).rejects.toThrow(/at least 20/);
  });

  it("one incident with several actors does not change its casualty or evidence totals", async () => {
    const page = (await getPublicIncident(db, wosId, visible))!;
    expect(page.attributions).toHaveLength(2);
    expect(page.evidence.independentSources).toBe(2);
    expect((await publicStatistics(db)).publishedIncidents).toBe(1);
  });
});

describe("privacy", () => {
  it("never exposes submitter contact details or private source notes publicly", async () => {
    await db.query(
      "UPDATE evidence_sources SET private_note = 'PRIVATE-NOTE-MARKER' WHERE incident_id = $1",
      [incidentId],
    );
    const json = JSON.stringify(await getPublicIncident(db, wosId, visible));
    expect(json).not.toContain("private-submitter@example.test");
    expect(json).not.toContain("PRIVATE-NOTE-MARKER");
    expect(json).not.toMatch(/submitter_contact|private_note|audit/);
  });

  it("shows only accepted sources publicly", async () => {
    const page = (await getPublicIncident(db, wosId, visible))!;
    expect(page.sources.map((s) => s.title).sort()).toEqual([
      "Fixture source A",
      "Fixture source B",
    ]);
  });
});

describe("search and duplicates", () => {
  it("finds published incidents by text and by permanent ID", async () => {
    expect((await searchIncidents(db, "bridge Testville", visible)).map((i) => i.wosId)).toEqual([
      wosId,
    ]);
    expect((await searchIncidents(db, wosId, visible)).map((i) => i.wosId)).toEqual([wosId]);
    expect(await searchIncidents(db, "nonexistentword", visible)).toEqual([]);
  });

  it("filters by register", async () => {
    expect((await listPublishedIncidents(db, { ...visible, register: "historical" })).length).toBe(
      1,
    );
    expect(await listPublishedIncidents(db, { ...visible, register: "daily" })).toEqual([]);
  });

  it("flags likely duplicates by similar title or same country and date", async () => {
    const byTitle = await findPossibleDuplicates(db, {
      title: "Fictional bridge failure in Testville",
      dateStart: null,
      countryCode: null,
    });
    expect(byTitle.map((d) => d.wosId)).toContain(wosId);
    const byPlace = await findPossibleDuplicates(db, {
      title: "Completely different words",
      dateStart: "1901-05-05",
      countryCode: "XX",
    });
    expect(byPlace[0]!.reason).toMatch(/same country within 7 days/);
    const none = await findPossibleDuplicates(db, {
      title: "Completely different words",
      dateStart: "1950-01-01",
      countryCode: "XX",
    });
    expect(none).toEqual([]);
  });

  it("a new submission is told about likely duplicates", async () => {
    const r = await createSubmission(db, fixtureSubmission(), visible);
    expect(r.possibleDuplicates.map((d) => d.wosId)).toContain(wosId);
  });
});

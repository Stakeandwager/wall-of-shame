/**
 * Section 3 of the WOS build specification: one fictional demonstration incident travels
 * through the complete workflow, is verified, and is then removed without trace.
 * Each numbered test corresponds to the numbered step in the specification.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { freshDatabase } from "./helpers";
import {
  loadDemonstration,
  purgeDemonstrationData,
  verifyNoDemonstrationData,
  DEMONSTRATION_LABEL,
  type DemonstrationRecord,
} from "../backend/src/demonstration";
import {
  getPublicIncident,
  listCauses,
  listPublishedIncidents,
  publicStatistics,
  searchIncidents,
  type PublicIncident,
} from "../backend/src/incidents";
import {
  createSubmission,
  respondToInformationRequest,
  submissionStatusForSubmitter,
} from "../backend/src/submissions";
import {
  acceptSubmission,
  getSubmissionDetail,
  listQueue,
  rejectSubmission,
  requestMoreInformation,
  setAttributionStatus,
  startReview,
} from "../backend/src/editorial";

const show = { includeDemonstration: true };
const hide = { includeDemonstration: false };

let db: pg.Pool;
let demo: DemonstrationRecord;
let page: PublicIncident;
let correctionRef: string;
let correctionId: string;
let rejectedRef: string;

beforeAll(async () => {
  db = await freshDatabase();
  demo = await loadDemonstration(db);
});
afterAll(async () => db.end());

describe("Demonstration incident: complete workflow", () => {
  it("1. A visitor opens WOS: cause categories load and no demonstration data appears in statistics", async () => {
    const causes = await listCauses(db);
    expect(causes).toHaveLength(9);
    // Category record counts never include demonstration records.
    expect(causes.every((c) => c.publishedRecords === 0)).toBe(true);
    expect(await publicStatistics(db)).toEqual({ publishedIncidents: 0, historical: 0, daily: 0 });
  });

  it("2. The visitor navigates to the cause category and finds the demonstration incident", async () => {
    const list = await listPublishedIncidents(db, {
      ...show,
      causeSlug: "industrial-incidents-and-disasters",
    });
    expect(list.map((i) => i.wosId)).toEqual([demo.wosId]);
    expect(list[0]!.isDemonstration).toBe(true);
    // It is not listed under any other category.
    expect(await listPublishedIncidents(db, { ...show, causeSlug: "terrorism" })).toEqual([]);
  });

  it("3. The visitor opens the demonstration incident", async () => {
    page = (await getPublicIncident(db, demo.wosId, show))!;
    expect(page).not.toBeNull();
    expect(page.wosId).toMatch(/^WOS-DEMO-I-\d{6}$/);
    expect(page.isDemonstration).toBe(true);
    expect(page.title).toMatch(/^DEMONSTRATION/);
    expect(DEMONSTRATION_LABEL).toMatch(/DEMONSTRATION DATA/);
  });

  it("4. The page shows date, location, description and casualty information — figures kept separate", () => {
    expect(page.dateStart).toBe("1850-03-14");
    expect(page.location).toMatch(/Exampleton/);
    expect(page.countryCode).toBe("XX");
    expect(page.description).toMatch(/DEMONSTRATION DATA/);
    expect(page.register).toBe("historical");
    const kinds = page.casualtyGroups.map((g) => g.kind);
    expect(kinds).toEqual(["confirmed", "reported"]);
    const confirmed = page.casualtyGroups[0]!.reports[0]!;
    const reported = page.casualtyGroups[1]!.reports[0]!;
    expect([confirmed.figureLow, confirmed.figureHigh, confirmed.includesMissing]).toEqual([
      7,
      7,
      false,
    ]);
    expect([reported.figureLow, reported.figureHigh, reported.includesMissing]).toEqual([
      9,
      12,
      true,
    ]);
    for (const g of page.casualtyGroups)
      for (const r of g.reports) expect(r.uncertaintyNote).toMatch(/DEMONSTRATION/);
  });

  it("5. The page shows a clearly labelled demonstration actor attribution, still only alleged", () => {
    expect(page.attributions).toHaveLength(1);
    const a = page.attributions[0]!;
    expect(a.actorName).toMatch(/\(fictional\)$/);
    expect(a.actorWosId).toMatch(/^WOS-DEMO-A-/);
    expect(a.status).toBe("alleged");
  });

  it("6. The page shows the sample evidence sources", () => {
    expect(page.sources).toHaveLength(3);
    expect(page.sources.every((s) => s.url?.startsWith("https://example.org/demonstration/"))).toBe(
      true,
    );
    expect(page.sources.filter((s) => s.repeatsEarlierReport)).toHaveLength(1);
  });

  it("7. Evidence strength is calculated and explained — separately for incident and attribution", () => {
    // Incident: an accepted (fictional) official inquiry finding → three stars.
    expect(page.evidence.stars).toBe(3);
    expect(page.evidence.hasAuthoritativeFinding).toBe(true);
    expect(page.evidence.explanation.length).toBeGreaterThan(40);
    // Attribution: a newspaper report and its reprint are ONE independent source → one star.
    const a = page.attributions[0]!.evidence;
    expect(a.acceptedSources).toBe(2);
    expect(a.independentSources).toBe(1);
    expect(a.stars).toBe(1);
    expect(a.explanation).toMatch(/repeats an earlier report/);
  });

  it("7b. Responsibility cannot be established on that one-star evidence", async () => {
    await expect(
      setAttributionStatus(
        db,
        demo.seniorEditor,
        demo.attributionId,
        "established",
        "Attempting to establish on weak evidence.",
      ),
    ).rejects.toThrow(/cannot be established on 1-star evidence/);
  });

  it("8. A visitor submits a correction and additional information", async () => {
    const correction = await createSubmission(
      db,
      {
        kind: "correction",
        incident_wos_id: demo.wosId,
        message: "DEMONSTRATION: the fictional location should name the fictional district.",
        proposed_changes: {
          location: "North District, Exampleton (demonstration location — does not exist)",
        },
        sources: [
          {
            title: "DEMONSTRATION: fictional district map",
            url: "https://example.org/demonstration/map",
            source_type: "archive",
          },
        ],
        contact: "demo-submitter@example.test",
        confirms_adult: true,
      },
      show,
    );
    expect(correction.status).toBe("awaiting_review");
    correctionRef = correction.reference;

    const weak = await createSubmission(
      db,
      {
        kind: "additional_information",
        incident_wos_id: demo.wosId,
        message: "DEMONSTRATION: an unsupported claim with no source at all.",
        confirms_adult: true,
      },
      show,
    );
    rejectedRef = weak.reference;
  });

  it("8b. Submissions about demonstration incidents are refused when demonstrations are hidden", async () => {
    await expect(
      createSubmission(
        db,
        {
          kind: "correction",
          incident_wos_id: demo.wosId,
          message: "Should not be accepted here.",
          confirms_adult: true,
        },
        hide,
      ),
    ).rejects.toThrow(/not in the public register/);
  });

  it("9. The submission enters the private editorial queue and is not public", async () => {
    const queue = await listQueue(db, show);
    const item = queue.find((q) => q.reference === correctionRef)!;
    expect(item.status).toBe("awaiting_review");
    expect(item.isDemonstration).toBe(true);
    correctionId = item.id;
    // Nothing changed on the public page yet.
    const still = (await getPublicIncident(db, demo.wosId, show))!;
    expect(still.location).toMatch(/^Exampleton/);
    // The submitter's contact is visible to editors only.
    const detail = (await getSubmissionDetail(db, correctionId))!;
    expect(detail.submitterContact).toBe("demo-submitter@example.test");
    expect(JSON.stringify(still)).not.toContain("demo-submitter@example.test");
  });

  it("10. An editor reviews the submission", async () => {
    await startReview(db, demo.editor, correctionId);
    expect((await submissionStatusForSubmitter(db, correctionRef))!.status).toBe("under_review");
  });

  it("11a. The editor requests more information; the submitter responds", async () => {
    await requestMoreInformation(
      db,
      demo.editor,
      correctionId,
      "DEMONSTRATION: which fictional map edition is this?",
    );
    const st = (await submissionStatusForSubmitter(db, correctionRef))!;
    expect(st.status).toBe("more_information_requested");
    expect(st.requestNote).toMatch(/map edition/);
    await respondToInformationRequest(
      db,
      correctionRef,
      "DEMONSTRATION: the fictional 1851 edition.",
    );
    expect((await submissionStatusForSubmitter(db, correctionRef))!.status).toBe("awaiting_review");
    await startReview(db, demo.editor, correctionId);
  });

  it("11b. The editor rejects an unsupported submission", async () => {
    const id = (await listQueue(db, show)).find((q) => q.reference === rejectedRef)!.id;
    await startReview(db, demo.editor, id);
    await rejectSubmission(db, demo.editor, id, "DEMONSTRATION: no source supports this claim.");
    expect((await submissionStatusForSubmitter(db, rejectedRef))!.status).toBe(
      "rejected_or_withdrawn",
    );
  });

  it("11c. The editor accepts the correction", async () => {
    const { revisionNumber } = await acceptSubmission(db, demo.editor, correctionId, {
      note: "DEMONSTRATION: correction verified against the fictional map.",
      approvedChanges: {
        location: "North District, Exampleton (demonstration location — does not exist)",
      },
      acceptedSourceIndexes: [0],
    });
    expect(revisionNumber).toBeGreaterThan(1);
    expect((await submissionStatusForSubmitter(db, correctionRef))!.status).toBe("accepted");
  });

  it("12. The approved change appears on the page and in the incident's revision history", async () => {
    const after = (await getPublicIncident(db, demo.wosId, show))!;
    expect(after.location).toMatch(/^North District/);
    expect(after.sources).toHaveLength(4);
    const latest = after.revisions[0]!;
    expect(latest.changeSummary).toMatch(new RegExp(`Correction accepted from ${correctionRef}`));
    expect(latest.changeSummary).toMatch(/changed: location/);
    // Earlier revisions are preserved, newest first, numbered without gaps.
    const nums = after.revisions.map((r) => r.revisionNumber);
    expect(nums).toEqual([...nums].sort((a, b) => b - a));
    expect(nums.at(-1)).toBe(1);
    expect(new Set(nums).size).toBe(nums.length);
    // The previous value is kept in the stored before-state.
    const { rows } = await db.query(
      "SELECT before_state, after_state FROM revisions WHERE incident_id = $1 ORDER BY revision_number DESC LIMIT 1",
      [demo.incidentId],
    );
    expect(rows[0].before_state.incident.location).toMatch(/^Exampleton/);
    expect(rows[0].after_state.incident.location).toMatch(/^North District/);
  });

  it("13. The system records who made each editorial decision and when", async () => {
    const detail = (await getSubmissionDetail(db, correctionId))!;
    expect(detail.reviews.map((r) => r.decision)).toEqual([
      "start_review",
      "request_more_information",
      "start_review",
      "accept",
    ]);
    expect(detail.reviews.every((r) => r.editorName === demo.editor.displayName)).toBe(true);
    expect(detail.reviews.every((r) => !Number.isNaN(Date.parse(r.at)))).toBe(true);
    expect(detail.auditTrail.map((a) => a.action)).toEqual([
      "submission.received",
      "submission.queued",
      "submission.review_started",
      "submission.more_information_requested",
      "submission.responded",
      "submission.review_started",
      "submission.accepted",
    ]);
    const page13 = (await getPublicIncident(db, demo.wosId, show))!;
    expect(page13.revisions[0]!.editorName).toBe(demo.editor.displayName);
  });
});

describe("Demonstration isolation", () => {
  it("is never counted in public statistics", async () => {
    expect((await publicStatistics(db)).publishedIncidents).toBe(0);
    expect((await listCauses(db)).reduce((n, c) => n + c.publishedRecords, 0)).toBe(0);
  });

  it("is invisible to every public read when demonstrations are hidden (production)", async () => {
    expect(await getPublicIncident(db, demo.wosId, hide)).toBeNull();
    expect(await listPublishedIncidents(db, hide)).toEqual([]);
    expect(await searchIncidents(db, "Exampleton", hide)).toEqual([]);
    expect((await searchIncidents(db, "Exampleton", show)).map((i) => i.wosId)).toEqual([
      demo.wosId,
    ]);
  });
});

describe("Demonstration removal", () => {
  it("removes the demonstration incident and every associated record", async () => {
    const removed = await purgeDemonstrationData(db, "test-suite");
    expect(removed.incidents).toBe(1);
    expect(removed.revisions).toBeGreaterThan(5);
    expect(removed.audit_log).toBeGreaterThan(10);
  });

  it("verifies that no demonstration records remain", async () => {
    const { clean, counts } = await verifyNoDemonstrationData(db);
    expect(counts).toMatchObject({
      incidents: 0,
      actors: 0,
      submissions: 0,
      revisions: 0,
      audit_log: 0,
      editors: 0,
    });
    expect(clean).toBe(true);
    expect(await getPublicIncident(db, demo.wosId, show)).toBeNull();
  });

  it("keeps a permanent record that the purge happened", async () => {
    const { rows } = await db.query(
      "SELECT action, details FROM audit_log WHERE action = 'demonstration.purged'",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].details.removed.incidents).toBe(1);
  });

  it("refuses to load demonstration data in production", async () => {
    const prev = process.env.WOS_ENV;
    process.env.WOS_ENV = "production";
    try {
      await expect(loadDemonstration(db)).rejects.toThrow(/cannot be loaded in production/);
    } finally {
      process.env.WOS_ENV = prev;
    }
  });
});

/**
 * DEMONSTRATION DATA — engineering test only.
 *
 * Everything here is fictional. No real person, organisation, place or event is named.
 * The fictional location uses the ISO user-assigned country code "XX", and sources use the
 * reserved example.org domain. Demonstration records:
 *   - carry is_demonstration = true and WOS-DEMO-... identifiers,
 *   - are never counted in public statistics,
 *   - are hidden from every public page when WOS_ENV=production,
 *   - are marked noindex and labelled DEMONSTRATION DATA wherever shown,
 *   - must be removed (purgeDemonstrationData) before production launch.
 */
import type pg from "pg";
import { withTransaction, type Queryable } from "./db";
import { audit } from "./audit";
import { isProduction } from "./env";
import { WosError } from "./errors";
import { createEditor, type Editor } from "./editors";
import { createSubmission } from "./submissions";
import {
  acceptSubmission,
  createActor,
  createAttribution,
  publishIncident,
  recordCasualtyFigure,
  reviewSource,
  startReview,
} from "./editorial";

export const DEMONSTRATION_LABEL =
  "DEMONSTRATION DATA — fictional record for testing. Not a real event.";

export const DEMO_SUBMISSION = {
  kind: "new_incident" as const,
  title: "DEMONSTRATION: Fictional warehouse collapse in Exampleton",
  cause_slug: "industrial-incidents-and-disasters",
  date_start: "1850-03-14",
  country_code: "XX",
  location: "Exampleton, Fictional Province (demonstration location — does not exist)",
  description:
    "DEMONSTRATION DATA. This fictional record describes an invented warehouse collapse in the " +
    "imaginary town of Exampleton. It exists only to test the WOS workflow. No real event, place, " +
    "person or organisation is described.",
  casualty_information: "Demonstration figures only.",
  sources: [
    {
      title: "DEMONSTRATION: Fictional municipal inquiry report",
      publisher: "Exampleton Records Office (fictional)",
      url: "https://example.org/demonstration/inquiry",
      source_type: "inquiry_finding" as const,
      published_on: "1850-06-01",
    },
    {
      title: "DEMONSTRATION: Fictional newspaper account",
      publisher: "The Example Gazette (fictional)",
      url: "https://example.org/demonstration/gazette",
      source_type: "news_report" as const,
      published_on: "1850-03-15",
    },
    {
      title: "DEMONSTRATION: Fictional reprint of the newspaper account",
      publisher: "The Example Weekly (fictional)",
      url: "https://example.org/demonstration/weekly",
      source_type: "news_report" as const,
      published_on: "1850-03-20",
    },
  ],
  confirms_adult: true as const,
};

export const DEMO_EDITORS = [
  {
    email: "demo-editor@example.test",
    displayName: "Demonstration Editor (fictional)",
    role: "editor" as const,
  },
  {
    email: "demo-senior@example.test",
    displayName: "Demonstration Senior Editor (fictional)",
    role: "senior_editor" as const,
  },
];

export interface DemonstrationRecord {
  incidentId: string;
  wosId: string;
  editor: Editor;
  seniorEditor: Editor;
  sourceIds: string[];
  actorId: string;
  attributionId: string;
}

function assertNotProduction(): void {
  if (isProduction()) {
    throw new WosError(
      "demonstration_blocked",
      "Demonstration data cannot be loaded in production",
    );
  }
}

/**
 * Builds the published demonstration incident by driving it through the real workflow:
 * submission → queue → review → acceptance → source review → figures → attribution → publication.
 */
export async function loadDemonstration(db: pg.Pool): Promise<DemonstrationRecord> {
  assertNotProduction();
  const { rows: existing } = await db.query(
    "SELECT count(*)::int AS n FROM incidents WHERE is_demonstration",
  );
  if (existing[0].n > 0) {
    throw new WosError("invalid_state", "Demonstration data is already loaded; remove it first");
  }

  const editor = await createEditor(db, { ...DEMO_EDITORS[0]!, isDemonstration: true });
  const seniorEditor = await createEditor(db, { ...DEMO_EDITORS[1]!, isDemonstration: true });

  const receipt = await createSubmission(db, DEMO_SUBMISSION, {
    includeDemonstration: true,
    asDemonstration: true,
  });
  const { rows: subRows } = await db.query("SELECT id FROM submissions WHERE reference = $1", [
    receipt.reference,
  ]);
  const submissionId = subRows[0].id as string;

  await startReview(db, editor, submissionId);
  const { incidentId } = await acceptSubmission(db, editor, submissionId, {
    note: "Demonstration: fictional submission accepted to test the workflow.",
    acceptedSourceIndexes: [],
  });

  const { rows: srcRows } = await db.query(
    "SELECT id, title FROM evidence_sources WHERE incident_id = $1 ORDER BY published_on",
    [incidentId],
  );
  const byTitle = (needle: string) =>
    srcRows.find((s) => String(s.title).includes(needle))!.id as string;
  const gazette = byTitle("newspaper account");
  const reprint = byTitle("reprint");
  const inquiry = byTitle("inquiry");

  await reviewSource(db, editor, gazette, {
    accept: true,
    note: "Demonstration: fictional original report.",
  });
  await reviewSource(db, editor, reprint, {
    accept: true,
    note: "Demonstration: reprint of the Gazette; not independent.",
    repeatsSourceIds: [gazette],
  });
  await reviewSource(db, seniorEditor, inquiry, {
    accept: true,
    isAuthoritativeFinding: true,
    note: "Demonstration: fictional official inquiry finding.",
  });

  await recordCasualtyFigure(db, editor, {
    incidentId,
    kind: "confirmed",
    figureLow: 7,
    figureHigh: 7,
    includesMissing: false,
    evidenceSourceId: inquiry,
    uncertaintyNote: "DEMONSTRATION figure. Fictional inquiry lists seven named fictional victims.",
  });
  await recordCasualtyFigure(db, editor, {
    incidentId,
    kind: "reported",
    figureLow: 9,
    figureHigh: 12,
    includesMissing: true,
    evidenceSourceId: gazette,
    uncertaintyNote:
      "DEMONSTRATION figure. Fictional newspaper estimate; includes people reported missing whose deaths were never established.",
  });

  const actor = await createActor(
    db,
    seniorEditor,
    {
      name: "Demonstration Storage Company (fictional)",
      actorType: "corporation",
      description:
        "DEMONSTRATION DATA. An invented company used only for testing. It does not exist.",
    },
    { isDemonstration: true },
  );
  const attributionId = await createAttribution(db, seniorEditor, {
    incidentId,
    actorId: actor.id,
    role: "building owner (fictional)",
    sourceIds: [gazette, reprint],
    note: "Demonstration: fictional newspaper alleges the fictional owner ignored structural warnings.",
  });

  await publishIncident(
    db,
    seniorEditor,
    incidentId,
    "Demonstration: published for workflow testing only.",
  );

  const { rows: inc } = await db.query("SELECT wos_id FROM incidents WHERE id = $1", [incidentId]);
  return {
    incidentId,
    wosId: inc[0].wos_id,
    editor,
    seniorEditor,
    sourceIds: [inquiry, gazette, reprint],
    actorId: actor.id,
    attributionId,
  };
}

const DEMO_TABLES = [
  "editors",
  "incidents",
  "actors",
  "submissions",
  "editorial_reviews",
  "evidence_sources",
  "casualty_reports",
  "attributions",
  "revisions",
  "audit_log",
] as const;

export async function countDemonstrationRows(db: Queryable): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const t of DEMO_TABLES) {
    const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${t} WHERE is_demonstration`);
    counts[t] = rows[0].n;
  }
  const { rows: ids } = await db.query(
    `SELECT (SELECT count(*) FROM incidents WHERE wos_id LIKE 'WOS-DEMO-%')
          + (SELECT count(*) FROM actors WHERE wos_id LIKE 'WOS-DEMO-%') AS n`,
  );
  counts["demo_identifiers"] = Number(ids[0].n);
  const { rows: ex } = await db.query(
    `SELECT count(*)::int AS n FROM evidence_sources WHERE url LIKE 'https://example.org/demonstration/%'`,
  );
  counts["demo_source_urls"] = ex[0].n;
  return counts;
}

/**
 * Removes every demonstration row. Append-only tables permit deletion ONLY of demonstration rows,
 * and only inside this transaction where wos.demo_purge is switched on.
 * A permanent (non-demonstration) audit entry records that the purge happened.
 */
export async function purgeDemonstrationData(
  db: pg.Pool,
  performedBy: string,
): Promise<Record<string, number>> {
  return withTransaction(db, async (c) => {
    const before = await countDemonstrationRows(c);
    await c.query("SET LOCAL wos.demo_purge = 'on'");
    await c.query("DELETE FROM casualty_reports WHERE is_demonstration");
    await c.query(
      "DELETE FROM attribution_sources WHERE attribution_id IN (SELECT id FROM attributions WHERE is_demonstration)",
    );
    await c.query("DELETE FROM attributions WHERE is_demonstration");
    await c.query("DELETE FROM revisions WHERE is_demonstration");
    await c.query(
      `UPDATE incidents SET publication_status = 'withdrawn', published_by_review_id = NULL
        WHERE is_demonstration`,
    );
    await c.query("DELETE FROM editorial_reviews WHERE is_demonstration");
    await c.query("DELETE FROM evidence_sources WHERE is_demonstration");
    await c.query("DELETE FROM submissions WHERE is_demonstration");
    await c.query("DELETE FROM incidents WHERE is_demonstration");
    await c.query("DELETE FROM actors WHERE is_demonstration");
    await c.query("DELETE FROM audit_log WHERE is_demonstration");
    await c.query("DELETE FROM editors WHERE is_demonstration");
    await c.query("RESET wos.demo_purge");
    await audit(c, {
      actorLabel: performedBy,
      action: "demonstration.purged",
      entityType: "system",
      entityId: "demonstration",
      details: { removed: before },
      isDemonstration: false,
    });
    const after = await countDemonstrationRows(c);
    const leftover = Object.entries(after).filter(([, n]) => n > 0);
    if (leftover.length) {
      throw new Error(
        `Demonstration purge incomplete: ${JSON.stringify(Object.fromEntries(leftover))}`,
      );
    }
    return before;
  });
}

export async function verifyNoDemonstrationData(
  db: Queryable,
): Promise<{ clean: boolean; counts: Record<string, number> }> {
  const counts = await countDemonstrationRows(db);
  return { clean: Object.values(counts).every((n) => n === 0), counts };
}

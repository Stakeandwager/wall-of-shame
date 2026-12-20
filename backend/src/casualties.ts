/**
 * Casualty figures are displayed side by side, grouped by kind.
 * They are NEVER summed, averaged or merged into a single headline number.
 */

export type CasualtyKind = "confirmed" | "estimated" | "reported" | "disputed";

export interface CasualtyReport {
  id: string;
  kind: CasualtyKind;
  figureLow: number;
  figureHigh: number;
  includesMissing: boolean;
  uncertaintyNote: string;
  sourceTitle: string;
  sourcePublisher: string;
  reviewStatus: "pending" | "accepted" | "rejected";
}

export const CASUALTY_KIND_LABELS: Record<CasualtyKind, { label: string; meaning: string }> = {
  confirmed: {
    label: "Confirmed deaths",
    meaning:
      "Deaths individually established, for example by named victim lists or official records.",
  },
  estimated: {
    label: "Estimated deaths",
    meaning: "A range calculated by researchers or officials using a stated method.",
  },
  reported: {
    label: "Reported deaths",
    meaning:
      "Figures reported by media or other sources that have not been independently established.",
  },
  disputed: {
    label: "Disputed figures",
    meaning: "Figures that credible sources contest.",
  },
};

export const CASUALTY_ORDER: CasualtyKind[] = ["confirmed", "estimated", "reported", "disputed"];

export function formatFigure(r: Pick<CasualtyReport, "figureLow" | "figureHigh">): string {
  const fmt = (n: number) => n.toLocaleString("en-GB");
  return r.figureLow === r.figureHigh
    ? fmt(r.figureLow)
    : `${fmt(r.figureLow)}–${fmt(r.figureHigh)}`;
}

/** Groups accepted reports by kind, preserving every figure separately. */
export function groupCasualtyReports(
  reports: CasualtyReport[],
): { kind: CasualtyKind; label: string; meaning: string; reports: CasualtyReport[] }[] {
  const accepted = reports.filter((r) => r.reviewStatus === "accepted");
  return CASUALTY_ORDER.map((kind) => ({
    kind,
    ...CASUALTY_KIND_LABELS[kind],
    reports: accepted.filter((r) => r.kind === kind),
  })).filter((g) => g.reports.length > 0);
}

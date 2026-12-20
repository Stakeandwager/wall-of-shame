import { describe, expect, it } from "vitest";
import { formatFigure, groupCasualtyReports, type CasualtyReport } from "../backend/src/casualties";

const r = (
  id: string,
  kind: CasualtyReport["kind"],
  low: number,
  high: number,
  status: CasualtyReport["reviewStatus"] = "accepted",
): CasualtyReport => ({
  id,
  kind,
  figureLow: low,
  figureHigh: high,
  includesMissing: false,
  uncertaintyNote: "note",
  sourceTitle: "s",
  sourcePublisher: "p",
  reviewStatus: status,
});

describe("casualty figures", () => {
  it("keeps every estimate separate and never sums them", () => {
    const groups = groupCasualtyReports([
      r("1", "estimated", 100, 150),
      r("2", "estimated", 300, 400),
      r("3", "confirmed", 90, 90),
    ]);
    expect(groups.map((g) => g.kind)).toEqual(["confirmed", "estimated"]);
    const est = groups.find((g) => g.kind === "estimated")!;
    expect(est.reports).toHaveLength(2);
    expect(est.reports.map((x) => [x.figureLow, x.figureHigh])).toEqual([
      [100, 150],
      [300, 400],
    ]);
    // No group carries an aggregated total.
    expect(Object.keys(est)).not.toContain("total");
  });

  it("excludes figures that have not been accepted", () => {
    expect(groupCasualtyReports([r("1", "reported", 5, 5, "pending")])).toEqual([]);
  });

  it("formats single figures and ranges", () => {
    expect(formatFigure({ figureLow: 7, figureHigh: 7 })).toBe("7");
    expect(formatFigure({ figureLow: 1200, figureHigh: 1500 })).toBe("1,200–1,500");
  });
});

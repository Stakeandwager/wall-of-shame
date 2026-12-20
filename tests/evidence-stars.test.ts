import { describe, expect, it } from "vitest";
import { assessEvidence, STAR_LEVELS, type StarSource } from "../backend/src/evidence-stars";

const src = (id: string, over: Partial<StarSource> = {}): StarSource => ({
  id,
  reviewStatus: "accepted",
  isAuthoritativeFinding: false,
  ...over,
});

describe("evidence stars", () => {
  it("gives zero stars when nothing has been accepted", () => {
    expect(assessEvidence([], []).stars).toBe(0);
    const a = assessEvidence(
      [src("a", { reviewStatus: "pending" }), src("b", { reviewStatus: "rejected" })],
      [],
    );
    expect(a.stars).toBe(0);
    expect(a.explanation).toMatch(/awaiting editorial review/);
  });

  it("gives one star for one accepted source", () => {
    expect(assessEvidence([src("a")], []).stars).toBe(1);
  });

  it("gives two stars for two independent sources", () => {
    expect(assessEvidence([src("a"), src("b")], []).stars).toBe(2);
  });

  it("does not let a republished copy increase strength", () => {
    const a = assessEvidence(
      [src("a"), src("b")],
      [{ sourceId: "b", relatedSourceId: "a", relationship: "republishes" }],
    );
    expect(a.stars).toBe(1);
    expect(a.independentSources).toBe(1);
    expect(a.repeatedSources).toBe(1);
    expect(a.explanation).toMatch(/repeats an earlier report/);
  });

  it("treats many articles repeating one original as a single source", () => {
    const sources = ["orig", "c1", "c2", "c3", "c4"].map((id) => src(id));
    const rels = ["c1", "c2", "c3", "c4"].map((id) => ({
      sourceId: id,
      relatedSourceId: "orig",
      relationship: "same_original" as const,
    }));
    expect(assessEvidence(sources, rels).stars).toBe(1);
  });

  it("merges chains of republication transitively", () => {
    const a = assessEvidence(
      [src("a"), src("b"), src("c"), src("d")],
      [
        { sourceId: "b", relatedSourceId: "a", relationship: "republishes" },
        { sourceId: "c", relatedSourceId: "b", relationship: "republishes" },
      ],
    );
    expect(a.independentSources).toBe(2);
    expect(a.stars).toBe(2);
  });

  it("does not merge sources that merely cite each other", () => {
    const a = assessEvidence(
      [src("a"), src("b")],
      [{ sourceId: "b", relatedSourceId: "a", relationship: "cites" }],
    );
    expect(a.stars).toBe(2);
  });

  it("gives three stars for three independent sources", () => {
    expect(assessEvidence([src("a"), src("b"), src("c")], []).stars).toBe(3);
  });

  it("gives three stars for an accepted authoritative finding", () => {
    expect(assessEvidence([src("a", { isAuthoritativeFinding: true })], []).stars).toBe(3);
  });

  it("ignores an authoritative finding that has not been accepted", () => {
    expect(
      assessEvidence([src("a", { isAuthoritativeFinding: true, reviewStatus: "pending" })], [])
        .stars,
    ).toBe(0);
  });

  it("explains every level in ordinary language", () => {
    for (const level of [0, 1, 2, 3] as const) {
      expect(STAR_LEVELS[level].label.length).toBeGreaterThan(5);
      expect(STAR_LEVELS[level].meaning.length).toBeGreaterThan(30);
    }
  });

  it("depends only on sources — the function takes no deaths, votes or popularity input", () => {
    expect(assessEvidence.length).toBe(2);
  });
});

/**
 * Evidence stars measure the strength of evidence ONLY.
 * They never reflect the number of deaths, popularity, article counts, votes or notoriety.
 * They are not legal verdicts and not probabilities.
 *
 * Incident evidence and attribution evidence are scored separately by calling this
 * function with the relevant set of sources.
 */

export type StarLevel = 0 | 1 | 2 | 3;

export interface StarSource {
  id: string;
  reviewStatus: "pending" | "accepted" | "rejected";
  isAuthoritativeFinding: boolean;
}

export interface StarRelationship {
  sourceId: string;
  relatedSourceId: string;
  relationship: "republishes" | "same_original" | "cites";
}

export interface StarAssessment {
  stars: StarLevel;
  label: string;
  explanation: string;
  acceptedSources: number;
  independentSources: number;
  repeatedSources: number;
  hasAuthoritativeFinding: boolean;
}

export const STAR_LEVELS: Record<StarLevel, { label: string; meaning: string }> = {
  0: {
    label: "Insufficiently verified",
    meaning:
      "WOS editors have not yet accepted any source for this. It may be true, but it has not been checked.",
  },
  1: {
    label: "Limited corroboration",
    meaning:
      "One independent source, checked by an editor, supports this. A single source can be mistaken.",
  },
  2: {
    label: "Multiple independent sources",
    meaning:
      "Two separate sources that did not copy each other, both checked by an editor, support this.",
  },
  3: {
    label: "Strong corroboration or authoritative finding",
    meaning:
      "Three or more independent checked sources agree, or a court judgment or official inquiry has made a finding.",
  },
};

/** Groups sources that are not independent of each other (union-find). */
function countIndependentGroups(ids: string[], relationships: StarRelationship[]): number {
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    // path compression
    let cur = x;
    while (parent.get(cur) !== root) {
      const next = parent.get(cur)!;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  for (const r of relationships) {
    // "cites" does not make two sources the same report; only copies and shared originals merge.
    if (r.relationship === "cites") continue;
    if (!parent.has(r.sourceId) || !parent.has(r.relatedSourceId)) continue;
    const a = find(r.sourceId);
    const b = find(r.relatedSourceId);
    if (a !== b) parent.set(a, b);
  }
  return new Set(ids.map(find)).size;
}

export function assessEvidence(
  sources: StarSource[],
  relationships: StarRelationship[],
): StarAssessment {
  const accepted = sources.filter((s) => s.reviewStatus === "accepted");
  const independent = countIndependentGroups(
    accepted.map((s) => s.id),
    relationships,
  );
  const hasAuthoritativeFinding = accepted.some((s) => s.isAuthoritativeFinding);

  let stars: StarLevel;
  if (hasAuthoritativeFinding || independent >= 3) stars = 3;
  else if (independent === 2) stars = 2;
  else if (independent === 1) stars = 1;
  else stars = 0;

  const repeated = accepted.length - independent;
  const parts: string[] = [STAR_LEVELS[stars].meaning];
  if (accepted.length > 0) {
    parts.push(
      `${accepted.length} accepted source${accepted.length === 1 ? "" : "s"}, ` +
        `${independent} independent.` +
        (repeated > 0
          ? repeated === 1
            ? " 1 repeats an earlier report and does not add strength."
            : ` ${repeated} repeat earlier reports and do not add strength.`
          : ""),
    );
  }
  const pending = sources.filter((s) => s.reviewStatus === "pending").length;
  if (pending > 0) {
    parts.push(
      `${pending} further source${pending === 1 ? " is" : "s are"} awaiting editorial review and not yet counted.`,
    );
  }

  return {
    stars,
    label: STAR_LEVELS[stars].label,
    explanation: parts.join(" "),
    acceptedSources: accepted.length,
    independentSources: independent,
    repeatedSources: repeated,
    hasAuthoritativeFinding,
  };
}

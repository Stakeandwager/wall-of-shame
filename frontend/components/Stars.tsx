import type { StarAssessment } from "@wos/backend";

/** Evidence strength only. Not deaths, popularity, votes or a verdict. */
export function Stars({ evidence, heading }: { evidence: StarAssessment; heading?: string }) {
  return (
    <div>
      {heading ? <h3>{heading}</h3> : null}
      <div className="stars">
        <span className="stars-glyphs" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <span key={n} className={n <= evidence.stars ? "" : "off"}>
              ★
            </span>
          ))}
        </span>
        <span className="stars-label">
          <span className="visually-hidden">Evidence strength: </span>
          {evidence.stars} of 3 — {evidence.label}
        </span>
      </div>
      <p className="explain">{evidence.explanation}</p>
    </div>
  );
}

import { STAR_LEVELS } from "@wos/backend";

export const metadata = { title: "Evidence standards" };

export default function EvidenceStandardsPage() {
  return (
    <>
      <h1>Evidence standards</h1>
      <p>
        Every record shows evidence stars.{" "}
        <strong>Stars measure the strength of the evidence, and nothing else.</strong>
      </p>
      <div className="notice">
        <p>
          Stars never represent the number of deaths, popularity, the number of articles, public
          votes, notoriety, or a score for any person. They are not a legal verdict and not a
          probability.
        </p>
      </div>
      <h2>The four levels</h2>
      <table className="figures">
        <thead>
          <tr>
            <th scope="col">Stars</th>
            <th scope="col">Meaning</th>
          </tr>
        </thead>
        <tbody>
          {([0, 1, 2, 3] as const).map((n) => (
            <tr key={n}>
              <td className="figure">
                <span aria-hidden="true">{"★".repeat(n) || "—"}</span>
                <span className="visually-hidden">{n} stars</span>
              </td>
              <td>
                <strong>{STAR_LEVELS[n].label}.</strong> {STAR_LEVELS[n].meaning}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Independent sources</h2>
      <p>
        Ten articles repeating the same original report count as <strong>one</strong> source.
        Editors record when a source copies or relies on an earlier report, and those copies do not
        raise the evidence level.
      </p>
      <h2>Two separate assessments</h2>
      <p>
        The facts of an incident (that it happened, when, where, how many died) and each claim about
        who was responsible are assessed separately. An incident can be well documented while
        responsibility remains unknown.
      </p>
      <h2>Authoritative findings</h2>
      <p>
        A court judgment or official inquiry finding can raise evidence to three stars. Only a
        senior editor can mark a source as an authoritative finding. Findings can still be wrong or
        later overturned, and records are corrected when that happens.
      </p>
      <h2>File integrity</h2>
      <p>
        Where WOS stores files, it may record a cryptographic fingerprint to detect whether a file
        has changed. A fingerprint shows a file is unchanged; it does not show that what the file
        says is true.
      </p>
    </>
  );
}

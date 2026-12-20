import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatFigure, getPublicIncident, type PublicSource } from "@wos/backend";
import { db, visibility } from "@/lib/server";
import {
  ATTRIBUTION_STATUS,
  SOURCE_TYPE_LABELS,
  formatDate,
  formatDateRange,
  formatTimestamp,
} from "@/lib/format";
import { Stars } from "@/components/Stars";
import { DemoBanner } from "@/components/DemoBanner";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ wosId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { wosId } = await params;
  const incident = await getPublicIncident(db(), wosId, visibility());
  if (!incident) return { title: "Record not found" };
  return {
    title: `${incident.title} (${incident.wosId})`,
    // Demonstration records must never be indexed as real incidents.
    robots: incident.isDemonstration ? { index: false, follow: false } : undefined,
  };
}

function SourceItem({ s }: { s: PublicSource }) {
  return (
    <li>
      {s.url ? (
        <a href={s.url} rel="noopener noreferrer nofollow" target="_blank">
          {s.title}
        </a>
      ) : (
        s.title
      )}
      <div className="small">
        {[
          s.publisher,
          SOURCE_TYPE_LABELS[s.sourceType] ?? s.sourceType,
          s.publishedOn ? formatDate(s.publishedOn) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        {s.isAuthoritativeFinding ? " · Authoritative finding" : ""}
        {s.repeatsEarlierReport ? " · Repeats an earlier report (not counted as independent)" : ""}
      </div>
    </li>
  );
}

export default async function IncidentPage({ params }: Params) {
  const { wosId } = await params;
  const i = await getPublicIncident(db(), wosId, visibility());
  if (!i) notFound();

  return (
    <article>
      {i.isDemonstration ? <DemoBanner /> : null}
      <p className="eyebrow">
        <Link href={`/causes/${i.causeSlug}`}>{i.causeName}</Link> ·{" "}
        {i.register === "daily" ? "Daily Register" : "Historical Archive"}
      </p>
      <h1>{i.title}</h1>

      <dl className="incident-meta">
        <dt>WOS ID</dt>
        <dd className="mono">{i.wosId}</dd>
        <dt>Date of incident</dt>
        <dd>{formatDateRange(i.dateStart, i.dateEnd, i.datePrecision)}</dd>
        <dt>Location</dt>
        <dd>
          {i.location ?? "Unknown"}
          {i.countryCode ? (
            <span className="small">
              {" "}
              ({i.countryCode === "XX" ? "fictional location" : i.countryCode})
            </span>
          ) : null}
        </dd>
        {i.dateReported ? (
          <>
            <dt>First reported</dt>
            <dd>{formatDate(i.dateReported)}</dd>
          </>
        ) : null}
        <dt>Published</dt>
        <dd>{i.publishedAt ? formatTimestamp(i.publishedAt) : "—"}</dd>
        <dt>Last updated</dt>
        <dd>{formatTimestamp(i.updatedAt)}</dd>
      </dl>

      <section className="section" aria-labelledby="h-desc">
        <h2 id="h-desc">What happened</h2>
        {i.description.split(/\n{2,}/).map((p, n) => (
          <p key={n}>{p}</p>
        ))}
        <Stars evidence={i.evidence} heading="Strength of evidence for these facts" />
      </section>

      <section className="section" aria-labelledby="h-deaths">
        <h2 id="h-deaths">Deaths</h2>
        {i.casualtyGroups.length === 0 ? (
          <p>No casualty figure has been verified yet.</p>
        ) : (
          <>
            <p className="small">
              Different figures are shown separately. WOS never adds or averages them. Missing
              people are not counted as deaths unless their deaths have been established.
            </p>
            <table className="figures">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Figure</th>
                  <th scope="col">Source</th>
                  <th scope="col">Uncertainty</th>
                </tr>
              </thead>
              <tbody>
                {i.casualtyGroups.flatMap((g) =>
                  g.reports.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <strong>{g.label}</strong>
                        <div className="small">{g.meaning}</div>
                      </td>
                      <td className="figure">
                        {formatFigure(r)}
                        {r.includesMissing ? (
                          <div className="small">includes people reported missing</div>
                        ) : null}
                      </td>
                      <td>
                        {r.sourceTitle}
                        {r.sourcePublisher ? (
                          <div className="small">{r.sourcePublisher}</div>
                        ) : null}
                      </td>
                      <td>{r.uncertaintyNote}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </>
        )}
        {i.casualtyUncertainty ? (
          <p>
            <strong>About these figures:</strong> {i.casualtyUncertainty}
          </p>
        ) : null}
      </section>

      <section className="section" aria-labelledby="h-resp">
        <h2 id="h-resp">Responsibility</h2>
        <p className="small">
          Responsibility is recorded separately from the facts of what happened. A documented death
          does not by itself establish who caused it.
        </p>
        {i.attributions.length === 0 ? (
          <p>No responsibility claim has been recorded.</p>
        ) : (
          i.attributions.map((a) => {
            const st = ATTRIBUTION_STATUS[a.status]!;
            return (
              <div
                key={a.id}
                style={{
                  borderTop: "1px solid var(--rule)",
                  paddingTop: "0.8rem",
                  marginTop: "0.8rem",
                }}
              >
                <h3 style={{ marginTop: 0 }}>
                  {a.actorName} <span className="small mono">{a.actorWosId}</span>
                </h3>
                <p>
                  <span className={`badge ${a.status}`}>{st.label}</span> · {a.role}
                </p>
                <p className="small">{st.meaning}</p>
                {a.statusExplanation ? <p>{a.statusExplanation}</p> : null}
                <Stars
                  evidence={a.evidence}
                  heading="Strength of evidence for this responsibility claim"
                />
                {a.sources.length ? (
                  <ol className="sources">
                    {a.sources.map((s) => (
                      <SourceItem key={s.id} s={s} />
                    ))}
                  </ol>
                ) : null}
              </div>
            );
          })
        )}
      </section>

      <section className="section" aria-labelledby="h-src">
        <h2 id="h-src">Evidence and sources</h2>
        {i.sources.length === 0 ? (
          <p>No sources have been accepted yet.</p>
        ) : (
          <ol className="sources">
            {i.sources.map((s) => (
              <SourceItem key={s.id} s={s} />
            ))}
          </ol>
        )}
        <p className="small">
          <Link href="/evidence-standards">How WOS assesses evidence</Link>
        </p>
      </section>

      {i.editorialNotes ? (
        <section className="section" aria-labelledby="h-notes">
          <h2 id="h-notes">Editorial notes</h2>
          <p>{i.editorialNotes}</p>
        </section>
      ) : null}

      <section className="section" aria-labelledby="h-hist">
        <h2 id="h-hist">Correction history</h2>
        <p className="small">Every change to this record is listed. Nothing is erased.</p>
        <ol className="history">
          {i.revisions.map((r) => (
            <li key={r.revisionNumber}>
              <strong>Revision {r.revisionNumber}</strong> · {formatTimestamp(r.createdAt)} ·{" "}
              {r.editorName}
              <div>{r.changeSummary}</div>
            </li>
          ))}
        </ol>
      </section>

      <section className="section" aria-labelledby="h-help">
        <h2 id="h-help">Can you add to or correct this record?</h2>
        <p>
          <Link className="button" href={`/submit?incident=${i.wosId}&kind=correction`}>
            Submit a correction
          </Link>{" "}
          <Link
            className="button secondary"
            href={`/submit?incident=${i.wosId}&kind=additional_information`}
          >
            Add information or evidence
          </Link>
        </p>
      </section>
    </article>
  );
}

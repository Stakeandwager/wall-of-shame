import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSubmissionDetail, listCauses } from "@wos/backend";
import { db } from "@/lib/server";
import { requireEditor } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { EditorBar } from "@/components/EditorBar";
import { DemoBanner } from "@/components/DemoBanner";
import { formatTimestamp } from "@/lib/format";
import { acceptAction, rejectAction, requestInfoAction, startReviewAction } from "../../actions";

export const dynamic = "force-dynamic";

type Src = {
  title: string;
  publisher?: string;
  url?: string;
  source_type?: string;
  published_on?: string;
};
const FIELDS = [
  "title",
  "location",
  "description",
  "date_start",
  "date_end",
  "casualty_uncertainty",
] as const;

export default async function SubmissionReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const editor = await requireEditor();
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const s = await getSubmissionDetail(db(), id);
  if (!s) notFound();
  const payload = s.payload as Record<string, unknown> & {
    sources?: Src[];
    proposed_changes?: Record<string, string>;
    responses?: { at: string; message: string }[];
  };
  const sources = payload.sources ?? [];
  const proposed = payload.proposed_changes ?? {};
  const causes = s.kind === "new_incident" ? await listCauses(db()) : [];
  const open = s.status === "under_review";

  return (
    <>
      <EditorBar editor={editor} msg={sp.msg} err={sp.err} />
      {s.isDemonstration ? <DemoBanner /> : null}
      <p className="eyebrow">Submission {s.kind.replace(/_/g, " ")}</p>
      <h1 className="mono" style={{ fontFamily: "inherit" }}>
        {s.reference}
      </h1>
      <dl className="incident-meta">
        <dt>Status</dt>
        <dd>
          <strong>{s.status.replace(/_/g, " ")}</strong>
        </dd>
        <dt>Received</dt>
        <dd>{formatTimestamp(s.createdAt)}</dd>
        <dt>Record</dt>
        <dd>
          {s.incidentId ? (
            <Link href={`/editor/incidents/${s.incidentId}`} className="mono">
              {s.incidentWosId}
            </Link>
          ) : (
            "New incident"
          )}
        </dd>
        <dt>Submitter contact</dt>
        <dd>
          {s.submitterContact ?? <em>Anonymous</em>}{" "}
          <span className="small">(private — never published)</span>
        </dd>
      </dl>

      {s.possibleDuplicates.length ? (
        <div className="notice">
          <p>
            <strong>Possible duplicates</strong>
          </p>
          <ul className="plain">
            {s.possibleDuplicates.map((d) => (
              <li key={d.wosId}>
                <span className="mono">{d.wosId}</span> {d.title}{" "}
                <span className="small">({d.reason})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="section">
        <h2>Submission</h2>
        {typeof payload.message === "string" ? <p>{payload.message}</p> : null}
        {s.kind === "new_incident" ? (
          <dl className="incident-meta">
            {(
              [
                "title",
                "cause_slug",
                "date_start",
                "date_end",
                "country_code",
                "location",
                "description",
                "casualty_information",
                "responsibility_information",
              ] as const
            ).map((k) =>
              payload[k] ? (
                <Fragment key={k}>
                  <dt>{k.replace(/_/g, " ")}</dt>
                  <dd>{String(payload[k])}</dd>
                </Fragment>
              ) : null,
            )}
          </dl>
        ) : null}
        {Object.keys(proposed).length ? (
          <>
            <h3>Proposed changes</h3>
            <pre className="payload">{JSON.stringify(proposed, null, 2)}</pre>
          </>
        ) : null}
        <h3>Sources submitted</h3>
        {sources.length === 0 ? (
          <p>None.</p>
        ) : (
          <ol className="sources">
            {sources.map((src, n) => (
              <li key={n}>
                {src.title}{" "}
                {src.url ? (
                  <a href={src.url} rel="noopener noreferrer nofollow" target="_blank">
                    {src.url}
                  </a>
                ) : null}
                <div className="small">
                  {[src.publisher, src.source_type, src.published_on].filter(Boolean).join(" · ")}
                </div>
              </li>
            ))}
          </ol>
        )}
        {payload.responses?.length ? (
          <>
            <h3>Submitter responses</h3>
            {payload.responses.map((r, n) => (
              <p key={n}>
                <span className="small">{formatTimestamp(r.at)}</span>
                <br />
                {r.message}
              </p>
            ))}
          </>
        ) : null}
      </section>

      <h2>Decision</h2>
      {s.status === "awaiting_review" ? (
        <form action={startReviewAction}>
          <input type="hidden" name="id" value={s.id} />
          <button type="submit">Start review</button>
        </form>
      ) : null}
      {open ? (
        <div className="actions">
          <form action={acceptAction}>
            <h3>Accept</h3>
            <input type="hidden" name="id" value={s.id} />
            {s.kind === "new_incident" ? (
              <>
                <p className="small">
                  Creates a <strong>draft</strong>. A senior editor must publish it separately.
                </p>
                <label htmlFor="cause_slug">Cause category</label>
                <select
                  id="cause_slug"
                  name="cause_slug"
                  defaultValue={String(payload.cause_slug ?? "other-and-unknown")}
                >
                  {causes.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              FIELDS.filter((k) => proposed[k] !== undefined).map((k) => (
                <div key={k}>
                  <label className="check">
                    <input type="checkbox" name={`apply_${k}`} defaultChecked /> Apply change to{" "}
                    {k.replace(/_/g, " ")}
                  </label>
                  <textarea
                    name={`change_${k}`}
                    defaultValue={proposed[k]}
                    style={{ minHeight: "3rem" }}
                  />
                </div>
              ))
            )}
            {sources.map((src, n) => (
              <label key={n} className="check">
                <input type="checkbox" name="accept_source" value={n} /> Source {n + 1} checked and
                accepted: {src.title}
              </label>
            ))}
            <p className="small">Unticked sources are kept as pending for later review.</p>
            <label htmlFor="accept-note">Editorial note (public in the correction history)</label>
            <textarea id="accept-note" name="note" required minLength={10} />
            <p>
              <button type="submit">Accept</button>
            </p>
          </form>
          <form action={requestInfoAction}>
            <h3>Request more information</h3>
            <input type="hidden" name="id" value={s.id} />
            <label htmlFor="req-note">Question for the submitter</label>
            <textarea id="req-note" name="note" required minLength={10} />
            <p>
              <button type="submit" className="secondary">
                Send request
              </button>
            </p>
          </form>
          <form action={rejectAction}>
            <h3>Reject</h3>
            <input type="hidden" name="id" value={s.id} />
            <label htmlFor="rej-note">Reason (kept in the audit history)</label>
            <textarea id="rej-note" name="note" required minLength={10} />
            <p>
              <button type="submit" className="danger">
                Reject
              </button>
            </p>
          </form>
        </div>
      ) : null}
      {s.status === "more_information_requested" ? (
        <div className="actions">
          <p className="notice">Waiting for the submitter to respond.</p>
          <form action={rejectAction}>
            <input type="hidden" name="id" value={s.id} />
            <label htmlFor="rej2">Reject instead — reason</label>
            <textarea id="rej2" name="note" required minLength={10} />
            <p>
              <button type="submit" className="danger">
                Reject
              </button>
            </p>
          </form>
        </div>
      ) : null}

      <section className="section">
        <h2>Editorial decisions</h2>
        {s.reviews.length === 0 ? (
          <p>None yet.</p>
        ) : (
          <ol className="history">
            {s.reviews.map((r, n) => (
              <li key={n}>
                <strong>{r.decision.replace(/_/g, " ")}</strong> · {r.editorName} ·{" "}
                {formatTimestamp(r.at)}
                {r.note ? <div>{r.note}</div> : null}
              </li>
            ))}
          </ol>
        )}
        <h3>Audit trail</h3>
        <ol className="history">
          {s.auditTrail.map((a, n) => (
            <li key={n}>
              {a.action} · {a.actorLabel} · {formatTimestamp(a.at)}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { formatFigure, getIncidentForEditor } from "@wos/backend";
import { db } from "@/lib/server";
import { requireEditor } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { EditorBar } from "@/components/EditorBar";
import { DemoBanner } from "@/components/DemoBanner";
import { Stars } from "@/components/Stars";
import {
  attributionAction,
  attributionStatusAction,
  casualtyAction,
  publishAction,
  reviewSourceAction,
  withdrawAction,
} from "../../actions";

export const dynamic = "force-dynamic";

export default async function IncidentEditorPage({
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
  const i = await getIncidentForEditor(db(), id);
  if (!i) notFound();
  const accepted = i.sources.filter((s) => s.reviewStatus === "accepted");

  return (
    <>
      <EditorBar editor={editor} msg={sp.msg} err={sp.err} />
      {i.isDemonstration ? <DemoBanner /> : null}
      <p className="eyebrow">
        <span className="mono">{i.wosId}</span> · {i.publicationStatus}
      </p>
      <h1>{i.title}</h1>
      {i.publicationStatus === "published" ? (
        <p>
          <Link href={`/incidents/${i.wosId}`}>View public page</Link>
        </p>
      ) : null}

      <section className="section">
        <h2>Publication</h2>
        <Stars evidence={i.evidence} heading="Incident evidence" />
        {i.publicationStatus !== "published" ? (
          <form action={publishAction}>
            <input type="hidden" name="incident_id" value={i.id} />
            <p className="small">
              Requires a senior editor and at least one accepted source supporting the incident
              facts.
            </p>
            <label htmlFor="pub-note">Publication note</label>
            <textarea id="pub-note" name="note" required minLength={10} />
            <p>
              <button type="submit">Publish</button>
            </p>
          </form>
        ) : (
          <form action={withdrawAction}>
            <input type="hidden" name="incident_id" value={i.id} />
            <label htmlFor="wd-note">Withdraw from public view — reason</label>
            <textarea id="wd-note" name="note" required minLength={10} />
            <p>
              <button type="submit" className="danger">
                Withdraw
              </button>
            </p>
          </form>
        )}
      </section>

      <section className="section">
        <h2>Sources</h2>
        {i.sources.length === 0 ? (
          <p>No sources.</p>
        ) : (
          i.sources.map((s) => (
            <div key={s.id} style={{ borderTop: "1px solid var(--rule)", padding: "0.7rem 0" }}>
              <strong>{s.title}</strong>{" "}
              <span className="small">
                [{s.reviewStatus}
                {s.isAuthoritativeFinding ? ", authoritative" : ""}
                {s.repeats.length ? ", repeats another source" : ""}]
              </span>
              <div className="small">
                {[s.publisher, s.sourceType].filter(Boolean).join(" · ")}{" "}
                {s.url ? (
                  <a href={s.url} rel="noopener noreferrer nofollow" target="_blank">
                    {s.url}
                  </a>
                ) : null}
              </div>
              {s.reviewStatus === "pending" ? (
                <form action={reviewSourceAction} style={{ marginTop: "0.5rem" }}>
                  <input type="hidden" name="incident_id" value={i.id} />
                  <input type="hidden" name="source_id" value={s.id} />
                  <label className="check">
                    <input type="checkbox" name="supports_incident_facts" defaultChecked /> Supports
                    the incident facts
                  </label>
                  <label className="check">
                    <input type="checkbox" name="authoritative" /> Authoritative finding (court
                    judgment or official inquiry; senior editor only)
                  </label>
                  {i.sources.filter((o) => o.id !== s.id).length ? (
                    <>
                      <p className="small" style={{ margin: "0.5rem 0 0" }}>
                        This source only repeats (not independent of):
                      </p>
                      {i.sources
                        .filter((o) => o.id !== s.id)
                        .map((o) => (
                          <label key={o.id} className="check">
                            <input type="checkbox" name="repeats" value={o.id} /> {o.title}
                          </label>
                        ))}
                    </>
                  ) : null}
                  <label htmlFor={`n-${s.id}`}>Review note</label>
                  <input id={`n-${s.id}`} name="note" type="text" required minLength={5} />
                  <p>
                    <button type="submit" name="decision" value="accept">
                      Accept source
                    </button>{" "}
                    <button type="submit" name="decision" value="reject" className="secondary">
                      Reject source
                    </button>
                  </p>
                </form>
              ) : null}
            </div>
          ))
        )}
      </section>

      <section className="section">
        <h2>Casualty figures</h2>
        {i.casualties.length === 0 ? (
          <p>None recorded.</p>
        ) : (
          <ul className="plain">
            {i.casualties.map((c, n) => (
              <li key={n}>
                {c.kind}: <strong>{formatFigure(c)}</strong>
                {c.includesMissing ? " (includes missing)" : ""} — {c.sourceTitle}
              </li>
            ))}
          </ul>
        )}
        {accepted.length ? (
          <form action={casualtyAction}>
            <h3>Record a figure</h3>
            <input type="hidden" name="incident_id" value={i.id} />
            <label htmlFor="kind">Type</label>
            <select id="kind" name="kind" defaultValue="reported">
              <option value="confirmed">Confirmed (single number, no missing people)</option>
              <option value="estimated">Estimated</option>
              <option value="reported">Reported</option>
              <option value="disputed">Disputed</option>
            </select>
            <label htmlFor="low">Figure (or lowest)</label>
            <input
              id="low"
              name="low"
              type="text"
              inputMode="numeric"
              required
              style={{ maxWidth: "10rem" }}
            />
            <label htmlFor="high">Highest (leave empty for a single figure)</label>
            <input
              id="high"
              name="high"
              type="text"
              inputMode="numeric"
              style={{ maxWidth: "10rem" }}
            />
            <label className="check">
              <input type="checkbox" name="includes_missing" /> Includes people reported missing
            </label>
            <label htmlFor="cs">Source</label>
            <select id="cs" name="source_id">
              {accepted.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <label htmlFor="cn">Uncertainty explanation (public)</label>
            <textarea id="cn" name="note" required minLength={10} />
            <p>
              <button type="submit">Record figure</button>
            </p>
          </form>
        ) : (
          <p className="small">Accept a source before recording figures.</p>
        )}
      </section>

      <section className="section">
        <h2>Responsibility</h2>
        {i.attributions.map((a) => (
          <div key={a.id} style={{ borderTop: "1px solid var(--rule)", padding: "0.7rem 0" }}>
            <strong>{a.actorName}</strong> <span className="mono small">{a.actorWosId}</span> —{" "}
            {a.role} · <span className={`badge ${a.status}`}>{a.status}</span>
            {a.isLivingPerson ? (
              <span className="small"> · living person: establishing requires an admin</span>
            ) : null}
            <Stars evidence={a.evidence} />
            <form action={attributionStatusAction}>
              <input type="hidden" name="incident_id" value={i.id} />
              <input type="hidden" name="attribution_id" value={a.id} />
              <label htmlFor={`st-${a.id}`}>Change status</label>
              <select id={`st-${a.id}`} name="status" defaultValue={a.status}>
                {["alleged", "established", "disputed", "unresolved", "rejected"].map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
              <label htmlFor={`ex-${a.id}`}>Public explanation</label>
              <textarea id={`ex-${a.id}`} name="explanation" required minLength={20} />
              <p>
                <button type="submit">Change status</button>
              </p>
            </form>
          </div>
        ))}
        <form action={attributionAction}>
          <h3>Record a responsibility claim</h3>
          <p className="small">
            New claims are always recorded as &ldquo;alleged&rdquo; (or &ldquo;unresolved&rdquo; for
            unknown actors).
          </p>
          <input type="hidden" name="incident_id" value={i.id} />
          <input type="hidden" name="is_demonstration" value={String(i.isDemonstration)} />
          <label htmlFor="actor_id">Existing actor</label>
          <select id="actor_id" name="actor_id" defaultValue="">
            <option value="">— Create a new actor below —</option>
            {i.actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.wosId})
              </option>
            ))}
          </select>
          <fieldset>
            <legend>New actor</legend>
            <label htmlFor="actor_name">Name</label>
            <input id="actor_name" name="actor_name" type="text" />
            <label htmlFor="actor_type">Type</label>
            <select id="actor_type" name="actor_type" defaultValue="unknown">
              {[
                "individual",
                "armed_group",
                "government",
                "state_institution",
                "corporation",
                "other_organisation",
                "unknown",
              ].map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, " ")}
                </option>
              ))}
            </select>
            <label className="check">
              <input type="checkbox" name="living" /> Living individual (heightened review)
            </label>
            <label htmlFor="actor_description">Description</label>
            <textarea
              id="actor_description"
              name="actor_description"
              style={{ minHeight: "3rem" }}
            />
          </fieldset>
          <label htmlFor="role">Role in the incident</label>
          <input id="role" name="role" type="text" placeholder="for example: building owner" />
          {i.sources.length ? (
            <p className="small" style={{ marginBottom: 0 }}>
              Sources supporting this claim:
            </p>
          ) : null}
          {i.sources.map((s) => (
            <label key={s.id} className="check">
              <input type="checkbox" name="source" value={s.id} /> {s.title} [{s.reviewStatus}]
            </label>
          ))}
          <label htmlFor="an">Note</label>
          <textarea id="an" name="note" required minLength={10} />
          <p>
            <button type="submit">Record claim</button>
          </p>
        </form>
      </section>
    </>
  );
}

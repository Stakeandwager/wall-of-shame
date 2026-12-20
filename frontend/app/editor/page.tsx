import Link from "next/link";
import { listIncidentsForEditor, listQueue } from "@wos/backend";
import { db, visibility } from "@/lib/server";
import { requireEditor } from "@/lib/auth";
import { EditorBar } from "@/components/EditorBar";
import { DemoTag } from "@/components/DemoBanner";
import { formatTimestamp } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  received: "Received",
  awaiting_review: "Awaiting review",
  under_review: "Under review",
  more_information_requested: "More information requested",
  accepted: "Accepted",
  rejected_or_withdrawn: "Rejected or withdrawn",
};

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ closed?: string; msg?: string; err?: string }>;
}) {
  const editor = await requireEditor();
  const sp = await searchParams;
  const queue = await listQueue(db(), { ...visibility(), includeClosed: sp.closed === "1" });
  const incidents = await listIncidentsForEditor(db(), visibility());
  return (
    <>
      <EditorBar editor={editor} msg={sp.msg} err={sp.err} />
      <h1>Submission queue</h1>
      <p className="small">
        {sp.closed === "1" ? (
          <Link href="/editor">Show open submissions only</Link>
        ) : (
          <Link href="/editor?closed=1">Include accepted and rejected</Link>
        )}
      </p>
      {queue.length === 0 ? (
        <p className="notice">No submissions are waiting.</p>
      ) : (
        <table className="queue">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Kind</th>
              <th>About</th>
              <th>Status</th>
              <th>Received</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((q) => (
              <tr key={q.id}>
                <td>
                  <Link className="mono" href={`/editor/submissions/${q.id}`}>
                    {q.reference}
                  </Link>
                </td>
                <td>{q.kind.replace(/_/g, " ")}</td>
                <td>
                  {q.isDemonstration ? (
                    <>
                      <DemoTag />{" "}
                    </>
                  ) : null}
                  {q.title}
                  {q.incidentWosId ? <div className="small mono">{q.incidentWosId}</div> : null}
                </td>
                <td>{STATUS[q.status]}</td>
                <td className="small">{formatTimestamp(q.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>Records</h2>
      {incidents.length === 0 ? (
        <p className="notice">No records yet.</p>
      ) : (
        <table className="queue">
          <thead>
            <tr>
              <th>WOS ID</th>
              <th>Title</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((i) => (
              <tr key={i.id}>
                <td>
                  <Link className="mono" href={`/editor/incidents/${i.id}`}>
                    {i.wosId}
                  </Link>
                </td>
                <td>
                  {i.isDemonstration ? (
                    <>
                      <DemoTag />{" "}
                    </>
                  ) : null}
                  {i.title}
                </td>
                <td>{i.publicationStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

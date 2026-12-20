import { submissionStatusForSubmitter } from "@wos/backend";
import { db } from "@/lib/server";
import { RespondForm } from "./RespondForm";
import { withdrawAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Submission status" };

const LABELS: Record<string, string> = {
  received: "Received",
  awaiting_review: "Awaiting review",
  under_review: "Under review",
  more_information_requested: "More information requested",
  accepted: "Accepted",
  rejected_or_withdrawn: "Not accepted, or withdrawn",
};

export default async function StatusPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; updated?: string }>;
}) {
  const { ref = "", updated } = await searchParams;
  const status = ref.trim() ? await submissionStatusForSubmitter(db(), ref) : null;
  return (
    <>
      <h1>Check a submission</h1>
      <form className="search" action="/submit/status">
        <label htmlFor="ref" className="visually-hidden">
          Reference
        </label>
        <input id="ref" name="ref" type="text" defaultValue={ref} placeholder="SUB-…" />
        <button type="submit">Check</button>
      </form>
      {ref.trim() && !status ? <p className="error">No submission has that reference.</p> : null}
      {status ? (
        <section className="section">
          {updated ? <p className="success">Your answer has been sent to the editors.</p> : null}
          <p>
            Reference <span className="mono">{status.reference}</span>
          </p>
          <p>
            Status: <strong>{LABELS[status.status]}</strong>
          </p>
          {status.status === "accepted" ? (
            <p>
              An editor accepted your submission. Accepted changes are shown in the record&rsquo;s
              correction history.
            </p>
          ) : null}
          {status.status === "more_information_requested" ? (
            <>
              <h2>The editors ask</h2>
              <blockquote>{status.requestNote}</blockquote>
              <RespondForm reference={status.reference} />
            </>
          ) : null}
          {["received", "awaiting_review", "more_information_requested"].includes(status.status) ? (
            <form action={withdrawAction}>
              <input type="hidden" name="ref" value={status.reference} />
              <button type="submit" className="secondary">
                Withdraw this submission
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

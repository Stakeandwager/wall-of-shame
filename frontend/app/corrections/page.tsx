import Link from "next/link";

export const metadata = { title: "Corrections" };

export default function CorrectionsPage() {
  return (
    <>
      <h1>Corrections</h1>
      <p>
        If a record is wrong or incomplete, please tell us. Use the &ldquo;Submit a
        correction&rdquo; button at the bottom of the record, or{" "}
        <Link href="/submit">submit a new incident</Link>.
      </p>
      <h2>What happens next</h2>
      <ol>
        <li>
          You receive a reference. Keep it: you can use it to{" "}
          <Link href="/submit/status">check the status</Link> and answer any questions from the
          editors.
        </li>
        <li>An editor reviews the correction and its evidence.</li>
        <li>
          If it is accepted, the record is updated and the change appears in its correction history.
        </li>
      </ol>
      <h2>Nothing is erased</h2>
      <p>
        WOS keeps every version of every record. A correction adds a new entry to the history; it
        never deletes the old one. The system that stores this history does not allow past entries
        to be changed or removed.
      </p>
      <h2>People and organisations named in a record</h2>
      <p>
        If you or your organisation is named in a record, you can respond through the same
        correction process. Responses are reviewed with particular care, and claims about living
        people receive heightened review.
      </p>
    </>
  );
}

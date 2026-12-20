import Link from "next/link";
import { getPublicIncident, listCauses } from "@wos/backend";
import { db, visibility } from "@/lib/server";
import { DemoBanner } from "@/components/DemoBanner";
import { FeedbackForm, NewIncidentForm } from "./SubmissionForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Submit" };

export default async function SubmitPage({
  searchParams,
}: {
  searchParams: Promise<{ incident?: string; kind?: string }>;
}) {
  const sp = await searchParams;
  const intro = (
    <div className="notice">
      <p>
        <strong>Nothing you send is published automatically.</strong> An editor reviews every
        submission, may ask you for more information, and decides whether to accept it.
      </p>
      <p>
        Please do not include private details about people who are not public figures unless they
        are essential. Do not upload graphic images.
      </p>
      <p>
        Already sent something? <Link href="/submit/status">Check its status</Link>.
      </p>
    </div>
  );

  if (sp.incident) {
    const incident = await getPublicIncident(db(), sp.incident, visibility());
    if (!incident) {
      return (
        <>
          <h1>Submit information</h1>
          <p className="error">That record is not in the public register.</p>
        </>
      );
    }
    const kind = sp.kind === "correction" ? "correction" : "additional_information";
    return (
      <>
        {incident.isDemonstration ? <DemoBanner /> : null}
        <h1>{kind === "correction" ? "Submit a correction" : "Add information or evidence"}</h1>
        <p>
          About: <Link href={`/incidents/${incident.wosId}`}>{incident.title}</Link>{" "}
          <span className="mono small">{incident.wosId}</span>
        </p>
        {intro}
        <FeedbackForm incidentWosId={incident.wosId} kind={kind} />
      </>
    );
  }

  const causes = await listCauses(db());
  return (
    <>
      <h1>Submit an incident</h1>
      {intro}
      <p>
        To correct or add to an existing record, use the buttons at the bottom of that
        record&rsquo;s page.
      </p>
      <NewIncidentForm causes={causes} />
    </>
  );
}

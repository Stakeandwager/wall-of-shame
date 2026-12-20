import { listPublishedIncidents } from "@wos/backend";
import { db, visibility } from "@/lib/server";
import { IncidentList } from "@/components/IncidentList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Daily Register" };

export default async function DailyRegisterPage() {
  const items = await listPublishedIncidents(db(), { ...visibility(), register: "daily" });
  return (
    <>
      <h1>Daily Register</h1>
      <p>Incidents that occurred on or after 1 January 2027.</p>
      <p className="small">
        Each record distinguishes when the incident happened, when it was first reported, when it
        was submitted, reviewed and published, and when it was last updated.
      </p>
      <IncidentList
        items={items}
        empty="The Daily Register begins on 1 January 2027. No records have been published yet."
      />
    </>
  );
}

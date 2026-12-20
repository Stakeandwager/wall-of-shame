import { listPublishedIncidents } from "@wos/backend";
import { db, visibility } from "@/lib/server";
import { IncidentList } from "@/components/IncidentList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Historical Archive" };

export default async function ArchivePage() {
  const items = await listPublishedIncidents(db(), { ...visibility(), register: "historical" });
  return (
    <>
      <h1>Historical Archive</h1>
      <p>
        Deaths and incidents from the earliest periods that can be responsibly documented.
        Historical records often rest on incomplete evidence; every record states its uncertainty
        and limitations. WOS does not invent a &ldquo;first&rdquo; casualty or perpetrator.
      </p>
      <p className="small">
        An incident belongs here if it occurred before 1 January 2027 — even if it was discovered or
        submitted later.
      </p>
      <IncidentList
        items={items}
        empty="Research is underway. No historical records have been published yet."
      />
    </>
  );
}

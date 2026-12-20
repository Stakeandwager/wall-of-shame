import { notFound } from "next/navigation";
import { getCause, listPublishedIncidents } from "@wos/backend";
import { db, visibility } from "@/lib/server";
import { IncidentList } from "@/components/IncidentList";

export const dynamic = "force-dynamic";

export default async function CausePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const cause = await getCause(db(), slug);
  if (!cause) notFound();
  const items = await listPublishedIncidents(db(), { ...visibility(), causeSlug: slug });
  return (
    <>
      <p className="eyebrow">Cause category</p>
      <h1>{cause.name}</h1>
      <p>{cause.description}</p>
      <IncidentList
        items={items}
        empty="Research is underway. No records in this category have been published yet."
      />
    </>
  );
}

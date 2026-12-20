import Link from "next/link";
import type { IncidentSummary } from "@wos/backend";
import { formatDateRange } from "@/lib/format";
import { DemoTag } from "./DemoBanner";

export function IncidentList({ items, empty }: { items: IncidentSummary[]; empty: string }) {
  if (items.length === 0) {
    return (
      <div className="notice">
        <p>{empty}</p>
      </div>
    );
  }
  return (
    <ul className="incident-list">
      {items.map((i) => (
        <li key={i.wosId}>
          {i.isDemonstration ? (
            <>
              <DemoTag />{" "}
            </>
          ) : null}
          <Link href={`/incidents/${i.wosId}`}>{i.title}</Link>
          <div className="small">
            <span className="mono">{i.wosId}</span> ·{" "}
            {formatDateRange(i.dateStart, i.dateEnd, i.datePrecision)}
            {i.location ? ` · ${i.location}` : ""}
          </div>
        </li>
      ))}
    </ul>
  );
}

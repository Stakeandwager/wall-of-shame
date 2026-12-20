import Link from "next/link";
import { listCauses } from "@wos/backend";
import { db } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const causes = await listCauses(db());
  return (
    <>
      <section className="hero">
        <p className="eyebrow">WOS — Wall of Shame</p>
        <h1>THE HUMAN CASUALTY REGISTER</h1>
        <p className="principle">
          Every death deserves a record. Every attribution deserves evidence.
        </p>
        <p>
          WOS records who died, what happened, who was responsible where evidence establishes it,
          and where the information comes from.
        </p>
        <form className="search" action="/search" role="search">
          <label htmlFor="q" className="visually-hidden">
            Search the register
          </label>
          <input id="q" name="q" type="search" placeholder="Search by place, event or WOS ID" />
          <button type="submit">Search</button>
        </form>
      </section>

      <h2>Browse by cause</h2>
      <div className="grid">
        {causes.map((c) => (
          <Link key={c.slug} href={`/causes/${c.slug}`} className="card">
            <h3>{c.name}</h3>
            <p>{c.description}</p>
            <p className="status">
              {c.publishedRecords === 0
                ? "Research underway — no records published yet."
                : `${c.publishedRecords} published record${c.publishedRecords === 1 ? "" : "s"}`}
            </p>
          </Link>
        ))}
      </div>

      <h2>The register</h2>
      <div className="grid">
        <Link href="/archive" className="card">
          <h3>Historical Archive</h3>
          <p>
            Deaths and incidents from the earliest periods that can be responsibly documented, with
            their uncertainties stated.
          </p>
        </Link>
        <Link href="/daily-register" className="card">
          <h3>Daily Register</h3>
          <p>Incidents occurring from 1 January 2027 onward.</p>
        </Link>
        <Link href="/submit" className="card">
          <h3>Submit an incident</h3>
          <p>
            Send information, evidence or a correction. Every submission is reviewed by an editor
            before anything is published.
          </p>
        </Link>
      </div>

      <h2>How WOS works</h2>
      <div className="grid">
        <Link href="/methodology" className="card">
          <h3>Methodology</h3>
          <p>How records are researched, reviewed and published.</p>
        </Link>
        <Link href="/evidence-standards" className="card">
          <h3>Evidence standards</h3>
          <p>What the evidence stars mean — and what they never mean.</p>
        </Link>
        <Link href="/corrections" className="card">
          <h3>Corrections</h3>
          <p>How to correct a record, and how every change stays visible.</p>
        </Link>
        <Link href="/learn" className="card">
          <h3>Educational resources</h3>
          <p>Understanding fact, allegation and uncertainty.</p>
        </Link>
        <Link href="/about" className="card">
          <h3>About WOS</h3>
          <p>What WOS is, and what it is not.</p>
        </Link>
      </div>
    </>
  );
}

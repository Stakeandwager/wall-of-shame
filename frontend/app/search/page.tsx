import { searchIncidents } from "@wos/backend";
import { db, visibility } from "@/lib/server";
import { IncidentList } from "@/components/IncidentList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Search" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const results = q.trim() ? await searchIncidents(db(), q, visibility()) : [];
  return (
    <>
      <h1>Search the register</h1>
      <form className="search" action="/search" role="search">
        <label htmlFor="q" className="visually-hidden">
          Search
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Place, event or WOS ID"
        />
        <button type="submit">Search</button>
      </form>
      {q.trim() ? (
        <>
          <h2>Results for &ldquo;{q}&rdquo;</h2>
          <IncidentList items={results} empty="No published records match this search." />
        </>
      ) : null}
    </>
  );
}

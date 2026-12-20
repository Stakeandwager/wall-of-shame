import type { Queryable } from "./db";

export interface DuplicateCandidate {
  wosId: string;
  title: string;
  dateStart: string | null;
  countryCode: string | null;
  reason: string;
  isDemonstration: boolean;
}

/**
 * Flags existing incidents that may describe the same event. Advisory only: an editor decides.
 * Matches on similar titles, or on the same country within seven days of the same date.
 */
export async function findPossibleDuplicates(
  db: Queryable,
  q: {
    title: string;
    dateStart: string | null;
    countryCode: string | null;
    excludeId?: string;
    /** Real submissions are never compared against demonstration records. */
    includeDemonstration?: boolean;
  },
): Promise<DuplicateCandidate[]> {
  const { rows } = await db.query(
    `SELECT wos_id, title, date_start, country_code, is_demonstration,
            similarity(title, $1) AS sim,
            ($2::date IS NOT NULL AND $3::text IS NOT NULL AND country_code = $3
              AND date_start BETWEEN $2::date - 7 AND $2::date + 7) AS near
       FROM incidents
      WHERE publication_status <> 'withdrawn'
        AND ($4::uuid IS NULL OR id <> $4::uuid)
        AND ($5 OR NOT is_demonstration)
        AND (similarity(title, $1) >= 0.35
             OR ($2::date IS NOT NULL AND $3::text IS NOT NULL AND country_code = $3
                 AND date_start BETWEEN $2::date - 7 AND $2::date + 7))
      ORDER BY sim DESC LIMIT 10`,
    [q.title, q.dateStart, q.countryCode, q.excludeId ?? null, q.includeDemonstration ?? false],
  );
  return rows.map((r) => ({
    wosId: r.wos_id,
    title: r.title,
    dateStart: r.date_start,
    countryCode: r.country_code,
    isDemonstration: r.is_demonstration,
    reason: [
      r.sim >= 0.35 ? `similar title (${Math.round(r.sim * 100)}%)` : null,
      r.near ? "same country within 7 days" : null,
    ]
      .filter(Boolean)
      .join("; "),
  }));
}

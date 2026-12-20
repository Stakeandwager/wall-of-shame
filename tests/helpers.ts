import pg from "pg";
import { migrate } from "../backend/src/migrate";
import { createEditor, type Editor, type EditorRole } from "../backend/src/editors";

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://wos@localhost:54329/wos_test";

/** Fresh pool against a freshly rebuilt schema. */
export async function freshDatabase(): Promise<pg.Pool> {
  const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL, max: 5 });
  await pool.query("DROP SCHEMA IF EXISTS public CASCADE");
  await pool.query("CREATE SCHEMA public");
  await migrate(pool);
  return pool;
}

let counter = 0;
export async function makeEditor(
  pool: pg.Pool,
  role: EditorRole,
  opts: { isDemonstration?: boolean } = {},
): Promise<Editor> {
  counter += 1;
  return createEditor(pool, {
    email: `${role}-${counter}@wos.test`,
    displayName: `Test ${role} ${counter}`,
    role,
    isDemonstration: opts.isDemonstration ?? false,
  });
}

/** A neutral fictional fixture used by non-demonstration tests. Lives only in the test database. */
export const fixtureSubmission = (overrides: Record<string, unknown> = {}) => ({
  kind: "new_incident",
  title: "Test fixture: fictional bridge failure in Testville",
  cause_slug: "industrial-incidents-and-disasters",
  date_start: "1901-05-02",
  country_code: "XX",
  location: "Testville (fictional)",
  description: "Fictional test fixture. Not a real event.",
  sources: [
    {
      title: "Fixture source A",
      publisher: "Fixture Press A",
      url: "https://example.org/a",
      source_type: "news_report",
    },
    {
      title: "Fixture source B",
      publisher: "Fixture Press B",
      url: "https://example.org/b",
      source_type: "ngo_report",
    },
    {
      title: "Fixture source C",
      publisher: "Fixture Press C",
      url: "https://example.org/c",
      source_type: "news_report",
    },
  ],
  confirms_adult: true,
  ...overrides,
});

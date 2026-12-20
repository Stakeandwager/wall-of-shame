import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type pg from "pg";
import { withTransaction } from "./db";

export const MIGRATIONS_DIR =
  process.env.WOS_MIGRATIONS_DIR ?? path.resolve(process.cwd(), "database/migrations");

/** Applies every pending migration in filename order, each in its own transaction. */
export async function migrate(db: pg.Pool, dir = MIGRATIONS_DIR): Promise<string[]> {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const files = (await readdir(dir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  const applied = new Set(
    (await db.query<{ filename: string }>("SELECT filename FROM schema_migrations")).rows.map(
      (r) => r.filename,
    ),
  );
  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    await withTransaction(db, async (c) => {
      await c.query(sql);
      await c.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
    });
    ran.push(file);
  }
  return ran;
}

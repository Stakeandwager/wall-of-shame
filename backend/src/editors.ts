import type { Queryable } from "./db";
import { WosError } from "./errors";

export type EditorRole = "editor" | "senior_editor" | "admin";

export interface Editor {
  id: string;
  email: string;
  displayName: string;
  role: EditorRole;
  isDemonstration: boolean;
}

const RANK: Record<EditorRole, number> = { editor: 1, senior_editor: 2, admin: 3 };

export function hasRole(editor: Editor, minimum: EditorRole): boolean {
  return RANK[editor.role] >= RANK[minimum];
}

export function requireRole(editor: Editor, minimum: EditorRole, action: string): void {
  if (!hasRole(editor, minimum)) {
    throw new WosError("forbidden", `${action} requires the ${minimum.replace("_", " ")} role`);
  }
}

function toEditor(r: Record<string, unknown>): Editor {
  return {
    id: r.id as string,
    email: r.email as string,
    displayName: r.display_name as string,
    role: r.role as EditorRole,
    isDemonstration: r.is_demonstration as boolean,
  };
}

export async function getActiveEditorByEmail(db: Queryable, email: string): Promise<Editor | null> {
  const { rows } = await db.query("SELECT * FROM editors WHERE email = $1 AND active", [email]);
  return rows[0] ? toEditor(rows[0]) : null;
}

export async function getEditor(db: Queryable, id: string): Promise<Editor | null> {
  const { rows } = await db.query("SELECT * FROM editors WHERE id = $1 AND active", [id]);
  return rows[0] ? toEditor(rows[0]) : null;
}

export async function createEditor(
  db: Queryable,
  e: { email: string; displayName: string; role: EditorRole; isDemonstration?: boolean },
): Promise<Editor> {
  const { rows } = await db.query(
    `INSERT INTO editors (email, display_name, role, is_demonstration) VALUES ($1, $2, $3, $4) RETURNING *`,
    [e.email, e.displayName, e.role, e.isDemonstration ?? false],
  );
  return toEditor(rows[0]);
}

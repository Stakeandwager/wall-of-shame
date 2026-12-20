/**
 * Creates an editor account: npm run editor:create -- email "Display Name" role
 * role is one of: editor, senior_editor, admin
 */
import { getPool, closePool } from "../backend/src/db";
import { createEditor, type EditorRole } from "../backend/src/editors";

const [email, displayName, role = "editor"] = process.argv.slice(2);
if (!email || !displayName || !["editor", "senior_editor", "admin"].includes(role)) {
  console.error(
    'Usage: npm run editor:create -- <email> "<Display Name>" <editor|senior_editor|admin>',
  );
  process.exit(1);
}
createEditor(getPool(), { email, displayName, role: role as EditorRole })
  .then((e) => console.log(`Created ${e.role} ${e.email}`))
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(closePool);

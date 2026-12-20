import Link from "next/link";
import type { Editor } from "@wos/backend";
import { signOutAction } from "@/app/editor/actions";

export function EditorBar({ editor, msg, err }: { editor: Editor; msg?: string; err?: string }) {
  return (
    <>
      <div className="editor-strip" style={{ margin: "-2rem 0 1.5rem" }}>
        <div className="wrap" style={{ padding: "0.5rem 0" }}>
          <span>
            Editorial — signed in as <strong>{editor.displayName}</strong> (
            {editor.role.replace("_", " ")})
          </span>
          <span>
            <Link href="/editor">Queue</Link>{" "}
            <form action={signOutAction} style={{ display: "inline" }}>
              <button
                type="submit"
                className="secondary"
                style={{ padding: "0.15rem 0.6rem", marginLeft: "0.8rem" }}
              >
                Sign out
              </button>
            </form>
          </span>
        </div>
      </div>
      {msg ? (
        <p className="success" role="status">
          {msg}
        </p>
      ) : null}
      {err ? (
        <p className="error" role="alert">
          {err}
        </p>
      ) : null}
    </>
  );
}

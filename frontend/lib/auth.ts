import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActiveEditorByEmail, isProduction, type Editor } from "@wos/backend";
import { db } from "./server";

/**
 * DEVELOPMENT-ONLY editor sign-in.
 * Production must use managed authentication (see docs/deployment.md). This method refuses to run
 * when WOS_ENV=production, so a misconfigured deployment has no editor sign-in rather than a weak one.
 */
const COOKIE = "wos_editor";
const TTL_SECONDS = 8 * 60 * 60;

function secret(): Buffer {
  const s = process.env.WOS_SESSION_SECRET;
  if (!s || s.length < 32)
    throw new Error("WOS_SESSION_SECRET must be set to at least 32 characters");
  return Buffer.from(s);
}

const sign = (payload: string) =>
  createHmac("sha256", secret()).update(payload).digest("base64url");

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function devSignInAvailable(): boolean {
  const t = process.env.WOS_DEV_EDITOR_TOKEN;
  return !isProduction() && !!t && t.length >= 24 && !!process.env.WOS_DEV_EDITOR_EMAIL;
}

export async function devSignIn(token: string): Promise<boolean> {
  if (!devSignInAvailable()) return false;
  if (!safeEqual(token, process.env.WOS_DEV_EDITOR_TOKEN!)) return false;
  const email = process.env.WOS_DEV_EDITOR_EMAIL!;
  const editor = await getActiveEditorByEmail(db(), email);
  if (!editor) return false;
  const payload = Buffer.from(
    JSON.stringify({ e: email, x: Math.floor(Date.now() / 1000) + TTL_SECONDS }),
  ).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/editor",
    maxAge: TTL_SECONDS,
  });
  return true;
}

export async function signOut(): Promise<void> {
  (await cookies()).delete({ name: COOKIE, path: "/editor" });
}

export async function currentEditor(): Promise<Editor | null> {
  if (isProduction()) return null; // managed authentication not yet configured
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      e: string;
      x: number;
    };
    if (x < Date.now() / 1000) return null;
    return await getActiveEditorByEmail(db(), e);
  } catch {
    return null;
  }
}

export async function requireEditor(): Promise<Editor> {
  const editor = await currentEditor();
  if (!editor) redirect("/editor/sign-in");
  return editor;
}

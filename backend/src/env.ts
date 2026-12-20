export type WosEnv = "development" | "staging" | "production" | "test";

export function wosEnv(): WosEnv {
  const v = process.env.WOS_ENV ?? (process.env.NODE_ENV === "test" ? "test" : "development");
  if (v === "development" || v === "staging" || v === "production" || v === "test") return v;
  throw new Error(`WOS_ENV must be development, staging, production or test (got "${v}")`);
}

export function isProduction(): boolean {
  return wosEnv() === "production";
}

/** Demonstration records may be shown only outside production. They never count in statistics. */
export function demonstrationVisible(): boolean {
  return !isProduction();
}

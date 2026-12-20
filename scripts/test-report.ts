/** Turns vitest's JSON output (and the browser test output, if present) into reports/test-report.md. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

type Assertion = { fullName: string; status: string; duration?: number };
const unit = JSON.parse(readFileSync("reports/test-results.json", "utf8")) as {
  numTotalTests: number;
  numPassedTests: number;
  numFailedTests: number;
  testResults: { name: string; assertionResults: Assertion[] }[];
};
let commit = "uncommitted";
try {
  commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
    .toString()
    .trim();
} catch {
  // Not a git checkout: report without a commit hash.
}

const lines: string[] = [
  "# WOS automated test report",
  "",
  `Generated: ${new Date().toISOString()}  `,
  `Code version: ${commit}`,
  "",
  `## Unit and integration tests: ${unit.numPassedTests}/${unit.numTotalTests} passed${unit.numFailedTests ? ` — ${unit.numFailedTests} FAILED` : ""}`,
  "",
];
for (const file of unit.testResults) {
  lines.push(`### ${file.name.split("/tests/")[1] ?? file.name}`, "");
  for (const a of file.assertionResults)
    lines.push(`- ${a.status === "passed" ? "PASS" : "FAIL"} — ${a.fullName}`);
  lines.push("");
}
if (existsSync("reports/e2e-results.json")) {
  const e2e = JSON.parse(readFileSync("reports/e2e-results.json", "utf8")) as {
    at: string;
    results: { step: string; ok: boolean; detail?: string }[];
  };
  const passed = e2e.results.filter((r) => r.ok).length;
  lines.push(
    `## Browser end-to-end workflow: ${passed}/${e2e.results.length} passed (run ${e2e.at})`,
    "",
  );
  for (const r of e2e.results)
    lines.push(`- ${r.ok ? "PASS" : "FAIL"} — ${r.step}${r.detail ? ` (${r.detail})` : ""}`);
  lines.push("");
}
writeFileSync("reports/test-report.md", lines.join("\n"));
console.log(`Wrote reports/test-report.md (${unit.numPassedTests}/${unit.numTotalTests} passed)`);
if (unit.numFailedTests) process.exitCode = 1;

/**
 * Browser end-to-end test of the demonstration workflow (spec section 3, steps 1–13),
 * driven through the real website as a visitor and as an editor.
 *
 * Requires: a running site (WOS_E2E_BASE_URL, default http://localhost:3100) with the
 * demonstration incident loaded, WOS_DEV_EDITOR_TOKEN set, and a Chrome/Chromium binary
 * (WOS_E2E_CHROME, default /usr/bin/google-chrome).
 *
 * Run: npx tsx tests/e2e/demonstration-workflow.e2e.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { chromium, type Page } from "playwright-core";

const BASE = process.env.WOS_E2E_BASE_URL ?? "http://localhost:3100";
const CHROME = process.env.WOS_E2E_CHROME ?? "/usr/bin/google-chrome";
const TOKEN = process.env.WOS_DEV_EDITOR_TOKEN ?? "";
const SHOTS = "reports/screenshots";
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

type Result = { step: string; ok: boolean; detail?: string };
const results: Result[] = [];

function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ step: name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ step: name, ok: false, detail: (e as Error).message });
    console.log(`  ✗ ${name}\n      ${(e as Error).message}`);
    throw e;
  }
}

async function axe(page: Page, label: string) {
  await page.addScriptTag({ content: AXE });
  const violations = await page.evaluate(async () => {
    // @ts-expect-error injected global
    const r = await window.axe.run(document, { resultTypes: ["violations"] });
    return r.violations
      .filter((v: { impact: string }) => v.impact === "serious" || v.impact === "critical")
      .map(
        (v: { id: string; impact: string; nodes: unknown[] }) =>
          `${v.id} (${v.impact}, ${v.nodes.length})`,
      );
  });
  check(violations.length === 0, `${label}: accessibility violations: ${violations.join(", ")}`);
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
  const visitor = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  const editorCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const editor = await editorCtx.newPage();
  let incidentUrl = "";
  let reference = "";

  try {
    await step("1. Visitor opens WOS", async () => {
      await visitor.goto(BASE + "/");
      check(
        await visitor.getByRole("heading", { name: "THE HUMAN CASUALTY REGISTER" }).isVisible(),
        "missing heading",
      );
      check(
        await visitor
          .getByText("Every death deserves a record. Every attribution deserves evidence.")
          .first()
          .isVisible(),
        "missing principle",
      );
      check(
        await visitor.getByText("Development build — demonstration records may appear").isVisible(),
        "missing demo strip",
      );
      const counts = await visitor.locator(".card .status").allTextContents();
      check(
        counts.length === 9 && counts.every((t) => t.startsWith("Research underway")),
        "home must show no demonstration counts",
      );
      await visitor.screenshot({ path: `${SHOTS}/01-home.png`, fullPage: true });
      await axe(visitor, "home");
    });

    await step("2. Visitor navigates to the cause category", async () => {
      await visitor.getByRole("link", { name: /Industrial Incidents and Disasters/ }).click();
      await visitor.waitForURL(/\/causes\/industrial-incidents-and-disasters/);
      check(await visitor.locator(".demo-tag").first().isVisible(), "demo tag missing in list");
      await visitor.screenshot({ path: `${SHOTS}/02-category.png`, fullPage: true });
    });

    await step("3. Visitor opens the demonstration incident", async () => {
      await visitor
        .getByRole("link", { name: /DEMONSTRATION: Fictional warehouse collapse/ })
        .click();
      await visitor.waitForURL(/\/incidents\/WOS-DEMO-I-\d{6}$/);
      incidentUrl = visitor.url();
      check(await visitor.locator(".demo-banner").isVisible(), "demo banner missing");
      const robots = await visitor.locator('meta[name="robots"]').getAttribute("content");
      check(robots?.includes("noindex"), `demo page must be noindex (got ${robots})`);
    });

    await step(
      "4. Page shows date, location, description and separated casualty figures",
      async () => {
        check(await visitor.getByText("14 March 1850").isVisible(), "date missing");
        check(
          await visitor.getByText(/^Exampleton, Fictional Province/).isVisible(),
          "location missing",
        );
        const rows = await visitor.locator("table.figures tbody tr").allTextContents();
        check(rows.length === 2, `expected 2 separate figures, got ${rows.length}`);
        check(
          rows[0]!.includes("Confirmed deaths") && rows[0]!.includes("7"),
          "confirmed figure missing",
        );
        check(
          rows[1]!.includes("Reported deaths") &&
            rows[1]!.includes("9–12") &&
            rows[1]!.includes("missing"),
          "reported range missing",
        );
      },
    );

    await step(
      "5. Page shows the labelled demonstration actor attribution as alleged",
      async () => {
        check(
          await visitor
            .getByRole("heading", { name: /Demonstration Storage Company \(fictional\)/ })
            .isVisible(),
          "actor missing",
        );
        check(
          (await visitor.locator(".badge.alleged").textContent())?.trim() === "Alleged",
          "status must be Alleged",
        );
      },
    );

    await step("6. Page shows the evidence sources", async () => {
      const items = await visitor.locator("#h-src ~ ol.sources li").allTextContents();
      check(items.length === 3, `expected 3 sources, got ${items.length}`);
      check(
        items.some((t) => t.includes("Repeats an earlier report")),
        "repeat marker missing",
      );
    });

    await step("7. Evidence strength is calculated and explained separately", async () => {
      const labels = await visitor.locator(".stars-label").allTextContents();
      check(labels[0]!.includes("3 of 3"), `incident evidence should be 3 stars: ${labels[0]}`);
      check(labels[1]!.includes("1 of 3"), `attribution evidence should be 1 star: ${labels[1]}`);
      check(
        await visitor
          .getByText(/repeats an earlier report and does not add strength/)
          .first()
          .isVisible(),
        "explanation missing",
      );
      await visitor.screenshot({ path: `${SHOTS}/03-incident.png`, fullPage: true });
      await axe(visitor, "incident");
    });

    await step("8. Visitor submits a correction", async () => {
      await visitor.getByRole("link", { name: "Submit a correction" }).click();
      await visitor.waitForURL(/\/submit\?incident=/);
      await visitor
        .getByLabel("What is wrong, and what is correct?")
        .fill("DEMONSTRATION: the fictional collapse happened in the fictional North District.");
      await visitor
        .getByLabel("Place")
        .fill("North District, Exampleton (demonstration location — does not exist)");
      await visitor.getByLabel("Source 1: title").fill("DEMONSTRATION: fictional district map");
      await visitor.getByLabel("Link").first().fill("https://example.org/demonstration/map");
      await visitor.getByLabel(/Contact email/).fill("e2e-submitter@example.test");
      await axe(visitor, "submit form");
      await visitor.getByLabel(/I am 18 or older/).check();
      await visitor.getByRole("button", { name: "Send for review" }).click();
      await visitor.waitForURL(/\/submit\/received\?ref=SUB-/);
      reference = new URL(visitor.url()).searchParams.get("ref")!;
      check(/^SUB-[0-9A-F]{16}$/.test(reference), `bad reference ${reference}`);
      await visitor.screenshot({ path: `${SHOTS}/04-received.png`, fullPage: true });
    });

    await step(
      "9. Submission enters the private editorial queue; public page unchanged",
      async () => {
        await visitor.goto(incidentUrl);
        check(
          await visitor.getByText(/^Exampleton, Fictional Province/).isVisible(),
          "public page changed before review",
        );
        check(
          !(await visitor.content()).includes("e2e-submitter@example.test"),
          "contact leaked publicly",
        );
        check(TOKEN.length >= 24, "WOS_DEV_EDITOR_TOKEN not set");
        await editor.goto(BASE + "/editor");
        await editor.waitForURL(/\/editor\/sign-in/);
        await editor.getByLabel("Development editor token").fill(TOKEN);
        await editor.getByRole("button", { name: "Sign in" }).click();
        await editor.waitForURL(BASE + "/editor");
        const row = editor.locator("tr", { hasText: reference });
        check(await row.isVisible(), "submission not in queue");
        check((await row.textContent())!.includes("Awaiting review"), "should be awaiting review");
        await editor.screenshot({ path: `${SHOTS}/05-queue.png`, fullPage: true });
        await axe(editor, "queue");
      },
    );

    await step("10. An editor reviews the submission", async () => {
      await editor.getByRole("link", { name: reference }).click();
      await editor.waitForURL(/\/editor\/submissions\//);
      await editor.getByText("e2e-submitter@example.test").waitFor({ timeout: 5000 });
      await editor.getByRole("button", { name: "Start review" }).click();
      await editor.getByText("Review started.").waitFor();
    });

    await step(
      "11. Editor requests more information, submitter answers, editor accepts",
      async () => {
        await editor
          .getByLabel("Question for the submitter")
          .fill("DEMONSTRATION: which edition of the fictional map?");
        await editor.getByRole("button", { name: "Send request" }).click();
        await editor.getByText("Request sent to the submitter.").waitFor();

        await visitor.goto(`${BASE}/submit/status?ref=${reference}`);
        check(
          await visitor.getByText("More information requested").isVisible(),
          "status not shown",
        );
        check(
          await visitor.getByText("which edition of the fictional map").isVisible(),
          "request not shown",
        );
        await visitor.getByLabel("Your answer").fill("DEMONSTRATION: the fictional 1851 edition.");
        await visitor.getByRole("button", { name: "Send answer" }).click();
        await visitor.getByText("Your answer has been sent to the editors.").waitFor();

        await editor.reload();
        check(
          await editor.getByText("the fictional 1851 edition").isVisible(),
          "response not visible to editor",
        );
        await editor.getByRole("button", { name: "Start review" }).click();
        await editor.getByText("Review started.").waitFor();
        await editor.getByLabel(/Source 1 checked and accepted/).check();
        await editor
          .getByLabel("Editorial note (public in the correction history)")
          .fill("DEMONSTRATION: verified against the fictional map.");
        await editor.screenshot({ path: `${SHOTS}/06-review.png`, fullPage: true });
        await editor.getByRole("button", { name: "Accept", exact: true }).click();
        await editor.waitForURL(/\/editor\/incidents\//);
        await editor.getByText("Submission accepted.").waitFor();
      },
    );

    await step("12. Approved change appears on the page and in the revision history", async () => {
      await visitor.goto(incidentUrl);
      check(
        await visitor.getByText(/^North District, Exampleton/).isVisible(),
        "correction not applied",
      );
      const history = await visitor.locator("ol.history li").first().textContent();
      check(
        history?.includes(`Correction accepted from ${reference}`),
        `history missing: ${history}`,
      );
      check(history?.includes("changed: location"), "changed field not listed");
      await visitor.screenshot({ path: `${SHOTS}/07-incident-corrected.png`, fullPage: true });
    });

    await step("13. System records who made each decision and when", async () => {
      const history = await visitor.locator("ol.history li").first().textContent();
      check(
        history?.includes("Development Senior Editor"),
        "editor name missing from public history",
      );
      check(/\d{4}, \d{2}:\d{2} UTC/.test(history ?? ""), "timestamp missing");
      await editor.goto(BASE + "/editor?closed=1");
      await editor.getByRole("link", { name: reference }).click();
      await editor.waitForURL(/\/editor\/submissions\//);
      const decisions = await editor.locator("ol.history").first().locator("li").allTextContents();
      check(decisions.length === 4, `expected 4 decisions, got ${decisions.length}`);
      check(
        decisions.every((d) => d.includes("Development Senior Editor")),
        "decisions not attributed",
      );
    });

    await step("Mobile layout renders the incident page", async () => {
      const m = await (
        await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })
      ).newPage();
      await m.goto(incidentUrl);
      const overflow = await m.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      check(overflow <= 1, `horizontal overflow of ${overflow}px on mobile`);
      await m.screenshot({ path: `${SHOTS}/08-incident-mobile.png`, fullPage: true });
    });
  } finally {
    await browser.close();
    writeFileSync(
      "reports/e2e-results.json",
      JSON.stringify({ at: new Date().toISOString(), base: BASE, results }, null, 2),
    );
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} end-to-end steps passed`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

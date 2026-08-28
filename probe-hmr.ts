/**
 * Soft-HMR probe: start Vite, load page, edit App.vue label, assert DOM updates
 * without full reload (and without blanking).
 */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = dirname(fileURLToPath(import.meta.url));
const appVue = join(root, "src/App.vue");
const url = "http://127.0.0.1:5188/";
const reproMode = process.argv.includes("--dual") ? "dual" : process.env.REPRO_MODE || "stock";

// Warm dep cache from the other mode can mask dual-graph HMR failures.
rmSync(join(root, "node_modules/.vite"), { recursive: true, force: true });

const original = readFileSync(appVue, "utf8");
const vite = spawn("bun", ["x", "vite", "--host", "127.0.0.1", "--port", "5188"], {
  cwd: root,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, REPRO_MODE: reproMode },
});

function waitForReady(ms = 20000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("vite start timeout")), ms);
    const onData = (buf: Buffer) => {
      const s = buf.toString();
      if (/Local:\s+http/i.test(s) || /ready in/i.test(s)) {
        clearTimeout(t);
        vite.stdout?.off("data", onData);
        resolve();
      }
    };
    vite.stdout?.on("data", onData);
    vite.stderr?.on("data", onData);
  });
}

const result: Record<string, unknown> = { ok: false, reproMode };
try {
  await waitForReady();
  await new Promise((r) => setTimeout(r, 500));

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  await page.goto(url, { waitUntil: "networkidle", timeout: 15000 }).catch((e) => {
    result.gotoError = String(e);
  });
  const before = await page
    .locator("[data-testid=label]")
    .textContent({ timeout: 5000 })
    .catch(() => null);
  result.before = before;
  result.pageErrorsEarly = [...pageErrors];
  result.bodyEarly = (await page.locator("body").innerText().catch(() => "")).trim().slice(0, 300);

  if (!before) {
    result.ok = false;
    result.mountFailed = true;
    await browser.close();
    throw new Error("mount failed before HMR edit");
  }

  const stamped = original.replace("hmr-marker-v1", "hmr-marker-v2");
  writeFileSync(appVue, stamped);

  await page.waitForFunction(
    () => document.querySelector("[data-testid=label]")?.textContent?.includes("hmr-marker-v2"),
    null,
    { timeout: 8000 },
  ).catch(() => null);

  const after = await page.locator("[data-testid=label]").textContent();
  const body = (await page.locator("body").innerText()).trim();
  result.after = after;
  result.bodyLen = body.length;
  result.pageErrors = pageErrors;
  result.softHmrUpdated = after?.includes("hmr-marker-v2") === true;
  result.blanked = body.length < 10;
  result.ok = result.softHmrUpdated === true && result.blanked === false && pageErrors.length === 0;

  await browser.close();
} catch (err) {
  result.error = String(err);
} finally {
  writeFileSync(appVue, original);
  vite.kill("SIGTERM");
}

console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);

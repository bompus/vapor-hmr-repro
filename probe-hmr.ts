/**
 * Soft-HMR probe: start Vite, warm the page (so optimizeDeps settles), edit
 * App.vue, assert DOM updates without full reload / blanking.
 *
 * Usage:
 *   bun ./probe-hmr.ts            # stock
 *   bun ./probe-hmr.ts --dual     # unsupported dual graph
 *   bun ./probe-hmr.ts --pinned   # correct bundler-entry pin
 */
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = dirname(fileURLToPath(import.meta.url));
const appVue = join(root, "src/App.vue");
const url = "http://127.0.0.1:5188/";
const reproMode = process.argv.includes("--dual")
  ? "dual"
  : process.argv.includes("--pinned")
    ? "pinned"
    : process.env.REPRO_MODE || "stock";

// Clear dep cache when graph differs from stock (warmed stock cache can mask results).
if (reproMode === "dual" || reproMode === "pinned") {
  rmSync(join(root, "node_modules/.vite"), { recursive: true, force: true });
}

const original = readFileSync(appVue, "utf8");
writeFileSync(appVue, original);

const viteLog: string[] = [];
// Force Bun runtime (`--bun`) — Vite is compatible; default bunx uses Node shebang.
const vite = spawn(
  "bun",
  ["x", "--bun", "vite", "--host", "127.0.0.1", "--port", "5188"],
  {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, REPRO_MODE: reproMode },
  },
);

function killViteTree() {
  const pid = vite.pid;
  if (!pid) {
    return;
  }
  if (process.platform === "win32") {
    // SIGTERM on the bunx parent often leaves node/bun vite grandchildren listening.
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    vite.kill("SIGTERM");
  } catch {
    /* ignore */
  }
}

function waitForReady(ms = 30000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("vite start timeout")), ms);
    const onData = (buf: Buffer) => {
      const s = buf.toString();
      viteLog.push(s);
      if (/Local:\s+http/i.test(s) || /ready in/i.test(s)) {
        clearTimeout(t);
        vite.stdout?.off("data", onData);
        vite.stderr?.off("data", onData);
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
  await new Promise((r) => setTimeout(r, 300));

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  // Cold `.vite`: first load triggers optimizeDeps (may full-reload). Warm twice.
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForSelector("[data-testid=label]", { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1500));
  await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
  await page.waitForSelector("[data-testid=label]", { timeout: 10000 });

  const before = await page.locator("[data-testid=label]").textContent();
  result.before = before;
  result.pageErrorsEarly = [...pageErrors];
  result.bodyEarly = (await page.locator("body").innerText()).trim().slice(0, 300);

  if (!before?.includes("hmr-marker-v1")) {
    result.mountFailed = true;
    await browser.close();
    throw new Error("mount failed before HMR edit");
  }

  const stamped = original.replace("hmr-marker-v1", "hmr-marker-v2");
  writeFileSync(appVue, stamped);

  await page
    .waitForFunction(
      () => document.querySelector("[data-testid=label]")?.textContent?.includes("hmr-marker-v2"),
      null,
      { timeout: 12000 },
    )
    .catch(() => null);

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
  result.viteLogTail = viteLog.join("").slice(-1500);
} finally {
  writeFileSync(appVue, original);
  killViteTree();
}

console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);

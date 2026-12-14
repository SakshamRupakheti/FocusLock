// Explicit opt-in launcher. Only the temporary study profile is managed.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

process.chdir(import.meta.dirname);
const url = "http://127.0.0.1:4377/";
const extension = resolve("extension");
let ownServer, context;
async function ready() {
  try {
    const res = await fetch(url + "healthz", {
      redirect: "error",
      signal: AbortSignal.timeout(1800),
    });
    const data = await res.json();
    return res.ok && data.name === "FocusLock" && data.ready === true;
  } catch {
    return false;
  }
}
async function main() {
  await import("./build.mjs");
  if (!(await ready())) {
    ownServer = spawn(process.execPath, ["server.ts"], {
      env: { ...process.env, PORT: "4377" },
      stdio: "inherit",
      windowsHide: true,
    });
    for (
      let i = 0;
      i < 40 && ownServer.exitCode === null && !(await ready());
      i++
    )
      await delay(250);
    if (ownServer.exitCode !== null || !(await ready())) throw Error("server");
  }
  console.log(
    "Opening a temporary Chromium study profile. Your normal browser will be unchanged.",
  );
  context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: false,
    chromiumSandbox: true,
    viewport: null,
    ignoreDefaultArgs: [
      "--disable-client-side-phishing-detection",
      "--password-store=basic",
      "--disable-component-update",
      "--disable-background-networking",
    ],
    args: [
      "--load-extension=" + extension,
      "--disable-extensions-except=" + extension,
    ],
  });
  const closed = once(context, "close");
  const worker =
    context.serviceWorkers().find((w) => w.url().endsWith("/worker.js")) ??
    (await context.waitForEvent("serviceworker", {
      predicate: (w) => w.url().endsWith("/worker.js"),
      timeout: 15000,
    }));
  const workerUrl = new URL(worker.url());
  if (
    workerUrl.protocol !== "chrome-extension:" ||
    !/^[a-p]{32}$/.test(workerUrl.host)
  )
    throw Error("extension");
  const dashboard = context.pages()[0] ?? (await context.newPage());
  await dashboard.goto(url);
  if (dashboard.url() !== url) throw Error("dashboard");
  await dashboard.getByText(/Local server/).waitFor({ timeout: 10000 });
  if (!(await dashboard.getByText("Set up your focus").isVisible()))
    throw Error("active");
  const popup = await context.newPage();
  await popup.goto("chrome-extension://" + workerUrl.host + "/popup.html");
  await dashboard.getByText("Link a browser", { exact: true }).click();
  await dashboard.getByText("Generate link code", { exact: true }).click();
  const code = await dashboard.locator("input[readonly]").inputValue();
  if (!/^[-_a-zA-Z0-9]{43}$/.test(code)) throw Error("code");
  await popup.locator("input").fill(code);
  await popup.locator("#link").click();
  await popup
    .getByText("Connected", { exact: true })
    .waitFor({ timeout: 10000 });
  await dashboard
    .locator("input[readonly]")
    .waitFor({ state: "hidden", timeout: 5000 });
  await dashboard.getByText("Link a browser", { exact: true }).click();
  await popup.close();
  await dashboard.bringToFront();
  console.log(
    "FocusLock linked. No focus session started. Keep this window open. Close the study browser to exit.",
  );
  // Do not log or interact with any subsequent navigation.
  await closed;
}
try {
  await main();
} catch (err) {
  console.error(
    err.message === "active"
      ? "End the current session before opening a new study browser."
      : "Could not link. Check Node, the local server and the Playwright Chromium installation. See the README.",
  );
  process.exitCode = 1;
} finally {
  await context?.close().catch(() => {});
  ownServer?.kill();
}

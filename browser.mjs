import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { mkdtemp, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import http from "node:https";
import { generate } from "selfsigned";
const { private: key, cert } = await generate();
import assert from "node:assert/strict";
import { sites } from "./shared.ts";
// Compile the same worker for an isolated test port. Never touch a live session.
const port = "14381";
const ext = await mkdtemp(resolve(tmpdir(), "focuslock-test-"));
for (const file of ["manifest.json", "popup.html", "popup.js"])
  await copyFile(resolve("extension", file), resolve(ext, file));
await build({
  entryPoints: ["worker.ts"],
  bundle: true,
  outfile: resolve(ext, "worker.js"),
  define: { TEST_SOCKET: JSON.stringify("ws://127.0.0.1:" + port) },
});
const launch = () =>
  spawn(process.execPath, ["server.ts"], {
    env: { ...process.env, PORT: port },
    stdio: ["ignore", "pipe", "inherit"],
  });
let server = launch();
const fixture = http
  .createServer({ key, cert }, (req, res) => res.end("fixture"))
  .listen(0, "127.0.0.1");
let ctx;
try {
  await Promise.race([
    once(server.stdout, "data").then(([data]) =>
      assert.match(
        String(data),
        /FocusLock is ready/,
        "Check the local test port.",
      ),
    ),
    once(server, "exit").then(() => {
      throw Error("server failed");
    }),
  ]);
  ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    ignoreHTTPSErrors: true,
    headless: true,
    args: [
      "--disable-extensions-except=" + ext,
      "--load-extension=" + ext,
      "--no-proxy-server",
      "--host-resolver-rules=MAP * 127.0.0.1",
      "--disable-features=HttpsUpgrades,HttpsFirstModeV2",
    ],
  });
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const dash = await ctx.newPage(),
    popup = await ctx.newPage(),
    page = await ctx.newPage();
  await dash.goto("http://127.0.0.1:" + port);
  await dash.getByText(/Local server/).waitFor();
  if (process.env.FOCUS_SCREENSHOT)
    await dash.screenshot({
      path: process.env.FOCUS_SCREENSHOT,
      fullPage: true,
    });
  await dash.getByText("Link a browser").click();
  await dash.getByText("Generate link code").click();
  const code = await dash.locator("input[readonly]").inputValue();
  await popup.goto(
    new URL(worker.url()).origin.replace(
      "null",
      "chrome-extension://" + new URL(worker.url()).host,
    ) + "/popup.html",
  );
  await popup.locator("input").fill("a".repeat(43));
  await popup.locator("#link").click();
  await popup.getByText(/Link failed/).waitFor({ timeout: 8000 });
  await popup.locator("input").fill(code);
  await popup.locator("#link").click();
  await dash.getByText("1 browser connected").waitFor({ timeout: 5000 });
  await popup.getByText("Connected", { exact: true }).waitFor();
  assert.equal(await popup.locator("input").inputValue(), "");
  const url = (d) => "https://www." + d + ":" + fixture.address().port + "/";
  const domains = Object.values(sites).map((x) => x[0]);
  async function allowed(d) {
    await page.goto(url(d), { timeout: 5000 });
    assert.equal(await page.textContent("body"), "fixture");
  }
  for (const d of domains) await allowed(d);
  await dash.locator("input[type=number]").fill("1");
  await dash.locator(".row").first().click();
  await dash.locator(".go").click();
  await popup.getByText(/Filtering until/).waitFor();
  await allowed(domains[0]);
  const probe = await ctx.newPage();
  await assert.rejects(probe.goto(url(domains[1])), /ERR_BLOCKED_BY_CLIENT/);
  await probe.close();
  await popup.locator("#leave").click();
  await popup.getByText("Disconnected", { exact: true }).waitFor();
  await allowed(domains[1]);
  await dash.getByText(/No browser linked/).waitFor();
  await dash.getByText("End session").click();
  await dash.locator(".row").first().click();
  await popup.locator("input").fill(code);
  await popup.locator("#link").click();
  await popup.getByText(/Link failed/).waitFor({ timeout: 8000 });
  await dash.getByText("Generate link code").click();
  await popup
    .locator("input")
    .fill(await dash.locator("input[readonly]").inputValue());
  await popup.locator("#link").click();
  await dash.getByText("1 browser connected").waitFor({ timeout: 5000 });
  console.log(
    "Rejected incorrect and reused codes, allowed unselected site and verified manual release",
  );
  await dash.locator(".go").click();
  await popup.getByText(/Filtering until/).waitFor();
  for (const d of domains) {
    const fresh = await ctx.newPage();
    await assert.rejects(fresh.goto(url(d)), /ERR_BLOCKED_BY_CLIENT/);
    await fresh.close();
    console.log("Blocked", d);
  }
  await allowed("example.org");
  server.kill();
  console.log("Waiting for expiry after server shutdown");
  await popup
    .getByText("Disconnected", { exact: true })
    .waitFor({ timeout: 90000 });
  for (const d of domains) await allowed(d);
  console.log("Restored all", domains.length, "sites");
  await dash.getByText(/Reconnecting/).waitFor();
  server = launch();
  await dash.getByText(/Local server/).waitFor({ timeout: 15000 });
  await dash.locator(".go").click();
  await dash.getByText("End session").click();
  await dash.getByText("Set up your focus").waitFor();
  console.log(
    "Dashboard reconnected after restart and accepted a fresh session",
  );
} finally {
  server.kill();
  fixture.close();
  await ctx?.close();
}

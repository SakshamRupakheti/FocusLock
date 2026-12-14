import { spawn } from "node:child_process";
process.chdir(import.meta.dirname);
const url = "http://127.0.0.1:4377/";
const open = process.argv.includes("--open");
// Never silently move to a port the extension cannot reach.
process.env.PORT = "4377";
const existing = await fetch(url + "healthz", {
  signal: AbortSignal.timeout(1800),
  redirect: "error",
}).catch(() => null);
if (existing) {
  const info = await existing.json().catch(() => null);
  if (info?.name !== "FocusLock" || info.ready !== true) {
    console.error(
      "Another service is using port 4377. Close that service before starting FocusLock.",
    );
    process.exit(1);
  }
  console.log(
    "FocusLock is already running at " +
      url +
      " Keep its original terminal open.",
  );
  if (open) {
    const [command, ...args] =
      process.platform === "win32"
        ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
        : [process.platform === "darwin" ? "open" : "xdg-open", url];
    spawn(command, args, { stdio: "ignore", windowsHide: true }).on(
      "error",
      () => console.log("Open " + url + " in your browser."),
    );
  }
} else {
  await import("./build.mjs");
  await import("./server.ts");
}

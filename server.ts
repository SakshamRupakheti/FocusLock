import { hash } from "node:crypto";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { isIPv4 } from "node:net";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { WebSocket, WebSocketServer } from "ws";
import QR from "qrcode";
import { token, seal, open } from "./crypto.ts";
import { valid, distance, privateIP } from "./shared.ts";
// Serve the project we launched, even when invoked from another directory.
process.chdir(import.meta.dirname);
const port = Number(process.env.PORT || 4377),
  lan = Number(process.env.GROUP_PORT || 4378);
const origin = "http://127.0.0.1:" + port;
const ips = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && !i.internal && isIPv4(i.address) && privateIP(i.address))
  .map((i) => i!.address);
const admin = token(),
  now = Date.now;
type Policy = {
  apps: string[];
  startedAt: number;
  end: number;
  mode: "Personal" | "Group" | "Guest";
};
let policy: Policy | null = null,
  invite = "",
  invitation: { qr: string; value: string } | null = null,
  until = 0,
  code = "",
  codeEnd = 0,
  guest: WebSocket | undefined,
  notice = "",
  reading: number | null = null;
const browsers = new Set<WebSocket>(),
  peers = new Map<WebSocket, string>();
const local = new WebSocketServer({ noServer: true, maxPayload: 1024 });
const html = readFileSync("index.html", "utf8").replace("ADMIN_TOKEN", admin);
const script = readFileSync("dist/app.js");
const style = readFileSync("dist/app.css");
const server = http.createServer((req, res) => {
  if (req.headers.host !== "127.0.0.1:" + port || req.method !== "GET") {
    res.writeHead(403).end();
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; connect-src 'self' ws://127.0.0.1:" +
      port +
      "; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  if (req.url === "/healthz") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ name: "FocusLock", ready: true }));
  } else if (req.url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(html);
  } else if (req.url === "/app.css") {
    res.setHeader("Content-Type", "text/css");
    res.end(style);
  } else if (req.url === "/app.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(script);
  } else res.writeHead(404).end();
});
const screens = new Set<WebSocket>();
function send(s: WebSocket, v: unknown) {
  if (s.readyState === 1) s.send(JSON.stringify(v));
}
function refresh() {
  for (const s of screens)
    send(s, {
      policy,
      ips,
      browsers: browsers.size,
      peers: peers.size,
      notice,
      reading,
      until,
      code: codeEnd > now() ? code : "",
    });
  for (const s of browsers) send(s, policy);
}
let radio: ReturnType<typeof spawn> | undefined;
function stopRadio() {
  radio?.kill();
  radio = undefined;
  reading = null;
}
function radioStart(kind: string, key: string, power = -59) {
  stopRadio();
  if (process.platform !== "win32") {
    notice = "BLE preview requires Windows.";
    return;
  }
  const child = (radio = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-File",
      "ble.ps1",
      kind,
      hash("sha256", key).slice(0, 32),
    ],
    { windowsHide: true },
  ));
  const samples: number[] = [];
  let last = 0;
  child.stdout.on("data", (b) => {
    if (child !== radio) return;
    for (const x of String(b).trim().split(/\s+/)) {
      const n = Number(x);
      if (n < 0 && n >= -127) {
        if (now() - last > 4000) samples.length = 0;
        last = now();
        samples.push(n);
        if (samples.length > 7) samples.shift();
        if (samples.length >= 3) reading = distance(samples, power);
      }
    }
    refresh();
  });
  const timer = setInterval(() => {
    if (child !== radio) clearInterval(timer);
    else if (now() - last > 4000 && reading !== null) {
      reading = null;
      refresh();
    }
  }, 1000);
  function failed() {
    if (child === radio) {
      stopRadio();
      notice = "BLE unavailable. Check adapter and PowerShell permissions.";
      refresh();
    }
  }
  child.on("error", failed);
  child.on("exit", failed);
}
let listener: WebSocketServer | undefined;
function cancelInvite() {
  invite = "";
  invitation = null;
  until = 0;
  stopRadio();
  if (listener) {
    for (const s of listener.clients) if (!peers.has(s)) s.terminate();
    listener.close();
    listener = undefined;
  }
}
function leave() {
  policy = null;
  notice = "";
  cancelInvite();
  guest?.terminate();
  guest = undefined;
  for (const [s, k] of peers) {
    s.send(seal(k, { type: "stop" }));
    s.close();
  }
  peers.clear();
  refresh();
}
function offer(ip: string, ble: boolean) {
  if (
    policy?.mode !== "Group" ||
    !(
      ips.includes(ip) ||
      (process.env.FOCUS_TEST === "1" && ip === "127.0.0.1")
    ) ||
    invite
  )
    return;
  const k = (invite = token());
  until = Math.min(now() + 90000, policy.end);
  const w = (listener = new WebSocketServer({
    host: ip,
    port: lan,
    maxPayload: 1024,
  }));
  w.on("error", () => {
    if (listener === w) {
      cancelInvite();
      notice = "Group port unavailable";
      refresh();
    }
  });
  w.on("listening", async () => {
    if (invite !== k) return;
    const value = ["FL1", ip, lan, k, Number(ble)].join("|");
    const qr = await QR.toDataURL(value, { margin: 2, width: 240 });
    if (invite === k) {
      invitation = { qr, value };
      for (const s of screens) send(s, invitation);
      if (ble) radioStart("publish", k);
      refresh();
    }
  });
  w.on("connection", (s, req) => {
    if (req.headers.origin || invite !== k || w.clients.size > 12)
      return s.terminate();
    const challenge = token();
    s.send(challenge);
    const timeout = setTimeout(() => {
      if (!peers.has(s)) s.terminate();
    }, 5000);
    s.once("message", (data) => {
      try {
        if (
          invite !== k ||
          now() >= until ||
          !policy ||
          open(k, data as Buffer) !== challenge
        )
          throw Error();
        peers.set(s, k);
        s.send(
          seal(k, {
            type: "start",
            challenge,
            apps: policy.apps,
            end: policy.end,
          }),
        );
        cancelInvite();
        refresh();
      } catch {
        s.terminate();
      }
    });
    s.on("error", () => s.terminate());
    s.on("close", () => {
      clearTimeout(timeout);
      peers.delete(s);
      refresh();
    });
  });
}
let scanned = "";
function join(value: string, scan: boolean, power: number, radius: number) {
  if (policy || guest || typeof value !== "string") return;
  const [tag, ip, p, k, ble, extra] = value.split("|");
  if (
    extra !== undefined ||
    tag !== "FL1" ||
    !isIPv4(ip) ||
    !privateIP(ip) ||
    Number(p) !== lan ||
    p !== String(lan) ||
    !/^[-_a-zA-Z0-9]{43}$/.test(k) ||
    !["0", "1"].includes(ble)
  )
    throw Error();
  if (scan) {
    if (!(power >= -100 && power <= -20)) throw Error();
    scanned = value;
    notice = "Listening for nearby beacon…";
    radioStart("scan", k, power);
    refresh();
    return;
  }
  if (
    ble === "1" &&
    (scanned !== value ||
      reading === null ||
      !(radius >= 0.5 && radius <= 10 && reading <= radius))
  )
    throw Error();
  stopRadio();
  const s = (guest = new WebSocket("ws://" + ip + ":" + p, {
    maxPayload: 2048,
    handshakeTimeout: 5000,
  }));
  let challenge = "";
  const timeout = setTimeout(() => {
    if (!policy) s.terminate();
  }, 8000);
  s.on("message", (b) => {
    try {
      if (guest !== s) return;
      if (!challenge) {
        challenge = b.toString();
        if (challenge.length !== 43) throw Error();
        s.send(seal(k, challenge));
        return;
      }
      const m = open(k, b as Buffer);
      if (m.type === "stop") {
        leave();
        return;
      }
      if (
        policy ||
        m.type !== "start" ||
        m.challenge !== challenge ||
        !valid(m.apps) ||
        !Number.isSafeInteger(m.end) ||
        m.end <= now() ||
        m.end > now() + 14400000
      )
        throw Error();
      policy = { mode: "Guest", apps: m.apps, startedAt: now(), end: m.end };
      notice = "";
      refresh();
    } catch {
      s.terminate();
    }
  });
  s.on("error", () => s.terminate());
  s.on("close", () => {
    clearTimeout(timeout);
    if (guest === s) {
      guest = undefined;
      notice = policy
        ? "Host offline. Local timer continues."
        : "Invite expired or host unavailable.";
      refresh();
    }
  });
}
server.on("upgrade", (req, socket, head) => {
  const ui = req.headers.origin === origin;
  if (
    req.headers.host !== "127.0.0.1:" + port ||
    (!ui && !/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin || ""))
  )
    return socket.destroy();
  local.handleUpgrade(req, socket, head, (s) => {
    s.on("error", () => s.terminate());
    const deadline = setTimeout(() => s.terminate(), 5000);
    s.once("message", (b) => {
      if (
        ui
          ? b.toString() !== admin
          : !code || now() >= codeEnd || b.toString() !== code
      )
        return s.terminate();
      clearTimeout(deadline);
      const set = ui ? screens : browsers;
      set.add(s);
      if (ui && invitation) send(s, invitation);
      if (!ui) {
        code = "";
        setTimeout(() => s.close(), 8 * 3600000).unref();
      }
      s.on("close", () => {
        set.delete(s);
        refresh();
      });
      if (ui)
        s.on("message", (b) => {
          try {
            const m = JSON.parse(b.toString());
            notice = "";
            switch (m.action) {
              case "link":
                code = token();
                codeEnd = now() + 90000;
                break;
              case "start":
                if (
                  policy ||
                  guest ||
                  !valid(m.apps) ||
                  !Number.isInteger(m.minutes) ||
                  m.minutes < 1 ||
                  m.minutes > 240 ||
                  !["Personal", "Group"].includes(m.mode)
                )
                  throw Error();
                stopRadio();
                policy = {
                  apps: m.apps,
                  startedAt: now(),
                  end: now() + m.minutes * 60000,
                  mode: m.mode,
                };
                break;
              case "leave":
                leave();
                break;
              case "invite":
                offer(m.ip, m.ble === true);
                break;
              case "cancel":
                cancelInvite();
                break;
              case "scan":
              case "join":
                join(
                  m.value,
                  m.action === "scan",
                  Number(m.power),
                  Number(m.radius),
                );
                break;
              default:
                throw Error();
            }
          } catch {
            notice = "Check the invite, range or timer settings.";
          }
          refresh();
        });
      refresh();
    });
  });
});
setInterval(() => {
  if (policy && now() >= policy.end) leave();
  if (until && now() >= until) {
    cancelInvite();
    refresh();
  }
  if (code && now() >= codeEnd) {
    code = "";
    refresh();
  }
}, 500);
server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === "EADDRINUSE"
      ? "Port " +
          port +
          " is already in use. Check for an existing FocusLock window or close the conflicting service."
      : error.message,
  );
  process.exit(1);
});
server.listen(port, "127.0.0.1", () => {
  console.log("FocusLock is ready at " + origin + "/");
  console.log("Keep this window open. Press Ctrl+C to stop.");
  if (process.argv.includes("--open")) openDashboard();
});
function openDashboard() {
  const [command, ...args] =
    process.platform === "win32"
      ? ["rundll32.exe", "url.dll,FileProtocolHandler", origin + "/"]
      : [process.platform === "darwin" ? "open" : "xdg-open", origin + "/"];
  spawn(command, args, { stdio: "ignore", windowsHide: true }).on("error", () =>
    console.log("Open the link above in your browser."),
  );
}

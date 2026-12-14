import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import jsQR from "jsqr";
import { sites } from "./shared.ts";
import "./style.css";
function App() {
  const [state, set] = useState<any>({}),
    [socket, connect] = useState<WebSocket>(),
    [now, tick] = useState(Date.now()),
    [mins, time] = useState(25),
    [apps, choose] = useState(Object.keys(sites)),
    [mode, switchMode] = useState("Personal"),
    [value, input] = useState(""),
    [ip, address] = useState(""),
    [ble, toggle] = useState(false),
    [radius, range] = useState(2),
    [power, calibrate] = useState(-59),
    [error, warn] = useState("");
  useEffect(() => {
    let stopped = false,
      retry = 0,
      current: WebSocket | undefined;
    function schedule() {
      if (!stopped) retry = window.setTimeout(() => start(true), 2500);
    }
    async function start(reconnecting = false) {
      try {
        // A restarted server rotates the local key. Only refresh from this origin.
        const doc = reconnecting
          ? new DOMParser().parseFromString(
              await (
                await fetch("/", {
                  cache: "no-store",
                  redirect: "error",
                  signal: AbortSignal.timeout(4000),
                })
              ).text(),
              "text/html",
            )
          : document;
        if (stopped) return;
        const key =
          doc.querySelector<HTMLMetaElement>("meta[name=key]")?.content;
        if (!key) return schedule();
        const s = (current = new WebSocket("ws://" + location.host));
        s.onopen = () => s.send(key);
        s.onmessage = (e) => {
          const message = JSON.parse(e.data);
          connect(s);
          set((prev: any) => ({
            ...prev,
            ...message,
            ...(message.until === 0 ? { qr: undefined, value: undefined } : {}),
          }));
        };
        s.onclose = () => {
          connect(undefined);
          set({});
          schedule();
        };
      } catch {
        schedule();
      }
    }
    start();
    const timer = setInterval(() => tick(Date.now()), 500);
    return () => {
      clearInterval(timer);
      stopped = true;
      clearTimeout(retry);
      current?.close();
    };
  }, []);
  const { policy: p, ips = [], reading } = state;
  function send(action: string) {
    socket?.send(
      JSON.stringify({
        action,
        minutes: mins,
        mode,
        apps,
        value: action === "join" || action === "scan" ? value : undefined,
        ip: ip || ips[0],
        ble,
        power,
        radius,
      }),
    );
  }
  const active = p?.apps || apps,
    left = p ? Math.max(0, Math.ceil((p.end - now) / 1000)) : mins * 60;
  const clock = [Math.floor(left / 60), left % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
  async function scan(file?: File) {
    if (!file) return;
    try {
      const img = await createImageBitmap(file),
        c = document.createElement("canvas"),
        ctx = c.getContext("2d")!;
      c.width = img.width;
      c.height = img.height;
      ctx.drawImage(img, 0, 0);
      const result = jsQR(
        ctx.getImageData(0, 0, c.width, c.height).data,
        c.width,
        c.height,
      );
      if (
        !result ||
        !result.data.startsWith("FL1|") ||
        result.data.length > 100
      )
        throw Error();
      input(result.data);
      warn("");
    } catch {
      warn("Could not read QR. Try a closer photo.");
    }
  }
  return (
    <main>
      <header>
        <strong>
          <i>◉</i> FocusLock
        </strong>
        <span>{socket ? "●  Local server" : "Reconnecting…"}</span>
      </header>
      {!socket && (
        <p role="status">
          Waiting for FocusLock. Run Start-FocusLock.cmd or npm start in the
          project folder. This page will reconnect automatically.
        </p>
      )}
      <div className="title">
        <h1>{p ? "Focus in progress" : "Set up your focus"}</h1>
        <small>
          {state.browsers
            ? state.browsers + " browser connected"
            : "No browser linked · timer only"}
        </small>
      </div>
      <section>
        <article className="timer">
          <nav>
            {["Personal", "Group"].map((x) => (
              <button
                key={x}
                disabled={!!p}
                className={(p?.mode || mode) === x ? "on" : ""}
                onClick={() => switchMode(x)}
              >
                {x}
              </button>
            ))}
          </nav>
          <div
            className="dial"
            style={
              {
                "--pct": p
                  ? Math.min(
                      100,
                      ((left * 1000) / (p.end - p.startedAt)) * 100,
                    ) + "%"
                  : "100%",
              } as any
            }
          >
            <div>
              <b>{clock}</b>
              <label>{p ? "REMAINING" : "MINUTES"}</label>
            </div>
          </div>
          {!p && (
            <div className="presets">
              {[15, 25, 45, 60].map((x) => (
                <button
                  key={x}
                  className={mins === x ? "on" : ""}
                  onClick={() => time(x)}
                >
                  {x}m
                </button>
              ))}
              <input
                aria-label="Custom minutes"
                type="number"
                min="1"
                max="240"
                value={mins || ""}
                onChange={(e) => time(+e.target.value)}
              />
            </div>
          )}
          <button
            className="go"
            disabled={
              !socket ||
              (!p &&
                (!apps.length ||
                  !Number.isInteger(mins) ||
                  mins < 1 ||
                  mins > 240))
            }
            onClick={() => send(p ? "leave" : "start")}
          >
            {p
              ? p.mode === "Guest"
                ? "Leave session"
                : "End session"
              : "▶　Start focus"}
          </button>
        </article>
        <article>
          <div className="title">
            <h2>Sites to pause</h2>
            <small>
              {active.length} of {Object.keys(sites).length}
            </small>
          </div>
          <p>
            Blocks new visits in linked browsers. Close open tabs before
            starting.
          </p>
          {Object.keys(sites).map((name, i) => (
            <button
              className="row"
              disabled={!!p}
              key={name}
              onClick={() =>
                choose(
                  apps.includes(name)
                    ? apps.filter((x) => x !== name)
                    : [...apps, name],
                )
              }
              aria-pressed={active.includes(name)}
            >
              <em
                style={{
                  background:
                    [
                      "linear-gradient(35deg,#fa9524,#e31378,#843ade)",
                      "#111",
                      "#1769ed",
                      "#f45019",
                      "#111",
                      "#ed2020",
                    ][i] ?? "#235045",
                }}
              >
                {["◎", "♫", "f", "r", "𝕏", "▶"][i] ?? name[0]}
              </em>
              {name}
              <span>{active.includes(name) ? "✓" : ""}</span>
            </button>
          ))}
        </article>
      </section>
      {state.notice && <p role="alert">{state.notice}</p>}
      <details open={p?.mode === "Group" || undefined}>
        <summary>
          {p?.mode === "Group"
            ? "Invite participants · " + state.peers + " joined"
            : "Group sessions"}
        </summary>
        {p?.mode === "Group" ? (
          state.until > now && state.qr ? (
            <>
              <p>
                Private one-use invite · {Math.ceil((state.until - now) / 1000)}
                s
              </p>
              <img src={state.qr} alt="Private pairing QR" />
              <input
                readOnly
                value={state.value || ""}
                onFocus={(e) => e.target.select()}
              />
              <button onClick={() => send("cancel")}>Revoke invite</button>
            </>
          ) : ips.length ? (
            <>
              <select
                value={ip || ips[0]}
                onChange={(e) => address(e.target.value)}
              >
                {ips.map((x: string) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={ble}
                  onChange={(e) => toggle(e.target.checked)}
                />{" "}
                Windows BLE check (experimental)
              </label>
              <button onClick={() => send("invite")}>Create private QR</button>
            </>
          ) : (
            <p>Connect to a private LAN first.</p>
          )
        ) : p ? (
          <p>{p.mode} session active</p>
        ) : (
          <>
            <p>
              Start in Group mode to host, or join a trusted host on your LAN.
              Joining applies their site choices for up to four hours.
            </p>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => scan(e.target.files?.[0])}
            />
            {error}
            <input
              placeholder="Or paste private invite"
              maxLength={100}
              value={value}
              onChange={(e) => input(e.target.value.trim())}
            />
            {value.endsWith("|1") && (
              <>
                <p>
                  Windows BLE estimate · walls and device orientation affect
                  range. {reading != null ? reading.toFixed(1) + " m" : ""}
                </p>
                Radius (m){" "}
                <input
                  type="number"
                  step=".5"
                  value={radius}
                  onChange={(e) => range(+e.target.value)}
                />{" "}
                RSSI at 1 m{" "}
                <input
                  type="number"
                  value={power}
                  onChange={(e) => calibrate(+e.target.value)}
                />
                <button onClick={() => send("scan")}>Scan nearby</button>
              </>
            )}
            <button
              disabled={!socket || !value.startsWith("FL1|")}
              onClick={() => send("join")}
            >
              Join & apply
            </button>
          </>
        )}
      </details>
      <details>
        <summary>Link a browser</summary>
        <p>
          Load the extension folder in Chromium developer mode. Paste this
          temporary code into the extension popup. Reconnect after a restart or
          eight hours.
        </p>
        <button disabled={!socket} onClick={() => send("link")}>
          Generate link code
        </button>
        {state.code && (
          <input
            readOnly
            value={state.code}
            onFocus={(e) => e.target.select()}
          />
        )}
      </details>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

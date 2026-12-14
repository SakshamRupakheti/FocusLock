# How FocusLock works

FocusLock runs on each participating laptop. The dashboard sets the timer. The local Node process coordinates devices. A linked browser extension enforces the policy inside one browser profile. A timer can run with zero browsers connected.

For installation, see the [README](README.md). To try a code change, see the [worked example](CONTRIBUTING.md#add-a-site-to-a-local-fork).

## One session from start to finish

Suppose a student selects Reddit and YouTube for 25 minutes.

1. React sends a `start` request with the service names, duration and mode to the local WebSocket. The server accepts one active session at a time. It requires a nonempty list of distinct known names, a whole number of minutes from 1 to 240 and either `Personal` or `Group`.
2. Node computes `end = Date.now() + minutes * 60_000` once. Every browser and guest receives that absolute deadline in Unix milliseconds. A device joining ten minutes later has roughly fifteen minutes left. Each server records a local `startedAt` for its dashboard's progress ring. All participants need reasonably synchronized clocks.
3. The extension validates the names and deadline independently. It expands the two names through [shared.ts](shared.ts) to `reddit.com`, `redd.it`, `youtube.com`, `youtu.be` and `youtube-nocookie.com`. Chromium applies a session rule to new top-level requests for those domains and their subdomains.
4. At expiry the server clears the policy and the browser has its own alarm. A user can end the session early. In group mode, the host can end it for connected guests, and any guest can leave without affecting anyone else.

`main_frame` rules cover new navigations. They leave existing documents, embedded content, other browser profiles and native applications outside the filter. A blocked domain can also host messaging or sign-in pages. The rule applies to the entire domain. There is no URL path inspection or page-content collection.

## Data flow

```mermaid
flowchart LR
  subgraph Host["Host laptop"]
    HUI["React dashboard"] <--> H["Local Node server"]
    H --> HE["Linked browser worker"]
    HE --> HR["Chromium session rule"]
  end
  subgraph Guest["Guest laptop"]
    GUI["React dashboard"] <--> G["Local Node server"]
    G --> GE["Linked browser worker"]
    GE --> GR["Chromium session rule"]
  end
  HUI -. "Private QR or text invite" .-> GUI
  G <-->|"Group WebSocket on LAN"| H
```

The two local servers communicate directly. A guest never needs access to the host's dashboard. BLE, when enabled, supplies a short-lived proximity estimate during pairing. Policies travel over the LAN.

## Source map

| Change you want to make | Start here |
| --- | --- |
| Launch on Windows or diagnose startup | [Start-FocusLock.cmd](Start-FocusLock.cmd), [launch.mjs](launch.mjs), [package.json](package.json) |
| Launch and link a disposable browser profile | [Study-Browser.cmd](Study-Browser.cmd), [study.mjs](study.mjs) |
| Change the timer, controls or QR image reader | [app.tsx](app.tsx), [index.html](index.html), [style.css](style.css) |
| Change state transitions, pairing or expiry | [server.ts](server.ts) |
| Change accepted services, aliases or distance estimates | [shared.ts](shared.ts) |
| Review key generation and encrypted messages | [crypto.ts](crypto.ts) |
| Review the Windows Bluetooth experiment | [ble.ps1](ble.ps1) and `radioStart` in [server.ts](server.ts) |
| Change filtering, alarms or manual disconnect | [worker.ts](worker.ts), [popup.js](extension/popup.js), [popup.html](extension/popup.html), [manifest.json](extension/manifest.json) |
| Change browser bundling | [build.mjs](build.mjs) |
| Verify behavior | [test.mjs](test.mjs), [group.mjs](group.mjs), [browser.mjs](browser.mjs) |

The build uses esbuild to turn `app.tsx` and its stylesheet into `dist/app.js` and `dist/app.css`. It bundles `worker.ts` into `extension/worker.js`. Edit the sources and rebuild. Node runs the server TypeScript directly. Opening `index.html` from disk or serving only `dist/` omits the server, its authentication token and WebSocket endpoint.

## Launch and recovery

`npm start` runs [launch.mjs](launch.mjs). The launcher probes [the local health endpoint](http://127.0.0.1:4377/healthz) before building. A running server returns `{"name":"FocusLock","ready":true}`. The launcher reuses a ready instance and keeps the original process in charge. On a fresh start, it bundles the dashboard and worker, loads the dashboard files into memory and starts the server. Restart that original process to pick up changes. The health check reports server availability only.

The [Windows launcher](Start-FocusLock.cmd) checks Node and npm, installs runtime dependencies when needed and requests that the server open the browser. Run `npm ci` in a development checkout to include the testing and formatting tools.

If the dashboard is already open when the server stops, it retries the connection and retrieves a fresh key from the same origin. A browser tab opened while the server is down has no dashboard code to run. Start the server and reload that tab. The extension has its own independent link.

## Local control and linking

The optional study launcher opens a separate Playwright-managed Chrome for Testing window with Chromium sandboxing enabled. It loads the built extension for that profile only. While the timer is idle, it requests a link code through the local dashboard and fills the local extension popup directly. It waits for the popup to report acceptance and for the dashboard to consume the code. It then closes that popup, hands the window to the user and waits for window closure. It does not handle subsequent page navigations. The controller process remains privileged while running, so use trusted source and dependencies. The launcher does not store the link code in a file, URL, command line or clipboard.

The dashboard uses `http://127.0.0.1:4377/` by default. The server binds to loopback. It checks the HTTP Host and WebSocket Origin. The HTML response contains a random per-process key in a meta element. The dashboard sends that key as its first WebSocket message. A new server process generates a different key, so reconnecting after restart requires fresh HTML. Any local process able to read the dashboard can also read this key. Use a trusted machine.

The extension has a separate connection. Its popup accepts a one-use browser link code generated by the dashboard. The code expires after 90 seconds. The server checks the extension origin format and compares a well-formed candidate with the current code using a constant-time comparison. Acceptance consumes the code. The worker waits for the first valid policy or idle response before reporting a connection. A failed link attempt does not clear a previous session's offline rule. A link lasts at most eight hours. Relink after disconnecting. The default worker targets `127.0.0.1:4377`. The browser integration test compiles a separate worker for port 14381.

The dashboard receives a state snapshot with its policy, private interface choices, counts, notices and active link information. The worker receives the policy or `null`. The worker uses `declarativeNetRequest` for filtering, `storage.session` for the deadline and `alarms` for expiry. It needs no browsing history, content script or tab access. Counts indicate open connections. Test an actual navigation to establish whether a rule is active.

## Group protocol

1. The host starts a group session and opens a single-use invite on one private IPv4 interface, normally TCP 4378. Its lifetime is the shorter of 90 seconds and the remaining session. The host generates a fresh 32-byte random key for each invitation.
2. The QR encodes `FL1|<IPv4>|<port>|<base64url key>|<BLE flag>`. A guest can decode an image locally using jsQR or paste the text. The image stays in the browser. The text contains a secret. Share it privately, verify the host and session details in person, and keep it out of screenshots and logs.
3. After the guest chooses **Join & apply**, their server checks the invite and any requested BLE estimate, then opens a WebSocket to the host. The host sends a fresh challenge. The guest returns the challenge encrypted under the invite key.
4. After verification, the host sends an encrypted `start` message with the matching challenge, service names and deadline. The guest checks the message, including a future deadline no more than four hours away, before entering `Guest` mode. Guests cannot extend a session or supply arbitrary domains.
5. The host closes the invite listener to new connections. The paired socket stays open for an encrypted `stop` message. Each additional participant needs a new invitation. A guest leaving closes only their connection to the host.

[crypto.ts](crypto.ts) uses AES-256-GCM. Each encrypted frame contains a random 12-byte IV, encrypted JSON and a 16-byte authentication tag. The invitation is a shared secret for one pairing. Possession of it grants the ability to join. The transport exposes network endpoints, timing and traffic size. The protocol has no long-term device identity or forward secrecy. See [SECURITY.md](SECURITY.md) for limits and reporting.

## Release and failure behavior

| Event | Result |
| --- | --- |
| Dashboard tab closes | The server and extension retain their timers. Reopening the dashboard reads the live server state. |
| Guest loses contact with the host | The guest keeps the original deadline and can leave locally. An early host stop cannot reach a disconnected guest. |
| Local server exits or browser link expires | The worker retains its existing deadline. Use the popup to disconnect immediately. Server membership and pairing codes are in memory and disappear on process exit. |
| Worker wakes after suspension | It checks session storage, removes expired rules or schedules the deadline again. An alarm may run late after sleep. |
| Browser fully exits | Session rules and session storage clear. A new browser session requires linking again. |
| User disconnects from the extension popup | The worker closes its own link and removes its rule. Other linked browsers and the dashboard timer are independent. |

## Windows BLE experiment

The host derives a service UUID from the first 128 bits of a SHA-256 digest of the encoded invitation key. The guest watches for that UUID through the Windows Bluetooth APIs. The helper sends signal readings to the local server. It does not send a list of nearby devices.

The server uses the middle sorted value of up to seven samples after at least three arrive. It periodically discards stale estimates after about four seconds. With a reference signal of −59 dBm at one metre and an observed value of −65 dBm, `10 ** ((-59 - (-65)) / 20)` gives about two metres. The default joining radius is 2 m, adjustable from 0.5 to 10 m.

The calculation assumes a path loss exponent of 2. Walls, orientation, antennas and other people can shift the result. This check runs on the guest at join time, and a modified guest can omit it. There is no continuous location tracking or guarantee of physical presence. Hardware validation is still pending.

## Native research

[FocusShield.swift](experimental/FocusShield.swift) is an uncompiled iOS sketch outside the npm build. It illustrates individual authorization, opaque app selection tokens, a ManagedSettings shield and a DeviceActivityMonitor expiry callback. There is no companion app, picker UI or pairing transport. A future implementation needs an authorized app and monitor extension, `MONITOR_EXTENSION` defined only for the extension target, and `FocusMonitor` registered as its principal class. It also needs explicit local selection, an always-available exit and physical tests of expiry and recovery. Dashboard service names alone cannot identify an individual's selected app tokens.

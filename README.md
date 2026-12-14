# FocusLock

Choose the sites you want to pause, set a timer and start studying. FocusLock can run on one laptop or synchronize a study group over a private network. Everyone joins voluntarily and can leave independently.

**Free and [MIT licensed](LICENSE).** No FocusLock account, cloud backend, subscription or database. Internet access is needed to install dependencies. After installation each participant runs their own local server. GitHub hosts the source code. The dashboard runs on your computer.

[Get started](#run-locally) · [Link a browser](#link-a-browser) · [Troubleshoot startup](#troubleshooting) · [How it works](ARCHITECTURE.md) · [Make your first change](CONTRIBUTING.md#add-a-site-to-a-local-fork)

![FocusLock dashboard with a 25-minute timer and six selectable services](docs/dashboard.png)

## What works in 0.1

- React dashboard with 1–240 minute sessions and six independently selectable services.
- Chromium Manifest V3 extension for new top-level visits to Instagram, TikTok, Facebook, Reddit, X and YouTube. Tested on Windows in an isolated Playwright Chromium profile with a local HTTPS fixture for each primary domain. All six loaded before activation, returned `ERR_BLOCKED_BY_CLIENT` during focus and loaded again after expiry with the server stopped. An unrelated fixture loaded during focus. The open dashboard reconnected to a restarted server and accepted a new session.
- Two local server processes tested group invite redemption, matching deadlines, leaving independently, rejected reuse and early host stop. Physical LAN, QR photo capture, sleep and Windows BLE remain unverified.
- Existing pages, embedded players, other profiles, incognito and native apps are outside this browser test. Close open tabs first. Domain rules include subdomains and selected aliases listed in shared.ts. Blocking a social site also prevents opening its web messaging pages. There are no call, SMS, router, DNS or system network controls.

## Run locally

Install [Node.js](https://nodejs.org/) 24.15 or later with npm. The tested runtime is Node 24.15 on Windows. You need a Chromium browser that allows unpacked extensions for filtering. You can use the timer without an extension.

### Windows shortcut

1. [Download the source ZIP](https://github.com/SakshamRupakheti/FocusLock/archive/refs/heads/main.zip) and choose **Extract All**.
2. Choose one of the launchers in the extracted folder. Leave its console open.

| Launcher | When to use it |
| --- | --- |
| [Study-Browser.cmd](Study-Browser.cmd) | Open a **separate, temporary Chromium window** with FocusLock linked automatically. The first run installs development dependencies and a large Playwright browser download. |
| [Start-FocusLock.cmd](Start-FocusLock.cmd) | Use the timer or [link a regular browser profile manually](#link-a-browser). The first launch installs only runtime dependencies. |

Both use [the same local dashboard](http://127.0.0.1:4377/). A dashboard can control several linked profiles, even when you open it from a different browser. **Only linked profiles filter sites.** Opening the dashboard in Edge does not link Edge.

### Using the study window

Run the study launcher while the timer is idle. It starts a server if necessary, opens Chrome for Testing and sends a single-use code directly to the bundled extension. Look for the connected browser count, choose your sites and press **Start focus**. Open study tabs in that same window. The launcher leaves your regular browser profile alone.

This is an optional test-browser environment. Use it for study pages you can visit without sensitive logins. It runs under Playwright with a fresh profile and is not your daily browser. Save your work before closing. Browser data is temporary and the window is not intended to preserve sign-ins. Close the study browser to disconnect, or use **Disconnect & restore access** in the extension. A server started by the study launcher exits with the window. A pre-existing server keeps running. Launch again after the eight-hour link expires. Existing sessions on other devices keep their original deadline if the host disappears.

From a full development install, the equivalent commands are `npx playwright install chromium --no-shell` once, then `npm run study`. The study window uses normal HTTPS checks. The offline fixtures described below run only during tests.

### Terminal setup

Use this option for development or to start manually. If you already extracted the ZIP, open the folder containing `package.json` and skip the first two commands. Use `npm.cmd` on Windows if PowerShell blocks `npm.ps1`.

```sh
git clone https://github.com/SakshamRupakheti/FocusLock.git
cd FocusLock
npm ci
npm start
```

Keep the terminal open and visit [the local dashboard](http://127.0.0.1:4377/). Use `npm run open` instead of `npm start` to ask the OS to open the browser too. No administrator permissions are needed.

## Link a browser

1. Start FocusLock first. The build generates the worker file needed by the extension. **No browser linked · timer only** means no filtering is active through this server.
2. Visit `chrome://extensions` in the browser to protect. Enable Developer mode, choose **Load unpacked** and select the **extension** directory after the build. Pin FocusLock. If managed browser policy disallows unpacked extensions, use an authorized personal device.
3. Expand **Link a browser** and generate a code. Copy the entire code into the toolbar popup within 90 seconds. Click Connect and verify the dashboard count. Every browser needs its own code. Clear the clipboard when done.
4. Choose Personal, select sites, choose a preset or edit the minutes field and click Start focus. Test a fresh tab. End session releases restrictions immediately while connected. The extension popup can always disconnect locally. Reload the page you wanted to visit after release.
5. Stop the server with Ctrl+C. After a restart, an open dashboard reconnects automatically. **Link each browser again.** Browser links expire after eight hours. If a server connection drops, existing rules continue until the original deadline or popup disconnect. Closing the browser completely clears session rules. Disable or remove the extension to recover manually.

### Try a one-minute check

Close any tabs for the sites you plan to test. Choose Personal, set the custom minutes field to 1, leave only Reddit selected and start. Try opening Reddit in a new tab in the linked profile. The browser should show a blocked page while an unrelated website opens. After the timer ends, retry the same URL. A connection count alone does not establish filtering.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| “This site can't be reached” or connection refused | Launch FocusLock on this computer. Wait for the ready message, then reload the failed tab. A link to 127.0.0.1 always points to the computer opening it. |
| Local server check | Open [healthz](http://127.0.0.1:4377/healthz). Look for `{"name":"FocusLock","ready":true}`. If that fails, check the first error in the terminal. |
| Only “Starting FocusLock…” appears | Use the HTTP link above. Opening `index.html` from disk skips the server. If needed, stop the server, run `npm ci` and `npm start`, and refresh. |
| Node is missing or the build fails | Check `node --version`, install Node 24.15 or later, reopen your terminal and run `npm ci` from the extracted project. |
| Port 4377 in use | Check the health endpoint. If it belongs to another program, close that program only if you control it. The browser worker expects this exact port. |
| Extension worker missing | Run `npm run build`, select the folder containing `manifest.json`, reload the extension and generate a new code. Do this after updating a checkout too. |
| Timer counts down but a site opens | Check the popup in the same profile, relink with a fresh code and try a new navigation. Native apps and pages already loaded are outside the rule. |
| Server went offline during a session | Use **Disconnect & restore access** in the popup to release this browser immediately. An offline browser cannot receive an early stop. |

## Study together

Run the setup on **each** laptop. Use a trusted private IPv4 LAN with synchronized clocks. The host selects Group, starts focus, opens Invite participants, selects their LAN address and creates a QR. Allow inbound TCP 4378 only on the trusted private network if prompted. Port 4377 stays on loopback. Campus Wi-Fi may isolate clients. Use a permitted private LAN if so.

Each guest opens Group sessions while idle, chooses a clear saved QR photo (decoded locally), or pastes the private text directly. Verify the host and session choices in person before clicking Join & apply. Each invitation grants one person access for the remainder of this session and expires unused after 90 seconds. Generate another for each guest. The host sees a count of connections, which does not prove filtering. Guests can leave immediately. Ending the group reaches connected guests only. Offline guests retain the original deadline and their local exit.

### Optional Windows BLE experiment

Both participants need compatible Windows BLE adapters with Bluetooth enabled and permission to run the supplied PowerShell script. Leave the checkbox off for LAN-only use. With BLE checked, the invite advertises a temporary UUID. On the guest click Scan nearby, wait for at least three readings and join within the selected estimate (default 2 m). Calibrate by entering observed signal strength at one metre in dBm if known. A median over up to seven samples with path-loss exponent 2 estimates metres. Readings expire after four seconds. Walls, bodies, chipsets and reflections can produce large errors. The guest checks range only at join time. Signals can be relayed and modified clients can skip this check. No general device inventory is collected. If unavailable, revoke and issue a new LAN-only invite. Do not weaken execution policy.

## Build on FocusLock

The React dashboard sends a list of service names and a duration to Node over a loopback WebSocket. Node validates that request, computes a single deadline and shares it with linked browsers. The extension translates names into Chromium session rules. An independent browser alarm cleans up even when the server stops. The browser does the matching, so the server never needs visited URLs. Group mode adds a one-use encrypted pairing exchange between two local servers. BLE provides an optional, approximate proximity reading.

Start with the [architecture diagram and file map](ARCHITECTURE.md#data-flow). A first contribution can be as small as adding a service to [shared.ts](shared.ts) and a regression test. The [worked example](CONTRIBUTING.md#add-a-site-to-a-local-fork) shows each edit and how to validate it without visiting a live social site.

Run the checks in a development install made with `npm ci`. The Windows shortcut alone skips the development dependencies.

```sh
npm run check
npm test
npx playwright install chromium --no-shell
npm run test:browser
```

Allow a few minutes for the browser test. Its own server uses loopback port 14381. The test uses an isolated temporary browser profile, maps test hosts to loopback and accepts a temporary TLS certificate in that profile. The group test uses loopback ports 14377–14379. Run npm start again after edits. Load only the extension directory.

See [architecture](ARCHITECTURE.md), [security](SECURITY.md), [contributing](CONTRIBUTING.md) and [roadmap](ROADMAP.md).

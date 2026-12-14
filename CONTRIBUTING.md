# Contributing to FocusLock

You can run the full desktop prototype locally. You need Node.js 24.15 or a compatible newer Node 24 release, npm and a Chromium browser that permits unpacked extensions. No account, API key or Bluetooth adapter is required for the normal tests.

If this is your first contribution, try the [site example](#add-a-site-to-a-local-fork) or choose a small issue from the [roadmap](ROADMAP.md). Read [how a session works](ARCHITECTURE.md#one-session-from-start-to-finish) before changing a timer or permission.

## Set up a working copy

Fork and clone the repository for a pull request, or extract the source archive for local experimentation. In the directory containing `package.json`, run the following. Use `npm.cmd` and `npx.cmd` on Windows if PowerShell blocks script shims.

```sh
node --version
npm ci
npm run check
npm test
npm start
```

Use the exact URL printed by the server. Keep that process running while using the dashboard. For the browser setup follow the [installation guide](README.md). The build has no file watcher. After edits, stop the process with Ctrl+C, restart it, refresh the dashboard, and reload the unpacked extension in `chrome://extensions` if you changed the worker, shared rules or popup. Generate a fresh link code after reloading.

## Add a site to a local fork

This example uses a fictional domain in an isolated test. It demonstrates the full path from a selectable name to browser behavior.

1. Append this entry inside the exported `sites` object in [shared.ts](shared.ts), after YouTube.

   ```ts
   StudyFeed: ["studyfeed.test"],
   ```

   The key is the service name sent in policies. Values are domain names without a scheme, port, path or wildcard. Each entry covers subdomains. Use a dedicated domain whose entire scope is appropriate to block. Shared sign-in, school, emergency, infrastructure and messaging domains can break unrelated services.

2. Add a regression test to [test.mjs](test.mjs). Its existing imports already include `test`, `assert`, `sites` and `valid`.

   ```js
   test("accept the StudyFeed service name once", () => {
     assert(valid(["StudyFeed"]));
     assert(valid(Object.keys(sites)));
     assert(!valid(["StudyFeed", "StudyFeed"]));
     assert(!valid(["studyfeed.test"]));
     assert.deepEqual(sites.StudyFeed, ["studyfeed.test"]);
   });
   ```

3. Run `npm run check` and `npm test`. [app.tsx](app.tsx) lists the keys, [server.ts](server.ts) checks accepted names, and [worker.ts](worker.ts) expands each selected name into domains. Keep the service key stable across devices. A peer with an older list can reject a session that contains the new name.
4. Run the [browser test](#exercise-the-browser). The test derives navigation targets from the service catalog. Look for a successful block of `studyfeed.test`, an allowed unrelated fixture and successful access after expiry. The test profile maps hostnames to its own local server. A DNS error in a normal browser would tell you nothing about filtering.
5. Rebuild and reload the dashboard and extension. Check that you can select the service alone, deselect it and start a session for the original services. Restore the example changes when finished, or adapt them into a focused patch with evidence for the new domains.

## Exercise the browser

After `npm ci`, install the test browser once. Run the browser test after changes to the dashboard, policy, extension or browser lifecycle.

```sh
npx playwright install chromium --no-shell
npm run test:browser
```

The test creates a temporary profile with the unpacked extension and uses a local HTTPS fixture with an ephemeral certificate. The certificate exception applies only to that test profile. The test navigates before activation, expects `ERR_BLOCKED_BY_CLIENT` for selected domains, visits an unrelated domain, then stops the server and waits for browser-side expiry. Allow at least a minute for the real timer. Keep the test's loopback mapping and TLS exception confined to this isolated environment.

## What to verify

| Change | Automated evidence | Extra checks worth running |
| --- | --- | --- |
| Validation or encryption | [test.mjs](test.mjs) checks allowed names, duplicate rejection, altered ciphertext, incorrect keys and a synthetic RSSI estimate | Add a rejection case for each new input boundary. Use generated, disposable secrets. |
| Pairing, group state or expiry | [group.mjs](group.mjs) starts two local servers and checks matching deadlines, guest leave, invite reuse rejection and host stop | On two consenting devices check the QR image path, revoked and expired invites, Wi-Fi loss and local exit. Use a private test LAN. |
| Browser filtering | [browser.mjs](browser.mjs) performs controlled HTTPS navigations and checks restoration after a server exit | Check an unselected service, browser restart, sleep past expiry and popup disconnect. Include aliases if you changed them. |
| Dashboard and accessibility | Type checking and browser interaction cover part of the UI | Check keyboard navigation, a narrow window, visible focus, timer limits, missing server and an unlinked browser. |
| BLE or native code | A signal calculation can run without hardware. The Swift sketch is outside the npm build. | Report device and OS, test conditions, measured behavior and recovery. Keep unverified support labeled experimental. |

The group integration test reserves loopback ports 14377–14379. The browser test uses 14381 and a separate extension bundle. It checks wrong and reused codes, selected and unselected sites, popup disconnect, offline expiry and dashboard reconnection. The default dashboard uses 4377, with 4378 for accepting group invitations. A successful build establishes that the bundles were created. Platform support needs actual filtering and restoration evidence.

## Submit a change

- Create a topic branch, for example `git switch -c docs/clarify-linking`. Keep changes scoped to one problem.
- Use the local formatter on edited source, for example `npx prettier --write shared.ts test.mjs`. Keep dependency changes intentional and include the updated lockfile when required. Do not commit generated bundles, dependency directories, personal profiles or private invitations.
- Explain the user-visible result, files changed, tests run and known limits. Include platform versions and describe new permissions, how the user opts in and how access returns after a disconnect or crash.
- Keep control local and voluntary. Preserve independent exit and ordinary communications. Avoid collecting browsing history, messages, credentials or device inventories. Changes involving radio interference, traffic interception or forced enrollment are outside the project.
- Use synthetic examples. Redact QR codes, link codes, addresses and tokens from screenshots, traces and logs. Report security concerns using [SECURITY.md](SECURITY.md).
- Submit contributions under the [MIT license](LICENSE). Retain the license and copyright notice when redistributing a modified version.

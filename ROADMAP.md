# FocusLock development roadmap

This is a list of proposed work and evidence needed for release. The stages indicate priority. There are no promised dates. See the [contributor guide](CONTRIBUTING.md) for the test setup.

## What we have measured

| Area | Evidence in the initial desktop build | Remaining uncertainty |
| --- | --- | --- |
| Browser filtering | An isolated Chromium profile on Windows loaded local HTTPS fixtures representing six social sites, blocked their top-level navigations during a session, allowed an unrelated fixture and regained access after server shutdown and expiry. | Additional browsers, all aliases, browser restarts, sleep and real-site behavior need their own tests. |
| Group sessions | Two Node processes on loopback synchronized the selected service and deadline. Guest leave, host stop and rejected reuse were exercised. | Physical laptop pairs, camera photos, campus client isolation and interrupted connections need field testing. |
| Proximity | A synthetic signal sample produces an estimate close to two metres. | No physical range or Windows adapter compatibility has been established. |
| Native apps | A Swift sketch illustrates a possible iOS integration. | No native app has been verified to block or restore access. |

## Next desktop milestone

- [ ] **Review before joining.** Let guests see service names and local end time before accepting. Declining must leave their browser rules unchanged.
- [ ] **Show filtering status.** Distinguish a connected socket from a worker that has applied or removed a rule. Return a minimal success or error state without sending visited domains.
- [ ] **Exercise real group sessions.** Pair two laptops using both an image and pasted text. Verify revoked, expired and reused invites fail. Record the guest's behavior when the host goes offline and when it stops normally.
- [ ] **Test recovery.** Cover sleep across expiry, extension reload, worker suspension, clock changes and browser restart. Verify the manual exit in each case.
- [ ] **Review the protocol.** Request independent review of invitation handling, message authentication, consent, cleanup and denial-of-service risks. Resolve material findings before recommending wider use.

## First contributions

- [ ] Add a test that an unselected service stays accessible while a selected one is blocked.
- [ ] Add synthetic QR image tests for a valid code, a rotated code and an unreadable image. Generate disposable values in the test.
- [ ] Add keyboard-only checks for starting, joining, leaving and disconnecting. Document results at narrow viewport widths.
- [ ] Expand signal math tests to cover different reference powers and outlier values without requiring hardware.

## Hardware and native research

- [ ] Measure Windows BLE on multiple adapters at 1, 2 and 4 metres. Vary orientation and obstructions. Publish aggregate counts of attempts inside the target range that were rejected and attempts outside it that were accepted. Keep identifiers out of the report.
- [ ] Prototype an iOS companion with explicit individual authorization, a local app picker and a visible way to leave. Verify expiry, restart, offline recovery and ordinary emergency access on physical devices before claiming support.
- [ ] Evaluate Android options that allow personal, reversible controls without accessibility surveillance or forced device administration. Document any capability gaps before selecting an approach.

## Release checklist

- [ ] Verify a fresh install from both a source archive and a clean checkout on each claimed platform.
- [ ] Publish build instructions, supported version ranges, a changelog, test evidence and an actively monitored private reporting channel.
- [ ] Check archives for accidental secrets, local identifiers, profiles and generated dependencies. Confirm the MIT license and contributor documentation are included.

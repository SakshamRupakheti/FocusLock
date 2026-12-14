# Security and privacy

Use trusted laptops, trusted hosts and a private LAN. Treat QR images and text codes as bearer secrets. Never post them, upload screenshots or retain invite photos. Revoke exposed unused invites. End a session and issue fresh invitations if an unexpected peer joins. Relinking requires local action.

This prototype has no independent security audit. Application encryption protects policy contents on the LAN. Underlying WebSocket metadata, timing and IPs are visible. There is no durable device identity, forward secrecy, protection from malicious local software, LAN denial of service or reliable proof of proximity. Clocks must be trustworthy. A malicious invite could point to another private WebSocket endpoint. Accept invites only from known people. Browser linking trusts the holder of the code. Browser status counts live connections, not enforcement acknowledgments.

No telemetry or account database. Local session memory contains policy and connection information. The extension stores the deadline in browser session storage. No password, message or history access. Browser-generated errors and clipboard history remain under OS/browser control.

The optional study browser is a temporary Chrome for Testing profile managed by a local Playwright process. The launcher handles the short-lived code during startup, then waits for the window to close. Use trusted builds, avoid sensitive accounts and keep the browser current. Temporary profiles can leave files behind if a process crashes. Never share a browser profile or automation trace. Only the isolated navigation test uses a local certificate exception and hostname mapping.

Run `npm audit` for public package advisories. This sends dependency information to the configured npm registry. The CI check fails at high or critical severity. The automated tests also exercise code expiry, reuse rejection, manual release and access restoration after server shutdown. A clean dependency report and passing tests do not establish the security of the application or the pairing protocol.

Report a vulnerability privately through the hosting repository's security advisory feature when enabled. Until a private channel is available, request one from the maintainer without publishing sensitive details. Include version, platform, expected behavior and a synthetic reproduction. Remove real codes, photos, addresses and credentials.

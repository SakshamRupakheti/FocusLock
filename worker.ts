import { sites, valid } from "./shared.ts";
declare const chrome: any;
declare const TEST_SOCKET: string | undefined;
const gateway =
  typeof TEST_SOCKET === "undefined" ? "ws://127.0.0.1:4377" : TEST_SOCKET;
let socket: WebSocket | undefined;
let accepted = false;
let linkStatus = "Disconnected";
let ruleError = false;
let queue = Promise.resolve();
const { alarms, storage, declarativeNetRequest: dnr } = chrome;
function apply(p: any) {
  queue = queue
    .then(async () => {
      const active =
        p &&
        valid(p.apps) &&
        Number.isSafeInteger(p.end) &&
        p.end > Date.now() &&
        p.end <= Date.now() + 14400000;
      const rules = active
        ? [
            {
              id: 1,
              action: { type: "block" },
              condition: {
                requestDomains: p.apps.flatMap(
                  (a: keyof typeof sites) => sites[a],
                ),
                resourceTypes: ["main_frame"],
              },
            },
          ]
        : [];
      if (active) {
        await storage.session.set({ end: p.end });
        await alarms.create("expiry", { when: p.end });
      }
      await dnr.updateSessionRules({ removeRuleIds: [1], addRules: rules });
      ruleError = false;
      if (!active) {
        await storage.session.clear();
        await alarms.clear("expiry");
      }
    })
    .catch(async () => {
      ruleError = true;
      socket?.close();
      try {
        await dnr.updateSessionRules({ removeRuleIds: [1] });
        await storage.session.remove("end");
      } catch {
        // Keep the recovery alarm and deadline if removal failed.
      }
    });
}
async function recover() {
  const { end } = await storage.session.get("end");
  if (!end || end <= Date.now()) apply(null);
  else await alarms.create("expiry", { when: end });
}
alarms.onAlarm.addListener(recover);
recover();
chrome.runtime.onMessage.addListener((m: any, sender: any, reply: any) => {
  if (sender.id !== chrome.runtime.id) return;
  if (m.action === "status") {
    queue.then(() =>
      storage.session
        .get("end")
        .then(({ end }: any) =>
          reply(
            (ruleError
              ? "Rule update failed. Disconnect or disable FocusLock."
              : linkStatus) +
              (end
                ? " · Filtering until " + new Date(end).toLocaleTimeString()
                : ""),
          ),
        ),
    );
    return true;
  }
  if (m.action === "leave") {
    const old = socket;
    socket = undefined;
    accepted = false;
    linkStatus = "Disconnected";
    old?.close();
    apply(null);
    reply("OK");
    return;
  }
  if (
    m.action === "link" &&
    !socket &&
    typeof m.code === "string" &&
    /^[-_a-zA-Z0-9]{43}$/.test(m.code)
  ) {
    linkStatus = "Connecting…";
    const s = (socket = new WebSocket(gateway));
    const timeout = setTimeout(() => s.close(), 7000);
    s.onopen = () => {
      s.send(m.code);
      s.onopen = null;
    };
    s.onclose = () => {
      clearTimeout(timeout);
      if (socket !== s) return;
      linkStatus = accepted
        ? "Disconnected"
        : "Link failed. Check the server and generate a fresh code.";
      socket = undefined;
      accepted = false;
    };
    s.onmessage = (e) => {
      if (socket !== s) return;
      try {
        const policy = JSON.parse(e.data);
        if (
          policy !== null &&
          (!valid(policy.apps) || !Number.isSafeInteger(policy.end))
        )
          throw Error();
        clearTimeout(timeout);
        accepted = true;
        linkStatus = "Connected";
        apply(policy);
      } catch {
        s.close();
      }
    };
  }
  reply("OK");
});
setInterval(() => {
  if (socket?.readyState === 1) socket.send("ping");
}, 20000);

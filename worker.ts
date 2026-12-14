import { sites, valid } from "./shared.ts";
declare const chrome: any;
let socket: WebSocket | undefined;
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
      if (!active) {
        await storage.session.clear();
        await alarms.clear("expiry");
      }
    })
    .catch(() => {
      socket?.close();
      return dnr.updateSessionRules({ removeRuleIds: [1] });
    });
}
async function recover() {
  const { end } = await storage.session.get("end");
  if (!end || end <= Date.now()) apply(null);
  else await alarms.create("expiry", { when: end });
}
alarms.onAlarm.addListener(recover);
recover();
chrome.runtime.onMessage.addListener((m: any, _sender: any, reply: any) => {
  if (m.action === "status") {
    storage.session
      .get("end")
      .then(({ end }: any) =>
        reply(
          (socket?.readyState === 1 ? "Connected" : "Disconnected") +
            (end
              ? " · Filtering until " + new Date(end).toLocaleTimeString()
              : ""),
        ),
      );
    return true;
  }
  socket?.close();
  socket = undefined;
  apply(null);
  if (m.action === "link" && /^[-_a-zA-Z0-9]{43}$/.test(m.code)) {
    const s = (socket = new WebSocket("ws://127.0.0.1:4377"));
    s.onopen = () => s.send(m.code);
    s.onmessage = (e) => {
      if (socket === s) apply(JSON.parse(e.data));
    };
  }
  reply("OK");
});
setInterval(() => {
  if (socket?.readyState === 1) socket.send("ping");
}, 20000);

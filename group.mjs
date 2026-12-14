import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";
import assert from "node:assert/strict";
const children = [];
async function client(port) {
  const child = spawn(process.execPath, ["server.ts"], {
    env: {
      ...process.env,
      FOCUS_TEST: "1",
      PORT: String(port),
      GROUP_PORT: "14378",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  children.push(child);
  await once(child.stdout, "data");
  const origin = "http://127.0.0.1:" + port;
  const html = await (await fetch(origin)).text();
  const s = new WebSocket(origin.replace("http", "ws"), { origin });
  let state = {};
  s.on("message", (b) => Object.assign(state, JSON.parse(b.toString())));
  await once(s, "open");
  s.send(html.match(/name=key content="([^"]+)"/)[1]);
  return {
    state,
    send: (action, more = {}) => s.send(JSON.stringify({ action, ...more })),
    wait: async (f) => {
      for (let i = 0; i < 100; i++) {
        if (f(state)) return;
        await new Promise((r) => setTimeout(r, 40));
      }
      throw Error(state.notice || "timeout");
    },
  };
}
try {
  const a = await client(14377),
    b = await client(14379);
  await a.wait((s) => s.ips);
  a.send("start", { mode: "Group", minutes: 1, apps: ["X"] });
  await a.wait((s) => s.policy);
  for (const who of [b, a]) {
    const old = a.state.value;
    a.send("invite", { ip: "127.0.0.1" });
    await a.wait((s) => s.value && s.value !== old);
    b.send("join", { value: a.state.value });
    await b.wait((s) => s.policy);
    assert.equal(a.state.policy.end, b.state.policy.end);
    assert.deepEqual(b.state.policy.apps, ["X"]);
    who.send("leave");
    await b.wait((s) => !s.policy);
    await a.wait((s) => !s.peers);
    if (who === b) {
      assert(a.state.policy);
      b.send("join", { value: a.state.value });
      await b.wait((s) => s.notice);
      assert(!b.state.policy);
    }
  }
  console.log(
    "Group sync, independent leave, invite reuse rejection and host stop passed",
  );
} finally {
  for (const c of children) c.kill();
}

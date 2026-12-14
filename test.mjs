import test from "node:test";
import assert from "node:assert/strict";
import { open, seal, token, acceptsLink } from "./crypto.ts";
test("link codes must be current and exact, including the expiry boundary", () => {
  const code = token();
  assert(acceptsLink(code, 1000, code, 999));
  assert(!acceptsLink(code, 1000, code, 1000));
  assert(!acceptsLink(code, 1000, code, 1001));
  assert(!acceptsLink(code, 1000, token(), 999));
  assert(!acceptsLink("", 1000, "", 999));
  assert(!acceptsLink(code, 1000, "🌍".repeat(43), 999));
});
import { distance, valid, sites } from "./shared.ts";
test("authenticated messages reject tampering and wrong key", () => {
  const k = token(),
    b = seal(k, { x: 2 });
  assert.deepEqual(open(k, b), { x: 2 });
  assert.throws(() => open(token(), b));
  b[13] ^= 1;
  assert.throws(() => open(k, b));
});
test("allowlist and median RSSI", () => {
  assert(valid(Object.keys(sites)));
  for (const a of [[], ["X", "X"], ["constructor"], ["example.org"], null])
    assert(!valid(a));
  assert(Math.abs(distance([-65, -64, -65, -100, -30]) - 2) < 0.01);
});

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
export const token = () => randomBytes(32).toString("base64url");
export function acceptsLink(
  code: string,
  deadline: number,
  candidate: string,
  now = Date.now(),
) {
  return (
    now < deadline &&
    /^[-_a-zA-Z0-9]{43}$/.test(candidate) &&
    code.length === 43 &&
    timingSafeEqual(Buffer.from(code, "ascii"), Buffer.from(candidate, "ascii"))
  );
}
export function seal(key: string, value: unknown) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", Buffer.from(key, "base64url"), iv);
  return Buffer.concat([
    iv,
    c.update(JSON.stringify(value)),
    c.final(),
    c.getAuthTag(),
  ]);
}
export function open(key: string, data: Buffer) {
  const d = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(key, "base64url"),
    data.subarray(0, 12),
  );
  d.setAuthTag(data.subarray(-16));
  return JSON.parse(
    Buffer.concat([d.update(data.subarray(12, -16)), d.final()]).toString(),
  );
}

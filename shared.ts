export const sites = {
  Instagram: ["instagram.com"],
  TikTok: ["tiktok.com"],
  Facebook: ["facebook.com", "fb.com"],
  Reddit: ["reddit.com", "redd.it"],
  X: ["x.com", "twitter.com"],
  YouTube: ["youtube.com", "youtu.be", "youtube-nocookie.com"],
};
export function valid(a: unknown): a is (keyof typeof sites)[] {
  return (
    Array.isArray(a) &&
    a.length > 0 &&
    a.length <= Object.keys(sites).length &&
    a.every((x) => typeof x === "string" && Object.hasOwn(sites, x)) &&
    new Set(a).size === a.length
  );
}
export function distance(samples: number[], power = -59) {
  return (
    10 **
    ((power -
      [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)]) /
      20)
  );
}
export function privateIP(ip: string) {
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.0\.0\.1$)/.test(ip);
}

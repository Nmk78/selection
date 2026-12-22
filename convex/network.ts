// Helpers for the reaction / cheer HTTP routes (convex/http.ts).

// One "network" per IPv4 address, and per /64 for IPv6: a single phone or
// home line usually gets a whole /64, so counting each IPv6 address
// separately would let one visitor skip the limit by changing addresses.
export function networkKey(raw: string): string {
  let ip = raw.trim().toLowerCase();
  if (ip.startsWith("[")) ip = ip.slice(1, ip.indexOf("]") > 0 ? ip.indexOf("]") : undefined);
  ip = ip.split("%")[0]; // zone id (fe80::1%eth0)
  if (!ip.includes(":")) return ip; // IPv4 (or "unknown")
  // IPv4-mapped IPv6 (::ffff:1.2.3.4) is really IPv4
  const mapped = ip.match(/^(?:0{0,4}:){0,5}ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  const [head, tail = ""] = ip.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = ip.includes("::") && tail ? tail.split(":") : [];
  // A trailing embedded IPv4 counts as two groups; it's past the /64 anyway
  const groupsOf = (parts: string[]) => parts.reduce((n, p) => n + (p.includes(".") ? 2 : 1), 0);
  const missing = 8 - groupsOf(headParts) - groupsOf(tailParts);
  const groups = ip.includes("::")
    ? [...headParts, ...Array(Math.max(0, missing)).fill("0"), ...tailParts]
    : headParts;
  const prefix = groups.slice(0, 4).map((g) => (g.includes(".") ? "0" : g.replace(/^0+(?=.)/, "") || "0"));
  while (prefix.length < 4) prefix.push("0");
  return `${prefix.join(":")}::/64`;
}

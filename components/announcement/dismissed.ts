// Which announcements this browser has closed. Each entry is "<id>:<updatedAt>",
// so editing an announcement (which bumps updatedAt) shows it again.
const KEY = "pu_announcements_dismissed";

export const versionKey = (a: { _id: string; updatedAt: number }) => `${a._id}:${a.updatedAt}`;

export function readDismissed(): Set<string> {
  try {
    const raw = localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

// Adds `keys` and keeps only versions that are still live, so the list never grows.
export function writeDismissed(keys: string[], live: string[]): Set<string> {
  const liveSet = new Set(live);
  const next = new Set([...readDismissed()].filter((k) => liveSet.has(k)));
  keys.forEach((k) => next.add(k));
  try {
    localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    // Private mode or full storage: the banner still closes for this visit.
  }
  return next;
}

// Pulls the first web address out of a message, so it can be shown as an
// "Open" button instead of a long URL squeezed into a phone-width line.
const URL_RE = /https?:\/\/[^\s<>"']+/i;

export function splitLink(message: string): { text: string; href?: string } {
  const m = message.match(URL_RE);
  if (!m) return { text: message };
  const href = m[0].replace(/[).,!?;:]+$/, "");
  const text = message.replace(href, "").replace(/\s{2,}/g, " ").replace(/[\s:–-]+$/, "").trim();
  return { text: text || href, href };
}

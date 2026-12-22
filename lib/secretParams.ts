// Voting keys travel as `?key=` (/check) and judge codes as `?j=` (/judge),
// including in the QR links. These helpers take them back out before a URL is
// shown to anything that records it: analytics, logs, the language switch.

export const SECRET_PARAMS = ["key", "j"] as const;

const SECRET_SET = new Set<string>(SECRET_PARAMS);

// Fast pre-check so most strings are left alone untouched: a secret param
// written plainly (`?key=`, `&j=`) or once URL-encoded (`%3Fkey%3D`, `%26j%3D`).
const MAYBE_SECRET = /(?:[?&]|%3f|%26)(?:key|j)(?:=|%3d)/i;

// The same, with the value, for text that isn't a whole URL (an autocapture
// element chain, a URL nested in another URL's query string, ...).
const SECRET_IN_TEXT =
  /((?:[?&]|%3f|%26)(?:key|j)(?:=|%3d))(?:(?!%26|%23)[^&#\s"'<>;])*/gi;

/** True if the string has a `key` or `j` query param in it. */
export function hasSecretParams(value: string): boolean {
  return MAYBE_SECRET.test(value);
}

/**
 * Remove the `key` and `j` query params from a URL. Accepts absolute URLs,
 * site paths (`/check?key=...`) and bare query strings (`?key=...`, `key=...`).
 * Anything else (or anything without those params) comes back unchanged.
 *
 *   stripSecretParams("https://x.app/my/check?key=AB12&ref=qr")
 *     -> "https://x.app/my/check?ref=qr"
 */
export function stripSecretParams(url: string): string {
  if (!url || !hasSecretParams(url)) return url;
  try {
    const isAbsolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(url);
    const isPath = url.startsWith("/");
    const isQuery = !isAbsolute && !isPath && !/\s/.test(url);
    if (isAbsolute || isPath) {
      const u = new URL(url, "http://placeholder.invalid");
      let changed = false;
      for (const name of Array.from(u.searchParams.keys())) {
        if (SECRET_SET.has(name)) {
          u.searchParams.delete(name);
          changed = true;
        }
      }
      if (changed) {
        const out = isAbsolute ? u.toString() : `${u.pathname}${u.search}${u.hash}`;
        // A secret could still sit inside another param (?next=/check%3Fkey%3D..)
        return redactSecretParamsInText(out);
      }
      return redactSecretParamsInText(url);
    }
    if (isQuery) {
      const lead = url.startsWith("?") ? "?" : "";
      const params = new URLSearchParams(url.slice(lead.length));
      for (const name of Array.from(params.keys())) {
        if (SECRET_SET.has(name)) params.delete(name);
      }
      const rest = params.toString();
      return redactSecretParamsInText(rest ? `${lead}${rest}` : "");
    }
  } catch {
    // fall through to the text redaction below
  }
  return redactSecretParamsInText(url);
}

/**
 * Blank the value of every `key=` / `j=` query param found anywhere in a piece
 * of text (`?key=AB12` -> `?key=`). For strings that aren't a single URL.
 */
export function redactSecretParamsInText(text: string): string {
  if (!text || !hasSecretParams(text)) return text;
  return text.replace(SECRET_IN_TEXT, "$1");
}

/** A query string (from useSearchParams().toString()) without `key` and `j`. */
export function withoutSecretParams(search: string | URLSearchParams | null | undefined): string {
  const params = new URLSearchParams(search ? search.toString() : "");
  for (const name of SECRET_PARAMS) params.delete(name);
  return params.toString();
}

/**
 * Walk a JSON-like value and strip secret params from every string in it.
 * Mutates and returns `value`. Used on analytics events (including session
 * replay snapshots), so it only rewrites strings that look like they hold one.
 */
export function scrubSecretParamsDeep<T>(value: T, depth = 0): T {
  if (depth > 40 || value == null) return value;
  if (typeof value === "string") return stripSecretParams(value) as unknown as T;
  if (typeof value === "object" && ArrayBuffer.isView(value)) return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (typeof item === "string") {
        if (hasSecretParams(item)) value[i] = stripSecretParams(item);
      } else if (item && typeof item === "object") {
        scrubSecretParamsDeep(item, depth + 1);
      }
    }
    return value;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const k of Object.keys(obj)) {
      const item = obj[k];
      if (typeof item === "string") {
        if (hasSecretParams(item)) obj[k] = stripSecretParams(item);
      } else if (item && typeof item === "object") {
        scrubSecretParamsDeep(item, depth + 1);
      }
    }
  }
  return value;
}

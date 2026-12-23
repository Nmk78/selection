// Reactions and cheers are sent to Convex HTTP routes (convex/http.ts) so the
// server can limit them per network. The browser id is a random value kept in
// this browser; it lets someone change their reaction or cheer later, and keeps it
// to one of each. Clearing the browser's data starts a new id (accepted by the owner).

const STORAGE_KEY = "pu_browser_id";

export function getBrowserId(): string {
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id || !/^[a-zA-Z0-9-]{16,64}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

export type SendResult = { ok: true } | { ok: false; code: "closed" | "invalid" | "limit" | "already" | "network" };

async function post(path: string, body: Record<string, unknown>): Promise<SendResult> {
  const base = process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, browserId: getBrowserId() }),
    });
    return (await res.json()) as SendResult;
  } catch {
    return { ok: false, code: "network" };
  }
}

export const REACTIONS = [
  { kind: "heart", emoji: "❤️" },
  { kind: "clap", emoji: "👏" },
  { kind: "crown", emoji: "👑" },
  { kind: "fire", emoji: "🔥" },
  { kind: "love", emoji: "😍" },
] as const;
export type ReactionKind = (typeof REACTIONS)[number]["kind"];

export const sendReaction = (candidateId: string, kind: ReactionKind | null) =>
  post("/react", { candidateId, kind });
export const sendCheer = (candidateId: string, presetId: string) =>
  post("/cheer", { candidateId, presetId });

import { httpRouter } from "convex/server";
import { auth } from "./auth";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { networkKey } from "./network";

const http = httpRouter();

auth.addHttpRoutes(http);

// ---------------------------------------------------------------------------
// Reactions and preset cheers. These go through HTTP (not a normal mutation)
// so the server can see the visitor's network address. Cloudflare sets
// cf-connecting-ip and visitors can't fake it. We store only a salted hash.
// ---------------------------------------------------------------------------

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

// Salt for the network hash. Set CHEERS_IP_SALT on the Convex deployment
// (npx convex env set CHEERS_IP_SALT <random>) so the hashes can't be
// reversed by hashing every IPv4 address with a salt read from this file.
// Changing it restarts the per-network counts for reactions already stored.
const DEFAULT_SALT = "pu-selection-cheers";

async function networkHash(req: Request) {
  // Checked on the dev deployment (Dec 2026) with a temporary echo route:
  // Cloudflare sets cf-connecting-ip to the real address, rejects a request
  // that sends its own (error 1000), and replaces a visitor's x-forwarded-for.
  // Worth re-checking once on prod; x-forwarded-for is only a fallback.
  const ip =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const salt = process.env.CHEERS_IP_SALT || DEFAULT_SALT;
  const bytes = new TextEncoder().encode(`${salt}:${networkKey(ip)}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const BROWSER_ID = /^[a-zA-Z0-9-]{16,64}$/;

for (const path of ["/react", "/cheer"]) {
  http.route({ path, method: "OPTIONS", handler: httpAction(async () => new Response(null, { status: 204, headers: CORS })) });
}

http.route({
  path: "/react",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const body = await req.json().catch(() => null);
    const kinds = ["heart", "clap", "crown", "fire", "love"];
    if (
      !body ||
      typeof body.candidateId !== "string" ||
      typeof body.browserId !== "string" ||
      !BROWSER_ID.test(body.browserId) ||
      !(body.kind === null || kinds.includes(body.kind))
    ) {
      return json({ ok: false, code: "invalid" }, 400);
    }
    try {
      const result = await ctx.runMutation(internal.cheers.react, {
        candidateId: body.candidateId as Id<"candidates">,
        kind: body.kind,
        browserId: body.browserId,
        ipHash: await networkHash(req),
      });
      return json(result);
    } catch {
      return json({ ok: false, code: "invalid" }, 400);
    }
  }),
});

http.route({
  path: "/cheer",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const body = await req.json().catch(() => null);
    if (
      !body ||
      typeof body.candidateId !== "string" ||
      typeof body.presetId !== "string" ||
      typeof body.browserId !== "string" ||
      !BROWSER_ID.test(body.browserId)
    ) {
      return json({ ok: false, code: "invalid" }, 400);
    }
    try {
      const result = await ctx.runMutation(internal.cheers.cheer, {
        candidateId: body.candidateId as Id<"candidates">,
        presetId: body.presetId as Id<"cheerPresets">,
        browserId: body.browserId,
        ipHash: await networkHash(req),
      });
      return json(result);
    } catch {
      return json({ ok: false, code: "invalid" }, 400);
    }
  }),
});

export default http;

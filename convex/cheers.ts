import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalMutation, mutation, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { getActiveRoom, getActor, requireOwner } from "./authz";
import { log } from "./activity";

export const REACTION_KINDS = ["heart", "clap", "crown", "fire", "love"] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];
const kindValidator = v.union(
  v.literal("heart"),
  v.literal("clap"),
  v.literal("crown"),
  v.literal("fire"),
  v.literal("love")
);

// How many reactions / cheers one network (IP address) can add per candidate.
// Not 1: a whole campus can share one Wi-Fi address.
export const PER_NETWORK_LIMIT = 30;
const RECENT_CHEERS = 6;
// How many of a candidate's newest cheers to look through for the "recent"
// list (cheers sent with a preset that was turned off are skipped).
const RECENT_SCAN = 50;

type Result =
  | { ok: true }
  | { ok: false; code: "closed" | "invalid" | "limit" | "already" };

// Candidates can be cheered only while they're in the live (active) event.
async function liveCandidate(ctx: any, candidateId: Id<"candidates">) {
  const candidate = await ctx.db.get(candidateId);
  if (!candidate) return null;
  const room = await ctx.db.get(candidate.roomId);
  if (!room || !room.active) return null;
  return candidate;
}

async function bumpTotal(
  ctx: any,
  roomId: Id<"metadata">,
  candidateId: Id<"candidates">,
  kind: string,
  delta: number
) {
  const row = await ctx.db
    .query("reactionTotals")
    .withIndex("by_candidate_kind", (q: any) => q.eq("candidateId", candidateId).eq("kind", kind))
    .unique();
  if (row) {
    await ctx.db.patch(row._id, { count: Math.max(0, row.count + delta) });
  } else if (delta > 0) {
    await ctx.db.insert("reactionTotals", { roomId, candidateId, kind, count: delta });
  }
}

// Same idea for cheers: one running count per candidate and preset.
async function bumpCheerTotal(
  ctx: any,
  roomId: Id<"metadata">,
  candidateId: Id<"candidates">,
  presetId: Id<"cheerPresets">,
  delta: number
) {
  const row = await ctx.db
    .query("cheerTotals")
    .withIndex("by_candidate_preset", (q: any) => q.eq("candidateId", candidateId).eq("presetId", presetId))
    .unique();
  if (row) {
    await ctx.db.patch(row._id, { count: Math.max(0, row.count + delta) });
  } else if (delta > 0) {
    await ctx.db.insert("cheerTotals", { roomId, candidateId, presetId, count: delta });
  }
}

// ---------------------------------------------------------------------------
// Writes. Only reachable through the HTTP action in http.ts, which supplies
// the hashed network address the browser can't fake.
// ---------------------------------------------------------------------------

export const react = internalMutation({
  args: {
    candidateId: v.id("candidates"),
    kind: v.union(kindValidator, v.null()), // null removes the reaction
    browserId: v.string(),
    ipHash: v.string(),
  },
  handler: async (ctx, args): Promise<Result> => {
    const candidate = await liveCandidate(ctx, args.candidateId);
    if (!candidate) return { ok: false, code: "closed" };

    const existing = await ctx.db
      .query("reactions")
      .withIndex("by_candidate_browser", (q) =>
        q.eq("candidateId", args.candidateId).eq("browserId", args.browserId)
      )
      .unique();

    if (existing) {
      if (args.kind === existing.kind) return { ok: true };
      await bumpTotal(ctx, candidate.roomId, args.candidateId, existing.kind, -1);
      if (args.kind === null) {
        await ctx.db.delete(existing._id);
      } else {
        await ctx.db.patch(existing._id, { kind: args.kind, createdAt: Date.now() });
        await bumpTotal(ctx, candidate.roomId, args.candidateId, args.kind, 1);
      }
      return { ok: true };
    }
    if (args.kind === null) return { ok: true };

    const fromNetwork = await ctx.db
      .query("reactions")
      .withIndex("by_candidate_ip", (q) =>
        q.eq("candidateId", args.candidateId).eq("ipHash", args.ipHash)
      )
      .take(PER_NETWORK_LIMIT);
    if (fromNetwork.length >= PER_NETWORK_LIMIT) return { ok: false, code: "limit" };

    await ctx.db.insert("reactions", {
      roomId: candidate.roomId,
      candidateId: args.candidateId,
      kind: args.kind,
      browserId: args.browserId,
      ipHash: args.ipHash,
      createdAt: Date.now(),
    });
    await bumpTotal(ctx, candidate.roomId, args.candidateId, args.kind, 1);
    return { ok: true };
  },
});

export const cheer = internalMutation({
  args: {
    candidateId: v.id("candidates"),
    presetId: v.id("cheerPresets"),
    browserId: v.string(),
    ipHash: v.string(),
  },
  handler: async (ctx, args): Promise<Result> => {
    const candidate = await liveCandidate(ctx, args.candidateId);
    if (!candidate) return { ok: false, code: "closed" };
    const preset = await ctx.db.get(args.presetId);
    if (!preset || !preset.active) return { ok: false, code: "invalid" };

    const mine = await ctx.db
      .query("cheers")
      .withIndex("by_candidate_browser", (q) =>
        q.eq("candidateId", args.candidateId).eq("browserId", args.browserId)
      )
      .first();
    if (mine) {
      // One cheer each, but it can be changed. It keeps its time and its place
      // in the list, so changing it back and forth can't push it to the top.
      if (mine.presetId === args.presetId) return { ok: true };
      await ctx.db.patch(mine._id, { presetId: args.presetId });
      await bumpCheerTotal(ctx, candidate.roomId, args.candidateId, mine.presetId, -1);
      await bumpCheerTotal(ctx, candidate.roomId, args.candidateId, args.presetId, 1);
      return { ok: true };
    }

    const fromNetwork = await ctx.db
      .query("cheers")
      .withIndex("by_candidate_ip", (q) =>
        q.eq("candidateId", args.candidateId).eq("ipHash", args.ipHash)
      )
      .take(PER_NETWORK_LIMIT);
    if (fromNetwork.length >= PER_NETWORK_LIMIT) return { ok: false, code: "limit" };

    await ctx.db.insert("cheers", {
      roomId: candidate.roomId,
      candidateId: args.candidateId,
      presetId: args.presetId,
      browserId: args.browserId,
      ipHash: args.ipHash,
      createdAt: Date.now(),
    });
    await bumpCheerTotal(ctx, candidate.roomId, args.candidateId, args.presetId, 1);
    return { ok: true };
  },
});

// ---------------------------------------------------------------------------
// Public reads (no browser ids or network hashes ever leave the server)
// ---------------------------------------------------------------------------

export const forCandidate = query({
  args: { candidateId: v.id("candidates"), browserId: v.optional(v.string()) },
  handler: async (ctx, { candidateId, browserId }) => {
    const totals = await ctx.db
      .query("reactionTotals")
      .withIndex("by_candidate_kind", (q) => q.eq("candidateId", candidateId))
      .collect();
    const reactions: Record<string, number> = {};
    for (const r of totals) reactions[r.kind] = r.count;

    const presets = (await ctx.db.query("cheerPresets").withIndex("by_order").collect()).filter(
      (p) => p.active
    );
    const presetText = new Map(presets.map((p) => [p._id, p.text]));

    // Cheers per preset (from the running totals), plus the latest few.
    // Presets that were removed or turned off by an admin are left out.
    const cheerRows = await ctx.db
      .query("cheerTotals")
      .withIndex("by_candidate_preset", (q) => q.eq("candidateId", candidateId))
      .take(500);
    const perPreset: Record<string, number> = {};
    let totalCheers = 0;
    for (const r of cheerRows) {
      if (!presetText.has(r.presetId) || r.count <= 0) continue;
      perPreset[r.presetId] = (perPreset[r.presetId] ?? 0) + r.count;
      totalCheers += r.count;
    }
    const newest = await ctx.db
      .query("cheers")
      .withIndex("by_candidate", (q) => q.eq("candidateId", candidateId))
      .order("desc")
      .take(RECENT_SCAN);
    const recent = newest
      .filter((c) => presetText.has(c.presetId))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, RECENT_CHEERS)
      .map((c) => ({ id: c._id, text: presetText.get(c.presetId)!, createdAt: c.createdAt }));

    let mine: { reaction: string | null; cheered: boolean; presetId: Id<"cheerPresets"> | null } = {
      reaction: null,
      cheered: false,
      presetId: null,
    };
    if (browserId) {
      const r = await ctx.db
        .query("reactions")
        .withIndex("by_candidate_browser", (q) =>
          q.eq("candidateId", candidateId).eq("browserId", browserId)
        )
        .unique();
      const myCheer = await ctx.db
        .query("cheers")
        .withIndex("by_candidate_browser", (q) =>
          q.eq("candidateId", candidateId).eq("browserId", browserId)
        )
        .first();
      mine = { reaction: r?.kind ?? null, cheered: myCheer !== null, presetId: myCheer?.presetId ?? null };
    }

    return {
      reactions,
      totalReactions: Object.values(reactions).reduce((a, b) => a + b, 0),
      presets: presets.map((p) => ({ id: p._id, text: p.text, count: perPreset[p._id] ?? 0 })),
      totalCheers,
      recent,
      mine,
    };
  },
});

// Every cheer for one candidate, newest first, a page at a time. Cheers sent with
// a preset that was turned off or removed are left out, so a page can come back
// shorter than asked for.
export const listForCandidate = query({
  args: { candidateId: v.id("candidates"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { candidateId, paginationOpts }) => {
    const presetText = new Map(
      (await ctx.db.query("cheerPresets").collect()).filter((p) => p.active).map((p) => [p._id, p.text])
    );
    const result = await ctx.db
      .query("cheers")
      .withIndex("by_candidate", (q) => q.eq("candidateId", candidateId))
      .order("desc")
      .paginate({ ...paginationOpts, numItems: Math.min(Math.max(1, paginationOpts.numItems), 50) });
    return {
      ...result,
      // Only what the page shows: no browser ids or network hashes
      page: result.page
        .filter((c) => presetText.has(c.presetId))
        .map((c) => ({ id: c._id, text: presetText.get(c.presetId)!, createdAt: c.createdAt })),
    };
  },
});

// Reaction totals for every candidate in the live event (home page)
export const roomTotals = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const room = await getActiveRoom(ctx, args.room);
    if (!room) return {};
    const rows = await ctx.db
      .query("reactionTotals")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .collect();
    const out: Record<string, number> = {};
    for (const r of rows) out[r.candidateId] = (out[r.candidateId] ?? 0) + r.count;
    return out;
  },
});

// The mix behind each home page card: reaction counts per kind and the number of
// cheers, for every candidate in the live event, in one query.
//   { [candidateId]: { reactions: { fire: 12, clap: 8, ... }, cheers: 4 } }
// Kinds with no reactions are left out. Cheers sent with a preset that an admin
// turned off or removed aren't counted (same as the candidate page).
export const roomBreakdown = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const out: Record<string, { reactions: Partial<Record<ReactionKind, number>>; cheers: number }> = {};
    const room = await getActiveRoom(ctx, args.room);
    if (!room) return out;

    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
      .collect();
    for (const c of candidates) out[c._id] = { reactions: {}, cheers: 0 };

    const rows = await ctx.db
      .query("reactionTotals")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .collect();
    for (const r of rows) {
      const entry = out[r.candidateId];
      if (!entry || r.count <= 0 || !(REACTION_KINDS as readonly string[]).includes(r.kind)) continue;
      const kind = r.kind as ReactionKind;
      entry.reactions[kind] = (entry.reactions[kind] ?? 0) + r.count;
    }

    // Cheers from the running totals (one row per candidate and preset)
    const activePresets = new Set(
      (await ctx.db.query("cheerPresets").collect()).filter((p) => p.active).map((p) => p._id)
    );
    const cheerRows = await ctx.db
      .query("cheerTotals")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .collect();
    for (const r of cheerRows) {
      const entry = out[r.candidateId];
      if (!entry || r.count <= 0 || !activePresets.has(r.presetId)) continue;
      entry.cheers += r.count;
    }
    return out;
  },
});

// ---------------------------------------------------------------------------
// Admin: manage the preset list
// ---------------------------------------------------------------------------

const MAX_PRESET_LENGTH = 80;
function cleanText(text: string) {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) throw new ConvexError("Write the cheer first.");
  if (t.length > MAX_PRESET_LENGTH) throw new ConvexError(`Keep it under ${MAX_PRESET_LENGTH} characters.`);
  return t;
}

export const listPresetsAdmin = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getActor(ctx))?.isOwner) return [];
    const presets = await ctx.db.query("cheerPresets").withIndex("by_order").collect();
    return Promise.all(
      presets.map(async (p) => ({
        ...p,
        uses: (
          await ctx.db.query("cheerTotals").withIndex("by_preset", (q) => q.eq("presetId", p._id)).collect()
        ).reduce((sum, r) => sum + Math.max(0, r.count), 0),
      }))
    );
  },
});

export const createPreset = mutation({
  args: { text: v.string() },
  handler: async (ctx, { text }) => {
    const actor = await requireOwner(ctx);
    await log(ctx, actor, "Added a cheer", { detail: text });
    const last = await ctx.db.query("cheerPresets").withIndex("by_order").order("desc").first();
    return ctx.db.insert("cheerPresets", {
      text: cleanText(text),
      active: true,
      order: (last?.order ?? 0) + 1,
      createdAt: Date.now(),
    });
  },
});

export const updatePreset = mutation({
  args: {
    id: v.id("cheerPresets"),
    text: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, { id, text, active }) => {
    const actor = await requireOwner(ctx);
    await log(ctx, actor, "Changed a cheer");
    if (!(await ctx.db.get(id))) throw new ConvexError("That cheer no longer exists.");
    await ctx.db.patch(id, {
      ...(text !== undefined ? { text: cleanText(text) } : {}),
      ...(active !== undefined ? { active } : {}),
    });
  },
});

export const movePreset = mutation({
  args: { id: v.id("cheerPresets"), direction: v.union(v.literal("up"), v.literal("down")) },
  handler: async (ctx, { id, direction }) => {
    await requireOwner(ctx);
    const list = await ctx.db.query("cheerPresets").withIndex("by_order").collect();
    const i = list.findIndex((p) => p._id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= list.length) return;
    await ctx.db.patch(list[i]._id, { order: list[j].order });
    await ctx.db.patch(list[j]._id, { order: list[i].order });
  },
});

// Deleting a preset also deletes the cheers people sent with it.
export const deletePreset = mutation({
  args: { id: v.id("cheerPresets") },
  handler: async (ctx, { id }) => {
    const actor = await requireOwner(ctx);
    await log(ctx, actor, "Deleted a cheer and everything sent with it");
    const used = await ctx.db.query("cheers").withIndex("by_presetId", (q) => q.eq("presetId", id)).collect();
    for (const c of used) await ctx.db.delete(c._id);
    const totals = await ctx.db.query("cheerTotals").withIndex("by_preset", (q) => q.eq("presetId", id)).collect();
    for (const t of totals) await ctx.db.delete(t._id);
    await ctx.db.delete(id);
  },
});

// One-off: add the starter list if there are no presets yet (admin only).
export const seedDefaultPresets = mutation({
  args: {},
  handler: async (ctx) => {
    const actor = await requireOwner(ctx);
    await log(ctx, actor, "Added the starter cheers");
    if (await ctx.db.query("cheerPresets").first()) return 0;
    const defaults = [
      "ကံကောင်းပါစေ 🍀",
      "အားပေးနေပါတယ် 💪",
      "ဂုဏ်ယူပါတယ် 👏",
      "အရမ်းတော်တယ် ✨",
      "လှပါတယ် 🌸",
      "ချန်ပီယံဖြစ်ပါစေ 👑",
    ];
    for (const [i, text] of defaults.entries()) {
      await ctx.db.insert("cheerPresets", { text, active: true, order: i + 1, createdAt: Date.now() });
    }
    return defaults.length;
  },
});

// ---------------------------------------------------------------------------
// Migration: build cheerTotals from the cheers already sent. Safe to run any
// number of times: it recounts from `cheers` and sets every total to that
// count (rows that no longer match any cheer are deleted). Run with
//   npx convex run cheers:backfillCheerTotals
// ---------------------------------------------------------------------------

const BACKFILL_MAX_CHEERS = 8000;

export const backfillCheerTotals = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cheers = await ctx.db.query("cheers").take(BACKFILL_MAX_CHEERS + 1);
    if (cheers.length > BACKFILL_MAX_CHEERS) {
      throw new ConvexError(`More than ${BACKFILL_MAX_CHEERS} cheers: backfill them in batches instead.`);
    }

    const want = new Map<
      string,
      { roomId: Id<"metadata">; candidateId: Id<"candidates">; presetId: Id<"cheerPresets">; count: number }
    >();
    for (const c of cheers) {
      const k = `${c.candidateId}|${c.presetId}`;
      const row = want.get(k);
      if (row) row.count += 1;
      else want.set(k, { roomId: c.roomId, candidateId: c.candidateId, presetId: c.presetId, count: 1 });
    }

    let inserted = 0;
    let updated = 0;
    let deleted = 0;
    let unchanged = 0;
    const existing = await ctx.db.query("cheerTotals").collect();
    for (const row of existing) {
      const k = `${row.candidateId}|${row.presetId}`;
      const target = want.get(k);
      if (!target) {
        await ctx.db.delete(row._id);
        deleted++;
        continue;
      }
      want.delete(k); // handled; a second row for the same pair is a duplicate
      if (row.count !== target.count || row.roomId !== target.roomId) {
        await ctx.db.patch(row._id, { count: target.count, roomId: target.roomId });
        updated++;
      } else {
        unchanged++;
      }
    }
    for (const target of want.values()) {
      await ctx.db.insert("cheerTotals", target);
      inserted++;
    }
    return { cheers: cheers.length, inserted, updated, deleted, unchanged };
  },
});

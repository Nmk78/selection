import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { QueryCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { getActiveRoom, managedRoom, requireActor } from "./authz";
import { agendaLiveFields } from "./schema";

// The agenda board, shared with every device that has the big screen page open.
// The show laptop works from its own copy, so it carries on without internet;
// this is how the other devices follow. Videos never come here: they stay on
// the laptop they were chosen on.
//
// Each event has its own board. The freeze doesn't stop it: the show carries on
// after the results are out.
//
// Two rows per event, one per table: the running order (large, rarely changes) and the
// current step (tiny, changes with every press), so a press sends little.

// A 42-section agenda is about 12 KB
const MAX_PLAN = 200_000;

const planOf = (ctx: QueryCtx, roomId: Id<"metadata">) =>
  ctx.db.query("agendaPlan").withIndex("by_roomId", (q) => q.eq("roomId", roomId)).first();
const liveOf = (ctx: QueryCtx, roomId: Id<"metadata">) =>
  ctx.db.query("agendaLive").withIndex("by_roomId", (q) => q.eq("roomId", roomId)).first();

export const plan = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const room = await getActiveRoom(ctx, args.room);
    return room ? ((await planOf(ctx, room._id))?.json ?? null) : null;
  },
});

export const live = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const room = await getActiveRoom(ctx, args.room);
    const row = room && (await liveOf(ctx, room._id));
    if (!row) return null;
    const { at, tag, pos, slides, playing, command } = row;
    return { at, tag, pos, slides, playing, command };
  },
});

/**
 * Admins only. `at` counts changes: only a newer one is kept, so a device that
 * was offline can't put the show back to an older step. `plan` is sent only when
 * the running order changed.
 */
export const save = mutation({
  args: { room: v.optional(v.id("metadata")), live: v.object(agendaLiveFields), plan: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ ok: boolean }> => {
    await requireActor(ctx);
    const room = await managedRoom(ctx, args.room);
    if (!room) throw new ConvexError("Choose an event first.");
    if (args.plan !== undefined && args.plan.length > MAX_PLAN) throw new ConvexError("This agenda is too large to share.");

    const row = await liveOf(ctx, room._id);
    if (row && args.live.at <= row.at) return { ok: false };
    const old = await planOf(ctx, room._id);
    if (!old && args.plan === undefined) return { ok: false };

    if (args.plan !== undefined) {
      if (old) await ctx.db.patch(old._id, { json: args.plan });
      else await ctx.db.insert("agendaPlan", { roomId: room._id, json: args.plan });
    }
    if (row) await ctx.db.patch(row._id, args.live);
    else await ctx.db.insert("agendaLive", { roomId: room._id, ...args.live });
    return { ok: true };
  },
});

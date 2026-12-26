import { ConvexError, v } from "convex/values";
import { Doc } from "./_generated/dataModel";
import { MutationCtx, QueryCtx, mutation } from "./_generated/server";
import { log } from "./activity";
import { requireOwner } from "./authz";
import { scoreRoom } from "./scoreCalculation";

// A frozen event can't change: every mutation on it goes through
// requireRoomWrite (authz.ts), and votes and ratings check the freeze too.
// Events freeze by themselves at the Result step (metadata.ts).

/** The fields that freeze an event, with its scores as they stand */
export async function frozenFields(ctx: QueryCtx | MutationCtx, room: Doc<"metadata">, auto: boolean) {
  const candidates = await ctx.db
    .query("candidates")
    .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
    .collect();
  const votes = await ctx.db
    .query("votes")
    .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
    .collect();
  const finalScores = scoreRoom({ ...room, finalScores: undefined }, candidates, votes)
    .sort((a, b) => a.rank - b.rank)
    .map((c) => ({
      candidateId: c._id,
      totalVotes: c.totalVotes,
      totalRating: c.totalRating,
      combinedScore: c.combinedScore,
      isFinalist: c.isFinalist,
    }));
  return { frozen: { at: Date.now(), auto }, finalScores };
}

export const freeze = mutation({
  args: { id: v.id("metadata") },
  handler: async (ctx, { id }) => {
    const actor = await requireOwner(ctx);
    const room = await ctx.db.get(id);
    if (!room) throw new ConvexError("Event not found.");
    if (room.frozen) return;
    await ctx.db.patch(id, { ...(await frozenFields(ctx, room, false)), updatedAt: Date.now() });
    await log(ctx, actor, "Froze the event", { roomId: id });
  },
});

export const unfreeze = mutation({
  args: { id: v.id("metadata"), reason: v.string() },
  handler: async (ctx, { id, reason }) => {
    const actor = await requireOwner(ctx);
    const why = reason.trim();
    if (why.length < 5) throw new ConvexError("Write a short reason. It is kept in the activity log.");
    const room = await ctx.db.get(id);
    if (!room) throw new ConvexError("Event not found.");
    if (!room.frozen) return;
    await ctx.db.patch(id, { frozen: undefined, finalScores: undefined, updatedAt: Date.now() });
    await log(ctx, actor, "Unfroze the event", { roomId: id, detail: why.slice(0, 500) });
  },
});

import { paginationOptsValidator } from "convex/server";
import { MutationCtx, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { Actor, getActor } from "./authz";

/** Adds one line to the activity log. Runs in the same transaction as the change, so neither happens alone. */
export async function log(
  ctx: MutationCtx,
  actor: Actor,
  action: string,
  about: { roomId?: Id<"metadata">; detail?: string } = {}
) {
  await ctx.db.insert("activityLog", {
    at: Date.now(),
    userId: actor.userId,
    who: actor.user.email ?? actor.user.name ?? "Unknown",
    action,
    ...about,
  });
}

/** Owner only, newest first */
export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    if (!(await getActor(ctx))?.isOwner) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("activityLog").withIndex("by_at").order("desc").paginate({
      ...paginationOpts,
      numItems: Math.min(Math.max(1, paginationOpts.numItems), 100),
    });
    const titles = new Map<string, string>();
    for (const row of result.page) {
      if (row.roomId && !titles.has(row.roomId)) {
        titles.set(row.roomId, (await ctx.db.get(row.roomId))?.title ?? "Deleted event");
      }
    }
    return {
      ...result,
      page: result.page.map((r) => ({
        id: r._id,
        at: r.at,
        who: r.who,
        action: r.action,
        detail: r.detail,
        event: r.roomId ? titles.get(r.roomId) : undefined,
      })),
    };
  },
});

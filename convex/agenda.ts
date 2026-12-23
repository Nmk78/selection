import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./authz";
import { agendaLiveFields } from "./schema";

// The agenda board, shared with every device that has the big screen page open.
// The show laptop works from its own copy, so it carries on without internet;
// this is how the other devices follow. Videos never come here: they stay on
// the laptop they were chosen on.
//
// Two rows, one per table: the running order (large, rarely changes) and the
// current step (tiny, changes with every press), so a press sends little.

// A 42-section agenda is about 12 KB
const MAX_PLAN = 200_000;

export const plan = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query("agendaPlan").first())?.json ?? null,
});

export const live = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("agendaLive").first();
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
  args: { live: v.object(agendaLiveFields), plan: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ ok: boolean }> => {
    await requireAdmin(ctx);
    if (args.plan !== undefined && args.plan.length > MAX_PLAN) throw new Error("This agenda is too large to share.");

    const row = await ctx.db.query("agendaLive").first();
    if (row && args.live.at <= row.at) return { ok: false };
    const old = await ctx.db.query("agendaPlan").first();
    if (!old && args.plan === undefined) return { ok: false };

    if (args.plan !== undefined) {
      if (old) await ctx.db.patch(old._id, { json: args.plan });
      else await ctx.db.insert("agendaPlan", { json: args.plan });
    }
    if (row) await ctx.db.patch(row._id, args.live);
    else await ctx.db.insert("agendaLive", args.live);
    return { ok: true };
  },
});

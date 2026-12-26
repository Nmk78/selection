import { query, mutation } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { getActor, requireOwner } from "./authz";
import { log } from "./activity";
import { Id } from "./_generated/dataModel";
import { MutationCtx } from "./_generated/server";

// Maximum number of history records to keep per announcement
const MAX_HISTORY_PER_ANNOUNCEMENT = 100;

// Helper function to clean up old history records
async function cleanupHistory(
  ctx: MutationCtx,
  announcementId: Id<"announcements">
) {
  const allHistory = await ctx.db
    .query("announcementHistory")
    .withIndex("by_announcementId_timestamp", (q) =>
      q.eq("announcementId", announcementId)
    )
    .order("desc")
    .collect();

  // If we have more than the max, delete the oldest ones
  if (allHistory.length > MAX_HISTORY_PER_ANNOUNCEMENT) {
    const recordsToDelete = allHistory.slice(MAX_HISTORY_PER_ANNOUNCEMENT);
    await Promise.all(
      recordsToDelete.map((record) => ctx.db.delete(record._id))
    );
  }
}

// Get all announcements (owner only)
export const getAll = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getActor(ctx))?.isOwner) return [];

    return await ctx.db
      .query("announcements")
      .order("desc")
      .collect();
  },
});

// Get active announcements (public)
export const getActive = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("announcements")
      .withIndex("by_active", (q) => q.eq("active", true))
      .order("desc")
      .collect();
  },
});

// Create announcement (owner only)
export const create = mutation({
  args: {
    message: v.string(),
    type: v.union(
      v.literal("info"),
      v.literal("important"),
      v.literal("warning"),
      v.literal("success")
    ),
    active: v.boolean(),
  },
  handler: async (ctx, { message, type, active }) => {
    const actor = await requireOwner(ctx);
    const userId = actor.userId;

    const now = Date.now();
    const announcementId = await ctx.db.insert("announcements", {
      message,
      type,
      active,
      createdAt: now,
      updatedAt: now,
    });

    // Log history if created as active
    if (active) {
      await ctx.db.insert("announcementHistory", {
        announcementId,
        action: "activated",
        userId,
        timestamp: now,
      });
      await cleanupHistory(ctx, announcementId);
    }

    await log(ctx, actor, "Added an announcement", { detail: message.slice(0, 200) });
    return announcementId;
  },
});

// Update announcement (owner only)
export const update = mutation({
  args: {
    id: v.id("announcements"),
    message: v.optional(v.string()),
    type: v.optional(
      v.union(
        v.literal("info"),
        v.literal("important"),
        v.literal("warning"),
        v.literal("success")
      )
    ),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, { id, message, type, active }) => {
    const actor = await requireOwner(ctx);
    const userId = actor.userId;

    const announcement = await ctx.db.get(id);
    if (!announcement) {
      throw new ConvexError("Announcement not found");
    }

    // Log history if active status is changing
    if (active !== undefined && active !== announcement.active) {
      await ctx.db.insert("announcementHistory", {
        announcementId: id,
        action: active ? "activated" : "deactivated",
        userId,
        timestamp: Date.now(),
      });
      await cleanupHistory(ctx, id);
    }

    await ctx.db.patch(id, {
      ...(message !== undefined && { message }),
      ...(type !== undefined && { type }),
      ...(active !== undefined && { active }),
      updatedAt: Date.now(),
    });

    await log(ctx, actor, "Changed an announcement", { detail: (message ?? announcement.message).slice(0, 200) });
    return { success: true };
  },
});

// Get history for an announcement (owner only)
export const getHistory = query({
  args: {
    announcementId: v.id("announcements"),
  },
  handler: async (ctx, { announcementId }) => {
    if (!(await getActor(ctx))?.isOwner) return [];

    const history = await ctx.db
      .query("announcementHistory")
      .withIndex("by_announcementId", (q) =>
        q.eq("announcementId", announcementId)
      )
      .order("desc")
      .collect();

    // Get user details for each history entry
    const historyWithUsers = await Promise.all(
      history.map(async (entry) => {
        const user = await ctx.db.get(entry.userId);
        return {
          ...entry,
          userName: user?.name || user?.email || "Unknown",
        };
      })
    );

    return historyWithUsers;
  },
});

// Delete announcement (owner only)
export const remove = mutation({
  args: {
    id: v.id("announcements"),
  },
  handler: async (ctx, { id }) => {
    const actor = await requireOwner(ctx);

    const announcement = await ctx.db.get(id);
    if (!announcement) {
      throw new ConvexError("Announcement not found");
    }

    // Delete all history records for this announcement
    const historyRecords = await ctx.db
      .query("announcementHistory")
      .withIndex("by_announcementId", (q) => q.eq("announcementId", id))
      .collect();
    
    await Promise.all(
      historyRecords.map((record) => ctx.db.delete(record._id))
    );

    await ctx.db.delete(id);
    await log(ctx, actor, "Deleted an announcement", { detail: announcement.message.slice(0, 200) });
    return { success: true };
  },
});

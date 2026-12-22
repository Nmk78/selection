import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { auth } from "./auth";

// Get the current authenticated user
export const current = query({
  args: {},
  handler: async (ctx) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      return null;
    }
    return await ctx.db.get(userId);
  },
});

// Check if current user is admin
export const isAdmin = query({
  args: {},
  handler: async (ctx) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      return false;
    }
    const user = await ctx.db.get(userId);
    return user?.role === "admin";
  },
});

// Get user by ID (admin only: user records include email addresses)
export const getById = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const callerId = await auth.getUserId(ctx);
    const caller = callerId ? await ctx.db.get(callerId) : null;
    if (caller?.role !== "admin") {
      return null;
    }
    return await ctx.db.get(userId);
  },
});

// ========== INVITE MANAGEMENT ==========

// Create an invite (admin only)
export const createInvite = mutation({
  args: {
    email: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
  },
  handler: async (ctx, { email, role }) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const user = await ctx.db.get(userId);
    if (user?.role !== "admin") {
      throw new Error("Only admins can create invites");
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Check if invite already exists
    const existing = await ctx.db
      .query("invites")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .first();

    if (existing) {
      throw new Error("Invite already exists for this email");
    }

    // Check if user already exists
    const existingUser = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", normalizedEmail))
      .first();

    if (existingUser) {
      throw new Error("User already exists with this email");
    }

    const inviteId = await ctx.db.insert("invites", {
      email: normalizedEmail,
      role,
      invitedBy: userId,
      used: false,
      createdAt: Date.now(),
    });

    return { success: true, inviteId };
  },
});

// Get all invites (admin only)
export const getInvites = query({
  args: {},
  handler: async (ctx) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      return [];
    }

    const user = await ctx.db.get(userId);
    if (user?.role !== "admin") {
      return [];
    }

    return await ctx.db.query("invites").order("desc").collect();
  },
});

// Delete an invite (admin only)
export const deleteInvite = mutation({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, { inviteId }) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const user = await ctx.db.get(userId);
    if (user?.role !== "admin") {
      throw new Error("Only admins can delete invites");
    }

    const invite = await ctx.db.get(inviteId);
    if (!invite) {
      throw new Error("Invite not found");
    }

    if (invite.used) {
      throw new Error("Cannot delete a used invite");
    }

    await ctx.db.delete(inviteId);
    return { success: true };
  },
});

// Check if any users exist (for first admin setup)
export const hasUsers = query({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").first();
    return !!users;
  },
});

// Create first admin invite (only if no users exist).
// Internal so nobody on the internet can claim admin on an empty database. Run it from
// the Convex dashboard (Functions > users:createFirstAdminInvite) or with
// `npx convex run users:createFirstAdminInvite '{"email":"you@example.com"}'`.
export const createFirstAdminInvite = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    // Check if any users exist
    const existingUser = await ctx.db.query("users").first();
    if (existingUser) {
      throw new Error("Users already exist. Contact an admin for an invite.");
    }

    // Check if any invites exist
    const existingInvite = await ctx.db.query("invites").first();
    if (existingInvite) {
      throw new Error("An invite already exists.");
    }

    const normalizedEmail = email.toLowerCase().trim();

    await ctx.db.insert("invites", {
      email: normalizedEmail,
      role: "admin",
      used: false,
      createdAt: Date.now(),
    });

    return { success: true };
  },
});

// Take admin rights away from someone (their account stays, as a normal user),
// and delete their invites so signing in again can't make them admin.
// Internal: run it from the Convex dashboard or with
// `npx convex run users:revokeAdmin '{"email":"someone@example.com"}'`.
export const revokeAdmin = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const normalizedEmail = email.toLowerCase().trim();
    const users = (await ctx.db.query("users").collect()).filter(
      (u) => (u.email ?? "").toLowerCase().trim() === normalizedEmail
    );
    const admins = (await ctx.db.query("users").collect()).filter((u) => u.role === "admin");
    const remaining = admins.filter((u) => !users.some((x) => x._id === u._id));
    if (remaining.length === 0) {
      throw new Error("That would leave no admins. Keep at least one.");
    }
    for (const u of users) {
      if (u.role === "admin") await ctx.db.patch(u._id, { role: "user" });
    }
    const invites = await ctx.db
      .query("invites")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .collect();
    for (const i of invites) await ctx.db.delete(i._id);
    return { demoted: users.filter((u) => u.role === "admin").length, invitesDeleted: invites.length };
  },
});

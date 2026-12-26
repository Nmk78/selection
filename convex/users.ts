import { MutationCtx, query, mutation, internalMutation } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { log } from "./activity";
import { getActor, requireOwner } from "./authz";
import { ConvexError, v } from "convex/values";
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

/** May open the dashboard: the owner, or an admin with a faculty */
export const isAdmin = query({
  args: {},
  handler: async (ctx) => (await getActor(ctx)) !== null,
});

/** What the dashboard should offer this person. The server checks every action again. */
export const access = query({
  args: {},
  handler: async (ctx) => {
    const actor = await getActor(ctx);
    return actor ? { isOwner: actor.isOwner, facultyIds: actor.facultyIds } : null;
  },
});

// ========== ADMINS AND INVITES (owner only) ==========

async function checkFaculties(ctx: MutationCtx, ids: Id<"faculties">[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) throw new ConvexError("Choose at least one faculty.");
  const names: string[] = [];
  for (const id of unique) {
    const f = await ctx.db.get(id);
    if (!f) throw new ConvexError("Faculty not found.");
    names.push(f.short);
  }
  return { ids: unique, names: names.join(", ") };
}

/** Everyone who can open the dashboard */
export const getAdmins = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getActor(ctx))?.isOwner) return [];
    return (await ctx.db.query("users").collect())
      .filter((u) => u.role === "owner" || u.role === "admin")
      .map((u) => ({
        _id: u._id,
        name: u.name,
        email: u.email,
        isOwner: u.role === "owner",
        facultyIds: u.facultyIds ?? [],
      }));
  },
});

/** Invites an email, or gives access straight away to someone who has signed in before */
export const createInvite = mutation({
  args: { email: v.string(), facultyIds: v.array(v.id("faculties")) },
  handler: async (ctx, { email, facultyIds }) => {
    const actor = await requireOwner(ctx);
    const { ids, names } = await checkFaculties(ctx, facultyIds);
    const normalizedEmail = email.toLowerCase().trim();
    if (!normalizedEmail.includes("@")) throw new ConvexError("Write a full email address.");

    const existingUser = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", normalizedEmail))
      .first();
    if (existingUser) {
      if (existingUser.role === "owner" || existingUser.role === "admin") {
        throw new ConvexError("This person already has access. Change it in the list below.");
      }
      await ctx.db.patch(existingUser._id, { role: "admin", facultyIds: ids });
      await log(ctx, actor, "Gave admin access", { detail: `${normalizedEmail}: ${names}` });
      return { success: true, invited: false };
    }

    const invites = await ctx.db
      .query("invites")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .collect();
    if (invites.some((i) => !i.used)) throw new ConvexError("Invite already exists for this email");
    await ctx.db.insert("invites", {
      email: normalizedEmail,
      role: "admin",
      facultyIds: ids,
      invitedBy: actor.userId,
      used: false,
      createdAt: Date.now(),
    });
    await log(ctx, actor, "Invited an admin", { detail: `${normalizedEmail}: ${names}` });
    return { success: true, invited: true };
  },
});

/** Changes an admin's faculties. An empty list takes their access away, at once. */
export const setAccess = mutation({
  args: { userId: v.id("users"), facultyIds: v.array(v.id("faculties")) },
  handler: async (ctx, { userId, facultyIds }) => {
    const actor = await requireOwner(ctx);
    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError("User not found.");
    if (user.role === "owner") throw new ConvexError("The owner's access can't be changed here.");
    const who = user.email ?? user.name ?? "Unknown";
    if (facultyIds.length === 0) {
      await ctx.db.patch(userId, { role: "user", facultyIds: undefined });
      await log(ctx, actor, "Removed an admin", { detail: who });
      return;
    }
    const { ids, names } = await checkFaculties(ctx, facultyIds);
    await ctx.db.patch(userId, { role: "admin", facultyIds: ids });
    await log(ctx, actor, "Changed admin access", { detail: `${who}: ${names}` });
  },
});

export const getInvites = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getActor(ctx))?.isOwner) return [];
    return await ctx.db.query("invites").order("desc").collect();
  },
});

export const deleteInvite = mutation({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, { inviteId }) => {
    const actor = await requireOwner(ctx);
    const invite = await ctx.db.get(inviteId);
    if (!invite) throw new ConvexError("Invite not found");
    if (invite.used) throw new ConvexError("Cannot delete a used invite");
    await ctx.db.delete(inviteId);
    await log(ctx, actor, "Cancelled an invite", { detail: invite.email });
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
// After they sign in, make them the owner with setup:setOwner.
// Internal so nobody on the internet can claim admin on an empty database. Run it from
// the Convex dashboard (Functions > users:createFirstAdminInvite) or with
// `npx convex run users:createFirstAdminInvite '{"email":"you@example.com"}'`.
export const createFirstAdminInvite = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    // Check if any users exist
    const existingUser = await ctx.db.query("users").first();
    if (existingUser) {
      throw new ConvexError("Users already exist. Contact an admin for an invite.");
    }

    // Check if any invites exist
    const existingInvite = await ctx.db.query("invites").first();
    if (existingInvite) {
      throw new ConvexError("An invite already exists.");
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
    if (users.some((u) => u.role === "owner")) {
      throw new ConvexError("That is the owner. Choose a new owner first: setup:setOwner.");
    }
    for (const u of users) {
      if (u.role === "admin") await ctx.db.patch(u._id, { role: "user", facultyIds: undefined });
    }
    const invites = await ctx.db
      .query("invites")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .collect();
    for (const i of invites) await ctx.db.delete(i._id);
    return { demoted: users.filter((u) => u.role === "admin").length, invitesDeleted: invites.length };
  },
});

import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { frozenFields } from "./freeze";
import { resultsOut } from "./rounds";

// Internal: only from the Convex dashboard or `npx convex run`, so nobody who
// is merely signed in to the site can reach the owner's role.

/**
 * Makes this person the one and only owner. An earlier owner becomes a normal
 * user. They must have signed in at least once.
 *   npx convex run setup:setOwner '{"email":"you@example.com"}'
 */
export const setOwner = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const wanted = email.toLowerCase().trim();
    const users = await ctx.db.query("users").collect();
    const next = users.filter((u) => (u.email ?? "").toLowerCase().trim() === wanted);
    if (next.length !== 1) throw new Error(`Found ${next.length} accounts with that email; need exactly one.`);
    for (const u of users) {
      if (u.role === "owner" && u._id !== next[0]._id) await ctx.db.patch(u._id, { role: "user", facultyIds: undefined });
    }
    await ctx.db.patch(next[0]._id, { role: "owner", facultyIds: undefined });
    await ctx.db.insert("activityLog", { at: Date.now(), who: "Convex project", action: "Set the owner", detail: wanted });
    return { owner: next[0]._id };
  },
});

/**
 * One-time move to faculties. Safe to run again: it only fills what is missing.
 * - adds FCS and FCE;
 * - puts every event without a faculty under FCS;
 * - gives the existing agenda board to the live event;
 * - freezes past events, and a live one whose results are out;
 * - other admins: `keepAdmins` true gives them FCS, false takes their access away.
 */
export const install = internalMutation({
  args: { keepAdmins: v.boolean() },
  handler: async (ctx, { keepAdmins }) => {
    if (!(await ctx.db.query("users").collect()).some((u) => u.role === "owner")) {
      throw new Error("Run setup:setOwner first.");
    }
    const done = { faculties: 0, events: 0, frozen: 0, agenda: 0, admins: 0 };
    const now = Date.now();
    for (const [i, f] of [
      { slug: "fcs", short: "FCS", name: "Faculty of Computing" },
      { slug: "fce", short: "FCE", name: "Faculty of Engineering" },
    ].entries()) {
      if (await ctx.db.query("faculties").withIndex("by_slug", (q) => q.eq("slug", f.slug)).first()) continue;
      await ctx.db.insert("faculties", { ...f, order: i + 1, createdAt: now });
      done.faculties++;
    }
    const fcs = (await ctx.db.query("faculties").withIndex("by_slug", (q) => q.eq("slug", "fcs")).first())!;

    for (const room of await ctx.db.query("metadata").collect()) {
      // Only events from before faculties are frozen here; one the owner unfroze later stays open
      if (room.facultyId) continue;
      const freeze = !room.frozen && (!room.active || resultsOut(room.round));
      await ctx.db.patch(room._id, { facultyId: fcs._id, ...(freeze ? await frozenFields(ctx, room, true) : {}) });
      done.events++;
      if (freeze) done.frozen++;
    }

    const live = (await ctx.db.query("metadata").withIndex("by_active", (q) => q.eq("active", true)).collect()).find(
      (r) => r.facultyId === fcs._id
    );
    if (live) {
      for (const table of ["agendaPlan", "agendaLive"] as const) {
        for (const row of await ctx.db.query(table).collect()) {
          if (row.roomId) continue;
          await ctx.db.patch(row._id, { roomId: live._id });
          done.agenda++;
        }
      }
    }

    for (const u of await ctx.db.query("users").collect()) {
      if (u.role !== "admin" || u.facultyIds) continue;
      await ctx.db.patch(u._id, keepAdmins ? { facultyIds: [fcs._id] } : { role: "user" });
      done.admins++;
    }
    // Invites sent before faculties existed would sign in to nothing
    for (const i of await ctx.db.query("invites").collect()) {
      if (i.used || i.role !== "admin" || i.facultyIds) continue;
      if (keepAdmins) await ctx.db.patch(i._id, { facultyIds: [fcs._id] });
      else await ctx.db.delete(i._id);
    }
    await ctx.db.insert("activityLog", {
      at: now,
      who: "Convex project",
      action: "Moved to faculties",
      detail: JSON.stringify(done),
    });
    return done;
  },
});

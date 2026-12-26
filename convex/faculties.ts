import { ConvexError, v } from "convex/values";
import { MutationCtx, QueryCtx, mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { log } from "./activity";
import { canManageFaculty, getActor, getLiveRooms, publicRoom, requireOwner } from "./authz";
import { isStudentVoting, resultsOut } from "./rounds";
import { scoreRoom } from "./scoreCalculation";
import { generateSlug } from "./help";

export const publicFaculty = (f: Doc<"faculties">) => ({
  _id: f._id,
  name: f.name,
  nameMy: f.nameMy,
  short: f.short,
  slug: f.slug,
});

export async function allFaculties(ctx: QueryCtx | MutationCtx) {
  return (await ctx.db.query("faculties").collect()).sort((a, b) => a.order - b.order);
}

/** By its address, or one it had before */
export async function findFaculty(ctx: QueryCtx, slug: string) {
  const wanted = slug.toLowerCase();
  const now = await ctx.db.query("faculties").withIndex("by_slug", (q) => q.eq("slug", wanted)).first();
  return now ?? (await allFaculties(ctx)).find((f) => f.oldSlugs?.includes(wanted)) ?? null;
}

export const list = query({
  args: {},
  handler: async (ctx) => (await allFaculties(ctx)).map(publicFaculty),
});

/** The faculties the signed-in admin may run events for */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const actor = await getActor(ctx);
    return (await allFaculties(ctx)).filter((f) => canManageFaculty(actor, f._id)).map(publicFaculty);
  },
});

const fields = { name: v.string(), nameMy: v.optional(v.string()), short: v.string(), slug: v.optional(v.string()) };

async function check(
  ctx: MutationCtx,
  args: { name: string; nameMy?: string; short: string; slug?: string },
  self?: Id<"faculties">
) {
  const name = args.name.trim();
  const short = args.short.trim();
  if (!name || !short) throw new ConvexError("A faculty needs a name and a short name.");
  if (name.length > 80 || short.length > 12) throw new ConvexError("Use up to 80 characters for the name and 12 for the short name.");
  const slug = generateSlug(args.slug?.trim() || short);
  if (!slug) throw new ConvexError("The link needs English letters or numbers.");
  // An address once printed on a poster belongs to that faculty for good
  const taken = (await allFaculties(ctx)).some((f) => f._id !== self && (f.slug === slug || f.oldSlugs?.includes(slug)));
  if (taken) throw new ConvexError(`The link "${slug}" is already used by another faculty.`);
  return { name, short, slug, nameMy: args.nameMy?.trim() || undefined };
}

export const create = mutation({
  args: fields,
  handler: async (ctx, args) => {
    const actor = await requireOwner(ctx);
    const clean = await check(ctx, args);
    const all = await allFaculties(ctx);
    const id = await ctx.db.insert("faculties", {
      ...clean,
      order: (all.at(-1)?.order ?? 0) + 1,
      createdAt: Date.now(),
    });
    await log(ctx, actor, "Added a faculty", { detail: `${clean.short}: ${clean.name}` });
    return id;
  },
});

export const update = mutation({
  args: { id: v.id("faculties"), ...fields },
  handler: async (ctx, { id, ...args }) => {
    const actor = await requireOwner(ctx);
    const old = await ctx.db.get(id);
    if (!old) throw new ConvexError("Faculty not found.");
    const clean = await check(ctx, args, id);
    const oldSlugs = new Set(old.oldSlugs ?? []);
    if (clean.slug !== old.slug) oldSlugs.add(old.slug);
    oldSlugs.delete(clean.slug);
    await ctx.db.patch(id, { ...clean, oldSlugs: [...oldSlugs] });
    await log(ctx, actor, "Changed a faculty", { detail: `${old.short} (/f/${old.slug}) to ${clean.short} (/f/${clean.slug})` });
  },
});

/** The faculty at /f/<slug>, also by an address it had before */
export const bySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const found = await findFaculty(ctx, slug);
    return found ? publicFaculty(found) : null;
  },
});

type Winner = { place: "king" | "queen" | "prince" | "princess"; name: string; slug: string; profileImage: string; major: string };

/**
 * For the home and results pages when several faculties have a live event.
 * `winners` is empty until an event's results are out. Open voting first, results last.
 */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const sections = await Promise.all(
      (await getLiveRooms(ctx)).map(async (room) => {
        const faculty = room.facultyId ? await ctx.db.get(room.facultyId) : null;
        if (!faculty) return null;
        const winners: Winner[] = [];
        if (resultsOut(room.round)) {
          const candidates = await ctx.db
            .query("candidates")
            .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
            .collect();
          const votes = await ctx.db
            .query("votes")
            .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
            .collect();
          const ranked = scoreRoom(room, candidates, votes).sort((a, b) => a.rank - b.rank);
          const men = ranked.filter((c) => c.gender === "male");
          const women = ranked.filter((c) => c.gender === "female");
          const four = [men[0], women[0], men[1], women[1]];
          // Only when all four places are filled, as on the results page
          if (four.every(Boolean)) {
            const places = ["king", "queen", "prince", "princess"] as const;
            four.forEach(({ name, slug, profileImage, major }, i) => winners.push({ place: places[i], name, slug, profileImage, major }));
          }
        }
        return { faculty: publicFaculty(faculty), room: publicRoom(room), winners };
      })
    );
    const at = (r: { round?: Doc<"metadata">["round"] }) => (isStudentVoting(r.round) ? 0 : resultsOut(r.round) ? 2 : 1);
    return sections.filter((x) => x !== null).sort((a, b) => at(a.room) - at(b.room));
  },
});

import { v } from "convex/values";
import { MutationCtx, mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { generateSlug } from "./help";
import { getJudgeShortlist, judgingStarted, publicRoom, requireAdmin } from "./authz";
import { ROUNDS, Round, StoredRound, canMarkFinalists, finalistsAnnounced, isJudging, isStudentVoting, normalizeRound } from "./rounds";

// Every round value a client may send: the 7 timeline steps, plus the names an
// earlier dev build used ("closed", "voting", "judge") so old clients don't
// crash. Whatever comes in is stored as one of the 7 steps.
const roundArg = v.union(
  v.literal("preview"),
  v.literal("first"),
  v.literal("firstVotingClosed"),
  v.literal("secondPreview"),
  v.literal("second"),
  v.literal("secondVotingClosed"),
  v.literal("result"),
  v.literal("closed"),
  v.literal("voting"),
  v.literal("judge")
);

// An open vote (First vote / Second vote) drops to its "closed" step, so an
// event that leaves the live slot, or comes back to it, never has voting open.
// Returns null when nothing is open.
function closedStep(round?: StoredRound | null): Round | null {
  if (isStudentVoting(round)) return "firstVotingClosed";
  if (isJudging(round)) return "secondVotingClosed";
  return null;
}

const FIRST = ROUNDS.indexOf("first");

export const LOCKED_BACK_TO_FIRST =
  "Judges have already rated with their codes, so the finalists are fixed. The event can't go back to First vote.";
export const LOCKED_FINALIST_COUNT =
  "Judges have already rated with their codes, so the number of finalists can't change.";

/**
 * The fields to patch when `room` moves to `to`:
 * - to First close (from First vote or earlier): fix the finalists on the room;
 * - to Second preview / Second vote with none fixed yet: fix them then;
 * - back to First vote or earlier: clear them (refused once a judge has rated).
 * Throws with an admin-readable message when the move isn't allowed.
 */
async function roundChange(
  ctx: MutationCtx,
  room: Doc<"metadata">,
  to: Round
): Promise<{ round: Round; finalistIds?: Id<"candidates">[] | undefined }> {
  const from = ROUNDS.indexOf(normalizeRound(room.round));
  const target = ROUNDS.indexOf(to);

  if (target <= FIRST) {
    if (from > FIRST && (await judgingStarted(ctx, room._id))) {
      throw new Error(LOCKED_BACK_TO_FIRST);
    }
    return room.finalistIds !== undefined ? { round: to, finalistIds: undefined } : { round: to };
  }

  const fixNow =
    (to === "firstVotingClosed" && from <= FIRST) ||
    ((to === "firstVotingClosed" || to === "secondPreview" || to === "second") && !room.finalistIds);
  if (fixNow) {
    // Worked out live (the room has none fixed, or is coming from First vote)
    const { topMales, topFemales } = await getJudgeShortlist(ctx, { ...room, finalistIds: undefined });
    const ids = [...topMales, ...topFemales].map((c) => c._id).sort();
    return { round: to, finalistIds: ids };
  }
  return { round: to };
}

// Closes an open vote on a room leaving (or coming back to) the live slot
async function closeOpenRound(ctx: MutationCtx, room: Doc<"metadata">) {
  const closed = closedStep(room.round);
  return closed ? await roundChange(ctx, room, closed) : {};
}

/** Finalists per category: a whole number from 1 up to the number of candidates in it (at least 1). */
async function checkFinalistCount(
  ctx: MutationCtx,
  roomId: Id<"metadata"> | null,
  gender: "male" | "female",
  value: number
) {
  const label = gender === "male" ? "Male finalists" : "Female finalists";
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} must be a whole number, at least 1.`);
  }
  // A new event has no candidates yet; keep it to a sane number
  let max = 100;
  if (roomId) {
    const inCategory = await ctx.db
      .query("candidates")
      .withIndex("by_roomId_gender", (q) => q.eq("roomId", roomId).eq("gender", gender))
      .collect();
    max = Math.max(1, inCategory.length);
  }
  if (value > max) {
    throw new Error(`${label} can be at most ${max}${roomId ? ` (the number of ${gender} candidates)` : ""}.`);
  }
}

// Get all metadata ordered by updatedAt
export const getAll = query({
  args: {},
  handler: async (ctx) => {
    const metadata = await ctx.db.query("metadata").order("desc").collect();
    return metadata.map(publicRoom);
  },
});

// Get active metadata
export const getActive = query({
  args: {},
  handler: async (ctx) => {
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .first();
    return activeMetadata ? publicRoom(activeMetadata) : null;
  },
});

// Get metadata by ID
export const getById = query({
  args: { id: v.id("metadata") },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.id);
    return room ? publicRoom(room) : null;
  },
});

// Get metadata by slug
export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const room = await ctx.db
      .query("metadata")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
    return room ? publicRoom(room) : null;
  },
});

// Get archived (non-active) metadata
export const getArchived = query({
  args: {},
  handler: async (ctx) => {
    const allMetadata = await ctx.db.query("metadata").collect();
    return allMetadata.filter((m) => !m.active).map(publicRoom);
  },
});

// Create new metadata
export const create = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    maleForSecondRound: v.number(),
    femaleForSecondRound: v.number(),
    leaderBoardCandidates: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await checkFinalistCount(ctx, null, "male", args.maleForSecondRound);
    await checkFinalistCount(ctx, null, "female", args.femaleForSecondRound);
    // Deactivate all existing active metadata. If voting or judging was still open,
    // close it so an old room can't come back with voting open.
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();

    for (const meta of activeMetadata) {
      await ctx.db.patch(meta._id, {
        active: false,
        ...(await closeOpenRound(ctx, meta)),
        updatedAt: Date.now(),
      });
    }

    // Generate a unique slug
    const baseSlug = generateSlug(args.title) || "room";
    let slug = baseSlug;
    let counter = 1;

    // Check for existing metadata with the same slug
    const allMetadata = await ctx.db.query("metadata").collect();
    while (allMetadata.some((m) => m.slug === slug)) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }

    // Create new metadata
    const now = Date.now();
    const id = await ctx.db.insert("metadata", {
      title: args.title,
      slug: slug,
      description: args.description,
      maleForSecondRound: args.maleForSecondRound,
      femaleForSecondRound: args.femaleForSecondRound,
      leaderBoardCandidates: args.leaderBoardCandidates,
      active: true,
      round: "preview",
      // New events: students pick the finalists, judges alone decide the winners
      scoring: "judgeOnly",
      createdAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(id);
  },
});

export const edit = mutation({
  args: {
    id: v.id("metadata"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    maleForSecondRound: v.optional(v.number()),
    femaleForSecondRound: v.optional(v.number()),
    leaderBoardCandidates: v.optional(v.number()),
    round: v.optional(roundArg),
  },

  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Metadata not found");

    // Finalist counts: checked when they change. Once a judge has rated they're locked.
    const countChanges = (
      [
        ["male", args.maleForSecondRound, existing.maleForSecondRound],
        ["female", args.femaleForSecondRound, existing.femaleForSecondRound],
      ] as const
    ).filter(([, next, current]) => next !== undefined && next !== current);
    if (countChanges.length > 0 && (await judgingStarted(ctx, args.id))) {
      throw new Error(LOCKED_FINALIST_COUNT);
    }
    for (const [gender, next] of countChanges) {
      await checkFinalistCount(ctx, args.id, gender, next!);
    }

    const updateData: {
      _id: Id<"metadata">;
      _creationTime?: number;
      leaderBoardCandidates?: number | undefined;
      title?: string;
      slug?: string;
      active?: boolean;
      description?: string;
      maleForSecondRound?: number;
      femaleForSecondRound?: number;
      round?: Round;
      finalistIds?: Id<"candidates">[] | undefined;
      createdAt?: number;
      updatedAt?: number;
    } = {
      _id: args.id,
      updatedAt: Date.now(),
    };

    if (args.title !== undefined) {
      updateData.title = args.title;
      // Regenerate slug if title changes
      const baseSlug = generateSlug(args.title) || "room";
      let slug = baseSlug;
      let counter = 1;
      const allMetadata = await ctx.db.query("metadata").collect();
      while (allMetadata.some((m) => m.slug === slug && m._id !== args.id)) {
        slug = `${baseSlug}-${counter}`;
        counter++;
      }
      updateData.slug = slug;
    }
    if (args.description !== undefined)
      updateData.description = args.description;
    if (args.maleForSecondRound !== undefined)
      updateData.maleForSecondRound = args.maleForSecondRound;
    if (args.femaleForSecondRound !== undefined)
      updateData.femaleForSecondRound = args.femaleForSecondRound;
    if (args.leaderBoardCandidates !== undefined)
      updateData.leaderBoardCandidates = args.leaderBoardCandidates;
    if (args.round !== undefined && normalizeRound(args.round) !== normalizeRound(existing.round)) {
      // Uses the new counts, so a count changed in the same edit is respected
      const room = { ...existing, ...updateData, round: existing.round };
      Object.assign(updateData, await roundChange(ctx, room, normalizeRound(args.round)));
    }

    await ctx.db.patch(args.id, updateData);

    return await ctx.db.get(args.id);
  },
});

// Set active metadata
export const setActive = mutation({
  args: { id: v.id("metadata") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.id);
    if (!target) throw new Error("Metadata not found");

    // Deactivate all other active rooms, closing any open voting or judging
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();

    for (const meta of activeMetadata) {
      if (meta._id === args.id) continue;
      await ctx.db.patch(meta._id, {
        active: false,
        ...(await closeOpenRound(ctx, meta)),
        updatedAt: Date.now(),
      });
    }

    // Activate the chosen room. If it was left with voting or judging open, close it:
    // the admin opens it again on purpose from the round timeline.
    await ctx.db.patch(args.id, {
      active: true,
      ...(!target.active ? await closeOpenRound(ctx, target) : {}),
      updatedAt: Date.now(),
    });

    return await ctx.db.get(args.id);
  },
});

// Update round
export const updateRound = mutation({
  args: {
    id: v.id("metadata"),
    round: roundArg,
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const room = await ctx.db.get(args.id);
    if (!room) throw new Error("Metadata not found");
    const patch = await roundChange(ctx, room, normalizeRound(args.round));
    // Back before the judges' round: the finalists aren't marked again until an admin says so
    const unmark = !finalistsAnnounced(patch.round) && room.finalistsShown !== undefined ? { finalistsShown: undefined } : {};
    await ctx.db.patch(args.id, { ...patch, ...unmark, updatedAt: Date.now() });
    return await ctx.db.get(args.id);
  },
});

// Mark (or stop marking) the finalists on the public home page. Marking works only
// in the judges' round; taking the marks away always does.
export const setFinalistsShown = mutation({
  args: { id: v.id("metadata"), shown: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const room = await ctx.db.get(args.id);
    if (!room) throw new Error("Metadata not found");
    if (args.shown && !canMarkFinalists(room.round)) {
      throw new Error("Finalist badges can be shown only from Second preview to Second close.");
    }
    await ctx.db.patch(args.id, { finalistsShown: args.shown ? true : undefined, updatedAt: Date.now() });
  },
});


export const getCurrentRound = query({
  args: {},
  handler: async (ctx) => {
    const currentRound = await ctx.db.query("metadata").withIndex("by_active", (q) => q.eq("active", true)).first();
    if (!currentRound) throw new Error("No active metadata found");
    return normalizeRound(currentRound.round);
  },
});
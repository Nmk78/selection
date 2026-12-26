import { ConvexError, v } from "convex/values";
import { MutationCtx, mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { generateSlug } from "./help";
import {
  Actor,
  FROZEN,
  NOT_YOURS,
  canManageFaculty,
  findJudgeKey,
  getActiveRoom,
  getActor,
  getJudgeShortlist,
  getLiveRooms,
  judgingStarted,
  publicRoom,
  requireActor,
  requireRoomAccess,
  requireRoomWrite,
} from "./authz";
import { log } from "./activity";
import { frozenFields } from "./freeze";
import { publicFaculty } from "./faculties";
import { ROUNDS, Round, StoredRound, canMarkFinalists, finalistsAnnounced, isJudging, isStudentVoting, normalizeRound, resultsOut } from "./rounds";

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
      throw new ConvexError(LOCKED_BACK_TO_FIRST);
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

// Results are out: from here on only the owner can change anything
async function freezeAtResult(ctx: MutationCtx, id: Id<"metadata">) {
  const room = await ctx.db.get(id);
  if (room && !room.frozen) await ctx.db.patch(id, await frozenFields(ctx, room, true));
}

// Closes an open vote on a room leaving (or coming back to) the live slot
async function closeOpenRound(ctx: MutationCtx, room: Doc<"metadata">) {
  const closed = closedStep(room.round);
  return closed ? await roundChange(ctx, room, closed) : {};
}

// One live event per faculty: the faculty's current one goes to the archive.
// An event the owner froze before its results can only be moved by the owner.
async function archiveLive(ctx: MutationCtx, actor: Actor, facultyId: Id<"faculties"> | undefined, except?: Id<"metadata">) {
  for (const meta of await getLiveRooms(ctx)) {
    if (meta.facultyId !== facultyId || meta._id === except) continue;
    if (meta.frozen && !resultsOut(meta.round) && !actor.isOwner) throw new ConvexError(FROZEN);
    await ctx.db.patch(meta._id, {
      active: false,
      ...(meta.frozen ? {} : await closeOpenRound(ctx, meta)),
      updatedAt: Date.now(),
    });
    await log(ctx, actor, "Moved the event to the archive", { roomId: meta._id });
  }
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
    throw new ConvexError(`${label} must be a whole number, at least 1.`);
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
    throw new ConvexError(`${label} can be at most ${max}${roomId ? ` (the number of ${gender} candidates)` : ""}.`);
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
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const room = await getActiveRoom(ctx, args.room);
    return room ? publicRoom(room) : null;
  },
});

/** Every live event with its faculty, for the home page and the event pickers */
export const getLive = query({
  args: {},
  handler: async (ctx) =>
    Promise.all(
      (await getLiveRooms(ctx)).map(async (room) => {
        const faculty = room.facultyId ? await ctx.db.get(room.facultyId) : null;
        return { ...publicRoom(room), faculty: faculty ? publicFaculty(faculty) : null };
      })
    ),
});

/** Every event the signed-in admin may see in the dashboard, live and archived */
export const getMine = query({
  args: {},
  handler: async (ctx) => {
    const actor = await getActor(ctx);
    if (!actor) return [];
    const rooms = await ctx.db.query("metadata").order("desc").collect();
    return Promise.all(
      rooms
        .filter((r) => canManageFaculty(actor, r.facultyId))
        .map(async (room) => {
          const faculty = room.facultyId ? await ctx.db.get(room.facultyId) : null;
          return { ...publicRoom(room), faculty: faculty ? publicFaculty(faculty) : null };
        })
    );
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
    facultyId: v.optional(v.id("faculties")),
    title: v.string(),
    description: v.string(),
    maleForSecondRound: v.number(),
    femaleForSecondRound: v.number(),
    leaderBoardCandidates: v.number(),
  },
  handler: async (ctx, args) => {
    const actor = await requireActor(ctx);
    // An admin of one faculty doesn't have to say which
    const facultyId = args.facultyId ?? (actor.facultyIds.length === 1 ? actor.facultyIds[0] : undefined);
    if (!facultyId || !(await ctx.db.get(facultyId))) throw new ConvexError("Choose the faculty this event is for.");
    if (!canManageFaculty(actor, facultyId)) throw new ConvexError(NOT_YOURS);
    await checkFinalistCount(ctx, null, "male", args.maleForSecondRound);
    await checkFinalistCount(ctx, null, "female", args.femaleForSecondRound);
    await archiveLive(ctx, actor, facultyId);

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
      facultyId,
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

    await log(ctx, actor, "Created the event", { roomId: id });
    return publicRoom((await ctx.db.get(id))!);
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
    const { actor, room: existing } = await requireRoomWrite(ctx, args.id);

    // Finalist counts: checked when they change. Once a judge has rated they're locked.
    const countChanges = (
      [
        ["male", args.maleForSecondRound, existing.maleForSecondRound],
        ["female", args.femaleForSecondRound, existing.femaleForSecondRound],
      ] as const
    ).filter(([, next, current]) => next !== undefined && next !== current);
    if (countChanges.length > 0 && (await judgingStarted(ctx, args.id))) {
      throw new ConvexError(LOCKED_FINALIST_COUNT);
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
    if (updateData.round && resultsOut(updateData.round)) await freezeAtResult(ctx, args.id);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { _id, updatedAt, slug, finalistIds, ...changed } = updateData;
    await log(ctx, actor, "Edited the event", { roomId: args.id, detail: JSON.stringify(changed).slice(0, 500) });

    return publicRoom((await ctx.db.get(args.id))!);
  },
});

// Set active metadata
export const setActive = mutation({
  args: { id: v.id("metadata") },
  handler: async (ctx, args) => {
    const { actor, room: target } = await requireRoomAccess(ctx, args.id);
    if (target.active) return publicRoom(target);
    // Bringing a finished event back would push the faculty's current one off the home page
    if (target.frozen && !actor.isOwner) throw new ConvexError(FROZEN);

    // Judge codes must point to one live event only
    const others = (await getLiveRooms(ctx)).filter((r) => r.facultyId !== target.facultyId);
    const codes = await ctx.db
      .query("specialSecretKeys")
      .withIndex("by_roomId", (q) => q.eq("roomId", target._id))
      .collect();
    for (const other of others) {
      for (const c of codes) {
        if (await findJudgeKey(ctx, other._id, c.specialSecretKey)) {
          throw new ConvexError(`A judge code of this event is also used in "${other.title}". Archive that event first.`);
        }
      }
    }

    await archiveLive(ctx, actor, target.facultyId, target._id);
    // If it was left with voting or judging open, close it: the admin opens it
    // again on purpose from the round timeline.
    await ctx.db.patch(args.id, {
      active: true,
      ...(target.frozen ? {} : await closeOpenRound(ctx, target)),
      updatedAt: Date.now(),
    });
    await log(ctx, actor, "Made the event live", { roomId: args.id });
    return publicRoom((await ctx.db.get(args.id))!);
  },
});

// Update round
export const updateRound = mutation({
  args: {
    id: v.id("metadata"),
    round: roundArg,
  },
  handler: async (ctx, args) => {
    const { actor, room } = await requireRoomWrite(ctx, args.id);
    const patch = await roundChange(ctx, room, normalizeRound(args.round));
    // Back before the judges' round: the finalists aren't marked again until an admin says so
    const unmark = !finalistsAnnounced(patch.round) && room.finalistsShown !== undefined ? { finalistsShown: undefined } : {};
    await ctx.db.patch(args.id, { ...patch, ...unmark, updatedAt: Date.now() });
    if (resultsOut(patch.round)) await freezeAtResult(ctx, args.id);
    await log(ctx, actor, "Moved the event to another step", {
      roomId: args.id,
      detail: `${normalizeRound(room.round)} to ${patch.round}`,
    });
    return publicRoom((await ctx.db.get(args.id))!);
  },
});

// Mark (or stop marking) the finalists on the public home page. Marking works only
// in the judges' round; taking the marks away always does.
export const setFinalistsShown = mutation({
  args: { id: v.id("metadata"), shown: v.boolean() },
  handler: async (ctx, args) => {
    const { actor, room } = await requireRoomWrite(ctx, args.id);
    if (args.shown && !canMarkFinalists(room.round)) {
      throw new ConvexError("Finalist badges can be shown only from Second preview to Second close.");
    }
    await ctx.db.patch(args.id, { finalistsShown: args.shown ? true : undefined, updatedAt: Date.now() });
    await log(ctx, actor, args.shown ? "Showed the finalist badges" : "Hid the finalist badges", { roomId: args.id });
  },
});


export const getCurrentRound = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const currentRound = await getActiveRoom(ctx, args.room);
    if (!currentRound) throw new ConvexError("No active metadata found");
    return normalizeRound(currentRound.round);
  },
});

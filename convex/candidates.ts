import { ConvexError, v } from "convex/values";
import { MutationCtx, mutation, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { generateSlug } from "./help";
import { findTies, scoreRoom } from "./scoreCalculation";
import {
  canManage,
  canSeeScores,
  findLiveJudgeKey,
  getActiveRoom,
  getActor,
  getJudgeShortlist,
  getLiveRooms,
  judgingStarted,
  managedRoom,
  requireManagedRoom,
  requireRoomWrite,
} from "./authz";
import { log } from "./activity";
import { finalistsAnnounced, isJudging, normalizeRound } from "./rounds";

// Neutral order for finalist lists: by id, so the order says nothing about the vote
const byId = <T extends { _id: string }>(list: T[]) =>
  [...list].sort((a, b) => (a._id < b._id ? -1 : a._id > b._id ? 1 : 0));

/** A candidate the caller may change: in an event of theirs that isn't frozen */
async function requireCandidateWrite(ctx: MutationCtx, id: Id<"candidates">) {
  const candidate = await ctx.db.get(id);
  if (!candidate) throw new ConvexError("Candidate not found");
  const { actor, room } = await requireRoomWrite(ctx, candidate.roomId);
  return { actor, room, candidate };
}

// Fisher-Yates shuffle algorithm
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// Get all candidates for active room
export const getAll = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const activeMetadata = await getActiveRoom(ctx, args.room);

    if (!activeMetadata) {
      return [];
    }

    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    // If it's second round, only return top N males and females
    // if (activeMetadata.round === "second") {
    //   const { maleForSecondRound, femaleForSecondRound } = activeMetadata;

    //   const votes = await ctx.db
    //     .query("votes")
    //     .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
    //     .collect();

    //   const candidatesWithStats = scoreRoom(activeMetadata, candidates, votes);

    //   const sorted = candidatesWithStats.sort(
    //     (a, b) => a.rank - b.rank
    //   );

    //   const males = sorted.filter((c) => c.gender === "male");
    //   const females = sorted.filter((c) => c.gender === "female");

    //   const topMales = males.slice(0, maleForSecondRound);
    //   const topFemales = females.slice(0, femaleForSecondRound);

    //   return shuffleArray([...topMales, ...topFemales]);
    // }

    return shuffleArray(candidates);
  },
});

// Get all candidates for a specific room
export const getByRoomId = query({
  args: { roomId: v.id("metadata") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();
  },
});

// Get candidate by ID
// Slugs are only unique within a room, so look in live events only.
// Candidates from earlier events are served by archive.getArchivedCandidateBySlug.
export const getBySlug = query({
  args: { slug: v.string(), room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    // A link that doesn't say which event (from before faculties): the first live event with that name
    const rooms = args.room ? [await getActiveRoom(ctx, args.room)] : await getLiveRooms(ctx);
    for (const room of rooms) {
      if (!room) continue;
      const found = await ctx.db
        .query("candidates")
        .withIndex("by_slug_roomId", (q) => q.eq("slug", args.slug).eq("roomId", room._id))
        .first();
      if (found) return found;
    }
    return null;
  },
});
export const getById = query({
  args: { id: v.id("candidates") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

// Get candidates with stats (votes + ratings) for active room
// For leaderboard
export const getWithStats = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const activeMetadata = await managedRoom(ctx, args.room);

    if (!activeMetadata) {
      return [];
    }

    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    const candidatesWithStats = scoreRoom(activeMetadata, candidates, votes);

    // Add id field for compatibility
    const candidatesWithId = candidatesWithStats.map((c) => ({
      ...c,
      id: c._id,
    }));

    // Final order (scoreRoom applies the room's scoring rule)
    return candidatesWithId.sort(
      (a, b) => a.rank - b.rank
    );
  },
});

export const getWithStatsForLeaderboard = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const activeMetadata = await getActiveRoom(ctx, args.room);

    if (!activeMetadata || !(await canSeeScores(ctx, activeMetadata))) {
      return [];
    }

    // Get ALL candidates by gender (not just top N yet)
    const allMaleCandidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId_gender", (q) =>
        q.eq("roomId", activeMetadata._id).eq("gender", "male")
      )
      .collect();

    const allFemaleCandidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId_gender", (q) =>
        q.eq("roomId", activeMetadata._id).eq("gender", "female")
      )
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    // Calculate stats for all male candidates
    const malesWithStatsRaw = scoreRoom(activeMetadata, allMaleCandidates, votes);
    const malesWithStats = malesWithStatsRaw.map((c) => ({
      ...c,
      id: c._id,
    }));

    // Calculate stats for all female candidates
    const femalesWithStatsRaw = scoreRoom(activeMetadata, allFemaleCandidates, votes);
    const femalesWithStats = femalesWithStatsRaw.map((c) => ({
      ...c,
      id: c._id,
    }));

    // Final order (scoreRoom applies the room's scoring rule) and take top N from each gender
    const topMales = malesWithStats
      .sort((a, b) => a.rank - b.rank)
      .slice(0, activeMetadata.leaderBoardCandidates);

    const topFemales = femalesWithStats
      .sort((a, b) => a.rank - b.rank)
      .slice(0, activeMetadata.leaderBoardCandidates);

    // Combine and sort by combinedScore descending
    return [...topMales, ...topFemales].sort(
      (a, b) => a.rank - b.rank
    );
  },
});

// Get candidates with stats for a specific room (for archives)
// For leaderboard
export const getWithStatsByRoomId = query({
  args: { roomId: v.id("metadata") },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || !(await canSeeScores(ctx, room))) {
      return [];
    }
    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();

    const candidatesWithStatsRaw = scoreRoom(room, candidates, votes);
    const candidatesWithStats = candidatesWithStatsRaw.map((c) => ({
      ...c,
      id: c._id,
    }));

    // Final order (scoreRoom applies the room's scoring rule)
    return candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );
  },
});

// Get top candidates (King, Queen, Prince, Princess) for active room
export const getTopCandidates = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const activeMetadata = await getActiveRoom(ctx, args.room);

    // Winners stay hidden until results are published (admins can always see them)
    if (!activeMetadata || !(await canSeeScores(ctx, activeMetadata))) {
      return { king: null, queen: null, prince: null, princess: null };
    }

    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    const candidatesWithStatsRaw = scoreRoom(activeMetadata, candidates, votes);
    const candidatesWithStats = candidatesWithStatsRaw.map((c) => ({
      ...c,
      id: c._id,
    }));

    // Final order (scoreRoom applies the room's scoring rule)
    const sorted = candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );

    const males = sorted.filter((c) => c.gender === "male");
    const females = sorted.filter((c) => c.gender === "female");

    return {
      king: males[0] ?? null,
      prince: males[1] ?? null,
      queen: females[0] ?? null,
      princess: females[1] ?? null,
    };
  },
});

// Get top candidates for a specific room (for archives)
export const getTopCandidatesByRoomId = query({
  args: { roomId: v.id("metadata") },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || !(await canSeeScores(ctx, room))) {
      return { king: null, queen: null, prince: null, princess: null };
    }
    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();

    const candidatesWithStatsRaw = scoreRoom(room, candidates, votes);
    const candidatesWithStats = candidatesWithStatsRaw.map((c) => ({
      ...c,
      id: c._id,
    }));

    const sorted = candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );

    const males = sorted.filter((c) => c.gender === "male");
    const females = sorted.filter((c) => c.gender === "female");

    return {
      king: males[0] ?? null,
      prince: males[1] ?? null,
      queen: females[0] ?? null,
      princess: females[1] ?? null,
    };
  },
});

// Get candidates for second round (top N males and females)
export const getForSecondRound = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const activeMetadata = await getActiveRoom(ctx, args.room);

    if (!activeMetadata || !(await canSeeScores(ctx, activeMetadata))) {
      return { topMales: [], topFemales: [], eligibleCandidates: [] };
    }

    const { maleForSecondRound, femaleForSecondRound } = activeMetadata;

    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    const candidatesWithStatsRaw = scoreRoom(activeMetadata, candidates, votes);
    const candidatesWithStats = candidatesWithStatsRaw.map((c) => ({
      ...c,
      id: c._id,
    }));

    const sorted = candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );

    const males = sorted.filter((c) => c.gender === "male");
    const females = sorted.filter((c) => c.gender === "female");

    const topMales = males.slice(0, maleForSecondRound);
    const topFemales = females.slice(0, femaleForSecondRound);

    const eligibleCandidates = [
      ...topMales.map((c) => c._id),
      ...topFemales.map((c) => c._id),
    ];

    return { topMales, topFemales, eligibleCandidates };
  },
});

// Get candidates for judge voting.
// Only for a judge code of this event, while judging is near or open (Second
// preview, Second vote), or for an admin. The finalists come in id order with
// no scores, so the list doesn't leak the standings.
export const getForJudge = query({
  args: { code: v.optional(v.string()), room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const empty = { topMales: [], topFemales: [], eligibleCandidates: [] };
    // The code says which event; only the dashboard asks without one
    const byCode = args.code ? await findLiveJudgeKey(ctx, await getLiveRooms(ctx), args.code) : null;
    const activeMetadata = byCode?.room ?? (await getActiveRoom(ctx, args.room));
    if (!activeMetadata) return empty;

    if (!(await canManage(ctx, activeMetadata))) {
      const round = normalizeRound(activeMetadata.round);
      const open = round === "secondPreview" || isJudging(round);
      // A used code still gets the list, so the page doesn't change under a
      // judge who has just submitted
      if (!open || !byCode) {
        return empty;
      }
    }

    const shortlist = await getJudgeShortlist(ctx, activeMetadata);
    const toPublic = (candidate: (typeof shortlist.topMales)[number]) => ({
      id: candidate._id,
      name: candidate.name,
      intro: candidate.intro,
      gender: candidate.gender,
      major: candidate.major,
      profileImage: candidate.profileImage,
      carouselImages: candidate.carouselImages,
      height: candidate.height,
      age: candidate.age,
      weight: candidate.weight,
      hobbies: candidate.hobbies,
    });

    const topMales = byId(shortlist.topMales).map(toPublic);
    const topFemales = byId(shortlist.topFemales).map(toPublic);
    const eligibleCandidates = [
      ...topMales.map((c) => c.id),
      ...topFemales.map((c) => c.id),
    ];

    return { topMales, topFemales, eligibleCandidates };
  },
});

// Get all candidate images for active room
export const getAllImages = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const activeMetadata = await getActiveRoom(ctx, args.room);

    if (!activeMetadata) {
      return [];
    }

    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    // Every photo of every candidate (profile photo too), each once
    const allImages = candidates.flatMap((c) => [c.profileImage, ...c.carouselImages]).filter(Boolean);
    return [...new Set(allImages)];
  },
});

// KS / QS numbers (King Selection, Queen Selection), counted per gender. They are
// optional, and two candidates may share one for a moment while an admin swaps
// numbers; the dashboard warns about it.
function checkNumber(n?: number | null) {
  if (n !== undefined && n !== null && (!Number.isInteger(n) || n < 1 || n > 999)) {
    throw new ConvexError("The KS / QS number must be a whole number from 1 to 999.");
  }
}

export const setNumber = mutation({
  args: { id: v.id("candidates"), number: v.union(v.number(), v.null()) },
  handler: async (ctx, args) => {
    checkNumber(args.number);
    const { actor, candidate } = await requireCandidateWrite(ctx, args.id);
    await ctx.db.patch(args.id, { number: args.number ?? undefined });
    await log(ctx, actor, "Changed a KS / QS number", {
      roomId: candidate.roomId,
      detail: `${candidate.name}: ${candidate.number ?? "none"} to ${args.number ?? "none"}`,
    });
  },
});

/** Gives everyone in the live event without a number the next free one, in the order they were added */
export const numberTheRest = mutation({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const { actor, room } = await requireManagedRoom(ctx, args.room);
    const all = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
      .collect();
    for (const gender of ["male", "female"] as const) {
      const group = all.filter((c) => c.gender === gender).sort((a, b) => a._creationTime - b._creationTime);
      const taken = new Set(group.map((c) => c.number));
      let next = 1;
      for (const c of group) {
        if (c.number !== undefined) continue;
        while (taken.has(next)) next++;
        taken.add(next);
        await ctx.db.patch(c._id, { number: next });
      }
    }
    await log(ctx, actor, "Numbered the candidates without a number", { roomId: room._id });
  },
});

// Create candidate
export const create = mutation({
  args: {
    room: v.optional(v.id("metadata")),
    name: v.string(),
    intro: v.string(),
    gender: v.union(v.literal("male"), v.literal("female")),
    major: v.string(),
    profileImage: v.string(),
    carouselImages: v.array(v.string()),
    height: v.number(),
    age: v.number(),
    weight: v.number(),
    hobbies: v.array(v.string()),
    number: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { actor, room: activeMetadata } = await requireManagedRoom(ctx, args.room);
    checkNumber(args.number);

    // Generate a unique slug
    // Names written only in Myanmar script produce an empty slug, so fall back to "candidate"
    const baseSlug = generateSlug(args.name) || "candidate";
    let slug = baseSlug;
    let counter = 1;

    // Check for existing candidates with the same slug in the same room
    const existingCandidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    // Find a unique slug by appending a number if needed
    while (existingCandidates.some((c) => c.slug === slug)) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }

    const id = await ctx.db.insert("candidates", {
      roomId: activeMetadata._id,
      name: args.name,
      slug: slug,
      intro: args.intro,
      gender: args.gender,
      major: args.major,
      profileImage: args.profileImage || "/user.png",
      carouselImages: args.carouselImages,
      height: args.height,
      age: args.age,
      weight: args.weight,
      hobbies: args.hobbies,
      number: args.number,
    });

    await log(ctx, actor, "Added a candidate", { roomId: activeMetadata._id, detail: args.name });
    return await ctx.db.get(id);
  },
});

// Update candidate
export const update = mutation({
  args: {
    id: v.id("candidates"),
    name: v.string(),
    intro: v.string(),
    gender: v.union(v.literal("male"), v.literal("female")),
    major: v.string(),
    profileImage: v.string(),
    carouselImages: v.array(v.string()),
    height: v.number(),
    age: v.number(),
    weight: v.number(),
    hobbies: v.array(v.string()),
    // null takes the number away; left out, it stays as it is
    number: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    checkNumber(args.number);
    const { id, ...data } = args;

    const { actor, candidate: existing } = await requireCandidateWrite(ctx, id);
    // Once a judge has rated, the finalists per category are fixed
    if (data.gender !== existing.gender && (await judgingStarted(ctx, existing.roomId))) {
      throw new ConvexError("Judges have already rated with their codes, so a candidate's category (male or female) can't change.");
    }

    await ctx.db.patch(id, {
      name: data.name,
      intro: data.intro,
      gender: data.gender,
      major: data.major,
      profileImage: data.profileImage || "/user.png",
      carouselImages: data.carouselImages,
      height: data.height,
      age: data.age,
      weight: data.weight,
      hobbies: data.hobbies,
      ...(data.number !== undefined && { number: data.number ?? undefined }),
    });

    await log(ctx, actor, "Edited a candidate", { roomId: existing.roomId, detail: data.name });
    return await ctx.db.get(id);
  },
});

// Delete candidate
export const remove = mutation({
  args: { id: v.id("candidates") },
  handler: async (ctx, args) => {
    const { actor, candidate } = await requireCandidateWrite(ctx, args.id);
    // Also delete associated votes
    const votes = await ctx.db
      .query("votes")
      .withIndex("by_candidateId", (q) => q.eq("candidateId", args.id))
      .collect();

    for (const vote of votes) {
      await ctx.db.delete(vote._id);
    }

    await ctx.db.delete(args.id);
    await log(ctx, actor, "Deleted a candidate", { roomId: candidate.roomId, detail: candidate.name });
    return { success: true };
  },
});

// Remove image from candidate
export const removeImage = mutation({
  args: {
    candidateId: v.id("candidates"),
    imageUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const { actor, candidate } = await requireCandidateWrite(ctx, args.candidateId);

    // Check if it's the profile image
    if (candidate.profileImage === args.imageUrl) {
      await ctx.db.patch(args.candidateId, { profileImage: "" });
    }

    // Remove from carousel images
    if (candidate.carouselImages.includes(args.imageUrl)) {
      const newCarouselImages = candidate.carouselImages.filter(
        (img) => img !== args.imageUrl
      );
      await ctx.db.patch(args.candidateId, {
        carouselImages: newCarouselImages,
      });
    }

    await log(ctx, actor, "Removed a photo", { roomId: candidate.roomId, detail: candidate.name });
    return { success: true };
  },
});

// Public list of finalists (ids only, no vote counts) for the active room.
// Public from Second preview (finalists announced); empty before that so the
// running order isn't revealed early.
export const getFinalistIds = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const room = await getActiveRoom(ctx, args.room);
    if (!room || !finalistsAnnounced(room.round)) {
      return [];
    }
    const { topMales, topFemales } = await getJudgeShortlist(ctx, room);
    return byId([...topMales, ...topFemales]).map((c) => c._id);
  },
});

// Admin only: ties the organisers should know about in the live event, at the
// finalist cut-off and at the winner places. The order itself is unchanged.
export const getTies = query({
  args: { room: v.optional(v.id("metadata")) },
  handler: async (ctx, args) => {
    const room = await managedRoom(ctx, args.room);
    if (!room) return [];
    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
      .collect();
    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
      .collect();
    return findTies(room, candidates, votes);
  },
});

/**
 * May the caller delete these uploaded files? Asked by the site's file-delete
 * route. A photo any candidate still uses can only go if the caller manages
 * that event and it isn't frozen. Photos nobody uses are fine for any admin.
 */
export const canDeleteFiles = query({
  args: { fileKeys: v.array(v.string()) },
  handler: async (ctx, { fileKeys }) => {
    if (!(await getActor(ctx))) return false;
    const allowed = new Map<string, boolean>();
    for (const room of await ctx.db.query("metadata").collect()) {
      allowed.set(room._id, !room.frozen && (await canManage(ctx, room)));
    }
    for (const c of await ctx.db.query("candidates").collect()) {
      if (allowed.get(c.roomId)) continue;
      const urls = [c.profileImage, ...c.carouselImages];
      if (fileKeys.some((key) => urls.some((u) => u.includes(key)))) return false;
    }
    return true;
  },
});

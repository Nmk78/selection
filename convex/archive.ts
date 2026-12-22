import { v } from "convex/values";
import { query } from "./_generated/server";
import { scoreRoom } from "./scoreCalculation";
import { canSeeScores, findRoomBySlugOrId, isRoomPublic, publicRoom } from "./authz";

const HIDDEN = {
  success: false,
  message: "Results for this room are not published yet.",
  data: [],
};

// Get all archived (non-active) rooms that are public (same rule as the
// results: see isRoomPublic). An archived room that never reached the Result
// step stays out of the list unless it is from before the cut-off.
export const getArchiveMetadatas = query({
  args: {},
  handler: async (ctx) => {
    const allMetadata = await ctx.db.query("metadata").collect();
    const archived = allMetadata.filter((m) => !m.active && isRoomPublic(m)).map(publicRoom);

    if (archived.length === 0) {
      return {
        success: false,
        message: "No archived metadata found.",
        data: [],
      };
    }

    return {
      success: true,
      data: archived,
    };
  },
});

// Get archived room by ID
export const getArchiveMetadataById = query({
  args: { id: v.id("metadata") },
  handler: async (ctx, args) => {
    const metadata = await ctx.db.get(args.id);

    if (!metadata) {
      return {
        success: false,
        message: "Metadata not found.",
        data: null,
      };
    }

    return {
      success: true,
      data: publicRoom(metadata),
    };
  },
});

// Get archived room by slug
export const getArchiveMetadataBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    // Rooms created before slugs existed are linked by id
    const metadata = await findRoomBySlugOrId(ctx, args.slug);

    if (!metadata) {
      return {
        success: false,
        message: "Metadata not found.",
        data: null,
      };
    }

    return {
      success: true,
      data: publicRoom(metadata),
    };
  },
});

// Get candidates with stats and titles for an archived room (by roomId)
export const getCandidatesWithStatsAndTitles = query({
  args: { roomId: v.id("metadata") },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || !(await canSeeScores(ctx, room))) {
      return HIDDEN;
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
    const candidatesWithStats = candidatesWithStatsRaw.map((candidate) => ({
      ...candidate,
      id: candidate._id,
      slug: candidate.slug,
      title: null as string | null,
    }));

    // Final order (scoreRoom applies the room's scoring rule)
    const sorted = candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );

    // Separate by gender
    const males = sorted.filter((c) => c.gender === "male");
    const females = sorted.filter((c) => c.gender === "female");

    // Assign titles
    const maleTitles = ["King", "Prince"];
    const femaleTitles = ["Queen", "Princess"];

    const titledMales = males.map((candidate, index) => ({
      ...candidate,
      title: maleTitles[index] || null,
    }));

    const titledFemales = females.map((candidate, index) => ({
      ...candidate,
      title: femaleTitles[index] || null,
    }));

    const allCandidatesWithTitles = [...titledMales, ...titledFemales];

    return {
      success: true,
      data: allCandidatesWithTitles,
    };
  },
});

// Get candidates with stats and titles for an archived room (by slug)
export const getCandidatesWithStatsAndTitlesBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    // First get the metadata by slug
    // Rooms created before slugs existed are linked by id
    const metadata = await findRoomBySlugOrId(ctx, args.slug);

    if (!metadata) {
      return {
        success: false,
        message: "Metadata not found.",
        data: [],
      };
    }

    if (!(await canSeeScores(ctx, metadata))) {
      return HIDDEN;
    }

    const candidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", metadata._id))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", metadata._id))
      .collect();

    const candidatesWithStatsRaw = scoreRoom(metadata, candidates, votes);
    const candidatesWithStats = candidatesWithStatsRaw.map((candidate) => ({
      ...candidate,
      id: candidate._id,
      slug: candidate.slug,
      title: null as string | null,
    }));

    // Final order (scoreRoom applies the room's scoring rule)
    const sorted = candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );

    // Separate by gender
    const males = sorted.filter((c) => c.gender === "male");
    const females = sorted.filter((c) => c.gender === "female");

    // Assign titles
    const maleTitles = ["King", "Prince"];
    const femaleTitles = ["Queen", "Princess"];

    const titledMales = males.map((candidate, index) => ({
      ...candidate,
      title: maleTitles[index] || null,
    }));

    const titledFemales = females.map((candidate, index) => ({
      ...candidate,
      title: femaleTitles[index] || null,
    }));

    const allCandidatesWithTitles = [...titledMales, ...titledFemales];

    return {
      success: true,
      data: allCandidatesWithTitles,
    };
  },
});

// Get archived candidate by ID with title
export const getArchivedCandidateById = query({
  args: { candidateId: v.id("candidates") },
  handler: async (ctx, args) => {
    const candidate = await ctx.db.get(args.candidateId);

    if (!candidate) {
      return {
        success: false,
        message: "Candidate not found.",
        data: null,
      };
    }

    // Get room metadata
    const metadata = await ctx.db.get(candidate.roomId);
    const room = metadata?.title || null;

    // Get all candidates for this room to determine title
    const allCandidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", candidate.roomId))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", candidate.roomId))
      .collect();

    const candidatesWithStatsRaw = scoreRoom(metadata, allCandidates, votes);
    const candidatesWithStats = candidatesWithStatsRaw.map((c) => ({
      id: c._id,
      gender: c.gender,
      combinedScore: c.combinedScore,
      rank: c.rank,
    }));

    const sorted = candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );

    const males = sorted.filter((c) => c.gender === "male");
    const females = sorted.filter((c) => c.gender === "female");

    // Determine title (hidden until the room's results are published)
    let title: string | null = null;
    if (!(await canSeeScores(ctx, metadata))) {
      title = null;
    } else if (males[0]?.id === args.candidateId) {
      title = "King";
    } else if (males[1]?.id === args.candidateId) {
      title = "Prince";
    } else if (females[0]?.id === args.candidateId) {
      title = "Queen";
    } else if (females[1]?.id === args.candidateId) {
      title = "Princess";
    }

    return {
      success: true,
      data: {
        id: candidate._id,
        name: candidate.name,
        title,
        room,
        intro: candidate.intro,
        gender: candidate.gender,
        major: candidate.major,
        profileImage: candidate.profileImage,
        carouselImages: candidate.carouselImages,
        height: candidate.height,
        age: candidate.age,
        weight: candidate.weight,
        hobbies: candidate.hobbies,
      },
    };
  },
});

// Get archived candidate by slug with title
export const getArchivedCandidateBySlug = query({
  args: { slug: v.string(), metadataSlug: v.string() },
  handler: async (ctx, args) => {
    // First get the metadata by slug
    const metadata = await findRoomBySlugOrId(ctx, args.metadataSlug);

    if (!metadata) {
      return {
        success: false,
        message: "Metadata not found.",
        data: null,
      };
    }

    const candidate = await ctx.db
      .query("candidates")
      .withIndex("by_slug_roomId", (q) => 
        q.eq("slug", args.slug).eq("roomId", metadata._id)
      )
      .first();

    if (!candidate) {
      return {
        success: false,
        message: "Candidate not found.",
        data: null,
      };
    }

    // Use the metadata we already fetched (it's the same as candidate.roomId)
    const room = metadata?.title || null;

    // Get all candidates for this room to determine title
    const allCandidates = await ctx.db
      .query("candidates")
      .withIndex("by_roomId", (q) => q.eq("roomId", candidate.roomId))
      .collect();

    const votes = await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", candidate.roomId))
      .collect();

    const candidatesWithStatsRaw = scoreRoom(metadata, allCandidates, votes);
    const candidatesWithStats = candidatesWithStatsRaw.map((c) => ({
      id: c._id,
      gender: c.gender,
      combinedScore: c.combinedScore,
      rank: c.rank,
    }));

    const sorted = candidatesWithStats.sort(
      (a, b) => a.rank - b.rank
    );

    const males = sorted.filter((c) => c.gender === "male");
    const females = sorted.filter((c) => c.gender === "female");

    // Determine title (hidden until the room's results are published)
    let title: string | null = null;
    if (!(await canSeeScores(ctx, metadata))) {
      title = null;
    } else if (males[0]?.id === candidate._id) {
      title = "King";
    } else if (males[1]?.id === candidate._id) {
      title = "Prince";
    } else if (females[0]?.id === candidate._id) {
      title = "Queen";
    } else if (females[1]?.id === candidate._id) {
      title = "Princess";
    }

    return {
      success: true,
      data: {
        id: candidate._id,
        name: candidate.name,
        title,
        room,
        intro: candidate.intro,
        gender: candidate.gender,
        major: candidate.major,
        profileImage: candidate.profileImage,
        carouselImages: candidate.carouselImages,
        height: candidate.height,
        age: candidate.age,
        weight: candidate.weight,
        hobbies: candidate.hobbies,
      },
    };
  },
});
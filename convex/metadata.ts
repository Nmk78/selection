import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { generateSlug } from "./help";

// Get all metadata ordered by updatedAt
export const getAll = query({
  args: {},
  handler: async (ctx) => {
    const metadata = await ctx.db.query("metadata").order("desc").collect();
    return metadata;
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
    return activeMetadata;
  },
});

// Get metadata by ID
export const getById = query({
  args: { id: v.id("metadata") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

// Get metadata by slug
export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("metadata")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
  },
});

// Get archived (non-active) metadata
export const getArchived = query({
  args: {},
  handler: async (ctx) => {
    const allMetadata = await ctx.db.query("metadata").collect();
    return allMetadata.filter((m) => !m.active);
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
    // Deactivate all existing active metadata
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();

    for (const meta of activeMetadata) {
      await ctx.db.patch(meta._id, { active: false, updatedAt: Date.now() });
    }

    // Generate a unique slug
    const baseSlug = generateSlug(args.title);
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
      round: "closed",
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
    round: v.optional(
      v.union(
        v.literal("closed"),
        v.literal("voting"),
        v.literal("judge")
      )
    ),
  },

  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Metadata not found");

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
      round?:
      "preview" | "first" | "firstVotingClosed" | "secondPreview" | "second" | "secondVotingClosed" | "result" | "closed" | "voting" | "judge"
        
      
      | "closed"
        | "voting"
        | "judge";
      createdAt?: number;
      updatedAt?: number;
    } = {
      _id: args.id,
      updatedAt: Date.now(),
    };

    if (args.title !== undefined) {
      updateData.title = args.title;
      // Regenerate slug if title changes
      const baseSlug = generateSlug(args.title);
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
    if (args.round !== undefined) updateData.round = args.round as Doc<"metadata">["round"];

    await ctx.db.patch(args.id, updateData);

    return await ctx.db.get(args.id);
  },
});

// Set active metadata
export const setActive = mutation({
  args: { id: v.id("metadata") },
  handler: async (ctx, args) => {
    // Deactivate all existing active metadata
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();

    for (const meta of activeMetadata) {
      await ctx.db.patch(meta._id, { active: false, updatedAt: Date.now() });
    }

    // Activate the specified metadata
    await ctx.db.patch(args.id, { active: true, updatedAt: Date.now() });

    return await ctx.db.get(args.id);
  },
});

// Update round
export const updateRound = mutation({
  args: {
    id: v.id("metadata"),
    round: v.union(
      v.literal("closed"),
      v.literal("voting"),
      v.literal("judge"),
      v.literal("result")
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { round: args.round, updatedAt: Date.now() });
    return await ctx.db.get(args.id);
  },
});


export const getCurrentRound = query({
  args: {},
  handler: async (ctx) => {
    const currentRound = await ctx.db.query("metadata").withIndex("by_active", (q) => q.eq("active", true)).first();
    if (!currentRound) throw new Error("No active metadata found");
    return currentRound.round;
  },
});
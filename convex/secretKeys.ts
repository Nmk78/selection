import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { findJudgeKey, getActiveRoom, getAdminUserId, requireAdmin } from "./authz";
import { normalizeKey, takeTurn } from "./rateLimit";
import { ROUNDS, normalizeRound } from "./rounds";

// Voter keys: 5 characters from a 31-character alphabet (about 28.6 million
// combinations), picked with crypto randomness. Short enough to fit a
// 1 × 0.5 inch printed slip and to type quickly.
const KEY_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const KEY_LENGTH = 5;

function randomCode(length: number): string {
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % KEY_ALPHABET.length);
  let key = "";
  while (key.length < length) {
    const bytes = new Uint8Array(length * 2);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < limit && key.length < length) {
        key += KEY_ALPHABET[b % KEY_ALPHABET.length];
      }
    }
  }
  return key;
}

const randomKey = () => randomCode(KEY_LENGTH);

// Judge codes: 3 to 5 characters (the owner's choice, easy to type on stage).
// Random ones are 5 characters from the same alphabet. Guessing is held back by
// the judge-code rate limit and by codes only working while judging is open.
export const JUDGE_CODE_MIN = 3;
export const JUDGE_CODE_MAX = 5;

// Get all secret keys for active room
export const getAll = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getAdminUserId(ctx))) {
      return { success: false, data: [], message: "Admins only." };
    }
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .first();

    if (!activeMetadata) {
      return { success: false, data: [], message: "No active room!" };
    }

    const secretKeys = await ctx.db
      .query("secretKeys")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    return {
      success: true,
      data: secretKeys.map((k) => k.secretKey),
    };
  },
});

// Get all secret keys with usage statistics
export const getAllWithUsage = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getAdminUserId(ctx))) {
      return { success: false, data: [], message: "Admins only." };
    }
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .first();

    if (!activeMetadata) {
      return { success: false, data: [], message: "No active room!" };
    }

    const secretKeys = await ctx.db
      .query("secretKeys")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    return {
      success: true,
      data: secretKeys.map((k) => ({
        _id: k._id,
        secretKey: k.secretKey,
        firstRoundMale: k.firstRoundMale,
        firstRoundFemale: k.firstRoundFemale,
        secondRoundMale: k.secondRoundMale,
        secondRoundFemale: k.secondRoundFemale,
      })),
    };
  },
});

// Check a voter key: which of its two votes are still unused.
// A mutation, not a query, so wrong keys can be counted (see rateLimit.ts).
// Answers in every round, before and after voting too. Voting itself is held to
// First vote in votes.voteForCandidate. A key only works for its own event.
export const check = mutation({
  args: { key: v.string() },
  handler: async (ctx, args) => {
    const room = await getActiveRoom(ctx);
    if (!room) return { status: "noRoom" as const };

    const key = normalizeKey(args.key);
    if (!key) return { status: "notFound" as const };

    // Busy is decided before the lookup, so it says nothing about this key
    const turn = await takeTurn(ctx, "voterKeys");
    if (turn.busy) return { status: "busy" as const, retryAfterMs: turn.retryAfterMs };

    const record = await ctx.db
      .query("secretKeys")
      .withIndex("by_secretKey_roomId", (q) => q.eq("secretKey", key).eq("roomId", room._id))
      .first();

    if (!record) {
      await turn.miss();
      return { status: "notFound" as const };
    }

    return {
      status: "valid" as const,
      maleVoteFirstRound: record.firstRoundMale,
      femaleVoteFirstRound: record.firstRoundFemale,
    };
  },
});

// Add a judge code to the live event. With no code given (the admin page),
// the server makes a random 5-character one. A typed code must be 3 to 5
// characters.
export const addSpecialKey = mutation({
  args: {
    // Ignored: the signed-in admin is recorded instead. Kept so older clients still work.
    userId: v.optional(v.id("users")),
    specialSecretKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    const activeMetadata = await getActiveRoom(ctx);

    if (!activeMetadata) {
      throw new Error("No active room!");
    }

    let code: string;
    if (args.specialSecretKey !== undefined && normalizeKey(args.specialSecretKey) !== "") {
      code = normalizeKey(args.specialSecretKey);
      if (code.length < JUDGE_CODE_MIN || code.length > JUDGE_CODE_MAX) {
        throw new Error(`A judge code must be ${JUDGE_CODE_MIN} to ${JUDGE_CODE_MAX} characters. Leave it empty to get a random one.`);
      }
      // Case-insensitive, to catch older capitalised codes
      if (await findJudgeKey(ctx, activeMetadata._id, code)) {
        throw new Error("This judge code already exists");
      }
    } else {
      let attempts = 0;
      let taken = true;
      do {
        code = randomCode(JUDGE_CODE_MAX);
        taken = !!(await findJudgeKey(ctx, activeMetadata._id, code));
        attempts++;
      } while (taken && attempts < 10);
      if (taken) throw new Error("Couldn't make a new judge code. Try again.");
    }

    const id = await ctx.db.insert("specialSecretKeys", {
      adminId,
      roomId: activeMetadata._id,
      specialSecretKey: code,
      used: false,
      ratings: [],
    });

    return await ctx.db.get(id);
  },
});

// Get all special secret keys for active room
export const getAllSpecial = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getAdminUserId(ctx))) {
      return { success: false, data: [], message: "Admins only." };
    }
    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .first();

    if (!activeMetadata) {
      return { success: false, data: [], message: "No active room!" };
    }

    const specialKeys = await ctx.db
      .query("specialSecretKeys")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    return {
      success: true,
      data: specialKeys.map((k) => k.specialSecretKey),
      // How many judges have sent their ratings (a code is used up by sending them)
      submitted: specialKeys.filter((k) => k.used).length,
    };
  },
});

// Check a judge code. A mutation so wrong codes can be counted (rateLimit.ts,
// 10 a minute for all judge codes together). Answers only while judging is
// near or open (Second preview and Second vote); otherwise says when.
export const checkJudgeCode = mutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const room = await getActiveRoom(ctx);
    if (!room) return { status: "noRoom" as const };

    const at = ROUNDS.indexOf(normalizeRound(room.round));
    if (at < ROUNDS.indexOf("secondPreview")) return { status: "notOpen" as const };
    if (at > ROUNDS.indexOf("second")) return { status: "closed" as const };

    const code = normalizeKey(args.code);
    if (!code) return { status: "notFound" as const };

    const turn = await takeTurn(ctx, "judgeCodes");
    if (turn.busy) return { status: "busy" as const, retryAfterMs: turn.retryAfterMs };

    const record = await findJudgeKey(ctx, room._id, code);
    if (!record) {
      await turn.miss();
      return { status: "notFound" as const };
    }
    if (record.used) return { status: "used" as const };
    return { status: "valid" as const };
  },
});

// Generate and insert a given amount of unique secret keys
export const generateAndInsert = mutation({
  args: {
    amount: v.number(),
  },
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    if (!Number.isInteger(args.amount) || args.amount <= 0 || args.amount > 1000) {
      throw new Error("Amount must be between 1 and 1000");
    }

    const activeMetadata = await ctx.db
      .query("metadata")
      .withIndex("by_active", (q) => q.eq("active", true))
      .first();

    if (!activeMetadata) {
      throw new Error("No active room!");
    }

    // Get all existing secret keys for this room to check uniqueness
    const existingKeys = await ctx.db
      .query("secretKeys")
      .withIndex("by_roomId", (q) => q.eq("roomId", activeMetadata._id))
      .collect();

    const existingKeySet = new Set(
      existingKeys.map((k) => normalizeKey(k.secretKey))
    );

    const maxAttempts = args.amount * 100; // Prevent infinite loops

    const generatedKeys: string[] = [];
    let attempts = 0;

    while (generatedKeys.length < args.amount && attempts < maxAttempts) {
      attempts++;

      const key = randomKey();

      // Check if key is unique (not in existing keys and not in generated keys)
      if (!existingKeySet.has(key) && !generatedKeys.includes(key)) {
        generatedKeys.push(key);
        existingKeySet.add(key); // Add to set to prevent duplicates in this batch
      }
    }

    if (generatedKeys.length < args.amount) {
      throw new Error(
        `Failed to generate ${args.amount} unique keys. Generated ${generatedKeys.length} keys after ${attempts} attempts.`
      );
    }

    // Insert the generated keys
    let insertedCount = 0;
    for (const key of generatedKeys) {
      const normalizedKey = normalizeKey(key);

      // Double-check uniqueness before inserting
      const existing = await ctx.db
        .query("secretKeys")
        .withIndex("by_secretKey_roomId", (q) =>
          q.eq("secretKey", normalizedKey).eq("roomId", activeMetadata._id)
        )
        .first();

      if (!existing) {
        await ctx.db.insert("secretKeys", {
          adminId,
          roomId: activeMetadata._id,
          secretKey: normalizedKey,
          firstRoundMale: false,
          firstRoundFemale: false,
          secondRoundMale: false,
          secondRoundFemale: false,
        });
        insertedCount++;
      }
    }

    return {
      success: true,
      message: `Generated and inserted ${insertedCount} unique secret keys.`,
      keysGenerated: generatedKeys.length,
      keysInserted: insertedCount,
      keys: generatedKeys,
    };
  },
});
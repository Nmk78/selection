import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { canSeeScores, findLiveJudgeKey, getJudgeShortlist, getLiveRooms } from "./authz";
import { isJudging, isStudentVoting } from "./rounds";
import { normalizeKey, takeTurn } from "./rateLimit";

// Each judge gives a whole number from 1 to 10 in each of 3 categories
// (Dressing, Performance, Q&A); the server adds them up, so one candidate's
// total from one judge is 3-30.
export const MIN_SCORE = 1;
export const MAX_SCORE = 10;
const scoreArg = v.object({ dressing: v.number(), performance: v.number(), qa: v.number() });

type Scores = { dressing: number; performance: number; qa: number };
type Ballot = { candidateId: string; scores: Scores };

/**
 * Checks one judge's ballot against the finalists. Returns an error message,
 * or null when the ballot is complete: exactly one entry per finalist, each
 * category a whole number from 1 to 10.
 */
export function ballotError(ballot: Ballot[], finalistIds: string[]): string | null {
  if (finalistIds.length === 0) return "There are no finalists to rate.";
  if (ballot.length === 0) return "Rate every finalist before submitting.";
  const eligible = new Set(finalistIds);
  const seen = new Set<string>();
  for (const { candidateId, scores } of ballot) {
    if (!eligible.has(candidateId)) return "A rated candidate is not on the judging shortlist.";
    if (seen.has(candidateId)) return "A candidate was rated more than once.";
    seen.add(candidateId);
    for (const value of [scores.dressing, scores.performance, scores.qa]) {
      if (!Number.isInteger(value) || value < MIN_SCORE || value > MAX_SCORE) {
        return `Each category must be a whole number from ${MIN_SCORE} to ${MAX_SCORE}.`;
      }
    }
  }
  if (seen.size !== eligible.size) return "Rate every finalist before submitting.";
  return null;
}

export const totalOf = (s: Scores) => s.dressing + s.performance + s.qa;



///////////////////
// Vote for a candidate
export const voteForCandidate = mutation({
  args: {
    candidateId: v.id("candidates"),
    secretKey: v.string(),
  },
  handler: async (ctx, args) => {
    // The candidate says which event this vote is in
    const live = await getLiveRooms(ctx);
    if (live.length === 0) {
      return { success: false, message: "No active room!" };
    }
    const candidate = await ctx.db.get(args.candidateId);
    const currentRoom = candidate && live.find((r) => r._id === candidate.roomId);
    if (!candidate || !currentRoom) {
      return { success: false, message: "Invalid candidate." };
    }

    // Students vote only while First vote is open
    if (!isStudentVoting(currentRoom.round) || currentRoom.frozen) {
      return { success: false, message: "Voting is not currently open." };
    }

    const normalizedKey = normalizeKey(args.secretKey);
    if (!normalizedKey) {
      return { success: false, message: "Invalid secret key." };
    }

    // Busy is decided before the lookup, so it says nothing about this key.
    // Wrong keys count against the same limit as on the check page.
    const turn = await takeTurn(ctx, "voterKeys", Date.now(), live.length);
    if (turn.busy) {
      return {
        success: false,
        status: "busy" as const,
        retryAfterMs: turn.retryAfterMs,
        message: "Too many tries right now. Try again in a minute.",
      };
    }

    // Find secret key
    const secretKeyRecord = await ctx.db
      .query("secretKeys")
      .withIndex("by_secretKey_roomId", (q) =>
        q.eq("secretKey", normalizedKey).eq("roomId", currentRoom._id)
      )
      .first();

    if (!secretKeyRecord) {
      // A real key, but from another faculty's slip: say so, it isn't a guess
      const elsewhere = await ctx.db
        .query("secretKeys")
        .withIndex("by_secretKey", (q) => q.eq("secretKey", normalizedKey))
        .collect();
      if (live.some((r) => elsewhere.some((k) => k.roomId === r._id))) {
        return { success: false, status: "otherEvent" as const, message: "This key is for another faculty's event." };
      }
      await turn.miss();
      return { success: false, message: "Invalid secret key." };
    }

    const { gender } = candidate;

    // Check if already voted for this gender
    if (
      (gender === "male" && secretKeyRecord.firstRoundMale) ||
      (gender === "female" && secretKeyRecord.firstRoundFemale)
    ) {
      return {
        success: false,
        message: "Key was already used!",
      };
    }

    // Find or create vote record
    const existingVotes = await ctx.db
      .query("votes")
      .withIndex("by_roomId_candidateId", (q) =>
        q.eq("roomId", currentRoom._id).eq("candidateId", args.candidateId)
      )
      .collect();

    const existingVote = existingVotes[0];

    if (existingVote) {
      // Increment vote
      await ctx.db.patch(existingVote._id, {
        totalVotes: existingVote.totalVotes + 1,
      });
    } else {
      // Create new vote
      await ctx.db.insert("votes", {
        roomId: currentRoom._id,
        candidateId: args.candidateId,
        totalVotes: 1,
        totalRating: 0,
      });
    }

    // Update secret key voting status
    const updateData: {
      firstRoundMale?: boolean;
      firstRoundFemale?: boolean;
    } = {};

    if (gender === "male") {
      updateData.firstRoundMale = true;
    } else {
      updateData.firstRoundFemale = true;
    }

    await ctx.db.patch(secretKeyRecord._id, updateData);

    return { success: true, message: "Vote successfully recorded." };
  },
});

// Add ratings from a judge: one entry per finalist, each with the three
// category scores (1-10). The server adds them up and stores the total (3-30)
// as before: on the judge code as { candidateId, rating } and summed into the
// candidate's votes.totalRating. Normalisation and the scoring rule are applied
// later by scoreRoom.
export const addRatings = mutation({
  args: {
    ratings: v.array(
      v.object({
        candidateId: v.id("candidates"),
        scores: scoreArg,
      })
    ),
    secretKey: v.string(),
  },
  handler: async (ctx, args) => {
    const live = await getLiveRooms(ctx);
    if (live.length === 0) {
      return { success: false, message: "No active room!" };
    }

    // Judges rate only while Second vote is open; the code says in which event
    const open = live.filter((r) => isJudging(r.round) && !r.frozen);
    if (open.length === 0) {
      return { success: false, message: "Judging is not currently open." };
    }

    // Wrong codes count against the judge-code limit, as on the judge page
    const turn = await takeTurn(ctx, "judgeCodes", Date.now(), open.length);
    if (turn.busy) {
      return {
        success: false,
        status: "busy" as const,
        retryAfterMs: turn.retryAfterMs,
        message: "Too many tries right now. Try again in a minute.",
      };
    }

    // Find special secret key (case-insensitive: some older codes were stored capitalised)
    const found = await findLiveJudgeKey(ctx, open, args.secretKey);

    if (!found) {
      await turn.miss();
      return { success: false, message: "Invalid key." };
    }

    const { room: activeMetadata, record: secretKeyRecord } = found;
    if (secretKeyRecord.used) {
      return { success: false, message: "This key was already used." };
    }

    // Exactly one complete entry per finalist. Without this one judge could
    // leave out rivals, or send scores outside 1-10, and decide the result.
    const shortlist = await getJudgeShortlist(ctx, activeMetadata);
    const finalistIds = [...shortlist.topMales, ...shortlist.topFemales].map((c) => c._id as string);
    const error = ballotError(args.ratings, finalistIds);
    if (error) {
      return { success: false, message: error };
    }

    const totals = args.ratings.map(({ candidateId, scores }) => ({
      candidateId,
      rating: totalOf(scores),
    }));

    for (const { candidateId, rating } of totals) {
      const existingVote = await ctx.db
        .query("votes")
        .withIndex("by_roomId_candidateId", (q) =>
          q.eq("roomId", activeMetadata._id).eq("candidateId", candidateId)
        )
        .first();

      if (existingVote) {
        await ctx.db.patch(existingVote._id, {
          totalRating: existingVote.totalRating + rating,
        });
      } else {
        await ctx.db.insert("votes", {
          roomId: activeMetadata._id,
          candidateId,
          totalVotes: 0,
          totalRating: rating,
        });
      }
    }

    // Mark key as used (same stored shape as before: totals per candidate)
    await ctx.db.patch(secretKeyRecord._id, {
      used: true,
      ratings: totals,
    });

    return { success: true, message: "Ratings successfully added!" };
  },
});

// Get votes for a room
export const getByRoomId = query({
  args: { roomId: v.id("metadata") },
  handler: async (ctx, args) => {
    if (!(await canSeeScores(ctx, await ctx.db.get(args.roomId)))) {
      return [];
    }
    return await ctx.db
      .query("votes")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();
  },
});

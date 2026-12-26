import type { Id } from "./_generated/dataModel";

/**
 * Configuration: Rating weight percentage
 * - 40 means 60% votes, 40% ratings
 * - 50 means 50% votes, 50% ratings
 * - 30 means 70% votes, 30% ratings
 */
const RATING_WEIGHT_PERCENTAGE = 40; // 40% rating, 60% votes

/**
 * Calculate combined score for candidates with normalized votes and ratings
 * @param candidates - Array of candidates with their vote data
 * @param votes - Array of vote records
 * @returns Array of candidates with calculated stats (totalVotes, totalRating, combinedScore)
 */
export function calculateCandidateScores<T extends { _id: Id<"candidates"> }>(
  candidates: T[],
  votes: Array<{
    candidateId: Id<"candidates">;
    totalVotes: number;
    totalRating: number;
  }>
): Array<
  T & {
    totalVotes: number;
    totalRating: number;
    combinedScore: number;
  }
> {
  // Create vote map for quick lookup
  const voteMap = new Map(
    votes.map((v) => [v.candidateId, { totalVotes: v.totalVotes, totalRating: v.totalRating }])
  );

  // Get raw values for all candidates
  const candidatesWithRawStats = candidates.map((candidate) => {
    const vote = voteMap.get(candidate._id);
    return {
      candidate,
      totalVotes: vote?.totalVotes ?? 0,
      totalRating: vote?.totalRating ?? 0,
    };
  });

  // Find max values for normalization (avoid division by zero)
  const maxVotes = Math.max(
    1,
    ...candidatesWithRawStats.map((c) => c.totalVotes)
  );
  const maxRatings = Math.max(
    1,
    ...candidatesWithRawStats.map((c) => c.totalRating)
  );

  // Calculate weights
  const voteWeight = (100 - RATING_WEIGHT_PERCENTAGE) / 100; // e.g., 0.6 for 60%
  const ratingWeight = RATING_WEIGHT_PERCENTAGE / 100; // e.g., 0.4 for 40%

  // Calculate normalized scores and combined score
  return candidatesWithRawStats.map(({ candidate, totalVotes, totalRating }) => {
    // Normalize to 0-100 scale
    const normalizedVotes = (totalVotes / maxVotes) * 100;
    const normalizedRatings = (totalRating / maxRatings) * 100;

    // Calculate combined score with weighted ratio
    // Formula: (normalizedVotes * voteWeight) + (normalizedRatings * ratingWeight)
    const combinedScore =
      normalizedVotes * voteWeight + normalizedRatings * ratingWeight;

    return {
      ...candidate,
      totalVotes,
      totalRating,
      combinedScore,
    };
  });
}


// ---------------------------------------------------------------------------
// Per-event scoring rules
//
// "combined"  (events before 2026, and any event without a rule set):
//             60% student votes + 40% judge ratings, as documented above.
// "judgeOnly" (new events): students vote in round 1; the top N per gender by
//             student votes are finalists (N = maleForSecondRound /
//             femaleForSecondRound). Judges rate only the finalists, and the
//             final order is by judge rating alone. Equal judge totals are
//             broken by student votes. Non-finalists can't win.
// ---------------------------------------------------------------------------

export type ScoringRule = "combined" | "judgeOnly";

type RoomLike = {
  scoring?: ScoringRule;
  _creationTime?: number;
  maleForSecondRound: number;
  femaleForSecondRound: number;
  // Fixed when First vote closes (convex/metadata.ts). Missing = work it out live.
  finalistIds?: Id<"candidates">[];
  // Kept when the event froze (convex/freeze.ts), best first
  finalScores?: FinalScore[];
};

export type FinalScore = {
  candidateId: Id<"candidates">;
  totalVotes: number;
  totalRating: number;
  combinedScore: number;
  isFinalist: boolean;
};

type VoteLike = {
  candidateId: Id<"candidates">;
  totalVotes: number;
  totalRating: number;
};

// Events created from this date use "judgeOnly" automatically. Earlier events
// (2023, 2024, 2025) keep the 60/40 rule so their published winners never
// change. A room's own `scoring` field, if set, always wins.
export const JUDGE_ONLY_FROM = Date.UTC(2026, 5, 1); // 1 June 2026

export function scoringRuleOf(
  room: { scoring?: ScoringRule; _creationTime?: number } | null
): ScoringRule {
  if (!room) return "combined";
  if (room.scoring) return room.scoring;
  return (room._creationTime ?? 0) >= JUDGE_ONLY_FROM ? "judgeOnly" : "combined";
}

// Top N per gender by student votes; ties broken by id so the list is stable.
export function pickFinalists<
  T extends { _id: Id<"candidates">; gender: "male" | "female" }
>(candidates: T[], votes: VoteLike[], room: RoomLike) {
  const voteCount = new Map(votes.map((v) => [v.candidateId, v.totalVotes]));
  const sorted = [...candidates].sort((a, b) => {
    const diff = (voteCount.get(b._id) ?? 0) - (voteCount.get(a._id) ?? 0);
    return diff !== 0 ? diff : a._id < b._id ? -1 : 1;
  });
  const topMales = sorted
    .filter((c) => c.gender === "male")
    .slice(0, room.maleForSecondRound);
  const topFemales = sorted
    .filter((c) => c.gender === "female")
    .slice(0, room.femaleForSecondRound);
  return { topMales, topFemales };
}

/**
 * The finalists: the list fixed on the room when First vote closed, else
 * (older rooms, or before First vote closes) worked out live by `pickFinalists`.
 * Only candidates passed in are returned, so a deleted candidate drops out.
 */
export function finalistsFor<
  T extends { _id: Id<"candidates">; gender: "male" | "female" }
>(candidates: T[], votes: VoteLike[], room: RoomLike) {
  if (!room.finalistIds) return pickFinalists(candidates, votes, room);
  const fixed = new Set<string>(room.finalistIds);
  const chosen = candidates
    .filter((c) => fixed.has(c._id))
    .sort((a, b) => (a._id < b._id ? -1 : 1));
  return {
    topMales: chosen.filter((c) => c.gender === "male"),
    topFemales: chosen.filter((c) => c.gender === "female"),
  };
}

/**
 * Scores every candidate in a room with that room's rule and returns them in
 * final order (best first), each with a `rank` (0 = best) and `isFinalist`.
 * Sort by `rank`, not by `combinedScore`: under "judgeOnly" the order also
 * depends on finalist status and the vote tie-break.
 */
export function scoreRoom<
  T extends { _id: Id<"candidates">; gender: "male" | "female" }
>(room: RoomLike | null, candidates: T[], votes: VoteLike[]) {
  // A frozen event shows the scores it froze with, whatever the votes table says now
  if (room?.finalScores) {
    const kept = new Map(room.finalScores.map((s, rank) => [s.candidateId, { ...s, rank }]));
    const last = room.finalScores.length;
    return candidates
      .map((c) => {
        const s = kept.get(c._id);
        return {
          ...c,
          totalVotes: s?.totalVotes ?? 0,
          totalRating: s?.totalRating ?? 0,
          combinedScore: s?.combinedScore ?? 0,
          isFinalist: s?.isFinalist ?? false,
          rank: s?.rank ?? last,
        };
      })
      .sort((a, b) => a.rank - b.rank);
  }

  const scored = calculateCandidateScores(candidates, votes);
  const rule = scoringRuleOf(room);

  if (rule === "combined" || !room) {
    return scored
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .map((c, rank) => ({ ...c, rank, isFinalist: false }));
  }

  const { topMales, topFemales } = finalistsFor(candidates, votes, room);
  const finalists = new Set<string>([
    ...topMales.map((c) => c._id),
    ...topFemales.map((c) => c._id),
  ]);
  const maxRating = Math.max(
    1,
    ...scored.filter((c) => finalists.has(c._id)).map((c) => c.totalRating)
  );

  return scored
    .map((c) => {
      const isFinalist = finalists.has(c._id);
      return {
        ...c,
        isFinalist,
        // Judge rating on a 0-100 scale for finalists; 0 for everyone else.
        combinedScore: isFinalist ? (c.totalRating / maxRating) * 100 : 0,
      };
    })
    .sort((a, b) => {
      if (a.isFinalist !== b.isFinalist) return a.isFinalist ? -1 : 1;
      if (b.totalRating !== a.totalRating) return b.totalRating - a.totalRating;
      if (b.totalVotes !== a.totalVotes) return b.totalVotes - a.totalVotes;
      return a._id < b._id ? -1 : 1;
    })
    .map((c, rank) => ({ ...c, rank }));
}

// ---------------------------------------------------------------------------
// Ties the admin should know about. Nothing here changes the order: the
// tie-breaks above stay as they are; this only says where one was needed.

export type Tie = {
  gender: "male" | "female";
  /** "finalistCut": last finalist vs first one out. "winner": the order of the top 3. */
  at: "finalistCut" | "winner";
  /** 1-based places in that gender's list that are level */
  places: [number, number];
  names: [string, string];
  /** What settled it: student votes (judgeOnly rule), or only the candidate id, i.e. a true tie */
  settledBy: "votes" | "id";
};

const level = (a: number, b: number) => Math.abs(a - b) < 1e-9;

export function findTies<
  T extends { _id: Id<"candidates">; gender: "male" | "female"; name: string }
>(room: RoomLike, candidates: T[], votes: VoteLike[]): Tie[] {
  const ties: Tie[] = [];
  const voteCount = new Map(votes.map((v) => [v.candidateId, v.totalVotes]));
  const ranked = scoreRoom(room, candidates, votes).sort((a, b) => a.rank - b.rank);
  const rule = scoringRuleOf(room);

  for (const gender of ["male", "female"] as const) {
    // Finalist cut-off: by student votes, live or as fixed
    const n = gender === "male" ? room.maleForSecondRound : room.femaleForSecondRound;
    const byVotes = candidates
      .filter((c) => c.gender === gender)
      .sort((a, b) => (voteCount.get(b._id) ?? 0) - (voteCount.get(a._id) ?? 0));
    if (n >= 1 && n < byVotes.length) {
      const last = byVotes[n - 1];
      const out = byVotes[n];
      const lastVotes = voteCount.get(last._id) ?? 0;
      if (lastVotes > 0 && lastVotes === (voteCount.get(out._id) ?? 0)) {
        ties.push({ gender, at: "finalistCut", places: [n, n + 1], names: [last.name, out.name], settledBy: "id" });
      }
    }

    // Winners: King/Queen vs Prince/Princess, and Prince/Princess vs the next one
    const list = ranked.filter((c) => c.gender === gender);
    for (let i = 0; i < 2 && i + 1 < list.length; i++) {
      const a = list[i];
      const b = list[i + 1];
      if (rule === "combined") {
        if (a.combinedScore > 0 && level(a.combinedScore, b.combinedScore)) {
          ties.push({ gender, at: "winner", places: [i + 1, i + 2], names: [a.name, b.name], settledBy: "id" });
        }
      } else {
        if (!a.isFinalist || !b.isFinalist || a.totalRating <= 0) continue;
        if (a.totalRating === b.totalRating) {
          ties.push({
            gender,
            at: "winner",
            places: [i + 1, i + 2],
            names: [a.name, b.name],
            settledBy: a.totalVotes === b.totalVotes ? "id" : "votes",
          });
        }
      }
    }
  }
  return ties;
}

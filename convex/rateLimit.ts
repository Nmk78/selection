import { MutationCtx } from "./_generated/server";

// A small global limit on wrong guesses (voter keys, judge codes), with no
// extra package. Fixed one-minute windows; the limit is split over a few
// shards so concurrent misses rarely write the same row.
//
// How callers use it (inside one mutation):
//   1. `takeTurn` BEFORE looking the key up. When the window is full the
//      caller answers "busy" for every key, valid or not, so the answer never
//      tells a guesser whether a key exists.
//   2. Look the key up. Only on a miss, `turn.miss()` counts it.
// Callers return values instead of throwing: a throw would roll back the count.

export const WINDOW_MS = 60_000;
const SHARDS = 4;

export const LIMITS = {
  // Misses from secretKeys.check and votes.voteForCandidate together
  // (120: a full hall voting at once makes many typos)
  voterKeys: 120,
  // Misses from secretKeys.checkJudgeCode and votes.addRatings together
  judgeCodes: 10,
} as const;

export type LimitName = keyof typeof LIMITS;

/** How many misses one shard takes: the limit split as evenly as it goes, summing to the limit. */
export function shardCapacity(limit: number, shard: number, shards = SHARDS): number {
  return Math.floor(limit / shards) + (shard < limit % shards ? 1 : 0);
}

export function windowStartOf(now: number): number {
  return now - (now % WINDOW_MS);
}

export type Turn =
  | { busy: true; retryAfterMs: number }
  | { busy: false; miss: () => Promise<void> };

export async function takeTurn(ctx: MutationCtx, name: LimitName, now = Date.now(), openEvents = 1): Promise<Turn> {
  // Shared by all live events (a wrong key belongs to none), so it grows with how many are open
  const limit = LIMITS[name] * Math.max(1, openEvents);
  const windowStart = windowStartOf(now);
  const shard = Math.floor(Math.random() * SHARDS);
  const capacity = shardCapacity(limit, shard);

  const row = await ctx.db
    .query("rateLimits")
    .withIndex("by_name_shard", (q) => q.eq("name", name).eq("shard", shard))
    .first();
  const used = row && row.windowStart === windowStart ? row.count : 0;

  if (used >= capacity) {
    return { busy: true, retryAfterMs: Math.max(1000, windowStart + WINDOW_MS - now) };
  }

  return {
    busy: false,
    miss: async () => {
      if (!row) {
        await ctx.db.insert("rateLimits", { name, shard, windowStart, count: 1 });
      } else {
        await ctx.db.patch(row._id, { windowStart, count: used + 1 });
      }
    },
  };
}

/** Lower case, no spaces: how every voter key and judge code is compared and stored. */
export function normalizeKey(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, "");
}

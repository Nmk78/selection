import { describe, it, expect, vi, afterEach } from 'vitest';

// authz imports the Convex auth setup, which needs env vars; it isn't used here.
vi.mock('../convex/auth', () => ({ auth: { getUserId: vi.fn() } }));

import { findJudgeKey, isRoomPublic, LEGACY_PUBLISHED_BEFORE } from '../convex/authz';
import { ballotError, totalOf } from '../convex/votes';
import { LIMITS, WINDOW_MS, normalizeKey, shardCapacity, takeTurn, windowStartOf } from '../convex/rateLimit';
import { finalistsFor, findTies, scoreRoom } from '../convex/scoreCalculation';

type Row = Record<string, any>;

// Minimal stand-in for ctx.db with equality-only indexes, insert and patch.
function fakeCtx(tables: Record<string, Row[]>) {
  let next = 1;
  return {
    tables,
    db: {
      query(table: string) {
        let rows = tables[table] ?? [];
        const api = {
          withIndex(_name: string, build?: (q: any) => any) {
            const filters: [string, unknown][] = [];
            const q = { eq(field: string, value: unknown) { filters.push([field, value]); return q; } };
            build?.(q);
            rows = rows.filter((r) => filters.every(([f, v]) => r[f] === v));
            return api;
          },
          first: async () => rows[0] ?? null,
          collect: async () => rows,
        };
        return api;
      },
      async insert(table: string, doc: Row) {
        const _id = `${table}_${next++}`;
        (tables[table] ??= []).push({ _id, ...doc });
        return _id;
      },
      async patch(id: string, patch: Row) {
        for (const rows of Object.values(tables)) {
          const row = rows.find((r) => r._id === id);
          if (row) Object.assign(row, patch);
        }
      },
    },
  } as any;
}

afterEach(() => vi.restoreAllMocks());

describe('normalizeKey', () => {
  it('lowercases and removes all whitespace', () => {
    expect(normalizeKey('  Ab c\t1 ')).toBe('abc1');
    expect(normalizeKey('   ')).toBe('');
  });
});

describe('rate limiter', () => {
  it('splits each limit over the shards without losing any', () => {
    for (const limit of Object.values(LIMITS)) {
      const total = [0, 1, 2, 3].reduce((n, s) => n + shardCapacity(limit, s), 0);
      expect(total).toBe(limit);
    }
  });

  it('counts only misses and answers busy once a shard is full, for any key', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // always shard 0
    const ctx = fakeCtx({ rateLimits: [] });
    const now = 10 * WINDOW_MS + 5_000;
    const cap = shardCapacity(LIMITS.judgeCodes, 0);

    // A turn that isn't a miss costs nothing
    const hit = await takeTurn(ctx, 'judgeCodes', now);
    expect(hit.busy).toBe(false);
    expect(ctx.tables.rateLimits).toHaveLength(0);

    for (let i = 0; i < cap; i++) {
      const turn = await takeTurn(ctx, 'judgeCodes', now);
      expect(turn.busy).toBe(false);
      if (!turn.busy) await turn.miss();
    }
    const blocked = await takeTurn(ctx, 'judgeCodes', now);
    expect(blocked.busy).toBe(true);
    if (blocked.busy) expect(blocked.retryAfterMs).toBe(WINDOW_MS - 5_000);

    // Next window: open again, and the count starts over
    const later = await takeTurn(ctx, 'judgeCodes', now + WINDOW_MS);
    expect(later.busy).toBe(false);
    if (!later.busy) await later.miss();
    expect(ctx.tables.rateLimits[0]).toMatchObject({ count: 1, windowStart: windowStartOf(now + WINDOW_MS) });
  });

  it('keeps voter keys and judge codes in separate buckets', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const ctx = fakeCtx({ rateLimits: [] });
    const now = WINDOW_MS;
    for (let i = 0; i < shardCapacity(LIMITS.judgeCodes, 0); i++) {
      const turn = await takeTurn(ctx, 'judgeCodes', now);
      if (!turn.busy) await turn.miss();
    }
    expect((await takeTurn(ctx, 'judgeCodes', now)).busy).toBe(true);
    expect((await takeTurn(ctx, 'voterKeys', now)).busy).toBe(false);
  });
});

describe('ballotError (judge ballots)', () => {
  const finalists = ['a', 'b', 'c'];
  const s = (dressing: number, performance = 5, qa = 5) => ({ dressing, performance, qa });
  const ballot = (scores = s(5)) => finalists.map((candidateId) => ({ candidateId, scores }));

  it('accepts exactly one complete entry per finalist', () => {
    expect(ballotError(ballot(), finalists)).toBeNull();
    expect(totalOf(s(10, 10, 10))).toBe(30);
  });

  it('rejects an empty ballot', () => {
    expect(ballotError([], finalists)).not.toBeNull();
  });

  it('rejects a ballot that leaves out a finalist', () => {
    expect(ballotError(ballot().slice(0, 2), finalists)).toMatch(/every finalist/);
  });

  it('rejects a candidate who is not a finalist, and duplicates', () => {
    expect(ballotError([...ballot(), { candidateId: 'x', scores: s(5) }], finalists)).toMatch(/shortlist/);
    expect(ballotError([...ballot(), { candidateId: 'a', scores: s(5) }], finalists)).toMatch(/more than once/);
  });

  it('rejects scores outside 1-10 or not whole', () => {
    for (const bad of [0, 11, 5.5, -1, NaN]) {
      expect(ballotError(ballot(s(bad)), finalists)).toMatch(/1 to 10/);
    }
  });
});

describe('isRoomPublic', () => {
  const before = LEGACY_PUBLISHED_BEFORE - 1;
  const after = LEGACY_PUBLISHED_BEFORE + 1;

  it('keeps today\'s archive as it is: older inactive rooms at any step', () => {
    expect(isRoomPublic({ active: false, round: 'preview', _creationTime: before })).toBe(true);
    expect(isRoomPublic({ active: false, round: 'first', _creationTime: before })).toBe(true);
    expect(isRoomPublic({ active: false, round: undefined, _creationTime: before })).toBe(true);
  });

  it('a new room is public only at Result', () => {
    expect(isRoomPublic({ active: false, round: 'first', _creationTime: after })).toBe(false);
    expect(isRoomPublic({ active: false, round: 'secondVotingClosed', _creationTime: after })).toBe(false);
    expect(isRoomPublic({ active: false, round: 'result', _creationTime: after })).toBe(true);
  });

  it('the live room is public only at Result, whatever its age', () => {
    expect(isRoomPublic({ active: true, round: 'second', _creationTime: before })).toBe(false);
    expect(isRoomPublic({ active: true, round: 'result', _creationTime: after })).toBe(true);
  });
});

describe('findJudgeKey', () => {
  it('matches older short codes and ignores spaces inside the code', async () => {
    const ctx = fakeCtx({
      specialSecretKeys: [{ _id: 'k1', roomId: 'r', specialSecretKey: 'ab12', used: false }],
    });
    expect((await findJudgeKey(ctx, 'r' as any, 'A B 1 2'))?._id).toBe('k1');
  });
});

describe('fixed finalists', () => {
  const c = (id: string, gender: 'male' | 'female') => ({ _id: id as any, gender, name: id });
  const candidates = [c('m1', 'male'), c('m2', 'male'), c('m3', 'male'), c('f1', 'female'), c('f2', 'female')];
  const votes = [
    { candidateId: 'm1' as any, totalVotes: 1, totalRating: 0 },
    { candidateId: 'm3' as any, totalVotes: 9, totalRating: 0 },
    { candidateId: 'f2' as any, totalVotes: 5, totalRating: 0 },
  ];

  it('uses the stored list, in id order, over the live votes', () => {
    const room = { maleForSecondRound: 1, femaleForSecondRound: 1, finalistIds: ['m2', 'm1', 'f1'] as any };
    const { topMales, topFemales } = finalistsFor(candidates, votes, room);
    expect(topMales.map((x) => x._id)).toEqual(['m1', 'm2']);
    expect(topFemales.map((x) => x._id)).toEqual(['f1']);
  });

  it('works it out live when nothing is stored (older rooms)', () => {
    const room = { maleForSecondRound: 1, femaleForSecondRound: 1 };
    const { topMales, topFemales } = finalistsFor(candidates, votes, room);
    expect(topMales.map((x) => x._id)).toEqual(['m3']);
    expect(topFemales.map((x) => x._id)).toEqual(['f2']);
  });

  it('scoreRoom marks the stored finalists under the judgeOnly rule', () => {
    const room = { scoring: 'judgeOnly' as const, maleForSecondRound: 1, femaleForSecondRound: 1, finalistIds: ['m1', 'f1'] as any };
    const finalists = scoreRoom(room, candidates, votes).filter((x) => x.isFinalist).map((x) => x._id);
    expect(finalists.sort()).toEqual(['f1', 'm1']);
  });
});

describe('findTies', () => {
  const c = (id: string, gender: 'male' | 'female') => ({ _id: id as any, gender, name: id.toUpperCase() });
  const v = (id: string, totalVotes: number, totalRating = 0) => ({ candidateId: id as any, totalVotes, totalRating });

  it('flags a tie at the finalist cut-off', () => {
    const room = { scoring: 'judgeOnly' as const, maleForSecondRound: 1, femaleForSecondRound: 1 };
    const ties = findTies(room, [c('m1', 'male'), c('m2', 'male')], [v('m1', 4), v('m2', 4)]);
    expect(ties).toEqual([
      expect.objectContaining({ gender: 'male', at: 'finalistCut', places: [1, 2], settledBy: 'id' }),
    ]);
  });

  it('flags level judge totals at a winner place and says what settled them', () => {
    const room = { scoring: 'judgeOnly' as const, maleForSecondRound: 3, femaleForSecondRound: 0 };
    const cands = [c('m1', 'male'), c('m2', 'male'), c('m3', 'male')];
    const ties = findTies(room, cands, [v('m1', 9, 20), v('m2', 5, 20), v('m3', 5, 10)]);
    expect(ties).toEqual([expect.objectContaining({ at: 'winner', places: [1, 2], settledBy: 'votes' })]);
  });

  it('says nothing before any votes or ratings', () => {
    const room = { scoring: 'combined' as const, maleForSecondRound: 1, femaleForSecondRound: 1 };
    expect(findTies(room, [c('m1', 'male'), c('m2', 'male')], [])).toEqual([]);
  });

  it('flags equal combined scores at a winner place', () => {
    const room = { scoring: 'combined' as const, maleForSecondRound: 5, femaleForSecondRound: 5 };
    const ties = findTies(room, [c('m1', 'male'), c('m2', 'male')], [v('m1', 3, 6), v('m2', 3, 6)]);
    expect(ties).toEqual([expect.objectContaining({ at: 'winner', places: [1, 2], settledBy: 'id' })]);
  });
});

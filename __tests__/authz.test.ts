import { describe, it, expect, vi } from 'vitest';

// authz imports the Convex auth setup, which needs Google env vars; it isn't used here.
vi.mock('../convex/auth', () => ({ auth: { getUserId: vi.fn() } }));

import { findJudgeKey, getJudgeShortlist } from '../convex/authz';

type Row = Record<string, any>;

// Minimal stand-in for ctx.db: withIndex applies the equality filters the code asks for.
function fakeCtx(tables: Record<string, Row[]>) {
  return {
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
    },
  } as any;
}

describe('findJudgeKey', () => {
  const room = 'room1' as any;
  const otherRoom = 'room2' as any;
  const ctx = fakeCtx({
    specialSecretKeys: [
      { _id: 'k1', roomId: room, specialSecretKey: 'ab12', used: false },
      // Stored with capitals, like the 14 codes from the 2025 event
      { _id: 'k2', roomId: room, specialSecretKey: 'XY9Z', used: false },
      { _id: 'k3', roomId: otherRoom, specialSecretKey: 'zz99', used: false },
    ],
  });

  it('finds a lowercase code typed in any case, with spaces', async () => {
    expect((await findJudgeKey(ctx, room, '  AB12 '))?._id).toBe('k1');
  });

  it('finds a code that was stored with capital letters', async () => {
    expect((await findJudgeKey(ctx, room, 'xy9z'))?._id).toBe('k2');
    expect((await findJudgeKey(ctx, room, 'XY9Z'))?._id).toBe('k2');
  });

  it('does not match a code from another room', async () => {
    expect(await findJudgeKey(ctx, room, 'zz99')).toBeNull();
  });

  it('returns null for empty or unknown input', async () => {
    expect(await findJudgeKey(ctx, room, '   ')).toBeNull();
    expect(await findJudgeKey(ctx, room, 'nope')).toBeNull();
  });
});

describe('getJudgeShortlist', () => {
  it('ranks by public votes only, ignoring judge ratings', async () => {
    const room = { _id: 'r', maleForSecondRound: 1, femaleForSecondRound: 1 } as any;
    const ctx = fakeCtx({
      candidates: [
        { _id: 'm1', roomId: 'r', gender: 'male' },
        { _id: 'm2', roomId: 'r', gender: 'male' },
        { _id: 'f1', roomId: 'r', gender: 'female' },
      ],
      votes: [
        { roomId: 'r', candidateId: 'm1', totalVotes: 10, totalRating: 0 },
        // m2 has fewer votes but a huge rating: it must not move into the shortlist
        { roomId: 'r', candidateId: 'm2', totalVotes: 9, totalRating: 9999 },
      ],
    });
    const { topMales, topFemales } = await getJudgeShortlist(ctx, room);
    expect(topMales.map((c: any) => c._id)).toEqual(['m1']);
    expect(topFemales.map((c: any) => c._id)).toEqual(['f1']);
  });
});

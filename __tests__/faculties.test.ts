// @vitest-environment edge-runtime
// Runs the real Convex functions against convex-test's in-memory backend.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';

vi.hoisted(() => {
  process.env.AUTH_GOOGLE_ID = 'test';
  process.env.AUTH_GOOGLE_SECRET = 'test';
});

const modules = (import.meta as unknown as { glob: (p: string) => Record<string, () => Promise<unknown>> }).glob('../convex/**/*.{ts,js}');
const candidate = (name: string, gender: 'male' | 'female' = 'male') => ({
  name, gender, intro: 'x', major: 'x', profileImage: `https://utfs.io/f/${name}`, carouselImages: [], height: 170, age: 20, weight: 60, hobbies: [],
});
const event = (title: string) => ({ title, description: 'd', maleForSecondRound: 1, femaleForSecondRound: 1, leaderBoardCandidates: 2 });
const scores = { dressing: 5, performance: 5, qa: 5 };

async function world() {
  const t = convexTest(schema, modules);
  const user = (email: string, role?: 'admin' | 'user') => t.run((ctx) => ctx.db.insert('users', { email, role }));
  const as = (id: Id<'users'>) => t.withIdentity({ subject: `${id}|session` });
  const ownerId = await user('owner@x.com', 'admin');
  const fcsId = await user('fcs@x.com', 'admin');
  const fceId = await user('fce@x.com', 'user');
  // The database as it is before the move: one live event, one past, no faculties
  const [oldRoom, room] = await t.run(async (ctx) => {
    const base = { ...event('Old'), createdAt: 1, updatedAt: 1 };
    return [
      await ctx.db.insert('metadata', { ...base, active: false, round: 'first', slug: 'old' }),
      await ctx.db.insert('metadata', { ...base, title: 'FCS 2026', slug: 'fcs-2026', active: true, round: 'preview', scoring: 'judgeOnly' }),
    ];
  });
  await t.mutation(internal.setup.setOwner, { email: 'Owner@x.com' });
  await t.mutation(internal.setup.install, { keepAdmins: true });
  const owner = as(ownerId);
  const [fcs, fce] = await t.query(api.faculties.list, {});
  await owner.mutation(api.users.createInvite, { email: 'fce@x.com', facultyIds: [fce._id] });
  const fceAdmin = as(fceId);
  const fceRoom = (await fceAdmin.mutation(api.metadata.create, event('FCE 2026')))._id;
  return { t, as, owner, ownerId, fcsAdmin: as(fcsId), fcsId, fceAdmin, fceId, fcs, fce, room, oldRoom, fceRoom };
}
type World = Awaited<ReturnType<typeof world>>;
let w: World;
beforeEach(async () => { w = await world(); });

/** Runs an event to Result: one man and one woman, one vote, one judge */
async function finish(admin: World['fcsAdmin'], room: Id<'metadata'>, tag: string) {
  const m = (await admin.mutation(api.candidates.create, { room, ...candidate(`${tag}-m`) }))!;
  const f = (await admin.mutation(api.candidates.create, { room, ...candidate(`${tag}-f`, 'female') }))!;
  const { keys } = await admin.mutation(api.secretKeys.generateAndInsert, { room, amount: 2 });
  const code = (await admin.mutation(api.secretKeys.addSpecialKey, { room }))!.specialSecretKey;
  const go = (round: 'first' | 'firstVotingClosed' | 'second' | 'secondVotingClosed' | 'result') => admin.mutation(api.metadata.updateRound, { id: room, round });
  await go('first');
  expect(await w.t.mutation(api.votes.voteForCandidate, { candidateId: m._id, secretKey: keys[0] })).toMatchObject({ success: true });
  await go('firstVotingClosed'); await go('second');
  expect(await w.t.mutation(api.votes.addRatings, { secretKey: code, ratings: [m, f].map((c) => ({ candidateId: c._id, scores })) })).toMatchObject({ success: true });
  await go('secondVotingClosed'); await go('result');
  return { m, f, keys, code };
}

/** Every change an admin can make to an event */
const changes = (who: World['owner'], room: Id<'metadata'>, cand: Id<'candidates'>): Record<string, () => Promise<unknown>> => ({
  'edit event': () => who.mutation(api.metadata.edit, { id: room, title: 'Hacked' }),
  'edit step': () => who.mutation(api.metadata.edit, { id: room, round: 'first' }),
  'change step': () => who.mutation(api.metadata.updateRound, { id: room, round: 'first' }),
  'finalist badges': () => who.mutation(api.metadata.setFinalistsShown, { id: room, shown: false }),
  'add candidate': () => who.mutation(api.candidates.create, { room, ...candidate('evil') }),
  'edit candidate': () => who.mutation(api.candidates.update, { id: cand, ...candidate('evil') }),
  'delete candidate': () => who.mutation(api.candidates.remove, { id: cand }),
  'remove photo': () => who.mutation(api.candidates.removeImage, { candidateId: cand, imageUrl: 'x' }),
  'set number': () => who.mutation(api.candidates.setNumber, { id: cand, number: 9 }),
  'number the rest': () => who.mutation(api.candidates.numberTheRest, { room }),
  'make keys': () => who.mutation(api.secretKeys.generateAndInsert, { room, amount: 1 }),
  'make judge code': () => who.mutation(api.secretKeys.addSpecialKey, { room }),
});

describe('setup', () => {
  it('puts every event under FCS and freezes the past one only', async () => {
    const rooms = await w.t.run((ctx) => ctx.db.query('metadata').collect());
    expect(rooms.find((r) => r._id === w.oldRoom)).toMatchObject({ facultyId: w.fcs._id, frozen: { auto: true } });
    const live = rooms.find((r) => r._id === w.room)!;
    expect(live.facultyId).toBe(w.fcs._id);
    expect(live.frozen).toBeUndefined();
  });

  it('run again, changes nothing: an event the owner unfroze stays unfrozen', async () => {
    await w.owner.mutation(api.freeze.unfreeze, { id: w.oldRoom, reason: 'fix a typo' });
    expect(await w.t.mutation(internal.setup.install, { keepAdmins: true })).toEqual({ faculties: 0, events: 0, frozen: 0, agenda: 0, admins: 0 });
    expect((await w.t.query(api.metadata.getById, { id: w.oldRoom }))?.frozen).toBe(false);
  });

  it('can take every other admin out', async () => {
    const t = convexTest(schema, modules);
    const id = await t.run(async (ctx) => {
      await ctx.db.insert('users', { email: 'o@x.com', role: 'admin' });
      return ctx.db.insert('users', { email: 'a@x.com', role: 'admin' });
    });
    await t.mutation(internal.setup.setOwner, { email: 'o@x.com' });
    // Between the two steps an old admin has no access rather than all of it
    const a = t.withIdentity({ subject: `${id}|s` });
    expect(await a.query(api.users.isAdmin, {})).toBe(false);
    await t.mutation(internal.setup.install, { keepAdmins: false });
    expect(await a.query(api.users.isAdmin, {})).toBe(false);
  });
});

describe('an admin of one faculty', () => {
  it('is refused every change to another faculty\'s event, both ways', async () => {
    const mine = (await w.fcsAdmin.mutation(api.candidates.create, { room: w.room, ...candidate('a') }))!;
    const theirs = (await w.fceAdmin.mutation(api.candidates.create, { room: w.fceRoom, ...candidate('b') }))!;
    for (const [who, room, cand] of [[w.fcsAdmin, w.fceRoom, theirs._id], [w.fceAdmin, w.room, mine._id]] as const) {
      for (const [name, run] of Object.entries(changes(who, room, cand))) await expect(run(), name).rejects.toThrow(/access/);
      await expect(who.mutation(api.metadata.setActive, { id: room })).rejects.toThrow(/access/);
    }
    await expect(w.fceAdmin.mutation(api.metadata.create, { ...event('x'), facultyId: w.fcs._id })).rejects.toThrow(/access/);
  });

  it('can\'t read another faculty\'s scores, codes, ties or finalists', async () => {
    await w.fcsAdmin.mutation(api.candidates.create, { room: w.room, ...candidate('a') });
    await w.fcsAdmin.mutation(api.secretKeys.addSpecialKey, { room: w.room });
    const room = w.room;
    expect(await w.fcsAdmin.query(api.candidates.getWithStats, { room })).toHaveLength(1);
    expect(await w.fceAdmin.query(api.candidates.getWithStats, { room })).toEqual([]);
    expect(await w.fceAdmin.query(api.secretKeys.getAllSpecial, { room })).toMatchObject({ success: false, data: [] });
    expect((await w.fceAdmin.query(api.candidates.getForJudge, { room })).topMales).toEqual([]);
    expect((await w.fceAdmin.query(api.candidates.getTopCandidates, { room })).king).toBeNull();
    expect((await w.fceAdmin.query(api.metadata.getMine, {})).map((r) => r._id)).toEqual([w.fceRoom]);
  });

  it('gets voting keys once, when they are made; only the owner can read them back', async () => {
    const { keys } = await w.fcsAdmin.mutation(api.secretKeys.generateAndInsert, { room: w.room, amount: 3 });
    expect(keys).toHaveLength(3);
    expect((await w.fcsAdmin.query(api.secretKeys.getAll, { room: w.room })).data).toEqual([]);
    expect((await w.fcsAdmin.query(api.secretKeys.getAllWithUsage, { room: w.room })).data.map((k) => k.secretKey)).toEqual(['', '', '']);
    expect((await w.owner.query(api.secretKeys.getAll, { room: w.room })).data.sort()).toEqual([...keys].sort());
  });
});

describe('the owner', () => {
  it('can\'t be changed, joined or removed by anyone through the site', async () => {
    for (const who of [w.fcsAdmin, w.fceAdmin, w.t]) {
      await expect(who.mutation(api.users.createInvite, { email: 'n@x.com', facultyIds: [w.fcs._id] })).rejects.toThrow(/owner/);
      await expect(who.mutation(api.users.setAccess, { userId: w.ownerId, facultyIds: [] })).rejects.toThrow(/owner/);
      await expect(who.mutation(api.users.setAccess, { userId: w.fcsId, facultyIds: [w.fcs._id, w.fce._id] })).rejects.toThrow(/owner/);
      await expect(who.mutation(api.faculties.create, { name: 'x', short: 'x' })).rejects.toThrow(/owner/);
      await expect(who.mutation(api.announcements.create, { message: 'x', type: 'info', active: true })).rejects.toThrow(/owner/);
      expect(await who.query(api.users.getAdmins, {})).toEqual([]);
      expect((await who.query(api.activity.list, { paginationOpts: { numItems: 5, cursor: null } })).page).toEqual([]);
    }
    await expect(w.owner.mutation(api.users.setAccess, { userId: w.ownerId, facultyIds: [] })).rejects.toThrow(/owner/);
    await expect(w.t.mutation(internal.users.revokeAdmin, { email: 'owner@x.com' })).rejects.toThrow(/owner/);
  });

  it('removing an admin works at once', async () => {
    await w.owner.mutation(api.users.setAccess, { userId: w.fceId, facultyIds: [] });
    await expect(w.fceAdmin.mutation(api.metadata.edit, { id: w.fceRoom, title: 'x' })).rejects.toThrow(/Only admins/);
  });
});

describe('freeze', () => {
  it('at Result, refuses every change from the faculty admin and the owner', async () => {
    const { m } = await finish(w.fcsAdmin, w.room, 'a');
    for (const who of [w.fcsAdmin, w.owner]) {
      for (const [name, run] of Object.entries(changes(who, w.room, m._id))) await expect(run(), name).rejects.toThrow(/frozen/);
    }
    for (const run of [() => w.fcsAdmin.mutation(api.freeze.unfreeze, { id: w.room, reason: 'let me in' }), () => w.fcsAdmin.mutation(api.freeze.freeze, { id: w.room })]) {
      await expect(run()).rejects.toThrow(/owner/);
    }
    expect(await w.fcsAdmin.query(api.candidates.canDeleteFiles, { fileKeys: ['a-m'] })).toBe(false);
    expect(await w.fcsAdmin.query(api.candidates.canDeleteFiles, { fileKeys: ['unused'] })).toBe(true);
  });

  it('shows the scores it froze with, even if the votes table is changed behind it', async () => {
    const { m } = await finish(w.fcsAdmin, w.room, 'a');
    await w.t.run(async (ctx) => {
      for (const v of await ctx.db.query('votes').collect()) await ctx.db.patch(v._id, { totalVotes: 999, totalRating: 0 });
    });
    const { king } = await w.t.query(api.candidates.getTopCandidates, { room: w.room });
    expect(king).toMatchObject({ _id: m._id, totalVotes: 1, totalRating: 15 });
    // and never sends the kept scores or finalists with the event itself
    const pub = await w.t.query(api.metadata.getActive, { room: w.room });
    expect(pub).toMatchObject({ frozen: true });
    expect(pub).not.toHaveProperty('finalScores');
    expect(pub).not.toHaveProperty('finalistIds');
  });

  it('frozen early, stops votes; the faculty can\'t swap the event out', async () => {
    const c = (await w.fcsAdmin.mutation(api.candidates.create, { room: w.room, ...candidate('a') }))!;
    const { keys } = await w.fcsAdmin.mutation(api.secretKeys.generateAndInsert, { room: w.room, amount: 1 });
    await w.fcsAdmin.mutation(api.metadata.updateRound, { id: w.room, round: 'first' });
    await w.owner.mutation(api.freeze.freeze, { id: w.room });
    expect(await w.t.mutation(api.votes.voteForCandidate, { candidateId: c._id, secretKey: keys[0] })).toMatchObject({ success: false });
    await expect(w.fcsAdmin.mutation(api.metadata.create, event('Replacement'))).rejects.toThrow(/frozen/);
  });

  it('unfreezing needs a reason and is logged', async () => {
    await finish(w.fcsAdmin, w.room, 'a');
    await expect(w.owner.mutation(api.freeze.unfreeze, { id: w.room, reason: ' ' })).rejects.toThrow(/reason/);
    await w.owner.mutation(api.freeze.unfreeze, { id: w.room, reason: 'wrong photo' });
    await w.fcsAdmin.mutation(api.metadata.edit, { id: w.room, description: 'ok' });
    const log = (await w.owner.query(api.activity.list, { paginationOpts: { numItems: 50, cursor: null } })).page;
    expect(log.find((l) => l.action === 'Unfroze the event')).toMatchObject({ who: 'owner@x.com', detail: 'wrong photo', event: 'FCS 2026' });
  });

  it('a new event next year archives the frozen one, still frozen; only the owner can bring it back', async () => {
    await finish(w.fcsAdmin, w.room, 'a');
    await w.fcsAdmin.mutation(api.metadata.create, event('FCS 2027'));
    expect(await w.t.query(api.metadata.getById, { id: w.room })).toMatchObject({ active: false, frozen: true, round: 'result' });
    await expect(w.fcsAdmin.mutation(api.metadata.setActive, { id: w.room })).rejects.toThrow(/frozen/);
  });
});

describe('events live together', () => {
  it('three faculties run start to finish without touching each other', async () => {
    const third = await w.owner.mutation(api.faculties.create, { name: 'Faculty of Medicine', short: 'FOM' });
    const thirdRoom = (await w.owner.mutation(api.metadata.create, { ...event('FOM 2026'), facultyId: third }))._id;
    const a = await finish(w.fcsAdmin, w.room, 'a');
    const b = await finish(w.fceAdmin, w.fceRoom, 'b');
    const c = await finish(w.owner, thirdRoom, 'c');
    expect(await w.t.query(api.metadata.getLive, {})).toHaveLength(3);
    for (const [room, x] of [[w.room, a], [w.fceRoom, b], [thirdRoom, c]] as const) {
      expect((await w.t.query(api.candidates.getTopCandidates, { room })).king).toMatchObject({ _id: x.m._id, totalVotes: 1, totalRating: 15 });
      expect(await w.t.mutation(api.secretKeys.check, { key: x.keys[0] })).toMatchObject({ status: 'valid', roomId: room, maleVoteFirstRound: true });
    }
  });

  it('a key from one faculty can\'t vote in another', async () => {
    const c = (await w.fceAdmin.mutation(api.candidates.create, { room: w.fceRoom, ...candidate('b') }))!;
    await w.fceAdmin.mutation(api.metadata.updateRound, { id: w.fceRoom, round: 'first' });
    const { keys } = await w.fcsAdmin.mutation(api.secretKeys.generateAndInsert, { room: w.room, amount: 1 });
    expect(await w.t.mutation(api.votes.voteForCandidate, { candidateId: c._id, secretKey: keys[0] })).toMatchObject({ success: false, status: 'otherEvent' });
  });

  it('two events can\'t share a judge code, and the code finds its own finalists', async () => {
    await w.fcsAdmin.mutation(api.secretKeys.addSpecialKey, { room: w.room, specialSecretKey: 'abc' });
    await expect(w.fceAdmin.mutation(api.secretKeys.addSpecialKey, { room: w.fceRoom, specialSecretKey: 'ABC' })).rejects.toThrow(/already in use/);
    await w.fcsAdmin.mutation(api.candidates.create, { room: w.room, ...candidate('a') });
    await w.fcsAdmin.mutation(api.metadata.updateRound, { id: w.room, round: 'second' });
    expect(await w.t.mutation(api.secretKeys.checkJudgeCode, { code: 'abc' })).toEqual({ status: 'valid', roomId: w.room });
    expect((await w.t.query(api.candidates.getForJudge, { code: 'abc' })).topMales.map((c) => c.name)).toEqual(['a']);
  });

  it('a judge whose event isn\'t judging yet is told to wait, not that the code is wrong', async () => {
    await w.fcsAdmin.mutation(api.secretKeys.addSpecialKey, { room: w.room, specialSecretKey: 'abc' });
    await w.fceAdmin.mutation(api.metadata.updateRound, { id: w.fceRoom, round: 'second' });
    expect(await w.t.mutation(api.secretKeys.checkJudgeCode, { code: 'abc' })).toEqual({ status: 'notOpen', roomId: w.room });
    expect((await w.t.query(api.candidates.getForJudge, { code: 'abc' })).topMales).toEqual([]);
  });

  it('home page overview: open voting first, results last, no winners before their results', async () => {
    await finish(w.fcsAdmin, w.room, 'a');
    await w.fceAdmin.mutation(api.candidates.create, { room: w.fceRoom, ...candidate('b') });
    await w.fceAdmin.mutation(api.metadata.updateRound, { id: w.fceRoom, round: 'first' });
    const sections = await w.t.query(api.faculties.overview, {});
    expect(sections.map((s) => s.faculty.short)).toEqual(['FCE', 'FCS']);
    expect(sections[0].winners).toEqual([]);
    expect(sections[1].winners).toEqual([]); // one man and one woman: not all four places are filled
    expect(JSON.stringify(sections)).not.toMatch(/finalScores|finalistIds|totalVotes/);
  });

  it('a faculty admin can look up one whole key of their own event, nothing less', async () => {
    const { keys } = await w.fcsAdmin.mutation(api.secretKeys.generateAndInsert, { room: w.room, amount: 1 });
    expect(await w.fcsAdmin.query(api.secretKeys.lookup, { room: w.room, key: keys[0] })).toHaveLength(1);
    expect(await w.fcsAdmin.query(api.secretKeys.lookup, { room: w.room, key: keys[0].slice(0, 4) })).toEqual([]);
    expect(await w.fceAdmin.query(api.secretKeys.lookup, { room: w.room, key: keys[0] })).toEqual([]);
  });

  it('each event has its own agenda board, which still works after the freeze', async () => {
    const live = { at: 1, tag: 't', pos: { id: 'x', phase: 'start' as const }, slides: {}, playing: false, command: { n: 0, type: 'restart' as const } };
    await finish(w.fcsAdmin, w.room, 'a');
    expect(await w.fcsAdmin.mutation(api.agenda.save, { room: w.room, live, plan: 'FCS' })).toEqual({ ok: true });
    expect(await w.fceAdmin.mutation(api.agenda.save, { room: w.fceRoom, live, plan: 'FCE' })).toEqual({ ok: true });
    await expect(w.fceAdmin.mutation(api.agenda.save, { room: w.room, live: { ...live, at: 2 } })).rejects.toThrow();
    expect(await w.t.query(api.agenda.plan, { room: w.room })).toBe('FCS');
    expect(await w.t.query(api.agenda.plan, { room: w.fceRoom })).toBe('FCE');
  });

  it('a faculty\'s old link keeps working after it is renamed, and nobody else can take it', async () => {
    await w.owner.mutation(api.faculties.update, { id: w.fce._id, name: 'Faculty of Engineering', short: 'FOE' });
    expect(await w.t.query(api.faculties.bySlug, { slug: 'fce' })).toMatchObject({ slug: 'foe' });
    await expect(w.owner.mutation(api.faculties.create, { name: 'Education', short: 'FCE' })).rejects.toThrow(/already used/);
  });
});

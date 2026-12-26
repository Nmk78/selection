import { ConvexError } from "convex/values";
import { QueryCtx, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { auth } from "./auth";
import { finalistsFor } from "./scoreCalculation";
import { resultsOut } from "./rounds";
import { normalizeKey } from "./rateLimit";

type Ctx = QueryCtx | MutationCtx;

// ---------------------------------------------------------------------------
// Who may do what
//   owner  everything, in every faculty
//   admin  only the events of the faculties they were given
// Every admin function asks one of the helpers below; hiding a button is never
// the protection.
// ---------------------------------------------------------------------------

export type Actor = { userId: Id<"users">; user: Doc<"users">; isOwner: boolean; facultyIds: Id<"faculties">[] };

export const FROZEN = "This event is frozen, so nothing in it can change. Only the owner can unfreeze it.";
export const NOT_YOURS = "You don't have access to this event.";

/** The signed-in owner or faculty admin, else null. An admin with no faculty has no access. */
export async function getActor(ctx: Ctx): Promise<Actor | null> {
  const userId = await auth.getUserId(ctx);
  const user = userId ? await ctx.db.get(userId) : null;
  if (!userId || !user) return null;
  if (user.role === "owner") return { userId, user, isOwner: true, facultyIds: [] };
  if (user.role !== "admin" || !user.facultyIds?.length) return null;
  return { userId, user, isOwner: false, facultyIds: user.facultyIds };
}

export function canManageFaculty(actor: Actor | null, facultyId?: Id<"faculties">): boolean {
  if (!actor) return false;
  return actor.isOwner || (facultyId !== undefined && actor.facultyIds.includes(facultyId));
}

/** The caller may manage this event (it may still be frozen) */
export async function canManage(ctx: Ctx, room: Doc<"metadata"> | null): Promise<boolean> {
  return !!room && canManageFaculty(await getActor(ctx), room.facultyId);
}

export async function requireActor(ctx: Ctx): Promise<Actor> {
  const actor = await getActor(ctx);
  if (!actor) throw new ConvexError("Only admins can do this.");
  return actor;
}

export async function requireOwner(ctx: Ctx): Promise<Actor> {
  const actor = await getActor(ctx);
  if (!actor?.isOwner) throw new ConvexError("Only the owner can do this.");
  return actor;
}

/** Throws unless the caller manages this event. Doesn't look at the freeze. */
export async function requireRoomAccess(ctx: Ctx, roomId: Id<"metadata">) {
  const actor = await requireActor(ctx);
  const room = await ctx.db.get(roomId);
  if (!room) throw new ConvexError("Event not found.");
  if (!canManageFaculty(actor, room.facultyId)) throw new ConvexError(NOT_YOURS);
  return { actor, room };
}

/**
 * Use at the top of every mutation that changes an event or anything in it.
 * A frozen event refuses everyone, the owner too: unfreezing is a step of its
 * own, with a reason, so it always shows in the activity log.
 */
export async function requireRoomWrite(ctx: Ctx, roomId: Id<"metadata">) {
  const found = await requireRoomAccess(ctx, roomId);
  if (found.room.frozen) throw new ConvexError(FROZEN);
  return found;
}

/**
 * The live event a dashboard call is about. Pages say which; a page from before
 * events had faculties doesn't, which is fine while the caller has only one.
 */
export async function managedRoom(ctx: Ctx, roomId?: Id<"metadata">): Promise<Doc<"metadata"> | null> {
  const actor = await getActor(ctx);
  if (!actor) return null;
  if (roomId) {
    const room = await ctx.db.get(roomId);
    return room?.active && canManageFaculty(actor, room.facultyId) ? room : null;
  }
  const mine = (await getLiveRooms(ctx)).filter((r) => canManageFaculty(actor, r.facultyId));
  return mine.length === 1 ? mine[0] : null;
}

/** As `managedRoom`, for changes: throws when there is none, or it's frozen. */
export async function requireManagedRoom(ctx: Ctx, roomId?: Id<"metadata">) {
  const actor = await requireActor(ctx);
  const room = await managedRoom(ctx, roomId);
  if (!room) throw new ConvexError(roomId ? NOT_YOURS : "Choose an event first.");
  if (room.frozen) throw new ConvexError(FROZEN);
  return { actor, room };
}

// Rooms created before this date were all shown in the archive whatever step
// they were left at (2023 at First preview, 2026-Rehersal at First vote, 2025).
// They stay public as they are, with no data change. Any later room is public
// only once it reaches the Result step.
export const LEGACY_PUBLISHED_BEFORE = Date.UTC(2026, 11, 23); // 23 Dec 2026

/** Results of this room are public: published (Result step), or an archived room from before the cut-off. */
export function isRoomPublic(
  room: Pick<Doc<"metadata">, "active" | "round" | "_creationTime">
): boolean {
  if (resultsOut(room.round)) return true;
  return !room.active && room._creationTime < LEGACY_PUBLISHED_BEFORE;
}

// Vote and rating totals (and who is winning) may only be shown once a room is
// public (see isRoomPublic), or to an admin.
export async function canSeeScores(
  ctx: Ctx,
  room: Doc<"metadata"> | null
): Promise<boolean> {
  if (!room) return false;
  if (isRoomPublic(room)) return true;
  return await canManage(ctx, room);
}

/** A room as the public may see it: without the fixed finalist list and kept scores, which are secret until announced. */
export function publicRoom(
  room: Doc<"metadata">
): Omit<Doc<"metadata">, "finalistIds" | "finalScores" | "frozen"> & { frozen: boolean } {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { finalistIds, finalScores, frozen, ...rest } = room;
  return { ...rest, frozen: !!frozen };
}

// Looks up a room by slug, falling back to its id for rooms created before slugs existed.
export async function findRoomBySlugOrId(
  ctx: Ctx,
  slugOrId: string
): Promise<Doc<"metadata"> | null> {
  const bySlug = await ctx.db
    .query("metadata")
    .withIndex("by_slug", (q) => q.eq("slug", slugOrId))
    .first();
  if (bySlug) return bySlug;
  const id = ctx.db.normalizeId("metadata", slugOrId);
  return id ? await ctx.db.get(id) : null;
}

/** Every live event (one per faculty), in the owner's faculty order */
export async function getLiveRooms(ctx: Ctx): Promise<Doc<"metadata">[]> {
  const rooms = await ctx.db
    .query("metadata")
    .withIndex("by_active", (q) => q.eq("active", true))
    .collect();
  if (rooms.length < 2) return rooms;
  const order = new Map((await ctx.db.query("faculties").collect()).map((f) => [f._id, f.order]));
  const at = (r: Doc<"metadata">) => (r.facultyId ? (order.get(r.facultyId) ?? Infinity) : Infinity);
  return rooms.sort((a, b) => at(a) - at(b) || a._creationTime - b._creationTime);
}

/** The live event asked for, or the first one when a page doesn't say. Never an archived one. */
export async function getActiveRoom(ctx: Ctx, roomId?: Id<"metadata">): Promise<Doc<"metadata"> | null> {
  if (!roomId) return (await getLiveRooms(ctx))[0] ?? null;
  const room = await ctx.db.get(roomId);
  return room?.active ? room : null;
}

/** The live event a judge code belongs to. Codes are unique across live events (secretKeys.ts). */
export async function findLiveJudgeKey(ctx: Ctx, rooms: Doc<"metadata">[], rawKey: string) {
  for (const room of rooms) {
    const record = await findJudgeKey(ctx, room._id, rawKey);
    if (record) return { room, record };
  }
  return null;
}

// Finds a judge code in the room. Codes are matched case-insensitively because some
// older codes were stored with capital letters and could never match the lowercased input.
export async function findJudgeKey(
  ctx: Ctx,
  roomId: Id<"metadata">,
  rawKey: string
): Promise<Doc<"specialSecretKeys"> | null> {
  const normalizedKey = normalizeKey(rawKey);
  if (!normalizedKey) return null;
  const exact = await ctx.db
    .query("specialSecretKeys")
    .withIndex("by_specialSecretKey_roomId", (q) =>
      q.eq("specialSecretKey", normalizedKey).eq("roomId", roomId)
    )
    .first();
  if (exact) return exact;
  const roomKeys = await ctx.db
    .query("specialSecretKeys")
    .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
    .collect();
  return (
    roomKeys.find(
      (k) => normalizeKey(k.specialSecretKey) === normalizedKey
    ) ?? null
  );
}

// The judges' shortlist (the finalists): the list fixed on the room when First
// vote closed, else (older rooms) top N per gender by student votes only.
// Ratings are left out so one judge's submission can't reorder the list while
// other judges are still rating. Ties are broken by id so the list is stable.
export async function getJudgeShortlist(ctx: Ctx, room: Doc<"metadata">) {
  const candidates = await ctx.db
    .query("candidates")
    .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
    .collect();
  const votes = await ctx.db
    .query("votes")
    .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
    .collect();
  return finalistsFor(candidates, votes, room);
}

/** A judge code in this room has been used, so the finalists and categories are locked. */
export async function judgingStarted(ctx: Ctx, roomId: Id<"metadata">): Promise<boolean> {
  const codes = await ctx.db
    .query("specialSecretKeys")
    .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
    .collect();
  return codes.some((c) => c.used);
}

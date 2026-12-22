import { QueryCtx, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { auth } from "./auth";
import { finalistsFor } from "./scoreCalculation";
import { resultsOut } from "./rounds";
import { normalizeKey } from "./rateLimit";

type Ctx = QueryCtx | MutationCtx;

// Returns the signed-in user's id if they are an admin, otherwise null.
export async function getAdminUserId(ctx: Ctx): Promise<Id<"users"> | null> {
  const userId = await auth.getUserId(ctx);
  if (!userId) return null;
  const user = await ctx.db.get(userId);
  return user?.role === "admin" ? userId : null;
}

// Throws unless the caller is a signed-in admin. Use at the top of every admin mutation.
export async function requireAdmin(ctx: Ctx): Promise<Id<"users">> {
  const adminId = await getAdminUserId(ctx);
  if (!adminId) {
    throw new Error("Only admins can do this.");
  }
  return adminId;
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
  return (await getAdminUserId(ctx)) !== null;
}

/** A room as the public may see it: without the fixed finalist list, which is secret until announced. */
export function publicRoom(room: Doc<"metadata">): Omit<Doc<"metadata">, "finalistIds"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { finalistIds, ...rest } = room;
  return rest;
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

export async function getActiveRoom(ctx: Ctx): Promise<Doc<"metadata"> | null> {
  return await ctx.db
    .query("metadata")
    .withIndex("by_active", (q) => q.eq("active", true))
    .first();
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

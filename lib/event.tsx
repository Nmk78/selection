"use client";

import { createContext, useContext, useMemo } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export { eventBase, facultyPath, type LiveEvent } from "./eventPath";

// Several events can be live, one per faculty. This says which one the parts of
// a page below it are about, so each part doesn't have to be told.
//   room  undefined: not said, the server takes the only (or first) live event
//         null: there is none, so nothing is asked
//   base  where the event's pages live: "" or "/f/fce"
type Ctx = { room?: Id<"metadata"> | null; base: string };
const EventContext = createContext<Ctx>({ base: "" });

export function EventProvider({ room, base = "", children }: { room?: Id<"metadata"> | null; base?: string; children: React.ReactNode }) {
  const value = useMemo(() => ({ room, base }), [room, base]);
  return <EventContext.Provider value={value}>{children}</EventContext.Provider>;
}

/** The arguments for a query about this event: useQuery(api.candidates.getAll, useRoomArg()) */
export function useRoomArg(): { room?: Id<"metadata"> } | "skip" {
  const { room } = useContext(EventContext);
  return room === null ? "skip" : room ? { room } : {};
}

/** For mutations */
export const useRoomId = () => useContext(EventContext).room ?? undefined;

export type EventRoom = NonNullable<FunctionReturnType<typeof api.metadata.getActive>>;

/** The event itself. undefined while loading, null when there is none. */
export function useEventRoom(): EventRoom | null | undefined {
  const arg = useRoomArg();
  const room = useQuery(api.metadata.getActive, arg);
  return arg === "skip" ? null : room;
}

export function useEventPaths() {
  const { base } = useContext(EventContext);
  return {
    home: base || "/",
    results: `${base}/results`,
    candidate: (slug: string) => (base ? `${base}/${slug}` : `/candidate/${slug}`),
  };
}

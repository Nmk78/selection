import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

// Used on the server and in the browser
export type LiveEvent = FunctionReturnType<typeof api.metadata.getLive>[number];

export const facultyPath = (slug: string) => `/f/${slug}`;
/** With one event live the site stays as it always was, without the faculty in its addresses */
export const eventBase = (event: LiveEvent | undefined, live: LiveEvent[]) =>
  event?.faculty && live.length > 1 ? facultyPath(event.faculty.slug) : "";

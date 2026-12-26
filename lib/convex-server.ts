// Server-side utility to fetch data from Convex
import { ConvexHttpClient } from "convex/browser";
import type { FunctionReturnType } from "convex/server";
import { eventBase } from "./eventPath";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export async function getCandidateBySlug(slug: string, room?: Id<"metadata">) {
  try {
    return await client.query(api.candidates.getBySlug, { slug, room });
  } catch (error) {
    console.error("Error fetching candidate:", error);
    return null;
  }
}

/** Every candidate in every live event, with the path of their page */
export async function getAllCandidates() {
  try {
    const live = await client.query(api.metadata.getLive, {});
    const lists = await Promise.all(live.map((r) => client.query(api.candidates.getAll, { room: r._id })));
    return lists.flatMap((list, i) =>
      list.map((c) => ({ path: `${eventBase(live[i], live) || "/candidate"}/${c.slug}` }))
    );
  } catch (error) {
    console.error("Error fetching candidates:", error);
    return [];
  }
}

export async function getArchivedCandidateBySlug(slug: string, metadataSlug: string) {
  try {
    const result = await client.query(api.archive.getArchivedCandidateBySlug, { 
      slug, 
      metadataSlug 
    });
    return result?.success ? result.data : null;
  } catch (error) {
    console.error("Error fetching archived candidate:", error);
    return null;
  }
}


// First data for the public pages, sent inside the page so visitors see content
// at once instead of grey boxes. Vercel keeps the finished page close to visitors
// and remakes it in the background (`revalidate` in the pages); the browser's
// live queries take over once connected.
const WAIT_MS = 8_000;

// If the backend can't be read while a page is remade, this throws, so Vercel
// keeps serving the last good copy. During a build there is no older copy: the
// page is made without data and loads it in the browser instead.
async function preload<T>(load: () => Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Convex took too long")), WAIT_MS);
  });
  try {
    return await Promise.race([load(), tooSlow]);
  } catch (error) {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw error;
    console.error("Page built without its first data:", error);
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

type Several = {
  live?: FunctionReturnType<typeof api.metadata.getLive>;
  /** Only when several events are live */
  overview?: FunctionReturnType<typeof api.faculties.overview>;
  /** Each live event's candidates, by event id */
  lists?: Record<string, FunctionReturnType<typeof api.candidates.getAll>>;
};

// The event a page is about: the faculty's, or without one the only live event.
// `none`: there isn't one, or the page shows a section per faculty instead.
async function whichEvent(facultyId?: Id<"faculties">) {
  const live = await preload(() => client.query(api.metadata.getLive, {}));
  if (!facultyId && live && live.length > 1) {
    return { live, overview: await preload(() => client.query(api.faculties.overview, {})), none: true as const };
  }
  const room = facultyId ? live?.find((r) => r.faculty?._id === facultyId)?._id : live?.[0]?._id;
  return room ? { live, arg: { room }, none: false as const } : { live, none: true as const };
}

/** The faculty at /f/<slug>, also by an address it had before */
export const getFaculty = (slug: string) => client.query(api.faculties.bySlug, { slug });

/** A candidate of the faculty's live event, for /f/<faculty>/<slug> */
export async function getFacultyCandidate(faculty: string, slug: string) {
  const found = await getFaculty(faculty);
  const event = found && (await client.query(api.metadata.getLive, {})).find((r) => r.faculty?._id === found._id);
  const candidate = event && (await getCandidateBySlug(slug, event._id));
  return candidate ? { faculty: found, candidate } : null;
}

export type HomeInitial = Several & {
  /** Orders the photo strip the same way on the server and in the browser */
  seed: number;
  room?: FunctionReturnType<typeof api.metadata.getActive>;
  candidates?: FunctionReturnType<typeof api.candidates.getAll>;
  images?: FunctionReturnType<typeof api.candidates.getAllImages>;
  finalistIds?: FunctionReturnType<typeof api.candidates.getFinalistIds>;
  mixes?: FunctionReturnType<typeof api.cheers.roomBreakdown>;
  /** The winners; every place is null until the results are out */
  top?: FunctionReturnType<typeof api.candidates.getTopCandidates>;
};

export async function getHomeInitial(facultyId?: Id<"faculties">): Promise<HomeInitial> {
  const seed = Math.floor(Math.random() * 2 ** 32);
  const { live, overview, arg, none } = await whichEvent(facultyId);
  if (overview) {
    const found = await Promise.all(overview.map(({ room }) => preload(() => client.query(api.candidates.getAll, { room: room._id }))));
    const lists = Object.fromEntries(overview.flatMap(({ room }, i) => (found[i] ? [[room._id, found[i]]] : [])));
    return { seed, live, overview, lists, room: null };
  }
  if (none) return { seed, live, room: null };
  const [room, candidates, images, finalistIds, mixes, top] = await Promise.all([
    preload(() => client.query(api.metadata.getActive, arg)),
    preload(() => client.query(api.candidates.getAll, arg)),
    preload(() => client.query(api.candidates.getAllImages, arg)),
    preload(() => client.query(api.candidates.getFinalistIds, arg)),
    preload(() => client.query(api.cheers.roomBreakdown, arg)),
    preload(() => client.query(api.candidates.getTopCandidates, arg)),
  ]);
  return { seed, live, room, candidates, images, finalistIds, mixes, top };
}

export type ResultsInitial = Several & {
  room?: FunctionReturnType<typeof api.metadata.getActive>;
  top?: FunctionReturnType<typeof api.candidates.getTopCandidates>;
};

export async function getResultsInitial(facultyId?: Id<"faculties">): Promise<ResultsInitial> {
  const { live, overview, arg, none } = await whichEvent(facultyId);
  if (none) return { live, overview, room: null };
  const [room, top] = await Promise.all([
    preload(() => client.query(api.metadata.getActive, arg)),
    preload(() => client.query(api.candidates.getTopCandidates, arg)),
  ]);
  return { live, room, top };
}

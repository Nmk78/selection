// Server-side utility to fetch data from Convex
import { ConvexHttpClient } from "convex/browser";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export async function getCandidateBySlug(slug: string) {
  try {
    return await client.query(api.candidates.getBySlug, { slug });
  } catch (error) {
    console.error("Error fetching candidate:", error);
    return null;
  }
}

export async function getAllCandidates() {
  try {
    return await client.query(api.candidates.getAll, {});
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

export type HomeInitial = {
  /** Orders the photo strip the same way on the server and in the browser */
  seed: number;
  room?: FunctionReturnType<typeof api.metadata.getActive>;
  candidates?: FunctionReturnType<typeof api.candidates.getAll>;
  images?: FunctionReturnType<typeof api.candidates.getAllImages>;
  finalistIds?: FunctionReturnType<typeof api.candidates.getFinalistIds>;
  mixes?: FunctionReturnType<typeof api.cheers.roomBreakdown>;
};

export async function getHomeInitial(): Promise<HomeInitial> {
  const [room, candidates, images, finalistIds, mixes] = await Promise.all([
    preload(() => client.query(api.metadata.getActive, {})),
    preload(() => client.query(api.candidates.getAll, {})),
    preload(() => client.query(api.candidates.getAllImages, {})),
    preload(() => client.query(api.candidates.getFinalistIds, {})),
    preload(() => client.query(api.cheers.roomBreakdown, {})),
  ]);
  return { seed: Math.floor(Math.random() * 2 ** 32), room, candidates, images, finalistIds, mixes };
}

export type ResultsInitial = {
  room?: FunctionReturnType<typeof api.metadata.getActive>;
  top?: FunctionReturnType<typeof api.candidates.getTopCandidates>;
};

export async function getResultsInitial(): Promise<ResultsInitial> {
  const [room, top] = await Promise.all([
    preload(() => client.query(api.metadata.getActive, {})),
    preload(() => client.query(api.candidates.getTopCandidates, {})),
  ]);
  return { room, top };
}

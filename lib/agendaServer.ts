"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { ConvexHttpClient } from "convex/browser";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { setAgendaScope } from "./agenda";
import type { Live } from "./agendaShare";
import { useRoomArg } from "./event";

// The shared agenda, as fresh as this device can get it. Convex's live connection
// is instant, but on a hall's weak internet it can die without either side noticing
// for up to a minute. So a plain request also asks every couple of seconds, and
// whichever answer is newer counts.

const EVERY = 2000;
const GIVE_UP = 6000;
// The candidates and finalists change rarely: asked for at the start, then every 8th time
const PEOPLE_EVERY = 8;

type Shared = { plan: string; live: Live };
type People = {
  list: FunctionReturnType<typeof api.candidates.getAll>;
  finalists: FunctionReturnType<typeof api.candidates.getFinalistIds>;
};
type Store = {
  people: (People & { heard: number }) | null;
  asked: Shared | null; /** The newest change of ours the server has answered */ sentAt: number;
  /** Whether the server answered the last times it was asked */
  heard: boolean;
};

/** The event whose board this is; asked for by name when several are live */
let room: Id<"metadata"> | undefined;
let store: Store = { people: null, asked: null, sentAt: 0, heard: true };
const listeners = new Set<() => void>();
const empty: Store = store;
function setStore(change: Partial<Store>) {
  store = { ...store, ...change };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const noteSent = (at: number, of?: Id<"metadata">) => of === room && at > store.sentAt && setStore({ sentAt: at });

/** Switches everything about the agenda to this event. Call before the parts that read it are made. */
export function enterAgenda(next?: Id<"metadata">) {
  if (next === room) return;
  room = next;
  setAgendaScope(next);
  store = empty;
}

/** For tests: forget everything heard so far */
export const forgetServer = () => setStore({ people: null, asked: null, sentAt: 0, heard: true });

export const plainClient = () => new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

const inTime = <T,>(work: Promise<T>) =>
  Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error("too slow")), GIVE_UP))]);

/** undefined: not known yet. null: nothing shared yet. */
export function useServerAgenda(): { plan: string | null | undefined; live: Live | null | undefined; sentAt: number } {
  const plan = useQuery(api.agenda.plan, useRoomArg());
  const live = useQuery(api.agenda.live, useRoomArg());
  const { asked, sentAt } = useSyncExternalStore(subscribe, () => store, () => empty);
  if (asked && (!live || typeof plan !== "string" || asked.live.at > live.at)) return { ...asked, sentAt };
  return { plan, live, sentAt };
}

/** The live event's candidates and finalists: whichever answer was heard last */
export function useServerPeople(): People | undefined {
  const list = useQuery(api.candidates.getAll, useRoomArg());
  const finalists = useQuery(api.candidates.getFinalistIds, useRoomArg());
  const { people } = useSyncExternalStore(subscribe, () => store, () => empty);
  const heard = useRef({ list, finalists, at: 0 });
  if (heard.current.list !== list || heard.current.finalists !== finalists) heard.current = { list, finalists, at: Date.now() };
  const direct = useSame(list, finalists);
  return people && (!direct || people.heard > heard.current.at) ? people : direct;
}
// One object per pair, so what's made from it isn't made again on every render
function useSame(list?: People["list"], finalists?: People["finalists"]): People | undefined {
  const last = useRef<People | undefined>(undefined);
  if (!list || !finalists) return undefined;
  if (last.current?.list !== list || last.current.finalists !== finalists) last.current = { list, finalists };
  return last.current;
}

/** false once the server hasn't answered several times in a row */
export const useHeardLately = () => useSyncExternalStore(subscribe, () => store.heard, () => true);

/** Keeps asking while the page is in view. Once per page; phones are left to the live connection. */
export function useAskServer(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let turn = 0;
    let missed = 0;
    const client = plainClient();
    const arg = room ? { room } : {};
    const ask = async () => {
      try {
        if (document.visibilityState === "visible") {
          const live = await inTime(client.query(api.agenda.live, arg));
          if (stop) return;
          missed = 0;
          if (!store.heard) setStore({ heard: true });
          if (live && (live.at !== store.asked?.live.at || live.tag !== store.asked.live.tag)) {
            const plan = await inTime(client.query(api.agenda.plan, arg));
            if (plan && !stop) setStore({ asked: { plan, live } });
          }
          if (turn++ % PEOPLE_EVERY === 0) {
            const heard = Date.now();
            const [list, finalists] = await inTime(Promise.all([client.query(api.candidates.getAll, arg), client.query(api.candidates.getFinalistIds, arg)]));
            const now = { list: [...list].sort((a, b) => a._creationTime - b._creationTime), finalists };
            // The same answer again isn't news
            const old = store.people && JSON.stringify([store.people.list, store.people.finalists]);
            if (!stop && old !== JSON.stringify([now.list, now.finalists])) setStore({ people: { ...now, heard } });
          }
        }
      } catch {
        // No internet right now; what's on screen stays
        if (++missed >= 3 && store.heard && !stop) setStore({ heard: false });
      }
      if (!stop) timer = setTimeout(ask, EVERY);
    };
    void ask();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [on]);
}

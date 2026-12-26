"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getImageProps } from "next/image";
import { useServerPeople } from "@/lib/agendaServer";
import { type Item, scoped } from "@/lib/agenda";

export type AgendaCandidate = {
  _id: string;
  name: string;
  major: string;
  gender: "male" | "female";
  profileImage: string;
  /** Every photo on the website, the profile photo first */
  photos?: string[];
  /** Place among the men or women, in the order they were added to the website */
  place: number;
  /** Their KS / QS number, once an admin has set it */
  number?: number;
};
type Kept = { list: AgendaCandidate[]; finalists: string[] };

const KEY = "pu_agenda_candidates";

// The live event's candidates and finalists. The last answer is kept in this
// browser, so the selection rounds still work if the hall's internet drops.
export function useAgendaCandidates(): Kept | undefined {
  const server = useServerPeople();
  const [kept, setKept] = useState<Kept>();
  useEffect(() => {
    try {
      const k = JSON.parse(localStorage.getItem(scoped(KEY)) ?? "null");
      if (Array.isArray(k?.list) && Array.isArray(k?.finalists)) setKept(k);
    } catch {}
  }, []);
  const fresh = useMemo((): Kept | undefined => {
    if (!server) return undefined;
    const { list: live, finalists } = server;
    const count = { male: 0, female: 0 };
    const list = [...live]
      .sort((a, b) => a._creationTime - b._creationTime)
      .map(({ _id, name, major, gender, profileImage, carouselImages, number }) => ({
        _id, name, major, gender, profileImage, number,
        photos: [...new Set([profileImage, ...carouselImages])].filter(Boolean),
        place: ++count[gender],
      }));
    return { list, finalists };
  }, [server]);
  useEffect(() => {
    try {
      if (fresh?.list.length) localStorage.setItem(scoped(KEY), JSON.stringify(fresh));
    } catch {}
  }, [fresh]);
  return fresh ?? kept;
}

/** "KS003" (King Selection) or "QS003" (Queen Selection); empty while there is no number yet */
export const codeOf = (c: Pick<AgendaCandidate, "gender" | "number">) =>
  c.number === undefined ? "" : `${c.gender === "male" ? "KS" : "QS"}${String(c.number).padStart(3, "0")}`;

/**
 * KS001, QS001, KS002, QS002… and so on. Those without a number yet come after, in
 * the same way, by the order they were added.
 */
const inOrder = (x: AgendaCandidate, y: AgendaCandidate) =>
  Number(x.number === undefined) - Number(y.number === undefined) ||
  (x.number ?? x.place) - (y.number ?? y.place) ||
  Number(x.gender === "female") - Number(y.gender === "female") ||
  x.place - y.place;

/** Who a selection round shows, in order (or as picked) */
export function peopleOf(item: Item, data?: Kept): AgendaCandidate[] {
  if (!data || item.middle !== "candidates") return [];
  if (item.group === "picked") {
    return item.picked.map((id) => data.list.find((c) => c._id === id)).filter((c): c is AgendaCandidate => Boolean(c));
  }
  return data.list
    .filter((c) => (item.group === "all" ? true : item.group === "finalists" ? data.finalists.includes(c._id) : c.gender === item.group))
    .sort(inOrder);
}

const photosOf = (c: AgendaCandidate) => (c.photos?.length ? c.photos : [c.profileImage]);
/** How many photos a screen of this size loads */
export const countPhotos = (list?: AgendaCandidate[]) => (list ?? []).reduce((n, c) => n + (isLarge() ? photosOf(c).length : 1), 0);

/** A laptop or projector, not a phone */
export const isLarge = () => typeof window === "undefined" || Math.max(window.innerWidth, window.innerHeight) > 1000;

// Up to 1200 px wide for a projector or laptop, 640 for a phone
const sourceOf = (photo: string, large: boolean) =>
  getImageProps({ src: photo, alt: "", width: large ? 1200 : 320, height: large ? 1600 : 427 }).props.src;

// Downloads every candidate photo as soon as the big screen opens, and keeps the
// files in this browser: showing one never waits for the internet, even after a
// reload. Gives each candidate's photos that are here, in order; everyone's first
// photo is fetched before anyone's second, and phones get only the first. A photo that's here stays, whatever else
// changes; failed ones are tried again, from the original file if need be.
export function usePhotos(list?: AgendaCandidate[]): Record<string, string[]> {
  const [urls, setUrls] = useState<Record<string, string>>({}); // by source
  const have = useRef(new Map<string, string>());
  const large = isLarge();
  const all = useMemo(() => {
    const deck = (list ?? []).map((c) => photosOf(c).slice(0, large ? undefined : 1));
    const rounds = Math.max(0, ...deck.map((d) => d.length));
    return Array.from({ length: rounds }, (_, n) => deck.flatMap((d) => d[n] ?? [])).flat();
  }, [list, large]);
  const wanted = all.map((photo) => `${sourceOf(photo, large)} ${photo}`).join("\n");

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let left = [...new Set(wanted.split("\n"))].map((l) => l.split(" ") as [string, string]).filter(([src]) => !have.current.has(src));
    let tries = 0;

    const show = async (url: string) => {
      const img = new Image();
      img.src = url;
      await img.decode();
    };
    const get = async (src: string) => {
      const cache = await caches.open("pu-agenda-photos").catch(() => null);
      const hit = await cache?.match(src);
      const res = hit ?? (await fetch(src));
      if (!res.ok) throw new Error(String(res.status));
      if (!hit) await cache?.put(src, res.clone()).catch(() => {});
      const url = URL.createObjectURL(await res.blob());
      await show(url);
      return url;
    };
    const round = async () => {
      const queue = left;
      left = [];
      tries++;
      // A few at a time, which is kinder to a slow connection
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let next = queue.shift(); next && live; next = queue.shift()) {
            const [src, original] = next;
            try {
              const url = await get(src).catch(async (e) => {
                if (tries < 2) throw e;
                await show(original);
                return original;
              });
              have.current.set(src, url);
              if (live) setUrls(Object.fromEntries(have.current));
            } catch {
              left.push(next);
            }
          }
        })
      );
      if (live && left.length) timer = setTimeout(round, 3000);
    };
    void round();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [wanted]);

  useEffect(() => {
    const kept = have.current;
    return () => {
      kept.forEach((u) => u.startsWith("blob:") && URL.revokeObjectURL(u));
      kept.clear();
    };
  }, []);

  return useMemo(() => {
    const byId: Record<string, string[]> = {};
    list?.forEach((c) => {
      byId[c._id] = photosOf(c).flatMap((photo) => urls[sourceOf(photo, large)] ?? []);
    });
    return byId;
  }, [list, urls, large]);
}

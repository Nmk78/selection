"use client";

import { useEffect, useMemo, useState } from "react";
import { getImageProps } from "next/image";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Agenda, Item } from "@/lib/agenda";

export type AgendaCandidate = {
  _id: string;
  name: string;
  major: string;
  gender: "male" | "female";
  profileImage: string;
  /** Place among the men or women, in the order they were added to the website */
  place: number;
};
type Kept = { list: AgendaCandidate[]; finalists: string[] };

const KEY = "pu_agenda_candidates";

// The live event's candidates and finalists. The last answer is kept in this
// browser, so the selection rounds still work if the hall's internet drops.
export function useAgendaCandidates(): Kept | undefined {
  const live = useQuery(api.candidates.getAll);
  const finalists = useQuery(api.candidates.getFinalistIds);
  const [kept, setKept] = useState<Kept>();
  useEffect(() => {
    try {
      const k = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (Array.isArray(k?.list) && Array.isArray(k?.finalists)) setKept(k);
    } catch {}
  }, []);
  const fresh = useMemo((): Kept | undefined => {
    if (!live || !finalists) return undefined;
    const count = { male: 0, female: 0 };
    const list = [...live]
      .sort((a, b) => a._creationTime - b._creationTime)
      .map(({ _id, name, major, gender, profileImage }) => ({ _id, name, major, gender, profileImage, place: ++count[gender] }));
    return { list, finalists };
  }, [live, finalists]);
  useEffect(() => {
    try {
      if (fresh?.list.length) localStorage.setItem(KEY, JSON.stringify(fresh));
    } catch {}
  }, [fresh]);
  return fresh ?? kept;
}

export const numberOf = (a: Agenda, c: AgendaCandidate) => a.numbers[c._id] ?? c.place;
/** KS = King Selection, QS = Queen Selection */
export const codeOf = (a: Agenda, c: AgendaCandidate) => `${c.gender === "male" ? "KS" : "QS"} ${numberOf(a, c)}`;

/** Who a selection round shows, in order: KS 1, KS 2… then QS 1, QS 2… (or as picked) */
export function peopleOf(a: Agenda, item: Item, data?: Kept): AgendaCandidate[] {
  if (!data || item.middle !== "candidates") return [];
  if (item.group === "picked") {
    return item.picked.map((id) => data.list.find((c) => c._id === id)).filter((c): c is AgendaCandidate => Boolean(c));
  }
  return data.list
    .filter((c) => (item.group === "all" ? true : item.group === "finalists" ? data.finalists.includes(c._id) : c.gender === item.group))
    .sort((x, y) => (x.gender === y.gender ? numberOf(a, x) - numberOf(a, y) : x.gender === "male" ? -1 : 1));
}

// Up to 1200 px wide for a projector or laptop, 640 for a phone
const sourceOf = (c: AgendaCandidate, large: boolean) =>
  getImageProps({ src: c.profileImage, alt: "", width: large ? 1200 : 320, height: large ? 1600 : 427 }).props.src;

// Downloads every candidate photo as soon as the big screen opens, and keeps the
// files in this browser: showing one never waits for the internet, even after a
// reload. Gives an address per candidate; the ones that failed are tried again.
export function usePhotos(list?: AgendaCandidate[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const large = typeof window === "undefined" || Math.max(window.innerWidth, window.innerHeight) > 1000;
  const wanted = list?.map((c) => `${c._id} ${sourceOf(c, large)}`).join("\n") ?? "";
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const made: string[] = [];
    let left = wanted.split("\n").map((l) => l.split(" ") as [string, string]);

    const get = async (src: string) => {
      const cache = await caches.open("pu-agenda-photos").catch(() => null);
      const hit = await cache?.match(src);
      const res = hit ?? (await fetch(src));
      if (!res.ok) throw new Error(String(res.status));
      if (!hit) await cache?.put(src, res.clone()).catch(() => {});
      const url = URL.createObjectURL(await res.blob());
      made.push(url);
      return url;
    };
    const round = async () => {
      const queue = left;
      left = [];
      // A few at a time, which is kinder to a slow connection
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let next = queue.shift(); next && live; next = queue.shift()) {
            const [id, src] = next;
            try {
              const url = await get(src);
              const img = new Image();
              img.src = url;
              await img.decode();
              if (live) setUrls((u) => ({ ...u, [id]: url }));
            } catch {
              left.push(next);
            }
          }
        })
      );
      if (live && left.length) timer = setTimeout(round, 4000);
    };
    void round();
    return () => {
      live = false;
      clearTimeout(timer);
      made.forEach((u) => URL.revokeObjectURL(u));
      setUrls({});
    };
  }, [wanted]);
  return urls;
}

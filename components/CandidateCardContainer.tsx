"use client";

import { useMemo } from "react";
import { Crown, Users } from "lucide-react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { useEventPaths, useEventRoom, useRoomArg } from "@/lib/event";
import { useRouter } from "@/i18n/routing";
import CandidateCard from "./CandidateCard";
import EmptyState from "./site/EmptyState";
import type { HomeInitial } from "@/lib/convex-server";
import { resultsOut } from "@/convex/rounds";
import { cn } from "@/lib/utils";

const PLACES = ["king", "queen", "prince", "princess"] as const;

export type Filter = "all" | "male" | "female";

// Small stable hash so "All" mixes the genders in the same order every visit
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** All / male / female, with how many there are of each */
export function GenderFilter({ value, onChange, count }: { value: Filter; onChange: (v: Filter) => void; count?: (f: Filter) => number }) {
  const tHome = useTranslations("home");
  const options: { key: Filter; label: string }[] = [
    { key: "all", label: tHome("filterAll") },
    { key: "male", label: tHome("filterMale") },
    { key: "female", label: tHome("filterFemale") },
  ];
  return (
    <label
      className={cn(
        "relative inline-flex h-11 items-center gap-2 rounded-xl border bg-gradient-to-r pl-4 pr-3 shadow-sm",
        value === "female"
          ? "border-candidate-female-200/70 from-candidate-female-50 to-candidate-male-50/60"
          : "border-candidate-male-200/70 from-candidate-male-50 to-candidate-female-50/60"
      )}
    >
      {value === "all" ? (
        <Users className="h-4 w-4 text-candidate-male-600" aria-hidden />
      ) : (
        <Crown className={cn("h-4 w-4", value === "male" ? "text-candidate-male-600" : "text-candidate-female-500")} aria-hidden />
      )}
      <span className="sr-only">Filter</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Filter)}
        className="cursor-pointer appearance-none bg-transparent py-1 pr-7 text-sm font-semibold text-candidate-male-700 outline-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%232563eb' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3E%3C/svg%3E")`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "right 0 center",
          backgroundSize: "1.25em 1.25em",
        }}
      >
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
            {count ? ` (${count(o.key)})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

// The production gallery: the filter pill on the right, then the cards rising in
// one after another (again whenever the filter changes). The rise is plain CSS, so
// cards that come with the page show before its JavaScript has loaded.
export default function CandidateGallery({ filter = "all", initial }: { filter?: string; initial?: HomeInitial }) {
  const tHome = useTranslations("home");
  const router = useRouter();
  const { home } = useEventPaths();
  const all = useQuery(api.candidates.getAll, useRoomArg()) ?? initial?.candidates;
  const finalistIds = useQuery(api.candidates.getFinalistIds, useRoomArg()) ?? initial?.finalistIds;
  const roomLive = useEventRoom();
  const room = roomLive === undefined ? initial?.room : roomLive;
  const mixes = useQuery(api.cheers.roomBreakdown, useRoomArg()) ?? initial?.mixes;
  const active: Filter = filter === "male" || filter === "female" ? filter : "all";

  // King, Queen, Prince and Princess: named and put first, only once the results are out
  const tr = useTranslations("results");
  const arg = useRoomArg();
  const out = resultsOut(room?.round);
  const topLive = useQuery(api.candidates.getTopCandidates, out ? arg : "skip");
  const top = out ? (topLive ?? initial?.top) : undefined;
  const places = useMemo(() => new Map(PLACES.flatMap((p, i) => (top?.[p] ? [[top[p]._id as string, i] as const] : []))), [top]);

  const ordered = useMemo(() => {
    const at = (id: string) => places.get(id) ?? PLACES.length;
    return [...(all ?? [])].sort((a, b) => at(a._id) - at(b._id) || hash(a._id) - hash(b._id));
  }, [all, places]);
  const shown = active === "all" ? ordered : ordered.filter((c) => c.gender === active);
  // Only once an admin has chosen to show it (Overview); until then everyone looks the same
  const showFinalists = Boolean(room?.finalistsShown) && !!finalistIds && finalistIds.length > 0 && finalistIds.length < ordered.length;
  const count = (f: Filter) => (f === "all" ? ordered.length : ordered.filter((c) => c.gender === f).length);

  return (
    <section className="px-4 pb-16 pt-6 sm:px-6 md:px-8">
      <div className="mb-8 flex justify-end">
        <GenderFilter value={active} count={all ? count : undefined} onChange={(v) => router.push(v === "all" ? home : `${home}?filter=${v}`, { scroll: false })} />
      </div>

      {all === undefined ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-gradient-to-br from-candidate-male-50 to-candidate-female-50" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState title={tHome("noCandidates")} description={tHome("noCandidatesDesc")} />
      ) : (
        <div
          key={active}
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3 xl:grid-cols-4"
        >
          {shown.map((c, i) => (
            <div
              key={c._id}
              className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-6 motion-safe:fill-mode-backwards motion-safe:duration-300 motion-safe:ease-out"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <CandidateCard
                candidate={c}
                title={places.has(c._id) ? tr(PLACES[places.get(c._id)!]) : undefined}
                isFinalist={showFinalists && !places.has(c._id) && (finalistIds?.includes(c._id) ?? false)}
                mix={mixes?.[c._id]}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

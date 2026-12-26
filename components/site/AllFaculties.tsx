"use client";

import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useQueries, useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { LiveDot, PUBLIC, STATES } from "@/app/HomeContent";
import CandidateCard, { type CardMix } from "@/components/CandidateCard";
import { type Filter, GenderFilter, hash } from "@/components/CandidateCardContainer";
import CarouselComponent from "@/components/Carousel";
import FacultyDoors from "@/components/site/FacultyDoors";
import EmptyState from "@/components/site/EmptyState";
import PastYears from "@/components/site/PastYears";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { type StoredRound, normalizeRound, resultsOut } from "@/convex/rounds";
import { Link } from "@/i18n/routing";
import type { HomeInitial } from "@/lib/convex-server";
import { EventProvider, facultyPath } from "@/lib/event";
import { cn } from "@/lib/utils";

// One man and one woman: the King and Queen once they are known
const doorPhotos = (list: Doc<"candidates">[]) =>
  (["male", "female"] as const).flatMap((g) => list.find((c) => c.gender === g && c.profileImage)?.profileImage ?? []);

// The home page while several faculties have a live event: the usual page,
// shared. One photo strip, one band with a line for each faculty, and every
// candidate below. A single live event keeps the page in app/HomeContent.tsx.
export default function AllFaculties({ initial }: { initial?: HomeInitial }) {
  const t = useTranslations("home");
  const tr = useTranslations("results");
  const my = useLocale() === "my";
  const sections = useQuery(api.faculties.overview) ?? initial?.overview;
  const [faculty, setFaculty] = useState<string>();
  const [gender, setGender] = useState<Filter>("all");

  // Three live questions per event: its candidates, their reactions, and the
  // finalists where an admin chose to show them
  const ids = sections?.map((s) => `${s.room._id}${s.room.finalistsShown ? "*" : ""}`).join() ?? "";
  const asked = useMemo(
    () =>
      Object.fromEntries(
        (sections ?? []).flatMap(({ room }) => [
          [`c${room._id}`, { query: api.candidates.getAll, args: { room: room._id } }],
          [`m${room._id}`, { query: api.cheers.roomBreakdown, args: { room: room._id } }],
          ...(room.finalistsShown ? [[`f${room._id}`, { query: api.candidates.getFinalistIds, args: { room: room._id } }]] : []),
        ])
      ),
    // Asked again only when the events themselves change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids]
  );
  const answers = useQueries(asked);
  const answer = <T,>(key: string) => (answers[key] instanceof Error ? undefined : (answers[key] as T | undefined));

  const events = sections?.map((s) => {
    const id = s.room._id;
    const candidates = answer<Doc<"candidates">[]>(`c${id}`) ?? initial?.lists?.[id];
    const place = (c: { slug: string }) => s.winners.findIndex((w) => w.slug === c.slug);
    // Winners first, then everyone in an order that stays the same and says nothing about the vote
    const list = [...(candidates ?? [])].sort((a, b) => (place(a) + 1 || 9) - (place(b) + 1 || 9) || hash(a._id) - hash(b._id));
    const finalists = answer<string[]>(`f${id}`) ?? [];
    return {
      ...s,
      loading: candidates === undefined,
      list,
      base: facultyPath(s.faculty.slug),
      mixes: answer<Record<string, CardMix>>(`m${id}`),
      titleOf: (c: { slug: string }) => (place(c) < 0 ? undefined : tr(s.winners[place(c)].place)),
      isFinalist: (c: { _id: string }) => finalists.length < list.length && finalists.includes(c._id),
    };
  });

  // Straight to the winners once they are out
  const hrefOf = (e: { base: string; room: { round?: StoredRound } }) => (resultsOut(e.room.round) ? `${e.base}/results` : e.base);

  const photos = events?.flatMap((e) => e.list.map((c) => c.profileImage)).filter(Boolean);
  const loading = !events || events.some((e) => e.loading);
  // The chosen faculty's event may have ended while the page was open
  const only = events?.some((e) => e.faculty._id === faculty) ? faculty : undefined;
  const inFaculty = (events ?? []).filter((e) => !only || e.faculty._id === only).flatMap((e) => e.list.map((c) => ({ e, c })));
  const shown = inFaculty.filter(({ c }) => gender === "all" || c.gender === gender);

  return (
    <div className="mx-auto w-full max-w-7xl lg:px-4">
      <h1 className="sr-only">{t("title")}</h1>
      {!loading && (
        <FacultyDoors
          doors={events.map((e) => ({
            id: e.room._id,
            name: (my && e.faculty.nameMy) || e.faculty.name,
            round: e.room.round,
            href: hrefOf(e),
            photos: doorPhotos(e.list),
          }))}
        />
      )}
      <div className="overflow-hidden shadow-sm md:mt-3 md:rounded-2xl">
        {/* room null: the strip shows the photos it's given and asks for nothing */}
        <EventProvider room={null}>
          <CarouselComponent initial={loading ? undefined : photos} seed={initial?.seed} />
        </EventProvider>
        <nav aria-label={t("faculties.choose")} className="bg-gradient-to-r from-candidate-male-700 via-candidate-female-700 to-candidate-male-700 px-5 py-3 text-white md:px-10 md:py-5 lg:px-12">
          <ul className={cn("divide-y divide-white/20 md:grid md:gap-x-12 md:divide-y-0", (events?.length ?? 2) > 2 ? "md:grid-cols-2 lg:grid-cols-3" : "md:grid-cols-2")}>
            {events?.map((e) => {
              const state = PUBLIC[normalizeRound(e.room.round)];
              const { icon: Icon, live, label } = STATES[state];
              return (
                <li key={e.room._id}>
                  <Link
                    href={hrefOf(e)}
                    prefetch
                    className="group flex min-h-16 items-center gap-4 rounded-lg py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span className="min-w-0 flex-1">
                      <span className={cn("block font-semibold", my ? "text-lg leading-relaxed md:text-2xl md:leading-relaxed" : "text-lg leading-snug md:text-2xl md:tracking-tight")}>
                        {(my && e.faculty.nameMy) || e.faculty.name}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2 text-sm font-medium text-white/90">
                        {live ? <LiveDot /> : Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden />}
                        {t(live ? "statusVoting" : label)}
                      </span>
                    </span>
                    <ArrowRight className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <section className="px-4 pb-16 pt-6 sm:px-6 md:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label={t("faculties.choose")} className="-mx-1 flex max-w-full gap-2 overflow-x-auto p-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[{ _id: undefined, short: t("filterAll"), name: undefined }, ...(events ?? []).map((e) => e.faculty)].map((f) => (
              <button
                key={f._id ?? "all"}
                type="button"
                title={f.name}
                aria-pressed={only === f._id}
                onClick={() => setFaculty(f._id)}
                className={cn(
                  "h-11 shrink-0 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candidate-male-500",
                  only === f._id ? "bg-candidate-male-700 text-white" : "bg-candidate-male-50 text-candidate-male-700 hover:bg-candidate-male-100"
                )}
              >
                {f.short}
              </button>
            ))}
          </div>
          <GenderFilter
            value={gender}
            onChange={setGender}
            count={loading ? undefined : (f) => inFaculty.filter(({ c }) => f === "all" || c.gender === f).length}
          />
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-gradient-to-br from-candidate-male-50 to-candidate-female-50" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState title={t("noCandidates")} description={t("noCandidatesDesc")} />
        ) : (
          <div key={`${only}-${gender}`} className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map(({ e, c }, i) => (
              <div
                key={c._id}
                className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-6 motion-safe:fill-mode-backwards motion-safe:duration-300 motion-safe:ease-out"
                style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}
              >
                <EventProvider room={e.room._id} base={e.base}>
                  <CandidateCard candidate={c} mix={e.mixes?.[c._id]} isFinalist={e.isFinalist(c)} title={e.titleOf(c)} faculty={only ? undefined : e.faculty.short} />
                </EventProvider>
              </div>
            ))}
          </div>
        )}
      </section>
      <PastYears />
    </div>
  );
}

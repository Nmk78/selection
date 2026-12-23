"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CalendarClock, Crown, Hourglass, Trophy } from "lucide-react";
import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { Link } from "@/i18n/routing";
import CarouselComponent from "@/components/Carousel";
import CandidateGallery from "@/components/CandidateCardContainer";
import type { HomeInitial } from "@/lib/convex-server";
import { cn } from "@/lib/utils";
import { ROUNDS, Round, normalizeRound } from "@/convex/rounds";

// What the public sees. The judging round is never announced: secondPreview,
// second and secondVotingClosed all show as "finalists".
type HeroState = "none" | "preview" | "first" | "counting" | "finalists" | "result";

const PUBLIC: Record<Round, HeroState> = {
  preview: "preview",
  first: "first",
  firstVotingClosed: "counting",
  secondPreview: "finalists",
  second: "finalists",
  secondVotingClosed: "finalists",
  result: "result",
};

// Keys are under `home.hero`, except the few reused from the old banner
const STATES: Record<
  HeroState,
  { live?: boolean; icon?: typeof Crown; label: string; title: string; desc: string; action?: { label: string; href: string }; at: number }
> = {
  none: { icon: CalendarClock, label: "hero.none.label", title: "title", desc: "hero.none.desc", at: -1 },
  preview: { icon: CalendarClock, label: "hero.preview.label", title: "hero.preview.title", desc: "hero.preview.desc", at: 0 },
  first: {
    live: true,
    label: "hero.first.label",
    title: "statusVoting",
    desc: "hero.first.desc",
    action: { label: "hero.first.action", href: "/check" },
    at: 1,
  },
  counting: { icon: Hourglass, label: "hero.counting.label", title: "hero.counting.title", desc: "hero.counting.desc", at: 1.5 },
  finalists: { icon: Crown, label: "hero.finalists.label", title: "hero.finalists.title", desc: "hero.finalists.desc", at: 2 },
  result: {
    icon: Trophy,
    label: "hero.result.label",
    title: "hero.result.title",
    desc: "discoverChampions",
    action: { label: "ctaResults", href: "/results" },
    at: 3,
  },
};

function LiveDot() {
  return (
    <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75 motion-reduce:hidden" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
    </span>
  );
}

// The public milestones as one quiet line: Candidates · Voting · Finalists · Results.
// `at` is where the event stands; 1.5 is "voting done, finalists not out yet".
function Milestones({ at }: { at: number }) {
  const t = useTranslations("home");
  const labels = [t("hero.stepCandidates"), t("hero.stepVoting"), t("hero.stepFinalists"), t("stepResult")];
  return (
    <ol aria-label={t("hero.progress")} className="flex items-center gap-2.5 text-[13px] leading-5">
      {labels.map((label, i) => {
        const done = i < at;
        const current = i === at;
        return (
          <li key={i} className="flex items-center gap-2.5" aria-current={current ? "step" : undefined}>
            {i > 0 && <span aria-hidden className={cn("h-px w-6", i <= at ? "bg-white/70" : "bg-white/30")} />}
            <span
              aria-hidden
              className={cn(
                "h-1.5 w-1.5 shrink-0 rounded-full",
                current ? "bg-white ring-4 ring-white/20" : done ? "bg-white" : "ring-1 ring-inset ring-white/70"
              )}
            />
            <span className={cn("whitespace-nowrap", current ? "font-semibold text-white" : "text-white/90")}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

// The colour band under the photo strip, as in production: blue-to-teal, a shade
// deeper so white text passes AA. Kept quiet: a small status line, one headline,
// one line of text, and one action when there is something to do.
function Hero({ state, lastArchive }: { state: HeroState | undefined; lastArchive?: string }) {
  const t = useTranslations("home");
  const locale = useLocale();
  const my = locale === "my";

  const band = "relative bg-gradient-to-r from-candidate-male-700 via-candidate-female-700 to-candidate-male-700 text-white";

  if (state === undefined) return <div className={cn(band, "h-[228px] md:h-[156px]")} aria-hidden />;

  const s = STATES[state];
  const Icon = s.icon;
  const action = state === "none" ? (lastArchive ? { label: "hero.none.action", href: lastArchive } : undefined) : s.action;

  return (
    <section key={state} aria-labelledby="hero-title" className={band}>
      <div className="grid grid-cols-1 gap-6 px-5 py-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-12 md:px-10 md:py-9 lg:px-12">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[13px] font-medium leading-5 text-white/90">
            {s.live ? <LiveDot /> : Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            {t(s.label)}
          </p>
          {state === "none" ? (
            <h1 id="hero-title" className="mt-1 px-1 font-quindelia text-5xl leading-tight md:text-6xl">
              {t("title")}
            </h1>
          ) : (
            <h1
              id="hero-title"
              className={cn(
                "mt-2 text-balance font-semibold",
                my ? "text-[22px] leading-[1.6] md:text-[28px]" : "text-[26px] leading-tight tracking-tight md:text-[32px]"
              )}
            >
              {t(s.title)}
            </h1>
          )}
          <p className={cn("mt-2 max-w-lg text-pretty text-[15px] text-white/90 md:text-base", my ? "leading-7" : "leading-relaxed")}>{t(s.desc)}</p>
        </div>

        {(state !== "none" || action) && (
          <div className="flex flex-col gap-5 md:items-end">
            {state !== "none" && (
              <div className="hidden md:block">
                <Milestones at={s.at} />
              </div>
            )}
            {action && (
              <Link
                href={action.href}
                prefetch
                className="group inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-6 py-2.5 text-[15px] font-semibold text-candidate-male-700 shadow-sm transition-colors duration-200 hover:bg-candidate-male-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-candidate-male-700 motion-reduce:transition-none md:w-auto md:min-w-[220px]"
              >
                {t(action.label)}
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// Reads ?filter= (and the dev-only ?_round=) on its own, so the rest of the page
// can be made ahead of time: a kept page doesn't know the visitor's address.
function AddressReader({ onRead }: { onRead: (filter: string, round: string | null) => void }) {
  const sp = useSearchParams();
  const filter = sp.get("filter") ?? "all";
  const round = sp.get("_round");
  useEffect(() => onRead(filter, round), [filter, round, onRead]);
  return null;
}

function HomeInner({ initial }: { initial?: HomeInitial }) {
  const [address, setAddress] = useState<{ filter: string; round: string | null }>({ filter: "all", round: null });
  const onRead = useCallback((filter: string, round: string | null) => setAddress({ filter, round }), []);
  const filter = address.filter;
  // The live answer once it arrives; until then what came with the page
  const roomLive = useQuery(api.metadata.getActive);
  const roomRaw = roomLive === undefined ? initial?.room : roomLive;
  const archives = useQuery(api.archive.getArchiveMetadatas)?.data;

  // Dev only: ?_round=<round>, or ?_round=none for no event, previews each state of the hero
  const forced = process.env.NODE_ENV !== "production" ? address.round : null;
  const room =
    forced === "none"
      ? null
      : forced && roomRaw && (ROUNDS as readonly string[]).includes(forced)
        ? { ...roomRaw, round: forced as Round }
        : roomRaw;

  const state: HeroState | undefined = room === undefined ? undefined : room === null ? "none" : PUBLIC[normalizeRound(room.round)];
  const last = archives?.length ? [...archives].sort((a, b) => b._creationTime - a._creationTime)[0] : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl lg:px-4">
      <Suspense fallback={null}>
        <AddressReader onRead={onRead} />
      </Suspense>
      {/* One frame, as in production: the photo strip with the band joined under it */}
      <div className="overflow-hidden shadow-sm md:mt-3 md:rounded-2xl">
        {room !== null && <CarouselComponent initial={initial?.images} seed={initial?.seed} />}
        <Hero state={state} lastArchive={last ? `/archive/${last.slug || last._id}` : undefined} />
      </div>
      <CandidateGallery filter={filter} initial={initial} />
    </div>
  );
}

export default function HomeContent({ initial }: { initial?: HomeInitial }) {
  return <HomeInner initial={initial} />;
}

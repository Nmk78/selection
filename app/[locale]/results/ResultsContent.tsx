"use client";

import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import FacultyTabs from "@/components/site/FacultyTabs";
import { EventProvider, type LiveEvent, eventBase, facultyPath, useEventPaths, useEventRoom, useRoomArg } from "@/lib/event";
import { Link } from "@/i18n/routing";
import Confetti from "@/components/Confetti";
import Container from "@/components/site/Container";
import PageHeader from "@/components/site/PageHeader";
import EmptyState from "@/components/site/EmptyState";
import Photo from "@/components/site/Photo";
import GenderMark from "@/components/site/GenderMark";
import { cn } from "@/lib/utils";
import { Steps } from "@/components/site/RoundSteps";
import { normalizeRound, resultsOut } from "@/convex/rounds";
import { scoringRuleOf } from "@/convex/scoreCalculation";
import type { ResultsInitial } from "@/lib/convex-server";
import { jsonLd as toJsonLd } from "@/lib/jsonLd";

// What the page says while the winners aren't out yet, per step
const IN_PROGRESS = {
  preview: "inProgressPreview",
  first: "inProgressDesc",
  firstVotingClosed: "inProgressCounting",
  // The judges' round isn't announced publicly: one neutral line for all of it
  secondPreview: "inProgressSoon",
  second: "inProgressSoon",
  secondVotingClosed: "inProgressSoon",
  result: "inProgressJudgeDone",
} as const;

type Winner = { id: string; slug?: string; name: string; profileImage: string; major?: string };

// One winner, photo and name, in the candidate page's style
function WinnerTile({
  w,
  title,
  gender,
  big,
  priority,
  as: Name = "h2",
}: {
  w: Winner;
  title: string;
  gender: "male" | "female";
  big?: boolean;
  priority?: boolean;
  as?: "h2" | "h3";
}) {
  const paths = useEventPaths();
  return (
    <Link href={paths.candidate(w.slug || w.id)} className="group block">
      <Photo
        src={w.profileImage}
        name={w.name}
        hoverZoom
        priority={priority}
        sizes={big ? "(max-width: 768px) 100vw, (max-width: 1152px) 50vw, 560px" : "(max-width: 768px) 50vw, (max-width: 1152px) 25vw, 270px"}
        className={cn("rounded-lg", big ? "aspect-[4/5]" : "aspect-square")}
      />
      <p className={cn("flex items-center gap-2 text-gray-500", big ? "mt-4 text-sm" : "mt-3 text-[13px]")}>
        <GenderMark gender={gender} />
        {title}
      </p>
      <Name
        className={cn(
          "mt-0.5 font-semibold leading-tight tracking-tight text-gray-900 group-hover:underline group-hover:underline-offset-4",
          big ? "text-2xl md:text-[32px]" : "text-[17px]"
        )}
      >
        {w.name}
      </Name>
      {w.major && <p className={cn("text-gray-500", big ? "mt-1" : "text-[13px]")}>{w.major}</p>}
    </Link>
  );
}

/** /results: the winners, or a section for each faculty whose results are out */
export default function ResultsContent({ initial }: { initial?: ResultsInitial }) {
  const live = useQuery(api.metadata.getLive) ?? initial?.live;
  if (live && live.length > 1) return <AllResults live={live} initial={initial} />;
  return <EventResults initial={initial} />;
}

// The winners of every faculty whose results are out, one after another
function AllResults({ live, initial }: { live: LiveEvent[]; initial?: ResultsInitial }) {
  const t = useTranslations("results");
  const th = useTranslations("home");
  const my = useLocale() === "my";
  const all = useQuery(api.faculties.overview) ?? initial?.overview;
  const out = all?.filter((s) => s.winners.length > 0);
  return (
    <>
      <FacultyTabs live={live} results />
      <Container className="pb-20">
        <PageHeader title={t("title")} />
        {out?.length === 0 && <EmptyState className="mt-8" title={th("faculties.noResults")} description={th("faculties.noResultsDesc")} />}
        {out?.map((s) => (
          <EventProvider key={s.room._id} room={s.room._id} base={facultyPath(s.faculty.slug)}>
            <section aria-labelledby={`winners-${s.faculty.slug}`} className="border-b border-gray-200 py-8 last:border-b-0 md:py-10">
              <h2 id={`winners-${s.faculty.slug}`} className="text-2xl font-semibold tracking-tight text-gray-900 md:text-[32px]">
                {(my && s.faculty.nameMy) || s.faculty.name}
              </h2>
              <p className="mt-1 text-gray-500">{s.room.title}</p>
              <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6">
                {s.winners.map((w) => (
                  <WinnerTile key={w.place} w={{ ...w, id: w.slug }} title={t(w.place)} gender={w.place === "king" || w.place === "prince" ? "male" : "female"} as="h3" />
                ))}
              </div>
            </section>
          </EventProvider>
        ))}
      </Container>
    </>
  );
}

/** /f/fce/results */
export function FacultyResults({ faculty, initial }: { faculty: { _id: string; slug: string }; initial?: ResultsInitial }) {
  const live = useQuery(api.metadata.getLive) ?? initial?.live;
  const mine = live?.find((r) => r.faculty?._id === faculty._id);
  const room = live === undefined ? null : (mine?._id ?? null);
  return (
    <EventProvider room={room} base={live && eventBase(mine, live) ? facultyPath(faculty.slug) : ""}>
      <FacultyTabs live={live} current={faculty._id} results />
      <EventResults key={room} initial={initial} />
    </EventProvider>
  );
}

function EventResults({ initial }: { initial?: ResultsInitial }) {
  const t = useTranslations("results");
  // The live answer once it arrives (null: no event); until then what came with the page
  const live = useEventRoom();
  const metadata = live === undefined ? initial?.room : live;
  const top = useQuery(api.candidates.getTopCandidates, useRoomArg()) ?? initial?.top;

  const header = <PageHeader title={t("title")} description={metadata?.title ?? t("subtitle")} />;

  if (metadata === undefined || (metadata && top === undefined)) {
    return (
      <Container className="pb-16">
        {header}
        <div className="grid grid-cols-1 gap-6 pt-8 md:grid-cols-2 md:gap-10">
          {[0, 1].map((i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-lg bg-gray-100" />)}
        </div>
      </Container>
    );
  }

  if (!metadata || !top || !resultsOut(metadata.round)) {
    // Finalists are never listed here, before or after the winners are out
    return (
      <Container className="pb-20">
        <header className="border-b border-gray-200 pb-6 pt-8 md:pt-12">
          <p className="text-[13px] text-gray-500">{metadata?.title}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-gray-900 md:text-[40px]">{t("title")}</h1>
          <p className="mt-2 max-w-xl text-gray-500">
            {t(IN_PROGRESS[normalizeRound(metadata?.round)])}
          </p>
          <div className="mt-5">
            <Steps round={metadata?.round} />
          </div>
        </header>
      </Container>
    );
  }

  const { king, queen, prince, princess } = top;
  if (!king || !queen || !prince || !princess) {
    return (
      <Container className="pb-16">
        {header}
        <EmptyState className="mt-8" title={t("insufficientData")} description={t("insufficientDataDesc")} />
      </Container>
    );
  }


  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: "PU Selection Winners",
    description: "The PU Selection winners: King, Queen, Prince and Princess",
    url: `${baseUrl}/results`,
    organizer: { "@type": "Organization", name: "PU Selection" },
  };

  return (
    <Container className="pb-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }} />
      <Confetti />
      <header className="border-b border-gray-200 pb-6 pt-8 md:pt-12">
        <p className="text-[13px] text-gray-500">{metadata.title}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-gray-900 md:text-[40px]">{t("title")}</h1>
        {/* Shown only once the winners are out, worded for this event's rule */}
        <p className="mt-2 max-w-xl text-gray-500">
          {t(scoringRuleOf(metadata) === "judgeOnly" ? "decidedBy" : "decidedByCombined")}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-10 pt-8 md:grid-cols-2 md:gap-10 md:pt-10">
        <WinnerTile w={king} title={t("king")} gender="male" big priority />
        {/* On phones the queen is below the king, off the first screen: lazy */}
        <WinnerTile w={queen} title={t("queen")} gender="female" big />
      </div>

      <div className="mt-12 grid grid-cols-2 gap-x-4 gap-y-8 border-t border-gray-200 pt-8 md:grid-cols-4 md:gap-x-6">
        <WinnerTile w={prince} title={t("prince")} gender="male" />
        <WinnerTile w={princess} title={t("princess")} gender="female" />
      </div>

    </Container>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import {
  type Agenda,
  type Item,
  LOGO_ONLY,
  SHARED,
  indexOfNow,
  moveSlide,
  slideAt,
  updateAgenda,
  useAgenda,
  useAgendaKeys,
  useReportScreen,
} from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { Backdrop, LogoOnError, Programme, Seal } from "./Stage";
import { type AgendaCandidate, codeOf, peopleOf, useAgendaCandidates, usePhotos } from "./useAgendaCandidates";

// What the projector shows. Sizes are in vw so it fills any screen the same way.
export default function AgendaScreen() {
  const t = useTranslations("agenda");
  const agenda = useAgenda();
  const data = useAgendaCandidates();
  const photos = usePhotos(data?.list);
  // Browsers go full screen and play sound only after a click in this window
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const report = (id: string) => (f: boolean) => setFailed((all) => (Boolean(all[id]) === f ? all : { ...all, [id]: f }));

  useAgendaKeys(started);
  useReportScreen({ ready: Object.keys(photos).length, total: data?.list.length ?? 0, videoFailed: Object.values(failed).some(Boolean) });
  useKeepAwake(started);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey && fullScreen();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const at = agenda ? indexOfNow(agenda) : 0;
  const now = agenda?.items[at];
  const next = agenda?.items[at + 1];
  const middle = started && agenda?.pos.phase === "middle";
  // A round with nobody to show (finalists not announced yet) keeps the board
  const people = agenda && now ? peopleOf(agenda, now, data) : [];
  const covered = middle && (now?.middle === "video" || now?.middle === "logo" || people.length > 0);
  // Sections with a video of their own are made ready one ahead
  const own = [now, next].filter((i): i is Item => i?.middle === "video" && Boolean(i.video));

  return (
    <div className={cn("fixed inset-0 z-[1000] overflow-hidden bg-candidate-male-900 text-white", started && "cursor-none")}>
      <Backdrop mark={!(middle && people.length > 0)} />
      {/* A new step tries again after a failure */}
      <LogoOnError key={agenda ? `${agenda.pos.id}-${agenda.pos.phase}` : "none"} title={agenda?.title ?? ""}>
        {agenda && now && !covered && <Board agenda={agenda} now={now} next={next} />}
        {agenda && now && middle && people.length > 0 && <Round item={now} agenda={agenda} people={people} photos={photos} />}
      </LogoOnError>
      {agenda && (
        <Programme id={SHARED} videos={agenda.videos} agenda={agenda} active={Boolean(middle && now?.middle === "video" && !now.video)} onFailed={report(SHARED)} />
      )}
      {agenda &&
        own.map((i) => <Programme key={`${i.id}-${i.video!.id}`} id={i.id} videos={[i.video!]} agenda={agenda} active={Boolean(middle && i.id === now?.id)} onFailed={report(i.id)} />)}
      {agenda && <Programme id={LOGO_ONLY} videos={[]} agenda={agenda} active={Boolean(middle && now?.middle === "logo")} />}

      {!started && (
        <button
          type="button"
          onClick={() => {
            setStarted(true);
            fullScreen();
          }}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[2vw] bg-candidate-male-900/90 text-center outline-none"
        >
          <span className="grid h-[9vw] w-[9vw] place-items-center rounded-full bg-white text-candidate-male-700">
            <Play className="ml-[0.6vw] h-[4vw] w-[4vw] fill-current" aria-hidden />
          </span>
          <span className="text-[2.6vw] font-semibold">{t("start")}</span>
          <span className="max-w-[60vw] text-[1.5vw] leading-relaxed text-white/80">{agenda === null ? t("empty") : t("startHint")}</span>
        </button>
      )}
    </div>
  );
}

function fullScreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
}

// Stops the laptop dimming or sleeping while the board is up
function useKeepAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let done = false;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((l) => (done ? void l.release() : void (lock = l)), () => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

/** Now and Next. As a section starts Now is the big line; as it ends, Next is. */
function Board({ agenda, now, next }: { agenda: Agenda; now: Item; next?: Item }) {
  const t = useTranslations("agenda");
  const ending = agenda.pos.phase === "end" && Boolean(next);
  return (
    <div className="absolute inset-0 flex flex-col px-[6vw] py-[4vw] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700">
      <div className="flex items-center gap-[1.4vw]">
        <Seal className="w-[4.6vw] shrink-0" />
        <span className="shrink-0 font-quindelia text-[3vw] leading-none">PU Selection</span>
        {agenda.title && <span className="ml-auto line-clamp-1 text-right text-[1.6vw] leading-[1.8] text-white/85">{agenda.title}</span>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-[2.4vw] motion-safe:animate-in motion-safe:slide-in-from-bottom-8 motion-safe:duration-700">
        <Line label={t("now")} item={now} big={!ending} />
        {next && <Line label={t("next")} item={next} big={ending} ruled />}
      </div>
    </div>
  );
}

function Line({ label, item, big, ruled }: { label: string; item: Item; big: boolean; ruled?: boolean }) {
  const long = item.title.length > 26;
  // Tall lines, so stacked Burmese letters aren't cut off
  return (
    <div className={cn(ruled && "border-t border-white/25 pt-[2vw]")}>
      <p className={cn("font-semibold leading-[1.6] text-candidate-female-300", big ? "text-[2.2vw]" : "text-[1.8vw]")}>{label}</p>
      <h1
        className={cn(
          "line-clamp-2 text-balance break-words",
          big ? "py-[0.3vw] font-bold leading-[1.5]" : "font-semibold leading-[1.6]",
          big ? (long ? "text-[4.6vw]" : "text-[6.4vw]") : "text-[3vw]"
        )}
      >
        {item.title}
      </h1>
      {item.by && <p className={cn("line-clamp-2 leading-[1.7] text-white/85", big ? "text-[2.5vw]" : "text-[1.9vw]")}>{item.by}</p>}
    </div>
  );
}

/** A selection round: one candidate at a time, with their KS / QS number */
function Round({ item, agenda, people, photos }: { item: Item; agenda: Agenda; people: AgendaCandidate[]; photos: Record<string, string> }) {
  const slide = agenda.slides[item.id] ?? 0;
  const at = slideAt(slide, people.length);
  const c = people[at];

  // Moves on by itself; choosing someone by hand starts the count again
  const auto = agenda.playing && item.seconds > 0 && people.length > 1;
  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => updateAgenda((a) => moveSlide(a, item.id, 1)), item.seconds * 1000);
    return () => clearTimeout(id);
  }, [auto, slide, item.id, item.seconds]);

  return (
    <div className="absolute inset-0 z-10 flex motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700">
      <div className="relative h-full w-[44vw] shrink-0 overflow-hidden">
        {people.map((p, i) => (
          <Picture
            key={p._id}
            src={photos[p._id]}
            className={cn(
              "absolute inset-0 h-full w-full transition-[opacity,transform] duration-1000 ease-out motion-reduce:transition-none",
              i === at ? "scale-100 opacity-100" : "scale-105 opacity-0"
            )}
          />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col px-[4.5vw] py-[3.6vw]">
        <p className="line-clamp-1 text-[1.9vw] font-semibold leading-[1.8] text-white/90">{item.title}</p>
        <div key={c._id} className="flex min-h-0 flex-1 flex-col justify-center motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-8 motion-safe:duration-700">
          <p className={cn("text-[11vw] font-bold leading-none tracking-tight tabular-nums", c.gender === "male" ? "text-candidate-male-300" : "text-candidate-female-300")}>
            {codeOf(agenda, c)}
          </p>
          <h1 className={cn("mt-[2vw] line-clamp-2 text-balance break-words font-bold leading-[1.35]", c.name.length > 20 ? "text-[3.8vw]" : "text-[4.8vw]")}>{c.name}</h1>
          <p className="mt-[0.6vw] text-[2.2vw] leading-[1.6] text-white/85">{c.major}</p>
        </div>
        {people.length > 1 && (
          <ul className="flex gap-[0.45vw]" aria-hidden>
            {people.map((p, i) => (
              <li
                key={p._id}
                className={cn(
                  "aspect-[3/4] min-w-0 max-w-[4.2vw] flex-1 overflow-hidden rounded-[0.4vw] transition-[opacity,box-shadow] duration-500",
                  i === at ? "opacity-100 ring-[0.25vw] ring-white" : "opacity-50"
                )}
              >
                <Picture src={photos[p._id]} className="h-full w-full" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Picture({ src, className }: { src?: string; className: string }) {
  // Until the photo has arrived: a plain tint, never a broken picture
  if (!src) return <span className={cn("block bg-white/10", className)} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={cn("object-cover", className)} />;
}

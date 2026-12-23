"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import {
  type Agenda,
  type Item,
  LOGO_ONLY,
  SHARED,
  indexOfNow,
  slideAt,
  useReportScreen,
} from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { useAgendaFollow } from "./useAgendaSync";
import { Backdrop, LogoOnError, Programme, Seal } from "./Stage";
import { type AgendaCandidate, codeOf, peopleOf, useAgendaCandidates, usePhotos } from "./useAgendaCandidates";

// What the projector shows, and any other device with this page open. Sizes are in
// --u, one hundredth of the width (about double that on an upright phone).
export default function AgendaScreen() {
  const t = useTranslations("agenda");
  const { agenda, here } = useAgendaFollow();
  const data = useAgendaCandidates();
  // The show laptop's window waits for a click: browsers go full screen and play
  // sound only after one. Other devices just start.
  const [clicked, setClicked] = useState(false);
  const other = useRef(false);
  if (here === false && !clicked) other.current = true;
  const started = clicked || other.current;
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const report = (id: string) => (f: boolean) => setFailed((all) => (Boolean(all[id]) === f ? all : { ...all, [id]: f }));

  useKeepAwake(started);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey && fullScreen();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const at = agenda ? indexOfNow(agenda) : 0;
  const now = agenda?.items[at];
  const next = agenda?.items[at + 1];
  // The show laptop gets every photo ahead of time; other devices only when a
  // selection round is near, to spare the hall's internet
  const near = !other.current || now?.middle === "candidates" || next?.middle === "candidates";
  const photos = usePhotos(here !== undefined && near ? data?.list : undefined);
  // No keys here on purpose: only the admin dashboard moves the show on
  useReportScreen({ ready: Object.keys(photos).length, total: data?.list.length ?? 0, videoFailed: Object.values(failed).some(Boolean) });
  const middle = started && agenda?.pos.phase === "middle";
  // A round with nobody to show (finalists not announced yet) keeps the board
  const people = agenda && now ? peopleOf(agenda, now, data) : [];
  const covered = middle && (now?.middle === "video" || now?.middle === "logo" || people.length > 0);
  // Sections with a video of their own are made ready one ahead
  const own = [now, next].filter((i): i is Item => i?.middle === "video" && Boolean(i.video));

  return (
    <div
      onClick={() => other.current && fullScreen()}
      className={cn("fixed inset-0 z-[1000] overflow-hidden bg-candidate-male-900 text-white [--u:1vw] portrait:[--u:2.1vw]", started && "cursor-none")}
    >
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

      {agenda === null && started && (
        <p className="absolute inset-0 grid place-items-center px-[calc(8*var(--u))] text-center text-[length:calc(3*var(--u))] leading-[1.8]">{t("empty")}</p>
      )}
      {here !== undefined && !started && (
        <button
          type="button"
          onClick={() => {
            setClicked(true);
            fullScreen();
          }}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[calc(2*var(--u))] bg-candidate-male-900/90 text-center outline-none"
        >
          <span className="grid h-[calc(9*var(--u))] w-[calc(9*var(--u))] place-items-center rounded-full bg-white text-candidate-male-700">
            <Play className="ml-[0.6vw] h-[calc(4*var(--u))] w-[calc(4*var(--u))] fill-current" aria-hidden />
          </span>
          <span className="text-[length:calc(2.6*var(--u))] font-semibold">{t("start")}</span>
          <span className="max-w-[80vw] text-[length:calc(1.5*var(--u))] leading-relaxed text-white/80">{t("startHint")}</span>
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
    <div className="absolute inset-0 flex flex-col px-[calc(6*var(--u))] py-[calc(4*var(--u))] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700">
      <div className="flex items-center gap-[calc(1.4*var(--u))]">
        <Seal className="w-[calc(4.6*var(--u))] shrink-0" />
        <span className="shrink-0 font-quindelia text-[length:calc(3*var(--u))] leading-none">PU Selection</span>
        {agenda.title && <span className="ml-auto line-clamp-1 text-right text-[length:calc(1.6*var(--u))] leading-[1.8] text-white/85">{agenda.title}</span>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-[calc(2.4*var(--u))] motion-safe:animate-in motion-safe:slide-in-from-bottom-8 motion-safe:duration-700">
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
    <div className={cn(ruled && "border-t border-white/25 pt-[calc(2*var(--u))]")}>
      <p className={cn("font-semibold leading-[1.6] text-candidate-female-300", big ? "text-[length:calc(2.2*var(--u))]" : "text-[length:calc(1.8*var(--u))]")}>{label}</p>
      <h1
        className={cn(
          "line-clamp-2 text-balance break-words portrait:line-clamp-4",
          big ? "py-[calc(0.3*var(--u))] font-bold leading-[1.5]" : "pb-[0.25em] font-semibold leading-[1.6]",
          big ? (long ? "text-[length:calc(4.6*var(--u))]" : "text-[length:calc(6.4*var(--u))]") : "text-[length:calc(3*var(--u))]"
        )}
      >
        {item.title}
      </h1>
      {item.by && <p className={cn("line-clamp-2 pb-[0.25em] leading-[1.7] text-white/85", big ? "text-[length:calc(2.5*var(--u))]" : "text-[length:calc(1.9*var(--u))]")}>{item.by}</p>}
    </div>
  );
}

/** A selection round: one candidate at a time, with their KS / QS number */
function Round({ item, agenda, people, photos }: { item: Item; agenda: Agenda; people: AgendaCandidate[]; photos: Record<string, string> }) {
  const slide = agenda.slides[item.id] ?? 0;
  // The dashboard moves the round on. Should it go quiet (closed, or this device
  // lost the internet), this screen goes on by itself until it hears from it again.
  const [extra, setExtra] = useState({ slide, n: 0 });
  const alone = extra.slide === slide ? extra.n : 0;
  const at = slideAt(slide + alone, people.length);
  const c = people[at];
  const auto = agenda.playing && item.seconds > 0 && people.length > 1;
  useEffect(() => {
    if (!auto) return;
    const wait = item.seconds * 1000 + (alone === 0 ? 2500 : 0);
    const id = setTimeout(() => setExtra({ slide, n: alone + 1 }), wait);
    return () => clearTimeout(id);
  }, [auto, slide, alone, item.seconds]);

  return (
    <div className="absolute inset-0 z-10 flex portrait:flex-col motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700">
      <div className="relative h-full w-[44%] shrink-0 overflow-hidden portrait:h-[54%] portrait:w-full">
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
      <div className="flex min-w-0 flex-1 flex-col px-[calc(4.5*var(--u))] py-[calc(3.6*var(--u))]">
        <p className="line-clamp-1 text-[length:calc(1.9*var(--u))] font-semibold leading-[1.8] text-white/90">{item.title}</p>
        <div key={c._id} className="flex min-h-0 flex-1 flex-col justify-center motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-8 motion-safe:duration-700">
          <p className={cn("text-[length:calc(11*var(--u))] font-bold leading-none tracking-tight tabular-nums", c.gender === "male" ? "text-candidate-male-300" : "text-candidate-female-300")}>
            {codeOf(agenda, c)}
          </p>
          <h1 className={cn("mt-[calc(2*var(--u))] line-clamp-2 text-balance break-words font-bold leading-[1.35]", c.name.length > 20 ? "text-[length:calc(3.8*var(--u))]" : "text-[length:calc(4.8*var(--u))]")}>{c.name}</h1>
          <p className="mt-[calc(0.6*var(--u))] text-[length:calc(2.2*var(--u))] leading-[1.6] text-white/85">{c.major}</p>
        </div>
        {people.length > 1 && (
          <ul className="flex gap-[calc(0.45*var(--u))]" aria-hidden>
            {people.map((p, i) => (
              <li
                key={p._id}
                className={cn(
                  "aspect-[3/4] min-w-0 max-w-[calc(4.2*var(--u))] flex-1 overflow-hidden rounded-[0.4vw] transition-[opacity,box-shadow] duration-500",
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

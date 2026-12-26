"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import {
  type Item,
  LOGO_ONLY,
  PLAIN,
  SHARED,
  indexOfNow,
  useReportScreen,
} from "@/lib/agenda";
import type { Id } from "@/convex/_generated/dataModel";
import { enterAgenda } from "@/lib/agendaServer";
import { EventProvider } from "@/lib/event";
import { cn } from "@/lib/utils";
import ScreenSetup from "./ScreenSetup";
import StatusLine from "./StatusLine";
import { useAgendaFollow } from "./useAgendaSync";
import { Board, Round } from "./Board";
import { Backdrop, LogoIntro, LogoOnError, PictureCurve, pictureFilter, Programme, type ShowStatus } from "./Stage";
import { themeOf } from "./themes";
import { countPhotos, isLarge, peopleOf, useAgendaCandidates, usePhotos } from "./useAgendaCandidates";

// What the projector shows, and any other device with this page open. Sizes are in
// --u, one hundredth of the width (about double that on an upright phone).
// ?event= says whose show it is; without it, the only (or first) live event's.
export default function AgendaScreen() {
  const room = (useSearchParams().get("event") ?? undefined) as Id<"metadata"> | undefined;
  enterAgenda(room);
  return (
    <LogoOnError title="">
      <EventProvider room={room}>
        <Screen key={room} />
      </EventProvider>
    </LogoOnError>
  );
}

function Screen() {
  const t = useTranslations("agenda");
  const { agenda, here } = useAgendaFollow();
  const data = useAgendaCandidates();
  // The show laptop's window waits for a click: browsers go full screen and play
  // sound only after one. Other devices just start.
  const [clicked, setClicked] = useState(false);
  const other = useRef(false);
  if (here === false && !clicked) other.current = true;
  const started = clicked || other.current;
  // On another device: a small bar for full screen and the video, while the mouse moves
  const [setup, setSetup] = useState(false);
  const status = useRef<(() => ShowStatus) | null>(null);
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
  // Laptops get every photo ahead of time; phones only when a selection round is
  // near, to spare the hall's internet
  const near = !other.current || isLarge() || now?.middle === "candidates" || next?.middle === "candidates";
  const photos = usePhotos(here !== undefined && near ? data?.list : undefined);
  const loaded = Object.values(photos).reduce((n, p) => n + p.length, 0);
  const wanted = countPhotos(data?.list);
  // No keys here on purpose: only the admin dashboard moves the show on
  useReportScreen({ ready: loaded, total: wanted, videoFailed: Object.values(failed).some(Boolean) });
  const middle = started && agenda?.pos.phase === "middle";
  // A round with nobody to show (finalists not announced yet) keeps the board
  const people = agenda && now ? peopleOf(now, data) : [];
  const covered = middle && (now?.middle === "video" || now?.middle === "logo" || people.length > 0);
  // Sections with a video of their own are made ready one ahead
  const own = [now, next].filter((i): i is Item => i?.middle === "video" && Boolean(i.video));

  return (
    <div
      data-theme={themeOf(agenda?.theme).id}
      style={{ "--picture": pictureFilter(agenda?.picture ?? PLAIN, "agenda-picture") ?? "none" } as CSSProperties}
      className={cn("fixed inset-0 z-[1000] overflow-hidden bg-candidate-male-900 text-white [--u:1vw] [--ux:1.15vw] portrait:[--u:2.1vw] portrait:[--ux:2.4vw]", started && !setup && "cursor-none")}
    >
      <PictureCurve id="agenda-picture" dark={agenda?.picture.dark ?? 0} />
      <Backdrop mark={!(middle && people.length > 0)} />
      {/* A new step tries again after a failure */}
      <LogoOnError key={agenda ? `${agenda.pos.id}-${agenda.pos.phase}` : "none"} title={agenda?.title ?? ""}>
        {agenda && now && !covered && <Board agenda={agenda} now={now} next={next} />}
        {agenda && now && middle && people.length > 0 && <Round item={now} agenda={agenda} people={people} photos={photos} />}
      </LogoOnError>
      {agenda && (
        <Programme id={SHARED} videos={agenda.videos} agenda={agenda} active={Boolean(middle && now?.middle === "video" && !now.video)} onFailed={report(SHARED)} status={status} />
      )}
      {agenda &&
        own.map((i) => <Programme key={`${i.id}-${i.video!.id}`} id={i.id} videos={[i.video!]} agenda={agenda} active={Boolean(middle && i.id === now?.id)} onFailed={report(i.id)} status={status} />)}
      {agenda && <Programme id={LOGO_ONLY} videos={[]} agenda={agenda} active={Boolean(middle && now?.middle === "logo")} status={status} />}
      {agenda && started && !setup && <StatusLine agenda={agenda} at={at} round={middle ? people.length : 0} status={status} here={Boolean(here)} />}

      {!agenda && <LogoIntro title="" hold={false} show />}
      {other.current && (
        <ScreenSetup waiting={agenda === null} ready={loaded} total={wanted} open={setup} onOpen={setSetup} onFullScreen={fullScreen} />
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
  if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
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

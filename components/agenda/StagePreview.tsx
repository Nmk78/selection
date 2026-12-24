"use client";

import { type CSSProperties, useMemo } from "react";
import { getImageProps } from "next/image";
import { Film, Pause } from "lucide-react";
import { type Agenda, indexOfNow } from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { Board, Round } from "./Board";
import { PictureCurve, pictureFilter, Seal } from "./Stage";
import css from "./stage.module.css";
import { themeOf } from "./themes";
import { type AgendaCandidate } from "./useAgendaCandidates";

/**
 * The big screen in small, for the admin: the same boards and candidate rounds,
 * drawn from the same agenda. The video itself is on the projector's laptop, so
 * here its place is taken by the logo and a note.
 */
export default function StagePreview({ agenda, people }: { agenda: Agenda; people: AgendaCandidate[] }) {
  const at = indexOfNow(agenda);
  const now = agenda.items[at];
  const next = agenda.items[at + 1];
  const middle = agenda.pos.phase === "middle";
  const round = middle && now.middle === "candidates" && people.length > 0;
  const logo = middle && (now.middle === "logo" || now.middle === "video");
  const photos = useMemo(
    () => Object.fromEntries(people.map((c) => [c._id, [getImageProps({ src: c.profileImage, alt: "", width: 128, height: 171 }).props.src]])),
    [people]
  );

  return (
    <div
      role="img"
      aria-label="Preview of the big screen"
      data-theme={themeOf(agenda.theme).id}
      style={{ "--picture": pictureFilter(agenda.picture, "agenda-picture-small") ?? "none" } as CSSProperties}
      className="relative isolate aspect-video w-full overflow-hidden rounded-lg border border-gray-300 text-white [--u:1cqw] [--ux:1.15cqw] [container-type:inline-size]"
    >
      <PictureCurve id="agenda-picture-small" dark={agenda.picture.dark} />
      <div aria-hidden className={cn("absolute inset-0", css.themed, css.ground, logo && css.intro)} />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {logo ? (
          <div className={cn("absolute inset-0 flex flex-col items-center justify-center text-center text-[color:var(--intro-ink)]", css.themed)}>
            <Seal className="w-[calc(34*var(--u))]" />
            {agenda.title && <p className={cn("mt-[calc(3.6*var(--u))] max-w-[84%] leading-[1.8]", css.introTitle)}>{agenda.title}</p>}
          </div>
        ) : round ? (
          <Round key={now.id} item={now} agenda={agenda} people={people} photos={photos} />
        ) : (
          <Board key={`${now.id}-${agenda.pos.phase}`} agenda={agenda} now={now} next={next} />
        )}
      </div>
      {middle && (now.middle === "video" || !agenda.playing) && (
        <span className="absolute bottom-1.5 left-1.5 z-20 inline-flex items-center gap-1 rounded bg-gray-950 px-1.5 py-0.5 text-[11px] font-medium text-white">
          {!agenda.playing ? <Pause className="h-3 w-3" aria-hidden /> : <Film className="h-3 w-3" aria-hidden />}
          {!agenda.playing ? "Paused" : "Logo, then the video"}
        </span>
      )}
    </div>
  );
}

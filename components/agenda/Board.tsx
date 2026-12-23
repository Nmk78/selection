"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { type Agenda, type Item, slideAt } from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { Seal } from "./Stage";
import css from "./stage.module.css";
import { themeOf } from "./themes";
import { type AgendaCandidate, codeOf } from "./useAgendaCandidates";

/** Now and Next. As a section starts Now is the big line; as it ends, Next is. */
export function Board({ agenda, now, next }: { agenda: Agenda; now: Item; next?: Item }) {
  const t = useTranslations("agenda");
  const ending = agenda.pos.phase === "end" && Boolean(next);
  const xl = themeOf(agenda.theme).xl;
  if (!isClassic(agenda))
    return (
      <div className={cn(xl && "[--u:var(--ux)]", "absolute inset-x-0 bottom-[calc(1.4*var(--u))] top-0 flex flex-col text-[color:var(--ink)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700", css.themed)}>
        {!xl && (
          <div className="flex shrink-0 items-center gap-[calc(1.4*var(--u))] border-b-[length:calc(0.5*var(--u))] border-[color:var(--head-rule)] bg-[color:var(--head)] px-[calc(4*var(--u))] py-[calc(0.7*var(--u))] text-[color:var(--head-ink)]">
            <Seal shine className="w-[calc(6*var(--u))] shrink-0" />
            <span className={cn("shrink-0 font-quindelia text-[length:calc(3.8*var(--u))] leading-[1.3] portrait:text-[length:calc(3*var(--u))]", css.name)}>PU Selection</span>
            {agenda.title && <span className="ml-auto line-clamp-1 text-right text-[length:calc(2.4*var(--u))] font-bold leading-[1.8] portrait:line-clamp-2 portrait:text-[length:calc(1.8*var(--u))]">{agenda.title}</span>}
          </div>
        )}
        <BoldLine label={t("now")} item={now} big={!ending} />
        {next && <BoldLine label={t("next")} item={next} big={ending} next />}
      </div>
    );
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

const isClassic = (a: Agenda) => themeOf(a.theme).id === "classic";

/** Now or Next in the bright themes: a solid block, as big as the words allow */
function BoldLine({ label, item, big, next }: { label: string; item: Item; big: boolean; next?: boolean }) {
  const n = item.title.length;
  return (
    <div
      className={cn(
        "flex min-h-0 px-[calc(4*var(--u))] py-[calc(1*var(--u))]",
        big ? "flex-1 flex-col items-start justify-center" : "shrink-0 items-start gap-[calc(2*var(--u))]",
        next && "border-t-[length:calc(0.6*var(--u))] border-[color:var(--rule)] bg-[color:var(--next)] text-[color:var(--next-ink)]"
      )}
    >
      <p
        className={cn(
          "shrink-0 px-[0.6em] font-bold leading-[1.5]",
          next ? "bg-[color:var(--next-label)] text-[color:var(--next-label-ink)]" : "bg-[color:var(--label)] text-[color:var(--label-ink)]",
          big ? "text-[length:calc(3*var(--u))]" : "mt-[calc(0.7*var(--u))] text-[length:calc(2.4*var(--u))]"
        )}
      >
        {label}
      </p>
      <div className={cn("min-w-0", big && "w-full")}>
        <h1
          className={cn(
            "line-clamp-2 break-words pb-[0.2em] font-extrabold portrait:line-clamp-4",
            big ? "pt-[0.1em] leading-[1.5]" : "leading-[1.6]",
            !big ? "text-[length:calc(3.8*var(--u))]" : n > 26 ? "text-[length:calc(5.6*var(--u))]" : n > 16 ? "text-[length:calc(7*var(--u))]" : n > 12 ? "text-[length:calc(8.6*var(--u))]" : "text-[length:calc(9.6*var(--u))]"
          )}
        >
          {item.title}
        </h1>
        {item.by && (
          <p className={cn("line-clamp-2 pb-[0.25em] font-bold leading-[1.6] portrait:line-clamp-4", next ? "text-[color:var(--next-by)]" : "text-[color:var(--by)]", !big ? "text-[length:calc(2.6*var(--u))]" : item.by.length > 45 ? "text-[length:calc(3.2*var(--u))]" : "text-[length:calc(3.8*var(--u))]")}>
            {item.by}
          </p>
        )}
      </div>
    </div>
  );
}

/** A selection round: one candidate at a time, with their KS / QS number */
export function Round({ item, agenda, people, photos }: { item: Item; agenda: Agenda; people: AgendaCandidate[]; photos: Record<string, string[]> }) {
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

  const bold = !isClassic(agenda);
  return (
    <div className={cn("absolute inset-0 z-10 flex portrait:flex-col motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700", bold && css.themed)}>
      <div className={cn("relative h-full w-[44%] shrink-0 overflow-hidden portrait:h-[54%] portrait:w-full", css.boost)}>
        <Slideshow key={people.length} who={c._id} photos={photos[c._id]} playing={agenda.playing} seconds={item.seconds} />
      </div>
      <div className={cn("flex min-w-0 flex-1 flex-col", bold ? "pb-[calc(4.2*var(--u))] text-[color:var(--ink)]" : "px-[calc(4.5*var(--u))] pb-[calc(4.2*var(--u))] pt-[calc(3.6*var(--u))]")}>
        <p
          className={cn(
            "line-clamp-1 shrink-0 leading-[1.8]",
            bold
              ? "border-b-[length:calc(0.5*var(--u))] border-[color:var(--head-rule)] bg-[color:var(--head)] px-[calc(3.5*var(--u))] py-[calc(0.4*var(--u))] text-[length:calc(2.4*var(--u))] font-bold text-[color:var(--head-ink)]"
              : "text-[length:calc(1.9*var(--u))] font-semibold text-white/90"
          )}
        >
          {item.title}
        </p>
        {bold ? (
          <BoldPerson key={c._id} c={c} />
        ) : (
          <div key={c._id} className="flex min-h-0 flex-1 flex-col justify-center motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-8 motion-safe:duration-700">
            {/* No number yet: just the name */}
            {codeOf(c) && (
              <p className={cn("text-[length:calc(4*var(--u))] font-bold leading-none tabular-nums", c.gender === "male" ? "text-candidate-male-300" : "text-candidate-female-300")}>{codeOf(c)}</p>
            )}
            <h1 className={cn("mt-[calc(1.4*var(--u))] line-clamp-3 text-balance break-words pb-[0.1em] font-bold", nameSize(c.name))}>{c.name}</h1>
            <p className="mt-[calc(0.6*var(--u))] text-[length:calc(2.6*var(--u))] leading-[1.6] text-white/85">{c.major}</p>
          </div>
        )}
        {people.length > 1 && (
          <ul className={cn("flex shrink-0 gap-[calc(0.45*var(--u))]", bold && "px-[calc(3.5*var(--u))]")} aria-hidden>
            {people.map((p, i) => (
              <li
                key={p._id}
                className={cn(
                  "aspect-[3/4] min-w-0 max-w-[calc(4.2*var(--u))] flex-1 overflow-hidden rounded-[calc(0.4*var(--u))] transition-[opacity,box-shadow] duration-500",
                  i !== at ? "opacity-50" : bold ? "opacity-100 ring-[length:calc(0.45*var(--u))] ring-[color:var(--ink)]" : "opacity-100 ring-[length:calc(0.25*var(--u))] ring-white"
                )}
              >
                <Picture src={photos[p._id]?.[0]} className={cn("relative h-full w-full", css.boost)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The name is the largest thing on the screen, as large as it fits */
function nameSize(name: string) {
  const n = name.length;
  return cn(
    n > 24 ? "text-[length:calc(5.8*var(--u))]" : n > 18 ? "text-[length:calc(6.8*var(--u))]" : n > 11 ? "text-[length:calc(8.2*var(--u))]" : "text-[length:calc(9.6*var(--u))]",
    // Stacked Burmese letters need taller lines
    /^[\x20-\x7e]*$/.test(name) ? "leading-[1.2]" : "leading-[1.5]"
  );
}

function BoldPerson({ c }: { c: AgendaCandidate }) {
  const code = codeOf(c);
  return (
    <div className="flex min-h-0 flex-1 flex-col items-start justify-center px-[calc(3.5*var(--u))] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-8 motion-safe:duration-700">
      {/* No number yet: just the name */}
      {code && (
        <p data-gender={c.gender} className={cn("whitespace-nowrap py-[calc(0.6*var(--u))] text-[length:calc(4.4*var(--u))] font-extrabold leading-none tabular-nums", css.code)}>
          {code}
        </p>
      )}
      <h1 className={cn("line-clamp-3 text-balance break-words pb-[0.1em] font-extrabold", code && "mt-[calc(1.4*var(--u))]", nameSize(c.name))}>{c.name}</h1>
      <p className="mt-[calc(0.4*var(--u))] line-clamp-2 text-[length:calc(3*var(--u))] font-bold leading-[1.6]">{c.major}</p>
    </div>
  );
}

/** One candidate's photos, one after another. Each fades in over the last, so there is never a gap. */
function Slideshow({ who, photos, playing, seconds }: { who: string; photos?: string[]; playing: boolean; seconds: number }) {
  const count = photos?.length ?? 0;
  const [slide, setSlide] = useState({ who, n: 0 });
  const n = slide.who === who ? slide.n : 0;
  // Spread over the candidate's time, but never a flicker
  const each = Math.max(2500, seconds > 0 && count > 0 ? (seconds * 1000) / count : 3000);
  useEffect(() => {
    if (!playing || count < 2) return;
    const id = setTimeout(() => setSlide({ who, n: n + 1 }), each);
    return () => clearTimeout(id);
  }, [playing, count, who, n, each]);

  const src = count > 0 ? photos![n % count] : undefined;
  const top = `${who} ${src ?? ""}`;
  const [layers, setLayers] = useState([{ id: 0, key: top, src }]);
  const last = layers[layers.length - 1];
  if (last.key !== top) setLayers([last, { id: last.id + 1, key: top, src }]);
  return layers.map((l, i) => (
    <Picture key={l.id} src={l.src} className={cn("absolute inset-0 h-full w-full", i > 0 && "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-1000")} />
  ));
}

/** A candidate's photo. Until it can be shown, the university logo is in its place, never an empty box. */
function Picture({ src, className }: { src?: string; className: string }) {
  const [broken, setBroken] = useState<string>();
  // The big screen's own copies (blob:) are complete already
  const [loaded, setLoaded] = useState<string>();
  const shown = Boolean(src) && broken !== src;
  return (
    <span className={cn("block overflow-hidden", className)}>
      {!(shown && (loaded === src || src?.startsWith("blob:"))) && (
        <span className="absolute inset-0 grid place-items-center bg-candidate-male-800">
          <Seal className="w-[62%]" />
        </span>
      )}
      {shown && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" onLoad={() => setLoaded(src)} onError={() => setBroken(src)} className="relative h-full w-full object-cover" />
      )}
    </span>
  );
}

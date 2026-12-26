"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { GraduationCap, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useEventPaths } from "@/lib/event";
import Photo from "./site/Photo";
import { REACTIONS } from "@/lib/cheers";
import { cn } from "@/lib/utils";

export type CardMix = { reactions: Partial<Record<string, number>>; cheers: number };

type CardCandidate = {
  _id: string;
  slug?: string;
  name: string;
  major: string;
  gender: "male" | "female";
  profileImage: string;
  intro?: string;
  age?: number;
  height?: number;
  weight?: number;
  hobbies?: string[];
};

// Phones: the panel slides up once the card is on screen (and drops away again
// when it leaves, so it rises again as you scroll back). Larger screens: on
// hover or keyboard focus.
function useIsPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return phone;
}

// The production home card: a portrait photo, and a frosted glass panel with the
// candidate's details that slides up from the bottom. Adds the finalist badge, the
// reaction chip (top kinds + total) and, in the panel, the cheer count.
export default function CandidateCard({
  candidate,
  isFinalist = false,
  priority = false,
  mix,
  title,
  faculty,
}: {
  candidate: CardCandidate;
  isFinalist?: boolean;
  priority?: boolean;
  mix?: CardMix;
  /** King, Queen…, once the results are out */
  title?: string;
  /** Short name, where candidates of several faculties are together */
  faculty?: string;
}) {
  const t = useTranslations("common");
  const male = candidate.gender === "male";
  const phone = useIsPhone();
  const reduce = useReducedMotion();
  const paths = useEventPaths();
  const [hovered, setHovered] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const ref = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!phone || !ref.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry.isIntersecting) timer = setTimeout(() => setOnScreen(true), 250);
        else setOnScreen(false);
      },
      { threshold: 0.35 }
    );
    io.observe(ref.current);
    return () => {
      clearTimeout(timer);
      io.disconnect();
    };
  }, [phone]);

  const open = phone ? onScreen : hovered;
  const reactionTotal = mix ? Object.values(mix.reactions).reduce<number>((a, n) => a + (n ?? 0), 0) : 0;
  const cheerTotal = mix?.cheers ?? 0;
  const hobbies = candidate.hobbies ?? [];
  const stats = [
    candidate.age ? `${candidate.age} ${t("yrs")}` : null,
    candidate.height ? `${candidate.height} ${t("cm")}` : null,
    candidate.weight ? `${candidate.weight} ${t("lb")}` : null,
  ].filter(Boolean);

  return (
    <Link
      ref={ref}
      href={paths.candidate(candidate.slug || candidate._id)}
      prefetch
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={cn(
        "group relative block overflow-hidden rounded-xl border bg-white shadow-md transition-all duration-300 hover:shadow-xl motion-safe:hover:scale-[1.02]",
        male ? "border-candidate-male-100/60" : "border-candidate-female-100/60"
      )}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden">
        {/* The photo lifts a little as the panel comes up, so the face stays in view */}
        <div className={cn("absolute inset-0 transition-transform duration-500 ease-out", open && !reduce && "-translate-y-[10%]")}>
          <Photo
            src={candidate.profileImage}
            name={candidate.name}
            priority={priority}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="h-full w-full"
          />
        </div>

        {(isFinalist || title || faculty || reactionTotal > 0 || cheerTotal > 0) && (
          <div className="absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-1.5">
            {(title || faculty) && (
              <span className="flex flex-wrap gap-1.5">
                {title && (
                  <span className="rounded-full bg-gradient-to-r from-amber-400 to-amber-500 px-2.5 py-1 text-xs font-semibold text-amber-950 shadow-md">{title}</span>
                )}
                {faculty && <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-candidate-male-700 shadow-md">{faculty}</span>}
              </span>
            )}
            {isFinalist && (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-400 to-amber-500 px-2.5 py-1 text-xs font-semibold text-amber-950 shadow-md">
                <span aria-hidden>👑</span>
                {t("finalist")}
              </span>
            )}
            {(reactionTotal > 0 || cheerTotal > 0) && (
              <span className="ml-auto flex shrink-0 flex-col items-end gap-1">
                {reactionTotal > 0 && <ReactionChip reactions={mix!.reactions} total={reactionTotal} male={male} />}
                {cheerTotal > 0 && <CommentChip count={cheerTotal} male={male} />}
              </span>
            )}
          </div>
        )}

        <AnimatePresence>
          {open && (
            <motion.div
              key="panel"
              initial={reduce ? { opacity: 0 } : { y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { y: "100%", opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
              className="absolute inset-x-0 bottom-0 z-10"
            >
              <div className="relative border-t border-white/30 bg-white/80 shadow-[0_-8px_32px_rgba(0,0,0,0.10)] backdrop-blur-xl md:bg-white/75">
                <div
                  className={cn(
                    "absolute inset-0 bg-gradient-to-b to-transparent opacity-40",
                    male ? "from-candidate-male-500/15" : "from-candidate-female-500/15"
                  )}
                />
                <div className="relative space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2
                      className={cn(
                        "min-w-0 truncate bg-gradient-to-r bg-clip-text text-lg font-bold text-transparent",
                        male ? "from-candidate-male-600 to-candidate-male-800" : "from-candidate-female-600 to-candidate-female-800"
                      )}
                    >
                      {candidate.name}
                    </h2>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    {stats.length > 0 && (
                      <p className="flex min-w-0 items-center gap-2 truncate text-xs text-gray-700">
                        {stats.map((s, i) => (
                          <span key={i} className="flex items-center gap-2">
                            {i > 0 && <span aria-hidden>•</span>}
                            {s}
                          </span>
                        ))}
                      </p>
                    )}
                    <p className="flex shrink-0 items-center gap-1.5">
                      <GraduationCap className={cn("h-3.5 w-3.5", male ? "text-candidate-male-500" : "text-candidate-female-500")} />
                      <span className={cn("text-sm font-medium", male ? "text-candidate-male-700" : "text-candidate-female-700")}>
                        {candidate.major}
                      </span>
                    </p>
                  </div>
                  {candidate.intro && <p className="line-clamp-2 text-xs leading-relaxed text-gray-700">{candidate.intro}</p>}
                  {hobbies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {hobbies.slice(0, 2).map((h, i) => (
                        <span
                          key={i}
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-xs font-medium",
                            male
                              ? "border-candidate-male-200/60 bg-candidate-male-100/80 text-candidate-male-700"
                              : "border-candidate-female-200/60 bg-candidate-female-100/80 text-candidate-female-700"
                          )}
                        >
                          {h}
                        </span>
                      ))}
                      {hobbies.length > 2 && (
                        <span className="rounded-md border border-gray-200/60 bg-gray-100/80 px-2 py-0.5 text-xs font-medium text-gray-700">
                          +{hobbies.length - 2}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Colour line along the bottom on hover */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 z-30 h-0.5 bg-gradient-to-r opacity-0 transition-opacity duration-300 group-hover:opacity-100",
          male ? "from-candidate-male-500 to-candidate-female-400" : "from-candidate-female-500 to-candidate-male-400"
        )}
      />
    </Link>
  );
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const TOP = 3;

// One compact pill: the top 3 reaction kinds (most first), then +N for the total
// number of reactions, e.g. 🔥👏❤️+9.
function ReactionChip({
  reactions,
  total,
  male,
}: {
  reactions: CardMix["reactions"];
  total: number;
  male: boolean;
}) {
  const t = useTranslations("cheers");
  const top = REACTIONS.map((r, i) => ({ ...r, i, n: reactions[r.kind] ?? 0 }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .slice(0, TOP);

  return (
    <span
      role="img"
      aria-label={t("cardReactions", { n: total, list: top.map((r) => t(r.kind)).join(", ") })}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/85 py-1 pl-2 pr-2.5 text-xs shadow-md ring-1 ring-black/5 backdrop-blur-md"
    >
      <span aria-hidden className="flex items-center gap-px text-[13px] leading-none">
        {top.map((r) => (
          <span key={r.kind}>{r.emoji}</span>
        ))}
      </span>
      {/* No exact numbers: just "+9" once the reactions add up to more than 9 */}
      {total > 9 && (
        <span
          aria-hidden
          className={cn("font-bold tabular-nums", male ? "text-candidate-male-700" : "text-candidate-female-700")}
        >
          +9
        </span>
      )}
    </span>
  );
}

// Under the reactions: how many comments (cheers) the candidate has, 99+ at most.
function CommentChip({ count, male }: { count: number; male: boolean }) {
  const t = useTranslations("cheers");
  return (
    <span
      role="img"
      aria-label={t("cardComments", { n: count })}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/85 py-1 pl-2 pr-2.5 text-xs shadow-md ring-1 ring-black/5 backdrop-blur-md"
    >
      <MessageCircle aria-hidden className={cn("h-3.5 w-3.5", male ? "text-candidate-male-600" : "text-candidate-female-600")} />
      <span aria-hidden className={cn("font-bold tabular-nums", male ? "text-candidate-male-700" : "text-candidate-female-700")}>
        {count > 99 ? "99+" : count}
      </span>
    </span>
  );
}

"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { ArrowRight, Clock, Lock, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { normalizeRound, type StoredRound } from "@/convex/rounds";
import { candidateTheme, type Gender } from "./theme";

type Tone = Gender | "both";

const both = {
  closedButton:
    "border-gray-300 bg-gradient-to-r from-candidate-male-50 via-candidate-female-50 to-candidate-male-50 text-gray-500",
  note: "border-gray-200 bg-white text-gray-900",
  noteIcon: "bg-gradient-to-br from-candidate-male-100 to-candidate-female-100 text-candidate-male-700",
  focus: "focus-visible:ring-candidate-male-500",
};

const toneOf = (tone: Tone) => (tone === "both" ? both : candidateTheme[tone]);

/**
 * The Vote button while students can't vote: it stays where the real button
 * would be, looks switched off, and says why when tapped, hovered or focused.
 * It is not a disabled <button> (that would swallow the tap), but aria-disabled.
 */
export default function ClosedVoteButton({
  label,
  round,
  tone,
  className,
}: {
  label: string;
  round?: StoredRound | null;
  tone: Tone;
  className?: string;
}) {
  const t = useTranslations("voteStatus");
  const th = toneOf(tone);
  const id = useId();
  const reduce = useReducedMotion();
  const nudge = useAnimationControls();
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const show = hover || pinned;
  const box = useRef<HTMLDivElement>(null);

  // A tap anywhere else puts the note away again
  useEffect(() => {
    if (!pinned) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setPinned(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [pinned]);

  const r = normalizeRound(round);
  const next = r === "first" ? null : t(r);
  const Icon = r === "preview" ? Clock : r === "result" ? Trophy : Lock;
  const ButtonIcon = r === "preview" ? Clock : Lock;

  const tap = () => {
    setPinned((p) => !p);
    if (!reduce) nudge.start({ x: [0, -5, 5, -3, 3, 0], transition: { duration: 0.36 } });
  };

  return (
    <div
      ref={box}
      className={cn("relative", className)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setPinned(false);
          setHover(false);
        }
      }}
    >
      <motion.button
        type="button"
        animate={nudge}
        aria-disabled="true"
        aria-describedby={id}
        aria-expanded={show}
        onClick={tap}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setHover(true)}
        onBlur={() => setHover(false)}
        className={cn(
          "flex h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border-2 border-dashed px-5 text-base font-semibold",
          "outline-none ring-offset-2 transition-colors focus-visible:ring-2",
          th.closedButton,
          th.focus
        )}
      >
        <ButtonIcon className="h-4 w-4 shrink-0" aria-hidden />
        {label}
      </motion.button>
      <span id={id} className="sr-only">
        {t("closed")}. {next}
      </span>

      <AnimatePresence>
        {show && (
          <motion.div
            initial={{ opacity: 0, y: reduce ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -4 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            // Phones: in the flow, so it pushes content down instead of covering it.
            // Desktop: a popover, so hovering doesn't shift the page.
            className="relative pt-3 md:absolute md:inset-x-0 md:top-full md:z-20"
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
          >
            <div className={cn("relative flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left shadow-lg shadow-gray-900/5", th.note)}>
              <span
                aria-hidden
                className={cn("absolute -top-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t", th.note)}
              />
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full", th.noteIcon)} aria-hidden>
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 text-sm leading-relaxed">
                <p className="font-semibold">{t("closed")}</p>
                {next && <p className="opacity-80">{next}</p>}
                {r === "result" && (
                  <Link
                    href="/results"
                    className="-my-2 inline-flex min-h-11 items-center gap-1 font-semibold underline-offset-4 hover:underline"
                  >
                    {t("seeResults")}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

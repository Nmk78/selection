"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useEventPaths } from "@/lib/event";
import { cn } from "@/lib/utils";
import { isStudentVoting, resultsOut, type StoredRound } from "@/convex/rounds";
import ClosedVoteButton from "@/components/candidate/ClosedVoteButton";

type Gender = "male" | "female";

// The way in to voting takes the colour of the vote that is left: blue for
// King & Prince, teal for Queen & Princess, the site's blue when both are
const cta: Record<Gender | "both", string> = {
  both: "bg-candidate-male-600 hover:bg-candidate-male-700",
  male: "bg-candidate-male-600 hover:bg-candidate-male-700",
  female: "bg-candidate-female-700 hover:bg-candidate-female-800",
};

// ClosedVoteButton is styled for candidate pages; here it sits under the pass,
// so it is reshaped (through its className only) into a quiet, solid, switched-off bar
const closed = cn(
  "[&>button]:h-14 [&>button]:rounded-2xl [&>button]:border [&>button]:border-solid [&>button]:border-gray-200",
  "[&>button]:bg-none [&>button]:bg-[hsl(220_33%_96%)] [&>button]:text-gray-500 [&>button]:shadow-[inset_0_1px_2px_hsl(224_50%_25%/0.06)]",
  "[&>button]:focus-visible:ring-candidate-male-500"
);

/** Under the pass, once a key is found: one line on what's left, and the way on */
export default function NextStep({
  maleUsed,
  femaleUsed,
  round,
  roundKnown,
  savedHere,
  asking,
  onCheckAnother,
}: {
  maleUsed: boolean;
  femaleUsed: boolean;
  round?: StoredRound | null;
  roundKnown: boolean;
  /** This key is the one saved on the device (else it's kept for this tab only) */
  savedHere: boolean;
  /** The pass is asking whether to save the key, which already says where it's kept */
  asking: boolean;
  onCheckAnother: () => void;
}) {
  const t = useTranslations("check");
  const tc = useTranslations("common");
  const my = useLocale() === "my";
  const reduce = useReducedMotion();
  const paths = useEventPaths();

  const maleLeft = !maleUsed;
  const femaleLeft = !femaleUsed;
  const left = (maleLeft ? 1 : 0) + (femaleLeft ? 1 : 0);
  const only: Gender | null = left === 1 ? (maleLeft ? "male" : "female") : null;
  const tone = only ?? "both";

  const summary =
    left === 2
      ? t("twoLeft")
      : left === 1
        ? t("oneLeft", { title: tc(only === "male" ? "kingPrince" : "queenPrincess") })
        : t("allUsed");

  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut", delay: reduce ? 0 : 0.25 }}
      className="space-y-4"
    >
      <p className={cn("px-1 text-[15px] font-medium text-gray-800", my ? "leading-7" : "leading-relaxed")}>{summary}</p>

      {left === 0 ? (
        resultsOut(round) ? (
          <Link
            href={paths.results}
            className="group flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-candidate-male-600 px-5 text-base font-semibold text-white transition-colors hover:bg-candidate-male-700 focus-visible:outline-offset-4"
          >
            {t("seeResults")}
            <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
          </Link>
        ) : null
      ) : !roundKnown ? (
        <div className="h-14 rounded-2xl bg-gray-200/70 motion-safe:animate-pulse" aria-hidden />
      ) : !isStudentVoting(round) ? (
        <ClosedVoteButton label={t("voteNow")} round={round} tone={tone} className={closed} />
      ) : (
        <div className="space-y-2.5">
          <Link
            href={only ? `${paths.home}?filter=${only}` : paths.home}
            className={cn(
              "group relative flex h-14 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl px-5 text-base font-semibold text-white",
              "shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(0_0_0/0.15),0_10px_24px_-10px_rgb(15_30_80/0.5)]",
              "transition-[background-color,transform] duration-200 active:scale-[0.985] focus-visible:outline-offset-4",
              cta[tone]
            )}
          >
            {t("voteNow")}
            <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
          </Link>
          {!asking && (
            <p className={cn("px-1 text-sm text-gray-600", my ? "leading-6" : "leading-relaxed")}>
              {savedHere ? t("keyRememberedSaved") : t("keyRemembered")}
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onCheckAnother}
        className="-ml-1 inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-sm font-semibold text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-950 hover:decoration-gray-500"
      >
        {t("checkAnother")}
      </button>
    </motion.div>
  );
}

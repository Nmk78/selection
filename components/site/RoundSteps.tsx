"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { StoredRound, normalizeRound, resultsOut } from "@/convex/rounds";

// Students → Judges → Results, with the current stage dark. The 7-step round
// timeline folds into these 3: First preview / vote are Students, everything
// from First close to Second close is Judges, Result is Results.
export function Steps({ round }: { round?: StoredRound | null }) {
  const t = useTranslations("home");
  const steps = [t("stepVoting"), t("stepJudge"), t("stepResult")];
  const at =
    round === undefined || round === null
      ? -1
      : resultsOut(round)
        ? 2
        : normalizeRound(round) === "preview" || normalizeRound(round) === "first"
          ? 0
          : 1;
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
      {steps.map((label, i) => (
        <li key={label} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden className="h-px w-4 bg-gray-300" />}
          <span
            aria-current={i === at ? "step" : undefined}
            className={cn(
              i === at ? "rounded-full bg-gray-900 px-2.5 py-0.5 text-white" : i < at ? "text-gray-700" : "text-gray-400"
            )}
          >
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}

"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const button =
  "inline-flex h-11 cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-offset-2";

/**
 * The foot of the pass once a key is found: asks whether to keep the key on
 * this device (or to swap out a different saved key), then says it's saved.
 */
export default function SavePrompt({
  mode,
  savedMasked,
  onSave,
  onNotNow,
}: {
  mode: "ask" | "replace" | "saved";
  savedMasked?: string;
  onSave: () => void;
  onNotNow: () => void;
}) {
  const t = useTranslations("check");
  const my = useLocale() === "my";
  const reduce = useReducedMotion();
  const lead = my ? "leading-6" : "leading-snug";

  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut", delay: reduce ? 0 : 0.35 }}
      className="relative border-t border-[hsl(220_25%_90%)] bg-white/75 px-5 py-4 backdrop-blur-sm sm:px-6"
    >
      {mode === "saved" ? (
        <p className={cn("flex items-center gap-2 text-sm font-medium text-gray-700", lead)}>
          <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
          {t("savedDone")}
        </p>
      ) : (
        <div role="group" aria-labelledby="save-title">
          <p id="save-title" className={cn("text-[15px] font-semibold text-gray-950", lead)}>
            {mode === "replace" ? t("replaceTitle") : t("saveTitle")}
          </p>
          <p className={cn("mt-1 text-sm text-gray-600", my ? "leading-6" : "leading-relaxed")}>
            {mode === "replace" ? t("replaceBody", { saved: savedMasked ?? "" }) : t("saveBody")}{" "}
            <span className="text-gray-700">{t("saveCaution")}</span>
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onSave}
              className={cn(
                button,
                "bg-candidate-male-50 text-candidate-male-800 ring-1 ring-inset ring-candidate-male-200 hover:bg-candidate-male-100"
              )}
            >
              {mode === "replace" ? t("replaceKey") : t("saveKey")}
            </button>
            <button type="button" onClick={onNotNow} className={cn(button, "text-gray-600 hover:bg-gray-100 hover:text-gray-900")}>
              {t("notNow")}
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** The three rules of a key, set as a quiet numbered list between hairlines */
export default function HowItWorks({ className }: { className?: string }) {
  const t = useTranslations("check");
  const my = useLocale() === "my";
  const items = [t("how1"), t("how2"), t("how3")];
  return (
    <section aria-labelledby="how-title" className={className}>
      <h2
        id="how-title"
        className={cn("text-xs font-semibold text-gray-500", my ? "leading-6" : "uppercase tracking-[0.12em]")}
      >
        {t("howTitle")}
      </h2>
      <ol className="mt-3 border-b border-gray-200/80">
        {items.map((text, i) => (
          <li
            key={i}
            className={cn(
              "grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 border-t border-gray-200/80 py-4 text-[15px] text-gray-700",
              my ? "leading-7" : "leading-relaxed"
            )}
          >
            <span aria-hidden className="pt-px font-code text-xs font-semibold tabular-nums leading-[inherit] text-gray-400">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

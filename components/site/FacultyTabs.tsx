"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { type LiveEvent, facultyPath } from "@/lib/event";
import { cn } from "@/lib/utils";

// Plain words with the nav's thin blue-to-teal line under the chosen one. Shared
// by every place that picks a faculty (home page, results, past years).
export const tabRow =
  "flex gap-6 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
export const tabLook = (on: boolean) =>
  cn(
    "relative inline-flex h-11 shrink-0 items-center whitespace-nowrap text-[15px] font-medium outline-none transition-colors duration-200",
    "after:absolute after:inset-x-0 after:bottom-1 after:h-[2px] after:origin-left after:rounded-full after:bg-gradient-to-r after:from-candidate-male-500 after:to-candidate-female-400 after:transition-transform after:duration-200 after:content-[''] motion-reduce:after:transition-none",
    "focus-visible:text-candidate-male-700 focus-visible:underline focus-visible:underline-offset-4",
    on ? "text-candidate-male-700 after:scale-x-100" : "text-slate-500 after:scale-x-0 hover:text-slate-900"
  );

/** All · FCS · FCE …: only when more than one faculty has a live event. Scrolls sideways on phones. */
export default function FacultyTabs({ live, current, results }: { live?: LiveEvent[]; current?: string; results?: boolean }) {
  const t = useTranslations("home");
  const my = useLocale() === "my";
  if (!live || live.length < 2) return null;
  const tail = results ? "/results" : "";
  const tabs = [
    { id: undefined, label: t("filterAll"), title: undefined, href: results ? "/results" : "/" },
    ...live.flatMap((r) => (r.faculty ? [{ id: r.faculty._id as string, label: r.faculty.short, title: (my && r.faculty.nameMy) || r.faculty.name, href: facultyPath(r.faculty.slug) + tail }] : [])),
  ];
  return (
    <nav aria-label={t("faculties.choose")} className="mx-auto w-full max-w-7xl lg:px-4">
      <ul className={cn(tabRow, "px-4 pt-1 lg:px-0")}>
        {tabs.map((tab) => (
          <li key={tab.id ?? "all"} className="shrink-0">
            <Link
              href={tab.href}
              prefetch
              aria-current={tab.id === current ? "page" : undefined}
              className={tabLook(tab.id === current)}
            >
              {tab.title ? (
                <>
                  {/* The full name where there is room for it */}
                  <span className="md:hidden">{tab.label}</span>
                  <span className="hidden md:inline">{tab.title}</span>
                </>
              ) : (
                tab.label
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

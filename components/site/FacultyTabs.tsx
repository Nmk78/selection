"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { type LiveEvent, facultyPath } from "@/lib/event";
import { cn } from "@/lib/utils";

const pill =
  "inline-flex h-11 items-center whitespace-nowrap rounded-xl border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candidate-male-500 focus-visible:ring-offset-2";

/** All · FCS · FCE …: only when more than one faculty has a live event. Scrolls sideways on phones. */
export default function FacultyTabs({ live, current, results }: { live?: LiveEvent[]; current?: string; results?: boolean }) {
  const t = useTranslations("home");
  if (!live || live.length < 2) return null;
  const tail = results ? "/results" : "";
  const tabs = [
    { id: undefined, label: t("filterAll"), title: undefined, href: results ? "/results" : "/" },
    ...live.flatMap((r) => (r.faculty ? [{ id: r.faculty._id as string, label: r.faculty.short, title: r.faculty.name, href: facultyPath(r.faculty.slug) + tail }] : [])),
  ];
  return (
    <nav aria-label={t("faculties.choose")} className="mx-auto w-full max-w-7xl lg:px-4">
      <ul className="flex gap-2 overflow-x-auto px-4 py-3 [-ms-overflow-style:none] [scrollbar-width:none] lg:px-0 [&::-webkit-scrollbar]:hidden">
        {tabs.map((tab) => (
          <li key={tab.id ?? "all"} className="shrink-0">
            <Link
              href={tab.href}
              prefetch
              title={tab.title}
              aria-current={tab.id === current ? "page" : undefined}
              className={cn(
                pill,
                tab.id === current
                  ? "border-transparent bg-candidate-male-700 text-white"
                  : "border-candidate-male-200/70 bg-gradient-to-r from-candidate-male-50 to-candidate-female-50/60 text-candidate-male-700 hover:border-candidate-male-400"
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

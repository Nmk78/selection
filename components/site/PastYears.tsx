"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";

// The year in the event's name ("2026 PU Myeik"): some were typed in years later
const yearOf = (a: { title: string; createdAt: number }) => /\b20\d\d\b/.exec(a.title)?.[0] ?? String(new Date(a.createdAt).getFullYear());

/** Every published event of earlier years, by year. `facultyId`: only that faculty's. */
export default function PastYears({ facultyId }: { facultyId?: string }) {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const archives = useQuery(api.archive.getArchiveMetadatas)?.data ?? [];
  const faculties = useQuery(api.faculties.list) ?? [];
  const [picked, setPicked] = useState<string>();
  const only = facultyId ?? picked;

  const present = faculties.filter((f) => archives.some((a) => a.facultyId === f._id));
  const shown = archives.filter((a) => !only || a.facultyId === only);
  if (shown.length === 0) return null;
  const years = [...new Set(shown.map(yearOf))].sort().reverse();
  const shortOf = new Map(faculties.map((f) => [f._id, f.short]));

  return (
    <section aria-labelledby="past-years" className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 md:px-8">
      <div className="border-t border-candidate-male-100 pt-6">
        <h2 id="past-years" className="text-lg font-semibold text-gray-900">
          {t("faculties.pastYears")}
        </h2>
        {!facultyId && present.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto" role="group" aria-label={t("faculties.choose")}>
            {[{ _id: undefined, short: t("filterAll") }, ...present].map((f) => (
              <button
                key={f._id ?? "all"}
                type="button"
                aria-pressed={picked === f._id}
                onClick={() => setPicked(f._id)}
                className={cn(
                  "h-11 shrink-0 rounded-xl border px-4 text-sm font-semibold transition-colors",
                  picked === f._id ? "border-transparent bg-candidate-male-700 text-white" : "border-candidate-male-200/70 text-candidate-male-700 hover:border-candidate-male-400"
                )}
              >
                {f.short}
              </button>
            ))}
          </div>
        )}
        <dl className="mt-3 divide-y divide-gray-100">
          {years.map((year) => (
            <div key={year} className="flex gap-6 py-1.5">
              <dt className="flex h-11 w-12 shrink-0 items-center font-semibold tabular-nums text-candidate-male-700">{year}</dt>
              <dd className="flex min-w-0 flex-wrap gap-x-6">
                {shown
                  .filter((a) => yearOf(a) === year)
                  .map((a) => (
                    <Link
                      key={a._id}
                      href={`/archive/${a.slug || a._id}`}
                      className="inline-flex min-h-11 items-center gap-2 text-[15px] text-gray-700 underline-offset-4 hover:text-gray-900 hover:underline"
                    >
                      {a.title || tc("untitled")}
                      {!only && present.length > 1 && a.facultyId && <span className="text-xs text-gray-500">{shortOf.get(a.facultyId)}</span>}
                    </Link>
                  ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

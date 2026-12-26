"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { LiveDot, PUBLIC, STATES } from "@/app/HomeContent";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { type StoredRound, normalizeRound } from "@/convex/rounds";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";

export type Door = { id: string; name: string; round?: StoredRound; href: string; photos: string[] };

// Asked once per visit (until the tab closes), so coming back to the home page doesn't ask again
const ASKED = "pu_faculty_asked";

/** On arriving at the shared home page: which faculty are you here for? Closing it shows everyone. */
export default function FacultyDoors({ doors }: { doors: Door[] }) {
  const t = useTranslations("home");
  const my = useLocale() === "my";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(ASKED)) return;
    } catch {
      return; // Can't remember the answer, so it would ask every time
    }
    setOpen(true);
  }, []);

  const change = (next: boolean) => {
    setOpen(next);
    if (next) return;
    try {
      sessionStorage.setItem(ASKED, "1");
    } catch {}
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent
        // Focus the popup itself, so no choice looks picked already
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        className="flex max-h-[92svh] w-[calc(100vw-1.5rem)] max-w-4xl flex-col gap-4 rounded-2xl p-4 focus:outline-none md:p-6"
      >
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className={cn("text-xl font-semibold text-gray-900 md:text-2xl", my ? "leading-relaxed" : "tracking-tight")}>{t("faculties.which")}</DialogTitle>
          <DialogDescription className="sr-only">{t("faculties.choose")}</DialogDescription>
        </DialogHeader>
        <ul className={cn("grid min-h-0 gap-3 overflow-y-auto rounded-xl md:grid-cols-2", doors.length > 2 && "lg:grid-cols-3")}>
          {doors.map((d) => {
            const state = PUBLIC[normalizeRound(d.round)];
            const { icon: Icon, live, label } = STATES[state];
            return (
              <li key={d.id}>
                <Link
                  href={d.href}
                  prefetch
                  onClick={() => change(false)}
                  className="group relative block h-[31svh] min-h-[210px] overflow-hidden rounded-xl bg-candidate-male-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white md:h-[52svh] md:max-h-[480px]"
                >
                  <span className="absolute inset-0 grid auto-cols-fr grid-flow-col">
                    {d.photos.map((src) => (
                      <span key={src} className="relative overflow-hidden">
                        <Image
                          src={src}
                          alt=""
                          fill
                          // The page behind is covered, so these come first
                          priority
                          fetchPriority="high"
                          sizes="(max-width: 768px) 50vw, 220px"
                          className="object-cover object-[50%_25%] transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                        />
                      </span>
                    ))}
                  </span>
                  <span className="absolute inset-0 bg-gradient-to-t from-candidate-male-900 via-candidate-male-900/40 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-4 text-white md:p-5">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {live ? <LiveDot /> : Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden />}
                      {t(live ? "statusVoting" : label)}
                    </span>
                    <span className="mt-0.5 flex items-end justify-between gap-3">
                      <span className={cn("text-xl font-semibold md:text-2xl", my ? "leading-relaxed" : "leading-tight tracking-tight")}>{d.name}</span>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-candidate-male-700">
                        <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => change(false)}
          className="min-h-11 shrink-0 rounded-xl text-[15px] font-semibold text-candidate-male-700 transition-colors hover:bg-candidate-male-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candidate-male-500"
        >
          {t("faculties.everyone")}
        </button>
      </DialogContent>
    </Dialog>
  );
}

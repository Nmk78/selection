"use client";

/*
 * Site-wide announcement banner, shown under the nav.
 *
 * Layout (one row: type badge, message, optional link, controls, close with a
 * screen-reader label) is adapted from HyperUI's "Announcements" banner with a
 * dismiss button.
 *   Source: https://www.hyperui.dev/components/marketing/announcements
 *   Licence: MIT, Copyright (c) Mark Mead
 * The glass backdrop, light sweep and bottom beam live in
 * components/announcement/BannerGlow.tsx (adapted from Magic UI, MIT).
 *
 * Behaviour:
 * - Every active announcement is shown, one at a time. With more than one, they
 *   rotate every 7 s; rotation pauses on hover, on keyboard focus, while a long
 *   message is expanded, when the tab is hidden, and is off with reduced motion.
 *   Prev/next buttons and an "1/3" counter let people step through by hand.
 * - Long messages are clamped to two lines; tapping the text shows it in full.
 * - A web address in the message becomes an "Open" button.
 * - Close hides every announcement currently in the banner. It is remembered in
 *   localStorage per announcement id + updatedAt, so an edited or new
 *   announcement shows again.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  PartyPopper,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";
import BannerGlow from "@/components/announcement/BannerGlow";
import { readDismissed, splitLink, versionKey, writeDismissed } from "@/components/announcement/dismissed";

const ROTATE_MS = 7000;

type Kind = "info" | "important" | "warning" | "success";

const KINDS: Record<Kind, { icon: typeof Sparkles; badge: string; label: "typeInfo" | "typeImportant" | "typeWarning" | "typeSuccess" }> = {
  info: { icon: Sparkles, badge: "bg-white/20 text-white ring-white/40", label: "typeInfo" },
  important: { icon: Megaphone, badge: "bg-rose-500 text-white ring-rose-200/70", label: "typeImportant" },
  warning: { icon: TriangleAlert, badge: "bg-amber-300 text-amber-950 ring-amber-100/80", label: "typeWarning" },
  success: { icon: PartyPopper, badge: "bg-emerald-400 text-emerald-950 ring-emerald-100/80", label: "typeSuccess" },
};

// Focus ring on the dark gradient: white ring with a small gap.
const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-1 focus-visible:ring-offset-candidate-male-700";
// 44px hit area around a smaller visible glass chip.
const hit = cn("group flex h-11 shrink-0 items-center justify-center rounded-full", focusRing);
const chip =
  "flex items-center justify-center rounded-full bg-white/15 ring-1 ring-inset ring-white/30 backdrop-blur-sm transition-colors group-hover:bg-white/25 group-active:bg-white/30";

export default function AnnouncementsBanner() {
  const t = useTranslations("announcement");
  const reduce = useReducedMotion() ?? false;
  const announcements = useQuery(api.announcements.getActive);

  // null until read from localStorage on the client
  const [dismissed, setDismissed] = useState<Set<string> | null>(null);
  useEffect(() => setDismissed(readDismissed()), []);

  const visible = useMemo(
    () => (announcements && dismissed ? announcements.filter((a) => !dismissed.has(versionKey(a))) : []),
    [announcements, dismissed],
  );
  const count = visible.length;

  const [index, setIndex] = useState(0);
  const safeIndex = count ? index % count : 0;
  const current = visible[safeIndex];

  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);

  useEffect(() => {
    const onVis = () => setPageHidden(document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const paused = hovered || focused || expanded || pageHidden || reduce;

  const go = useCallback(
    (step: number) => {
      if (count < 2) return;
      setExpanded(false);
      setIndex((i) => (((i % count) + step) % count + count) % count);
    },
    [count],
  );

  // Timer restarts after every change, so a manual step gets a full 7 s too.
  useEffect(() => {
    if (paused || count < 2) return;
    const id = window.setTimeout(() => go(1), ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [paused, count, safeIndex, go]);

  // Is the message cut off at two lines? A callback ref, because the rotating
  // <p> is swapped for a new element after the old one's exit animation.
  const [textEl, setTextEl] = useState<HTMLParagraphElement | null>(null);
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    if (!textEl || expanded) return;
    const measure = () => setClamped(textEl.scrollHeight > textEl.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(textEl);
    return () => ro.disconnect();
  }, [textEl, expanded, current?.message]);

  const close = () => {
    if (!announcements) return;
    setDismissed(writeDismissed(visible.map(versionKey), announcements.map(versionKey)));
    setIndex(0);
    setExpanded(false);
  };

  const parts = current ? splitLink(current.message) : null;
  const kind = KINDS[(current?.type as Kind) ?? "info"] ?? KINDS.info;
  const Icon = kind.icon;
  const isExternal = (href: string) => {
    try {
      return new URL(href).origin !== window.location.origin;
    } catch {
      return true;
    }
  };
  const position = t("position", { current: safeIndex + 1, total: count });
  const canToggle = clamped || expanded;

  const text = (
    <motion.p
      key={current?._id}
      ref={setTextEl}
      initial={{ opacity: 0, y: reduce ? 0 : 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduce ? 0 : -10 }}
      transition={{ duration: reduce ? 0.12 : 0.28, ease: "easeOut" }}
      className={cn(
        "break-words text-left text-[13px] font-semibold leading-[1.6] text-white [text-shadow:0_1px_2px_rgb(15_40_110/0.35)] sm:text-sm",
        !expanded && "line-clamp-2",
      )}
    >
      {parts?.text}
    </motion.p>
  );

  return (
    <AnimatePresence initial={false}>
      {current && parts && (
        <motion.section
          key="announcements"
          role="region"
          aria-label={t("region")}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="relative isolate w-full overflow-hidden text-white"
          onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
          }}
        >
          <BannerGlow animate={!reduce} />

          <div
            className={cn(
              "mx-auto flex min-h-12 max-w-7xl gap-1 py-0.5 pl-2.5 pr-0.5 sm:min-h-[52px] sm:gap-2 sm:px-6 xl:px-8",
              expanded ? "items-start [&>span:first-child]:mt-2" : "items-center",
            )}
          >
            {/* Type badge: icon only on phones, icon + word from sm */}
            <span
              className={cn(
                "flex h-7 shrink-0 items-center gap-1.5 rounded-full px-1.5 text-xs font-bold shadow-sm shadow-candidate-male-900/20 ring-1 ring-inset sm:px-2.5",
                kind.badge,
              )}
            >
              <Icon aria-hidden className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">{t(kind.label)}</span>
            </span>

            {/* Message (live only when not auto-rotating, so it isn't read out every 7 s) */}
            <div className="min-w-0 flex-1" aria-live={paused || count < 2 ? "polite" : "off"} aria-atomic="true">
              {count > 1 && <span className="sr-only">{position}: </span>}
              {canToggle ? (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-expanded={expanded}
                  className={cn("flex w-full items-start gap-1 rounded-lg py-1 text-left", focusRing)}
                >
                  <span className="min-w-0 flex-1">
                    <AnimatePresence mode="wait" initial={false}>
                      {text}
                    </AnimatePresence>
                  </span>
                  <span className="sr-only">{expanded ? t("showLess") : t("showMore")}</span>
                  <ChevronDown
                    aria-hidden
                    className={cn("mt-1 h-4 w-4 shrink-0 text-white/80 transition-transform", expanded && "rotate-180")}
                  />
                </button>
              ) : (
                <div className="py-1">
                  <AnimatePresence mode="wait" initial={false}>
                    {text}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Optional link pulled out of the message */}
            {parts.href && (
              <a
                href={parts.href}
                {...(isExternal(parts.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                aria-label={t("open")}
                className={cn(hit, "w-11 sm:w-auto sm:px-0.5")}
              >
                {/* Icon-only white circle on phones (room for the message), pill with the word from sm */}
                <span className="flex h-8 w-8 items-center justify-center gap-1 rounded-full bg-white text-xs font-bold text-candidate-male-700 shadow-md shadow-candidate-male-900/25 transition-transform group-hover:-translate-y-px group-active:translate-y-0 sm:w-auto sm:px-3">
                  <span aria-hidden className="hidden sm:inline">
                    {t("open")}
                  </span>
                  <ArrowUpRight aria-hidden className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </span>
              </a>
            )}

            {count > 1 && (
              <>
                {/* Phones: one "1/3 >" chip that steps forward */}
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label={`${t("next")} (${position})`}
                  className={cn(hit, "px-0.5 sm:hidden")}
                >
                  <span className={cn(chip, "h-8 gap-0.5 pl-2.5 pr-1.5 text-xs font-bold tabular-nums")}>
                    {safeIndex + 1}/{count}
                    <ChevronRight aria-hidden className="h-4 w-4" />
                  </span>
                </button>
                {/* sm and up: prev, counter, next */}
                <div className="hidden items-center sm:flex">
                  <button type="button" onClick={() => go(-1)} aria-label={t("previous")} className={cn(hit, "w-11")}>
                    <span className={cn(chip, "h-8 w-8")}>
                      <ChevronLeft aria-hidden className="h-4 w-4" />
                    </span>
                  </button>
                  <span aria-hidden className="min-w-9 text-center text-xs font-bold tabular-nums text-white/90">
                    {safeIndex + 1} / {count}
                  </span>
                  <button type="button" onClick={() => go(1)} aria-label={t("next")} className={cn(hit, "w-11")}>
                    <span className={cn(chip, "h-8 w-8")}>
                      <ChevronRight aria-hidden className="h-4 w-4" />
                    </span>
                  </button>
                </div>
              </>
            )}

            <button type="button" onClick={close} aria-label={t("close")} className={cn(hit, "w-11")}>
              <span className={cn(chip, "h-8 w-8")}>
                <X aria-hidden className="h-4 w-4" />
              </span>
            </button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

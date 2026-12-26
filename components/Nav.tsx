"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Archive, ChevronDown, Gavel, Home, Menu, ScrollText, Sparkles, TicketCheck, Trophy, X } from "lucide-react";
import { Authenticated, useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { facultyPath } from "@/lib/event";
import { Link, usePathname } from "@/i18n/routing";
import UserButton from "@/components/auth/UserButton";
import LanguageToggle from "@/components/LanguageToggle";
import { cn } from "@/lib/utils";
import { isJudging, resultsOut } from "@/convex/rounds";

// Desktop link boxes: same height as the language pill's segments
// Desktop links: plain text, no boxes or pills. Hover darkens the text and
// draws a thin underline; the current page keeps a soft blue-to-teal underline.
const linkBox =
  "relative flex h-10 items-center gap-1.5 whitespace-nowrap px-2.5 text-[0.9rem] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-candidate-male-400 xl:px-3 after:absolute after:inset-x-2.5 after:bottom-1 after:h-px after:origin-left after:transition-transform after:duration-200 after:content-[''] motion-reduce:after:transition-none xl:after:inset-x-3";
const linkIdle = "text-slate-600 after:scale-x-0 after:bg-slate-400 hover:text-slate-900 hover:after:scale-x-100";
const linkOpen = "text-slate-900 after:scale-x-100 after:bg-slate-400";
// Burmese script renders larger and wider than Latin at the same size, so the
// Burmese links get a smaller size and tighter padding to look the same
const linkMy = "px-1.5 text-[0.82rem] after:inset-x-1.5 xl:px-2 xl:after:inset-x-2";
const linkActive =
  "text-candidate-male-700 after:h-[2px] after:scale-x-100 after:bg-gradient-to-r after:from-candidate-male-500 after:to-candidate-female-400";

type Item = { href: string; label: string; icon: React.ReactNode; disabled?: boolean; hint?: string };

// The production nav (soft blue glass bar, logo with a sparkle, gradient title,
// icon links with a gradient underline), compact: 56px tall on phones, 64px from md.
// Desktop link icons show from xl (1280px); at lg the Burmese labels need the room.
// No tilting or spinning icons. JudgeVoting's sticky strip sits at top-14 md:top-16.
export default function Nav() {
  const t = useTranslations("common");
  const my = useLocale() === "my";
  const tNav = useTranslations("nav");
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  // Desktop dropdown and mobile accordion keep separate state: one outside-click
  // handler for the dropdown must never touch the accordion in the menu panel.
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [mobileArchiveOpen, setMobileArchiveOpen] = useState(false);
  const archiveRef = useRef<HTMLDivElement>(null);
  const mobileArchiveListRef = useRef<HTMLUListElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const archives = useQuery(api.archive.getArchiveMetadatas)?.data ?? [];
  const live = useQuery(api.metadata.getLive) ?? [];
  // On a faculty's pages, Results means that faculty's, once they are out
  const here = live.find((r) => r.faculty && (pathname === facultyPath(r.faculty.slug) || pathname.startsWith(`${facultyPath(r.faculty.slug)}/`)));
  const resultsHref = here && live.length > 1 && resultsOut(here.round) ? `${facultyPath(here.faculty!.slug)}/results` : "/results";

  const items: Item[] = [
    { href: "/", label: t("home"), icon: <Home className="h-4 w-4" /> },
    { href: "/check", label: t("check"), icon: <TicketCheck className="h-4 w-4" /> },
    { href: "/policy", label: t("policy"), icon: <ScrollText className="h-4 w-4" /> },
    {
      href: resultsHref,
      label: t("results"),
      icon: <Trophy className="h-4 w-4" />,
      disabled: !live.some((r) => resultsOut(r.round)),
      hint: t("availableWhenResultsPublished"),
    },
    {
      href: "/judge",
      label: t("judge"),
      icon: <Gavel className="h-4 w-4" />,
      disabled: !live.some((r) => isJudging(r.round)),
      hint: t("availableOnlyForJudge"),
    },
  ];
  const archiveLinks = archives.map((a) => ({
    href: `/archive/${a.slug || a._id}`,
    label: a.title || t("untitled"),
  }));

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/" || pathname.startsWith("/candidate") || (pathname.startsWith("/f/") && !pathname.endsWith("/results"))
      : pathname.startsWith(href);
  const archiveActive = pathname.startsWith("/archive");

  // Close everything on navigation
  useEffect(() => {
    setMenuOpen(false);
    setArchiveOpen(false);
  }, [pathname]);

  // Escape closes the dropdown and the menu (focus goes back to the menu button)
  useEffect(() => {
    if (!menuOpen && !archiveOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setArchiveOpen(false);
      if (menuOpen) {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, archiveOpen]);

  // Desktop dropdown: close on a press outside it, only while it is open
  useEffect(() => {
    if (!archiveOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!archiveRef.current?.contains(e.target as Node)) setArchiveOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [archiveOpen]);

  // Mobile menu: lock page scroll while open; close if the screen grows to desktop
  useEffect(() => {
    if (!menuOpen) {
      setMobileArchiveOpen(false);
      return;
    }
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && setMenuOpen(false);
    mq.addEventListener("change", onChange);
    return () => {
      html.style.overflow = prev;
      mq.removeEventListener("change", onChange);
    };
  }, [menuOpen]);

  // Bring the opened archive list into view inside the scrollable panel
  useEffect(() => {
    if (mobileArchiveOpen) mobileArchiveListRef.current?.scrollIntoView({ block: "nearest" });
  }, [mobileArchiveOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <MotionConfig reducedMotion="user">
      <nav className="sticky top-0 z-50 w-full">
        <div className="absolute inset-0 border-b border-candidate-male-100/60 bg-gradient-to-b from-white via-candidate-male-50/40 to-white/95 backdrop-blur-xl" />
        <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-candidate-male-400 to-transparent opacity-70" />

        <div className="relative mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 md:h-16 lg:px-6 xl:px-8">
          <Link href="/" prefetch className="group relative flex min-w-0 shrink-0 items-center gap-2 md:gap-2.5">
            <span className="relative shrink-0">
              <Image
                src="/logo-128.webp"
                alt={tNav("logoAlt")}
                width={40}
                height={40}
                className="h-9 w-9 drop-shadow-md transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none md:h-10 md:w-10"
                priority
              />
              <Sparkles className="absolute -right-1 -top-1 h-3 w-3 text-candidate-female-400 motion-safe:animate-pulse md:h-3.5 md:w-3.5" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col justify-center">
              {/* Script wordmark, as on the home page and footer. pr: the script's
                  swashes reach past the text box and were clipped */}
              {/* bg-clip-text only paints inside the box, and the script's tall letters reach
                  above its line, so the box gets extra room (padding) that the
                  negative margins take back out of the layout */}
              <span className="-my-2 ml-1 inline-block whitespace-nowrap bg-gradient-to-r from-candidate-male-600 via-candidate-female-500 to-candidate-male-600 bg-[length:200%_auto] bg-clip-text px-1 py-2 pr-3 font-quindelia text-[1.4rem] leading-[1.15] min-[390px]:text-[1.7rem] text-transparent animate-gradient motion-reduce:animate-none md:text-[1.9rem] md:leading-[1.1]">
                {tNav("title")}
              </span>
              <span className="hidden whitespace-nowrap pl-2 text-[11px] font-medium leading-none text-candidate-male-600/80 md:block">
                {tNav("subtitle")}
              </span>
            </span>
          </Link>

          {/* Desktop links */}
          <div className="hidden min-w-0 flex-1 justify-center lg:flex">
            <div className="flex items-center gap-0.5 xl:gap-1.5">
              {items.map((item) =>
                item.disabled ? (
                  <span
                    key={item.href}
                    title={item.hint}
                    aria-disabled="true"
                    className={cn(linkBox, my && linkMy, "cursor-not-allowed text-slate-300")}
                  >
                    <span className="hidden opacity-70 xl:contents">{item.icon}</span>
                    {item.label}
                  </span>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    aria-current={isActive(item.href) ? "page" : undefined}
                    className={cn(linkBox, my && linkMy, isActive(item.href) ? linkActive : linkIdle)}
                  >
                    <span className="hidden opacity-70 xl:contents">{item.icon}</span>
                    {item.label}
                  </Link>
                )
              )}

              <div ref={archiveRef} className="relative">
                <button
                  type="button"
                  onClick={() => setArchiveOpen((o) => !o)}
                  aria-expanded={archiveOpen}
                  className={cn(linkBox, my && linkMy, archiveActive ? linkActive : archiveOpen ? linkOpen : linkIdle)}
                >
                  <Archive className="hidden h-4 w-4 xl:block" />
                  {t("archive")}
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 opacity-70 transition-transform duration-200 motion-reduce:transition-none", archiveOpen && "rotate-180")}
                    aria-hidden
                  />
                </button>
                <AnimatePresence>
                  {archiveOpen && (
                    <motion.div
                      className="absolute right-0 z-50 mt-2.5 w-64 overflow-hidden rounded-2xl border border-candidate-male-100/60 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl"
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.18 }}
                    >
                      {archiveLinks.length === 0 ? (
                        <div className="px-4 py-6 text-center">
                          <Archive className="mx-auto mb-2 h-8 w-8 text-candidate-male-300" />
                          <p className="text-sm text-candidate-male-600/60">{t("noArchivesYet")}</p>
                        </div>
                      ) : (
                        <div className="max-h-64 overflow-y-auto">
                          {archiveLinks.map((a) => (
                            <Link
                              key={a.href}
                              href={a.href}
                              prefetch
                              onClick={() => setArchiveOpen(false)}
                              aria-current={pathname === a.href ? "page" : undefined}
                              className={cn(
                                "flex items-center gap-2.5 px-3 py-2.5 text-sm transition-colors",
                                pathname === a.href
                                  ? "font-semibold text-candidate-male-700"
                                  : "font-medium text-slate-600 hover:text-slate-900"
                              )}
                            >
                              <span className="truncate">{a.label}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Right cluster: language switch on every screen, user button, menu button below lg */}
          <div className="flex shrink-0 items-center gap-1 min-[390px]:gap-1.5 sm:gap-2">
            <LanguageToggle />
            <Authenticated>
              <UserButton />
            </Authenticated>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={t("toggleMenu")}
              className="-mr-1 grid h-11 w-11 place-items-center rounded-xl text-candidate-male-700 transition-colors hover:bg-candidate-male-50 lg:hidden"
            >
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {menuOpen && (
            <>
              <motion.div
                className="fixed inset-0 top-14 z-40 bg-black/20 backdrop-blur-sm md:top-16 lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={closeMenu}
              />
              <motion.div
                id="mobile-menu"
                className="fixed inset-x-3 top-16 z-50 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-candidate-male-100/60 bg-white/95 p-2 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-6 sm:w-96 md:top-[4.5rem] md:max-h-[calc(100dvh-5.5rem)] lg:hidden"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
              >
                {items.map((item) =>
                  item.disabled ? (
                    <div
                      key={item.href}
                      aria-disabled="true"
                      className="flex min-h-11 items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-300"
                    >
                      {item.icon}
                      <span className="flex-1 whitespace-nowrap">{item.label}</span>
                      <span className="text-right text-xs italic">{item.hint}</span>
                    </div>
                  ) : (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      onClick={closeMenu}
                      aria-current={isActive(item.href) ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 border-l-2 px-3 py-2.5 text-sm transition-colors",
                        isActive(item.href)
                          ? "border-candidate-male-500 font-semibold text-candidate-male-700"
                          : "border-transparent font-medium text-slate-600 hover:text-slate-900"
                      )}
                    >
                      <span className="opacity-70">{item.icon}</span>
                      <span className="flex-1">{item.label}</span>
                    </Link>
                  )
                )}

                <div className="my-1.5 h-px bg-gradient-to-r from-transparent via-candidate-male-200 to-transparent" />

                <button
                  type="button"
                  onClick={() => setMobileArchiveOpen((o) => !o)}
                  aria-expanded={mobileArchiveOpen}
                  aria-controls="mobile-archive-list"
                  className={cn(
                    "flex min-h-11 w-full items-center gap-3 border-l-2 px-3 py-2.5 text-sm transition-colors",
                    archiveActive
                      ? "border-candidate-male-500 font-semibold text-candidate-male-700"
                      : "border-transparent font-medium text-slate-600 hover:text-slate-900"
                  )}
                >
                  <Archive className="h-4 w-4 opacity-70" />
                  <span className="flex-1 text-left">{t("archive")}</span>
                  {archiveLinks.length > 0 && (
                    <span className="text-xs tabular-nums text-slate-400">
                      {archiveLinks.length}
                    </span>
                  )}
                  <ChevronDown
                    className={cn("h-4 w-4 opacity-70 transition-transform duration-200 motion-reduce:transition-none", mobileArchiveOpen && "rotate-180")}
                    aria-hidden
                  />
                </button>
                {mobileArchiveOpen && (
                  <ul
                    id="mobile-archive-list"
                    ref={mobileArchiveListRef}
                    className="ml-6 mt-1 border-l-2 border-candidate-male-100 pl-2 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1"
                  >
                    {archiveLinks.length === 0 ? (
                      <li className="px-3 py-3 text-sm text-candidate-male-600/60">{t("noArchivesYet")}</li>
                    ) : (
                      archiveLinks.map((a) => (
                        <li key={a.href}>
                          <Link
                            href={a.href}
                            prefetch
                            onClick={closeMenu}
                            aria-current={pathname === a.href ? "page" : undefined}
                            className={cn(
                              "flex min-h-11 items-center gap-2 px-3 py-2.5 text-sm transition-colors",
                              pathname === a.href
                                ? "font-semibold text-candidate-male-700"
                                : "text-slate-600 hover:text-slate-900"
                            )}
                          >
                            <span className="truncate">{a.label}</span>
                          </Link>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </nav>
    </MotionConfig>
  );
}

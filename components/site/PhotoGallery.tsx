"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { motion, useReducedMotion } from "framer-motion";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/text";
import Photo from "./Photo";

// A horizontal swipe longer than this (px) moves to the next / previous photo
const SWIPE = 40;

/** Swipe left/right on touch screens. `swiped` stays true for the click that follows. */
function useSwipe(onSwipe: (dir: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  return {
    swiped,
    handlers: {
      onTouchStart: (e: React.TouchEvent) => {
        const t = e.touches[0];
        start.current = { x: t.clientX, y: t.clientY };
        swiped.current = false;
      },
      onTouchEnd: (e: React.TouchEvent) => {
        if (!start.current) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.current.x;
        const dy = t.clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swiped.current = true;
          onSwipe(dx < 0 ? 1 : -1);
        }
      },
    },
  };
}

/**
 * The main photo of a candidate: cross-fades through the photos (every
 * `interval` ms when `autoPlay`), swipes on phones, and opens full screen when
 * tapped. The rotation rests while the pointer or keyboard is on it, while the
 * full-screen view is open, when the tab is hidden, and under reduced motion.
 * The box's size comes from `className` (e.g. an aspect ratio).
 */
export function PhotoStage({
  photos,
  name,
  index,
  onIndexChange,
  autoPlay = false,
  interval = 4500,
  sizes,
  priority = false,
  className,
  dotsClassName,
}: {
  photos: string[];
  name: string;
  index: number;
  onIndexChange: (i: number) => void;
  autoPlay?: boolean;
  interval?: number;
  sizes: string;
  priority?: boolean;
  className?: string;
  dotsClassName?: string;
}) {
  const t = useTranslations("candidate");
  const reduce = useReducedMotion();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [full, setFull] = useState(false);
  const n = photos.length;
  const go = useCallback((d: number) => onIndexChange((index + d + n) % n), [index, n, onIndexChange]);
  const { swiped, handlers } = useSwipe(go);

  useEffect(() => {
    const f = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);

  // A timer per photo, so tapping a thumbnail also restarts the wait
  useEffect(() => {
    if (!autoPlay || reduce || hover || focus || hidden || full || n < 2) return;
    const id = window.setTimeout(() => onIndexChange((index + 1) % n), interval);
    return () => window.clearTimeout(id);
  }, [autoPlay, reduce, hover, focus, hidden, full, n, index, interval, onIndexChange]);

  return (
    <>
      <div
        className={cn("group relative overflow-hidden bg-gray-50", className)}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        {/* Every photo is stacked and faded in turn, so the next one is already loaded */}
        {photos.map((src, i) => (
          <motion.div
            key={src + i}
            className="absolute inset-0"
            initial={false}
            animate={{ opacity: i === index ? 1 : 0 }}
            transition={{ duration: reduce ? 0 : 0.6, ease: "easeInOut" }}
            aria-hidden={i !== index}
          >
            <Photo
              src={src}
              name={name}
              sizes={sizes}
              priority={priority && i === 0}
              fetchPriority={i === 0 ? undefined : "low"}
              className="h-full w-full"
            />
          </motion.div>
        ))}

        <button
          type="button"
          onClick={() => {
            if (swiped.current) {
              swiped.current = false;
              return;
            }
            setFull(true);
          }}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          {...handlers}
          aria-label={t("openPhoto")}
          className="absolute inset-0 z-10 cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        >
          <span className="absolute bottom-3 right-3 grid h-8 w-8 place-items-center rounded-full bg-black/35 text-white opacity-80 backdrop-blur-sm transition-opacity group-hover:opacity-100">
            <Maximize2 className="h-4 w-4" aria-hidden />
          </span>
        </button>

        {n > 1 && (
          <div
            className={cn("absolute inset-x-0 bottom-3 z-20 flex justify-center gap-1.5", dotsClassName)}
            aria-label={t("gallery")}
          >
            {photos.map((src, i) => (
              <button
                key={src + i}
                type="button"
                onClick={() => onIndexChange(i)}
                aria-label={`${t("gallery")} ${i + 1}`}
                aria-current={i === index}
                // 24px tall tap area around a small dot
                className="grid h-6 place-items-center px-0.5"
              >
                <span
                  className={cn(
                    "block h-1.5 rounded-full shadow-sm transition-all duration-300",
                    i === index ? "w-5 bg-white" : "w-1.5 bg-white/60"
                  )}
                />
              </button>
            ))}
          </div>
        )}
      </div>

      <PhotoLightbox
        open={full}
        onOpenChange={setFull}
        photos={photos}
        name={name}
        index={index}
        onIndexChange={onIndexChange}
      />
    </>
  );
}

/** Full-screen view of the photos: arrows, swipe, ← → keys, Esc or ✕ to close. */
export function PhotoLightbox({
  open,
  onOpenChange,
  photos,
  name,
  index,
  onIndexChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  photos: string[];
  name: string;
  index: number;
  onIndexChange: (i: number) => void;
}) {
  const t = useTranslations("candidate");
  const n = photos.length;
  const go = useCallback((d: number) => onIndexChange((index + d + n) % n), [index, n, onIndexChange]);
  const { swiped, handlers } = useSwipe(go);
  const tc = useTranslations("common");
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const src = photos[index];

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (n < 2) return;
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
          }}
          className="fixed inset-0 z-[101] flex flex-col outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <DialogPrimitive.Title className="sr-only">{name}</DialogPrimitive.Title>
          <div className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] text-white">
            <p className="min-w-0 truncate text-sm font-medium">
              {name}
              {n > 1 && <span className="ml-2 tabular-nums text-white/60">{index + 1} / {n}</span>}
            </p>
            <DialogPrimitive.Close
              aria-label={t("closePhoto")}
              className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/90 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-6 w-6" aria-hidden />
            </DialogPrimitive.Close>
          </div>

          {/* Tapping the dark space around the photo closes it */}
          <div
            className="relative min-h-0 flex-1"
            onClick={(e) => {
              if (swiped.current) {
                swiped.current = false;
                return;
              }
              if (e.target === e.currentTarget) onOpenChange(false);
            }}
            {...handlers}
          >
            <div className="pointer-events-none absolute inset-3 md:inset-x-20 md:inset-y-4">
              {src && !failed.has(src) ? (
                <Image
                  key={src}
                  src={src}
                  alt={name}
                  fill
                  sizes="100vw"
                  className="object-contain"
                  priority
                  onError={() => setFailed((f) => new Set(f).add(src))}
                />
              ) : (
                // Same as the page: initials and "photo unavailable", never a broken image
                <div className="flex h-full flex-col items-center justify-center gap-1 text-white/60">
                  <span className="text-3xl font-medium">{initials(name)}</span>
                  <span className="text-sm">{tc("photoUnavailable")}</span>
                </div>
              )}
            </div>
            {n > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label={t("prevPhoto")}
                  className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:left-5"
                >
                  <ChevronLeft className="h-6 w-6" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label={t("nextPhoto")}
                  className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:right-5"
                >
                  <ChevronRight className="h-6 w-6" aria-hidden />
                </button>
              </>
            )}
          </div>

          {n > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 [scrollbar-width:none]">
              {photos.map((p, i) => (
                <button
                  key={p + i}
                  type="button"
                  onClick={() => onIndexChange(i)}
                  aria-label={`${t("gallery")} ${i + 1}`}
                  aria-current={i === index}
                  className={cn(
                    "shrink-0 rounded-md transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                    i === index ? "opacity-100 ring-2 ring-white" : "opacity-50 hover:opacity-90"
                  )}
                >
                  <Photo src={p} name={name} compact sizes="48px" fetchPriority="low" className="h-14 w-11 rounded-md" />
                </button>
              ))}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, Loader2, Maximize2 } from "lucide-react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import Container from "./site/Container";
import Photo from "./site/Photo";
import { PhotoLightbox, PhotoStage } from "./site/PhotoGallery";
import GenderMark from "./site/GenderMark";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";

interface Candidate {
  id: string;
  name: string;
  intro: string;
  gender: "male" | "female";
  major: string;
  profileImage: string;
  carouselImages: string[];
  height: number;
  age: number;
  weight: number;
  hobbies: string[];
}

interface JudgeVotingFormProps {
  candidates: Candidate[];
  initialJudgeCode?: string;
  roomId: string;
}

type Category = "dressing" | "performance" | "QA";
type Rating = Record<Category, number>;
type Ratings = Record<string, Rating>;

const CATEGORIES: { key: Category; label: "dressing" | "performance" | "qa" }[] = [
  { key: "dressing", label: "dressing" },
  { key: "performance", label: "performance" },
  { key: "QA", label: "qa" },
];
const EMPTY: Rating = { dressing: 0, performance: 0, QA: 0 };

// md breakpoint. The judge screen has one photo layout for phones and one for
// larger screens; only the one on screen may load eagerly, so a phone doesn't
// also fetch the hidden desktop photo (and the other way round).
const DESKTOP = "(min-width: 768px)";
function useIsDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(DESKTOP);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false
  );
}

const ratedCount = (r?: Rating) => (r ? CATEGORIES.filter((c) => r[c.key] > 0).length : 0);
const totalOf = (r?: Rating) => (r ? r.dressing + r.performance + r.QA : 0);

// Small stable hash, so each judge sees the finalists in their own fixed order
// (no favouring whoever is listed first) and the order never changes mid-judging.
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// One candidate on its own screen

function RatingRow({
  label,
  value,
  onChange,
  id,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  id: string;
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span id={id} className="text-[15px] font-medium text-gray-900">{label}</span>
        <span className="text-sm tabular-nums text-gray-500">
          <span className={cn("text-base", value > 0 ? "font-semibold text-gray-900" : "text-gray-300")}>
            {value > 0 ? value : "–"}
          </span>
          /10
        </span>
      </div>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={cn(
              "h-12 min-w-0 rounded-md border text-[15px] tabular-nums transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-1 motion-reduce:active:scale-100",
              value === n
                ? "border-gray-900 bg-gray-900 font-semibold text-white"
                : value > n
                  ? "border-gray-200 bg-gray-100 text-gray-900"
                  : "border-gray-200 bg-white text-gray-500 hover:border-gray-400 hover:text-gray-900"
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function CandidateStep({
  candidate,
  rating,
  onRate,
}: {
  candidate: Candidate;
  rating: Rating;
  onRate: (category: Category, value: number) => void;
}) {
  const t = useTranslations("judge");
  const tc = useTranslations("common");
  const tCandidate = useTranslations("candidate");
  const [current, setCurrent] = useState(0);
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const desktop = useIsDesktop();
  const photos = [
    candidate.profileImage,
    ...candidate.carouselImages.filter((u) => u && u !== candidate.profileImage),
  ].filter(Boolean);
  const about = plainText(candidate.intro).trim();
  const hobbies = candidate.hobbies.map(plainText).filter(Boolean).join(", ");

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-10">
      {/* Phones: swipe through the photos, the next one peeking in; tap one to see it full screen */}
      <div className="md:hidden">
        <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {photos.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => {
                setCurrent(i);
                setFull(true);
              }}
              aria-label={`${tCandidate("openPhoto")} ${i + 1}`}
              className="group relative shrink-0 snap-start rounded-xl outline-none ring-1 ring-black/5 focus-visible:ring-2 focus-visible:ring-candidate-male-500"
            >
              <Photo
                src={src}
                name={candidate.name}
                priority={i === 0 && !desktop}
                sizes="200px"
                // Small enough that the first rating row is on the first screen
                className="h-60 w-48 rounded-xl"
              />
              {i === 0 && photos.length > 1 && (
                <span className="absolute bottom-2 left-2 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-sm">
                  1 / {photos.length}
                </span>
              )}
              <span className="absolute bottom-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm">
                <Maximize2 className="h-3.5 w-3.5" aria-hidden />
              </span>
            </button>
          ))}
        </div>
        <PhotoLightbox
          open={full}
          onOpenChange={setFull}
          photos={photos}
          name={candidate.name}
          index={current}
          onIndexChange={setCurrent}
        />
      </div>

      {/* Larger screens: the main photo (click for full screen) and thumbnails */}
      <div className="hidden md:sticky md:top-40 md:block md:self-start">
        {desktop && (
          <PhotoStage
            photos={photos}
            name={candidate.name}
            index={current}
            onIndexChange={setCurrent}
            priority
            sizes="(max-width: 1152px) 40vw, 440px"
            className="aspect-[4/5] rounded-xl shadow-sm ring-1 ring-black/5"
          />
        )}
        {photos.length > 1 && (
          <div className="-m-1 mt-2 flex gap-2 overflow-x-auto p-1">
            {photos.map((src, i) => (
              <button
                key={src + i}
                type="button"
                onClick={() => setCurrent(i)}
                aria-label={`${tCandidate("gallery")} ${i + 1}`}
                aria-pressed={i === current}
                className={cn(
                  "shrink-0 rounded-lg transition-opacity",
                  i === current ? "opacity-100 ring-2 ring-candidate-male-500 ring-offset-2" : "opacity-60 hover:opacity-100"
                )}
              >
                <Photo src={src} name={candidate.name} compact sizes="56px" fetchPriority="low" className="h-[4.5rem] w-14 rounded-lg" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[13px] text-gray-500">
          <GenderMark gender={candidate.gender} />
          {candidate.gender === "male" ? tc("kingPrince") : tc("queenPrincess")}
        </p>
        <h2 className="mt-1 text-2xl font-semibold leading-tight tracking-tight text-gray-900 md:text-[28px]">
          {candidate.name}
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          {[candidate.major, `${candidate.age} ${tc("yrs")}`, `${candidate.height} ${tc("cm")}`, `${candidate.weight} ${tc("lb")}`]
            .filter(Boolean)
            .join(" · ")}
        </p>

        {(about || hobbies) && (
          <div className="mt-3">
            <p className={cn("whitespace-pre-line text-sm leading-relaxed text-gray-700", !open && "line-clamp-2")}>
              {about}
              {open && hobbies && (
                <>
                  {about && "\n\n"}
                  <span className="text-gray-500">{tCandidate("hobbies")}: </span>
                  {hobbies}
                </>
              )}
            </p>
            {!open && (about.length > 90 || hobbies) && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="mt-1 h-8 text-sm font-medium text-gray-900 underline underline-offset-4"
              >
                {t("readMore")}
              </button>
            )}
          </div>
        )}

        <div className="mt-6 space-y-6 border-t border-gray-200 pt-6">
          {CATEGORIES.map(({ key, label }) => (
            <RatingRow
              key={key}
              id={`rate-${candidate.id}-${key}`}
              label={t(label)}
              value={rating[key]}
              onChange={(v) => onRate(key, v)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The whole flow: one finalist per screen, then a review screen, then submit

export default function JudgeVoting({ candidates, initialJudgeCode, roomId }: JudgeVotingFormProps) {
  const router = useRouter();
  const t = useTranslations("judge");
  const judgeCode = (initialJudgeCode || "").trim();
  const [loading, setLoading] = useState(false);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  // Ratings are kept on this device per event and judge code until submitted,
  // so a reload or a dropped connection never loses them.
  const storageKey = `judge_ratings_${roomId}_${judgeCode.toLowerCase()}`;

  // Fixed order for this judge (see `hash`)
  const ordered = useMemo(
    () => [...candidates].sort((a, b) => hash(judgeCode + a.id) - hash(judgeCode + b.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidates.map((c) => c.id).join(","), judgeCode]
  );

  const [ratings, setRatings] = useState<Ratings>(() => {
    const base: Ratings = Object.fromEntries(candidates.map((c) => [c.id, { ...EMPTY }]));
    if (typeof window === "undefined") return base;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}") as Ratings;
      for (const id of Object.keys(base)) if (saved[id]) base[id] = { ...EMPTY, ...saved[id] };
    } catch {
      /* ignore broken saved data */
    }
    return base;
  });

  // Which screen: 0..n-1 is a candidate, n is the review screen
  const [step, setStep] = useState(() => {
    if (typeof window === "undefined") return 0;
    const saved = Number(sessionStorage.getItem(`${storageKey}_step`));
    return Number.isFinite(saved) ? Math.min(Math.max(saved, 0), candidates.length) : 0;
  });
  const isReview = step >= ordered.length;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(ratings));
    } catch {
      /* storage full or blocked: ratings still live in memory */
    }
  }, [ratings, storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(`${storageKey}_step`, String(step));
    } catch {}
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [step, storageKey]);

  // Keep ratings in step with the list if a candidate is added or removed live
  useEffect(() => {
    setRatings((prev) => Object.fromEntries(candidates.map((c) => [c.id, prev[c.id] ?? { ...EMPTY }])));
    setStep((s) => Math.min(s, candidates.length));
  }, [candidates]);

  const rate = (id: string, category: Category, value: number) =>
    setRatings((prev) => ({ ...prev, [id]: { ...(prev[id] ?? EMPTY), [category]: value } }));

  const doneCount = ordered.filter((c) => ratedCount(ratings[c.id]) === 3).length;
  const missing = ordered.reduce((n, c) => n + (3 - ratedCount(ratings[c.id])), 0);

  const submit = async () => {
    if (!judgeCode) return;
    if (missing > 0) {
      toast({ title: t("rateAllFirst"), variant: "destructive" });
      const first = ordered.findIndex((c) => ratedCount(ratings[c.id]) < 3);
      if (first >= 0) setStep(first);
      return;
    }
    setLoading(true);
    try {
      const res = await addRatings({
        secretKey: judgeCode,
        // The three category scores (1-10 each); the server adds them up
        ratings: ordered.map((c) => {
          const r = ratings[c.id] ?? EMPTY;
          return {
            candidateId: c.id as Id<"candidates">,
            scores: { dressing: r.dressing, performance: r.performance, qa: r.QA },
          };
        }),
      });
      if (res.success) track("judge_ratings_submitted", { finalists: ordered.length });
      else track("judge_submit_failed", { reason: "status" in res && res.status === "busy" ? "busy" : (res.message ?? "unknown") });
      if ("status" in res && res.status === "busy") {
        toast({ title: t("busyTitle"), description: t("busyDesc"), variant: "destructive" });
      } else if (res.success) {
        try {
          localStorage.removeItem(storageKey);
          sessionStorage.removeItem(`${storageKey}_step`);
        } catch {}
        setShowSuccessDialog(true);
      } else {
        toast({ title: t("error"), description: res.message, variant: "destructive" });
      }
    } catch {
      track("judge_submit_failed", { reason: "network" });
      toast({ title: t("error"), description: "Something went wrong. Your ratings are still saved — try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };
  const addRatings = useMutation(api.votes.addRatings);

  const current = isReview ? null : ordered[step];

  return (
    <>
      {/* Progress: one segment per finalist, tap to jump */}
      <div className="sticky top-14 z-30 md:top-16 -mx-4 border-b border-gray-200 bg-white/95 px-4 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-white/85 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="font-medium text-gray-900">{t("title")}</span>
          <span className="tabular-nums text-gray-500">{t("progress", { done: doneCount, total: ordered.length })}</span>
        </div>
        <div className="mt-1.5 flex gap-1" role="tablist">
          {ordered.map((c, i) => {
            const n = ratedCount(ratings[c.id]);
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={i === step}
                aria-label={`${c.name} (${n}/3)`}
                onClick={() => setStep(i)}
                className="group flex h-6 flex-1 items-center"
              >
                <span
                  className={cn(
                    "h-1.5 w-full rounded-full transition-all",
                    n === 3 ? "bg-gray-900" : n > 0 ? "bg-gray-400" : "bg-gray-200",
                    i === step && "h-2.5 ring-2 ring-gray-900 ring-offset-1"
                  )}
                />
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={isReview}
            onClick={() => setStep(ordered.length)}
            className={cn(
              "ml-1 h-6 shrink-0 rounded px-1.5 text-xs",
              isReview ? "bg-gray-900 text-white" : "text-gray-500 hover:text-gray-900"
            )}
          >
            {t("review")}
          </button>
        </div>
      </div>

      <div className="pb-32 pt-5 md:pt-8">
        {current ? (
          <CandidateStep
            key={current.id}
            candidate={current}
            rating={ratings[current.id] ?? EMPTY}
            onRate={(cat, v) => rate(current.id, cat, v)}
          />
        ) : (
          <div className="mx-auto max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-gray-900">{t("reviewTitle")}</h2>
            <p className="mt-1 text-sm text-gray-500">{t("reviewDesc")}</p>
            <ul className="mt-5 divide-y divide-gray-100 border-y border-gray-200">
              {ordered.map((c, i) => {
                const r = ratings[c.id] ?? EMPTY;
                const n = ratedCount(r);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setStep(i)}
                      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-3 text-left hover:bg-gray-50"
                    >
                      <Photo src={c.profileImage} name={c.name} compact sizes="48px" className="h-14 w-11 shrink-0 rounded-md" />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-[15px] font-medium text-gray-900">
                          <GenderMark gender={c.gender} />
                          {c.name}
                        </p>
                        {n === 3 ? (
                          <p className="mt-0.5 text-[13px] tabular-nums text-gray-500">
                            {CATEGORIES.map((cat) => `${t(cat.label)} ${r[cat.key]}`).join(" · ")}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-[13px] font-medium text-red-600">
                            {n === 0 ? t("notRated") : t("missing", { n: 3 - n })}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className={cn("text-lg font-semibold", n === 3 ? "text-gray-900" : "text-gray-300")}>{totalOf(r)}</span>
                        <span className="text-sm text-gray-400">/30</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-[13px] text-gray-500">
              {t("judgingAs")}{" "}
              <span className="font-code tracking-wider text-gray-900">{judgeCode}</span>
            </p>
          </div>
        )}
      </div>

      {/* Bottom bar: Back / total / Next, always within thumb reach */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-white/90">
        <Container className="flex items-center gap-3 py-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 w-12 shrink-0 px-0 sm:w-auto sm:px-5"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            aria-label={t("back")}
          >
            <ArrowLeft />
            <span className="hidden sm:inline">{t("back")}</span>
          </Button>

          {current ? (
            <>
              <div className="min-w-0 flex-1 text-center leading-tight">
                <p className="text-xs text-gray-500">{t("of", { n: step + 1, total: ordered.length })}</p>
                <p className="tabular-nums">
                  <span className="text-lg font-semibold text-gray-900">{totalOf(ratings[current.id])}</span>
                  <span className="text-sm text-gray-400">/30</span>
                </p>
              </div>
              <Button
                type="button"
                size="lg"
                variant={ratedCount(ratings[current.id]) === 3 ? "default" : "outline"}
                className="h-12 shrink-0 px-5"
                onClick={() => setStep((s) => s + 1)}
              >
                {step === ordered.length - 1 ? t("review") : t("next")}
                <ArrowRight />
              </Button>
            </>
          ) : (
            <Button type="button" size="lg" className="h-12 flex-1" disabled={loading} onClick={submit}>
              {loading && <Loader2 className="animate-spin" />}
              {loading ? t("submitting") : missing > 0 ? t("missing", { n: missing }) : t("submit")}
            </Button>
          )}
        </Container>
      </div>

      <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
              {t("submittedTitle")}
            </DialogTitle>
            <DialogDescription className="pt-1">{t("submittedDesc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2 sm:gap-0">
            <Button type="button" variant="outline" size="lg" onClick={() => setShowSuccessDialog(false)}>
              {t("stay")}
            </Button>
            <Button
              type="button"
              size="lg"
              onClick={() => {
                setShowSuccessDialog(false);
                router.push("/");
              }}
            >
              {t("goHome")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

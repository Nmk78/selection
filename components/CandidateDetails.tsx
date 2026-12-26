"use client";

import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { useTranslations } from "next-intl";
import { GraduationCap, Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useEventRoom } from "@/lib/event";
import { track } from "@/lib/analytics";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "@/hooks/use-toast";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import Photo from "./site/Photo";
import { PhotoStage } from "./site/PhotoGallery";
import Container from "./site/Container";
import CandidateCheers from "./CandidateCheers";
import CrownMark from "./candidate/CrownMark";
import { maskKey, rememberForTab, useVotingKey } from "@/lib/votingKey";
import ClosedVoteButton from "./candidate/ClosedVoteButton";
import Backdrop from "./candidate/Backdrop";
import { candidateTheme, type Gender } from "./candidate/theme";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { isStudentVoting } from "@/convex/rounds";

interface CandidateProps {
  id: string;
  name: string;
  major: string;
  age: number;
  gender: "male" | "female";
  height: number;
  weight: number;
  intro: string;
  hobbies: string[];
  carouselImages: string[];
  profileImage: string;
  // Archive pages: `back` is no longer shown (the nav covers it), the title won (e.g. "King"), and no vote
  back?: { href: string; label: string };
  award?: string | null;
  archived?: boolean;
}

function VoteDialog({ id, name, gender }: { id: string; name: string; gender: Gender }) {
  const th = candidateTheme[gender];
  const t = useTranslations("candidate");
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const vote = useMutation(api.votes.voteForCandidate);
  // The key saved on this device, or the one checked in this tab (lib/votingKey.ts)
  const stored = useVotingKey();

  useEffect(() => {
    if (!open) return;
    setKey(stored?.key ?? "");
    setTyping(!stored);
    // only when the dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await vote({ candidateId: id as Id<"candidates">, secretKey: key.trim() });
      if (res.success) track("vote_cast");
      else track("vote_failed", { reason: "status" in res && res.status === "busy" ? "busy" : (res.message ?? "unknown") });
      // Too many wrong keys site-wide this minute: nothing was checked, the key may be fine
      if ("status" in res && res.status === "busy") {
        toast({ title: t("busyTitle"), description: t("busyDesc"), variant: "destructive" });
        return;
      }
      if ("status" in res && res.status === "otherEvent") {
        toast({ title: t("otherEventTitle"), description: t("otherEventDesc"), variant: "destructive" });
        return;
      }
      if (res.success) {
        // A saved key stays saved; a typed one is kept for this tab's second vote
        if (!stored || stored.key !== key.trim()) rememberForTab(key);
        setOpen(false);
      }
      toast({
        title: res.success ? t("success") : t("failed"),
        description: res.message,
        variant: res.success ? "default" : "destructive",
      });
    } catch {
      track("vote_failed", { reason: "network" });
      toast({ title: t("error"), description: t("errorDesc"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="lg"
          className={cn("h-12 w-full rounded-xl text-base font-semibold text-white shadow-lg md:w-72", th.button, th.focus)}
        >
          <CrownMark gender={gender} className="!size-5" />
          {t("vote")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">{t("voteFor", { name })}</DialogTitle>
          <DialogDescription>{t("voteDesc")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 pt-2">
          {!typing && stored ? (
            <div className={cn("flex items-center justify-between gap-3 rounded-xl border px-4 py-3", th.chip)}>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-600">{stored.saved ? t("usingSavedKey") : t("usingTabKey")}</p>
                <p className="mt-0.5 font-code text-lg tracking-[0.12em] text-gray-900">{maskKey(stored.key)}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setKey("");
                  setTyping(true);
                }}
                className="min-h-11 shrink-0 text-sm font-medium text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline"
              >
                {t("useDifferentKey")}
              </button>
            </div>
          ) : (
          <div className="space-y-1.5">
            <label htmlFor="voting-key" className="text-sm font-medium text-gray-700">
              {t("votingKey")}
            </label>
            <Input
              id="voting-key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={t("keyPlaceholder")}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              autoFocus
              className="h-11 font-code text-base tracking-wider"
            />
            {stored?.savedKey && <p className="text-xs text-gray-500">{t("changeSavedKey")}</p>}
          </div>
          )}
          <Button
            type="submit"
            size="lg"
            className={cn("h-12 w-full rounded-xl text-base font-semibold text-white shadow-md", th.button, th.focus)}
            disabled={busy || !key.trim()}
          >
            {busy && <Loader2 className="animate-spin" />}
            {busy ? t("submitting") : t("submitVote")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function CandidateDetails(props: CandidateProps) {
  const { id, name, major, age, gender, height, weight, intro, hobbies, carouselImages, profileImage, award, archived } = props;
  const t = useTranslations("candidate");
  const tc = useTranslations("common");
  const activeRound = useEventRoom()?.round;
  // Archived candidates can't be voted for, so treat the round as closed
  const round = archived ? undefined : activeRound;
  // Undefined while loading and for archived candidates: then no vote area at all
  const known = !archived && activeRound !== undefined;
  const canVote = known && isStudentVoting(round);
  const photos = [profileImage, ...carouselImages.filter((u) => u && u !== profileImage)];
  const [current, setCurrent] = useState(0);
  const about = plainText(intro).trim();
  const th = candidateTheme[gender];

  const facts = [
    { label: t("age"), value: age, unit: tc("yrs") },
    { label: t("height"), value: height, unit: tc("cm") },
    { label: t("weight"), value: weight, unit: tc("lb") },
  ];

  const voteArea =
    canVote ? (
      <VoteDialog id={id} name={name} gender={gender} />
    ) : known ? (
      <ClosedVoteButton label={t("vote")} round={round} tone={gender} className="w-full md:w-72" />
    ) : null;

  return (
    <div className="relative isolate overflow-x-clip">
      {/* The page's colour and texture behind the top */}
      <Backdrop gender={gender} />

      <Container className="md:pb-20">
        <div className={cn("grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-14", award ? "pt-9 md:pt-12" : "pt-5 md:pt-10")}>
          {/* Photos: a gradient frame with the crown (or tiara) set on top */}
          <div className="min-w-0 md:sticky md:top-24 md:self-start">
            <div className="relative">
              <div className={cn("rounded-[22px] bg-gradient-to-br p-[3px] shadow-2xl", th.frame, th.frameShadow)}>
                <PhotoStage
                  photos={photos}
                  name={name}
                  index={current}
                  onIndexChange={setCurrent}
                  autoPlay
                  priority
                  sizes="(max-width: 768px) 100vw, (max-width: 1152px) 50vw, 540px"
                  className="aspect-[4/5] rounded-[19px]"
                />
              </div>
              {/* Only archive winners get a title on the photo */}
              {award && (
                <span
                  className={cn(
                    "absolute -top-5 left-1/2 inline-flex h-10 max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r px-4 text-sm font-semibold text-white shadow-lg ring-4 ring-white",
                    th.badge
                  )}
                >
                  <CrownMark gender={gender} className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate">{award}</span>
                </span>
              )}
            </div>
            {photos.length > 1 && (
              <div className="-m-1 mt-2 flex gap-2.5 overflow-x-auto p-1.5" aria-label={t("gallery")}>
                {photos.map((src, i) => (
                  <button
                    key={src + i}
                    type="button"
                    onClick={() => setCurrent(i)}
                    aria-label={`${t("gallery")} ${i + 1}`}
                    aria-pressed={i === current}
                    className={cn(
                      "shrink-0 rounded-xl outline-none transition-[opacity,box-shadow] focus-visible:ring-2 focus-visible:ring-offset-2",
                      th.focus,
                      i === current ? cn("opacity-100 ring-2 ring-offset-2", th.thumbRing) : "opacity-60 hover:opacity-100"
                    )}
                  >
                    <Photo src={src} name={name} compact sizes="64px" fetchPriority="low" className="h-20 w-16 rounded-xl" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details */}
          <div className="min-w-0">
            <h1
              className={cn(
                "bg-gradient-to-r bg-clip-text pb-1 text-[28px] font-bold leading-tight tracking-tight text-transparent md:text-[40px]",
                th.name
              )}
            >
              {name}
            </h1>
            <p className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium", th.soft)}>
              <GraduationCap className="h-4 w-4 shrink-0" aria-hidden />
              <span className="sr-only">{t("major")}: </span>
              {major}
            </p>

            <dl className="mt-5 grid grid-cols-3 gap-2.5">
              {facts.map((f) => (
                <div key={f.label} className={cn("min-w-0 rounded-2xl border px-3 py-3 shadow-sm backdrop-blur-sm", th.chip)}>
                  <dt className={cn("truncate text-xs font-medium", th.chipLabel)}>{f.label}</dt>
                  <dd className="mt-0.5 leading-tight text-gray-900">
                    <span className="text-xl font-bold tabular-nums">{f.value}</span>{" "}
                    <span className="block whitespace-nowrap text-xs font-medium text-gray-600 sm:inline">{f.unit}</span>
                  </dd>
                </div>
              ))}
            </dl>

            {/* Vote: inline on desktop, pinned to the bottom on phones */}
            {voteArea && (
              <div className={cn("mt-6", canVote && "hidden md:block")}>{voteArea}</div>
            )}

            {about && (
              <section className={cn("border-b py-7", th.divider)}>
                <h2 className={cn("mb-2 text-sm font-semibold", th.heading)}>{t("about")}</h2>
                <p className="whitespace-pre-line leading-relaxed text-gray-700">{about}</p>
              </section>
            )}
            {hobbies.length > 0 && (
              <section className="py-7">
                <h2 className={cn("mb-3 text-sm font-semibold", th.heading)}>{t("hobbies")}</h2>
                <ul className="flex flex-wrap gap-2">
                  {hobbies.map(plainText).filter(Boolean).map((h, i) => (
                    <li key={h + i} className={cn("rounded-full border px-3.5 py-1.5 text-sm font-medium", th.hobby)}>
                      {h}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!archived && <CandidateCheers candidateId={id} gender={gender} />}
          </div>
        </div>

        {/* Phones: the vote stays in reach while scrolling this candidate, and
            comes to rest at the end of the page instead of covering the footer */}
        {canVote && (
          <div className={cn("sticky bottom-0 z-30 -mx-4 border-t bg-white/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 md:hidden", th.divider)}>
            {voteArea}
          </div>
        )}
      </Container>
    </div>
  );
}

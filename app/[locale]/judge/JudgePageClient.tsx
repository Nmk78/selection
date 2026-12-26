"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { AlertCircle, Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "@/i18n/routing";
import JudgeVoting from "@/components/JudgeVoting";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import Container from "@/components/site/Container";
import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";
import { ROUNDS, isJudging, normalizeRound, type StoredRound } from "@/convex/rounds";
import type { Id } from "@/convex/_generated/dataModel";

// enter code → checking → welcome (code accepted) → judging
// A QR code on the judge's card opens /judge?j=CODE and goes straight to "checking";
// the code is then dropped from the address and kept for this tab only.
// "waiting": codes are checked only in Second preview and Second vote; before
// (or after) that the page waits and checks by itself when judging opens.
type Phase = "enter" | "checking" | "waiting" | "welcome" | "judging";

// This tab's judge code, so a reload mid-judging picks up where it was
const CODE_KEY = "pu_judge_code";
const keepCode = (c: string) => {
  try {
    sessionStorage.setItem(CODE_KEY, c);
  } catch {}
};
const dropCode = () => {
  try {
    sessionStorage.removeItem(CODE_KEY);
  } catch {}
};

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <Container>
      <div className="mx-auto flex min-h-[calc(100svh-10rem)] max-w-sm flex-col justify-center py-10">{children}</div>
    </Container>
  );
}

function AcceptedMark() {
  return (
    <svg viewBox="0 0 52 52" className="h-16 w-16" aria-hidden>
      <circle cx="26" cy="26" r="24" fill="none" stroke="#e5e7eb" strokeWidth="2" />
      <circle cx="26" cy="26" r="24" fill="none" stroke="#16a34a" strokeWidth="2" className="judge-ring" transform="rotate(-90 26 26)" />
      <path d="M16 27 l7 7 l13 -15" fill="none" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="judge-tick" />
    </svg>
  );
}

export default function JudgePageClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const t = useTranslations("judge");
  const param = (searchParams.get("j") ?? "").trim();

  const [code, setCode] = useState(param); // the code being checked / in use
  const [typed, setTyped] = useState(param);
  const [phase, setPhase] = useState<Phase>(param ? "checking" : "enter");
  // "link" = arrived with ?j= (QR code), "typed" = entered on this page
  const [via, setVia] = useState<"link" | "typed">(param ? "link" : "typed");
  const [rejected, setRejected] = useState<{ code: string; reason: "busy" | "used" | "notFound" | "error" } | null>(null);

  // A ?j= (QR scanned) starts a fresh check; the code then leaves the address
  useEffect(() => {
    if (!param) return;
    if (param !== code || phase === "enter") {
      setCode(param);
      setTyped(param);
      setVia("link");
      setPhase("checking");
    }
    router.replace("/judge", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [param]);

  // Reloaded mid-judging: the code kept for this tab is checked again
  useEffect(() => {
    if (param) return;
    let saved = "";
    try {
      saved = sessionStorage.getItem(CODE_KEY) ?? "";
    } catch {}
    if (saved) {
      setCode(saved);
      setTyped(saved);
      setPhase("checking");
    }
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The event this judge's code is for, once the server has said
  const [roomId, setRoomId] = useState<Id<"metadata">>();
  const live = useQuery(api.metadata.getLive);
  const single = useQuery(api.metadata.getActive, roomId ? { room: roomId } : {});
  const metadata = roomId || !live || live.length < 2 ? single : undefined;
  const checkCode = useMutation(api.secretKeys.checkJudgeCode);
  const candidatesData = useQuery(
    api.candidates.getForJudge,
    (phase === "welcome" || phase === "judging") && code ? { code } : "skip"
  );
  // Waiting: for this code's event, or while that isn't known, for any
  const open = (r?: { round?: StoredRound }) => ["secondPreview", "second"].includes(normalizeRound(r?.round));
  const checkable = roomId ? !!metadata && open(metadata) : !!live?.some(open);

  // The check is a mutation (wrong codes are counted server-side): run it once per "checking"
  useEffect(() => {
    if (phase !== "checking" || !code) return;
    let current = true;
    checkCode({ code })
      .then((res) => {
        if (!current) return;
        if ("roomId" in res && res.roomId) setRoomId(res.roomId);
        if (res.status === "valid") {
          track("judge_code_accepted", { via });
          keepCode(code);
          setRejected(null);
          // Reloading mid-judging skips the welcome screen
          let seen = false;
          try {
            seen = sessionStorage.getItem(`judge_welcomed_${code.toLowerCase()}`) === "1";
          } catch {}
          setPhase(seen ? "judging" : "welcome");
        } else if (res.status === "notOpen" || res.status === "closed" || res.status === "noRoom") {
          keepCode(code);
          setPhase("waiting");
        } else {
          track("judge_code_rejected", { via });
          dropCode();
          setRejected({ code, reason: res.status });
          setPhase("enter");
        }
      })
      .catch(() => {
        if (!current) return;
        setRejected({ code, reason: "error" });
        setPhase("enter");
      });
    return () => {
      current = false;
    };
    // `via` is set together with `code`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, code, checkCode]);

  // Waiting for judging to open: check by itself once it does
  useEffect(() => {
    if (phase === "waiting" && checkable) setPhase("checking");
  }, [phase, checkable]);

  const submitCode = (e: React.FormEvent) => {
    e.preventDefault();
    const c = typed.trim();
    if (!c) return;
    setCode(c);
    setVia("typed");
    setPhase("checking");
  };

  const start = () => {
    try {
      sessionStorage.setItem(`judge_welcomed_${code.toLowerCase()}`, "1");
    } catch {}
    setPhase("judging");
  };

  if (phase === "checking") {
    return (
      <Centered>
        <div className="flex flex-col items-center text-center">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          <p className="mt-4 text-sm text-gray-500">{t("checkingCode")}</p>
          <p className="mt-1 font-code text-2xl tracking-[0.15em] text-gray-900">{code}</p>
        </div>
      </Centered>
    );
  }

  if (phase === "waiting") {
    const past = (r: { round?: StoredRound }) => ROUNDS.indexOf(normalizeRound(r.round)) > ROUNDS.indexOf("second");
    const over = metadata ? past(metadata) : !!live?.length && live.every(past);
    return (
      <Centered>
        <div className="flex flex-col items-center text-center">
          <Image src="/logo-128.webp" alt="" width={40} height={40} className="h-10 w-10" />
          <p className="mt-5 text-sm text-gray-500">{t("judgingAs")}</p>
          <p className="mt-1 font-code text-2xl tracking-[0.15em] text-gray-900">{code}</p>
          <div className="mt-6 w-full rounded-lg bg-gray-50 px-4 py-3 text-left">
            <p className="text-sm font-medium text-gray-900">{t(over ? "roundClosed" : "roundNotOpen")}</p>
            <p className="mt-0.5 text-sm text-gray-500">{t(over ? "roundClosedDesc" : "roundNotOpenLive")}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              dropCode();
              setTyped("");
              setRejected(null);
              setRoomId(undefined);
              setPhase("enter");
            }}
            className="mt-4 h-11 text-sm font-medium text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline"
          >
            {t("change")}
          </button>
        </div>
      </Centered>
    );
  }

  if (phase === "enter") {
    return (
      <Centered>
        <form onSubmit={submitCode}>
          <Image src="/logo-128.webp" alt="" width={40} height={40} className="h-10 w-10" />
          {rejected ? (
            <div role="alert" className="mt-5">
              <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-gray-900">
                <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
                {rejected.reason === "busy"
                  ? t("busyTitle")
                  : rejected.reason === "error"
                    ? t("error")
                    : t("codeNotAccepted", { code: rejected.code })}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-500">
                {rejected.reason === "busy" || rejected.reason === "error"
                  ? t("busyDesc")
                  : `${t(rejected.reason === "used" ? "codeUsed" : "codeNotFound")} ${t("typeInstead")}`}
              </p>
            </div>
          ) : (
            <>
              <h1 className="mt-5 text-2xl font-semibold tracking-tight text-gray-900">{t("title")}</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-500">{t("subtitle2")}</p>
            </>
          )}
          <Label htmlFor="judgeCode" className="mt-8 block text-sm font-medium text-gray-700">
            {t("codeLabel")}
          </Label>
          <Input
            id="judgeCode"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={t("codePlaceholder")}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={!!rejected}
            className={cn(
              "mt-1.5 h-14 text-center font-code text-xl tracking-[0.15em]",
              rejected && "border-red-300"
            )}
          />
          <Button type="submit" disabled={!typed.trim()} size="lg" className="mt-4 h-12 w-full">
            {t("start")}
          </Button>
        </form>
      </Centered>
    );
  }

  const roundOpen = isJudging(metadata?.round);
  // Second vote is over (Second close or Result): nothing will open any more
  const judgingOver = !!metadata && ROUNDS.indexOf(normalizeRound(metadata.round)) > ROUNDS.indexOf("second");
  const finalists = candidatesData ? [...candidatesData.topMales, ...candidatesData.topFemales] : [];

  if (phase === "welcome") {
    return (
      <Centered>
        <div className="flex flex-col items-center text-center">
          <AcceptedMark />
          <p className="judge-rise mt-6 text-sm text-gray-500 [animation-delay:0.6s]">{t("welcome")}</p>
          <h1 className="judge-rise mt-1 text-2xl font-semibold tracking-tight text-gray-900 [animation-delay:0.7s]">
            {t.rich("codeAccepted", {
              code: () => <span className="font-code tracking-[0.12em]">{code}</span>,
            })}
          </h1>
          <div className="judge-rise mt-6 w-full rounded-lg border border-gray-200 text-left [animation-delay:0.85s]">
            <div className="border-b border-gray-200 px-4 py-3">
              <p className="text-xs text-gray-500">{metadata?.title ?? "\u00a0"}</p>
              <p className="mt-0.5 text-[15px] font-medium text-gray-900">
                {candidatesData === undefined ? "\u00a0" : t("finalistsToRate", { n: finalists.length })}
              </p>
            </div>
            <p className="px-4 py-3 text-sm leading-relaxed text-gray-600">{t("howItWorks")}</p>
          </div>
          <div className="judge-rise mt-6 w-full [animation-delay:1s]">
            {metadata !== undefined && !roundOpen ? (
              <div className="rounded-lg bg-gray-50 px-4 py-3 text-left">
                <p className="text-sm font-medium text-gray-900">{t(judgingOver ? "roundClosed" : "roundNotOpen")}</p>
                <p className="mt-0.5 text-sm text-gray-500">{t(judgingOver ? "roundClosedDesc" : "roundNotOpenLive")}</p>
              </div>
            ) : (
              <Button size="lg" className="h-12 w-full" onClick={start} disabled={candidatesData === undefined || finalists.length === 0}>
                {t("start")}
              </Button>
            )}
          </div>
        </div>
      </Centered>
    );
  }

  // Judging
  if (metadata === undefined || candidatesData === undefined) {
    return (
      <Centered>
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-gray-400" />
      </Centered>
    );
  }
  if (!roundOpen) {
    return (
      <Centered>
        <h1 className="text-xl font-semibold text-gray-900">{t(judgingOver ? "roundClosed" : "roundNotOpen")}</h1>
        <p className="mt-1.5 text-sm text-gray-500">{t(judgingOver ? "roundClosedDesc" : "roundNotOpenLive")}</p>
      </Centered>
    );
  }
  if (finalists.length === 0) {
    return (
      <Centered>
        <h1 className="text-xl font-semibold text-gray-900">{t("noCandidates")}</h1>
        <p className="mt-1.5 text-sm text-gray-500">{t("noCandidatesDesc")}</p>
      </Centered>
    );
  }
  return (
    <Container>
      <JudgeVoting candidates={finalists} initialJudgeCode={code} roomId={metadata?._id ?? "no-room"} />
    </Container>
  );
}

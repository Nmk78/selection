"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { EventProvider, eventBase } from "@/lib/event";
import { track } from "@/lib/analytics";
import { useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { isStudentVoting } from "@/convex/rounds";
import KeyPass, { type PassState } from "@/components/check/KeyPass";
import NextStep from "@/components/check/NextStep";
import HowItWorks from "@/components/check/HowItWorks";
import SavePrompt from "@/components/check/SavePrompt";
import {
  forgetChecked,
  forgetKey,
  lastChecked,
  maskKey,
  rememberChecked,
  rememberForTab,
  saveKey,
  useVotingKey,
} from "@/lib/votingKey";

type CheckResult = FunctionReturnType<typeof api.secretKeys.check> | { status: "error" };

function Heading({ compact }: { compact: boolean }) {
  const t = useTranslations("check");
  const my = useLocale() === "my";
  const reduce = useReducedMotion();
  return (
    <motion.header
      initial={{ opacity: 0, y: reduce ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <h1
        className={cn(
          "font-semibold text-gray-950 [text-wrap:balance]",
          my
            ? "text-[25px] leading-[1.45] lg:text-[40px] lg:leading-[1.35]"
            : "text-[30px] leading-[1.1] tracking-[-0.025em] lg:text-[54px] lg:leading-[1.02] lg:tracking-[-0.035em]"
        )}
      >
        {t("title")}
      </h1>
      <p
        className={cn(
          "mt-2 max-w-md text-[15px] text-gray-600 [text-wrap:pretty] lg:mt-4 lg:text-lg",
          // Once a key is in, phones skip this line so the result and its next step stay in view
          compact && "max-lg:hidden",
          my ? "leading-7 lg:leading-8" : "leading-relaxed"
        )}
      >
        {t("subtitle")}
      </p>
    </motion.header>
  );
}

function CheckInner() {
  const t = useTranslations("check");
  const tc = useTranslations("common");
  const tv = useTranslations("voteStatus");
  const router = useRouter();
  const reduce = useReducedMotion();
  // A key arriving in the address (?key=, e.g. from a QR on the slip) is read
  // once, then dropped from the address so it doesn't stay in history, bookmarks
  // or shared links. The key being checked lives in this component (and, once
  // valid, in this tab's sessionStorage), never in the URL.
  const urlKey = (useSearchParams().get("key") ?? "").trim();
  const [keyParam, setKeyParam] = useState(urlKey);
  // The key says which event it's for; until one is found, any live event will do
  const live = useQuery(api.metadata.getLive);
  const checkKey = useMutation(api.secretKeys.check);

  useEffect(() => {
    if (!urlKey) return;
    setKeyParam(urlKey);
    router.replace("/check", { scroll: false });
  }, [urlKey, router]);

  // Coming back to the page (after voting, or with Back): the key last shown
  // as valid in this tab is checked again, so its status is fresh
  useEffect(() => {
    if (urlKey) return;
    const last = lastChecked();
    if (last) setKeyParam((k) => k || last);
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The check is a mutation (wrong keys are counted server-side), so it runs
  // here when the key changes, when the live event changes, or when asked again
  const [result, setResult] = useState<{ key: string; res: CheckResult } | null>(null);
  const [again, setAgain] = useState(0);
  const roomId = live === undefined ? undefined : live.map((r) => r._id).join();
  useEffect(() => {
    // Wait for the room, so one key is sent once
    if (!keyParam || roomId === undefined) return;
    let live = true;
    checkKey({ key: keyParam })
      .then((res) => live && setResult({ key: keyParam, res }))
      .catch(() => live && setResult({ key: keyParam, res: { status: "error" } }));
    return () => {
      live = false;
    };
  }, [keyParam, again, roomId, checkKey]);
  const status = result && result.key === keyParam ? result.res : undefined;

  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(keyParam);
  useEffect(() => setValue(keyParam), [keyParam]);

  // A key saved on this device (lib/votingKey) is offered in place of the field
  const stored = useVotingKey();
  const savedKey = stored?.savedKey ?? null;
  const [editing, setEditing] = useState(false);
  const [answered, setAnswered] = useState<string | null>(null);
  // Saved / removed: said once to screen readers, until the next key
  const [notice, setNotice] = useState("");
  useEffect(() => setNotice(""), [keyParam]);

  const state: PassState = !keyParam
    ? "empty"
    : status === undefined
      ? "checking"
      : status.status === "valid"
        ? "valid"
        : status.status === "notFound"
          ? "invalid"
          : status.status === "busy"
            ? "busy"
            : status.status === "error"
              ? "error"
              : "notOpen";
  const isValid = state === "valid" ? true : state === "invalid" ? false : undefined;
  const valid = status?.status === "valid" ? status : null;
  const event = valid ? live?.find((r) => r._id === valid.roomId) : undefined;
  const room = live === undefined ? undefined : (event ?? null);

  // Every valid key is kept for this tab, so the vote box is filled in
  useEffect(() => {
    if (!keyParam || isValid === undefined) return;
    track("key_checked", { valid: isValid });
    if (isValid) {
      rememberForTab(keyParam);
      rememberChecked(keyParam);
    } else {
      forgetChecked();
    }
  }, [keyParam, isValid]);

  // Too many tries: ask again by itself once the minute is up
  const retryAfter = status?.status === "busy" ? status.retryAfterMs : null;
  useEffect(() => {
    if (retryAfter === null) return;
    const id = setTimeout(() => setAgain((n) => n + 1), retryAfter + 500);
    return () => clearTimeout(id);
  }, [retryAfter]);

  // Back on this tab with a valid key: its votes may have been used meanwhile
  useEffect(() => {
    if (state !== "valid") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") setAgain((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [state]);

  // "Change" (or "Check another key") brings the field up ready to type
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  // A key that isn't found hands the field straight back, text selected, so
  // one wrong letter is a quick fix
  useEffect(() => {
    if (state !== "invalid") return;
    input.current?.focus({ preventScroll: true });
    input.current?.select();
  }, [state, keyParam]);

  const checkThis = (k: string) => {
    if (k.toLowerCase() === keyParam.toLowerCase()) {
      setResult(null);
      setAgain((n) => n + 1);
    } else setKeyParam(k);
  };

  const submit = () => {
    const k = value.trim();
    if (!k) return input.current?.focus();
    if (k.toLowerCase() === keyParam.toLowerCase() && (state === "valid" || state === "invalid" || state === "checking")) {
      input.current?.select();
      return;
    }
    // Put the phone keyboard away so the result is in view
    input.current?.blur();
    checkThis(k);
  };

  const checkAnother = () => {
    setValue("");
    setEditing(true);
    setKeyParam("");
    forgetChecked();
    input.current?.focus();
  };

  const maleUsed = Boolean(valid?.maleVoteFirstRound);
  const femaleUsed = Boolean(valid?.femaleVoteFirstRound);
  const votesLeft = !maleUsed || !femaleUsed;
  const savedHere = Boolean(savedKey && savedKey.toLowerCase() === keyParam.toLowerCase());

  // After a key checks out: offer to save it (or to replace a different saved
  // key). "Not now" keeps it for this tab only. A key with no votes left isn't worth keeping.
  const saveMode =
    state !== "valid"
      ? null
      : savedHere
        ? ("saved" as const)
        : !votesLeft || answered === keyParam
          ? null
          : savedKey
            ? ("replace" as const)
            : ("ask" as const);

  const savedPanel =
    savedKey && !editing
      ? {
          masked: maskKey(savedKey),
          onCheck: () => checkThis(savedKey),
          onChange: () => {
            setNotice("");
            setValue("");
            setEditing(true);
          },
          onRemove: () => {
            forgetKey();
            setValue("");
            setEditing(true);
            setNotice(t("removedDone"));
          },
        }
      : null;

  // One live region that stays in the page, so every result is announced
  let announce = notice;
  if (state === "checking") announce = t("statusChecking");
  else if (state === "invalid") announce = `${t("notFoundTitle")} ${t("notFoundFix")}`;
  else if (state === "busy") announce = `${t("busyTitle")} ${t("busyFix")}`;
  else if (state === "notOpen") announce = t("notOpenTitle");
  else if (state === "error") announce = `${t("errorTitle")} ${t("errorFix")}`;
  else if (state === "valid") {
    const m = !maleUsed;
    const f = !femaleUsed;
    const left = m && f ? t("twoLeft") : m || f ? t("oneLeft", { title: tc(m ? "kingPrince" : "queenPrincess") }) : t("allUsed");
    const closed = (m || f) && room !== undefined && !isStudentVoting(room?.round) ? ` ${tv("closed")}.` : "";
    announce = notice || `${t("validTitle")}. ${left}${closed}`;
  }

  return (
    <div className="relative isolate w-full flex-1 bg-[linear-gradient(to_bottom,hsl(220_33%_97%),white_70%)]">
      <div className="mx-auto flex w-full max-w-lg flex-col px-4 pb-16 pt-5 sm:px-6 sm:pt-10 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-24 lg:px-10 lg:pb-28 lg:pt-20">
        <div className="lg:col-start-1 lg:row-start-1 lg:pt-6">
          <Heading compact={Boolean(keyParam)} />
        </div>

        <div className="relative mt-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
          {/* The pass's two colours, thrown softly onto the page behind it */}
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-x-6 top-16 -z-10 h-72 opacity-50 blur-3xl"
            style={{
              backgroundImage:
                "radial-gradient(50% 60% at 25% 50%, hsl(var(--candidate-male-300) / 0.55), transparent 70%), radial-gradient(50% 60% at 75% 50%, hsl(var(--candidate-female-300) / 0.5), transparent 70%)",
            }}
          />
          <motion.div
            initial={{ opacity: 0, y: reduce ? 0 : 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: reduce ? 0 : 0.06 }}
          >
            <KeyPass
              ref={input}
              state={state}
              value={value}
              onValueChange={setValue}
              onSubmit={submit}
              checkedKey={keyParam}
              maleUsed={maleUsed}
              femaleUsed={femaleUsed}
              saved={savedPanel}
              onUseSaved={savedKey && editing ? () => setEditing(false) : undefined}
              footer={
                saveMode && (
                  <SavePrompt
                    key={`${keyParam}-${saveMode}`}
                    mode={saveMode}
                    savedMasked={savedKey ? maskKey(savedKey) : undefined}
                    onSave={() => {
                      saveKey(keyParam);
                      setNotice(t("savedDone"));
                    }}
                    onNotNow={() => setAnswered(keyParam)}
                  />
                )
              }
            />
          </motion.div>

          {state === "valid" && (
            <div className="mt-6">
              <EventProvider room={event?._id} base={live ? eventBase(event, live) : ""}>
              {live && live.length > 1 && event && (
                <p className="mb-1 px-1 text-sm font-semibold text-candidate-male-700">{event.title}</p>
              )}
              <NextStep
                key={keyParam}
                maleUsed={maleUsed}
                femaleUsed={femaleUsed}
                round={room?.round}
                roundKnown={room !== undefined}
                savedHere={savedHere}
                asking={saveMode === "ask" || saveMode === "replace"}
                onCheckAnother={checkAnother}
              />
              </EventProvider>
            </div>
          )}
        </div>

        <HowItWorks className="mt-12 lg:col-start-1 lg:row-start-2 lg:mt-14 lg:max-w-md" />
      </div>

      <p className="sr-only" aria-live="polite" role="status">
        {announce}
      </p>
    </div>
  );
}

export default function CheckPage() {
  return (
    <Suspense fallback={<div className="min-h-[75vh]" />}>
      <CheckInner />
    </Suspense>
  );
}

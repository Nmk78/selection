"use client";

import { forwardRef, useEffect, type ReactNode } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowRight, Check, Clock, Info, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

// busy: too many wrong keys site-wide this minute; notOpen: no event
// is live, so there are no keys to check; error: the check didn't reach the server
export type PassState = "empty" | "checking" | "invalid" | "valid" | "busy" | "notOpen" | "error";
type Gender = "male" | "female";
type Field = "idle" | "loading" | "available" | "used";

// Very fine grain, so the light surface reads as card stock and not a flat fill
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .1 0 0 0 0 .15 0 0 0 0 .35 0 0 0 .6 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const lamp = {
  male: {
    label: "text-candidate-male-700",
    dot: "bg-candidate-male-500 shadow-[0_0_0_3px_hsl(var(--candidate-male-500)/0.15),0_0_12px_1px_hsl(var(--candidate-male-500)/0.55)]",
    bloom: "radial-gradient(130% 100% at 0% 100%, hsl(var(--candidate-male-200) / 0.75), hsl(var(--candidate-male-50) / 0.6) 45%, transparent 75%)",
  },
  female: {
    label: "text-candidate-female-700",
    dot: "bg-candidate-female-500 shadow-[0_0_0_3px_hsl(var(--candidate-female-500)/0.15),0_0_12px_1px_hsl(var(--candidate-female-500)/0.55)]",
    bloom: "radial-gradient(130% 100% at 100% 100%, hsl(var(--candidate-female-200) / 0.75), hsl(var(--candidate-female-50) / 0.6) 45%, transparent 75%)",
  },
};

// Shared small-caps label: Latin gets tracking and capitals; Burmese has no
// case and reads badly tracked, so it keeps natural spacing and taller leading
const smallLabel = (my: boolean) => cn("text-[11px] font-semibold", my ? "leading-5" : "uppercase tracking-[0.12em]");

/** One of the pass's two vote fields: a small coloured label over a lamp and its state */
function VoteField({
  gender,
  title,
  field,
  order,
  dash,
}: {
  gender: Gender;
  title: string;
  field: Field;
  order: number;
  dash?: boolean;
}) {
  const t = useTranslations("check");
  const reduce = useReducedMotion();
  const my = useLocale() === "my";
  const th = lamp[gender];
  const lit = field === "available";

  return (
    <div className="relative px-5 pb-5 pt-4 sm:px-6">
      <dt className={cn(smallLabel(my), field === "used" ? "text-gray-500" : th.label)}>{title}</dt>
      <dd className="mt-2 flex h-7 items-center gap-2.5">
        {field === "loading" ? (
          <span aria-hidden className="h-3 w-20 rounded-full bg-gray-200/80 motion-safe:animate-pulse" />
        ) : field === "idle" ? (
          <>
            <span aria-hidden className="h-2 w-2 rounded-full bg-gray-300" />
            <span className="text-lg font-semibold text-gray-500">{dash ? t("unknown") : t("oneVote")}</span>
          </>
        ) : (
          <>
            {lit ? (
              <motion.span
                aria-hidden
                initial={reduce ? false : { scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 22, delay: 0.12 + order * 0.09 }}
                className={cn("h-2 w-2 rounded-full", th.dot)}
              />
            ) : (
              <Check aria-hidden className="h-4 w-4 text-gray-400" strokeWidth={2.5} />
            )}
            <span className={cn("text-lg font-semibold", lit ? "text-gray-950" : "text-gray-500")}>
              {lit ? t("available") : t("used")}
            </span>
          </>
        )}
      </dd>
    </div>
  );
}

const statusDot: Record<PassState | "saved", string> = {
  empty: "bg-gray-300",
  saved: "bg-candidate-male-500",
  checking: "bg-candidate-male-500 motion-safe:animate-pulse",
  invalid: "bg-rose-500",
  valid: "bg-emerald-500",
  busy: "bg-amber-500",
  notOpen: "bg-gray-400",
  error: "bg-rose-500",
};

const quietButton =
  "inline-flex h-11 cursor-pointer items-center justify-center rounded-xl px-3.5 text-sm font-semibold transition-colors focus-visible:outline-offset-2";

type Props = {
  state: PassState;
  value: string;
  onValueChange: (v: string) => void;
  onSubmit: () => void;
  /** The key the result belongs to (the one last sent to be checked) */
  checkedKey: string;
  maleUsed?: boolean;
  femaleUsed?: boolean;
  /** A key saved on this device, shown in place of the field (empty state only) */
  saved?: { masked: string; onCheck: () => void; onChange: () => void; onRemove: () => void } | null;
  /** While typing a new key with one saved: a way back to the saved key */
  onUseSaved?: () => void;
  /** Extra strip at the foot of the pass (the save-this-key question) */
  footer?: ReactNode;
};

/**
 * The voting-key pass: a light, wallet-style card you type the key straight
 * onto. Below the key are its two votes, King & Prince and Queen & Princess;
 * each lights up in its own colour when the key is found and the vote is unused.
 */
const KeyPass = forwardRef<HTMLInputElement, Props>(function KeyPass(
  { state, value, onValueChange, onSubmit, checkedKey, maleUsed, femaleUsed, saved, onUseSaved, footer },
  inputRef
) {
  const t = useTranslations("check");
  const tc = useTranslations("common");
  const my = useLocale() === "my";
  const reduce = useReducedMotion();
  const shake = useAnimationControls();

  const invalid = state === "invalid";
  const valid = state === "valid";
  const checking = state === "checking";
  const showSaved = state === "empty" && Boolean(saved);
  // Not answered for this key (busy, not open, no connection): the same key can be sent again
  const unanswered = state === "busy" || state === "notOpen" || state === "error";
  // The field still holds the key that was just checked: nothing new to send
  const unchanged =
    value.trim().toLowerCase() === checkedKey.toLowerCase() && state !== "empty" && !unanswered;
  const ready = value.trim().length > 0 && !unchanged && !checking;

  // A key that isn't found: one short shake of the whole pass
  useEffect(() => {
    if (invalid && !reduce) shake.start({ x: [0, -7, 6, -4, 3, 0], transition: { duration: 0.42, ease: "easeOut" } });
  }, [invalid, checkedKey, reduce, shake]);

  const field = (used?: boolean): Field => (checking ? "loading" : valid ? (used ? "used" : "available") : "idle");
  const maleField = field(maleUsed);
  const femaleField = field(femaleUsed);

  const pill = showSaved ? "saved" : state;
  const status = {
    empty: t("statusIdle"),
    saved: t("statusSaved"),
    checking: t("statusChecking"),
    invalid: t("statusInvalid"),
    valid: t("statusValid"),
    busy: t("statusBusy"),
    notOpen: t("statusNotOpen"),
    error: t("statusError"),
  }[pill];

  // Busy / not open / no connection: one line under the field, in the style of "not found"
  const blocked =
    state === "busy"
      ? { Icon: Clock, icon: "text-amber-600", title: "text-amber-800", head: t("busyTitle"), fix: t("busyFix") }
      : state === "notOpen"
        ? { Icon: Info, icon: "text-gray-500", title: "text-gray-900", head: t("notOpenTitle"), fix: "" }
        : state === "error"
          ? { Icon: AlertCircle, icon: "text-rose-600", title: "text-rose-700", head: t("errorTitle"), fix: t("errorFix") }
          : null;

  return (
    <motion.div
      animate={shake}
      className={cn(
        "relative isolate overflow-hidden rounded-[28px] bg-white text-gray-950",
        "shadow-[0_1px_1px_hsl(224_60%_30%/0.04),0_2px_4px_hsl(224_60%_30%/0.04),0_12px_24px_-8px_hsl(224_60%_30%/0.1),0_32px_64px_-28px_hsl(224_70%_35%/0.22)]"
      )}
      style={{ backgroundImage: "linear-gradient(180deg, #fff 0%, hsl(214 60% 98.5%) 100%)" }}
      aria-busy={checking || undefined}
    >
      {/* Material: grain and a fine border */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-[0.05]" style={{ backgroundImage: GRAIN }} />
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 z-10 rounded-[28px] ring-1 ring-inset transition-colors duration-300",
          invalid ? "ring-rose-300" : "ring-[hsl(220_30%_88%)]"
        )}
      />

      {/* Each vote's colour washes up from under its field once it's lit */}
      {(["male", "female"] as const).map((g) => (
        <motion.div
          key={g}
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10"
          style={{ backgroundImage: lamp[g].bloom }}
          initial={false}
          animate={{ opacity: (g === "male" ? maleField : femaleField) === "available" ? 1 : 0 }}
          transition={{ duration: reduce ? 0 : 0.7, ease: "easeOut", delay: reduce ? 0 : 0.1 }}
        />
      ))}

      {/* While the key is looked up, a soft band of light passes over the pass */}
      {checking && !reduce && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-2/3 bg-gradient-to-r from-transparent via-candidate-male-100/70 to-transparent"
          initial={{ x: "-100%" }}
          animate={{ x: "250%" }}
          transition={{ duration: 1.3, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.15 }}
        />
      )}

      {/* Top row: the event's mark and the pass status */}
      <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
        <span className="font-quindelia text-[22px] leading-none text-candidate-male-700">{t("passBrand")}</span>
        <span
          className="inline-flex h-7 items-center gap-2 rounded-full bg-white px-3 text-xs font-medium text-gray-700 shadow-[0_1px_2px_hsl(224_60%_30%/0.06)] ring-1 ring-inset ring-gray-200"
          aria-hidden
        >
          <span className={cn("h-1.5 w-1.5 rounded-full transition-colors duration-300", statusDot[pill])} />
          {status}
        </span>
      </div>

      {showSaved && saved ? (
        // A key saved on this device: shown masked, with its three actions
        <div className="px-5 pb-4 pt-6 sm:px-6 sm:pt-8">
          <div className="flex items-center justify-between gap-2">
            <p className={cn(smallLabel(my), "text-gray-600")}>{t("savedKeyLabel")}</p>
            <div className="-my-3 -mr-2 flex items-center">
              <button type="button" onClick={saved.onChange} className={cn(quietButton, "text-candidate-male-700 hover:bg-candidate-male-50")}>
                {t("changeKey")}
              </button>
              <span aria-hidden className="h-3.5 w-px bg-gray-200" />
              <button type="button" onClick={saved.onRemove} className={cn(quietButton, "text-gray-600 hover:bg-rose-50 hover:text-rose-700")}>
                {t("removeKey")}
              </button>
            </div>
          </div>
          <div className="mt-2.5 flex h-16 items-center gap-2 rounded-2xl bg-[hsl(220_33%_97%)] pl-4 pr-2 shadow-[inset_0_1px_2px_hsl(224_50%_25%/0.08)] ring-1 ring-inset ring-[hsl(220_25%_88%)]">
            <span className="min-w-0 flex-1 truncate font-code text-[26px] tracking-[0.16em] text-gray-950 sm:text-[28px]">
              {saved.masked}
            </span>
            <motion.button
              type="button"
              onClick={saved.onCheck}
              whileTap={reduce ? undefined : { scale: 0.95 }}
              className={cn(
                "group inline-flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-candidate-male-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-candidate-male-700",
                "shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_4px_10px_-4px_hsl(var(--candidate-male-600)/0.6)] focus-visible:outline-offset-2"
              )}
            >
              {t("checkSaved")}
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
            </motion.button>
          </div>
          <p className={cn("mt-3 text-sm text-gray-600", my ? "leading-6" : "leading-relaxed")}>{t("savedHint")}</p>
        </div>
      ) : (
        <form
          className="px-5 pt-6 sm:px-6 sm:pt-8"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <label htmlFor="voting-key" className={cn("block text-gray-600", smallLabel(my))}>
            {t("keyLabel")}
          </label>
          <div
            className={cn(
              "mt-2.5 flex h-16 items-center gap-2 rounded-2xl pl-4 pr-2 transition-[background-color,box-shadow] duration-200",
              "shadow-[inset_0_1px_2px_hsl(224_50%_25%/0.08)] ring-1 ring-inset",
              invalid ? "bg-rose-50/60 ring-rose-300" : "bg-[hsl(220_33%_97%)] ring-[hsl(220_25%_88%)]",
              "focus-within:bg-white focus-within:ring-2",
              invalid ? "focus-within:ring-rose-400" : "focus-within:ring-candidate-male-500"
            )}
          >
            <input
              ref={inputRef}
              id="voting-key"
              name="voting-key"
              value={value}
              onChange={(e) => onValueChange(e.target.value.replace(/\s+/g, ""))}
              readOnly={checking}
              placeholder="········"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              enterKeyHint="go"
              maxLength={32}
              data-1p-ignore
              data-lpignore="true"
              aria-invalid={invalid || undefined}
              aria-describedby="voting-key-help"
              className={cn(
                "h-full min-w-0 flex-1 bg-transparent font-code text-[26px] tracking-[0.16em] text-gray-950 caret-candidate-male-600 outline-none sm:text-[28px]",
                "placeholder:tracking-[0.3em] placeholder:text-gray-300 selection:bg-candidate-male-200",
                "focus-visible:outline-none"
              )}
            />
            <motion.button
              type="submit"
              aria-label={t("checkStatus")}
              aria-disabled={!ready || undefined}
              whileTap={ready && !reduce ? { scale: 0.92 } : undefined}
              className={cn(
                "grid h-12 w-12 shrink-0 place-items-center rounded-xl transition-[background-color,color,box-shadow] duration-200",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candidate-male-600",
                ready
                  ? "cursor-pointer bg-candidate-male-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_4px_10px_-3px_hsl(var(--candidate-male-600)/0.6)] hover:bg-candidate-male-700"
                  : valid && unchanged
                    ? "cursor-default bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200"
                    : "cursor-default bg-white text-gray-400 ring-1 ring-inset ring-gray-200"
              )}
            >
              {checking ? (
                <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden />
              ) : valid && unchanged ? (
                <Check className="h-5 w-5" strokeWidth={2.5} aria-hidden />
              ) : (
                <ArrowRight className="h-5 w-5" strokeWidth={2.25} aria-hidden />
              )}
            </motion.button>
          </div>

          {/* Help under the field; when the key isn't found, the fix goes here.
              Once a key is found it has done its job and steps aside. */}
          <div
            id="voting-key-help"
            className={cn("text-sm", valid ? "sr-only" : "mt-3 min-h-[2.75rem]", my ? "leading-6" : "leading-relaxed")}
          >
            {invalid ? (
              <div className="flex gap-2">
                <AlertCircle className="mt-[3px] h-4 w-4 shrink-0 text-rose-600" aria-hidden />
                <p>
                  <span className="font-semibold text-rose-700">{t("notFoundTitle")}</span>{" "}
                  <span className="text-gray-700">{t("notFoundFix")}</span>
                </p>
              </div>
            ) : blocked ? (
              <div className="flex gap-2">
                <blocked.Icon className={cn("mt-[3px] h-4 w-4 shrink-0", blocked.icon)} aria-hidden />
                <p>
                  <span className={cn("font-semibold", blocked.title)}>{blocked.head}</span>
                  {blocked.fix && (
                    <>
                      {" "}
                      <span className="text-gray-700">{blocked.fix}</span>
                    </>
                  )}
                </p>
              </div>
            ) : (
              <p className="text-gray-600">
                {t("keyHint")}
                {onUseSaved && state === "empty" && (
                  <>
                    {" "}
                    <button
                      type="button"
                      onClick={onUseSaved}
                      className="-my-3 inline-flex min-h-11 cursor-pointer items-center font-semibold text-candidate-male-700 underline decoration-candidate-male-200 underline-offset-4 hover:decoration-candidate-male-500"
                    >
                      {t("useSaved")}
                    </button>
                  </>
                )}
              </p>
            )}
          </div>
        </form>
      )}

      {/* The two votes on this key */}
      <dl
        className={cn(
          "grid grid-cols-2 border-t border-[hsl(220_25%_90%)] [&>div+div]:border-l [&>div+div]:border-[hsl(220_25%_90%)]",
          showSaved ? "mt-1" : "mt-4 sm:mt-5"
        )}
      >
        <VoteField gender="male" title={tc("kingPrince")} field={maleField} order={0} dash={invalid || unanswered} />
        <VoteField gender="female" title={tc("queenPrincess")} field={femaleField} order={1} dash={invalid || unanswered} />
      </dl>

      {footer}
    </motion.div>
  );
});

export default KeyPass;

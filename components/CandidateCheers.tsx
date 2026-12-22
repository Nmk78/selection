"use client";

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "@/hooks/use-toast";
import { track } from "@/lib/analytics";
import { REACTIONS, ReactionKind, SendResult, getBrowserId, sendCheer, sendReaction } from "@/lib/cheers";
import { cn } from "@/lib/utils";
import { candidateTheme, type Gender } from "./candidate/theme";

function useAgo() {
  const t = useTranslations("cheers");
  return (ts: number) => {
    const min = Math.floor((Date.now() - ts) / 60000);
    if (min < 1) return t("justNow");
    if (min < 60) return t("minAgo", { n: min });
    if (min < 60 * 24) return t("hourAgo", { n: Math.floor(min / 60) });
    return t("dayAgo", { n: Math.floor(min / 1440) });
  };
}

export default function CandidateCheers({ candidateId, gender = "male" }: { candidateId: string; gender?: Gender }) {
  const t = useTranslations("cheers");
  const th = candidateTheme[gender];
  const ago = useAgo();
  const [browserId, setBrowserId] = useState<string>();
  useEffect(() => setBrowserId(getBrowserId()), []);

  const data = useQuery(
    api.cheers.forCandidate,
    browserId ? { candidateId: candidateId as Id<"candidates">, browserId } : "skip"
  );
  // Optimistic state so taps feel instant; the live query catches up
  const [pendingReaction, setPendingReaction] = useState<ReactionKind | null | undefined>(undefined);
  const [sending, setSending] = useState<string | null>(null);

  const explain = (r: SendResult) => {
    if (r.ok) return;
    const msg =
      r.code === "limit" ? t("limit")
      : r.code === "already" ? t("already")
      : r.code === "closed" ? t("closed")
      : t("failed");
    toast({ title: msg, variant: "destructive" });
  };

  const myReaction = pendingReaction !== undefined ? pendingReaction : ((data?.mine.reaction as ReactionKind | null) ?? null);

  const react = async (kind: ReactionKind) => {
    const next = myReaction === kind ? null : kind;
    setPendingReaction(next);
    const r = await sendReaction(candidateId, next);
    if (r.ok && next) track("reaction_sent", { kind: next });
    explain(r);
    setPendingReaction(undefined);
  };

  const cheer = async (presetId: string) => {
    setSending(presetId);
    const r = await sendCheer(candidateId, presetId);
    if (r.ok) track("cheer_sent");
    else track("cheer_failed", { code: r.code ?? "unknown" });
    explain(r);
    setSending(null);
  };

  // Counts shown include the optimistic change
  const count = (kind: ReactionKind) => {
    let n = data?.reactions[kind] ?? 0;
    const server = data?.mine.reaction ?? null;
    if (pendingReaction !== undefined && pendingReaction !== server) {
      if (server === kind) n -= 1;
      if (pendingReaction === kind) n += 1;
    }
    return Math.max(0, n);
  };

  return (
    <section className={cn("mt-1 rounded-3xl border bg-gradient-to-b p-4 shadow-sm sm:p-5", th.card)}>
      <h2 className={cn("mb-3 text-sm font-semibold", th.heading)}>{t("title")}</h2>

      {/* Reactions */}
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("reactLabel")}>
        {REACTIONS.map((r) => {
          const on = myReaction === r.kind;
          return (
            <button
              key={r.kind}
              type="button"
              onClick={() => react(r.kind)}
              disabled={!data}
              aria-pressed={on}
              aria-label={t(r.kind)}
              title={t(r.kind)}
              className={cn(
                "inline-flex h-11 min-w-[64px] items-center justify-center gap-1.5 rounded-full border px-3.5 text-[15px] outline-none transition-[transform,border-color,background-color,box-shadow] focus-visible:ring-2 focus-visible:ring-offset-1 active:scale-95 disabled:opacity-50 motion-reduce:active:scale-100",
                th.focus,
                on ? cn("border-2 shadow-sm", th.reactionOn) : th.reactionOff
              )}
            >
              <span aria-hidden className={cn("transition-transform", on && "scale-110")}>{r.emoji}</span>
              <span className={cn("tabular-nums text-sm", on ? "font-semibold" : "text-gray-600")}>{count(r.kind)}</span>
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-xs text-gray-500">{t("oneEach")}</p>

      {/* Preset cheers */}
      {data && data.presets.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold text-gray-900">{t("pickCheer")}</p>
          <div className="flex flex-wrap gap-2">
            {data.presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => cheer(p.id)}
                disabled={data.mine.cheered || sending !== null}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-offset-1",
                  th.preset,
                  th.focus,
                  !data.mine.cheered && th.reactionOff,
                  data.mine.cheered && "cursor-default opacity-70"
                )}
              >
                <span>{p.text}</span>
                {p.count > 0 && <span className="tabular-nums text-xs text-gray-400">{p.count}</span>}
              </button>
            ))}
          </div>
          {data.mine.cheered && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-green-700">
              <Check className="h-3.5 w-3.5" /> {t("sent")}
            </p>
          )}
        </div>
      )}

      {/* Recent */}
      {data && (
        <div className="mt-6">
          <p className={cn("mb-1 text-sm font-semibold", th.heading)}>{t("recent")}</p>
          {data.recent.length === 0 ? (
            <p className="py-2 text-sm text-gray-500">{t("none")}</p>
          ) : (
            <ul>
              {data.recent.map((c) => (
                <li key={c.id} className={cn("flex items-center justify-between gap-3 border-b py-2.5 text-sm text-gray-700 last:border-0", th.divider)}>
                  <span>{c.text}</span>
                  <time className="shrink-0 text-xs text-gray-500">{ago(c.createdAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

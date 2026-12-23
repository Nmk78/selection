"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { Agenda } from "@/lib/agenda";
import { useHeardLately } from "@/lib/agendaServer";
import { cn } from "@/lib/utils";
import type { StatusRef } from "./Stage";
import css from "./stage.module.css";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * One pale line at the bottom of the projector: what is on, how far the video is,
 * and why something isn't showing. For whoever looks after that laptop.
 */
export default function StatusLine({ agenda, at, round, status, here }: { agenda: Agenda; at: number; round: number; status: StatusRef; here: boolean }) {
  const t = useTranslations("agenda.status");
  const heard = useHeardLately();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, []);

  const { phase } = agenda.pos;
  const middle = phase === "middle";
  const s = middle ? status.current?.() : undefined;
  const what = !middle
    ? t(phase === "start" ? "intro" : "leaving")
    : s
      ? s.kind === "video"
        ? `${s.name}  ${clock(s.time)}${s.length ? ` / ${clock(s.length)}` : ""}`
        : s.kind === "soon"
          ? t("soon", { name: s.name, left: s.left })
          : t(s.kind, { name: "name" in s ? s.name : "" })
      : round > 0
        ? t("candidates", { count: round })
        : t("agenda");
  const parts = [t("program", { n: at + 1, total: agenda.items.length }), what, middle && !agenda.playing && t("paused"), !here && !heard && t("offline")].filter(Boolean);

  return (
    <p
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-[calc(1.7*var(--u))] right-[calc(1.6*var(--u))] z-20 max-w-[70%] truncate text-right text-[length:calc(1.15*var(--u))] font-medium leading-[1.6] tabular-nums portrait:hidden",
        css.themed,
        css.status
      )}
      data-on={s?.kind === "video" ? "video" : s ? "logo" : round > 0 ? "round" : "board"}
    >
      {parts.join("  ·  ")}
    </p>
  );
}

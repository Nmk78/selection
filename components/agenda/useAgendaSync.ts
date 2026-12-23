"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { adoptAgenda, isHostHere, moveSlide, readMyVideo, saysHostHere, updateAgenda, useAgenda } from "@/lib/agenda";
import { isBehind, joinShared, liveOf, planOf } from "@/lib/agendaShare";
import { peopleOf, useAgendaCandidates } from "./useAgendaCandidates";

/**
 * Runs in the admin dashboard, on every tab. Sends this browser's changes to the
 * other devices, takes in changes another admin made, and moves the selection
 * rounds on. Without internet it just waits; this laptop's big screen carries on.
 */
export function AgendaHost() {
  const agenda = useAgenda();
  const plan = useQuery(api.agenda.plan);
  const live = useQuery(api.agenda.live);
  const save = useMutation(api.agenda.save);
  const busy = useRef(false);
  const [turn, setTurn] = useState(0);

  useEffect(() => saysHostHere(), []);

  useEffect(() => {
    if (agenda === undefined || plan === undefined || live === undefined) return;
    if (plan !== null && live && isBehind(agenda, live)) {
      const shared = joinShared(plan, live, agenda);
      if (shared) adoptAgenda(shared);
      return;
    }
    if (!agenda || busy.current || (live && agenda.at <= live.at)) return;
    const mine = planOf(agenda);
    const newPlan = mine !== plan;
    // A press goes out at once; typing in the running order is gathered up
    const timer = setTimeout(
      () => {
        busy.current = true;
        save({ live: liveOf(agenda), ...(newPlan && { plan: mine }) })
          .catch(() => new Promise((r) => setTimeout(r, 3000)))
          .finally(() => {
            busy.current = false;
            setTurn((n) => n + 1);
          });
      },
      newPlan && live && live.pos.id === agenda.pos.id && live.pos.phase === agenda.pos.phase ? 500 : 0
    );
    return () => clearTimeout(timer);
  }, [agenda, plan, live, save, turn]);

  // Selection rounds: the next candidate after their seconds are up
  const data = useAgendaCandidates();
  const now = agenda?.items.find((i) => i.id === agenda.pos.id);
  const auto = Boolean(
    agenda && now && agenda.playing && agenda.pos.phase === "middle" && now.seconds > 0 && peopleOf(now, data).length > 1
  );
  const id = now?.id ?? "";
  const seconds = now?.seconds ?? 0;
  const slide = agenda?.slides[id] ?? 0;
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => updateAgenda((a) => moveSlide(a, id, 1)), seconds * 1000);
    return () => clearTimeout(timer);
  }, [auto, id, seconds, slide]);

  return null;
}

/**
 * For the big screen page. With the dashboard open in this browser it follows
 * that directly; on any other device it follows the shared agenda.
 * `here`: the dashboard is in this browser (undefined until known).
 */
export function useAgendaFollow() {
  const agenda = useAgenda();
  const plan = useQuery(api.agenda.plan);
  const live = useQuery(api.agenda.live);
  const [here, setHere] = useState<boolean>();

  const follow = useCallback(() => {
    const host = isHostHere();
    setHere(host);
    if (host || agenda === undefined || typeof plan !== "string" || !live) return;
    if (agenda && agenda.at === live.at && agenda.tag === live.tag) return;
    const shared = joinShared(plan, live, agenda);
    const mine = readMyVideo();
    if (shared) adoptAgenda(mine ? { ...shared, videos: [mine] } : shared);
  }, [agenda, plan, live]);

  useEffect(() => {
    follow();
    const timer = setInterval(follow, 2000);
    return () => clearInterval(timer);
  }, [follow]);

  return { agenda, here };
}

/** Whether the other devices have this browser's latest change */
export function useShared(): { known: boolean; sent: boolean; at: number } {
  const agenda = useAgenda();
  const live = useQuery(api.agenda.live);
  return { known: live !== undefined, sent: Boolean(agenda && live && live.at >= agenda.at), at: live?.at ?? 0 };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthToken } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { adoptAgenda, isHostHere, moveSlide, readMyVideo, saysHostHere, updateAgenda, useAgenda } from "@/lib/agenda";
import { noteSent, plainClient, useAskServer, useServerAgenda } from "@/lib/agendaServer";
import { isBehind, joinShared, liveOf, planOf } from "@/lib/agendaShare";
import { useRoomId } from "@/lib/event";
import { isLarge, peopleOf, useAgendaCandidates } from "./useAgendaCandidates";

/**
 * Saves over the live connection, and if that hasn't answered in 2 seconds, with a
 * plain request too. Sending twice is safe: the server keeps each change once.
 */
function useSave() {
  const live = useMutation(api.agenda.save);
  const token = useAuthToken();
  const latest = useRef(token);
  useEffect(() => {
    latest.current = token;
  }, [token]);
  return useCallback(
    async (args: Parameters<typeof live>[0]): Promise<{ ok: boolean }> => {
      let done = false;
      const plain = async () => {
        for (;;) {
          await new Promise((r) => setTimeout(r, 2000));
          if (done || !latest.current) return new Promise<never>(() => {});
          try {
            const client = plainClient();
            client.setAuth(latest.current);
            return await client.mutation(api.agenda.save, args);
          } catch {
            // No internet: ask again in a moment
          }
        }
      };
      try {
        return await Promise.race([live(args), plain()]);
      } finally {
        done = true;
      }
    },
    [live]
  );
}

/**
 * Runs in the admin dashboard, on every tab. Sends this browser's changes to the
 * other devices, takes in changes another admin made, and moves the selection
 * rounds on. Without internet it just waits; this laptop's big screen carries on.
 */
export function AgendaHost() {
  const agenda = useAgenda();
  const { plan, live, sentAt } = useServerAgenda();
  useAskServer(true);
  const save = useSave();
  const room = useRoomId();
  const busy = useRef(false);
  const sentPlan = useRef<string | null>(null);
  const [turn, setTurn] = useState(0);

  useEffect(() => saysHostHere(), []);

  useEffect(() => {
    if (agenda === undefined || plan === undefined || live === undefined) return;
    if (plan !== null && live && isBehind(agenda, live)) {
      const shared = joinShared(plan, live, agenda);
      sentPlan.current = null;
      if (shared) adoptAgenda(shared);
      return;
    }
    if (!agenda || busy.current || agenda.at <= sentAt || (live && agenda.at <= live.at)) return;
    const mine = planOf(agenda);
    const newPlan = mine !== plan && mine !== sentPlan.current;
    // A press goes out at once; typing in the running order is gathered up
    const timer = setTimeout(
      () => {
        busy.current = true;
        save({ room, live: liveOf(agenda), ...(newPlan && { plan: mine }) })
          .then(({ ok }) => {
            if (ok && newPlan) sentPlan.current = mine;
            noteSent(agenda.at, room);
          })
          .catch(() => new Promise((r) => setTimeout(r, 3000)))
          .finally(() => {
            busy.current = false;
            setTurn((n) => n + 1);
          });
      },
      newPlan && live && live.pos.id === agenda.pos.id && live.pos.phase === agenda.pos.phase ? 500 : 0
    );
    return () => clearTimeout(timer);
  }, [agenda, plan, live, sentAt, save, turn, room]);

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
  const { plan, live } = useServerAgenda();
  const [laptop, setLaptop] = useState(false);
  useEffect(() => setLaptop(isLarge()), []);
  useAskServer(laptop);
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
  const { live, sentAt } = useServerAgenda();
  return { known: live !== undefined, sent: Boolean(agenda && (sentAt >= agenda.at || (live && live.at >= agenda.at))), at: live?.at ?? 0 };
}

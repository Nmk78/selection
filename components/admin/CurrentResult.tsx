"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useEventRoom, useRoomArg } from "@/lib/event";
import { cn } from "@/lib/utils";
import { finalistsAnnounced, finalistsDecided, isStudentVoting, resultsOut } from "@/convex/rounds";
import TieWarning from "./TieWarning";

interface CurrentResultsProps {
  visible: boolean;
}

// King & Prince in brand blue, Queen & Princess in teal.
const GROUP_TONE = {
  male: {
    heading: "text-candidate-male-800",
    bar: "bg-candidate-male-500",
    list: "border-candidate-male-200 divide-candidate-male-100",
    title: "bg-candidate-male-600 text-white",
    finalist: "border-candidate-male-200 bg-candidate-male-50 text-candidate-male-800",
    score: "text-candidate-male-700",
  },
  female: {
    heading: "text-candidate-female-800",
    bar: "bg-candidate-female-500",
    list: "border-candidate-female-200 divide-candidate-female-100",
    title: "bg-candidate-female-700 text-white",
    finalist: "border-candidate-female-200 bg-candidate-female-50 text-candidate-female-800",
    score: "text-candidate-female-700",
  },
} as const;

const TITLES = {
  male: ["King", "Prince"],
  female: ["Queen", "Princess"],
} as const;

// Live standings, one list per category, in final order (the server already
// applies the event's rule). Finalists are marked; in the results round the
// top two get their titles.
export default function CurrentResults({ visible }: CurrentResultsProps) {
  const candidates = useQuery(api.candidates.getWithStats, useRoomArg());
  const room = useEventRoom();
  const published = resultsOut(room?.round);
  // Finalists are only real once First vote closes; before that the panel shows
  // at most a "top N so far" line, and judge scores only once judging is announced.
  const finalistsFixed = finalistsDecided(room?.round);
  const showJudges = finalistsAnnounced(room?.round);
  const voting = isStudentVoting(room?.round);

  if (candidates === undefined) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true">
        {[0, 1].map((g) => (
          <div key={g} className="space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-gray-100" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-11 animate-pulse rounded-md bg-gray-100" />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">
        No candidates yet, so there are no results to show.
      </p>
    );
  }

  const sorted = [...candidates].sort((a, b) => a.rank - b.rank);
  const isFinalist = (c: (typeof sorted)[number]) => finalistsFixed && c.isFinalist;
  const hasFinalists = sorted.some(isFinalist);

  const groups = [
    { key: "male" as const, title: "King & Prince", list: sorted.filter((c) => c.gender === "male"), cut: room?.maleForSecondRound ?? 0 },
    { key: "female" as const, title: "Queen & Princess", list: sorted.filter((c) => c.gender === "female"), cut: room?.femaleForSecondRound ?? 0 },
  ];

  return (
    <div
      className={cn("grid grid-cols-1 gap-6 md:grid-cols-2", !visible && "pointer-events-none select-none blur-sm")}
      aria-hidden={!visible}
    >
      <TieWarning className="md:col-span-2" />
      {groups.map((g) => (
        <div key={g.key} className="min-w-0">
          <div className="flex items-baseline justify-between gap-2 pb-2">
            <h4 className={cn("flex items-center gap-2 text-sm font-semibold", GROUP_TONE[g.key].heading)}>
              <span aria-hidden className={cn("h-3.5 w-1 rounded-full", GROUP_TONE[g.key].bar)} />
              {g.title}
            </h4>
            <span className="flex gap-3 text-xs text-gray-500">
              <span className="w-12 text-right">Votes</span>
              {showJudges && <span className="w-12 text-right">Judges</span>}
            </span>
          </div>
          {g.list.length === 0 ? (
            <p className="rounded-md border border-dashed border-gray-200 px-3 py-4 text-center text-sm text-gray-500">
              No candidates in this category.
            </p>
          ) : (
            <ol className={cn("divide-y rounded-md border", GROUP_TONE[g.key].list)}>
              {g.list.map((c, i) => {
                const title = published && i < 2 ? TITLES[g.key][i] : null;
                const fin = isFinalist(c);
                const out = hasFinalists && !fin;
                // While students vote, a dashed line under the current top N
                const cutHere =
                  voting && g.cut > 0 && i === g.cut - 1 && i < g.list.length - 1 && g.list.some((x) => x.totalVotes > 0);
                return (
                  <li
                    key={c.id}
                    title={cutHere ? `Top ${g.cut} so far` : undefined}
                    className={cn("flex min-h-11 items-center gap-3 px-3 py-2", out && "text-gray-400", cutHere && "border-b-2 border-dashed border-b-gray-300")}
                  >
                    <span className="w-5 shrink-0 text-right text-sm tabular-nums text-gray-500">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-sm", out ? "text-gray-500" : "text-gray-900")}>
                        {c.name}
                      </span>
                      {(fin || title) && (
                        <span className="mt-0.5 flex flex-wrap gap-1">
                          {title && (
                            <span className={cn("rounded px-1.5 py-px text-[11px] font-semibold", GROUP_TONE[g.key].title)}>
                              {title}
                            </span>
                          )}
                          {fin && (
                            <span className={cn("rounded border px-1.5 py-px text-[11px]", GROUP_TONE[g.key].finalist)}>
                              Finalist
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                    <span className="w-12 shrink-0 text-right text-sm tabular-nums text-gray-700">
                      {c.totalVotes.toLocaleString()}
                    </span>
                    {showJudges && (
                      <span className={cn("w-12 shrink-0 text-right text-sm font-medium tabular-nums", out ? "text-gray-500" : GROUP_TONE[g.key].score)}>
                        {out ? "—" : c.totalRating.toFixed(0)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      ))}
      <p className="text-xs text-gray-500 md:col-span-2">
        {!finalistsFixed
          ? voting
            ? "Ranked by student votes so far. The dashed line marks the current top; finalists are fixed when First vote closes."
            : "Rankings start when First vote opens."
          : hasFinalists
            ? "Finalists are ranked by judge total; student votes only break ties."
            : "Ranked by the scoring rule of this event."}
      </p>
    </div>
  );
}

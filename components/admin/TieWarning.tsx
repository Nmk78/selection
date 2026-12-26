"use client";

import { useQuery } from "convex/react";
import { AlertTriangle } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useRoomArg } from "@/lib/event";
import { cn } from "@/lib/utils";

const CATEGORY = { male: "King & Prince", female: "Queen & Princess" } as const;
const ordinal = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;

/**
 * Amber note for the admin when the live event has a tie at the finalist
 * cut-off or at a winner place. It only reports: the order (and its
 * tie-break) is not changed.
 */
export default function TieWarning({ className }: { className?: string }) {
  const ties = useQuery(api.candidates.getTies, useRoomArg());
  if (!ties || ties.length === 0) return null;

  return (
    <div
      role="status"
      className={cn("flex gap-3 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-900", className)}
    >
      <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <div className="min-w-0">
        <p className="font-semibold">{ties.length === 1 ? "There is a tie" : `There are ${ties.length} ties`}</p>
        <ul className="mt-1 space-y-1">
          {ties.map((tie, i) => (
            <li key={i}>
              <span className="font-medium">{CATEGORY[tie.gender]}</span>
              {tie.at === "finalistCut" ? (
                <>
                  , finalist cut-off: {tie.names[0]} (last finalist) and {tie.names[1]} (first one out) have the same student
                  votes. The list was settled by the system&apos;s fixed order, not by votes.
                </>
              ) : (
                <>
                  , {ordinal(tie.places[0])} and {ordinal(tie.places[1])} place: {tie.names[0]} and {tie.names[1]} have the same
                  score.{" "}
                  {tie.settledBy === "votes"
                    ? "Student votes break the tie."
                    : "Their votes are level too, so the order was settled by the system's fixed order."}
                </>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-amber-800">Decide with the organisers how to handle it before publishing.</p>
      </div>
    </div>
  );
}

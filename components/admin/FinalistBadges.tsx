"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Crown, EyeOff } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { type StoredRound, canMarkFinalists } from "@/convex/rounds";
import { ConfirmDialog, Dot } from "./shared";

/** Shows or hides the Finalist badge on the public home page. On only in the judges' round. */
export default function FinalistBadges({
  room,
}: {
  room: { _id: Id<"metadata">; round?: StoredRound; finalistsShown?: boolean; maleForSecondRound: number; femaleForSecondRound: number };
}) {
  const setShown = useMutation(api.metadata.setFinalistsShown);
  const [asking, setAsking] = useState(false);
  // The wording stays put while the window closes
  const [show, setShow] = useState(true);
  const shown = Boolean(room.finalistsShown);
  const can = canMarkFinalists(room.round);

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 sm:px-5" aria-labelledby="badges-title">
      <div className="min-w-0">
        <h3 id="badges-title" className="flex items-center gap-2 text-base font-semibold text-gray-900">
          <Crown aria-hidden className="h-4 w-4 text-candidate-male-600" />
          Finalist badges
          <span className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
            <Dot className={shown ? "bg-green-500" : "bg-gray-300"} />
            {shown ? "On the website" : "Hidden"}
          </span>
        </h3>
        <p className="mt-0.5 text-xs leading-relaxed text-gray-600">
          {shown
            ? "Everyone can see who the finalists are on the home page."
            : can
              ? "Visitors can't tell who the finalists are until you show the badges."
              : "You can show them from Second preview to Second close."}
        </p>
      </div>
      <Button
        variant={shown ? "outline" : "default"}
        className="h-11 sm:h-9"
        disabled={!shown && !can}
        onClick={() => {
          setShow(!shown);
          setAsking(true);
        }}
      >
        {shown ? <EyeOff className="h-4 w-4" /> : <Crown className="h-4 w-4" />}
        {shown ? "Hide badges" : "Show finalist badges"}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={show ? "Show who the finalists are?" : "Hide the finalist badges?"}
        description={
          show
            ? `The top ${room.maleForSecondRound} KS and top ${room.femaleForSecondRound} QS get a Finalist badge on the home page, and everyone sees it straight away. Votes aren't shown.`
            : "The badges go away, but people may already have seen them."
        }
        confirmLabel={show ? "Show badges" : "Hide badges"}
        onConfirm={() => setShown({ id: room._id, shown: show })}
      />
    </section>
  );
}

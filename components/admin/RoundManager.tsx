"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, Check, Flag, Undo2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useEventRoom, useRoomArg } from "@/lib/event";
import { ROUNDS, Round, isJudging, isStudentVoting, normalizeRound, resultsOut } from "@/convex/rounds";
import { scoringRuleOf } from "@/convex/scoreCalculation";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ConfirmDialog, Dot, ROUND_LABEL, ROUND_PUBLIC, type Tone } from "./shared";
import TieWarning from "./TieWarning";
import { useJudgeCodes } from "./useAdminCounts";

// Round 1 reads blue, Round 2 teal, so the two rounds look different at a glance.
const GROUPS: { title: string; steps: Round[]; tone: Tone }[] = [
  { title: "Round 1 · Students", steps: ["preview", "first", "firstVotingClosed"], tone: "blue" },
  { title: "Round 2 · Judges", steps: ["secondPreview", "second", "secondVotingClosed"], tone: "teal" },
  { title: "Result", steps: ["result"], tone: "blue" },
];

// Static class strings per tone (Tailwind needs them written out in full).
const STEP_TONE: Record<Tone, { heading: string; bar: string; done: string; line: string; current: string }> = {
  blue: {
    heading: "text-candidate-male-700",
    bar: "bg-candidate-male-500",
    done: "bg-candidate-male-600 text-white",
    line: "bg-candidate-male-300",
    current: "bg-candidate-male-600 text-white ring-4 ring-candidate-male-100",
  },
  teal: {
    heading: "text-candidate-female-700",
    bar: "bg-candidate-female-500",
    done: "bg-candidate-female-700 text-white",
    line: "bg-candidate-female-300",
    current: "bg-candidate-female-700 text-white ring-4 ring-candidate-female-100",
  },
};

type Copy = { title: string; label: string; body: React.ReactNode };

// Round control: the one high-stakes switch on event night. The event moves
// along a 7-step timeline one step at a time; every move asks first and says
// what students, judges and the public will see.
export default function RoundManager() {
  const metadata = useEventRoom();
  const judgeCodes = useQuery(api.secretKeys.getAllSpecial, useRoomArg());
  const judges = useJudgeCodes();
  const updateRoundMutation = useMutation(api.metadata.updateRound);
  const [target, setTarget] = useState<Round | null>(null);
  // Decided when the dialog opens: once the round switches, `current` equals
  // `target`, and re-deriving would flip the wording during the close animation
  const [goingBack, setGoingBack] = useState(false);
  const [shown, setShown] = useState<Round | null>(null);

  if (metadata === undefined) {
    return (
      <div className="rounded-lg border border-gray-200 p-4 sm:p-5" aria-busy="true">
        <div className="h-5 w-32 animate-pulse rounded bg-gray-100" />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {GROUPS.map((g) => (
            <div key={g.title} className="h-40 animate-pulse rounded-md bg-gray-100" />
          ))}
        </div>
        <div className="mt-4 h-11 w-48 animate-pulse rounded-md bg-gray-100" />
      </div>
    );
  }
  if (!metadata) return null;

  const current = normalizeRound(metadata.round);
  const currentIndex = ROUNDS.indexOf(current);
  const next: Round | undefined = ROUNDS[currentIndex + 1];
  const prev: Round | undefined = currentIndex > 0 ? ROUNDS[currentIndex - 1] : undefined;
  const isOpen = isStudentVoting(current) || isJudging(current);
  const judgeOnly = scoringRuleOf(metadata) === "judgeOnly";
  const codeCount = judgeCodes?.success ? judgeCodes.data.length : undefined;
  const m = metadata.maleForSecondRound;
  const f = metadata.femaleForSecondRound;

  const noCodesWarning =
    codeCount === 0 ? (
      <p className="font-medium text-red-700">You haven&apos;t added any judge codes yet. Add them under Keys first.</p>
    ) : null;

  // Moving one step forward
  const forwardCopy = (to: Round): Copy => {
    switch (to) {
      case "first":
        return {
          title: "Open First vote?",
          label: "Open First vote",
          body: <p>Students can vote with their keys: one King &amp; Prince vote and one Queen &amp; Princess vote each.</p>,
        };
      case "firstVotingClosed":
        return {
          title: "Close First vote?",
          label: "Close First vote",
          body: (
            <>
              <p className="font-medium text-gray-900">Students can no longer vote.</p>
              <p>
                The finalists (top {m} male and top {f} female by student votes) are fixed. Only judges see them, from Second preview.
              </p>
            </>
          ),
        };
      case "secondPreview":
        return {
          title: "Announce finalists?",
          label: "Announce finalists",
          body: (
            <>
              <p>Judges can open the top {m} male and {f} female. The public can&apos;t tell who they are unless you show the finalist badges.</p>
              <p>Judges still can&apos;t rate until you open Second vote.</p>
              {noCodesWarning}
            </>
          ),
        };
      case "second":
        return {
          title: "Open Second vote?",
          label: "Open Second vote",
          body: (
            <>
              <p>Judges can rate each finalist 1–10 in three categories with their codes, once each.</p>
              {noCodesWarning}
            </>
          ),
        };
      case "secondVotingClosed":
        return {
          title: "Close Second vote?",
          label: "Close Second vote",
          body: (
            <>
              {!judges.loading && !judges.error && (
                <p className="font-medium text-gray-900">
                  {judges.submitted} {judges.submitted === 1 ? "judge has" : "judges have"} submitted so far.
                </p>
              )}
              <p>Anyone who hasn&apos;t pressed Submit can no longer do it.</p>
              <p>The winners stay hidden until you publish the result.</p>
            </>
          ),
        };
      case "result":
        return {
          title: "Publish the result?",
          label: "Publish result",
          body: (
            <>
            <p>
              The winners, decided by{" "}
              {judgeOnly ? "judge ratings only" : "student votes (60%) and judge ratings (40%) together"}, appear on the site
              for everyone.
            </p>
            <p className="font-medium text-gray-900">
              The event then freezes: nothing in it can change, and you can&apos;t go back. Only the owner can unfreeze it.
            </p>
            </>
          ),
        };
      case "preview":
        return { title: "", label: "", body: null };
    }
  };

  // Going back one step from `current`
  const backCopy = (to: Round): Copy => {
    const label = `Back to ${ROUND_LABEL[to]}`;
    switch (current) {
      case "first":
        return {
          title: "Go back to First preview?",
          label,
          body: <p>Students can no longer vote. Votes already cast stay counted.</p>,
        };
      case "firstVotingClosed":
        return {
          title: "Reopen First vote?",
          label,
          body: (
            <p>
              Students can vote again with keys they haven&apos;t used. The fixed finalists are cleared and worked out again when
              First vote closes. Not possible once a judge has rated.
            </p>
          ),
        };
      case "secondPreview":
        return {
          title: "Hide the finalists?",
          label,
          body: <p>Judges can no longer open the finalists.</p>,
        };
      case "second":
        return {
          title: "Close Second vote early?",
          label,
          body: <p>Judges can no longer rate. Ratings already given stay counted.</p>,
        };
      case "secondVotingClosed":
        return {
          title: "Reopen Second vote?",
          label,
          body: <p>Judges whose codes are still unused can rate again.</p>,
        };
      case "result":
        return {
          title: "Hide the result?",
          label,
          body: <p>The winners are no longer shown on the site.</p>,
        };
      case "preview":
        return { title: "", label: "", body: null };
    }
  };

  const open = (round: Round) => {
    setGoingBack(ROUNDS.indexOf(round) < currentIndex);
    setShown(round);
    setTarget(round);
  };
  const copy = shown ? (goingBack ? backCopy(shown) : forwardCopy(shown)) : null;

  const switchTo = async (round: Round) => {
    await updateRoundMutation({ id: metadata._id, round });
    toast({ title: ROUND_LABEL[round], description: ROUND_PUBLIC[round] });
  };

  return (
    <section className="rounded-lg border border-gray-200 bg-white" aria-labelledby="round-title">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 sm:px-5">
        <h3 id="round-title" className="flex items-center gap-2 text-base font-semibold text-gray-900">
          <Flag aria-hidden className="h-4 w-4 text-candidate-male-600" />
          Round
        </h3>
        <span className="flex items-center gap-2 text-sm text-gray-700">
          <Dot className={isOpen ? "bg-green-500" : resultsOut(current) ? "bg-candidate-male-600" : "bg-gray-300"} />
          Step {currentIndex + 1} of {ROUNDS.length}: {ROUND_LABEL[current]}
        </span>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        <TieWarning />
        <div className="grid gap-5 md:grid-cols-[3fr_3fr_2fr] md:gap-4">
          {GROUPS.map((group) => (
            <div key={group.title} className="min-w-0">
              <h4 className={cn("flex items-center gap-2 pb-2 text-xs font-semibold uppercase tracking-wide", STEP_TONE[group.tone].heading)}>
                <span aria-hidden className={cn("h-3 w-1 rounded-full", STEP_TONE[group.tone].bar)} />
                {group.title}
              </h4>
              <ol className="space-y-1">
                {group.steps.map((step, i) => {
                  const index = ROUNDS.indexOf(step);
                  const isCurrent = step === current;
                  const done = index < currentIndex;
                  const last = i === group.steps.length - 1;
                  return (
                    <li
                      key={step}
                      aria-current={isCurrent ? "step" : undefined}
                      className={cn(
                        "relative flex min-h-14 gap-3 rounded-md border px-2.5 py-2",
                        isCurrent
                          ? "border-candidate-male-200 bg-gradient-to-r from-candidate-male-50 to-candidate-female-50 shadow-sm shadow-candidate-male-100"
                          : "border-transparent"
                      )}
                    >
                      {/* Line to the next step in this group */}
                      {!last && (
                        <span
                          aria-hidden
                          className={cn(
                            "absolute left-[21.5px] top-[34px] h-[calc(100%-18px)] w-px",
                            done ? STEP_TONE[group.tone].line : "bg-gray-200"
                          )}
                        />
                      )}
                      <span
                        className={cn(
                          "relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] tabular-nums",
                          isCurrent
                            ? STEP_TONE[group.tone].current
                            : done
                              ? STEP_TONE[group.tone].done
                              : "border border-gray-300 bg-white text-gray-500"
                        )}
                      >
                        {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2">
                          <span
                            className={cn(
                              "text-sm font-medium",
                              isCurrent ? "text-gray-900" : done ? "text-gray-700" : "text-gray-500"
                            )}
                          >
                            {ROUND_LABEL[step]}
                          </span>
                          {isCurrent && (
                            <span className="rounded bg-candidate-male-600 px-1.5 py-px text-[11px] font-semibold text-white">Now</span>
                          )}
                          {done && <span className="sr-only">(done)</span>}
                          {!done && !isCurrent && <span className="sr-only">(upcoming)</span>}
                        </span>
                        <span className={cn("mt-0.5 block text-xs leading-snug", isCurrent ? "text-gray-700" : "text-gray-500")}>
                          {ROUND_PUBLIC[step]}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:items-center">
          {metadata.frozen ? (
            <span className="text-sm text-gray-600">
              {resultsOut(current) ? "The result is published and the event is frozen." : "The event is frozen, so the step can't change."}
            </span>
          ) : next ? (
            <Button className="h-11 sm:h-10" onClick={() => open(next)}>
              Next step: {ROUND_LABEL[next]}
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <span className="text-sm text-gray-500">The result is published. This event is finished.</span>
          )}
          {!metadata.frozen && next === "second" && codeCount === 0 && (
            <span className="text-sm font-medium text-red-700">No judge codes yet. Add them under Keys.</span>
          )}
          {!metadata.frozen && prev && (
            <Button
              variant="ghost"
              className="h-11 text-red-700 hover:bg-red-50 hover:text-red-800 sm:ml-auto sm:h-10"
              onClick={() => open(prev)}
            >
              <Undo2 className="h-4 w-4" />
              Back to {ROUND_LABEL[prev]}
            </Button>
          )}
        </div>

        <p className="text-xs text-gray-500">
          Student votes pick the finalists (top {m} male, top {f} female).{" "}
          {judgeOnly
            ? "Winners are decided by the judges' ratings; student votes only break ties."
            : "Winners are decided by student votes (60%) and judge ratings (40%) together."}
        </p>
      </div>

      {copy && target && (
        <ConfirmDialog
          open={!!target}
          onOpenChange={(o) => !o && setTarget(null)}
          title={copy.title}
          description={copy.body}
          confirmLabel={copy.label}
          destructive={goingBack}
          onConfirm={() => switchTo(target)}
        />
      )}
    </section>
  );
}

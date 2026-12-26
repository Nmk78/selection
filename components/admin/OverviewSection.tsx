"use client";

import { useQuery } from "convex/react";
import { BarChart3, Eye, EyeOff, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useEventRoom, useRoomArg } from "@/lib/event";
import { normalizeRound } from "@/convex/rounds";
import { Button } from "@/components/ui/button";
import { useAskPasscode } from "./Passcode";
import CurrentResults from "./CurrentResult";
import FinalistBadges from "./FinalistBadges";
import RoundManager from "./RoundManager";
import { EmptyHint, StatTile } from "./shared";
import { useJudgeCodes, useKeyStats } from "./useAdminCounts";
import type { AdminTab } from "./AdminNav";

// Event night at a glance: round control, quick counts, live results.
export default function OverviewSection({
  goTo,
  onCreateEvent,
  resultsVisible,
  setResultsVisible,
  isOwner,
}: {
  goTo: (tab: AdminTab) => void;
  onCreateEvent: () => void;
  resultsVisible: boolean;
  setResultsVisible: (v: boolean) => void;
  isOwner: boolean;
}) {
  const room = useEventRoom();
  const candidates = useQuery(api.candidates.getAll, useRoomArg());
  const announcements = useQuery(api.announcements.getAll, isOwner ? {} : "skip");
  const keys = useKeyStats();
  const judges = useJudgeCodes();
  const ask = useAskPasscode();

  // Judges can send ratings, or just could
  const step = normalizeRound(room?.round);
  const judging = step === "second" || step === "secondVotingClosed";

  if (room === null) {
    return (
      <EmptyHint
        title="No live event"
        description="Create an event to start: then add candidates, generate voter keys and add judge codes."
        className="py-16"
      >
        <Button className="h-11 sm:h-10" onClick={onCreateEvent}>
          <Plus className="h-4 w-4" />
          New event
        </Button>
        <Button variant="outline" className="h-11 sm:h-10" onClick={() => goTo("events")}>
          Make an old event live
        </Button>
      </EmptyHint>
    );
  }

  const males = candidates?.filter((c) => c.gender === "male").length ?? 0;
  const females = candidates?.filter((c) => c.gender === "female").length ?? 0;
  const banner = announcements?.filter((a) => a.active).length ?? 0;

  return (
    <div className="space-y-6">
      {/* On desktop the sidebar shows the live event's title */}
      {/* <div className="rounded-lg border border-candidate-male-100 bg-gradient-to-br from-candidate-male-50 to-candidate-female-50 px-4 py-3 lg:hidden">
        <p className="text-xs font-medium text-candidate-male-700">Live event</p>
        <h2 className="mt-0.5 text-lg font-semibold text-gray-900">
          {room === undefined ? <span className="inline-block h-6 w-40 animate-pulse rounded bg-white/70 align-middle" /> : room.title}
        </h2>
      </div> */}
      <RoundManager />

      {judging && !judges.loading && !judges.error && (
        <section aria-live="polite" className="rounded-lg border border-candidate-female-200 bg-candidate-female-50 px-4 py-3 sm:px-5">
          <p className="text-base font-semibold text-gray-900">
            {judges.submitted} {judges.submitted === 1 ? "judge has" : "judges have"} submitted
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-gray-700">
            {judges.codes.length} codes were made for this event, and some may be spares. A judge counts here after pressing Submit.
          </p>
        </section>
      )}

      {room && !room.frozen && <FinalistBadges room={room} />}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatTile
          label="Candidates"
          loading={candidates === undefined}
          value={candidates?.length ?? 0}
          hint={candidates && candidates.length === 0 ? "None yet. Add them →" : `${males} male · ${females} female`}
          onClick={() => goTo("candidates")}
        />
        <StatTile
          label="Voter keys used"
          loading={keys.loading}
          value={
            keys.loading || keys.error ? "—" : (
              <>
                {keys.used.toLocaleString()}
                <span className="text-base font-normal text-gray-500"> / {keys.total.toLocaleString()}</span>
              </>
            )
          }
          hint={!keys.loading && !keys.error && keys.total === 0 ? "None yet. Generate →" : "Used at least one vote"}
          onClick={() => goTo("keys")}
        />
        <StatTile
          label="Judge codes"
          loading={judges.loading}
          value={
            judging ? (
              <>
                {judges.submitted}
                <span className="text-base font-normal text-gray-500"> / {judges.codes.length}</span>
              </>
            ) : (
              judges.codes.length
            )
          }
          hint={judging ? "Codes that have submitted" : !judges.loading && judges.codes.length === 0 ? "None yet. Add them →" : "Print cards in Keys"}
          onClick={() => goTo("keys")}
        />
        {isOwner && <StatTile
          label="Banner"
          loading={announcements === undefined}
          value={banner}
          hint={banner === 0 ? "Nothing on the site banner" : banner === 1 ? "announcement showing" : "announcements showing"}
          onClick={() => goTo("announcements")}
        />}
      </div>

      <section className="rounded-lg border border-gray-200 bg-white" aria-labelledby="results-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-2 sm:px-5">
          <div>
            <h3 id="results-title" className="flex items-center gap-2 text-base font-semibold text-gray-900">
              <BarChart3 aria-hidden className="h-4 w-4 text-candidate-male-600" />
              Live results
            </h3>
            <p className="text-xs text-gray-500">Updates by itself. Hidden by default in case the screen is on a projector.</p>
          </div>
          <Button
            variant="outline"
            className="h-11 sm:h-9"
            onClick={() => (resultsVisible ? setResultsVisible(false) : ask("the results", () => setResultsVisible(true)))}
            aria-pressed={resultsVisible}
          >
            {resultsVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {resultsVisible ? "Hide" : "Show results"}
          </Button>
        </div>
        <div className="p-4 sm:p-5">
          <CurrentResults visible={resultsVisible} />
        </div>
      </section>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { CalendarDays, Pencil, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Doc, Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { ConfirmDialog, Dot, EmptyHint, ROUND_LABEL, SectionHeader, SkeletonRows } from "./shared";
import { isJudging, isStudentVoting, normalizeRound } from "@/convex/rounds";

// Define the Metadata type based on the schema
interface Metadata {
  _id: Id<"metadata">;
  title: string;
  active: boolean;
  description: string;
  maleForSecondRound: number;
  femaleForSecondRound: number;
  leaderBoardCandidates?: number;
  round?: Doc<"metadata">["round"];
  createdAt: number;
  updatedAt: number;
}

// Every event ("room"). One is live; the others are the archive shown on the
// public archive pages. Making one live archives the current one.
export default function ArchiveManager({
  setMetaDataModal,
}: {
  setMetaDataModal: (param: boolean | null, archiveData?: Metadata | null) => void;
}) {
  const archives = useQuery(api.metadata.getAll);
  const setActive = useMutation(api.metadata.setActive);
  const [toActivate, setToActivate] = useState<Metadata | null>(null);

  const live = archives?.find((a) => a.active);
  const others = archives?.filter((a) => !a.active) ?? [];

  const row = (archive: Metadata) => {
    const round = normalizeRound(archive.round);
    return (
      <li key={archive._id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium text-gray-900">
            <Dot className={archive.active ? "bg-green-500" : "bg-gray-300"} />
            <span className="truncate">{archive.title}</span>
          </p>
          <p className="mt-0.5 pl-3.5 text-xs text-gray-500">
            Created {new Date(archive.createdAt).toLocaleDateString()} · top {archive.maleForSecondRound} male / {archive.femaleForSecondRound} female to the final
            {archive.active && ` · ${ROUND_LABEL[round]}`}
          </p>
        </div>
        <div className="flex shrink-0 gap-2 pl-3.5 sm:pl-0">
          {archive.active ? (
            <span className="flex h-11 items-center gap-1.5 px-1 text-sm font-medium text-green-700 sm:h-9">
              <Dot className="bg-green-500" />
              Live now
            </span>
          ) : (
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setToActivate(archive)}>
              Make live
            </Button>
          )}
          <Button
            variant="ghost"
            className="h-11 text-gray-600 hover:bg-candidate-male-50 hover:text-candidate-male-700 sm:h-9"
            onClick={() => setMetaDataModal(true, archive)}
            aria-label={`Edit ${archive.title}`}
          >
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        icon={CalendarDays}
        title="Events"
        description="One event is live on the home page. The rest are in the public archive."
      >
        <Button className="h-11 sm:h-10" onClick={() => setMetaDataModal(true)}>
          <Plus className="h-4 w-4" />
          New event
        </Button>
      </SectionHeader>

      {archives === undefined ? (
        <SkeletonRows rows={4} className="[&>div]:h-16" />
      ) : archives.length === 0 ? (
        <EmptyHint
          title="No events yet"
          description="Create the first event, then add candidates and keys to it."
        >
          <Button className="h-11 sm:h-10" onClick={() => setMetaDataModal(true)}>
            <Plus className="h-4 w-4" />
            New event
          </Button>
        </EmptyHint>
      ) : (
        <>
          {live ? (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Live</h3>
              <ul className="rounded-lg border border-candidate-male-200 bg-candidate-male-50/50">{row(live)}</ul>
            </div>
          ) : (
            <EmptyHint
              title="No live event"
              description="Make one of the events below live, or create a new one."
              className="py-6"
            />
          )}
          {others.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Archive <span className="font-normal text-gray-500">· {others.length}</span></h3>
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">{others.map(row)}</ul>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!toActivate}
        onOpenChange={(o) => !o && setToActivate(null)}
        title={`Make "${toActivate?.title ?? ""}" live?`}
        confirmLabel="Make live"
        onConfirm={async () => {
          if (!toActivate) return;
          await setActive({ id: toActivate._id });
          toast({ title: "Live event changed", description: `${toActivate.title} is now live.` });
        }}
        description={
          <>
            <p>
              It becomes the event on the home page, with the top {toActivate?.maleForSecondRound} male and top{" "}
              {toActivate?.femaleForSecondRound} female going to the final.
            </p>
            {live && (
              <p className="font-medium text-gray-900">
                &ldquo;{live.title}&rdquo; moves to the archive
                {isStudentVoting(live.round)
                  ? ", and its First vote is closed."
                  : isJudging(live.round)
                    ? ", and its Second vote is closed."
                    : "."}
              </p>
            )}
            <p>Candidates, keys and judge codes on this dashboard switch to the new live event. You can switch back at any time.</p>
          </>
        }
      />
    </div>
  );
}

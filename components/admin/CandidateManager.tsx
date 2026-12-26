"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useQuery } from "convex/react";
import { Plus, Search, UsersRound } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useEventRoom, useRoomArg } from "@/lib/event";
import { Doc } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { codeOf } from "@/components/agenda/useAgendaCandidates";
import { cn } from "@/lib/utils";
import { EmptyHint, SectionHeader, focusRing } from "./shared";

interface CandidateManagerProps {
  onAdd: () => void;
  onEdit: (candidateId: string) => void;
  hasActiveEvent: boolean;
  frozen?: boolean;
  onGoToEvents: () => void;
}

type Filter = "all" | "male" | "female";

// King & Prince in brand blue, Queen & Princess in teal.
const GROUP_TONE = {
  male: {
    heading: "text-candidate-male-800",
    bar: "bg-candidate-male-500",
    rule: "border-candidate-male-200",
    card: "hover:border-candidate-male-300 hover:bg-candidate-male-50/60",
    photo: "bg-candidate-male-50",
    edit: "text-candidate-male-700",
  },
  female: {
    heading: "text-candidate-female-800",
    bar: "bg-candidate-female-500",
    rule: "border-candidate-female-200",
    card: "hover:border-candidate-female-300 hover:bg-candidate-female-50/60",
    photo: "bg-candidate-female-50",
    edit: "text-candidate-female-700",
  },
} as const;

const FILTER_ON: Record<Filter, string> = {
  all: "bg-candidate-male-600 text-white",
  male: "bg-candidate-male-600 text-white",
  female: "bg-candidate-female-700 text-white",
};

// The candidate list for the live event, grouped King & Prince / Queen & Princess.
export default function CandidateManager({ onAdd, onEdit, hasActiveEvent, frozen, onGoToEvents }: CandidateManagerProps) {
  const candidates = useQuery(api.candidates.getAll, useRoomArg());
  const room = useEventRoom();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  // getAll comes back shuffled for the public site; keep a stable order here
  const sorted = useMemo(
    () => [...(candidates ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [candidates]
  );
  const males = sorted.filter((c) => c.gender === "male");
  const females = sorted.filter((c) => c.gender === "female");

  const q = query.trim().toLowerCase();
  const matches = (c: Doc<"candidates">) =>
    !q || c.name.toLowerCase().includes(q) || c.major.toLowerCase().includes(q);

  const groups = [
    { key: "male" as const, title: "Male", sub: "King & Prince", list: males, finalists: room?.maleForSecondRound },
    { key: "female" as const, title: "Female", sub: "Queen & Princess", list: females, finalists: room?.femaleForSecondRound },
  ].filter((g) => filter === "all" || filter === g.key);

  return (
    <div className="space-y-5">
      <SectionHeader
        icon={UsersRound}
        title="Candidates"
        description={
          candidates === undefined
            ? "Loading…"
            : `${sorted.length} in this event · ${males.length} male · ${females.length} female`
        }
      >
        <Button onClick={onAdd} disabled={!hasActiveEvent || frozen} className="h-11 sm:h-10">
          <Plus className="h-4 w-4" />
          Add candidate
        </Button>
      </SectionHeader>

      {!hasActiveEvent ? (
        <EmptyHint
          title="No live event"
          description="Candidates belong to an event. Create one or make one live first."
        >
          <Button variant="outline" className="h-11 sm:h-10" onClick={onGoToEvents}>
            Go to Events
          </Button>
        </EmptyHint>
      ) : candidates === undefined ? (
        <CandidateGridSkeleton />
      ) : sorted.length === 0 ? (
        <EmptyHint
          title="No candidates yet"
          description="Add each candidate with a profile photo and at least one gallery photo."
        >
          <Button className="h-11 sm:h-10" onClick={onAdd}>
            <Plus className="h-4 w-4" />
            Add candidate
          </Button>
        </EmptyHint>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or major"
                className="h-11 border-gray-200 pl-9 sm:h-10"
                aria-label="Search candidates"
              />
            </div>
            <div className="flex rounded-md border border-gray-200 p-0.5" role="group" aria-label="Show">
              {(["all", "male", "female"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={cn(
                    "h-10 flex-1 rounded px-3 text-sm capitalize transition-colors sm:h-8",
                    focusRing,
                    filter === f ? cn(FILTER_ON[f], "font-medium") : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {groups.map((g) => {
            const shown = g.list.filter(matches);
            return (
              <section key={g.key} className="space-y-3">
                <div className={cn("flex flex-col gap-0.5 border-b pb-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3", GROUP_TONE[g.key].rule)}>
                  <h3 className={cn("flex items-center gap-2 text-sm font-semibold", GROUP_TONE[g.key].heading)}>
                    <span aria-hidden className={cn("h-3.5 w-1 self-center rounded-full", GROUP_TONE[g.key].bar)} />
                    <span>
                      {g.title} <span className="font-normal text-gray-500">· {g.sub}</span>
                    </span>
                  </h3>
                  <span className="text-xs text-gray-500">
                    {g.list.length} {g.list.length === 1 ? "candidate" : "candidates"}
                    {g.finalists !== undefined && ` · top ${g.finalists} reach the final`}
                  </span>
                </div>
                {g.list.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
                    No {g.title.toLowerCase()} candidates yet.{" "}
                    <button type="button" className={cn("rounded font-medium text-candidate-male-700 underline underline-offset-4", focusRing)} onClick={onAdd}>
                      Add one
                    </button>
                  </p>
                ) : shown.length === 0 ? (
                  <p className="text-sm text-gray-500">No matches for &ldquo;{query}&rdquo;.</p>
                ) : (
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {shown.map((c) => (
                      <li key={c._id}>
                        <button
                          type="button"
                          onClick={() => onEdit(c._id)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-lg border border-gray-200 bg-white p-2 text-left transition-colors",
                            GROUP_TONE[g.key].card,
                            focusRing
                          )}
                        >
                          <span className={cn("relative h-14 w-14 shrink-0 overflow-hidden rounded-md", GROUP_TONE[g.key].photo)}>
                            {c.profileImage && (
                              <Image src={c.profileImage} alt="" fill sizes="56px" className="object-cover" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-gray-900">{c.name}</span>
                            <span className="block truncate text-xs text-gray-500">
                              {codeOf(c) ? <span className="font-semibold text-gray-700">{codeOf(c)}</span> : "No number yet"} · {c.major}
                            </span>
                            <span className="block text-xs text-gray-500">
                              {c.carouselImages.length} gallery {c.carouselImages.length === 1 ? "photo" : "photos"}
                            </span>
                          </span>
                          <span className={cn("shrink-0 pr-1 text-xs font-medium", GROUP_TONE[g.key].edit)}>Edit</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

function CandidateGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg border border-gray-200 p-2">
          <div className="h-14 w-14 animate-pulse rounded-md bg-gray-100" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

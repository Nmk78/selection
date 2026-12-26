"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Plus, Minus, Info, Loader2 } from "lucide-react";
import {
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ErrorNote, serverMessage } from "./shared";
import { isJudging, isStudentVoting } from "@/convex/rounds";

interface NumberInputWithControlsProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  minValue?: number;
  disabled?: boolean;
}

interface MetadataFormData {
  _id?: Id<"metadata">;
  title: string;
  description: string;
  maleForSecondRound: number;
  femaleForSecondRound: number;
  leaderBoardCandidates: number;
}

function NumberInputWithControls({
  id,
  label,
  value,
  onChange,
  minValue = 2,
  disabled = false,
  labelClassName,
}: NumberInputWithControlsProps & { labelClassName?: string }) {
  const increment = () => onChange(Math.max(minValue, value + 1));
  const decrement = () => onChange(Math.max(minValue, value - 1));

  return (
    <div className="space-y-2">
      <Label htmlFor={id} className={cn("text-sm font-normal text-gray-500", labelClassName)}>
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={decrement}
          disabled={disabled || value <= minValue}
          className="h-11 w-11 shrink-0 sm:h-9 sm:w-9"
          aria-label={`Decrease ${label}`}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Input
          id={id}
          name={id}
          type="number"
          value={value}
          readOnly
          disabled={disabled}
          className="h-11 w-16 border-gray-200 text-center tabular-nums sm:h-9"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={increment}
          disabled={disabled}
          className="h-11 w-11 shrink-0 sm:h-9 sm:w-9"
          aria-label={`Increase ${label}`}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export default function MetadataForm({
  closeModal,
  initialData,
}: {
  closeModal: () => void;
  initialData?: MetadataFormData | null;
}) {
  const [isPending, setIsPending] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [maleForSecondRound, setMaleForSecondRound] = useState(5);
  const [femaleForSecondRound, setFemaleForSecondRound] = useState(5);
  const [candidatesForLeaderboard, setCandidatesForLeaderboard] = useState(5);

  const [error, setError] = useState<string | null>(null);
  const faculties = useQuery(api.faculties.mine);
  const mine = useQuery(api.metadata.getMine);
  const [picked, setPicked] = useState<Id<"faculties"> | "">("");
  const facultyId = picked || (faculties?.length === 1 ? faculties[0]._id : "");
  // The one this new event would replace
  const activeRoom = facultyId ? mine?.find((r) => r.active && r.facultyId === facultyId) : undefined;
  const createMetadata = useMutation(api.metadata.create);
  const editMetadata = useMutation(api.metadata.edit);

  // Initialize form with existing data if editing
  useEffect(() => {
    if (initialData) {
      setTitle(initialData.title);
      setDescription(initialData.description);
      setMaleForSecondRound(initialData.maleForSecondRound);
      setFemaleForSecondRound(initialData.femaleForSecondRound);
      setCandidatesForLeaderboard(initialData.leaderBoardCandidates);
    }
  }, [initialData]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      if (initialData && initialData._id) {
        // Editing existing metadata
        await editMetadata({
          id: initialData._id,
          title: title || undefined,
          description: description || undefined,
          maleForSecondRound: maleForSecondRound,
          femaleForSecondRound: femaleForSecondRound,
          leaderBoardCandidates: candidatesForLeaderboard,
        });

        toast({
          title: "Success",
          description: "Event updated.",
        });
      } else {
        // Creating new metadata
        if (!facultyId) {
          setError("Choose the faculty this event is for.");
          return;
        }
        await createMetadata({
          facultyId,
          title,
          description,
          maleForSecondRound,
          femaleForSecondRound,
          leaderBoardCandidates: candidatesForLeaderboard,
        });

        toast({
          title: "Success",
          description: "Event created and live.",
        });
      }
      closeModal();
    } catch (error) {
      setError(serverMessage(error, "Couldn't save the event. Try again."));
    } finally {
      setIsPending(false);
    }
  };

  const infoTip = (text: string) => (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="absolute right-3 top-3 cursor-help rounded-md p-1 text-gray-400 transition-colors hover:text-gray-700"
            aria-label={text}
          >
            <Info className="h-4 w-4" />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <p className="text-sm">{text}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-6">
      {!initialData && faculties && faculties.length > 1 && (
        <div className="space-y-2">
          <Label htmlFor="faculty" className="text-sm font-normal text-gray-500">
            Faculty <span className="text-gray-400">*</span>
          </Label>
          <select
            id="faculty"
            value={facultyId}
            onChange={(e) => setPicked(e.target.value as Id<"faculties">)}
            required
            disabled={isPending}
            className="h-11 w-full rounded-md border border-gray-200 bg-white px-3 text-sm sm:h-10"
          >
            <option value="">Choose a faculty</option>
            {faculties.map((f) => (
              <option key={f._id} value={f._id}>
                {f.short} · {f.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!initialData && activeRoom && (
        <p className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          The new event goes live straight away. &ldquo;{activeRoom.title}&rdquo; moves to the archive
          {isStudentVoting(activeRoom.round)
            ? " and its First vote is closed"
            : isJudging(activeRoom.round)
              ? " and its Second vote is closed"
              : ""}
          .
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="title" className="text-sm font-normal text-gray-500">
          Title <span className="text-gray-400">*</span>
        </Label>
        <Input
          id="title"
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          disabled={isPending}
          placeholder="e.g. PU Selection 2026"
          className="h-11 w-full border-gray-200 sm:h-10"
        />
      </div>

      <div className="relative grid grid-cols-1 gap-4 rounded-lg border border-gray-200 p-4 pr-12 sm:grid-cols-2">
        <NumberInputWithControls
          id="maleForSecondRound"
          label="Male finalists"
          labelClassName="font-medium text-candidate-male-700"
          value={maleForSecondRound}
          onChange={setMaleForSecondRound}
          disabled={isPending}
        />
        <NumberInputWithControls
          id="femaleForSecondRound"
          label="Female finalists"
          labelClassName="font-medium text-candidate-female-700"
          value={femaleForSecondRound}
          onChange={setFemaleForSecondRound}
          disabled={isPending}
        />
        {infoTip("How many candidates per category reach the judging round (top by student votes)")}
      </div>

      <div className="relative rounded-lg border border-gray-200 p-4 pr-12">
        <NumberInputWithControls
          id="leaderboardCandidate"
          label="Leaderboard Top"
          value={candidatesForLeaderboard}
          onChange={setCandidatesForLeaderboard}
          minValue={1}
          disabled={isPending}
        />
        {infoTip("Number of top candidates to display on the leaderboard")}
      </div>

      <div className="space-y-2">
        <Label htmlFor="description" className="text-sm font-normal text-gray-500">
          Description <span className="text-gray-400">*</span>
        </Label>
        <Textarea
          id="description"
          name="description"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          disabled={isPending}
          placeholder="A short line about the event, shown on the site"
          className="w-full resize-none border-gray-200"
        />
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={closeModal}
          disabled={isPending}
          className="h-11 sm:h-10 sm:min-w-[100px]"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isPending}
          className="h-11 sm:h-10 sm:min-w-[140px]"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>{initialData ? "Save event" : "Create event"}</>
          )}
        </Button>
      </div>
    </form>
  );
}

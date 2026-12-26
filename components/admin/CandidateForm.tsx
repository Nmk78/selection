"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useEventRoom, useRoomId } from "@/lib/event";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "@/hooks/use-toast";
import { useAdminAuthHeaders } from "@/lib/useAdminAuthHeaders";
import { codeOf } from "@/components/agenda/useAgendaCandidates";
import { cn } from "@/lib/utils";
import { ConfirmDialog, EmptyHint, ErrorNote, serverMessage } from "./shared";
import { isJudging, isStudentVoting } from "@/convex/rounds";
import { GalleryField, ProfilePhotoField, deleteStoredPhotos } from "./CandidatePhotos";

interface CandidateFormProps {
  closeModal: () => void;
  candidateId?: string;
  /** Told whenever the form has unsaved changes, so closing can ask first. */
  onDirtyChange?: (dirty: boolean) => void;
}

interface FormData {
  name: string;
  gender: "male" | "female";
  major: string;
  age: string;
  height: string;
  weight: string;
  intro: string;
  hobbies: string[];
  profileImage: string | null;
  carouselImages: string[];
  number: string;
}

const EMPTY: FormData = {
  name: "",
  gender: "male",
  major: "",
  age: "",
  height: "",
  weight: "",
  intro: "",
  hobbies: [],
  profileImage: null,
  carouselImages: [],
  number: "",
};

const labelClass = "text-sm font-normal text-gray-700";
const inputClass = "h-11 w-full border-gray-200 sm:h-10";

export default function CandidateForm({ closeModal, candidateId, onDirtyChange }: CandidateFormProps) {
  const [formData, setFormData] = useState<FormData>(EMPTY);
  const [originalData, setOriginalData] = useState<FormData | null>(null);
  const [newHobby, setNewHobby] = useState("");
  const [loading, setLoading] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const getAuthHeaders = useAdminAuthHeaders();
  const photosRef = useRef<HTMLDivElement>(null);

  // Every file uploaded while this form is open. Anything not saved with the
  // candidate is deleted again, so cancelled forms don't leave stray photos.
  const sessionUploads = useRef<string[]>([]);
  const saved = useRef(false);

  const candidate = useQuery(
    api.candidates.getById,
    candidateId ? { id: candidateId as Id<"candidates"> } : "skip"
  );
  const activeRoom = useEventRoom();
  const roomId = useRoomId();
  const createCandidateMutation = useMutation(api.candidates.create);
  const updateCandidateMutation = useMutation(api.candidates.update);
  const deleteCandidateMutation = useMutation(api.candidates.remove);

  // Load the saved candidate once (later live updates don't overwrite typing)
  useEffect(() => {
    if (candidate && !originalData) {
      const initialData: FormData = {
        name: candidate.name,
        gender: candidate.gender,
        major: candidate.major,
        age: String(candidate.age),
        height: String(candidate.height),
        weight: String(candidate.weight),
        intro: candidate.intro,
        hobbies: candidate.hobbies,
        profileImage: candidate.profileImage,
        carouselImages: candidate.carouselImages,
        number: candidate.number === undefined ? "" : String(candidate.number),
      };
      setFormData(initialData);
      setOriginalData(initialData);
    }
  }, [candidate, originalData]);

  // On close without saving, delete the photos uploaded in this session
  useEffect(() => {
    return () => {
      if (!saved.current && sessionUploads.current.length > 0) {
        deleteStoredPhotos(sessionUploads.current, getAuthHeaders());
      }
    };
  }, [getAuthHeaders]);

  const uploading = profileBusy || galleryBusy;
  const dirty = useMemo(
    () =>
      uploading ||
      newHobby.trim() !== "" ||
      JSON.stringify(formData) !== JSON.stringify(originalData ?? EMPTY),
    [formData, originalData, newHobby, uploading]
  );
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  const trackUpload = useCallback((url: string) => {
    sessionUploads.current.push(url);
  }, []);

  if (candidateId && candidate === undefined) {
    return <FormSkeleton />;
  }
  if (candidateId && candidate === null) {
    return (
      <EmptyHint
        title="This candidate no longer exists"
        description="Someone may have deleted them. Close this window to go back to the list."
      >
        <Button variant="outline" className="h-11 sm:h-10" onClick={closeModal}>
          Close
        </Button>
      </EmptyHint>
    );
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddHobby = () => {
    if (newHobby.trim()) {
      setFormData((prev) => ({ ...prev, hobbies: [...prev.hobbies, newHobby.trim()] }));
      setNewHobby("");
    }
  };

  const handleRemoveHobby = (index: number) => {
    setFormData((prev) => ({ ...prev, hobbies: prev.hobbies.filter((_, i) => i !== index) }));
  };

  /** Files that were stored once but aren't part of the saved candidate. */
  const unusedFiles = (final: { profileImage: string; carouselImages: string[] }) => {
    const inUse = new Set([final.profileImage, ...final.carouselImages]);
    const candidates = [
      ...(originalData?.profileImage ? [originalData.profileImage] : []),
      ...(originalData?.carouselImages ?? []),
      ...sessionUploads.current,
    ];
    return Array.from(new Set(candidates.filter((u) => u && !inUse.has(u))));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (uploading) {
      setFormError("Wait for the photos to finish uploading, then save.");
      return;
    }

    // Same rules as before: a profile photo and at least one gallery photo
    const missingProfile = !formData.profileImage;
    const missingGallery = formData.carouselImages.length < 1;
    setProfileError(missingProfile ? "Add a profile photo." : null);
    setGalleryError(missingGallery ? "Add at least one gallery photo." : null);
    if (missingProfile || missingGallery) {
      setFormError(
        missingProfile && missingGallery
          ? "Add a profile photo and at least one gallery photo."
          : missingProfile
            ? "Add a profile photo."
            : "Add at least one gallery photo."
      );
      photosRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const payload = {
      name: formData.name,
      intro: formData.intro,
      gender: formData.gender,
      major: formData.major,
      profileImage: formData.profileImage as string,
      carouselImages: formData.carouselImages,
      height: parseInt(formData.height, 10),
      age: parseInt(formData.age, 10),
      weight: parseInt(formData.weight, 10),
      hobbies: formData.hobbies,
    };

    const number = formData.number.trim() === "" ? null : parseInt(formData.number, 10);

    setLoading(true);
    try {
      if (!candidateId) {
        await createCandidateMutation({ room: roomId, ...payload, number: number ?? undefined });
      } else {
        await updateCandidateMutation({ id: candidateId as Id<"candidates">, ...payload, number });
      }
      saved.current = true;

      // Only after the save succeeded, delete photos that were replaced or removed
      await deleteStoredPhotos(unusedFiles(payload), getAuthHeaders());

      toast({
        title: candidateId ? "Candidate updated" : "Candidate added",
        description: `${formData.name} is saved.`,
      });
      closeModal();
    } catch (error) {
      console.error("Error saving candidate:", error);
      setFormError(serverMessage(error, "Couldn't save the candidate. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!candidateId) return;
    // Use the saved record, not the form, so photos removed in the form but
    // not saved are cleaned up too; plus anything uploaded in this session.
    const saved_ = originalData ?? formData;
    const imagesToDelete = Array.from(
      new Set([
        ...(saved_.profileImage ? [saved_.profileImage] : []),
        ...saved_.carouselImages,
        ...sessionUploads.current,
      ])
    );

    await deleteCandidateMutation({ id: candidateId as Id<"candidates"> });
    saved.current = true;
    await deleteStoredPhotos(imagesToDelete, getAuthHeaders());
    toast({ title: "Candidate deleted", description: `${saved_.name} was removed.` });
    closeModal();
  };

  const studentVoting = isStudentVoting(activeRoom?.round);
  const judging = isJudging(activeRoom?.round);
  const photoCount = (originalData?.profileImage ? 1 : 0) + (originalData?.carouselImages.length ?? 0);

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
      <div className="space-y-8">
        {/* Details */}
        <fieldset className="space-y-5" disabled={loading}>
          <legend className="text-sm font-semibold text-gray-900">Details</legend>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name" className={labelClass}>Name</Label>
              <Input id="name" name="name" value={formData.name} onChange={handleInputChange} required className={inputClass} placeholder="Full name" autoComplete="off" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="major" className={labelClass}>Major</Label>
              <Input id="major" name="major" value={formData.major} onChange={handleInputChange} required className={inputClass} placeholder="e.g. Civil Engineering" autoComplete="off" />
            </div>
          </div>

          <div className="space-y-2">
            <span className={labelClass}>Category</span>
            <RadioGroup
              name="gender"
              value={formData.gender}
              onValueChange={(value) => {
                if (value === "male" || value === "female") {
                  setFormData((prev) => ({ ...prev, gender: value }));
                }
              }}
              className="grid grid-cols-2 gap-2 sm:max-w-md"
            >
              {(
                [
                  ["male", "Male", "King & Prince"],
                  ["female", "Female", "Queen & Princess"],
                ] as const
              ).map(([value, label, hint]) => (
                <Label
                  key={value}
                  htmlFor={`gender-${value}`}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 font-normal",
                    formData.gender === value
                      ? value === "male"
                        ? "border-candidate-male-500 bg-candidate-male-50"
                        : "border-candidate-female-500 bg-candidate-female-50"
                      : "border-gray-200 hover:border-gray-300"
                  )}
                >
                  <RadioGroupItem value={value} id={`gender-${value}`} />
                  <span className="min-w-0">
                    <span className="block text-sm text-gray-900">{label}</span>
                    <span className="block text-xs text-gray-500">{hint}</span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </div>

          <div className="space-y-2">
            <Label htmlFor="number" className={labelClass}>
              {formData.gender === "male" ? "KS number" : "QS number"} <span className="text-gray-400">optional</span>
            </Label>
            <Input id="number" name="number" type="number" inputMode="numeric" min="1" max="999" step="1" value={formData.number} onChange={handleInputChange} className={cn(inputClass, "sm:max-w-[10rem]")} aria-describedby="number-help" />
            <p id="number-help" className="text-xs text-gray-500">
              {Number(formData.number) >= 1 ? (
                <>Shown as <span className="font-semibold text-gray-700">{codeOf({ gender: formData.gender, number: Math.floor(Number(formData.number)) })}</span>.</>
              ) : (
                <>Leave it empty if it isn&apos;t decided yet. You can add it later.</>
              )}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-5">
            <div className="space-y-2">
              <Label htmlFor="age" className={labelClass}>Age</Label>
              <Input id="age" name="age" type="number" inputMode="numeric" min="16" max="100" value={formData.age} onChange={handleInputChange} required className={inputClass} placeholder="20" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="height" className={labelClass}>Height <span className="text-gray-400">cm</span></Label>
              <Input id="height" name="height" type="number" inputMode="numeric" min="0" value={formData.height} onChange={handleInputChange} required className={inputClass} placeholder="170" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="weight" className={labelClass}>Weight <span className="text-gray-400">lb</span></Label>
              <Input id="weight" name="weight" type="number" inputMode="decimal" min="0" step="0.1" value={formData.weight} onChange={handleInputChange} required className={inputClass} placeholder="130" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="intro" className={labelClass}>Introduction</Label>
            <Textarea id="intro" name="intro" value={formData.intro} onChange={handleInputChange} required rows={5} className="w-full resize-y border-gray-200" placeholder="A few lines about the candidate, shown on their page." />
          </div>

          <div className="space-y-2">
            <Label htmlFor="newHobby" className={labelClass}>Hobbies <span className="text-gray-400">optional</span></Label>
            <div className="flex gap-2">
              <Input
                id="newHobby"
                name="newHobby"
                value={newHobby}
                onChange={(e) => setNewHobby(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddHobby();
                  }
                }}
                placeholder="Type a hobby and press Enter"
                className={cn(inputClass, "flex-1")}
              />
              <Button type="button" onClick={handleAddHobby} disabled={loading || !newHobby.trim()} variant="outline" className="h-11 shrink-0 sm:h-10">
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
            {formData.hobbies.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-1">
                {formData.hobbies.map((hobby, index) => (
                  <li key={`${hobby}-${index}`} className="flex items-center rounded-md border border-gray-200 pl-3 text-sm text-gray-700">
                    {hobby}
                    <button
                      type="button"
                      onClick={() => handleRemoveHobby(index)}
                      className="flex h-11 w-10 items-center justify-center text-gray-400 hover:text-red-600 sm:h-8 sm:w-8"
                      aria-label={`Remove ${hobby}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </fieldset>

        {/* Photos */}
        <div ref={photosRef} className="scroll-mt-4 space-y-6 border-t border-gray-200 pt-6">
          <div>
            <p className="text-sm font-semibold text-gray-900">Profile photo</p>
            <div className="mt-3">
              <ProfilePhotoField
                value={formData.profileImage}
                onChange={(url) => {
                  setProfileError(null);
                  setFormData((prev) => ({ ...prev, profileImage: url }));
                }}
                onUploaded={trackUpload}
                onBusyChange={setProfileBusy}
                error={profileError}
                disabled={loading}
              />
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">Gallery</p>
            <div className="mt-3">
              <GalleryField
                value={formData.carouselImages}
                onChange={(urls) => {
                  setGalleryError(null);
                  setFormData((prev) => ({ ...prev, carouselImages: urls }));
                }}
                onUploaded={trackUpload}
                onBusyChange={setGalleryBusy}
                error={galleryError}
                disabled={loading}
              />
            </div>
          </div>
          {candidateId && (
            <p className="text-xs text-gray-500">
              Removed photos are only deleted when you save. Close without saving to keep the old ones.
            </p>
          )}
        </div>
      </div>

      {/* Actions stay in view at the bottom of the window */}
      <div className="sticky bottom-0 -mx-4 -mb-4 mt-8 border-t border-gray-200 bg-white px-4 py-3 sm:-mx-6 sm:-mb-6 sm:px-6">
        {formError && <ErrorNote className="mb-3">{formError}</ErrorNote>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          {candidateId && (
            <Button
              type="button"
              disabled={loading}
              variant="ghost"
              onClick={() => setConfirmDelete(true)}
              className="h-11 text-red-600 hover:bg-red-50 hover:text-red-700 sm:mr-auto sm:h-10"
            >
              <Trash2 className="h-4 w-4" />
              Delete candidate
            </Button>
          )}
          {uploading && (
            <span className="flex items-center justify-center gap-2 text-sm text-gray-500 sm:ml-auto">
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading photos…
            </span>
          )}
          <Button type="button" variant="outline" onClick={closeModal} disabled={loading} className={cn("h-11 sm:h-10 sm:min-w-[100px]", !uploading && "sm:ml-auto")}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading || uploading} className="h-11 sm:h-10 sm:min-w-[140px]">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : candidateId ? (
              "Save changes"
            ) : (
              "Add candidate"
            )}
          </Button>
        </div>
      </div>

      {candidateId && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          destructive
          title={`Delete ${originalData?.name ?? "this candidate"}?`}
          confirmLabel="Delete candidate"
          onConfirm={handleDelete}
          description={
            <>
              <p>
                This removes the candidate, every student vote and judge rating they received, and their{" "}
                {photoCount} {photoCount === 1 ? "photo" : "photos"}. It can&apos;t be undone.
              </p>
              {(studentVoting || judging) && (
                <p className="font-medium text-red-700">
                  {studentVoting ? "First vote" : "Second vote"} is open right now. Deleting changes the live results.
                </p>
              )}
            </>
          }
        />
      )}
    </form>
  );
}

function FormSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5" aria-busy="true" aria-label="Loading candidate">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="h-16 animate-pulse rounded-md bg-gray-100" />
        <div className="h-16 animate-pulse rounded-md bg-gray-100" />
      </div>
      <div className="h-16 w-2/3 animate-pulse rounded-md bg-gray-100" />
      <div className="h-28 animate-pulse rounded-md bg-gray-100" />
      <div className="flex gap-4">
        <div className="h-40 w-40 animate-pulse rounded-lg bg-gray-100" />
        <div className="h-40 flex-1 animate-pulse rounded-lg bg-gray-100" />
      </div>
    </div>
  );
}

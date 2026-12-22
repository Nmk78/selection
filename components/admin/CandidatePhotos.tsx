"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useDropzone, type FileRejection } from "react-dropzone";
import { genUploader } from "uploadthing/client";
import { ImagePlus, Loader2, RotateCcw, Trash2, Upload, X } from "lucide-react";
import type { OurFileRouter } from "@/app/api/uploadthing/core";
import { Button } from "@/components/ui/button";
import { useAdminAuthHeaders } from "@/lib/useAdminAuthHeaders";
import { extractKeyFromUrl, cn } from "@/lib/utils";
import { shrinkImage } from "@/lib/shrinkImage";
import { serverMessage } from "./shared";

// Candidate photo fields. A photo uploads as soon as it is picked, with its own
// progress and its own error + "Try again", so the admin knows the photos are
// safe before pressing Save. Uploads that never get saved are deleted again by
// the form (see CandidateForm).

export const MAX_GALLERY = 10;
const MAX_BYTES = 4 * 1024 * 1024; // same as the upload route (4MB)

const { uploadFiles } = genUploader<OurFileRouter>({ package: "@uploadthing/react" });

/** Delete stored files from UploadThing through our admin-only API route. */
export async function deleteStoredPhotos(urls: string[], headers: Record<string, string>) {
  const fileKeys = urls.map(extractKeyFromUrl).filter(Boolean);
  if (fileKeys.length === 0) return;
  try {
    const res = await fetch("/api/uploadthing/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ fileKeys }),
      keepalive: true,
    });
    if (!res.ok) console.error("Failed to delete images from UploadThing");
  } catch (error) {
    console.error("Error deleting images from UploadThing:", error);
  }
}

type Upload = {
  id: string;
  file: File;
  preview: string;
  progress: number;
  error: string | null;
};

function describeRejections(rejections: FileRejection[]) {
  return rejections.map(({ file, errors }) => {
    const code = errors[0]?.code;
    if (code === "file-too-large") return `${file.name} is larger than 4 MB.`;
    if (code === "file-invalid-type") return `${file.name} isn't a photo (use JPG, PNG or WebP).`;
    return `${file.name}: ${errors[0]?.message ?? "can't be used."}`;
  });
}

/**
 * Upload state for one field. `onStored` hears about every stored file (so the
 * form can clean up unsaved ones); `onDone` only about uploads still wanted.
 */
function useUploads(onDone: (url: string) => void, onStored: (url: string) => void) {
  const getAuthHeaders = useAdminAuthHeaders();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onStoredRef = useRef(onStored);
  onStoredRef.current = onStored;
  // Ids the admin removed while they were still uploading
  const dropped = useRef(new Set<string>());
  // The resized copy of each photo (longest side 1600px, WebP/JPEG at 80%),
  // made once so "Try again" doesn't redo it
  const shrunk = useRef(new Map<string, Promise<File>>());

  // Free preview memory when the field goes away
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;
  useEffect(
    () => () => uploadsRef.current.forEach((u) => URL.revokeObjectURL(u.preview)),
    []
  );

  const patch = (id: string, change: Partial<Upload>) =>
    setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...change } : u)));

  const run = useCallback(async (upload: Upload) => {
    patch(upload.id, { progress: 0, error: null });
    try {
      let file = shrunk.current.get(upload.id);
      if (!file) {
        file = shrinkImage(upload.file);
        shrunk.current.set(upload.id, file);
      }
      const res = await uploadFiles("imageUploader", {
        files: [await file],
        headers: getAuthHeaders,
        onUploadProgress: ({ progress }) => patch(upload.id, { progress }),
      });
      const url = res?.[0]?.url;
      if (!url) throw new Error("The upload didn't return a link. Try again.");
      onStoredRef.current(url);
      shrunk.current.delete(upload.id);
      URL.revokeObjectURL(upload.preview);
      if (dropped.current.has(upload.id)) return;
      setUploads((list) => list.filter((u) => u.id !== upload.id));
      onDoneRef.current(url);
    } catch (error) {
      if (dropped.current.has(upload.id)) return;
      const msg = serverMessage(error, "Upload failed. Check the connection and try again.");
      patch(upload.id, {
        error: msg === "Unauthorized" ? "Upload refused: you need to be signed in as an admin." : msg,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getAuthHeaders]);

  const add = (files: File[]) => {
    const created = files.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      preview: URL.createObjectURL(file),
      progress: 0,
      error: null,
    }));
    setUploads((list) => [...list, ...created]);
    created.forEach(run);
  };

  const discard = (id: string) => {
    dropped.current.add(id);
    shrunk.current.delete(id);
    setUploads((list) => {
      const u = list.find((x) => x.id === id);
      if (u) URL.revokeObjectURL(u.preview);
      return list.filter((x) => x.id !== id);
    });
  };

  return { uploads, add, retry: run, discard };
}

function ProgressOverlay({ upload, onRetry, onDiscard }: {
  upload: Upload;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  if (upload.error) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/90 p-2 text-center">
        <p className="line-clamp-3 text-xs text-red-700">{upload.error}</p>
        <div className="flex gap-1">
          <Button type="button" size="sm" variant="outline" className="h-11 sm:h-9" onClick={onRetry}>
            <RotateCcw className="h-4 w-4" />
            Try again
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-11 w-11 sm:h-9 sm:w-9"
            onClick={onDiscard}
            aria-label="Remove this photo"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="absolute inset-x-0 bottom-0 bg-white/90 px-2 py-1.5">
      <div className="flex items-center justify-between text-xs text-gray-700">
        <span className="flex items-center gap-1">
          <Loader2 className="h-3 w-3 animate-spin" />
          Uploading
        </span>
        <span className="tabular-nums">{Math.round(upload.progress)}%</span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-gray-200">
        <div className="h-full bg-candidate-male-600" style={{ width: `${Math.max(4, upload.progress)}%` }} />
      </div>
    </div>
  );
}

function useImageDrop({
  onFiles,
  multiple,
  disabled,
  onRejected,
}: {
  onFiles: (files: File[]) => void;
  multiple: boolean;
  disabled?: boolean;
  onRejected: (messages: string[]) => void;
}) {
  return useDropzone({
    accept: { "image/*": [] },
    maxSize: MAX_BYTES,
    multiple,
    disabled,
    onDrop: (accepted, rejected) => {
      onRejected(describeRejections(rejected));
      if (accepted.length) onFiles(accepted);
    },
  });
}

/** One profile photo: pick, replace, remove. */
export function ProfilePhotoField({
  value,
  onChange,
  onUploaded,
  onBusyChange,
  error,
  disabled,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  onUploaded: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const [rejected, setRejected] = useState<string[]>([]);
  const { uploads, add, retry, discard } = useUploads(onChange, onUploaded);
  const current = uploads[uploads.length - 1];

  useEffect(() => onBusyChange(uploads.some((u) => !u.error)), [uploads, onBusyChange]);

  const { getRootProps, getInputProps, open, isDragActive } = useImageDrop({
    multiple: false,
    disabled,
    onRejected: setRejected,
    onFiles: (files) => {
      // A new pick replaces any upload still in progress for this slot
      uploads.forEach((u) => discard(u.id));
      add(files.slice(0, 1));
    },
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div
          {...getRootProps()}
          className={cn(
            "relative aspect-square w-40 shrink-0 cursor-pointer overflow-hidden rounded-lg border bg-gray-50",
            error ? "border-red-300" : "border-gray-200",
            !value && !current && "border-dashed",
            isDragActive && "border-candidate-male-500 bg-candidate-male-50"
          )}
          aria-label={value ? "Replace profile photo" : "Add profile photo"}
        >
          <input {...getInputProps()} />
          {current ? (
            <>
              <Image src={current.preview} alt="New profile photo" fill className="object-cover" unoptimized />
              <ProgressOverlay
                upload={current}
                onRetry={() => retry(current)}
                onDiscard={() => discard(current.id)}
              />
            </>
          ) : value ? (
            <Image src={value} alt="Profile photo" fill className="object-cover" sizes="160px" />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center text-gray-500">
              <ImagePlus className="h-6 w-6" />
              <span className="text-sm text-gray-700">Add photo</span>
              <span className="text-xs">Drop here or tap</span>
            </div>
          )}
        </div>
        <div className="space-y-2 text-sm text-gray-500">
          <p>Square photos work best. JPG, PNG or WebP, up to 4 MB.</p>
          <p>Shown on the candidate card and at the top of their page.</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-10"
              onClick={open}
              disabled={disabled}
            >
              <Upload className="h-4 w-4" />
              {value || current ? "Replace" : "Choose photo"}
            </Button>
            {value && !current && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 text-red-600 hover:bg-red-50 hover:text-red-700 sm:h-10"
                onClick={() => onChange(null)}
                disabled={disabled}
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      {rejected.map((m) => (
        <p key={m} className="text-sm text-red-700">{m}</p>
      ))}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

/** Up to 10 gallery photos, shown in this order in the candidate's carousel. */
export function GalleryField({
  value,
  onChange,
  onUploaded,
  onBusyChange,
  error,
  disabled,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  onUploaded: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const [rejected, setRejected] = useState<string[]>([]);
  // Always append to the latest list, even when several uploads finish together
  const valueRef = useRef(value);
  valueRef.current = value;
  const { uploads, add, retry, discard } = useUploads((url) => {
    const next = [...valueRef.current, url];
    valueRef.current = next;
    onChange(next);
  }, onUploaded);

  useEffect(() => onBusyChange(uploads.some((u) => !u.error)), [uploads, onBusyChange]);

  const room = MAX_GALLERY - value.length - uploads.length;

  const { getRootProps, getInputProps, isDragActive } = useImageDrop({
    multiple: true,
    disabled: disabled || room <= 0,
    onRejected: setRejected,
    onFiles: (files) => {
      const fit = files.slice(0, Math.max(0, room));
      const over = files.length - fit.length;
      if (over > 0) {
        setRejected((r) => [
          ...r,
          `Only ${MAX_GALLERY} gallery photos are allowed; ${over} ${over === 1 ? "photo was" : "photos were"} left out.`,
        ]);
      }
      add(fit);
    },
  });

  const move = (index: number, dir: -1 | 1) => {
    const next = [...value];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {value.map((url, index) => (
          <div key={url} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <div className="relative aspect-square bg-gray-50">
              <Image src={url} alt={`Gallery photo ${index + 1}`} fill className="object-cover" sizes="200px" />
              <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 text-xs tabular-nums text-gray-700">
                {index + 1}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-gray-200">
              <div className="flex">
                <button
                  type="button"
                  className="flex h-11 w-11 items-center justify-center text-gray-500 hover:text-gray-900 disabled:opacity-30 sm:h-9 sm:w-9"
                  onClick={() => move(index, -1)}
                  disabled={disabled || index === 0}
                  aria-label={`Move photo ${index + 1} earlier`}
                >
                  <span aria-hidden>←</span>
                </button>
                <button
                  type="button"
                  className="flex h-11 w-11 items-center justify-center text-gray-500 hover:text-gray-900 disabled:opacity-30 sm:h-9 sm:w-9"
                  onClick={() => move(index, 1)}
                  disabled={disabled || index === value.length - 1}
                  aria-label={`Move photo ${index + 1} later`}
                >
                  <span aria-hidden>→</span>
                </button>
              </div>
              <button
                type="button"
                className="flex h-11 w-11 items-center justify-center text-red-600 hover:bg-red-50 hover:text-red-700 sm:h-9 sm:w-9"
                onClick={() => onChange(value.filter((u) => u !== url))}
                disabled={disabled}
                aria-label={`Remove photo ${index + 1}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}

        {uploads.map((u) => (
          <div key={u.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <div className="relative aspect-square bg-gray-50">
              <Image src={u.preview} alt={u.file.name} fill className="object-cover" unoptimized />
              <ProgressOverlay upload={u} onRetry={() => retry(u)} onDiscard={() => discard(u.id)} />
            </div>
            <p className="truncate border-t border-gray-200 px-2 py-2 text-xs text-gray-500">{u.file.name}</p>
          </div>
        ))}

        {room > 0 && (
          <div
            {...getRootProps()}
            className={cn(
              "flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-gray-50 p-3 text-center text-gray-500 transition-colors hover:border-candidate-male-300 hover:text-candidate-male-700",
              error ? "border-red-300" : "border-gray-200",
              isDragActive && "border-candidate-male-500 bg-candidate-male-50"
            )}
            role="button"
            aria-label="Add gallery photos"
          >
            <input {...getInputProps()} />
            <ImagePlus className="h-6 w-6" />
            <span className="text-sm text-gray-700">Add photos</span>
            <span className="text-xs">{room} more allowed</span>
          </div>
        )}
      </div>
      <p className="text-xs text-gray-500">
        {value.length} of {MAX_GALLERY}. Shown in this order in the candidate&apos;s photo carousel. Pick several at once if you like.
      </p>
      {rejected.map((m) => (
        <p key={m} className="text-sm text-red-700">{m}</p>
      ))}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

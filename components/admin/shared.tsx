"use client";

import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Round } from "@/convex/rounds";

export type { Round };

// Shared building blocks for the admin dashboard. One look for every section:
// white panels with a gray-200 hairline, a semibold title, brand-blue actions.
//
// Colour rules: brand blue (candidate-male) marks actions, the current place
// and King & Prince data; teal (candidate-female) marks Queen & Princess data
// and Round 2. Red, amber and green keep their status meanings. Everything
// else stays neutral gray.

/** Brand-blue keyboard focus ring for custom (non-shadcn) buttons. */
export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candidate-male-500 focus-visible:ring-offset-2";

export type Tone = "blue" | "teal";

/** Text, tint and solid classes for the two brand tones. */
export const TONE = {
  blue: {
    text: "text-candidate-male-700",
    strong: "text-candidate-male-800",
    soft: "bg-candidate-male-50",
    border: "border-candidate-male-200",
    solid: "bg-candidate-male-600 text-white",
    dot: "bg-candidate-male-500",
  },
  teal: {
    text: "text-candidate-female-700",
    strong: "text-candidate-female-800",
    soft: "bg-candidate-female-50",
    border: "border-candidate-female-200",
    solid: "bg-candidate-female-700 text-white",
    dot: "bg-candidate-female-500",
  },
} as const;

/**
 * The readable part of a Convex (or other) error. Convex wraps the message as
 * "[CONVEX M(x:y)] [Request ID: …] Server Error\nUncaught Error: <message>\n at …".
 */
export function serverMessage(error: unknown, fallback = "Something went wrong. Try again.") {
  // Written for the admin by our own functions; anything else is hidden by the live server
  if (error instanceof ConvexError && typeof error.data === "string") return error.data;
  if (!(error instanceof Error) || !error.message) return fallback;
  const raw = error.message;
  const uncaught = raw.match(/Uncaught Error:\s*([^\n]+)/);
  if (uncaught) return uncaught[1].trim();
  const firstLine = raw
    .replace(/\[CONVEX [^\]]*\]\s*/g, "")
    .replace(/\[Request ID: [^\]]*\]\s*/g, "")
    .split("\n")[0]
    .trim();
  if (!firstLine || firstLine === "Server Error") return fallback;
  return firstLine;
}

/** Section title row: heading, one line under it, actions on the right. */
export function SectionHeader({
  title,
  description,
  icon: Icon,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Section icon, shown in a small brand-blue tile. */
  icon?: React.ComponentType<{ className?: string }>;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span
            aria-hidden
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-candidate-male-50 text-candidate-male-700 ring-1 ring-inset ring-candidate-male-100"
          >
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
        </div>
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** A bordered box with an optional title row. */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-gray-200 bg-white", className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && <h3 className="text-base font-semibold text-gray-900">{title}</h3>}
            {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** A number with a label. Becomes a button when `onClick` is given. */
export function StatTile({
  label,
  value,
  hint,
  onClick,
  loading,
  tone = "blue",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  onClick?: () => void;
  loading?: boolean;
  /** Colour of the number: blue by default, teal for Queen & Princess data. */
  tone?: Tone;
}) {
  const body = (
    <>
      <span className="text-xs text-gray-500">{label}</span>
      {loading ? (
        <span className="mt-1.5 block h-7 w-16 animate-pulse rounded bg-gray-100" />
      ) : (
        <span className={cn("mt-1 block text-2xl font-semibold tabular-nums", TONE[tone].text)}>
          {value}
        </span>
      )}
      {hint && <span className="mt-0.5 block text-xs text-gray-500">{hint}</span>}
    </>
  );
  const cls =
    "block min-w-0 rounded-lg border border-gray-200 bg-white px-4 py-3 text-left";
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          cls,
          "transition-colors hover:border-candidate-male-200 hover:bg-candidate-male-50/50",
          focusRing
        )}
      >
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
}

/** Empty state that tells the admin what to do next. */
export function EmptyHint({
  title,
  description,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-candidate-male-200 bg-candidate-male-50/40 px-6 py-10 text-center",
        className
      )}
    >
      <p className="text-sm font-medium text-gray-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-gray-500">{description}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** Inline error box that shows the server's message. */
export function ErrorNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      role="alert"
      className={cn(
        "rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700",
        className
      )}
    >
      {children}
    </p>
  );
}

export function SkeletonRows({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-md bg-gray-100" />
      ))}
    </div>
  );
}

/**
 * Ask before a high-stakes or destructive action. Controlled: pass `open`.
 * The confirm button waits for `onConfirm` and stays open on error so the
 * message can be read.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown> | unknown;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const confirm = async (e: React.MouseEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      setError(serverMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] rounded-lg border-gray-200 shadow-none sm:max-w-md">
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle className="text-base font-semibold text-gray-900">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-gray-600">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <ErrorNote>{error}</ErrorNote>}
        <AlertDialogFooter className="gap-2 sm:gap-0">
          <AlertDialogCancel disabled={busy} className="mt-0 h-11 sm:h-10">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={confirm}
            disabled={busy}
            className={cn(
              "h-11 sm:h-10",
              destructive && "bg-red-600 text-white hover:bg-red-700"
            )}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Full-height sheet on phones, centred box on larger screens. Closes on
 * Escape and on a click outside.
 */
export function AdminModal({
  title,
  description,
  onClose,
  children,
  size = "lg",
}: {
  title: string;
  description?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  size?: "md" | "lg";
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Let an open confirm dialog handle its own Escape
      if (e.key === "Escape" && !document.querySelector("[role=alertdialog]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex w-full items-stretch justify-center bg-black/40 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "flex w-full flex-col overflow-hidden border-t-2 border-t-candidate-male-500 bg-white sm:max-h-[calc(100dvh-2rem)] sm:rounded-lg sm:border sm:border-t-2 sm:border-gray-200 sm:border-t-candidate-male-500",
          size === "lg" ? "sm:max-w-4xl" : "sm:max-w-xl"
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-4 py-2 sm:px-6 sm:py-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-gray-900">{title}</h2>
            {description && <p className="truncate text-xs text-gray-500">{description}</p>}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="-mr-2 h-11 w-11 shrink-0 text-gray-500 hover:bg-candidate-male-50 hover:text-candidate-male-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

/** Small round dot used for status. */
export function Dot({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", className)} />;
}

/** Short admin label for each step of the round timeline. */
export const ROUND_LABEL: Record<Round, string> = {
  preview: "First preview",
  first: "First vote",
  firstVotingClosed: "First close",
  secondPreview: "Second preview",
  second: "Second vote",
  secondVotingClosed: "Second close",
  result: "Result",
};

/** What the public sees during each step, one plain line. */
export const ROUND_PUBLIC: Record<Round, string> = {
  preview: "Candidates are on the site. Nobody can vote yet.",
  first: "Students vote with their keys: one King & Prince and one Queen & Princess each.",
  firstVotingClosed: "Student voting is closed. Finalists are not public yet.",
  secondPreview: "Judges can see the finalists but not rate yet. Nothing changes for the public.",
  second: "Judges rate the finalists with their codes.",
  secondVotingClosed: "Judging is closed. Winners are not public yet.",
  result: "The winners are published on the site.",
};

import { cn } from "@/lib/utils";
import type { Gender } from "./theme";

// A King & Prince crown or a Queen & Princess tiara, drawn in currentColor.
export default function CrownMark({ gender, className }: { gender: Gender; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("h-4 w-4 shrink-0", className)}
    >
      {gender === "male" ? (
        <>
          <path d="M3.5 8.5 7.5 12 12 5l4.5 7 4-3.5L19 17H5L3.5 8.5Z" fill="currentColor" fillOpacity={0.22} />
          <path d="M5 20.5h14" />
        </>
      ) : (
        <>
          <path
            d="M3.5 17.5c.4-3.6 2.4-5.4 4.6-4.6.9-3.6 2.2-5.6 3.9-6.6 1.7 1 3 3 3.9 6.6 2.2-.8 4.2 1 4.6 4.6"
            fill="currentColor"
            fillOpacity={0.22}
          />
          <path d="M3.5 17.5c2.6-1.2 5.4-1.8 8.5-1.8s5.9.6 8.5 1.8" />
          <circle cx="12" cy="3.4" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12.4" r="1.1" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}

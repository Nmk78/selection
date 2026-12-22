"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/text";

// A candidate photo that never shows a broken image: if the file is missing it
// shows the person's initials (and "photo unavailable" unless `compact`).
// Loading: lazy unless `priority` (use it only for the photo a page opens with;
// it also gets fetchpriority=high). Pass fetchPriority="low" for small thumbnails
// that are on screen but matter less than the main photo. The grey background is
// the placeholder, and the box keeps its size from `className`, so nothing shifts.
export default function Photo({
  src,
  name,
  className,
  sizes = "(max-width: 768px) 50vw, 25vw",
  priority = false,
  compact = false,
  hoverZoom = false,
  fetchPriority,
}: {
  src?: string | null;
  name: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  compact?: boolean;
  hoverZoom?: boolean;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const [failed, setFailed] = useState(false);
  // A new photo (e.g. tapping another thumbnail) gets a fresh try
  useEffect(() => setFailed(false), [src]);
  const t = useTranslations("common");
  const dead = failed || !src;

  return (
    <div className={cn("relative overflow-hidden bg-gray-50", className)}>
      {dead ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-gray-400">
          <span className={cn("font-medium text-gray-500", compact ? "text-sm" : "text-xl")}>
            {initials(name)}
          </span>
          {!compact && <span className="text-xs">{t("photoUnavailable")}</span>}
        </div>
      ) : (
        <Image
          src={src}
          alt={name}
          fill
          sizes={sizes}
          priority={priority}
          fetchPriority={fetchPriority ?? (priority ? "high" : undefined)}
          onError={() => setFailed(true)}
          className={cn(
            "object-cover",
            hoverZoom && "transition-transform duration-500 ease-out group-hover:scale-[1.02]"
          )}
        />
      )}
    </div>
  );
}

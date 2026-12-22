"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useQuery } from "convex/react";
import Autoplay from "embla-carousel-autoplay";
import { api } from "@/convex/_generated/api";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "./ui/carousel";

// The photo strip at the top of the home page: every candidate photo, in a
// shuffled order that stays put while you're on the page.
export default function CarouselComponent() {
  const images = useQuery(api.candidates.getAllImages);
  // The strip is decoration, so a photo that fails to load is dropped, not shown as a placeholder
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const plugin = useRef(Autoplay({ delay: 3500, stopOnInteraction: true, stopOnMouseEnter: true }));

  const shuffled = useMemo(() => {
    if (!images) return [];
    const a = [...images];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    // At most 12 photos a visit: the strip autoplays, so every photo in it is
    // eventually downloaded, and an event can have 70+ photos
    return a.slice(0, 12);
  }, [images]);

  // As in production: one photo across on phones, two on tablets, five on desktop,
  // edge to edge, each with its "3 / 12" counter
  const item = "basis-full pl-0 md:basis-1/2 lg:basis-1/5";

  if (!images) {
    return (
      <div className="flex overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className={`${item} aspect-[3/4] shrink-0 animate-pulse bg-gradient-to-br from-candidate-male-50 to-candidate-female-50`} />
        ))}
      </div>
    );
  }
  const shown = shuffled.filter((u) => !broken.has(u));
  if (shown.length === 0) return null;

  return (
    <Carousel
      plugins={[plugin.current]}
      opts={{ loop: true, align: "start" }}
      className="w-full overflow-hidden"
    >
      <CarouselContent className="ml-0">
        {shown.map((url, i) => (
          <CarouselItem key={url} className={item}>
            <div className="relative aspect-[3/4] overflow-hidden bg-gray-100">
              <Image
                src={url}
                alt=""
                fill
                // Only the first photo is the page's opening image; the rest load lazily as the strip moves
                priority={i === 0}
                fetchPriority={i === 0 ? "high" : undefined}
                sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 260px"
                onError={() => setBroken((b) => new Set(b).add(url))}
                className="object-cover"
              />
              <span className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gray-900/30 px-2.5 py-1 text-sm font-light tabular-nums text-white backdrop-blur-sm">
                {i + 1} / {shown.length}
              </span>
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious className="left-3 hidden h-11 w-11 border-0 bg-white/85 shadow-md md:flex" />
      <CarouselNext className="right-3 hidden h-11 w-11 border-0 bg-white/85 shadow-md md:flex" />
    </Carousel>
  );
}

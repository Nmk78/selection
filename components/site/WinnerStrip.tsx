"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import Photo from "@/components/site/Photo";
import { useEventPaths } from "@/lib/event";

type Winner = { name: string; profileImage: string };
export type Winners = Record<"king" | "queen" | "prince" | "princess", Winner | null>;

const PLACES = ["king", "queen", "prince", "princess"] as const;

/** All four places are filled, so the strip can be shown */
export const hasWinners = (top?: Winners | null): top is Record<(typeof PLACES)[number], Winner> =>
  !!top && PLACES.every((p) => top[p]);

type StripFace = { key: string; caption: string; label: string; photo: string; href: string };

// The four slanted photos, side by side. The one pointed at (or reached with
// the keyboard) widens and the others make room. The frame leans one way and
// the photo inside leans back, so faces stay upright; the photo is wider than
// its frame to fill the corners. The row runs a little past the right edge, which
// the band cuts off, so no blue corner is left there.
function SlantStrip({ faces }: { faces: StripFace[] }) {
  return (
    <ul className="-mr-3 flex h-32 gap-1 pl-3 md:h-full md:w-[440px] md:shrink-0 lg:w-[560px]">
      {faces.map((f) => (
        <li
          key={f.key}
          className="min-w-0 flex-1 transition-[flex-grow] duration-300 ease-out focus-within:grow-[1.7] hover:grow-[1.7] motion-reduce:transition-none"
        >
          <Link
            href={f.href}
            prefetch
            aria-label={f.label}
            className="relative block h-full -skew-x-[8deg] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
          >
            <Photo
              src={f.photo}
              name={f.label}
              compact
              sizes="(max-width: 768px) 45vw, 240px"
              className="!absolute inset-y-0 -left-4 -right-4 skew-x-[8deg] bg-white/15 [&_img]:object-[50%_22%]"
            />
            <span aria-hidden className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-1.5 pt-8 text-center text-xs font-semibold text-white">
              <span className="block skew-x-[8deg] truncate">{f.caption}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The four winners; each opens the results page */
export default function WinnerStrip({ winners }: { winners: Record<(typeof PLACES)[number], Winner> }) {
  const t = useTranslations("results");
  const { results } = useEventPaths();
  return (
    <SlantStrip
      faces={PLACES.map((p) => ({
        key: p,
        caption: t(p),
        label: `${t(p)}: ${winners[p].name}`,
        photo: winners[p].profileImage,
        href: results,
      }))}
    />
  );
}

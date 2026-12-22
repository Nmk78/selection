"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { winnerCandidate } from "@/types/types";
import Photo from "@/components/site/Photo";
import GenderMark from "@/components/site/GenderMark";

const ORDER = ["King", "Queen", "Prince", "Princess"] as const;

// The four winners in a row (two per row on phones), King and Queen first.
export default function Results({
  results,
  linkBase = "/candidate",
}: {
  results: winnerCandidate[];
  linkBase?: string;
}) {
  const t = useTranslations("results");
  const label: Record<string, string> = {
    King: t("king"),
    Queen: t("queen"),
    Prince: t("prince"),
    Princess: t("princess"),
  };
  const sorted = ORDER.map((title) => results.find((r) => r.title === title)).filter(
    (r): r is winnerCandidate => !!r
  );

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-6">
      {sorted.map((w) => (
        <Link key={w.title} href={`${linkBase}/${w.id}`} className="group block">
          <Photo
            src={w.profileImage}
            name={w.name}
            hoverZoom
            sizes="(max-width: 768px) 50vw, 25vw"
            className="aspect-[4/5] rounded-lg"
          />
          <p className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-gray-500">
            <GenderMark gender={w.title === "King" || w.title === "Prince" ? "male" : "female"} />
            {label[w.title] ?? w.title}
          </p>
          <h2 className="mt-0.5 text-[15px] font-medium leading-snug text-gray-900 group-hover:underline group-hover:underline-offset-4">
            {w.name}
          </h2>
        </Link>
      ))}
    </div>
  );
}

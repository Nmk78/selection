"use client";

import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import CandidateDetails from "@/components/CandidateDetails";
import Container from "@/components/site/Container";
import EmptyState from "@/components/site/EmptyState";
import { jsonLd as toJsonLd } from "@/lib/jsonLd";

export function ArchiveCandidateDetailPage({ archiveId, slug }: { archiveId: string; slug: string }) {
  const t = useTranslations("archive");
  const tc = useTranslations("candidate");
  const tr = useTranslations("results");
  const result = useQuery(api.archive.getArchivedCandidateBySlug, { slug, metadataSlug: archiveId });

  if (result === undefined) {
    return (
      <Container className="pb-16 pt-14">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-14">
          <div className="aspect-[4/5] animate-pulse rounded-lg bg-gray-100" />
          <div className="space-y-3">
            <div className="h-3 w-24 animate-pulse rounded bg-gray-100" />
            <div className="h-8 w-2/3 animate-pulse rounded bg-gray-100" />
          </div>
        </div>
      </Container>
    );
  }

  const c = result?.success ? result.data : null;
  if (!c) {
    return (
      <Container className="pb-16 pt-12">
        <EmptyState title={tc("notFound")}>
          <Button asChild variant="outline">
            <Link href={`/archive/${archiveId}`}>{t("goHome")}</Link>
          </Button>
        </EmptyState>
      </Container>
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: c.name,
    description: c.intro || `Meet ${c.name}, a ${c.major} student.`,
    image: c.profileImage || `${baseUrl}/user.png`,
    jobTitle: c.title || (c.gender === "male" ? "King/Prince Candidate" : "Queen/Princess Candidate"),
    affiliation: { "@type": "Organization", name: "PU Selection" },
    url: `${baseUrl}/archive/${archiveId}/${slug}`,
  };
  const award = c.title
    ? `${tr(c.title.toLowerCase() as "king" | "queen" | "prince" | "princess")}${c.room ? ` · ${c.room}` : ""}`
    : null;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }} />
      <CandidateDetails
        id={c.id}
        name={c.name}
        major={c.major}
        age={c.age}
        gender={c.gender}
        height={c.height}
        weight={c.weight}
        intro={c.intro}
        hobbies={c.hobbies}
        carouselImages={c.carouselImages}
        profileImage={c.profileImage}
        archived
        award={award}
        back={{ href: `/archive/${archiveId}`, label: t("back", { title: c.room || "" }) }}
      />
    </>
  );
}

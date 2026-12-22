"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import Container from "@/components/site/Container";
import PageHeader from "@/components/site/PageHeader";
import EmptyState from "@/components/site/EmptyState";
import Photo from "@/components/site/Photo";
import GenderMark from "@/components/site/GenderMark";

type Row = {
  slug?: string;
  id?: string;
  _id?: string;
  name: string;
  major: string;
  gender: "male" | "female";
  profileImage: string;
  title: string | null;
};

const TITLE_ORDER = ["King", "Queen", "Prince", "Princess"];

function Grid({ rows, base, label }: { rows: Row[]; base: string; label: (r: Row) => string }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
      {rows.map((c) => (
        <Link key={c.slug || c.id || c._id} href={`${base}/${c.slug || c.id || c._id}`} className="group block">
          <Photo src={c.profileImage} name={c.name} hoverZoom sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1152px) 25vw, 270px" className="aspect-[4/5] rounded-lg" />
          <h3 className="mt-3 text-[15px] font-medium leading-snug text-gray-900 group-hover:underline group-hover:underline-offset-4">
            {c.name}
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-gray-500">
            <GenderMark gender={c.gender} />
            <span className="truncate">{label(c)}</span>
          </p>
        </Link>
      ))}
    </div>
  );
}

export default function YearArchivePage() {
  const { slug } = useParams();
  const roomSlug = String(slug);
  const t = useTranslations("archive");
  const tr = useTranslations("results");
  const tc = useTranslations("common");

  const metadata = useQuery(api.archive.getArchiveMetadataBySlug, { slug: roomSlug });
  const candidatesData = useQuery(api.archive.getCandidatesWithStatsAndTitlesBySlug, { slug: roomSlug });

  if (metadata === undefined || candidatesData === undefined) {
    return (
      <Container className="pb-16">
        <div className="border-b border-gray-200 pb-8 pt-12">
          <div className="h-7 w-64 animate-pulse rounded bg-gray-100" />
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 pt-8 md:grid-cols-4 md:gap-x-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[4/5] animate-pulse rounded-lg bg-gray-100" />
          ))}
        </div>
      </Container>
    );
  }

  const goHome = (
    <Button asChild variant="outline">
      <Link href="/">{t("goHome")}</Link>
    </Button>
  );

  if (metadata.success === false && metadata.message === "Metadata not found.") {
    return (
      <Container className="pb-16 pt-12">
        <EmptyState title={t("notFound")} description={t("notFoundDesc")}>{goHome}</EmptyState>
      </Container>
    );
  }

  const roomTitle = metadata.data?.title || tc("untitled");
  const header = <PageHeader title={t("heading", { title: roomTitle })} />;

  if (metadata.success === false || candidatesData.success === false) {
    const msg = "message" in candidatesData ? candidatesData.message : "";
    const hidden = /not published/i.test(msg ?? "");
    return (
      <Container className="pb-16">
        {header}
        <EmptyState className="mt-8" title={hidden ? t("notPublished") : t("failed")}>{goHome}</EmptyState>
      </Container>
    );
  }

  const rows = (candidatesData.data ?? []) as Row[];
  const winners = rows
    .filter((c) => c.title)
    .sort((a, b) => TITLE_ORDER.indexOf(a.title!) - TITLE_ORDER.indexOf(b.title!));
  const others = rows.filter((c) => !c.title).sort((a, b) => a.name.localeCompare(b.name));
  const base = `/archive/${roomSlug}`;
  const titleLabel = (r: Row) =>
    r.title ? tr(r.title.toLowerCase() as "king" | "queen" | "prince" | "princess") : r.major;

  return (
    <Container className="pb-16">
      {header}
      {rows.length === 0 ? (
        <EmptyState className="mt-8" title={t("noCandidates")} description={t("noCandidatesDesc")}>{goHome}</EmptyState>
      ) : (
        <>
          {winners.length > 0 && (
            <section className="pt-8">
              <h2 className="mb-4 text-[13px] font-medium text-gray-500">{t("winners")}</h2>
              <Grid rows={winners} base={base} label={titleLabel} />
            </section>
          )}
          {others.length > 0 && (
            <section className="pt-12">
              {winners.length > 0 && <h2 className="mb-4 text-[13px] font-medium text-gray-500">{t("others")}</h2>}
              <Grid rows={others} base={base} label={(r) => r.major} />
            </section>
          )}
        </>
      )}
    </Container>
  );
}

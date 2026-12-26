import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CandidatePageClient from "@/app/[locale]/candidate/[slug]/CandidatePageClient";
import { getFacultyCandidate } from "@/lib/convex-server";

// A candidate of the faculty's live event. Two faculties can have candidates
// with the same name, so the faculty is part of the address.
type Props = { params: Promise<{ faculty: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { faculty, slug } = await params;
  const found = await getFacultyCandidate(faculty, slug);
  if (!found) return { title: "Candidate Not Found - PU Selection" };
  const { candidate } = found;
  const title = `${candidate.name} - ${found.faculty.short} - PU Selection Candidate`;
  const description = candidate.intro ? candidate.intro.slice(0, 155) : `Meet ${candidate.name}, a ${candidate.major} student.`;
  const url = `${process.env.BASE_URL || "http://localhost:3000"}/f/${found.faculty.slug}/${slug}`;
  const images = candidate.profileImage ? [candidate.profileImage] : [];
  return {
    title,
    description,
    openGraph: { title, description, url, images, type: "profile", siteName: "PU Selection" },
    twitter: { card: "summary_large_image", title, description, images },
    alternates: { canonical: url },
  };
}

export default async function Page({ params }: Props) {
  const { faculty, slug } = await params;
  const found = await getFacultyCandidate(faculty, slug);
  if (!found) notFound();
  return <CandidatePageClient candidate={{ ...found.candidate, slug }} base={`/f/${found.faculty.slug}`} />;
}

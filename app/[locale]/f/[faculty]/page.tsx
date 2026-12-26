import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { FacultyHome } from "@/app/HomeContent";
import { redirect } from "@/i18n/routing";
import { getFaculty, getHomeInitial } from "@/lib/convex-server";

// Kept close to visitors and remade in the background at most every 10 seconds
export const revalidate = 10;
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ locale: string; faculty: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getFaculty((await params).faculty);
  return found
    ? { title: `${found.name} - PU Selection`, alternates: { canonical: `${process.env.BASE_URL || "http://localhost:3000"}/f/${found.slug}` } }
    : {};
}

export default async function Page({ params }: Props) {
  const { locale, faculty } = await params;
  setRequestLocale(locale);
  const found = await getFaculty(faculty);
  if (!found) notFound();
  // An address from an old poster
  if (found.slug !== faculty) redirect({ href: `/f/${found.slug}`, locale });
  return <FacultyHome key={found._id} faculty={found} initial={await getHomeInitial(found._id)} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FacultyResults } from "@/app/[locale]/results/ResultsContent";
import { getFaculty, getResultsInitial } from "@/lib/convex-server";

export const revalidate = 10;
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ locale: string; faculty: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, faculty } = await params;
  const t = await getTranslations({ locale, namespace: "results" });
  const found = await getFaculty(faculty);
  return { title: `${t("title")}${found ? ` - ${found.name}` : ""} - PU Selection` };
}

export default async function Page({ params }: Props) {
  const { locale, faculty } = await params;
  setRequestLocale(locale);
  const found = await getFaculty(faculty);
  if (!found) notFound();
  return <FacultyResults key={found._id} faculty={found} initial={await getResultsInitial(found._id)} />;
}

import { Metadata } from "next";
import ResultsContent from "./ResultsContent";
import { getResultsInitial } from "@/lib/convex-server";
import { getTranslations, setRequestLocale } from "next-intl/server";

// Kept close to visitors and remade in the background at most every 10 seconds
export const revalidate = 10;

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "results" });
  
  return {
    title: `${t("title")} - PU Selection`,
    description: t("subtitle"),
    openGraph: {
      title: `${t("title")} - PU Selection`,
      description: t("subtitle"),
      url: `${process.env.BASE_URL || "http://localhost:3000"}/results`,
      type: "website",
      siteName: "PU Selection",
    },
    twitter: {
      card: "summary_large_image",
      title: `${t("title")} - PU Selection`,
      description: t("subtitle"),
    },
    alternates: {
      canonical: `${process.env.BASE_URL || "http://localhost:3000"}/results`,
    },
  };
}

export default async function ResultsPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return <ResultsContent initial={await getResultsInitial()} />;
}

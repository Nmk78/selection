import { Metadata } from "next";
import ResultsContent from "./ResultsContent";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("results");
  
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

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function ResultsPage({ params }: Props) {
  await params; // Ensure params are awaited (required in Next.js 15)
  return <ResultsContent />;
}

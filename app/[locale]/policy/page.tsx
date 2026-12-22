import { Metadata } from "next";
import PolicyPage from "@/components/Policy";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("policy");
  
  return {
    title: `${t("title")} - PU Selection`,
    description: t("subtitle"),
    openGraph: {
      title: `${t("title")} - PU Selection`,
      description: t("subtitle"),
      url: `${process.env.BASE_URL || "http://localhost:3000"}/policy`,
      type: "website",
      siteName: "PU Selection",
    },
    twitter: {
      card: "summary",
      title: `${t("title")} - PU Selection`,
      description: t("subtitle"),
    },
    alternates: {
      canonical: `${process.env.BASE_URL || "http://localhost:3000"}/policy`,
    },
  };
}

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function Page({ params }: Props) {
  await params; // Ensure params are awaited (required in Next.js 15)
  return <PolicyPage />;
}

import { Metadata } from "next";
import PolicyPage from "@/components/Policy";
import { getTranslations, setRequestLocale } from "next-intl/server";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "policy" });
  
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

export default async function Page({ params }: Props) {
  setRequestLocale((await params).locale);
  return <PolicyPage />;
}

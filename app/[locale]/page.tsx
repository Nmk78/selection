import { Metadata } from "next";
import HomeContent from "../HomeContent";
import { getTranslations } from "next-intl/server";
import { jsonLd as toJsonLd } from "@/lib/jsonLd";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  
  return {
    title: t("title"),
    description: t("description"),
    openGraph: {
      title: t("title"),
      description: t("description"),
      url: process.env.BASE_URL || "http://localhost:3000",
      images: [
        {
          url: `${process.env.BASE_URL || "http://localhost:3000"}/logo.webp`,
          alt: "PU Selection App Logo",
          width: 1200,
          height: 630,
        },
      ],
      type: "website",
      locale: "my_MM",
      siteName: "PU Selection",
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
      images: [`${process.env.BASE_URL || "http://localhost:3000"}/logo.webp`],
    },
    alternates: {
      canonical: process.env.BASE_URL || "http://localhost:3000",
    },
  };
}

export default function Home() {
  const baseUrl = process.env.BASE_URL || "http://localhost:3000";

  // Structured data for SEO
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "PU Selection",
    description: "Vote for the university's King, Queen, Prince, and Princess",
    url: baseUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${baseUrl}/?filter={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }}
      />
      <HomeContent />
    </>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import Container from "@/components/site/Container";
import PageHeader from "@/components/site/PageHeader";
import { jsonLd as toJsonLd } from "@/lib/jsonLd";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3 border-b border-gray-200 py-8 md:grid-cols-[220px_1fr] md:gap-10">
      <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
      <div className="max-w-2xl leading-relaxed text-gray-700">{children}</div>
    </section>
  );
}

export default function PolicyPage() {
  const locale = useLocale() as "en" | "my";
  const t = useTranslations("policy");
  const steps = [0, 1, 2, 3, 4, 5].map((i) => ({
    title: t(`steps.${i}.title`),
    content: t(`steps.${i}.content`),
  }));

  const baseUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_BASE_URL || "https://puselection.vercel.app";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: locale === "en" ? "Voting Policy - PU Selection" : "မဲပေးခြင်းဆိုင်ရာ မူဝါဒ - PU Selection",
    description:
      locale === "en"
        ? "Understand how the PU Selection voting process works"
        : "PU Selection ၏ မဲပေးခြင်းဆိုင်ရာ မူဝါဒများကို လေ့လာပါ",
    url: `${baseUrl}/policy`,
  };

  return (
    <Container className="pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }} />
      <PageHeader title={t("title")} description={t("subtitle")} />

      <Section title={t("selectionProcess")}>
        <ol className="space-y-5">
          {steps.map((s, i) => (
            <li key={i} className="grid grid-cols-[28px_1fr] gap-2">
              <span className="pt-px text-sm tabular-nums text-gray-400">{i + 1}</span>
              <div>
                <p className="font-medium text-gray-900">{s.title}</p>
                <p className="mt-0.5 text-gray-600">{s.content}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t("studentVotes")}>
        <p className="mb-2 font-medium text-gray-900">{t("howToVote")}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-gray-600">
          {[0, 1, 2, 3].map((i) => (
            <li key={i}>{t(`studentVoteDetails.${i}`)}</li>
          ))}
        </ul>
      </Section>

      <Section title={t("judgeRatings")}>
        <p className="mb-2 font-medium text-gray-900">{t("howJudgesRate")}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-gray-600">
          {[0, 1, 2].map((i) => (
            <li key={i}>{t(`judgeRateDetails.${i}`)}</li>
          ))}
          <li>{t("judgeMaxScore")}</li>
          <li>{t("judgeSummed")}</li>
          <li>{t("judgeExample")}</li>
        </ul>
      </Section>

      <Section title={t("finalScoreCalc")}>
        <p className="mb-3">{t("calcDesc")}</p>
        <ol className="list-decimal space-y-1.5 pl-5 text-gray-600">
          {[0, 1, 2].map((i) => (
            <li key={i}>{t(`decideSteps.${i}`)}</li>
          ))}
        </ol>
      </Section>

      <Section title={t("transparency")}>
        <p className="mb-2">{t("transparencyDesc")}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-gray-600">
          {[0, 1, 2].map((i) => (
            <li key={i}>{t(`transparencyList.${i}`)}</li>
          ))}
        </ul>
      </Section>

      <p className="pt-8 text-sm text-gray-500">{t("contactInfo")}</p>
    </Container>
  );
}

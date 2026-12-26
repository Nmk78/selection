import { Suspense } from "react";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import AgendaScreen from "@/components/agenda/AgendaScreen";

export const metadata: Metadata = { title: "Agenda big screen", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <AgendaScreen />
    </Suspense>
  );
}

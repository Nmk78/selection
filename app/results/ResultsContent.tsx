"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Results from "@/components/Result";
import { winnerCandidate } from "@/types/types";
import { Crown, LoaderCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Confetti from '@/components/Confetti';
import { useTranslations } from "next-intl";

export default function ResultsContent() {
  const t = useTranslations("results");
  const metadata = useQuery(api.metadata.getActive);
  const topCandidates = useQuery(api.candidates.getTopCandidates);

  if (metadata === undefined || topCandidates === undefined) {
    return (
      <main className="min-h-screen w-full flex flex-col items-center justify-center py-12 px-4 ">
        <div className="flex flex-col items-center justify-center">
          <LoaderCircle className="w-12 h-12 animate-spin text-candidate-male-600" />
          <p className="mt-4 text-gray-600 font-medium">
            {t("loading")}
          </p>
        </div>
      </main>
    );
  }

  if (!metadata || metadata.round !== "result") {
    return (
      <main className="min-h-screen w-full flex flex-col items-center justify-center py-12 px-4 ">
        <Card className="w-full max-w-lg mx-auto rounded-lg shadow-md border border-gray-200 overflow-hidden">
          <CardHeader className="bg-candidate-male-600 pb-4">
            <CardTitle className="flex items-center justify-center gap-2 text-lg md:text-xl font-semibold text-white">
              <Crown className="w-5 h-5" />
              <span>{t("notAvailable")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 text-center">
            <Crown className="w-12 h-12 mx-auto mb-4 text-candidate-male-500" />
            <h2 className="text-lg md:text-xl font-semibold text-gray-800 mb-2">{t("inProgress")}</h2>
            <p className="text-gray-600 text-sm">
              {t("inProgressDesc")}
            </p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const { king, queen, prince, princess } = topCandidates;

  if (!king || !queen || !prince || !princess) {
    return (
      <main className="min-h-[70vh] w-full flex flex-col items-center justify-center py-12 px-4 ">
        <Card className="w-full max-w-lg mx-auto rounded-lg shadow-md border border-gray-200 overflow-hidden">
          <CardHeader className="bg-candidate-male-600 pb-4">
            <CardTitle className="flex items-center justify-center gap-2 text-lg md:text-xl font-semibold text-white">
              <Crown className="w-5 h-5" />
              <span>{t("notAvailable")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 text-center">
            <Crown className="w-12 h-12 mx-auto mb-4 text-candidate-male-500" />
            <h2 className="text-lg md:text-xl font-semibold text-gray-800 mb-2">{t("insufficientData")}</h2>
            <p className="text-gray-600 text-sm">
              {t("insufficientDataDesc")}
            </p>
          </CardContent>
        </Card>
      </main>
    );
  }

  // Keep English keys for data structure (used in Result component logic)
  // Translation will be handled in the Result component display
  const winners: winnerCandidate[] = [
    { id: king.slug || king.id, name: king.name, title: "King", profileImage: king.profileImage, votes: king.combinedScore },
    { id: queen.slug || queen.id, name: queen.name, title: "Queen", profileImage: queen.profileImage, votes: queen.combinedScore },
    { id: prince.slug || prince.id, name: prince.name, title: "Prince", profileImage: prince.profileImage, votes: prince.combinedScore },
    { id: princess.slug || princess.id, name: princess.name, title: "Princess", profileImage: princess.profileImage, votes: princess.combinedScore },
  ];

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: "PU Selection Winners",
    description: "The grand reveal of the PU Selection champions - King, Queen, Prince, and Princess",
    url: `${baseUrl}/results`,
    organizer: {
      "@type": "Organization",
      name: "PU Selection",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <main className="min-h-[80vh] w-full overflow-x-hidden flex flex-col items-center py-4 md:py-6 px-4">
        <Confetti />
        
        <div className="text-center mb-6 md:mb-0 w-full max-w-7xl px-4">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Crown className="w-5 h-5 md:w-6 md:h-6 text-candidate-female-600" />
            <h1 className="text-2xl md:text-4xl font-bold bg-gradient-to-r from-candidate-male-600 via-candidate-female-500 to-candidate-male-600 bg-clip-text text-transparent bg-[length:200%_auto] animate-gradient">
              {t("title")}
            </h1>
            <Crown className="w-5 h-5 md:w-6 md:h-6 text-candidate-female-600" />
          </div>
          <p className="text-sm md:text-base text-gray-600">
            {t("subtitle")}
          </p>
        </div>

        <div className="w-full max-w-7xl pb-6">
          <Results results={winners} />
        </div>
      </main>
    </>
  );
}


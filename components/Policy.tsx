"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronRight, Calculator, ChevronLeft, Users, UserCheck, Award, EqualApproximately, Info, TrendingUp, Scale } from "lucide-react";
import { Crown, Sparkles, ScrollText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

const policyStepIcons = [
  <Users key="0" className="w-8 h-8" />,
  <UserCheck key="1" className="w-8 h-8" />,
  <Award key="2" className="w-8 h-8" />,
  <Calculator key="3" className="w-8 h-8" />,
  <EqualApproximately key="4" className="w-8 h-8" />,
  <Crown key="5" className="w-8 h-8" />
];

export default function PolicyPage() {
    const [currentStep, setCurrentStep] = useState(0)
    const locale = useLocale() as 'en' | 'my';
    console.log("🚀 ~ PolicyPage ~ locale:", locale)
    const t = useTranslations("policy");
    
    // Get steps from translations
    const steps = [
      { title: t("steps.0.title"), content: t("steps.0.content") },
      { title: t("steps.1.title"), content: t("steps.1.content") },
      { title: t("steps.2.title"), content: t("steps.2.content") },
      { title: t("steps.3.title"), content: t("steps.3.content") },
      { title: t("steps.4.title"), content: t("steps.4.content") },
      { title: t("steps.5.title"), content: t("steps.5.content") },
    ];
  
    const nextStep = () => setCurrentStep((prev) => (prev + 1) % steps.length)
    const prevStep = () => setCurrentStep((prev) => (prev - 1 + steps.length) % steps.length)
  
  const baseUrl = typeof window !== 'undefined' 
    ? window.location.origin 
    : process.env.NEXT_PUBLIC_BASE_URL || "https://puselection.vercel.app";

  // Structured data for SEO
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: locale === 'en' ? "Voting Policy - PU Selection" : "မဲပေးခြင်းဆိုင်ရာ မူဝါဒ - PU Selection",
    description: locale === 'en' ? "Understand how the PU Selection voting process works" : "PU Selection ၏ မဲပေးခြင်းဆိုင်ရာ မူဝါဒများကို လေ့လာပါ",
    url: `${baseUrl}/policy`,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="max-w-5xl mx-auto p-4 md:p-6 py-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <div className="flex items-center justify-center gap-3 mb-2">
            <ScrollText className="w-6 h-6 md:w-8 md:h-8 text-candidate-male-600" />
            <h1 className={`text-3xl md:text-5xl font-bold bg-gradient-to-r from-candidate-male-600 via-candidate-female-600 to-candidate-male-600 bg-clip-text text-transparent ${locale === 'my' ? 'leading-tight' : ''}`}>
              {t("title")}
            </h1>
            <Crown className="w-6 h-6 md:w-8 md:h-8 text-candidate-female-600" />
          </div>
          <p className="text-sm md:text-base text-gray-600 mt-2">
            {t("subtitle")}
          </p>
        </motion.div>
  
        {/* Policy Steps Carousel */}
        <Card className="mb-6 rounded-2xl shadow-xl border-2 border-gray-200/50 bg-gradient-to-br from-white to-gray-50/30 overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-candidate-male-600 via-candidate-female-500 to-candidate-male-600 pb-4">
            <CardTitle className="flex items-center justify-center gap-3 text-xl md:text-2xl font-bold text-white">
              <Sparkles className="w-5 h-5 md:w-6 md:h-6 animate-pulse" />
              <span>{t("selectionProcess")}</span>
              <Sparkles className="w-5 h-5 md:w-6 md:h-6 animate-pulse" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 md:p-8">
            <div className="relative h-96 mb-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStep + (locale === 'my' ? 'my' : 'en')}
                  initial={{ opacity: 0, x: 50, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -50, scale: 0.95 }}
                  transition={{ duration: 0.4 }}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center"
                >
                  <motion.div
                    className={`p-6 md:p-8 rounded-2xl mb-6 shadow-xl ${
                      currentStep === 0
                        ? "bg-gradient-to-br from-blue-100 to-blue-200"
                        : currentStep === 1
                        ? "bg-gradient-to-br from-green-100 to-green-200"
                        : currentStep === 2
                        ? "bg-gradient-to-br from-candidate-male-100 to-candidate-male-200"
                        : currentStep === 3
                        ? "bg-gradient-to-br from-candidate-female-100 to-candidate-female-200"
                        : currentStep === 4
                        ? "bg-gradient-to-br from-pink-100 to-pink-200"
                        : "bg-gradient-to-br from-amber-100 to-amber-200"
                    }`}
                    whileHover={{ scale: 1.05 }}
                    transition={{ type: "spring", stiffness: 300 }}
                  >
                    <div className="text-candidate-male-700">
                      {policyStepIcons[currentStep]}
                    </div>
                  </motion.div>
                  <h2 className="text-2xl md:text-3xl font-bold mb-4 bg-gradient-to-r from-candidate-male-600 to-candidate-female-600 bg-clip-text text-transparent">
                    {steps[currentStep].title}
                  </h2>
                  <p className="text-base md:text-lg text-gray-700 max-w-2xl leading-relaxed">
                    {steps[currentStep].content}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
  
            {/* Navigation */}
            <div className="flex justify-between items-center mb-6">
              <Button
                onClick={prevStep}
                variant="outline"
                className="flex items-center gap-2 border-2 hover:bg-candidate-male-50 hover:border-candidate-male-300"
              >
                <ChevronLeft className="w-4 h-4" /> {t("previous")}
              </Button>
              <div className="flex space-x-2">
                {steps.map((_, index) => (
                  <motion.button
                    key={index}
                    onClick={() => setCurrentStep(index)}
                    className={`w-3 h-3 rounded-full transition-all ${
                      index === currentStep
                        ? 'bg-gradient-to-r from-candidate-male-600 to-candidate-female-600'
                        : 'bg-gray-300'
                    }`}
                    animate={{
                      scale: index === currentStep ? 1.3 : 1,
                    }}
                    whileHover={{ scale: 1.2 }}
                  />
                ))}
              </div>
              <Button
                onClick={nextStep}
                variant="outline"
                className="flex items-center gap-2 border-2 hover:bg-candidate-male-50 hover:border-candidate-male-300"
              >
                {t("next")} <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
  
        {/* Score Calculation Documentation */}
        <Card className="mb-6 rounded-2xl shadow-xl border-2 border-gray-200/50 bg-gradient-to-br from-white to-gray-50/30 overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-candidate-male-600 via-candidate-female-500 to-candidate-male-600 pb-4">
            <CardTitle className="flex items-center justify-center gap-3 text-xl md:text-2xl font-bold text-white">
              <Info className="w-5 h-5 md:w-6 md:h-6" />
              <span>{t("howScoresCalculated")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 md:p-8">
            <div className="space-y-8">
              {/* How Votes Are Cast */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="bg-blue-50 rounded-xl p-6 border-2 border-blue-200"
              >
                <div className="flex items-center gap-3 mb-4">
                  <Users className="w-6 h-6 text-blue-600" />
                  <h3 className="text-xl font-bold text-blue-900">{t("studentVotes")}</h3>
                </div>
                <div className="space-y-3 text-gray-700">
                  <p className="leading-relaxed">
                    <strong className="text-blue-900">{t("howToVote")}</strong>
                  </p>
                  <ul className="list-disc list-inside space-y-2 ml-2">
                    {[0, 1, 2, 3].map((i) => (
                      <li key={i}>{t(`studentVoteDetails.${i}`)}</li>
                    ))}
                  </ul>
                </div>
              </motion.div>

              {/* How Ratings Are Cast */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="bg-purple-50 rounded-xl p-6 border-2 border-purple-200"
              >
                <div className="flex items-center gap-3 mb-4">
                  <Award className="w-6 h-6 text-purple-600" />
                  <h3 className="text-xl font-bold text-purple-900">{t("judgeRatings")}</h3>
                </div>
                <div className="space-y-3 text-gray-700">
                  <p className="leading-relaxed">
                    <strong className="text-purple-900">{t("howJudgesRate")}</strong>
                  </p>
                  <ul className="list-disc list-inside space-y-2 ml-2">
                    {[0, 1, 2].map((i) => (
                      <li key={i}><strong>{t(`judgeRateDetails.${i}`)}</strong></li>
                    ))}
                    <li>{t("judgeMaxScore")}</li>
                    <li>{t("judgeSummed")}</li>
                    <li>{t("judgeExample")}</li>
                  </ul>
                </div>
              </motion.div>

              {/* Score Calculation Process */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="bg-gradient-to-br from-candidate-male-50 to-candidate-female-50 rounded-xl p-6 border-2 border-candidate-male-200"
              >
                <div className="flex items-center gap-3 mb-4">
                  <Calculator className="w-6 h-6 text-candidate-male-600" />
                  <h3 className="text-xl font-bold bg-gradient-to-r from-candidate-male-600 to-candidate-female-600 bg-clip-text text-transparent">
                    {t("finalScoreCalc")}
                  </h3>
                </div>
                <div className="space-y-4 text-gray-700">
                  <p className="leading-relaxed">
                    {t("calcDesc")}
                  </p>
                  
                  <div className="bg-white rounded-lg p-4 border-2 border-gray-200">
                    <h4 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                      <Scale className="w-5 h-5 text-candidate-male-600" />
                      {t("normalization")}
                    </h4>
                    <p className="text-sm mb-2">{t("normDetail")}</p>
                    <ul className="list-disc list-inside space-y-1 text-sm ml-2">
                      <li><strong>{t("normVotes")}</strong></li>
                      <li><strong>{t("normRatings")}</strong></li>
                    </ul>
                    <p className="text-xs mt-2 text-gray-600 italic">
                      {t("normNote")}
                    </p>
                  </div>

                  <div className="bg-white rounded-lg p-4 border-2 border-gray-200">
                    <h4 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-candidate-female-600" />
                      {t("weightedCombination")}
                    </h4>
                    <p className="text-sm mb-2">{t("weightDetail")}</p>
                    <div className="bg-gradient-to-r from-candidate-male-100 to-candidate-female-100 rounded-lg p-3 mt-2">
                      <p className="text-center font-mono text-lg font-bold">
                        {t("weightFormula")}
                      </p>
                    </div>
                    <p className="text-xs mt-2 text-gray-600">
                      <strong>{t("weightNote")}</strong>
                    </p>
                  </div>

                  <div className="bg-white rounded-lg p-4 border-2 border-gray-200 mt-4">
                    <h4 className="font-bold text-gray-900 mb-2 text-sm">{t("exampleCalculation")}</h4>
                    <div className="text-sm space-y-2">
                      <p>{t("exampleCandidates")}</p>
                      <ul className="list-disc list-inside space-y-1 ml-2">
                        <li><strong>{t("exampleA")}</strong></li>
                        <li><strong>{t("exampleB")}</strong></li>
                        <li><strong>{t("exampleC")}</strong></li>
                      </ul>
                      <p className="mt-2"><strong>{t("exampleNorm")}</strong></p>
                      <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>{t("exampleResultA")}</li>
                        <li>{t("exampleResultB")}</li>
                        <li>{t("exampleResultC")}</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Transparency Note */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="bg-green-50 rounded-xl p-6 border-2 border-green-200"
              >
                <div className="flex items-start gap-3">
                  <Info className="w-6 h-6 text-green-600 mt-0.5" />
                  <div>
                    <h3 className="text-lg font-bold text-green-900 mb-2">{t("transparency")}</h3>
                    <p className="text-gray-700 text-sm leading-relaxed">
                      {t("transparencyDesc")}
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-sm text-gray-700 mt-2 ml-2">
                      {[0, 1, 2, 3].map((i) => (
                        <li key={i}>{t(`transparencyList.${i}`)}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </motion.div>
            </div>
          </CardContent>
        </Card>
  
        {/* Footer */}
        <div className="text-center">
          <Card className="bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200/50 rounded-xl">
            <CardContent className="p-4 md:p-6">
              <p className="text-sm md:text-base text-gray-600">
                {t("contactInfo")}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

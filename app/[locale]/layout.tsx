import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import { Toaster } from "@/components/ui/toaster";
import ConvexClientProvider from "../ConvexClientProvider";
import PostHogAnalytics from "@/components/site/Analytics";
import { Metadata } from "next";
import VercelAnalytics from "@/components/site/VercelAnalytics";
import AnnouncementsBanner from "@/components/AnnouncementsBanner";
import { NextStepProvider } from "nextstepjs";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { locales } from "@/i18n";
import LocaleHtmlUpdater from "@/components/LocaleHtmlUpdater";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BASE_URL || "http://localhost:3000"),
  title: {
    default: "PU Selection - Be The Judge!",
    template: "%s | PU Selection",
  },
  description:
    "Join the Polytechnic University Myeik Selection App to vote and help select the university's King, Queen, Prince, and Princess. Participate in two exciting voting rounds to make your voice heard!",
  keywords: [
    "Polytechnic University Myeik Selection",
    "pu myeik",
    "pumyeik",
    "Myeik Polytechnic University",
    "university selection",
    "voting",
  ],
  authors: [{ name: "Nay Myo Khant" }],
  creator: "Nay Myo Khant",
  publisher: "Nay Myo Khant",
  openGraph: {
    title: "Polytechnic University Myeik Selection - Engage and Vote!",
    description:
      "The Polytechnic University Myeik Selection App empowers students to choose their King, Queen, Prince, and Princess. Dive into two rounds of voting with unique criteria and be part of the decision!",
    url: process.env.BASE_URL || "http://localhost:3000",
    siteName: "Polytechnic University Myeik Selection",
    images: [
      {
        url: `${process.env.BASE_URL || "http://localhost:3000"}/logo.webp`,
        alt: "Polytechnic University Myeik Logo",
        width: 1200,
        height: 630,
      },
    ],
    locale: "my_MM",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Polytechnic University Myeik Selection - Be the Judge!",
    description:
      "Cast your votes for the King, Queen, Prince, and Princess in the Polytechnic University Myeik Selection App. Join the excitement now!",
    images: [`${process.env.BASE_URL || "http://localhost:3000"}/logo.webp`],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/favicon.ico",
  },
  alternates: {
    canonical: process.env.BASE_URL || "http://localhost:3000",
  },
  verification: {
    google: 'google-site-verification=hl50lR1LuO-kJssMwyclFm_cDIla_IV_ac0iwkqDS-4',
  },
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  
  // Validate locale
  if (!(locales as readonly string[]).includes(locale)) {
    notFound();
  }

  // Lets pages be made ahead of time instead of on every visit
  setRequestLocale(locale);

  // Providing all messages to the client
  // side is the easiest way to get started
  const messages = await getMessages();

  return (
    <NextIntlClientProvider messages={messages}>
      <LocaleHtmlUpdater />
      <NextStepProvider>
        <PostHogAnalytics />
        <ConvexClientProvider>
          <Nav />
          <AnnouncementsBanner />
          <main className="flex w-full flex-1 flex-col">{children}</main>
          <Footer />
          <Toaster />
        </ConvexClientProvider>
      </NextStepProvider>
      <VercelAnalytics />
    </NextIntlClientProvider>
  );
}

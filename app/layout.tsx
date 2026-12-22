import type { Metadata } from "next";
import localFont from "next/font/local";
import { Atkinson_Hyperlegible, Noto_Sans_Myanmar } from "next/font/google";
import "./globals.css";

const quindelia = localFont({
  src: "./fonts/quindelia.regular.ttf",
  variable: "--font-quindelia",
});

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});

const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

// Used for voter keys and judge codes (the `font-code` class). Atkinson Hyperlegible is
// designed so look-alike characters (I l 1, O 0, rn m) are easy to tell apart.
const codeFont = Atkinson_Hyperlegible({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-code",
  display: "swap",
});

// Burmese text. Listed after Geist in the font stack, so Latin uses Geist and
// Myanmar script falls through to Noto Sans Myanmar.
const myanmarFont = Noto_Sans_Myanmar({
  weight: ["400", "500", "600", "700"],
  subsets: ["myanmar"],
  variable: "--font-myanmar",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BASE_URL || "http://localhost:3000"),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="my" suppressHydrationWarning>
      <head>
        {/* Candidate photos come from UploadThing: open the connection before the
            data arrives, so the first photo doesn't wait for DNS + TLS */}
        <link rel="preconnect" href="https://utfs.io" />
      </head>
      <body
        className={`${quindelia.variable} ${geistMono.variable} ${geistSans.variable} ${codeFont.variable} ${myanmarFont.variable} font-sans min-h-screen antialiased bg-white text-gray-900 flex flex-col items-center`}
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}

const withNextIntl = require('next-intl/plugin')(
  './i18n.ts'
);

/** @type {import('next').NextConfig} */
const POSTHOG = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
const POSTHOG_ASSETS = POSTHOG.replace(/\/\/(us|eu)\.i\./, "//$1-assets.i.");
// PostHog project key (US Cloud). It's a public, write-only key that every
// visitor's browser receives anyway. Used only for Vercel production builds, so
// local dev and preview deploys send nothing; a NEXT_PUBLIC_POSTHOG_KEY set in
// Vercel still wins.
const POSTHOG_KEY =
  process.env.NEXT_PUBLIC_POSTHOG_KEY ||
  (process.env.VERCEL_ENV === "production" ? "phc_tRdMaFQXwm4No8SA3z8xfDRiN3kcNcvBdvhfZ3pTvRit" : "");

const nextConfig = {
  env: { NEXT_PUBLIC_POSTHOG_KEY: POSTHOG_KEY },
  // PostHog goes through /ingest on this site so ad blockers don't drop it
  // (middleware.ts skips /ingest so it isn't given a locale)
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: `${POSTHOG_ASSETS}/static/:path*` },
      { source: "/ingest/:path*", destination: `${POSTHOG}/:path*` },
    ];
  },
  skipTrailingSlashRedirect: true,
  // Basic hardening for every page. No camera / microphone / location: QR
  // links are opened by the phone's own camera app, nothing here scans in-page.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  // Vercel resizes photos only on the production site; previews and local
  // dev serve the originals, so they use none of the monthly image quota.
  images: {
    unoptimized: process.env.VERCEL_ENV !== "production",
    // Only this app's UploadThing photos can be resized through /_next/image.
    // ("**" let anyone resize any image on the internet through this site, and
    // "*.ufs.sh" any UploadThing customer's.) hh1603ay2b is this app's
    // UploadThing app id; older photos are on utfs.io/f/<file key>.
    remotePatterns: [
      { protocol: "https", hostname: "hh1603ay2b.ufs.sh", pathname: "/f/**" },
      { protocol: "https", hostname: "utfs.io", pathname: "/f/**" },
    ],
    // Keep each resized copy for 31 days, and offer 8 widths instead of 16:
    // about 360 resizes a month for a 20-candidate event (free limit 5,000).
    minimumCacheTTL: 2678400,
    deviceSizes: [640, 828, 1080, 1200],
    imageSizes: [64, 128, 256, 384],
  },
};

module.exports = withNextIntl(nextConfig);

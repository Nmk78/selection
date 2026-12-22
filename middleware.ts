import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Match only internationalized pathnames
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    // `ingest` is the PostHog proxy (next.config.ts)
    // `api` is excluded so API routes (e.g. /api/uploadthing) aren't redirected to /my/api/...
    "/((?!api|ingest|_next|_vercel|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|txt|xml|docx?|xlsx?|zip|webmanifest)).*)",
    // Optional: only run on root (/) URL
    // '/'
  ],
};

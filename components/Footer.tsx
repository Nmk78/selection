"use client";

import Image from "next/image";
import { Github, Laptop, Mail } from "lucide-react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { resultsOut } from "@/convex/rounds";
import { Link, usePathname } from "@/i18n/routing";
import { cn } from "@/lib/utils";

type ContactLink = {
  href: string;
  labelKey: "email" | "github" | "portfolio" | "v1" | "v2";
  icon?: React.ComponentType<{ className?: string }>;
  // Visible text when it differs from the full (screen reader) label
  short?: string;
};

const contactLinks: ContactLink[] = [
  // { href: "mailto:naymyokhant78@gmail.com", labelKey: "email", icon: Mail },
  // { href: "https://github.com/Nmk78/", labelKey: "github", icon: Github },
  // { href: "http://naymyokhant.online", labelKey: "portfolio", icon: Laptop },
  { href: "https://www.naymyokhant.dev/project/672c471a90a3619dbf395b64", labelKey: "v1", short: "V1" },
  { href: "https://www.naymyokhant.dev/project/67958c5755186cb48a1060d1", labelKey: "v2", short: "V2" },
];

// Plain text links: colour and a hairline underline on hover, nothing boxed
const linkBase =
  "inline-flex min-h-11 items-center gap-1.5 underline-offset-[6px] decoration-1 transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candidate-male-500";

// The site signs off with the script "PU Selection" wordmark over the same soft
// blue-to-teal wash as the nav; everything around it stays small and quiet.
export default function Footer() {
  const t = useTranslations("footer");
  const pathname = usePathname();
  const live = useQuery(api.metadata.getLive) ?? [];

  const siteLinks = [
    { href: "/", label: t("home") },
    { href: "/check", label: t("checkKey") },
    { href: "/policy", label: t("policy") },
    // Like the nav, Results only leads somewhere once they are published
    ...(live.some((r) => resultsOut(r.round)) ? [{ href: "/results", label: t("results") }] : []),
  ];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  // Judges score on a focused, app-like page: no footer there
  if (pathname.startsWith("/judge")) return null;

  return (
    <footer className="mt-auto w-full border-t border-candidate-male-100 bg-gradient-to-br from-white via-candidate-male-50/70 to-candidate-female-50/80">
      <div className="mx-auto grid max-w-7xl gap-x-12 gap-y-4 px-4 pb-6 pt-7 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:pb-8 md:pt-10 lg:px-8">
        <div className="max-w-md">
          <Link
            href="/"
            className="inline-flex items-center gap-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-candidate-male-500"
          >
            {/* <Image src="/logo-128.webp" alt={t("logoAlt")} width={44} height={44} className="h-11 w-11" /> */}
            <span className="font-quindelia text-[2rem] leading-none text-candidate-male-700 md:text-[2.5rem]">
              {t("brand")}
            </span>
          </Link>
          <p className="mt-3 text-sm leading-relaxed text-candidate-male-900/80">
            {t.rich("purpose", {
              uni: (chunks) => <strong className="font-semibold text-candidate-male-800">{chunks}</strong>,
            })}
          </p>
        </div>

        <div className="flex flex-col md:items-end">
          <nav aria-label={t("siteLinks")}>
            <ul className="flex flex-wrap gap-x-6 md:justify-end">
              {siteLinks.map(({ href, label }) => {
                const active = isActive(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        linkBase,
                        "text-sm font-semibold",
                        active
                          ? "text-candidate-male-800 underline decoration-candidate-female-500"
                          : "text-candidate-male-700 hover:text-candidate-male-900 hover:underline hover:decoration-candidate-female-400",
                      )}
                    >
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <ul aria-label={t("contactLinks")} className="flex flex-wrap gap-x-5 md:justify-end">
            {contactLinks.map(({ href, labelKey, icon: Icon, short }) => {
              const external = href.startsWith("http");
              return (
                <li key={labelKey}>
                  <a
                    href={href}
                    target={external ? "_blank" : undefined}
                    rel={external ? "noopener noreferrer" : undefined}
                    title={t(labelKey)}
                    className={cn(
                      linkBase,
                      "text-[13px] text-candidate-male-900/70 hover:text-candidate-male-800 hover:underline hover:decoration-candidate-female-400",
                    )}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                    <span aria-hidden={short ? true : undefined}>{short ?? t(labelKey)}</span>
                    {(short || external) && (
                      <span className="sr-only">
                        {short ? t(labelKey) : ""}
                        {external ? ` ${t("newTab")}` : ""}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <p suppressHydrationWarning className="border-t border-candidate-male-100 pt-4 text-xs text-candidate-male-900/70 md:col-span-2">
          {t("copyright", { year: new Date().getFullYear() })}
        </p>
      </div>
    </footer>
  );
}

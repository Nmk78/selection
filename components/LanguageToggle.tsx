"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n";
import { withoutSecretParams } from "@/lib/secretParams";

type Props = { className?: string };

const OPTIONS: { code: Locale; short: string; nameKey: "myanmar" | "english" }[] = [
  { code: "my", short: "မြန်မာ", nameKey: "myanmar" },
  { code: "en", short: "EN", nameKey: "english" },
];

// A quiet two-option switch: "မြန်မာ | EN", the current language in brand blue,
// the other in grey. Each option links to the same page (query string kept,
// except a voting key `key` or judge code `j`, which never go into a link) in
// its locale; each tap target is stretched to 44px.
export default function LanguageToggle(props: Props) {
  return (
    <Suspense fallback={<Pill {...props} search="" />}>
      <WithSearch {...props} />
    </Suspense>
  );
}

function WithSearch(props: Props) {
  const search = withoutSecretParams(useSearchParams());
  return <Pill {...props} search={search} />;
}

function Pill({ className, search }: Props & { search: string }) {
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const t = useTranslations("language");
  const href = search ? `${pathname}?${search}` : pathname;

  return (
    <div
      role="group"
      aria-label={t("switchLanguage")}
      className={cn(
        "relative inline-flex shrink-0 items-center",
        className
      )}
    >
      {OPTIONS.map((o, i) => {
        const active = o.code === locale;
        return (
          <span key={o.code} className="flex items-center">
          {i > 0 && <span aria-hidden className="h-3.5 w-px bg-slate-300" />}
          <Link
            href={href}
            locale={o.code}
            lang={o.code}
            scroll={false}
            title={t(o.nameKey)}
            aria-current={active ? "true" : undefined}
            onClick={active ? (e) => e.preventDefault() : undefined}
            className={cn(
              // ::after stretches the tap target to 44px without changing the look
              "relative flex h-8 min-w-10 items-center justify-center rounded-md px-2 text-sm outline-none transition-colors duration-200",
              "after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']",
              "focus-visible:ring-2 focus-visible:ring-candidate-male-400",
              active ? "cursor-default font-semibold text-candidate-male-700" : "font-medium text-slate-500 hover:text-slate-900"
            )}
          >
            {o.short}
          </Link>
          </span>
        );
      })}
    </div>
  );
}

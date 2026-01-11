"use client";

import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";
import { locales, type Locale } from "@/i18n";
import { useTranslations } from "next-intl";

export default function LanguageToggle() {
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const t = useTranslations("language");

  // Get the current path without locale
  const pathWithoutLocale = pathname.replace(`/${locale}`, "") || "/";
  
  // Determine the new locale
  const newLocale = locale === "my" ? "en" : "my";

  return (
    <Link href={pathWithoutLocale} locale={newLocale}>
      <Button
        variant="outline"
        size="sm"
        className="flex items-center gap-2 border-0 border-candidate-male-200 hover:bg-candidate-male-50"
        aria-label={t("switchLanguage")}
      >
        <Languages className="w-4 h-4" />
        {/* <span>{locale === "my" ? t("english") : t("myanmar")}</span> */}
      </Button>
    </Link>
  );
}

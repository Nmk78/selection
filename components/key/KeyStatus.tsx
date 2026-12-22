import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import GenderMark from "@/components/site/GenderMark";
import { cn } from "@/lib/utils";

interface KeyStatusProps {
  status: {
    isValid: boolean;
    maleVoteFirstRound?: boolean;
    femaleVoteFirstRound?: boolean;
    maleVoteSecondRound?: boolean;
    femaleVoteSecondRound?: boolean;
  };
  keyValue?: string;
  onReset?: () => void;
}

export function KeyStatus({ status, keyValue, onReset }: KeyStatusProps) {
  const t = useTranslations("check");
  const tc = useTranslations("common");

  // `true` means this key's vote for that title has already been used
  const rows: { gender: "male" | "female"; label: string; used: boolean | undefined }[] = [
    { gender: "male", label: tc("kingPrince"), used: status.maleVoteFirstRound },
    { gender: "female", label: tc("queenPrincess"), used: status.femaleVoteFirstRound },
  ];

  return (
    <div>
      <div className="rounded-lg border border-gray-200">
        <div className="flex items-start gap-3 px-4 py-4">
          <span
            aria-hidden
            className={cn(
              "mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full",
              status.isValid ? "bg-green-600" : "bg-red-600"
            )}
          />
          <div className="min-w-0">
            <p className="font-medium text-gray-900">
              {status.isValid ? t("validTitle") : t("invalidTitle")}
            </p>
            <p className="mt-0.5 text-sm text-gray-500">
              {status.isValid ? t("validDesc") : t("invalidDesc")}
            </p>
            {keyValue && (
              <p className="mt-2 break-all text-sm text-gray-500">
                {t("checkedKey")}{" "}
                <span className="font-code tracking-wider text-gray-900">{keyValue}</span>
              </p>
            )}
          </div>
        </div>

        {status.isValid && (
          <div className="border-t border-gray-200 px-4 pb-2 pt-4">
            <h2 className="text-[13px] font-medium text-gray-500">{t("firstRound")}</h2>
            <ul className="mt-1 divide-y divide-gray-100">
              {rows.map((row) => (
                <li key={row.gender} className="flex items-center justify-between gap-4 py-3">
                  <span className="flex items-center gap-2 text-sm text-gray-900">
                    <GenderMark gender={row.gender} />
                    {row.label}
                  </span>
                  <span
                    className={cn(
                      "flex shrink-0 items-center gap-1.5 text-sm",
                      row.used ? "text-gray-500" : "text-green-700"
                    )}
                  >
                    {row.used ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                    {row.used ? t("alreadyVoted") : t("canVote")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {onReset && (
        <Button onClick={onReset} variant="outline" size="lg" className="mt-4 w-full sm:w-auto">
          {status.isValid ? t("checkAnother") : t("tryAnother")}
        </Button>
      )}
    </div>
  );
}

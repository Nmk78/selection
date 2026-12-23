"use client";

import { useId } from "react";
import { focusRing } from "@/components/admin/shared";
import { type Item, newAgenda, newItem } from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { Board } from "./Board";
import css from "./stage.module.css";
import { THEMES, themeOf } from "./themes";

const NOW: Item = newSample("now", "မင်္ဂလာပါ", "First year");
const NEXT: Item = newSample("next", "Love Story", "Fifth year");
const SAMPLE = newAgenda("", [NOW, NEXT]);
const BOOSTS = ["Off", "Low", "Medium", "High"];

function newSample(id: string, title: string, by: string): Item {
  return { ...newItem({ title, by }), id };
}

// The radios themselves are invisible; the card or button around them shows the state
const hidden = "absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-[inherit] " + focusRing;

/** Picks the big screen's look and how much photos and videos are brightened (0 to 3) */
export default function ThemePicker({ theme, boost, onTheme, onBoost }: { theme: string; boost: number; onTheme: (id: string) => void; onBoost: (n: number) => void }) {
  const name = useId();
  const picked = themeOf(theme).id;
  return (
    <div className="space-y-5">
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium text-gray-900">Screen colours</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(7.25rem,1fr))] gap-2">
          {THEMES.map((t) => (
            <label
              key={t.id}
              className={cn(
                "relative flex min-w-0 flex-col rounded-lg border bg-white p-1.5 transition-colors",
                t.id === picked ? "border-candidate-male-600 bg-candidate-male-50 ring-1 ring-candidate-male-600" : "border-gray-200 hover:border-candidate-male-300"
              )}
            >
              {/* The real board, drawn small: --u is a hundredth of this box's width */}
              <span aria-hidden data-theme={t.id} className="pointer-events-none relative block aspect-video overflow-hidden rounded border border-gray-300 text-white [--u:1cqw] [--ux:1.15cqw] [container-type:inline-size]">
                <span className={cn("absolute inset-0 block", css.themed, css.ground)} />
                <Board agenda={{ ...SAMPLE, theme: t.id }} now={NOW} next={NEXT} />
              </span>
              <span className="mt-1.5 px-0.5 text-sm font-medium leading-snug text-gray-900">{t.name}</span>
              <span className="px-0.5 pb-0.5 text-xs leading-snug text-gray-600">{t.hint}</span>
              <input type="radio" name={`${name}-theme`} value={t.id} checked={t.id === picked} onChange={() => onTheme(t.id)} aria-label={`${t.name}. ${t.hint}`} className={hidden} />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium text-gray-900">Photo and video brightness</legend>
        <div className="grid grid-cols-4 gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
          {BOOSTS.map((label, n) => (
            <label
              key={label}
              className={cn(
                "relative grid h-10 place-items-center rounded-md text-sm font-medium transition-colors",
                n === boost ? "bg-candidate-male-600 text-white" : "text-gray-700 hover:bg-white"
              )}
            >
              {label}
              <input type="radio" name={`${name}-boost`} value={n} checked={n === boost} onChange={() => onBoost(n)} aria-label={label} className={hidden} />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

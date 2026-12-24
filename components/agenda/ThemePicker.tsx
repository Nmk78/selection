"use client";

import { useId } from "react";
import { focusRing } from "@/components/admin/shared";
import { type Item, PLAIN, type Picture, newAgenda, newItem } from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { Board } from "./Board";
import css from "./stage.module.css";
import { THEMES, themeOf } from "./themes";

const NOW: Item = newSample("now", "မင်္ဂလာပါ", "First year");
const NEXT: Item = newSample("next", "Love Story", "Fifth year");
const SAMPLE = newAgenda("", [NOW, NEXT]);
const PRESETS: { name: string; look: Picture }[] = [
  { name: "As they are", look: PLAIN },
  { name: "Bright projector", look: { dark: 4, contrast: 110, colour: 120 } },
  { name: "Washed out", look: { dark: 6, contrast: 115, colour: 100 } },
  { name: "Very washed out", look: { dark: 9, contrast: 120, colour: 80 } },
];

function newSample(id: string, title: string, by: string): Item {
  return { ...newItem({ title, by }), id };
}

// The radios themselves are invisible; the card or button around them shows the state
const hidden = "absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-[inherit] " + focusRing;

/** Picks the big screen's look and how photos and videos are changed for the projector */
export default function ThemePicker({ theme, picture, onTheme, onPicture }: { theme: string; picture: Picture; onTheme: (id: string) => void; onPicture: (p: Picture) => void }) {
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
        <legend className="mb-1 text-sm font-medium text-gray-900">Photos and videos</legend>
        <p className="mb-2 text-xs leading-relaxed text-gray-600">Faces white and washed out on the projector? Make them darker. The preview on this laptop will look too dark; go by the projector.</p>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map(({ name: label, look }) => {
            const on = look.dark === picture.dark && look.contrast === picture.contrast && look.colour === picture.colour;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => onPicture(look)}
                className={cn("min-h-10 rounded-md border px-2 text-left text-xs font-medium", focusRing, on ? "border-candidate-male-600 bg-candidate-male-50 text-candidate-male-800" : "border-gray-300 bg-white text-gray-700 hover:border-candidate-male-300")}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="mt-3 space-y-2.5">
          <Slide label="Darker" value={picture.dark} min={-5} max={10} step={1} show={picture.dark > 0 ? `+${picture.dark}` : String(picture.dark)} onChange={(dark) => onPicture({ ...picture, dark })} />
          <Slide label="Contrast" value={picture.contrast} min={50} max={250} step={10} show={`${picture.contrast}%`} onChange={(contrast) => onPicture({ ...picture, contrast })} />
          <Slide label="Color" value={picture.colour} min={0} max={400} step={20} show={`${picture.colour}%`} onChange={(colour) => onPicture({ ...picture, colour })} />
        </div>
      </fieldset>
    </div>
  );
}

function Slide({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (n: number) => void }) {
  return (
    <label className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-2 text-sm text-gray-800">
      {label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-8 w-full accent-candidate-male-600" />
      <span className="text-right text-xs tabular-nums text-gray-600">{show}</span>
    </label>
  );
}

import type { CSSProperties } from "react";
import type { Gender } from "./theme";

// The textured wash behind the top of a candidate page. Three layers, all
// fading out as the page goes down:
//   1. a soft blue or teal glow (the colour)
//   2. a pattern: a fine diamond lattice for King & Prince, small dots for
//      Queen & Princess (the identity)
//   3. a light paper grain over both (the texture)
// Static, so there is nothing to switch off for reduced motion.

const c = (g: Gender, shade: number, a: number) => `hsl(var(--candidate-${g}-${shade}) / ${a})`;

const glow = (g: Gender) =>
  `radial-gradient(110% 60% at 10% 0%, ${c(g, 200, 0.75)}, transparent 62%),` +
  `radial-gradient(80% 50% at 100% 12%, ${c(g, 100, 0.95)}, transparent 66%),` +
  `linear-gradient(to bottom, ${c(g, 50, 1)}, transparent 680px)`;

const pattern: Record<Gender, CSSProperties> = {
  male: {
    backgroundImage:
      `repeating-linear-gradient(45deg, ${c("male", 400, 0.16)} 0 1px, transparent 1px 15px),` +
      `repeating-linear-gradient(-45deg, ${c("male", 400, 0.16)} 0 1px, transparent 1px 15px)`,
  },
  female: {
    backgroundImage:
      `radial-gradient(${c("female", 500, 0.28)} 1.1px, transparent 1.6px),` +
      `radial-gradient(${c("female", 400, 0.16)} 1px, transparent 1.5px)`,
    backgroundSize: "18px 18px, 18px 18px",
    backgroundPosition: "0 0, 9px 9px",
  },
};

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const fade = "radial-gradient(120% 75% at 50% 0%, #000 35%, transparent 80%)";

export default function Backdrop({ gender }: { gender: Gender }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[760px]">
      <div className="absolute inset-0" style={{ backgroundImage: glow(gender) }} />
      <div
        className="absolute inset-0"
        style={{ ...pattern[gender], maskImage: fade, WebkitMaskImage: fade }}
      />
      <div
        className="absolute inset-0 opacity-[0.35] mix-blend-soft-light"
        style={{ backgroundImage: GRAIN, maskImage: fade, WebkitMaskImage: fade }}
      />
    </div>
  );
}

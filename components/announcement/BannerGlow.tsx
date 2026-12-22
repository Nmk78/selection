"use client";

/*
 * Decorative layers behind the announcement banner: the blue-to-teal glass
 * gradient, soft colour glows, a few sparkles, a light sweep and a beam along
 * the bottom edge.
 *
 * The sweep is adapted from Magic UI's AnimatedShinyText / ShineBorder (a
 * narrow transparent-white-transparent band panned across the surface) and the
 * bottom beam from Magic UI's BorderBeam (a gradient light travelling along the
 * edge). Rewritten with framer-motion instead of their CSS keyframes, so no
 * global CSS is needed.
 *   Source: https://magicui.design (github.com/magicuidesign/magicui)
 *   Licence: MIT, Copyright (c) Magic UI
 *
 * Everything here is aria-hidden and pointer-events-none. With reduced motion
 * on, nothing moves: the sweep and beam are not rendered at all.
 */
import { motion } from "framer-motion";
import { Crown } from "lucide-react";

const CROWNS = [
  { left: "4%", top: "-18%", size: 30, rotate: -18 },
  { left: "47%", top: "48%", size: 22, rotate: 14 },
  { left: "76%", top: "-28%", size: 34, rotate: 10 },
  { left: "95%", top: "40%", size: 22, rotate: -12 },
];

const SPARKLES = [
  { left: "14%", top: "22%", size: 3, delay: 0 },
  { left: "38%", top: "72%", size: 2, delay: 1.2 },
  { left: "63%", top: "18%", size: 3, delay: 0.6 },
  { left: "86%", top: "66%", size: 2, delay: 1.8 },
];

export default function BannerGlow({ animate }: { animate: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {/* Base gradient: King blue into Queen teal, drifting slowly side to side.
          700/600 shades keep white text above 4.5:1 everywhere. */}
      <motion.div
        className="absolute inset-0 bg-[length:220%_100%] bg-gradient-to-r from-candidate-male-700 via-candidate-female-600 to-candidate-male-700"
        initial={{ backgroundPosition: "0% 50%" }}
        animate={animate ? { backgroundPosition: "100% 50%" } : undefined}
        transition={{ duration: 14, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" }}
      />
      {/* Faint crowns: the King/Queen event mark */}
      {CROWNS.map((c, i) => (
        <Crown
          key={i}
          className="absolute text-white/[0.13]"
          strokeWidth={2.25}
          style={{ left: c.left, top: c.top, width: c.size, height: c.size, transform: `rotate(${c.rotate}deg)` }}
        />
      ))}
      {/* Glows */}
      <div className="absolute -left-10 -top-10 h-28 w-48 rounded-full bg-candidate-male-400/35 blur-2xl" />
      <div className="absolute -right-8 -bottom-12 h-28 w-56 rounded-full bg-candidate-female-400/30 blur-2xl" />
      <div className="absolute left-1/2 top-0 h-10 w-2/3 -translate-x-1/2 rounded-full bg-white/10 blur-xl" />
      {/* Glass sheen: light top edge, faint inner highlight */}
      <div className="absolute inset-x-0 top-0 h-px bg-white/35" />
      <div className="absolute inset-0 bg-gradient-to-b from-white/[0.08] to-transparent" />
      {/* Sparkles */}
      {SPARKLES.map((s, i) =>
        animate ? (
          <motion.span
            key={i}
            className="absolute rounded-full bg-white shadow-[0_0_6px_2px_rgb(255_255_255/0.6)]"
            style={{ left: s.left, top: s.top, width: s.size, height: s.size }}
            initial={{ opacity: 0.25, scale: 0.8 }}
            animate={{ opacity: [0.25, 0.95, 0.25], scale: [0.8, 1.2, 0.8] }}
            transition={{ duration: 2.8, repeat: Infinity, delay: s.delay, ease: "easeInOut" }}
          />
        ) : (
          <span
            key={i}
            className="absolute rounded-full bg-white/70"
            style={{ left: s.left, top: s.top, width: s.size, height: s.size }}
          />
        ),
      )}
      {animate && (
        <>
          {/* Light sweep (after AnimatedShinyText / ShineBorder) */}
          <motion.div
            className="absolute inset-y-0 w-24 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
            initial={{ left: "-15%" }}
            animate={{ left: "115%" }}
            transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity, repeatDelay: 4.5 }}
          />
          {/* Bottom beam (after BorderBeam) */}
          <motion.div
            className="absolute bottom-0 h-[2px] w-1/3 bg-gradient-to-r from-transparent via-white/90 to-transparent"
            initial={{ left: "-35%" }}
            animate={{ left: "105%" }}
            transition={{ duration: 5, ease: "linear", repeat: Infinity }}
          />
        </>
      )}
      <div className="absolute inset-x-0 bottom-0 h-px bg-candidate-male-900/30" />
    </div>
  );
}

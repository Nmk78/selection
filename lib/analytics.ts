"use client";

import posthog, { type CaptureResult } from "posthog-js";
import { SECRET_PARAMS, scrubSecretParamsDeep, stripSecretParams } from "@/lib/secretParams";

// Product analytics and error tracking (PostHog). Off unless
// NEXT_PUBLIC_POSTHOG_KEY is set, so local dev and previews without the key
// send nothing.
//
// Privacy: visitors stay anonymous (no identify, no person profiles), every
// input is masked in session replays, and anything in `font-code` (voting
// keys, judge codes) is masked as text too. Keys and judge codes also arrive
// in the address bar (/check?key=..., /judge?j=...), so every event, including
// replay snapshots, has the `key` and `j` query params taken out of its URLs
// before it leaves the browser (see scrubEvent).
export const ANALYTICS_ON = !!process.env.NEXT_PUBLIC_POSTHOG_KEY;

let started = false;

// Strip `key` / `j` from $current_url, $referrer, $initial_current_url,
// $pathname, $set / $set_once URL props, autocapture $elements, replay
// snapshot hrefs, and any other string property that carries them.
function scrubEvent(event: CaptureResult | null): CaptureResult | null {
  if (!event) return event;
  scrubSecretParamsDeep(event.properties);
  if (event.$set) scrubSecretParamsDeep(event.$set);
  if (event.$set_once) scrubSecretParamsDeep(event.$set_once);
  return event;
}

export function startAnalytics() {
  if (!ANALYTICS_ON || started || typeof window === "undefined") return;
  started = true;
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
    // Sent through this site (see next.config.js rewrites) so ad blockers
    // don't drop it
    api_host: "/ingest",
    ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes("eu.") ? "https://eu.posthog.com" : "https://us.posthog.com",
    defaults: "2025-05-24", // pageviews on client-side navigation, page leave
    person_profiles: "identified_only",
    capture_exceptions: true,
    // PostHog's own URL masking, as a second layer under before_send
    mask_personal_data_properties: true,
    custom_personal_data_properties: [...SECRET_PARAMS],
    before_send: scrubEvent,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: ".font-code, [data-ph-mask]",
      // Replay network entries (page loads, Next.js RSC fetches) carry the URL
      maskCapturedNetworkRequestFn: (req) => {
        req.name = stripSecretParams(req.name);
        if (req.requestHeaders?.referer) req.requestHeaders.referer = stripSecretParams(req.requestHeaders.referer);
        return req;
      },
    },
  });
}

// Named events, so the dashboard reads the same everywhere. Never put voting
// keys, judge codes or anything personal in props.
type Events = {
  vote_cast: Record<string, never>;
  vote_failed: { reason: string };
  key_checked: { valid: boolean };
  judge_code_accepted: { via: "link" | "typed" };
  judge_code_rejected: { via: "link" | "typed" };
  judge_ratings_submitted: { finalists: number };
  judge_submit_failed: { reason: string };
  reaction_sent: { kind: string };
  cheer_sent: Record<string, never>;
  cheer_failed: { code: string };
};

export function track<E extends keyof Events>(event: E, props?: Events[E]) {
  if (!ANALYTICS_ON || !started) return;
  posthog.capture(event, props);
}

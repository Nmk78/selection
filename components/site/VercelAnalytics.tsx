"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { stripSecretParams } from "@/lib/secretParams";

// Vercel Web Analytics records the page URL. Voting keys (?key=) and judge
// codes (?j=) are taken out of it first. (A client component because
// beforeSend is a function, which the server layout can't pass down.)
function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  return { ...event, url: stripSecretParams(event.url) };
}

export default function VercelAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}

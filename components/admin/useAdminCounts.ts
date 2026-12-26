"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRoomArg } from "@/lib/event";

type KeyRow = {
  _id: string;
  secretKey: string;
  firstRoundMale: boolean;
  firstRoundFemale: boolean;
  secondRoundMale: boolean;
  secondRoundFemale: boolean;
};

// Counts shown at a glance, built only from queries that already exist.
export function useKeyStats() {
  const res = useQuery(api.secretKeys.getAllWithUsage, useRoomArg());
  const empty = { keys: [] as KeyRow[], total: 0, used: 0, unused: 0, kingVoted: 0, queenVoted: 0 };
  if (res === undefined) return { loading: true, error: null, ...empty };
  if (!res.success) return { loading: false, error: res.message ?? "Couldn't load keys.", ...empty };
  const keys = res.data as KeyRow[];
  const kingVoted = keys.filter((k) => k.firstRoundMale).length;
  const queenVoted = keys.filter((k) => k.firstRoundFemale).length;
  const used = keys.filter((k) => k.firstRoundMale || k.firstRoundFemale).length;
  return {
    loading: false,
    error: null as string | null,
    keys,
    total: keys.length,
    used,
    unused: keys.length - used,
    kingVoted,
    queenVoted,
  };
}

export function useJudgeCodes() {
  const res = useQuery(api.secretKeys.getAllSpecial, useRoomArg());
  if (res === undefined) return { loading: true as const, codes: [] as string[], submitted: 0, error: null };
  if (!res.success) return { loading: false as const, codes: [] as string[], submitted: 0, error: res.message ?? "Couldn't load judge codes." };
  return { loading: false as const, codes: res.data as string[], submitted: "submitted" in res ? res.submitted : 0, error: null };
}

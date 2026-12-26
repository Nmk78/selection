"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { useRoomId } from "@/lib/event";
import SecretKeyPrintBtn from "./SecretKeyPrintBtn";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ErrorNote, Panel, StatTile, TONE, type Tone, serverMessage } from "./shared";
import { useKeyStats } from "./useAdminCounts";

// Voter keys for the live event: how many exist and are used, make more, and
// look one up when a student says their key doesn't work.
export default function SecretKeyManager({ isOwner, frozen }: { isOwner: boolean; frozen: boolean }) {
  const room = useRoomId();
  // The keys just made. Other admins than the owner can't get them again after leaving.
  const [batch, setBatch] = useState<string[] | null>(null);
  const [keyAmount, setKeyAmount] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookup, setLookup] = useState("");

  const generateKeys = useMutation(api.secretKeys.generateAndInsert);
  const stats = useKeyStats();

  const handleGenerateKeys = async () => {
    setError(null);
    const amount = parseInt(keyAmount);
    if (!amount || amount <= 0 || amount > 1000) {
      setError("Enter a number between 1 and 1000.");
      return;
    }

    setIsGenerating(true);
    try {
      const response = await generateKeys({ room, amount });
      setBatch((old) => [...(old ?? []), ...response.keys]);
      toast({ title: "Keys generated", description: response.message });
      setKeyAmount("");
    } catch (err) {
      console.error("Generate Keys Error:", err);
      setError(serverMessage(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const needle = lookup.trim().toLowerCase();
  // The owner can search; for others the server looks up one whole key
  const exact = useQuery(api.secretKeys.lookup, !isOwner && needle.length >= 3 ? { room, key: needle } : "skip");
  const ready = isOwner ? needle.length >= 3 : exact !== undefined;
  const found = !isOwner
    ? (exact ?? [])
    : !stats.loading && !stats.error && needle.length >= 3
      ? stats.keys.filter((k) => k.secretKey.includes(needle)).slice(0, 8)
      : [];

  return (
    <Panel
      title="Voter keys"
      description="Each printed slip gives one King & Prince vote and one Queen & Princess vote."
      action={isOwner ? <SecretKeyPrintBtn /> : undefined}
    >
      <div className="space-y-6">
        {stats.error ? (
          <ErrorNote>{stats.error}</ErrorNote>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile label="Total keys" value={stats.loading ? "" : stats.total.toLocaleString()} loading={stats.loading} />
            <StatTile
              label="Used"
              value={stats.loading ? "" : stats.used.toLocaleString()}
              hint={!stats.loading && stats.total > 0 ? `${Math.round((stats.used / stats.total) * 100)}% of keys` : undefined}
              loading={stats.loading}
            />
            <StatTile label="King & Prince votes" value={stats.loading ? "" : stats.kingVoted.toLocaleString()} loading={stats.loading} />
            <StatTile label="Queen & Princess votes" tone="teal" value={stats.loading ? "" : stats.queenVoted.toLocaleString()} loading={stats.loading} />
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerateKeys();
          }}
          className="space-y-2"
        >
          <label htmlFor="keyAmount" className="text-sm font-medium text-gray-900">
            Generate more keys
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="keyAmount"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              value={keyAmount}
              onChange={(e) => setKeyAmount(e.target.value)}
              placeholder="How many? (1–1000)"
              className="h-11 border-gray-200 sm:h-10 sm:max-w-[220px]"
              disabled={isGenerating || frozen}
            />
            <Button
              type="submit"
              variant="outline"
              disabled={isGenerating || frozen || !keyAmount || parseInt(keyAmount) <= 0}
              className="h-11 sm:h-10"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating…
                </>
              ) : (
                "Generate keys"
              )}
            </Button>
          </div>
          <p className="text-xs text-gray-500">
            {isOwner ? "New keys are added to the existing ones." : "Print new keys straight after making them: for safety they are shown only once."}
          </p>
          {error && <ErrorNote>{error}</ErrorNote>}
          {batch && (
            <div role="status" className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center">
              <p className="flex-1 text-sm text-amber-950">
                <span className="font-semibold">{batch.length} new keys are ready.</span>{" "}
                {isOwner ? "Print just these, or all of them above." : "Print or save them now. They can't be shown again after you leave the Keys tab; only the owner can print them later."}
              </p>
              <SecretKeyPrintBtn batch={batch} />
            </div>
          )}
        </form>

        <div className="space-y-2 border-t border-gray-200 pt-5">
          <label htmlFor="keyLookup" className="text-sm font-medium text-gray-900">
            Check a key
          </label>
          <div className="relative sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              id="keyLookup"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              placeholder={isOwner ? "Type at least 3 characters" : "Type the whole key"}
              className="h-11 border-gray-200 pl-9 font-code tracking-wider sm:h-10"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          {ready && needle.length >= 3 && !stats.loading && !stats.error && (
            found.length === 0 ? (
              <p className="text-sm text-gray-500">No key in this event matches &ldquo;{lookup.trim()}&rdquo;.</p>
            ) : (
              <ul className="divide-y divide-gray-100 rounded-md border border-gray-200">
                {found.map((k) => (
                  <li key={k._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="font-code text-base tracking-wider text-gray-900">{k.secretKey}</span>
                    <span className="flex flex-wrap gap-1.5 text-xs">
                      <UsedChip used={k.firstRoundMale} label="King & Prince" tone="blue" />
                      <UsedChip used={k.firstRoundFemale} label="Queen & Princess" tone="teal" />
                    </span>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
      </div>
    </Panel>
  );
}

function UsedChip({ used, label, tone }: { used: boolean; label: string; tone: Tone }) {
  return (
    <span
      className={cn(
        "rounded border px-1.5 py-0.5",
        used ? cn("border-transparent font-medium", TONE[tone].solid) : "border-gray-200 text-gray-500"
      )}
    >
      {label}: {used ? "voted" : "not yet"}
    </span>
  );
}

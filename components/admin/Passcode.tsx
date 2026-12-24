"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ErrorNote } from "./shared";

// An extra step before results and codes are shown, so someone passing an unlocked
// admin laptop can't see them with one click. It is set per browser and kept there
// as a hash. The real protection is still the admin sign-in, checked on the server.

const KEY = "pu_admin_passcode";
const MIN = 4;
const TRIES = 5;
const WAIT = 30;

type Saved = { salt: string; hash: string };
function readSaved(): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return typeof s?.salt === "string" && typeof s?.hash === "string" ? s : null;
  } catch {
    return null;
  }
}
async function hashOf(code: string, salt: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${code}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Ask = (what: string, then: () => void) => void;
const AskContext = createContext<Ask>((_, then) => then());
/** ask("the results", show): runs `show` once the passcode is entered */
export const useAskPasscode = () => useContext(AskContext);

export function PasscodeProvider({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuthActions();
  const [asked, setAsked] = useState<{ what: string; then: () => void } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [code, setCode] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [wrong, setWrong] = useState(0);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const ask = useCallback<Ask>((what, then) => {
    setSaved(readSaved());
    setCode("");
    setAgain("");
    setError(null);
    setAsked({ what, then });
  }, []);
  const done = () => {
    const then = asked?.then;
    setAsked(null);
    setWrong(0);
    then?.();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wait > 0) return;
    if (!saved) {
      if (code.length < MIN) return setError(`Use at least ${MIN} characters.`);
      if (code !== again) return setError("The two passcodes aren't the same.");
      const salt = crypto.randomUUID();
      localStorage.setItem(KEY, JSON.stringify({ salt, hash: await hashOf(code, salt) }));
      return done();
    }
    if ((await hashOf(code, saved.salt)) === saved.hash) return done();
    setCode("");
    const n = wrong + 1;
    setWrong(n % TRIES);
    if (n >= TRIES) setWait(WAIT);
    setError(n >= TRIES ? null : "Wrong passcode. Try again.");
  };

  return (
    <AskContext.Provider value={ask}>
      {children}
      <Dialog open={asked !== null} onOpenChange={(o) => !o && setAsked(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] rounded-lg sm:max-w-sm">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-gray-900">
              <Lock className="h-4 w-4 text-candidate-male-600" aria-hidden />
              {saved ? "Enter the passcode" : "Set a passcode"}
            </DialogTitle>
            <DialogDescription>
              {saved ? `Needed to see ${asked?.what}.` : "You'll be asked for it before results or codes are shown on this computer."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <Input
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label={saved ? "Passcode" : "New passcode"}
              placeholder={saved ? "Passcode" : "New passcode"}
              autoComplete="off"
              autoFocus
              disabled={wait > 0}
              className="h-11"
            />
            {!saved && (
              <Input
                type="password"
                value={again}
                onChange={(e) => setAgain(e.target.value)}
                aria-label="Passcode again"
                placeholder="Passcode again"
                autoComplete="off"
                className="h-11"
              />
            )}
            {wait > 0 ? <ErrorNote>Too many wrong tries. Wait {wait} seconds.</ErrorNote> : error && <ErrorNote>{error}</ErrorNote>}
            <Button type="submit" className="h-11 w-full" disabled={wait > 0 || !code}>
              {saved ? "Show" : "Save and show"}
            </Button>
            {saved && (
              <button
                type="button"
                className="w-full rounded text-center text-xs text-gray-600 underline underline-offset-4 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candidate-male-500"
                onClick={async () => {
                  await signOut();
                  localStorage.removeItem(KEY);
                  window.location.reload();
                }}
              >
                Forgot it? Sign out, then sign in again to set a new one
              </button>
            )}
          </form>
        </DialogContent>
      </Dialog>
    </AskContext.Provider>
  );
}

"use client";

import { useEffect, useState } from "react";

// Where a student's voting key lives in the browser.
//
// - Saved: only when the student chose "Save on this device" after checking the
//   key. Kept in localStorage until they change or remove it on the check page.
// - This tab: every key that checked out valid (or was just used to vote), kept
//   in sessionStorage so the second vote in the same tab needs no retyping.
//   Gone when the tab closes.
//
// The key never leaves the browser except when it is sent to vote or to check.
const SAVED = "pu_saved_key";
const TAB = "pu_voting_key";
const EVENT = "pu-voting-key";

/**
 * `key`: the key to vote with. This tab's key wins, so a key just checked here
 * is used even when a different one is saved on the device.
 * `saved`: whether `key` is the saved one. `savedKey`: the saved key, if any.
 */
export type StoredKey = { key: string; saved: boolean; savedKey: string | null };

function read(): StoredKey | null {
  try {
    const saved = localStorage.getItem(SAVED) || null;
    const tab = sessionStorage.getItem(TAB) || null;
    const key = tab ?? saved;
    if (!key) return null;
    return { key, saved: saved !== null && key === saved, savedKey: saved };
  } catch {
    return null;
  }
}

function changed() {
  window.dispatchEvent(new Event(EVENT));
}

/** Keep the key for this tab only (no prompt needed) */
export function rememberForTab(key: string) {
  try {
    sessionStorage.setItem(TAB, key.trim());
  } catch {}
  changed();
}

/** Save the key on this device; the student asked for it */
export function saveKey(key: string) {
  try {
    localStorage.setItem(SAVED, key.trim());
    sessionStorage.setItem(TAB, key.trim());
  } catch {}
  changed();
}

/** Remove the saved key (and this tab's copy) */
export function forgetKey() {
  try {
    localStorage.removeItem(SAVED);
    sessionStorage.removeItem(TAB);
    sessionStorage.removeItem(CHECKED);
  } catch {}
  changed();
}

// The key last shown as valid on the check page, kept for this tab only so
// coming back to /check (after voting, or with Back) shows its fresh status.
// The key is never put in the page address.
const CHECKED = "pu_checked_key";

export function rememberChecked(key: string) {
  try {
    sessionStorage.setItem(CHECKED, key.trim());
  } catch {}
}

export function lastChecked(): string {
  try {
    return sessionStorage.getItem(CHECKED) ?? "";
  } catch {
    return "";
  }
}

export function forgetChecked() {
  try {
    sessionStorage.removeItem(CHECKED);
  } catch {}
}

/** The key to use when voting: the saved one, else this tab's. Updates live. */
export function useVotingKey(): StoredKey | null {
  const [value, setValue] = useState<StoredKey | null>(null);
  useEffect(() => {
    const update = () => setValue(read());
    update();
    window.addEventListener(EVENT, update);
    window.addEventListener("storage", update); // other tabs
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return value;
}

/** "a···h": enough to recognise the key without showing all of it */
export function maskKey(key: string) {
  const k = key.trim();
  if (k.length <= 2) return k;
  return `${k[0]}${"·".repeat(Math.max(3, k.length - 2))}${k[k.length - 1]}`;
}

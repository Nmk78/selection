"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// The agenda board for the event. The show laptop works from its own copy (the
// running order and current step in localStorage, the chosen videos in
// IndexedDB), so it carries on without internet. The dashboard also shares it, so
// other devices follow live (useAgendaSync.ts); videos stay on the laptop. It
// never touches voting.
//
// Two windows of the same browser share it: the control page on the laptop and
// the big screen on the projector. Only the control page moves the show on.

/**
 * What a section shows between its two agenda boards.
 * video: the animated logo, then the How to Vote video. logo: only the animated
 * logo. candidates: photos from the website.
 * agenda: nothing of its own, the board stays up in the middle too.
 */
export const MIDDLES = ["video", "logo", "candidates", "agenda"] as const;
export type Middle = (typeof MIDDLES)[number];

/** Which candidates a selection round shows. Groups follow the website. */
export const GROUPS = ["all", "male", "female", "finalists", "picked"] as const;
export type Group = (typeof GROUPS)[number];

/**
 * Every program has the same three parts.
 * start (Intro): this program, then the next. middle: what the admin chose to show.
 * end (Leaving): the board again, with the next program in large.
 */
export const PHASES = ["start", "middle", "end"] as const;
export type Phase = (typeof PHASES)[number];

export type VideoRef = { id: string; name: string };

export type Item = {
  id: string;
  title: string;
  /** Singers, dancers, speaker… */
  by: string;
  middle: Middle;
  /** Only when this section has a video of its own instead of the shared ones */
  video?: VideoRef;
  group: Group;
  /** For "picked": who, in this order */
  picked: string[];
  /** Seconds per candidate; 0 = only by hand */
  seconds: number;
};

/**
 * dark: 0 leaves the brightness, up to 10 makes the middle tones darker, down to -5
 * lighter. A projector that turns everything bright into white needs darker.
 * contrast and colour are percentages, 100 = as it is.
 */
export type Picture = { dark: number; contrast: number; colour: number };
export const PLAIN: Picture = { dark: 0, contrast: 100, colour: 100 };
const within = (n: unknown, lo: number, hi: number, or: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or);
export const cleanPicture = (p?: Partial<Picture> | null): Picture => ({
  dark: within(p?.dark, -5, 10, 0),
  contrast: within(p?.contrast, 50, 250, 100),
  colour: within(p?.colour, 0, 400, 100),
});

export type Crop = { top: number; bottom: number };
export const MAX_CROP = 40;
/** One number, from an earlier version, counts for both edges */
export const cleanCrop = (c?: Partial<Crop> | number | null): Crop => {
  const { top, bottom } = typeof c === "number" ? { top: c, bottom: c } : (c ?? {});
  return { top: within(top, 0, MAX_CROP, 10), bottom: within(bottom, 0, MAX_CROP, 10) };
};

export type Agenda = {
  /** The event's name, under the logo */
  title: string;
  items: Item[];
  pos: { id: string; phase: Phase };
  /** Played one after another through all the songs and dances */
  videos: VideoRef[];
  logoSeconds: number;
  /** Off by default: the performers have their own music */
  sound: boolean;
  playing: boolean;
  /** The look of the big screen (components/agenda/themes.ts) */
  theme: string;
  /** How photos and videos are changed to suit the projector */
  picture: Picture;
  /** Percent cut off the top and the bottom of videos */
  videoCrop: Crop;
  /** Where each selection round is, so it carries on after the board was up */
  slides: Record<string, number>;
  /** One-off orders for the big screen; `n` goes up with each */
  command: { n: number; type: "restart" | "skip" | "reset" };
  /** Goes up by one with every change, on any device: the higher one is newer */
  at: number;
  /** Names the change, to tell two devices' changes with the same count apart */
  tag: string;
};

export const newId = () => crypto.randomUUID();

export function newItem(patch: Partial<Item> = {}): Item {
  return { id: newId(), title: "", by: "", middle: "video", group: "all", picked: [], seconds: 8, ...patch };
}

export function newAgenda(title: string, items: Item[]): Agenda {
  return {
    title,
    items,
    pos: { id: items[0].id, phase: "start" },
    videos: [],
    logoSeconds: 12,
    sound: false,
    playing: true,
    theme: "classic",
    picture: PLAIN,
    videoCrop: { top: 10, bottom: 10 },
    slides: {},
    command: { n: 0, type: "restart" },
    at: 0,
    tag: "",
  };
}

export const indexOfNow = (a: Agenda) => Math.max(0, a.items.findIndex((i) => i.id === a.pos.id));

/** Go to a step. Middles aren't reset: they carry on from where they stopped. */
export function goTo(a: Agenda, id: string, phase: Phase = "start"): Agenda {
  if (!a.items.some((i) => i.id === id)) return a;
  return { ...a, pos: { id, phase }, playing: true };
}

/** One step on (1) or back (-1). Stays put at either end. */
export function step(a: Agenda, by: 1 | -1): Agenda {
  const steps = a.items.flatMap((i) => PHASES.map((phase) => ({ id: i.id, phase })));
  const at = steps.findIndex((s) => s.id === a.pos.id && s.phase === a.pos.phase);
  const to = steps[at + by];
  return to ? goTo(a, to.id, to.phase) : a;
}

export const moveSlide = (a: Agenda, id: string, by: number): Agenda => ({
  ...a,
  slides: { ...a.slides, [id]: (a.slides[id] ?? 0) + by },
});

/** Change the list, keeping the current step valid. A removed current section hands over to the one after it. */
export function withItems(a: Agenda, items: Item[]): Agenda {
  if (items.length === 0) return a;
  if (items.some((i) => i.id === a.pos.id)) return { ...a, items };
  return goTo({ ...a, items }, items[Math.min(indexOfNow(a), items.length - 1)].id);
}

/** Put a section at a place in the list (counted from 0) */
export function moveItem(a: Agenda, id: string, to: number): Agenda {
  const item = a.items.find((i) => i.id === id);
  if (!item) return a;
  const rest = a.items.filter((i) => i.id !== id);
  rest.splice(Math.min(rest.length, Math.max(0, to)), 0, item);
  return { ...a, items: rest };
}

export const command = (a: Agenda, type: Agenda["command"]["type"]): Agenda => ({
  ...a,
  playing: true,
  command: { n: a.command.n + 1, type },
});

// ---------------------------------------------------------------------------
// The agenda file (JSON)
//   { "title": "…", "sections": [
//     { "title": "…", "by": "…", "middle": "video" | "logo" | "candidates" | "agenda",
//       "candidates": "all" | "male" | "female" | "finalists", "seconds": 8 } ] }
// ---------------------------------------------------------------------------

/** Reads an agenda file. Throws with a message the organiser can act on. */
export function readAgendaFile(text: string): { title: string; items: Item[] } {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("This isn't a valid JSON file. Check for a missing comma or quote.");
  }
  const root = data as { title?: unknown; sections?: unknown } | unknown[] | null;
  const list = Array.isArray(root) ? root : root?.sections;
  if (!Array.isArray(list) || list.length === 0) throw new Error('The file needs a "sections" list with at least one section.');
  const items = list.map((raw, i) => {
    const s = (raw ?? {}) as Record<string, unknown>;
    const where = `Section ${i + 1}`;
    if (typeof s.title !== "string" || !s.title.trim()) throw new Error(`${where} has no "title".`);
    const middle = s.middle ?? "video";
    if (!MIDDLES.includes(middle as Middle)) throw new Error(`${where} ("${s.title}"): "middle" must be "video", "logo", "candidates" or "agenda".`);
    const group = s.candidates ?? "all";
    if (group === "picked" || !GROUPS.includes(group as Group)) {
      throw new Error(`${where} ("${s.title}"): "candidates" must be "all", "male", "female" or "finalists".`);
    }
    const seconds = s.seconds ?? 8;
    if (typeof seconds !== "number" || !(seconds >= 0)) throw new Error(`${where} ("${s.title}"): "seconds" must be a number.`);
    return newItem({
      title: s.title.trim(),
      by: typeof s.by === "string" ? s.by.trim() : "",
      middle: middle as Middle,
      group: group as Group,
      seconds: Math.min(600, seconds),
    });
  });
  const title = !Array.isArray(root) && typeof root?.title === "string" ? root.title.trim() : "";
  return { title, items };
}

/** The same file back, e.g. after changing the order here */
export function writeAgendaFile(a: Agenda): string {
  const sections = a.items.map(({ title, by, middle, group, seconds }) => ({
    title: title || "Untitled",
    ...(by && { by }),
    middle,
    ...(middle === "candidates" && { candidates: group === "picked" ? "all" : group, seconds }),
  }));
  return JSON.stringify({ title: a.title, sections }, null, 2);
}

/** Read what was stored; anything unusable gives null instead of a broken screen. */
export function parseAgenda(raw: string | null): Agenda | null {
  if (!raw) return null;
  try {
    const a = JSON.parse(raw);
    const items: Item[] = (a.items as Item[])
      .filter((i) => i && typeof i.id === "string" && MIDDLES.includes(i.middle))
      .map((i) => ({ ...newItem(), ...i }));
    if (items.length === 0) return null;
    const parsed: Agenda = { ...newAgenda("", items), ...a, picture: cleanPicture(a.picture), videoCrop: cleanCrop(a.videoCrop), items };
    return goToKeepingPlay(parsed);
  } catch {
    return null;
  }
}
function goToKeepingPlay(a: Agenda): Agenda {
  const now = a.items.find((i) => i.id === a.pos?.id);
  if (now && PHASES.includes(a.pos.phase)) return a;
  return goTo(a, (now ?? a.items[0]).id);
}

// ---------------------------------------------------------------------------
// Shared between the two windows
// ---------------------------------------------------------------------------

// Each event has its own agenda, screen and places in this browser, so working on
// one faculty's show never touches another's. Set by enterAgenda (agendaServer.ts).
let scope = "";
export const setAgendaScope = (room?: string) => void (scope = room ? `:${room}` : "");
export const scoped = (key: string) => key + scope;

const KEY = "pu_agenda_v2";
const CHANGED = "pu-agenda";

let cache: { raw: string | null; value: Agenda | null } = { raw: null, value: null };
function read(): Agenda | null {
  const raw = localStorage.getItem(scoped(KEY));
  if (raw !== cache.raw) cache = { raw, value: parseAgenda(raw) };
  return cache.value;
}

/** Always changes the newest version, so the two windows can't undo each other. */
export function updateAgenda(change: (a: Agenda) => Agenda) {
  const now = read();
  if (!now) return;
  const next = change(now);
  if (next !== now) saveAgenda(next);
}

/** Save a change. `above`: the shared count, when starting a new agenda over it */
export function saveAgenda(a: Agenda, above = 0) {
  adoptAgenda({ ...a, at: Math.max(a.at, above) + 1, tag: newId() });
}

/** Take over an agenda as it is, from another device */
export function adoptAgenda(a: Agenda) {
  localStorage.setItem(scoped(KEY), JSON.stringify(a));
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange); // the other window
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** undefined until the browser has been read, then the agenda (null: none yet) */
export function useAgenda(): Agenda | null | undefined {
  return useSyncExternalStore<Agenda | null | undefined>(subscribe, read, () => undefined);
}

/**
 * Keys for the control page. Presentation clickers send PageDown / PageUp.
 *   → PageDown Space: on   ← PageUp: back   1 2 3: Intro, Middle, Leaving   ↑ ↓: candidate   P: pause
 */
export function useAgendaKeys(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("[role=alertdialog]")) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el?.closest("input, textarea, select")) return;
      if (e.key === " " && el?.closest("button, a")) return;
      const change: ((a: Agenda) => Agenda) | undefined =
        e.key === "ArrowRight" || e.key === "PageDown" || e.key === " " ? (a) => step(a, 1)
        : e.key === "ArrowLeft" || e.key === "PageUp" ? (a) => step(a, -1)
        : e.key === "ArrowDown" ? (a) => moveSlide(a, a.pos.id, 1)
        : e.key === "ArrowUp" ? (a) => moveSlide(a, a.pos.id, -1)
        : e.key === "1" || e.key === "2" || e.key === "3" ? (a) => goTo(a, a.pos.id, PHASES[Number(e.key) - 1])
        : e.key.toLowerCase() === "p" ? (a) => ({ ...a, playing: !a.playing })
        : undefined;
      if (!change) return;
      e.preventDefault();
      // A key held down must not run through the whole show
      if (!e.repeat) updateAgenda(change);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}

/** `slide` can be any whole number; this is the candidate it lands on */
export const slideAt = (slide: number, count: number) => (count > 0 ? ((slide % count) + count) % count : 0);

// The video chosen on a projector laptop. Kept apart from the agenda, so it can be
// chosen before the admin has an agenda, and stays when they replace it.
const MY_VIDEO = "pu_agenda_my_video";
export function readMyVideo(): VideoRef | null {
  try {
    const v = JSON.parse(localStorage.getItem(MY_VIDEO) ?? "null");
    return v && typeof v.id === "string" && typeof v.name === "string" ? { id: v.id, name: v.name } : null;
  } catch {
    return null;
  }
}
/** Puts it in place here only; the shared agenda doesn't change */
export function setMyVideo(video: VideoRef) {
  const old = readMyVideo();
  localStorage.setItem(MY_VIDEO, JSON.stringify(video));
  const now = read();
  if (now) adoptAgenda({ ...now, videos: [video] });
  if (old) void deleteVideo(old.id).catch(() => {});
}

// The dashboard says it's open in this browser, so the big screen here follows it
// directly and not the internet
const HOST = "pu_agenda_host";
export function saysHostHere() {
  const key = scoped(HOST);
  const say = () => localStorage.setItem(key, String(Date.now()));
  const gone = () => localStorage.removeItem(key);
  say();
  const id = setInterval(say, 2000);
  window.addEventListener("pagehide", gone);
  return () => {
    clearInterval(id);
    window.removeEventListener("pagehide", gone);
    gone();
  };
}
// Browsers slow timers down in covered windows, so allow for a late one
export const isHostHere = () => Date.now() - Number(localStorage.getItem(scoped(HOST)) ?? 0) < 65_000;

// The big screen reports every couple of seconds that it's open, and how many
// candidate photos it has ready
const ALIVE = "pu_agenda_screen";
/** videoFailed: a video should be playing, but the logo had to stand in */
export type ScreenReport = { ready: number; total: number; videoFailed: boolean };
export function useReportScreen({ ready, total, videoFailed }: ScreenReport) {
  useEffect(() => {
    const say = () => localStorage.setItem(scoped(ALIVE), JSON.stringify({ at: Date.now(), ready, total, videoFailed }));
    say();
    const id = setInterval(say, 2000);
    return () => clearInterval(id);
  }, [ready, total, videoFailed]);
  useEffect(() => {
    const gone = () => localStorage.removeItem(scoped(ALIVE));
    window.addEventListener("pagehide", gone);
    return () => {
      window.removeEventListener("pagehide", gone);
      gone();
    };
  }, []);
}
export function useScreenReport(): ScreenReport | null {
  const [report, setReport] = useState<ScreenReport | null>(null);
  useEffect(() => {
    const check = () => {
      let next: ScreenReport | null = null;
      try {
        const r = JSON.parse(localStorage.getItem(scoped(ALIVE)) ?? "null");
        // Browsers slow timers down in covered windows, so allow for a late one
        if (r && Date.now() - r.at < 65_000) next = { ready: r.ready, total: r.total, videoFailed: r.videoFailed === true };
      } catch {}
      setReport((old) => (old?.ready === next?.ready && old?.total === next?.total && old?.videoFailed === next?.videoFailed && !old === !next ? old : next));
    };
    check();
    const id = setInterval(check, 1000);
    return () => clearInterval(id);
  }, []);
  return report;
}

// Where the logo and video stopped, per player: the shared one, or a section's own
export const SHARED = "shared";
export const LOGO_ONLY = "logo";
export type PlayPlace = { stage: "logo" | "video"; elapsed: number; index: number; video?: string; time: number };
const PLACE = "pu_agenda_place";
const places = (): Partial<Record<string, PlayPlace>> => {
  try {
    return JSON.parse(localStorage.getItem(scoped(PLACE)) ?? "{}") ?? {};
  } catch {
    return {};
  }
};
export const readPlace = (id: string): PlayPlace => ({ stage: "logo", elapsed: 0, index: 0, time: 0, ...places()[id] });
export const savePlace = (id: string, p: PlayPlace) => localStorage.setItem(scoped(PLACE), JSON.stringify({ ...places(), [id]: p }));
export const clearPlaces = () => localStorage.removeItem(scoped(PLACE));

// ---------------------------------------------------------------------------
// Videos: kept in this browser (IndexedDB), so a reload doesn't lose them
// ---------------------------------------------------------------------------

function videos<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("pu_agenda", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("videos");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("videos", mode);
      const req = run(tx.objectStore("videos"));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error("Couldn't store the video"));
      };
    };
  });
}

export async function putVideo(file: File): Promise<string> {
  const id = newId();
  // Ask the browser not to clear these when the disk gets full
  await navigator.storage?.persist?.().catch(() => false);
  await videos("readwrite", (s) => s.put(file, id));
  return id;
}
export const deleteVideo = (id: string) => videos("readwrite", (s) => s.delete(id));
/** Free the space of videos no section uses any more */
export async function tidyVideos(a: Agenda) {
  const videosOf = (x: Agenda | null) => (x ? [...x.videos, ...x.items.flatMap((i) => (i.video ? [i.video] : []))].map((v) => v.id) : []);
  const used = new Set(videosOf(a));
  // The agendas of other events in this browser keep theirs
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(KEY) && key !== scoped(KEY)) videosOf(parseAgenda(localStorage.getItem(key))).forEach((id) => used.add(id));
  }
  // The dashboard may be open on the projector's laptop too: keep the video chosen there
  const mine = readMyVideo();
  if (mine) used.add(mine.id);
  const stored = await videos("readonly", (s) => s.getAllKeys());
  await Promise.all(stored.map(String).filter((id) => !used.has(id)).map(deleteVideo));
}
const getVideo = (id: string) => videos<Blob | undefined>("readonly", (s) => s.get(id));

/** An address for a stored video: undefined while loading, null if it's gone */
export function useVideoUrl(id?: string): string | null | undefined {
  const [got, setGot] = useState<{ id: string; url: string | null }>();
  useEffect(() => {
    if (!id) return;
    let url: string | null = null;
    let live = true;
    getVideo(id)
      .then((blob) => {
        if (!live) return;
        url = blob ? URL.createObjectURL(blob) : null;
        setGot({ id, url });
      })
      .catch(() => live && setGot({ id, url: null }));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
      // Forget the address too: it no longer works if this video is asked for again
      setGot(undefined);
    };
  }, [id]);
  if (!id) return null;
  return got?.id === id ? got.url : undefined;
}

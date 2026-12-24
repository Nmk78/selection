import { type Agenda, type Item, parseAgenda } from "./agenda";

// What travels between devices (convex/agenda.ts), and how it joins what's here

export type Live = Pick<Agenda, "at" | "tag" | "pos" | "slides" | "playing" | "command">;

export const liveOf = ({ at, tag, pos, slides, playing, command }: Agenda): Live => ({ at, tag, pos, slides, playing, command });

/** The running order as text, without the videos: those files are only on this laptop */
export function planOf({ title, items, logoSeconds, sound, theme, picture, videoCrop }: Agenda): string {
  const plain = items.map((i) => {
    const copy: Partial<Item> = { ...i };
    delete copy.video;
    return copy;
  });
  return JSON.stringify({ title, items: plain, logoSeconds, sound, theme, picture, videoCrop });
}

/** The shared agenda, with this laptop's own videos put back in */
export function joinShared(plan: string, live: Live, mine?: Agenda | null): Agenda | null {
  try {
    const shared = JSON.parse(plan) as { items: Item[] };
    const own = new Map(mine?.items.map((i) => [i.id, i.video]));
    const items = shared.items.map((i) => (own.get(i.id) ? { ...i, video: own.get(i.id) } : i));
    return parseAgenda(JSON.stringify({ ...shared, ...live, items, videos: mine?.videos ?? [] }));
  } catch {
    return null;
  }
}

/** Is the shared one ahead? On a tie the shared one counts, so every device ends up the same. */
export const isBehind = (mine: Agenda | null, live: Live) => !mine || live.at > mine.at || (live.at === mine.at && live.tag !== mine.tag);

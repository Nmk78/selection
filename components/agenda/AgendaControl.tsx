"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Copy,
  Download,
  FileUp,
  Film,
  ListOrdered,
  Loader2,
  MonitorPlay,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useMutation } from "convex/react";
import { useEventRoom, useRoomId } from "@/lib/event";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Photo from "@/components/site/Photo";
import { ConfirmDialog, Dot, EmptyHint, ErrorNote, Panel, SectionHeader, SkeletonRows, focusRing, serverMessage } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  type Agenda,
  MAX_CROP,
  type Group,
  type Item,
  type Middle,
  type Phase,
  type VideoRef,
  clearPlaces,
  command,
  deleteVideo,
  goTo,
  indexOfNow,
  moveItem,
  moveSlide,
  newAgenda,
  newItem,
  putVideo,
  readAgendaFile,
  saveAgenda,
  slideAt,
  step,
  tidyVideos,
  updateAgenda,
  useAgenda,
  useAgendaKeys,
  useScreenReport,
  useVideoUrl,
  withItems,
  writeAgendaFile,
} from "@/lib/agenda";
import { cn } from "@/lib/utils";
import StagePreview from "./StagePreview";
import ThemePicker from "./ThemePicker";
import { useShared } from "./useAgendaSync";
import { type AgendaCandidate, codeOf, peopleOf, useAgendaCandidates } from "./useAgendaCandidates";

type Data = ReturnType<typeof useAgendaCandidates>;

const MIDDLE: Record<Middle, { label: string; short: string; icon: typeof Film }> = {
  logo: { label: "Logo", short: "Logo", icon: Sparkles },
  video: { label: "Logo + How to Vote video", short: "Logo + video", icon: Film },
  candidates: { label: "Candidate photos", short: "Candidates", icon: Users },
  agenda: { label: "Keep the agenda up", short: "Agenda", icon: ListOrdered },
};
const GROUP: Record<Group, string> = {
  all: "Everyone",
  male: "KS only",
  female: "QS only",
  finalists: "Top candidates",
  picked: "Chosen by hand",
};

const fieldLabel = "mb-1 block text-xs font-medium text-gray-600";
const isAct = (i: Item) => i.middle === "video" || i.middle === "logo";
const nameOf = (i: Item) => i.title || "Untitled";
const change = (id: string, patch: Partial<Item>) =>
  updateAgenda((a) => withItems(a, a.items.map((i) => (i.id === id ? { ...i, ...patch } : i))));

// The laptop side of the agenda board: the running order on the left, the
// controls for the big screen on the right.
export default function AgendaControl() {
  const agenda = useAgenda();
  const data = useAgendaCandidates();
  const [open, setOpen] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Item | null>(null);
  const [incoming, setIncoming] = useState<{ title: string; items: Item[] } | null>(null);
  const [setUp, setSetUp] = useState(false);
  const shared = useShared();
  // With nothing here yet, first see whether another device already has an agenda
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), 6000);
    return () => clearTimeout(id);
  }, []);
  const [fileError, setFileError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  useAgendaKeys();

  const tidied = useRef(false);
  useEffect(() => {
    if (!agenda || tidied.current) return;
    tidied.current = true;
    tidyVideos(agenda).catch(() => {});
  }, [agenda]);

  // Keep the current section in view as the show moves on
  const nowId = agenda?.pos.id;
  useEffect(() => {
    list.current?.querySelector("[aria-current=step]")?.scrollIntoView({ block: "nearest" });
  }, [nowId]);

  const pickFile = async (f?: File) => {
    if (!f) return;
    setFileError(null);
    try {
      const read = readAgendaFile(await f.text());
      if (agenda) setIncoming(read);
      else saveAgenda(newAgenda(read.title, read.items), shared.at);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : "This file couldn't be read.");
    }
  };
  const uploadButton = (
    <Button variant={agenda ? "outline" : "default"} onClick={() => file.current?.click()}>
      <FileUp /> Upload agenda file
    </Button>
  );
  const save = () => {
    if (!agenda) return;
    const url = URL.createObjectURL(new Blob([writeAgendaFile(agenda)], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "agenda.json" });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <SectionHeader icon={MonitorPlay} title="Agenda board" description={agenda?.title || "Run the show on the big screen and every device that follows it."}>
        {agenda && (
          <>
            {uploadButton}
            <Button variant="outline" onClick={save}>
              <Download /> Save file
            </Button>
          </>
        )}
      </SectionHeader>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Choose an agenda file"
        onChange={(e) => {
          void pickFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {fileError && <ErrorNote className="mt-4">{fileError}</ErrorNote>}

      {agenda === undefined || (agenda === null && !shared.known && !waited) ? (
        <SkeletonRows rows={6} className="mt-6" />
      ) : agenda === null ? (
        <EmptyHint className="mt-6 py-16" title="No agenda yet" description="Upload your agenda as a JSON file, or start with one program and add the rest here.">
          {uploadButton}
          <Button variant="outline" onClick={() => saveAgenda(newAgenda("", [newItem({ title: "Opening", middle: "agenda" })]), shared.at)}>
            <Plus /> Start by hand
          </Button>
        </EmptyHint>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
          <div className="order-2 space-y-6 lg:order-1">
            {/* Set up before the show; folded away while running it */}
            <details open={setUp} onToggle={(e) => setSetUp(e.currentTarget.open)} className="group">
              <summary className={cn("flex w-fit cursor-pointer list-none items-center gap-2 rounded-md text-sm font-semibold text-gray-900 [&::-webkit-details-marker]:hidden", focusRing)}>
                <ChevronDown className="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" aria-hidden />
                Settings: look, video, KS and QS numbers
              </summary>
              <div className="mt-3 grid grid-cols-1 items-start gap-4">
                <LookPanel agenda={agenda} />
                <VideosPanel agenda={agenda} />
                <NumbersPanel data={data} />
              </div>
            </details>
            <ol ref={list} className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
              {agenda.items.map((item, i) => (
                <Row
                  key={item.id}
                  agenda={agenda}
                  item={item}
                  at={i}
                  open={open === item.id}
                  onToggle={() => setOpen(open === item.id ? null : item.id)}
                  onRemove={agenda.items.length > 1 ? () => setRemoving(item) : undefined}
                  data={data}
                />
              ))}
            </ol>
            <Button
              variant="outline"
              onClick={() => {
                const it = newItem();
                updateAgenda((a) => ({ ...a, items: [...a.items, it] }));
                setOpen(it.id);
              }}
            >
              <Plus /> Add a program
            </Button>
          </div>
          <div className="order-1 lg:sticky lg:top-24 lg:order-2 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
            <LivePanel agenda={agenda} data={data} />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove "${removing ? nameOf(removing) : ""}"?`}
        description="It's taken off the agenda."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (!removing) return;
          updateAgenda((a) => withItems(a, a.items.filter((i) => i.id !== removing.id)));
          if (removing.video) await deleteVideo(removing.video.id).catch(() => {});
        }}
      />
      <ConfirmDialog
        open={incoming !== null}
        onOpenChange={(o) => !o && setIncoming(null)}
        title={`Replace the agenda with ${incoming?.items.length ?? 0} programs?`}
        description="The new agenda starts from its first program. The shared videos and the look are kept; changes made to programs here are lost."
        confirmLabel="Replace"
        onConfirm={() => {
          if (!incoming) return;
          updateAgenda((a) => goTo({ ...a, title: incoming.title, items: incoming.items, slides: {} }, incoming.items[0].id));
        }}
      />
    </div>
  );
}

function LivePanel({ agenda, data }: { agenda: Agenda; data: Data }) {
  const locale = useLocale();
  const roomId = useRoomId();
  const screenPath = `/${locale}/agenda/screen${roomId ? `?event=${roomId}` : ""}`;
  const screen = useScreenReport();
  const [blocked, setBlocked] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [copied, setCopied] = useState(false);
  const { sent } = useShared();
  const at = indexOfNow(agenda);
  const now = agenda.items[at];
  const next = agenda.items[at + 1];
  const { phase } = agenda.pos;
  const people = useMemo(() => peopleOf(now, data), [now, data]);
  const person = people[slideAt(agenda.slides[now.id] ?? 0, people.length)];
  const rounds = now.middle === "candidates";
  const on = phase === "middle";
  const part = (to: Phase) => updateAgenda((a) => goTo(a, a.pos.id, to));

  const openScreen = () => {
    // An empty address finds the window if it's already open, without reloading
    // it: a stray click mid-song must not stop the video
    const w = window.open("", `pu-agenda-screen-${roomId ?? ""}`, "popup,width=1280,height=720");
    setBlocked(!w);
    if (w && !w.location.pathname.endsWith("/agenda/screen")) w.location.href = screenPath;
    w?.focus();
  };

  // The one big button does whatever comes next, and says so
  const main = phase === "start" ? "Go to the middle" : on ? "Go to leaving" : next ? "Start the next program" : "End of the agenda";
  const shows = now.middle === "agenda" ? "The agenda stays up" : MIDDLE[now.middle].label;

  return (
    <Panel
      bodyClassName="sm:p-4"
      title="On the big screen"
      action={
        <span className="flex items-center gap-1.5 text-xs text-gray-600">
          <Dot className={screen ? "bg-green-500" : "bg-gray-300"} />
          {screen ? "Open" : "Not open"}
        </span>
      }
    >
      <div className="z-10 bg-white lg:sticky lg:top-0 lg:-mx-4 lg:-mt-4 lg:px-4 lg:pb-3 lg:pt-4">
        <StagePreview agenda={agenda} people={people} />
        <div aria-live="polite" className="mt-3">
          <p className="text-xs font-medium text-candidate-male-700">
            Program {at + 1} of {agenda.items.length}
          </p>
          <p className="mt-0.5 break-words text-lg font-semibold leading-relaxed text-gray-900">{nameOf(now)}</p>
          {now.by && <p className="text-sm leading-relaxed text-gray-700">{now.by}</p>}
        </div>

        <Button className="mt-3 h-14 w-full text-base" onClick={() => updateAgenda((a) => step(a, 1))} disabled={phase === "end" && !next}>
          {main} <ArrowRight />
        </Button>
      </div>

      <div role="group" aria-label="Parts of this program" className="mt-3 overflow-hidden rounded-lg border border-gray-300 lg:mt-0">
        <Part n={1} name="Intro" shows="This program, then the next" on={phase === "start"} onClick={() => part("start")} />
        <Part n={2} name="Middle" shows={shows} on={on} onClick={() => part("middle")}>
          <fieldset>
            <legend className={fieldLabel}>Show in the middle</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(MIDDLE) as Middle[]).map((m) => {
                const { icon: Icon, short } = MIDDLE[m];
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={now.middle === m}
                    onClick={() => change(now.id, { middle: m, video: undefined })}
                    className={cn(
                      "flex min-h-10 items-center gap-1.5 rounded-md border px-2 text-left text-xs font-medium",
                      focusRing,
                      now.middle === m ? "border-candidate-male-600 bg-candidate-male-50 text-candidate-male-800" : "border-gray-300 bg-white text-gray-700 hover:border-candidate-male-300"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> {short}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {rounds && (
            <fieldset className="mt-2">
              <legend className={fieldLabel}>Who</legend>
              <div className="grid grid-cols-2 gap-1.5">
                {(["all", "finalists"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={now.group === g}
                    onClick={() => change(now.id, { group: g })}
                    className={cn(
                      "min-h-10 rounded-md border px-2 text-left text-xs font-medium",
                      focusRing,
                      now.group === g ? "border-candidate-male-600 bg-candidate-male-50 text-candidate-male-800" : "border-gray-300 bg-white text-gray-700 hover:border-candidate-male-300"
                    )}
                  >
                    {GROUP[g]}
                  </button>
                ))}
              </div>
              {now.group === "finalists" && <TopNote known={people.length > 0} />}
            </fieldset>
          )}
          {rounds && !person && now.group !== "finalists" && <p className="mt-2 text-xs text-amber-800">Nobody to show yet, so the agenda stays up.</p>}
          {on && screen?.videoFailed && <p className="mt-2 text-xs text-amber-800">The video can&apos;t play, so the logo is showing. Press &quot;Restart&quot; to try again.</p>}
          {on && rounds && person && (
            <p className="mt-2 text-sm font-medium leading-relaxed text-gray-900">
              {[codeOf(person), person.name].filter(Boolean).join(" · ")}{" "}
              <span className="font-normal text-gray-600">
                ({slideAt(agenda.slides[now.id] ?? 0, people.length) + 1} of {people.length})
              </span>
            </p>
          )}
          {on && now.middle !== "agenda" && (
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              <Button variant="outline" size="sm" className="px-1.5 text-xs" onClick={() => updateAgenda((a) => (rounds ? moveSlide(a, now.id, -1) : command(a, "restart")))}>
                {rounds ? <ArrowUp /> : <RotateCcw />} {rounds ? "Before" : "Restart"}
              </Button>
              <Button variant="outline" size="sm" className="px-1.5 text-xs" onClick={() => updateAgenda((a) => ({ ...a, playing: !a.playing }))}>
                {agenda.playing ? <Pause /> : <Play />} {agenda.playing ? "Pause" : "Play"}
              </Button>
              {now.middle !== "logo" && (
                <Button variant="outline" size="sm" className="px-1.5 text-xs" onClick={() => updateAgenda((a) => (rounds ? moveSlide(a, now.id, 1) : command(a, "skip")))}>
                  {rounds ? <ArrowDown /> : <SkipForward />} {rounds ? "After" : "Skip"}
                </Button>
              )}
            </div>
          )}
        </Part>
        <Part n={3} name="Leaving" shows={next ? "The next program, in large" : "This program (it's the last one)"} on={phase === "end"} onClick={() => part("end")} />
      </div>

      <p className="mt-2 text-xs leading-relaxed text-gray-600">
        Next program: <span className="font-medium text-gray-900">{next ? nameOf(next) : "none, this is the last"}</span>
      </p>
      <Button variant="ghost" size="sm" className="-ml-2 mt-1 text-gray-600" disabled={at === 0} onClick={() => updateAgenda((a) => goTo(a, a.items[indexOfNow(a) - 1]?.id ?? ""))}>
        <ArrowLeft /> Previous program
      </Button>

      <div className="mt-3 border-t border-gray-200 pt-3">
        <Button variant={screen ? "outline" : "default"} className="w-full" onClick={openScreen}>
          <MonitorPlay /> {screen ? "Bring this laptop's screen forward" : "Open the big screen here"}
        </Button>
        {blocked && <ErrorNote className="mt-2">The browser blocked the window. Allow pop-ups for this site, then try again.</ErrorNote>}
        {screen && screen.total > 0 && (
          <p className={cn("mt-2 text-xs", screen.ready < screen.total ? "text-amber-800" : "text-gray-600")}>
            Candidate photos ready: {screen.ready} of {screen.total}
          </p>
        )}
      </div>
      <div className="mt-4 border-t border-gray-200 pt-3 text-xs leading-relaxed text-gray-600">
        <p className="flex items-center gap-1.5 font-medium text-gray-800">
          <Dot className={sent ? "bg-green-500" : "bg-amber-500"} />
          {sent ? "Other devices are up to date" : "Waiting to update other devices"}
        </p>
        <p className="mt-1">
          {sent
            ? "On the projector's laptop, open the big screen page with the link below. It follows everything you do here."
            : "This laptop's big screen isn't affected. The others catch up when the internet is back."}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-2"
          onClick={() =>
            navigator.clipboard.writeText(`${window.location.origin}${screenPath}`).then(
              () => setCopied(true),
              () => {}
            )
          }
        >
          <Copy /> {copied ? "Copied" : "Copy the page's link"}
        </Button>
      </div>
      <details className="mt-3 text-xs text-gray-600">
        <summary className={cn("w-fit cursor-pointer rounded font-medium text-gray-800", focusRing)}>Keyboard</summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="font-medium text-gray-800">1, 2, 3</dt>
          <dd>Intro, Middle, Leaving</dd>
          <dt className="font-medium text-gray-800">→ or Space</dt>
          <dd>The big blue button</dd>
          <dt className="font-medium text-gray-800">←</dt>
          <dd>One part back</dd>
          <dt className="font-medium text-gray-800">↑ ↓</dt>
          <dd>Candidate before or after</dd>
          <dt className="font-medium text-gray-800">P</dt>
          <dd>Pause or play</dd>
        </dl>
      </details>
      <Button variant="ghost" size="sm" className="-ml-2 mt-2 text-gray-600" onClick={() => setRestarting(true)}>
        <RotateCcw /> Reset the show
      </Button>
      <ConfirmDialog
        open={restarting}
        onOpenChange={setRestarting}
        title="Reset the show?"
        description="Goes to the first program and starts the logo, videos and candidates from the beginning. Do this after rehearsing. Your agenda and videos are kept."
        confirmLabel="Reset"
        onConfirm={() => {
          clearPlaces();
          updateAgenda((a) => command(goTo({ ...a, slides: {} }, a.items[0].id), "reset"));
        }}
      />
    </Panel>
  );
}

/** Who the top candidates are, and what the admin has to do before they appear */
function TopNote({ known }: { known: boolean }) {
  const room = useEventRoom();
  const men = room?.maleForSecondRound;
  const women = room?.femaleForSecondRound;
  return (
    <p className={cn("mt-2 text-xs leading-relaxed", known ? "text-gray-600" : "text-amber-800")}>
      {room ? `The top ${men} KS and top ${women} QS from the student votes, as set for this event. ` : ""}
      {!known && "They fill in by themselves when you move the event to Second preview in Overview. Until then the agenda stays up."}
    </p>
  );
}

/** One of the three parts of a program: press it and the big screen shows it */
function Part({ n, name, shows, on, onClick, children }: { n: number; name: string; shows: string; on: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <div className={cn("border-b border-gray-300 last:border-b-0", on && "bg-candidate-male-50/60")}>
      <button
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className={cn("flex w-full items-center gap-3 px-3 py-3 text-left", focusRing, "focus-visible:ring-inset focus-visible:ring-offset-0", !on && "hover:bg-gray-50")}
      >
        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold", on ? "bg-candidate-male-600 text-white" : "bg-gray-200 text-gray-800")}>{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-gray-900">{name}</span>
          <span className="block text-xs leading-relaxed text-gray-600">{shows}</span>
        </span>
        {on && <span className="shrink-0 rounded-full bg-candidate-male-600 px-2 py-0.5 text-xs font-semibold text-white">On screen</span>}
      </button>
      {children && <div className="px-3 pb-3">{children}</div>}
    </div>
  );
}

function VideosPanel({ agenda }: { agenda: Agenda }) {
  const { videos } = agenda;
  const acts = agenda.items.filter(isAct);
  return (
    <Panel title="How to Vote video" description="It plays from the laptop that shows it, never from the internet. The agenda pauses it; the next song carries on from there.">
      <p className="mb-3 rounded-md bg-candidate-male-50 px-3 py-2 text-xs leading-relaxed text-gray-800">
        Is the projector on another laptop? Open the big screen page on it and it asks for the video. Below is only for a big screen on this laptop.
      </p>
      {videos.length > 0 && (
        <ul className="mb-3 space-y-3">
          {videos.map((v) => (
            <li key={v.id} className="flex items-center gap-3">
              <VideoPreview video={v} />
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto h-9 w-9 shrink-0 text-gray-500 hover:text-red-700"
                aria-label={`Remove ${v.name}`}
                onClick={() => {
                  updateAgenda((a) => ({ ...a, videos: a.videos.filter((x) => x.id !== v.id) }));
                  deleteVideo(v.id).catch(() => {});
                }}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <PickVideo label={videos.length ? "Add another video" : "Choose video from this laptop"} onPicked={(v) => updateAgenda((a) => ({ ...a, videos: [...a.videos, v] }))} />
      {videos.length === 0 && <p className="mt-2 text-xs text-gray-600">Until you choose one, the animated logo stays up.</p>}
      <fieldset className="mt-4">
        <legend className={fieldLabel}>All songs and dances show</legend>
        <Choices
          value={acts.length && acts.every((i) => i.middle === acts[0].middle) ? acts[0].middle : ("" as Middle)}
          options={[
            ["video", MIDDLE.video.label],
            ["logo", MIDDLE.logo.label],
          ]}
          onChange={(middle) => updateAgenda((a) => withItems(a, a.items.map((i) => (isAct(i) ? { ...i, middle } : i))))}
        />
        <p className="mt-1.5 text-xs text-gray-600">You can change it for one program at any time.</p>
      </fieldset>
      <div className="mt-4 space-y-3 text-sm text-gray-700">
        <label className="flex items-center justify-between gap-2">
          Seconds of logo before each video
          <NumberInput value={agenda.logoSeconds} max={600} onChange={(n) => updateAgenda((a) => ({ ...a, logoSeconds: n }))} />
        </label>
        {(["top", "bottom"] as const).map((edge) => (
          <label key={edge} className="grid grid-cols-[6rem_1fr_2.75rem] items-center gap-2">
            Cut off {edge}
            <input
              type="range"
              min={0}
              max={MAX_CROP}
              value={agenda.videoCrop[edge]}
              onChange={(e) => {
                const n = Number(e.target.value);
                updateAgenda((a) => ({ ...a, videoCrop: { ...a.videoCrop, [edge]: n } }));
              }}
              className="h-8 w-full accent-candidate-male-600"
            />
            <span className="text-right text-xs tabular-nums text-gray-600">{agenda.videoCrop[edge]}%</span>
          </label>
        ))}
        <label className="flex items-center justify-between gap-2">
          Play the video&apos;s sound
          <Switch checked={agenda.sound} onCheckedChange={(sound) => updateAgenda((a) => ({ ...a, sound }))} />
        </label>
      </div>
    </Panel>
  );
}

function LookPanel({ agenda }: { agenda: Agenda }) {
  return (
    <Panel title="Look of the big screen" description="Changes on every screen straight away. In a bright room, try the light and high-contrast ones first.">
      <ThemePicker
        theme={agenda.theme}
        picture={agenda.picture}
        onTheme={(theme) => updateAgenda((a) => ({ ...a, theme }))}
        onPicture={(picture) => updateAgenda((a) => ({ ...a, picture }))}
      />
    </Panel>
  );
}

function NumbersPanel({ data }: { data: Data }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setNumber = useMutation(api.candidates.setNumber);
  const numberTheRest = useMutation(api.candidates.numberTheRest);
  const roomId = useRoomId();
  const list = data?.list ?? [];
  const missing = list.filter((c) => c.number === undefined).length;
  const codes = list.map(codeOf).filter(Boolean);
  const clash = codes.find((c, i) => codes.indexOf(c) !== i);
  const run = async (work: Promise<unknown>) => {
    setBusy(true);
    setError(null);
    await work.catch((e) => setError(serverMessage(e)));
    setBusy(false);
  };
  return (
    <Panel
      title="KS and QS numbers"
      description={!data ? "Loading…" : missing === 0 ? "Every candidate has a number." : `${missing} of ${list.length} candidates have no number yet. They are shown with just their name.`}
      action={
        <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Done" : "Edit"}
        </Button>
      }
      bodyClassName={cn("space-y-3", !open && !clash && !error && "hidden")}
    >
      {error && <ErrorNote>{error}</ErrorNote>}
      {clash && <ErrorNote>Two candidates are {clash}.</ErrorNote>}
      {open && missing > 0 && (
        <div>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(numberTheRest({ room: roomId }))}>
            {busy ? <Loader2 className="animate-spin" /> : <ListOrdered />} Number the rest in order
          </Button>
          <p className="mt-1.5 text-xs text-gray-600">Uses the order they were added to the website.</p>
        </div>
      )}
      {open && (
        <ul className="space-y-2">
          {[...list]
            .sort((a, b) => (a.gender === b.gender ? a.place - b.place : a.gender === "male" ? -1 : 1))
            .map((c) => (
              <li key={c._id}>
                <NumberField candidate={c} onSave={(number) => run(setNumber({ id: c._id as Id<"candidates">, number }))} />
              </li>
            ))}
        </ul>
      )}
    </Panel>
  );
}

/** One candidate's number; saved when leaving the field or pressing Enter. Empty takes it away. */
function NumberField({ candidate: c, onSave }: { candidate: AgendaCandidate; onSave: (n: number | null) => Promise<void> }) {
  const [text, setText] = useState<string | null>(null);
  const saved = c.number === undefined ? "" : String(c.number);
  const save = async () => {
    if (text !== null && text.trim() !== saved) {
      const n = Number(text);
      await onSave(text.trim() === "" ? null : n);
    }
    setText(null);
  };
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="w-6 shrink-0 font-semibold text-gray-700">{c.gender === "male" ? "KS" : "QS"}</span>
      <Input
        type="number"
        inputMode="numeric"
        min={1}
        max={999}
        placeholder="–"
        value={text ?? saved}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => void save()}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="h-9 w-20 shrink-0"
      />
      <span className="min-w-0 truncate text-gray-900">{c.name}</span>
    </label>
  );
}

function Row({
  agenda,
  item,
  at,
  open,
  onToggle,
  onRemove,
  data,
}: {
  agenda: Agenda;
  item: Item;
  at: number;
  open: boolean;
  onToggle: () => void;
  onRemove?: () => void;
  data: Data;
}) {
  const nowAt = indexOfNow(agenda);
  const isNow = at === nowAt;
  const { icon: Icon, short } = MIDDLE[item.middle];
  const count = peopleOf(item, data).length;
  const empty = item.middle === "candidates" && data && count === 0;

  return (
    <li aria-current={isNow ? "step" : undefined} className={cn("scroll-my-24", isNow && "bg-candidate-male-50/70")}>
      <div className="flex items-center gap-2 pr-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className={cn("flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left focus-visible:ring-inset sm:px-4", focusRing, "focus-visible:ring-offset-0")}
        >
          <span className={cn("w-6 shrink-0 text-right text-sm tabular-nums", isNow ? "font-semibold text-candidate-male-700" : "text-gray-500")}>{at + 1}</span>
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate font-medium leading-relaxed", at < nowAt ? "text-gray-500" : "text-gray-900")}>
              {nameOf(item)}
              {isNow && <span className="ml-2 text-xs font-semibold text-candidate-male-700">Now</span>}
            </span>
            {item.by && <span className="block truncate text-xs leading-relaxed text-gray-600">{item.by}</span>}
          </span>
          <span
            className={cn(
              "hidden shrink-0 items-center gap-1.5 text-xs sm:inline-flex",
              empty ? "text-amber-800" : item.middle === "candidates" ? "font-medium text-candidate-male-700" : "text-gray-600"
            )}
          >
            {empty ? <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> : <Icon className="h-3.5 w-3.5" aria-hidden />}
            {item.middle === "candidates" ? `${GROUP[item.group]} (${count})` : short}
          </span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-gray-400 transition-transform", open && "rotate-180")} aria-hidden />
        </button>
        {!isNow && (
          <Button variant="outline" size="sm" onClick={() => updateAgenda((a) => goTo(a, item.id))}>
            Go here
          </Button>
        )}
      </div>

      {open && (
        <div className="space-y-4 border-t border-gray-200 bg-white px-4 py-4 sm:pl-[3.25rem]">
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={fieldLabel}>Title</span>
              <Input value={item.title} maxLength={120} onChange={(e) => change(item.id, { title: e.target.value })} />
            </label>
            <label>
              <span className={fieldLabel}>Performed by</span>
              <Input value={item.by} placeholder="Optional" maxLength={200} onChange={(e) => change(item.id, { by: e.target.value })} />
            </label>
          </div>
          <fieldset>
            <legend className={fieldLabel}>Show in the middle</legend>
            <Choices value={item.middle} options={Object.entries(MIDDLE).map(([v, m]) => [v as Middle, m.label])} onChange={(middle) => change(item.id, { middle, video: undefined })} />
          </fieldset>
          {item.middle === "candidates" && <WhoField item={item} data={data} />}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              Place in the agenda
              <select
                value={at}
                onChange={(e) => updateAgenda((a) => moveItem(a, item.id, Number(e.target.value)))}
                className={cn("h-9 rounded-md border border-gray-300 bg-white px-2 tabular-nums", focusRing)}
              >
                {agenda.items.map((_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
            {onRemove && (
              <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50 hover:text-red-800" onClick={onRemove}>
                <Trash2 /> Remove program
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function Choices<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={cn(
            "h-9 rounded-md border px-3 text-sm font-medium",
            focusRing,
            v === value ? "border-candidate-male-600 bg-candidate-male-50 text-candidate-male-800" : "border-gray-300 bg-white text-gray-700 hover:border-candidate-male-300"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function VideoPreview({ video }: { video: VideoRef }) {
  const url = useVideoUrl(video.id);
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-3">
        {url && <video src={url} muted preload="metadata" onError={() => setBroken(url)} className="h-12 w-20 shrink-0 rounded bg-black object-contain" />}
        <p className="min-w-0 truncate text-sm text-gray-800">{video.name}</p>
      </div>
      {url === null && <ErrorNote className="mt-2">This video is no longer in the browser. Remove it and choose it again.</ErrorNote>}
      {url && broken === url && <ErrorNote className="mt-2">This browser can&apos;t play that file. Use an MP4 (H.264) video.</ErrorNote>}
    </div>
  );
}

function PickVideo({ label, onPicked }: { label: string; onPicked: (v: VideoRef) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      onPicked({ id: await putVideo(file), name: file.name });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <Film />}
        {busy ? "Saving the video…" : label}
      </Button>
      <input
        ref={input}
        type="file"
        accept="video/*"
        className="hidden"
        aria-label="Choose a video file"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && <ErrorNote className="mt-2">This video couldn&apos;t be stored in the browser. Check that the laptop has enough free space, then try again.</ErrorNote>}
    </div>
  );
}

function NumberInput({ value, min = 0, max, onChange }: { value: number; min?: number; max: number; onChange: (n: number) => void }) {
  // Lets the field be empty while typing; only real numbers are kept
  const [text, setText] = useState<string | null>(null);
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text ?? value}
      onChange={(e) => {
        setText(e.target.value);
        const n = Math.floor(Number(e.target.value));
        if (e.target.value !== "" && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => setText(null)}
      className="h-9 w-20 shrink-0"
    />
  );
}

function WhoField({ item, data }: { item: Item; data: Data }) {
  if (!data) return <SkeletonRows rows={2} />;
  const toggle = (c: AgendaCandidate) =>
    change(item.id, { picked: item.picked.includes(c._id) ? item.picked.filter((x) => x !== c._id) : [...item.picked, c._id] });
  const everyone = peopleOf({ ...item, group: "all" }, data);
  return (
    <div>
      <span className={fieldLabel}>Who is shown</span>
      <Choices value={item.group} options={Object.entries(GROUP) as [Group, string][]} onChange={(group) => change(item.id, { group })} />
      {item.group === "finalists" && <TopNote known={data.finalists.length > 0} />}
      {item.group === "picked" && (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-6">
          {everyone.map((c) => {
            const n = item.picked.indexOf(c._id);
            return (
              <button
                key={c._id}
                type="button"
                aria-pressed={n >= 0}
                onClick={() => toggle(c)}
                className={cn("relative overflow-hidden rounded-lg border bg-white text-left", focusRing, n >= 0 ? "border-candidate-male-600 ring-1 ring-candidate-male-600" : "border-gray-200")}
              >
                <Photo src={c.profileImage} name={c.name} compact sizes="128px" className={cn("aspect-square w-full", n < 0 && "opacity-60")} />
                {n >= 0 && (
                  <span className="absolute left-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-candidate-male-600 px-1.5 text-xs font-semibold tabular-nums text-white">
                    {n + 1}
                  </span>
                )}
                <span className="block truncate px-2 py-1.5 text-xs text-gray-800">
                  {[codeOf(c), c.name].filter(Boolean).join(" · ")}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <label className="mt-4 flex items-center gap-2 text-sm text-gray-700">
        Seconds for each candidate
        <NumberInput value={item.seconds} max={600} onChange={(seconds) => change(item.id, { seconds })} />
        <span className="text-xs text-gray-600">0 = by hand</span>
      </label>
    </div>
  );
}

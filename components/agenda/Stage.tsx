"use client";

import { Component, type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { type Agenda, LOGO_ONLY, type Picture as PictureLook, type PlayPlace, type VideoRef, readPlace, savePlace, useVideoUrl } from "@/lib/agenda";
import { cn } from "@/lib/utils";
import css from "./stage.module.css";

/** The round university seal; the file has a clear margin, which the circle crops */
export function Seal({ className, shine }: { className?: string; shine?: boolean }) {
  return (
    <span className={cn("relative block aspect-square overflow-hidden rounded-full bg-white", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.webp" alt="" className="absolute left-1/2 top-1/2 w-[124%] max-w-none -translate-x-1/2 -translate-y-1/2" />
      {shine && <span className={css.shine} />}
    </span>
  );
}

// Fixed, not random, so every reload looks the same: left %, size vw, seconds, delay, drift vw, strength
const SPARKS = [
  [4, 0.5, 21, 0, 5, 0.5], [11, 0.9, 29, 12, -4, 0.28], [18, 0.4, 18, 6, 6, 0.6], [24, 1.3, 34, 20, 3, 0.18], [31, 0.5, 23, 15, -6, 0.5],
  [38, 0.7, 27, 3, 4, 0.35], [45, 0.4, 19, 10, -3, 0.6], [52, 1.1, 32, 25, 5, 0.2], [58, 0.5, 22, 8, -5, 0.5], [64, 0.8, 28, 18, 6, 0.3],
  [70, 0.4, 20, 2, -4, 0.6], [77, 1.4, 36, 14, 3, 0.16], [83, 0.6, 24, 22, -6, 0.45], [89, 0.9, 30, 5, 4, 0.28], [95, 0.4, 19, 16, -5, 0.6],
] as const;

/** The living background behind everything. Classic: drifting light, rising sparks and the seal. The other themes: a solid colour with a moving edge. */
export function Backdrop({ mark }: { mark: boolean }) {
  return (
    <>
      <Ground mark={mark} />
    </>
  );
}

/**
 * The CSS filter for photos and videos. The curve (an SVG filter with the same id)
 * darkens or lightens the middle tones and keeps black black and white white.
 */
export function pictureFilter(p: PictureLook, id: string): string | undefined {
  const parts = [p.dark !== 0 && `url(#${id})`, p.contrast !== 100 && `contrast(${p.contrast / 100})`, p.colour !== 100 && `saturate(${p.colour / 100})`].filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}

export function PictureCurve({ dark, id }: { dark: number; id: string }) {
  // 0 → 1 (no change), 5 → 2.2, 10 → 5
  const exponent = 1.175 ** dark;
  return (
    <svg aria-hidden className="absolute h-0 w-0">
      <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
        <feComponentTransfer>
          <feFuncR type="gamma" exponent={exponent} />
          <feFuncG type="gamma" exponent={exponent} />
          <feFuncB type="gamma" exponent={exponent} />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}

function Ground({ mark, intro }: { mark?: boolean; intro?: boolean }) {
  return (
    <div className={css.themed}>
      <div aria-hidden className={cn("absolute inset-0 overflow-hidden", css.ground, intro && css.intro)}>
        <span className={cn(css.light, css.one)} />
        <span className={cn(css.light, css.two)} />
        <span className={cn(css.light, css.three)} />
        <div className={cn("absolute -right-[7vw] top-1/2 w-[46vw] -translate-y-1/2 transition-opacity duration-1000", css.markBox, mark ? "opacity-[0.16]" : "opacity-0")}>
          <Seal className={cn("w-full", css.mark)} />
        </div>
        {SPARKS.map(([left, size, seconds, delay, x, o], i) => (
          <span
            key={left}
            // Beside the logo, clear of the words
            data-side={left < 15 || left > 85 ? "ab"[i % 2] : undefined}
            className={css.spark}
            style={
              {
                left: `${left}%`,
                width: `${size}vw`,
                height: `${size}vw`,
                animationDuration: `${seconds}s`,
                animationDelay: `-${delay}s`,
                "--x": `${x}vw`,
                "--o": o,
              } as CSSProperties
            }
          />
        ))}
        <div className={css.strip}>
          <span className={css.glide} />
          <span className={css.glide} />
        </div>
      </div>
    </div>
  );
}

/** The university seal, large and calm, with the event's name small below it */
export function LogoIntro({ title, hold, show }: { title: string; hold: boolean; show: boolean }) {
  return (
    <div className={cn("absolute inset-0 transition-opacity duration-1000", !show && "opacity-0", hold && css.hold)}>
      <Ground intro />
      <div className={cn("absolute inset-0 flex flex-col items-center justify-center text-center", css.themed)}>
        <div className={cn("relative w-[calc(34*var(--u))]", css.seal)}>
          <span className="absolute inset-0">
            <span className={css.wave} />
            <span className={css.wave} />
          </span>
          <Seal shine className="w-full shadow-[0_1.2vw_5vw_rgb(0_0_40/0.35)]" />
        </div>
        {title && <p className={cn("mt-[calc(3.6*var(--u))] max-w-[84vw] text-balance leading-[1.8]", css.after, css.introTitle)}>{title}</p>}
      </div>
    </div>
  );
}

/** What the middle of a song is doing right now, for the status line */
export type ShowStatus =
  | { kind: "logo" | "noVideo" }
  | { kind: "opening" | "unreadable" | "retrying"; name: string }
  | { kind: "soon"; name: string; left: number }
  | { kind: "video"; name: string; time: number; length: number };
export type StatusRef = { current: (() => ShowStatus) | null };

/**
 * The middle of songs and dances: the animated logo, then the video, then round
 * again (with several videos, the next one each time). It is one long programme:
 * the agenda interrupts it, and it carries on from the same moment afterwards,
 * also in the next song and after a reload.
 *
 * The logo is also the safety net. With no video, a missing or unplayable file,
 * or one that freezes, it simply stays up; "Logo again" gives the video another try.
 */
export function Programme({ id, videos, agenda, active, onFailed, status }: { id: string; videos: VideoRef[]; agenda: Agenda; active: boolean; onFailed?: (failed: boolean) => void; status?: StatusRef }) {
  const [first] = useState(() => readPlace(id));
  const [stage, setStage] = useState(first.stage);
  const [index, setIndex] = useState(first.index);
  const [cycle, setCycle] = useState(0); // restarts the logo's animation each time round
  const [broken, setBroken] = useState<string[]>([]);
  const place = useRef<PlayPlace>(first);
  const el = useRef<HTMLVideoElement>(null);
  const unreadable = useRef(new Set<string>()); // files this browser can't play at all
  const logoSince = useRef(0);
  const starts = useRef(0); // counts "start over", so an older logo timer can't undo it
  const isRun = (n: number) => starts.current === n;
  const run = active && agenda.playing;

  // From `index` on, the first video that plays
  const order = videos.map((_, i) => videos[(index + i) % videos.length]);
  const video = order.find((v) => !broken.includes(v.id));
  const url = useVideoUrl(video?.id);
  const ready = Boolean(video && url);
  const showVideo = stage === "video" && ready;

  const save = (patch: Partial<PlayPlace>) => {
    place.current = { ...place.current, ...patch };
    savePlace(id, place.current);
  };
  const markBroken = () => video && setBroken((b) => (b.includes(video.id) ? b : [...b, video.id]));

  // The stored file is gone (browser data cleared)
  useEffect(() => {
    if (url === null) markBroken();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // Tell the control page when the logo is standing in for a video
  const failed = active && videos.length > 0 && !video;
  useEffect(() => {
    onFailed?.(failed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);

  // The logo's time only counts while it's on show
  const seconds = agenda.logoSeconds;
  useEffect(() => {
    if (!run || showVideo) return;
    const since = Date.now();
    logoSince.current = since;
    const before = place.current.elapsed;
    const mine = starts.current;
    const timer = ready
      ? setTimeout(() => {
          save({ stage: "video" });
          setStage("video");
        }, Math.max(0, seconds * 1000 - before))
      : undefined;
    return () => {
      clearTimeout(timer);
      if (isRun(mine)) save({ elapsed: before + Date.now() - since });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, showVideo, ready, seconds, cycle]);

  useEffect(() => {
    const v = el.current;
    if (!v || !url) return;
    if (run && showVideo) {
      v.play().catch((e: DOMException) => {
        if (e.name === "AbortError") return; // paused or changed meanwhile
        // Not allowed to play with sound: better silent than not at all
        v.muted = true;
        v.play().catch((again: DOMException) => again.name !== "AbortError" && markBroken());
      });
    } else {
      v.pause();
      // Not before the file is open: it would read 0 and lose the place after a reload
      if (showVideo && v.readyState >= 1) save({ time: v.currentTime });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, showVideo, url, cycle]);

  // The browser pauses a video while its window is covered or in the background.
  // That's no fault of the video: start it again as soon as it can be seen.
  useEffect(() => {
    if (!run || !showVideo) return;
    const again = () => document.visibilityState === "visible" && el.current?.paused && void el.current.play().catch(() => {});
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    let last = -1;
    let still = 0;
    const timer = setInterval(() => {
      const v = el.current;
      if (!v || document.visibilityState !== "visible") return void (still = 0);
      still = v.currentTime === last ? still + 1 : 0;
      last = v.currentTime;
      // Not moving: nudge it, and only after a good while call it frozen
      if (still > 0 && still % 3 === 0) void v.play().catch(() => {});
      if (still >= 15) markBroken();
    }, 1000);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, showVideo, url, cycle]);

  // A video that stopped gets another try by itself; a file this browser can't read doesn't
  useEffect(() => {
    if (!broken.some((b) => !unreadable.current.has(b))) return;
    const timer = setTimeout(() => setBroken((all) => all.filter((b) => unreadable.current.has(b))), 8000);
    return () => clearTimeout(timer);
  }, [broken]);

  // What to say in the status line at the bottom of the big screen
  useEffect(() => {
    if (!active || !status) return;
    const mine = (): ShowStatus => {
      if (videos.length === 0) return { kind: id === LOGO_ONLY ? "logo" : "noVideo" };
      if (!video) return { kind: videos.every((v) => unreadable.current.has(v.id)) ? "unreadable" : "retrying", name: videos[0].name };
      if (!ready) return { kind: "opening", name: video.name };
      const v = el.current;
      if (showVideo) return { kind: "video", name: video.name, time: v?.currentTime ?? 0, length: v && Number.isFinite(v.duration) ? v.duration : 0 };
      const used = place.current.elapsed + (run ? Date.now() - logoSince.current : 0);
      return { kind: "soon", name: video.name, left: Math.max(0, Math.ceil(seconds - used / 1000)) };
    };
    status.current = mine;
    return () => {
      if (status.current === mine) status.current = null;
    };
  });

  const startOver = (nextIndex: number) => {
    starts.current++;
    save({ stage: "logo", elapsed: 0, index: nextIndex, time: 0 });
    if (el.current) el.current.currentTime = 0;
    setIndex(nextIndex);
    setStage("logo");
    setCycle((c) => c + 1);
  };
  const nextVideo = () => startOver(videos.length ? (index + Math.max(0, order.indexOf(video!)) + 1) % videos.length : 0);

  // Start over / skip, from the control page
  const { n, type } = agenda.command;
  const done = useRef(n);
  useEffect(() => {
    if (done.current === n) return;
    done.current = n;
    if (type === "reset") startOver(0);
    else if (!active) return;
    else if (type === "restart") {
      unreadable.current.clear();
      setBroken([]);
      startOver(index);
    }
    else if (showVideo) nextVideo();
    else if (ready) {
      save({ stage: "video" });
      setStage("video");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  return (
    <div className={cn("absolute inset-0 z-10 transition-opacity duration-700", !active && "invisible opacity-0")} aria-hidden={!active}>
      <LogoIntro key={cycle} title={agenda.title} hold={!run} show={!showVideo} />
      {url && (
        <video
          ref={el}
          key={url}
          src={url}
          preload="auto"
          // Cuts the edges off first, then the rest is fitted to the screen
          style={agenda.videoCrop > 0 ? ({ objectViewBox: `inset(${agenda.videoCrop}% 0%)` } as CSSProperties) : undefined}
          playsInline
          muted={!agenda.sound}
          onLoadedMetadata={(e) => {
            // Back to where this video stopped, also after a reload
            const p = place.current;
            if (p.video === video?.id && p.time > 0 && p.time < e.currentTarget.duration - 0.5) e.currentTarget.currentTime = p.time;
            else save({ video: video?.id, time: 0 });
          }}
          onTimeUpdate={(e) => {
            if (run && showVideo && Math.abs(e.currentTarget.currentTime - place.current.time) > 1) save({ time: e.currentTarget.currentTime });
          }}
          onError={(e) => {
            const code = e.currentTarget.error?.code;
            if (video && (code === MediaError.MEDIA_ERR_DECODE || code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED)) unreadable.current.add(video.id);
            markBroken();
          }}
          onEnded={nextVideo}
          className={cn("absolute inset-0 h-full w-full bg-black object-contain transition-opacity duration-1000", css.boost, !showVideo && "opacity-0")}
        />
      )}
    </div>
  );
}

/** Whatever goes wrong while drawing the big screen, the audience sees the logo. It tries again every few seconds. */
export class LogoOnError extends Component<{ title: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  timer?: ReturnType<typeof setTimeout>;
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.setState({ failed: false }), 4000);
  }
  componentWillUnmount() {
    clearTimeout(this.timer);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="fixed inset-0 z-[1000] overflow-hidden bg-candidate-male-900 text-white [--u:1vw] portrait:[--u:2.1vw]">
        <LogoIntro title={this.props.title} hold={false} show />
      </div>
    );
  }
}

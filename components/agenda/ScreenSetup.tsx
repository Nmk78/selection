"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Film, Loader2, Maximize } from "lucide-react";
import { type VideoRef, putVideo, readMyVideo, setMyVideo } from "@/lib/agenda";
import { cn } from "@/lib/utils";

const HIDE_AFTER = 5000;
// Asked once per visit: a reload in the middle of the show must not cover the screen
const ASKED = "pu_agenda_asked";

const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-candidate-male-500 focus-visible:ring-offset-2 disabled:opacity-60";
const solid = "bg-candidate-male-700 text-white hover:bg-candidate-male-800";
const outline = "border border-gray-400 bg-white text-gray-900 hover:bg-gray-50";

/**
 * For a laptop that isn't the admin's, usually the one on the projector. On arrival
 * it asks for the How to Vote video, which plays from this laptop and never from the
 * internet; the admin decides when it shows. Later a small bar with the same choices
 * comes up while the mouse moves. Phones only watch and see none of this.
 */
export default function ScreenSetup({
  waiting,
  ready,
  total,
  open,
  onOpen,
  onFullScreen,
}: {
  /** The admin has no agenda yet */
  waiting: boolean;
  ready: number;
  total: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  onFullScreen: () => void;
}) {
  const t = useTranslations("agenda");
  const input = useRef<HTMLInputElement>(null);
  const [laptop, setLaptop] = useState(false);
  const [asking, setAsking] = useState(false);
  const [video, setVideo] = useState<VideoRef | null>(null);
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const stay = useRef(false);
  stay.current = asking || state === "busy";

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    setLaptop(true);
    setVideo(readMyVideo());
    const first = sessionStorage.getItem(ASKED) === null;
    setAsking(first);
    stay.current = first;
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      onOpen(true);
      clearTimeout(timer);
      timer = setTimeout(function hide() {
        if (stay.current) timer = setTimeout(hide, HIDE_AFTER);
        else onOpen(false);
      }, HIDE_AFTER);
    };
    if (first) wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [onOpen]);

  const pick = async (file?: File) => {
    if (!file) return;
    setState("busy");
    try {
      const chosen = { id: await putVideo(file), name: file.name };
      setMyVideo(chosen);
      setVideo(chosen);
      setState("");
    } catch {
      setState("failed");
    }
  };
  const start = () => {
    sessionStorage.setItem(ASKED, "1");
    setAsking(false);
    onOpen(false);
    if (!document.fullscreenElement) onFullScreen();
  };

  if (!laptop || !open) return null;
  const chooser = (primary: boolean) => (
    <button type="button" disabled={state === "busy"} onClick={() => input.current?.click()} className={cn(button, primary ? solid : outline)}>
      {state === "busy" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Film className="h-4 w-4" aria-hidden />}
      {state === "busy" ? t("savingVideo") : video ? t("changeVideo") : t("chooseVideo")}
    </button>
  );
  const photos = total > 0 ? t("photos", { ready, total }) : null;

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="video/*"
        className="hidden"
        aria-label={t("chooseVideo")}
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {asking ? (
        <div className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-gray-950/80 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="ask-video" className="w-full max-w-lg rounded-2xl bg-white p-7 text-gray-900">
            <h2 id="ask-video" className="text-xl font-semibold leading-relaxed">
              {t("askTitle")}
            </h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-gray-700">{t("askBody")}</p>
            {video && (
              <p className="mt-4 flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2.5 text-sm font-medium text-green-900">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 truncate leading-relaxed">{video.name}</span>
              </p>
            )}
            {state === "failed" && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-800">
                {t("videoFailed")}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2.5">
              {video && (
                <button type="button" onClick={start} disabled={state === "busy"} className={cn(button, solid)}>
                  <Maximize className="h-4 w-4" aria-hidden /> {t("startFull")}
                </button>
              )}
              {chooser(!video)}
              {!video && (
                <button type="button" onClick={start} disabled={state === "busy"} className={cn(button, outline)}>
                  {t("withoutVideo")}
                </button>
              )}
            </div>
            {(photos || waiting) && (
              <p className="mt-5 border-t border-gray-200 pt-3 text-sm leading-relaxed text-gray-600">{[waiting && t("waiting"), photos].filter(Boolean).join(" · ")}</p>
            )}
          </div>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-5 z-30 flex justify-center px-4">
          <div className="flex max-w-full flex-wrap items-center gap-3 rounded-xl border border-gray-300 bg-white p-3 text-sm text-gray-900 shadow-lg">
            <button type="button" onClick={onFullScreen} className={cn(button, solid)}>
              <Maximize className="h-4 w-4" aria-hidden /> {t("fullScreen")}
            </button>
            {chooser(false)}
            <span className="max-w-[24rem] truncate leading-relaxed">
              {[state === "failed" ? t("videoFailed") : waiting ? t("waiting") : (video?.name ?? t("noVideo")), photos].filter(Boolean).join(" · ")}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

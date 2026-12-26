"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { Download, FileText, Loader2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { focusRing } from "./shared";

// QR code for the public site: preview, PNG, SVG and an A4 poster PDF.
// Everything is made in the browser; the link is the only thing encoded.

const LOGO_SRC = "/logo/android-chrome-512x512.png";

type Preset = { id: string; label: string; path: string };
const PRESETS: Preset[] = [
  { id: "home", label: "Home", path: "" },
  { id: "check", label: "Check key", path: "/my/check" },
  { id: "results", label: "Results", path: "/my/results" },
];

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function SiteQrCard() {
  const faculties = useQuery(api.faculties.list) ?? [];
  const presets: Preset[] = [...PRESETS, ...faculties.map((f) => ({ id: f.slug, label: f.short, path: `/my/f/${f.slug}` }))];
  const [origin, setOrigin] = useState("");
  const [url, setUrl] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasWrap = useRef<HTMLDivElement>(null);
  const svgWrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    setUrl(window.location.origin);
    // The logo as a data URL, so the downloaded SVG and PNG carry it inside
    fetch(LOGO_SRC)
      .then((r) => r.blob())
      .then(
        (b) =>
          new Promise<string>((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result));
            fr.readAsDataURL(b);
          })
      )
      .then(setLogo)
      .catch(() => setLogo(null));
  }, []);

  const value = url.trim();
  const valid = useMemo(() => {
    try {
      const u = new URL(value);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, [value]);
  const isLocal = /\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/.test(value);
  const slug = useMemo(() => {
    try {
      const u = new URL(value);
      return `${u.hostname}${u.pathname}`.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "site";
    } catch {
      return "site";
    }
  }, [value]);

  const image = logo ? { src: logo, height: 36, width: 36, excavate: true } : undefined;

  const pngDataUrl = () => canvasWrap.current?.querySelector("canvas")?.toDataURL("image/png") ?? null;

  const savePng = () => {
    const data = pngDataUrl();
    if (data) download(data, `qr-${slug}.png`);
  };

  const saveSvg = () => {
    const svg = svgWrap.current?.querySelector("svg");
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
    download(url, `qr-${slug}.svg`);
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  const savePoster = async () => {
    const data = pngDataUrl();
    if (!data) return;
    setBusy(true);
    try {
      const [{ buildQrPoster }, { imageToJpeg }] = await Promise.all([
        import("@/lib/qrPosterPdf"),
        import("@/lib/imageToJpeg"),
      ]);
      const qrJpg = await imageToJpeg(data, 1200, 1);
      const bytes = await buildQrPoster({ qrJpg, url: value });
      const href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      download(href, `qr-poster-${slug}.pdf`);
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch (err) {
      console.error("QR poster failed", err);
      toast({ title: "Couldn't make the poster", description: "Try again, or download the PNG instead.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-candidate-male-50 text-candidate-male-700">
          <QrCode className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-gray-900">Site QR code</h3>
          <p className="mt-0.5 text-sm text-gray-600">
            For posters and slides, so students can open the site with their phone camera.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-5 sm:grid-cols-[1fr_auto] sm:items-start">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Page to link to">
            {presets.map((p) => {
              const href = `${origin}${p.path}`;
              const on = value === href;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setUrl(href)}
                  aria-pressed={on}
                  className={cn(
                    "min-h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors sm:min-h-9",
                    focusRing,
                    on
                      ? "border-candidate-male-300 bg-candidate-male-50 text-candidate-male-800"
                      : "border-gray-200 text-gray-700 hover:border-gray-300 hover:text-gray-900"
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="site-qr-url" className="text-sm font-medium text-gray-700">
              Link
            </label>
            <Input
              id="site-qr-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              className="h-11 font-code text-sm"
              aria-invalid={!valid}
              aria-describedby="site-qr-help"
            />
            <p id="site-qr-help" className={cn("text-xs", !valid || isLocal ? "text-amber-700" : "text-gray-500")}>
              {!valid
                ? "Enter a full link starting with https://"
                : isLocal
                  ? "This is a local address that phones can't open. Open the admin on the live site to get its link."
                  : "Phones opening Home are sent to their language automatically."}
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap">
            <Button onClick={savePoster} disabled={!valid || busy} className="h-11 sm:h-9">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              A4 poster (PDF)
            </Button>
            <Button variant="outline" onClick={savePng} disabled={!valid} className="h-11 sm:h-9">
              <Download className="h-4 w-4" />
              PNG
            </Button>
            <Button variant="outline" onClick={saveSvg} disabled={!valid} className="h-11 sm:h-9">
              <Download className="h-4 w-4" />
              SVG
            </Button>
          </div>
        </div>

        <div className="mx-auto rounded-xl border border-gray-200 bg-white p-3 sm:mx-0" ref={svgWrap}>
          {valid ? (
            <QRCodeSVG
              value={value}
              size={176}
              level="H"
              marginSize={2}
              fgColor="#0b1f4d"
              imageSettings={image}
              title={`QR code for ${value}`}
            />
          ) : (
            <div className="grid h-[176px] w-[176px] place-items-center text-center text-xs text-gray-400">
              No valid link
            </div>
          )}
        </div>
      </div>

      {/* High-resolution copy for the PNG and the poster */}
      <div ref={canvasWrap} className="hidden" aria-hidden>
        {valid && (
          <QRCodeCanvas
            value={value}
            size={1200}
            level="H"
            marginSize={2}
            fgColor="#0b1f4d"
            imageSettings={logo ? { src: logo, height: 240, width: 240, excavate: true } : undefined}
          />
        )}
      </div>
    </section>
  );
}

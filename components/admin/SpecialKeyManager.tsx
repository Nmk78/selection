"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { useLocale } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Copy, Eye, EyeOff, Key, Loader2, Printer, QrCode } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useRoomId } from "@/lib/event";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useAskPasscode } from "./Passcode";
import { EmptyHint, ErrorNote, Panel, SkeletonRows, serverMessage } from "./shared";
import { useJudgeCodes } from "./useAdminCounts";

/** Link a judge scans: opens the judge page with the code filled in (?j=). */
function useJudgeLink() {
  const locale = useLocale();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return (code: string) => `${origin}/${locale}/judge?j=${encodeURIComponent(code)}`;
}

async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast({ title: "Copied", description: `${what} copied to the clipboard.` });
    return true;
  } catch {
    toast({ title: "Couldn't copy", description: "Copy it by hand instead.", variant: "destructive" });
    return false;
  }
}

// Judge codes ("special keys") for the live event. Each code has a QR card the
// organiser can hand to a judge, who scans it instead of typing the code.
export default function SpecialKeyManager({
  eventTitle,
}: {
  eventTitle?: string;
}) {
  const [specialKey, setSpecialKey] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [qrFor, setQrFor] = useState<string | null>(null);
  // Hidden by default in case the screen is on a projector. Copy, QR and the
  // printed cards still use the real codes.
  const [codesVisible, setCodesVisible] = useState(false);

  const { loading, codes, error: loadError } = useJudgeCodes();
  const roomId = useRoomId();
  const addSpecialKey = useMutation(api.secretKeys.addSpecialKey);
  const linkFor = useJudgeLink();
  const ask = useAskPasscode();

  // Empty field: the server makes a random 5-character code. A typed code
  // must be 3 to 5 characters.
  const addJudgeKey = async () => {
    setError(null);
    const value = specialKey.replace(/\s+/g, "").toLowerCase();
    if (value && (value.length < 3 || value.length > 5)) {
      setError("A typed judge code must be 3 to 5 characters. Leave the field empty to get a random one.");
      return;
    }
    if (value && codes.includes(value)) {
      setError("This judge code has already been added.");
      return;
    }
    setAdding(true);
    try {
      const added = await addSpecialKey({ room: roomId, ...(value && { specialSecretKey: value }) });
      setSpecialKey("");
      toast({ title: "Judge code added", description: codesVisible ? added?.specialSecretKey : "Show codes to see it." });
    } catch (err) {
      setError(serverMessage(err, "Couldn't add the judge code."));
    } finally {
      setAdding(false);
    }
  };

  const copyCode = async (code: string) => {
    if (await copyText(code, "Judge code")) {
      setCopied(code);
      setTimeout(() => setCopied(null), 2000);
    }
  };

  return (
    <Panel
      title="Judge codes"
      description="One code per judge. Judges rate each finalist 1–10 in three categories with it, once."
      action={
        <JudgeCardsPrintBtn codes={codes} eventTitle={eventTitle} linkFor={linkFor} disabled={loading || codes.length === 0} />
      }
    >
      <div className="space-y-5">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            addJudgeKey();
          }}
        >
          <label htmlFor="judgeCode" className="text-sm font-medium text-gray-900">
            Add a judge code
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1 sm:max-w-xs">
              <Key className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="judgeCode"
                value={specialKey}
                onChange={(e) => setSpecialKey(e.target.value)}
                placeholder="Leave empty for a random code"
                className="h-11 w-full border-gray-200 pl-9 font-code tracking-wider sm:h-10"
                disabled={loading || adding}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
            <Button type="submit" variant="outline" className="h-11 sm:h-10" disabled={loading || adding}>
              {adding && <Loader2 className="h-4 w-4 animate-spin" />}
              {adding ? "Adding…" : "Add code"}
            </Button>
          </div>
          <p className="text-xs text-gray-500">
            Add code makes a random 5-character code. To use your own, type 3 to 5 characters; codes are saved in lower case.
          </p>
          {error && <ErrorNote>{error}</ErrorNote>}
        </form>

        {loadError ? (
          <ErrorNote>{loadError}</ErrorNote>
        ) : loading ? (
          <SkeletonRows rows={3} />
        ) : codes.length === 0 ? (
          <EmptyHint
            title="No judge codes yet"
            description="Add one code per judge above. Then print judge cards with a QR each."
          />
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-gray-500">
                {codes.length} {codes.length === 1 ? "code" : "codes"}
                {!codesVisible && " · hidden"}
              </p>
              <Button
                variant="outline"
                className="h-11 sm:h-9"
                onClick={() => (codesVisible ? setCodesVisible(false) : ask("the judge codes", () => setCodesVisible(true)))}
                aria-pressed={codesVisible}
              >
                {codesVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {codesVisible ? "Hide codes" : "Show codes"}
              </Button>
            </div>
            <ul className="divide-y divide-gray-100 rounded-md border border-gray-200">
              {codes.map((code, i) => {
                // Screen readers and tooltips don't read out a hidden code either
                const name = codesVisible ? code : `judge code ${i + 1}`;
                return (
                  <li key={code} className="flex min-w-0 items-center gap-1 py-1 pl-3 pr-1">
                    {codesVisible ? (
                      <code className="min-w-0 flex-1 break-all font-code text-base tracking-wider text-gray-900">{code}</code>
                    ) : (
                      <span
                        className="min-w-0 flex-1 font-code text-base tracking-wider text-gray-400"
                        aria-label={`Judge code ${i + 1}, hidden`}
                      >
                        •••••
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      className="h-11 shrink-0 px-3 text-candidate-male-700 hover:bg-candidate-male-50 hover:text-candidate-male-800 sm:h-9"
                      onClick={() => (codesVisible ? setQrFor(code) : ask("this judge's QR", () => setQrFor(code)))}
                      aria-label={`Show QR for ${name}`}
                    >
                      <QrCode className="h-4 w-4" />
                      QR
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => (codesVisible ? void copyCode(code) : ask("this judge code", () => void copyCode(code)))}
                      className="h-11 w-11 shrink-0 text-gray-500 hover:bg-candidate-male-50 hover:text-candidate-male-700 sm:h-9 sm:w-9"
                      aria-label={`Copy ${name}`}
                    >
                      {copied === code ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <Dialog open={!!qrFor} onOpenChange={(o) => !o && setQrFor(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] rounded-lg sm:max-w-sm">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base font-semibold text-gray-900">Judge QR</DialogTitle>
            <DialogDescription>The judge scans this to open the judge page with their code filled in.</DialogDescription>
          </DialogHeader>
          {qrFor && (
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-lg border border-candidate-male-200 bg-white p-3">
                <QRCodeSVG value={linkFor(qrFor)} size={240} level="M" marginSize={0} />
              </div>
              <p className="break-all text-center font-code text-2xl font-semibold tracking-wider text-gray-900">{qrFor}</p>
              <p className="w-full break-all text-center text-xs text-gray-500">{linkFor(qrFor)}</p>
              <Button variant="outline" className="h-11 w-full sm:h-10" onClick={() => copyText(linkFor(qrFor), "Judge link")}>
                <Copy className="h-4 w-4" />
                Copy link
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

/**
 * Print one card per judge code: QR, code, event title, "Scan to start
 * judging". Same approach as SecretKeyPrintBtn: preview in a dialog, then copy
 * the preview into a new window and print it.
 */
function JudgeCardsPrintBtn({
  codes,
  eventTitle,
  linkFor,
  disabled,
}: {
  codes: string[];
  eventTitle?: string;
  linkFor: (code: string) => string;
  disabled?: boolean;
}) {
  const ask = useAskPasscode();
  const [open, setOpen] = useState(false);
  const printContentRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    if (!printContentRef.current) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast({
        title: "Couldn't open the print window",
        description: "Allow pop-ups for this site and try again.",
        variant: "destructive",
      });
      return;
    }
    const printContent = printContentRef.current.innerHTML;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Judge cards - Print</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=block" rel="stylesheet">
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              padding: 16px;
              background: #fff;
              color: #000;
            }
            .cards {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 12px;
            }
            .card {
              border: 1.5px dashed #000;
              padding: 18px 14px;
              text-align: center;
              page-break-inside: avoid;
              break-inside: avoid;
              display: flex;
              flex-direction: column;
              align-items: center;
              gap: 10px;
            }
            .card svg { width: 170px; height: 170px; }
            .code {
              /* Atkinson Hyperlegible keeps look-alike characters distinct on paper */
              font-family: 'Atkinson Hyperlegible', Verdana, sans-serif;
              font-size: 24px;
              font-weight: 700;
              letter-spacing: 1px;
              word-break: break-all;
            }
            .title { font-size: 13px; font-weight: 600; }
            .hint { font-size: 12px; }
            @page { margin: 1cm; }
          </style>
        </head>
        <body>
          <div class="cards">${printContent}</div>
          <script>
            window.onload = function() {
              // Wait for the code font so the printout doesn't fall back to Arial
              var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
              var timeout = new Promise(function (resolve) { setTimeout(resolve, 3000); });
              Promise.race([fontsReady, timeout]).then(function () { window.print(); });
              window.onafterprint = function() { window.close(); };
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <>
      <Button variant="outline" className="h-11 sm:h-9" disabled={disabled} onClick={() => ask("the judge cards", () => setOpen(true))}>
        <Printer className="h-4 w-4" />
        Print judge cards
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-[calc(100vw-2rem)] flex-col rounded-lg sm:max-w-3xl">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base font-semibold text-gray-900">Judge cards</DialogTitle>
            <DialogDescription>
              {codes.length} {codes.length === 1 ? "card" : "cards"}, several to a page. Cut along the dashed lines.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div ref={printContentRef} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {codes.map((code) => (
                <div
                  key={code}
                  className="card flex flex-col items-center gap-2.5 border border-dashed border-gray-900 bg-white p-4 text-center text-black"
                >
                  <QRCodeSVG value={linkFor(code)} size={170} level="M" marginSize={0} />
                  <span className="code break-all font-code text-2xl font-bold tracking-wider">{code}</span>
                  {eventTitle && <span className="title text-sm font-semibold">{eventTitle}</span>}
                  <span className="hint text-xs">Scan to start judging</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-end border-t border-gray-200 pt-4">
            <Button onClick={handlePrint} disabled={codes.length === 0} className="h-11 w-full sm:h-10 sm:w-auto">
              <Printer className="h-4 w-4" />
              Print
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

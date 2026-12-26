"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Loader2, Printer } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRoomArg } from "@/lib/event";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAskPasscode } from "./Passcode";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";

/** Prints `batch`, or without one every key of the event (the server allows only the owner) */
export default function SecretKeyPrintBtn({ batch }: { batch?: string[] }) {
  const arg = useRoomArg();
  const response = useQuery(api.secretKeys.getAll, batch ? "skip" : arg);

  // Derive codes from response
  const codes = useMemo(() => {
    if (batch) return batch;
    if (response?.success && response.data) {
      return response.data;
    }
    return [];
  }, [response, batch]);

  const ask = useAskPasscode();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // The last sheet made, kept until the next one replaces it
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  // Builds an A4 print-and-cut PDF in the browser (lib/keySheetPdf.ts) and
  // opens the print dialog for it. Nothing is sent anywhere.
  const handlePrint = async () => {
    if (codes.length === 0) return;
    setBusy(true);
    try {
      const [{ buildKeySheet }, { imageToJpeg }] = await Promise.all([
        import("@/lib/keySheetPdf"),
        import("@/lib/imageToJpeg"),
      ]);
      const logo = await imageToJpeg("/logo/android-chrome-512x512.png", 256);
      const bytes = await buildKeySheet(codes, logo);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));

      // A link to the PDF stays in the dialog, so the admin can always open it
      // with a real tap (phones and Safari block pop-ups opened after awaits)
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(url);
      setBusy(false);

      // Desktop Chrome, Edge and Firefox print a PDF from a hidden frame.
      // Phones and Safari don't (they print nothing or the page itself).
      const ua = navigator.userAgent;
      const isPhone = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/i.test(ua);
      if (isPhone || isSafari) {
        toast({ title: "Key sheet ready", description: "Tap Open PDF, then print it from there at 100% (actual size)." });
        return;
      }
      document.getElementById("key-sheet-print")?.remove();
      const frame = document.createElement("iframe");
      frame.id = "key-sheet-print";
      frame.title = "Key sheet";
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
      frame.src = url;
      frame.onload = () => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } catch {
          toast({ title: "Couldn't open the print dialog", description: "Use Open PDF and print from there." });
        }
      };
      document.body.appendChild(frame);
    } catch (err) {
      console.error("Key sheet failed", err);
      setBusy(false);
      toast({ title: "Couldn't make the key sheet", description: "Try again. If it keeps failing, reload the page.", variant: "destructive" });
    }
  };

  // Show loading state while fetching data
  if (!batch && response === undefined) {
    return (
      <div className="flex items-center gap-2">
        <Skeleton className="h-10 w-28 rounded-md bg-gray-100" />
      </div>
    );
  }

  // Show error state if query failed
  if (response && !response.success) {
    return (
      <div className="flex items-center gap-2 text-sm text-red-600">
        <span>{response.message || "Couldn't load keys."}</span>
      </div>
    );
  }

  const hasCodes = codes.length > 0;

  return (
    <div className="flex items-center gap-3">
      <Button
            className="h-11 sm:h-9"
            onClick={() => ask("the voter keys", () => setOpen(true))}
            disabled={!hasCodes}
            title={hasCodes ? "Print voter keys" : "No keys to print yet"}
          >
            <Printer className="h-4 w-4" />
            Print {codes.length} {codes.length === 1 ? "key" : "keys"}
          </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-[calc(100vw-2rem)] flex-col rounded-lg sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-gray-900">Secret Keys</DialogTitle>
            <DialogDescription>
              {codes.length} {codes.length === 1 ? "key" : "keys"} on A4, 1 × 0.5 inch each, ready to cut. Print at 100% (actual size).
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto min-h-0">
            {hasCodes ? (
              <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5"
              >
                {codes.map((code) => (
                  <div
                    key={code}
                    className="rounded-md border border-gray-200 bg-white p-3 text-center sm:p-4"
                  >
                    <span className="break-all font-code text-lg font-semibold tracking-wider text-gray-900">
                      {code}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-gray-500">
                <p>No secret keys available to print.</p>
              </div>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:items-center sm:justify-end">
            {pdfUrl && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-gray-200 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:h-9"
              >
                <ExternalLink className="h-4 w-4" />
                Open PDF
              </a>
            )}
            <Button
              onClick={handlePrint}
              disabled={!hasCodes || busy}
              className="h-11 w-full sm:h-9 sm:w-auto"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              {busy ? "Preparing…" : "Print"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
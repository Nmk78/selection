import { jsPDF } from "jspdf";

// An A4 poster with the site's QR code, for notice boards and the event hall.
// Text is English only: the built-in PDF fonts have no Burmese glyphs.

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const CM = 72 / 2.54;

const BLUE: [number, number, number] = [29, 78, 216];
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];

export async function buildQrPoster({
  qrJpg,
  url,
  title = "PU Selection",
  line = "Scan to see the candidates and vote",
}: {
  qrJpg: ArrayBuffer | Uint8Array;
  url: string;
  title?: string;
  line?: string;
}): Promise<ArrayBuffer> {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  doc.setProperties({ title: `${title} QR code` });

  const center = (text: string, size: number, y: number, style: "bold" | "normal", color: [number, number, number]) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(text, PAGE_W / 2, y, { align: "center" });
  };

  // Brand bar across the top
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, PAGE_W, 0.6 * CM, "F");

  center(title, 44, 6 * CM, "bold", BLUE);
  center(line, 18, 7.2 * CM, "normal", INK);

  // 13 cm square QR, centred
  const side = 13 * CM;
  const qrTop = 8.6 * CM;
  doc.addImage(new Uint8Array(qrJpg), "JPEG", (PAGE_W - side) / 2, qrTop, side, side, "qr", "NONE");

  // The address, shrunk to fit if it's long
  const display = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  doc.setFont("helvetica", "bold");
  let size = 20;
  while (size > 9 && doc.getStringUnitWidth(display) * size > PAGE_W - 4 * CM) size -= 1;
  center(display, size, qrTop + side + 1.4 * CM, "bold", INK);
  center("Open your phone camera and point it at the code.", 12, qrTop + side + 2.3 * CM, "normal", MUTED);

  return doc.output("arraybuffer");
}

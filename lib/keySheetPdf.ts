import { GState, jsPDF } from "jspdf";

// A print-and-cut sheet of voter keys on A4.
//
// - Each key sits in a 1 × 0.5 inch box with a thin cut line round it.
// - Boxes are at least 0.2 cm apart; the grid fits as many as the page allows,
//   then spreads the spare room evenly (up to 0.4 cm) and centres the grid.
// - Behind everything, the university logo (0.4 inch wide, half opacity)
//   repeats along 45° lines as a watermark, so a key is hard to copy by hand.
//
// Uses jsPDF: pdf-lib broke in the browser bundle (its font data is inflated
// with a pako copy the bundler mixes up).

const PT_PER_IN = 72;
const PT_PER_CM = 72 / 2.54;

const PAGE_W = 595.28; // A4, in points
const PAGE_H = 841.89;
const MARGIN = 1 * PT_PER_CM; // most printers can't print the outer ~5 mm
const NOTE_ROOM = 14; // the page note under the grid

const BOX_W = 1 * PT_PER_IN;
const BOX_H = 0.5 * PT_PER_IN;
const MIN_GAP = 0.2 * PT_PER_CM;
const MAX_GAP = 0.4 * PT_PER_CM;

const LOGO = 0.4 * PT_PER_IN;
const LOGO_OPACITY = 0.5;
const LOGO_ALONG = 0.6 * PT_PER_IN; // logo to logo along a 45° line
// Line to line. Keep both steps above 0.57 in (the turned logo's diagonal) so
// one logo's white JPEG corners never cover the next.
const LOGO_ACROSS = 0.72 * PT_PER_IN;

const INK: [number, number, number] = [10, 41, 107]; // deep brand blue
const CUT: [number, number, number] = [140, 158, 184];
const NOTE: [number, number, number] = [115, 128, 148];

export type KeySheetLayout = { cols: number; rows: number; perPage: number; gap: number };

/** How many boxes fit, and the gap between them (same both ways, for clean cuts) */
export function keySheetLayout(): KeySheetLayout {
  const usableW = PAGE_W - 2 * MARGIN;
  const usableH = PAGE_H - 2 * MARGIN - NOTE_ROOM;
  const cols = Math.floor((usableW + MIN_GAP) / (BOX_W + MIN_GAP));
  const rows = Math.floor((usableH + MIN_GAP) / (BOX_H + MIN_GAP));
  const gapX = cols > 1 ? (usableW - cols * BOX_W) / (cols - 1) : MAX_GAP;
  const gapY = rows > 1 ? (usableH - rows * BOX_H) / (rows - 1) : MAX_GAP;
  const gap = Math.min(gapX, gapY, MAX_GAP);
  return { cols, rows, perPage: cols * rows, gap };
}

function drawWatermark(doc: jsPDF) {
  const c = Math.SQRT1_2;
  const reach = PAGE_W + PAGE_H;
  doc.setGState(new GState({ opacity: LOGO_OPACITY }));
  for (let v = -reach; v <= reach; v += LOGO_ACROSS) {
    for (let u = -reach; u <= reach; u += LOGO_ALONG) {
      // u runs along the 45° line, v across it (page coordinates, y down)
      const cx = (u - v) * c;
      const cy = (u + v) * c;
      if (cx < -LOGO || cx > PAGE_W + LOGO || cy < -LOGO || cy > PAGE_H + LOGO) continue;
      // jsPDF turns the image round its bottom-left corner (counter-clockwise).
      // For 45°, the centre then sits LOGO·√½ straight above that corner.
      const cornerX = cx;
      const cornerY = cy + LOGO * c; // y grows downwards
      doc.addImage("logo", "JPEG", cornerX, cornerY - LOGO, LOGO, LOGO, "logo", "NONE", 45);
    }
  }
  doc.setGState(new GState({ opacity: 1 }));
}

/**
 * Build the sheet. `logoJpg` is the logo as JPEG bytes on white (see
 * lib/imageToJpeg.ts): the watermark is drawn first, so the white never shows.
 * Returns the PDF file's bytes.
 */
export async function buildKeySheet(keys: string[], logoJpg: ArrayBuffer | Uint8Array, title = "PU Selection"): Promise<ArrayBuffer> {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  doc.setProperties({ title: `${title} voter keys`, creator: title });
  // Register the logo once; later uses refer to it by its alias
  doc.addImage(new Uint8Array(logoJpg), "JPEG", -1000, -1000, 1, 1, "logo", "NONE");

  const { cols, rows, perPage, gap } = keySheetLayout();
  const gridW = cols * BOX_W + (cols - 1) * gap;
  const gridH = rows * BOX_H + (rows - 1) * gap;
  const left = (PAGE_W - gridW) / 2;
  const top = MARGIN + (PAGE_H - 2 * MARGIN - NOTE_ROOM - gridH) / 2;

  // One size for every key: the largest at which the widest key still fits
  const clean = keys.map((k) => k.trim()).filter(Boolean);
  const spacing = 1.2;
  doc.setFont("helvetica", "bold");
  const widthAt = (key: string, size: number) => doc.getStringUnitWidth(key) * size + spacing * (key.length - 1);
  let size = 20;
  while (size > 6 && clean.some((k) => widthAt(k, size) > BOX_W - 10)) size -= 0.5;
  const capH = size * 0.716; // Helvetica cap height

  const pages = Math.max(1, Math.ceil(clean.length / perPage));
  for (let p = 0; p < pages; p++) {
    if (p > 0) doc.addPage("a4");
    drawWatermark(doc);

    doc.setDrawColor(...CUT);
    doc.setLineWidth(0.6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(...INK);

    clean.slice(p * perPage, (p + 1) * perPage).forEach((key, i) => {
      const x = left + (i % cols) * (BOX_W + gap);
      const y = top + Math.floor(i / cols) * (BOX_H + gap);
      doc.rect(x, y, BOX_W, BOX_H, "S");
      // Baseline so the capitals sit in the middle of the box
      const baseline = y + (BOX_H + capH) / 2;
      let cx = x + (BOX_W - widthAt(key, size)) / 2;
      for (const ch of key) {
        doc.text(ch, cx, baseline);
        cx += doc.getStringUnitWidth(ch) * size + spacing;
      }
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...NOTE);
    doc.text(
      `${title} voter keys  ·  page ${p + 1} of ${pages}  ·  ${clean.length} keys  ·  cut along the grey lines`,
      left,
      PAGE_H - MARGIN + 6
    );
  }

  return doc.output("arraybuffer");
}

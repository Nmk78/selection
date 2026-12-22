// Shrinks a photo in the browser before it is uploaded, so visitors on phones
// download about 150-400 KB per photo instead of a multi-megabyte original.
// Re-encoding also drops the EXIF data (camera, GPS location).
// Any failure returns the original file, so an upload never breaks because of this.

export const MAX_SIDE = 1600; // px, longest side
export const QUALITY = 0.8;
// Below this, a photo that needs no resizing is uploaded as it is
const SMALL_ENOUGH = 500 * 1024;
const RESIZABLE = ["image/jpeg", "image/png", "image/webp"]; // not GIF (animation), not HEIC (most browsers can't decode it)

/** Width and height that fit inside `max` on the longest side, never upscaled. */
export function fitWithin(width: number, height: number, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      // "from-image" applies the EXIF rotation, so phone photos stay upright
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      /* fall back to <img> below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function shrinkImage(file: File): Promise<File> {
  if (typeof document === "undefined" || !RESIZABLE.includes(file.type)) return file;
  try {
    const img = await decode(file);
    const { width, height } = fitWithin(img.width, img.height);
    const resized = width < img.width || height < img.height;
    if (!resized && file.size <= SMALL_ENOUGH) {
      img.close();
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      img.close();
      return file;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.source, 0, 0, width, height);
    img.close();

    // WebP where the browser can encode it (Safari can't and returns PNG), else JPEG
    let blob = await toBlob(canvas, "image/webp");
    if (!blob || blob.type !== "image/webp") {
      // JPEG has no transparency: put a white background under the photo
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
      blob = await toBlob(canvas, "image/jpeg");
    }
    if (!blob || blob.size >= file.size) return file;

    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const name = file.name.replace(/\.[^./]+$/, "") + "." + ext;
    return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
  } catch {
    return file;
  }
}

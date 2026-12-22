"use client";

// pdf-lib's PNG reader fails in the browser bundle ("invalid distance too far
// back"), but JPEGs go in untouched. So images for PDFs are turned into JPEGs
// on a white background here first. Fine for us: the watermark sits behind
// everything on a white page, and the QR code is black on white anyway.
export async function imageToJpeg(src: string, size: number, quality = 0.92): Promise<ArrayBuffer> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, size, size);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("No JPEG");
  return blob.arrayBuffer();
}

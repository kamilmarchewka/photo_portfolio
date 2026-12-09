"use client";

import exifr from "exifr";
import { VARIANT_LONG_EDGES } from "./images";

export type Variant = { width: number; height: number; blob: Blob };
export type Prepared = {
  ext: "webp" | "jpg";
  width: number;
  height: number;
  variants: Variant[];
  year: string;
  camera: string;
  lens: string;
};

function toBlob(canvas: HTMLCanvasElement, type: string, q: number) {
  return new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
}

/**
 * Resizes in the browser to a few WebP sizes (JPEG where WebP encoding is unsupported).
 * Re-encoding drops all EXIF data, including GPS location.
 */
export async function preparePhoto(file: File): Promise<Prepared> {
  const meta = await exifr
    .parse(file, ["Make", "Model", "LensModel", "DateTimeOriginal"])
    .catch(() => null);

  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const long = Math.max(bmp.width, bmp.height);
  const edges: number[] = VARIANT_LONG_EDGES.filter((e) => e < long);
  if (edges.length < VARIANT_LONG_EDGES.length) edges.push(Math.min(long, VARIANT_LONG_EDGES.at(-1)!));

  // Browsers without WebP encoding (older Safari) return PNG: fall back to JPEG for all sizes.
  let ext: "webp" | "jpg" = "webp";
  const variants: Variant[] = [];
  for (const edge of [...new Set(edges)]) {
    const scale = edge / long;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    let blob: Blob | null = null;
    if (ext === "webp") {
      blob = await toBlob(c, "image/webp", 0.86);
      if (blob?.type !== "image/webp") {
        ext = "jpg";
        blob = null;
      }
    }
    blob ??= await toBlob(c, "image/jpeg", 0.88);
    if (!blob) throw new Error("Nie udało się przetworzyć zdjęcia.");
    variants.push({ width: c.width, height: c.height, blob });
  }
  bmp.close();
  // Only the first variant can switch the format, so all share one extension.
  const largest = variants.at(-1)!;
  return { ext, width: largest.width, height: largest.height, variants, ...describe(meta) };
}

function describe(meta: unknown) {
  const m = (meta ?? {}) as Record<string, unknown>;
  const make = typeof m.Make === "string" ? m.Make.trim() : "";
  const model = typeof m.Model === "string" ? m.Model.trim() : "";
  const camera = model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(" ");
  const date = m.DateTimeOriginal instanceof Date ? m.DateTimeOriginal : null;
  return {
    camera,
    lens: typeof m.LensModel === "string" ? m.LensModel.trim() : "",
    year: date ? String(date.getFullYear()) : "",
  };
}

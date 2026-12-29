import { createUpload, finalizeUpload } from "@/app/admin/actions";
import type { Placement } from "@/db/schema";
import { preparePhoto } from "./client-resize";

export type UploadStatus = "czekam" | "przetwarzam" | "wysyłam" | "gotowe" | "błąd";
export type UploadJob = { status: UploadStatus; error?: string };
/** Chosen once for all the files; an empty year means the year from the photo's own data. */
export type UploadSettings = { placement: Placement; sessionId: string | null; year: string };

/** Names given by cameras and phones (DSC_0412, IMG_20250101, PXL_…) are not titles. */
const CAMERA_NAME = /^_*(dsc|dscf|dscn|img|_?mg|pxl|p|dji|sam|cimg|gopr|gx|wp|screenshot)[a-z]?[-_ ]?\d{3,}/i;

export function titleFrom(fileName: string) {
  const name = fileName.replace(/\.[^.]+$/, "").trim();
  return CAMERA_NAME.test(name) || /^[\d\W_]+$/.test(name) ? "" : name.slice(0, 200);
}

/** Resizes one file in the browser, sends it to R2 and saves it. */
async function uploadPhoto(file: File, settings: UploadSettings, onStatus: (s: UploadStatus) => void) {
  onStatus("przetwarzam");
  const prep = await preparePhoto(file);
  onStatus("wysyłam");
  const { id, uploads } = await createUpload({
    ext: prep.ext,
    variants: prep.variants.map((v) => ({ width: v.width, size: v.blob.size })),
  });
  await Promise.all(
    uploads.map(async (u) => {
      const v = prep.variants.find((x) => x.width === u.width)!;
      const res = await fetch(u.url, { method: "PUT", body: v.blob, headers: { "Content-Type": u.contentType } });
      if (!res.ok) throw new Error(`Wysyłanie nie powiodło się (${res.status}).`);
    }),
  );
  const res = await finalizeUpload({
    id,
    ext: prep.ext,
    widths: prep.variants.map((v) => v.width),
    width: prep.width,
    height: prep.height,
    title: titleFrom(file.name),
    year: settings.year.trim() || prep.year,
    camera: prep.camera.slice(0, 200),
    lens: prep.lens.slice(0, 200),
    placement: settings.placement,
    sessionId: settings.sessionId,
  });
  if ("error" in res) throw new Error(res.error);
  onStatus("gotowe");
}

/** Uploads files one by one and reports the state of each (by its index). */
export async function uploadAll(
  files: File[],
  settings: UploadSettings,
  onChange: (index: number, job: UploadJob) => void,
) {
  let failed = 0;
  for (const [k, file] of files.entries()) {
    try {
      await uploadPhoto(file, settings, (status) => onChange(k, { status }));
    } catch (e) {
      failed++;
      onChange(k, { status: "błąd", error: e instanceof Error ? e.message : String(e) });
    }
  }
  return failed;
}

/** Shared by server and client: builds public image URLs. */
export type ImageRef = { id: string; widths: number[]; ext: string };

const base = () => (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/$/, "");

export function imageUrl(img: ImageRef, width: number) {
  return `${base()}/photos/${img.id}/${width}.${img.ext}`;
}

export function srcSet(img: ImageRef) {
  return img.widths.map((w) => `${imageUrl(img, w)} ${w}w`).join(", ");
}

export function largest(img: ImageRef) {
  return imageUrl(img, img.widths[img.widths.length - 1]);
}

/** Long-edge sizes generated in the browser on upload. */
export const VARIANT_LONG_EDGES = [800, 1600, 2560] as const;
export const MAX_VARIANT_BYTES = 15 * 1024 * 1024;
export const HERO_SLOTS = 9;

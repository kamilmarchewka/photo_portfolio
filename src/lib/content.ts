import "server-only";
import { asc, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { photos, settings, type Photo } from "@/db/schema";

export type SiteSettings = {
  name: string;
  tagline: string;
  email: string;
  instagram: string;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  name: "Twoje imię",
  tagline: "Fotografia · wybrane kadry",
  email: "twoj@email.pl",
  instagram: "",
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof SiteSettings)[];

export async function getSiteSettings(): Promise<SiteSettings> {
  const d = getDb();
  if (!d) return DEFAULT_SETTINGS;
  const rows = await d.select().from(settings);
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if ((SETTING_KEYS as string[]).includes(r.key)) out[r.key as keyof SiteSettings] = r.value;
  }
  return out;
}

export type PublicPhoto = Pick<
  Photo,
  "id" | "widths" | "ext" | "width" | "height" | "orientation" | "title" | "year" | "alt"
>;

function toPublic(p: Photo): PublicPhoto {
  const { id, widths, ext, width, height, orientation, title, year, alt } = p;
  return { id, widths, ext, width, height, orientation, title, year, alt };
}

export async function getPublishedPhotos() {
  const d = getDb();
  if (!d) return { hero: [] as PublicPhoto[], gallery: [] as PublicPhoto[] };
  const rows = await d
    .select()
    .from(photos)
    .where(inArray(photos.placement, ["hero", "gallery"]))
    .orderBy(asc(photos.position), asc(photos.createdAt));
  return {
    hero: rows.filter((p) => p.placement === "hero").map(toPublic),
    gallery: rows.filter((p) => p.placement === "gallery").map(toPublic),
  };
}

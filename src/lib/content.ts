import "server-only";
import { asc, inArray, isNotNull, or } from "drizzle-orm";
import { getDb } from "@/db";
import { MIN_SESSION_PHOTOS } from "@/lib/sessions";
import { photos, sessions, settings, type Photo } from "@/db/schema";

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
> & {
  /** Slug of the session this photo opens; null means it opens the lightbox. */
  session: string | null;
};

export type PublicSession = {
  slug: string;
  title: string;
  year: string;
  description: string;
  photos: PublicPhoto[];
};

export type SiteContent = { hero: PublicPhoto[]; gallery: PublicPhoto[]; sessions: PublicSession[] };

function toPublic(p: Photo, session: string | null): PublicPhoto {
  const { id, widths, ext, width, height, orientation, title, year, alt } = p;
  return { id, widths, ext, width, height, orientation, title, year, alt, session };
}

/** Everything the public site shows. A session with fewer than two photos is still a draft. */
export async function getSiteContent(): Promise<SiteContent> {
  const d = getDb();
  if (!d) return { hero: [], gallery: [], sessions: [] };
  const [rows, sessionRows] = await Promise.all([
    d
      .select()
      .from(photos)
      .where(or(inArray(photos.placement, ["hero", "gallery"]), isNotNull(photos.sessionId)))
      .orderBy(asc(photos.position), asc(photos.createdAt)),
    d.select().from(sessions).orderBy(asc(sessions.position), asc(sessions.createdAt)),
  ]);

  const published = sessionRows
    .map((s) => ({
      ...s,
      rows: rows.filter((p) => p.sessionId === s.id).sort((a, b) => a.sessionPosition - b.sessionPosition),
    }))
    .filter((s) => s.rows.length >= MIN_SESSION_PHOTOS);
  const slugs = new Map(published.map((s) => [s.id, s.slug]));
  const pub = (p: Photo) => toPublic(p, (p.sessionId && slugs.get(p.sessionId)) || null);

  return {
    hero: rows.filter((p) => p.placement === "hero").map(pub),
    gallery: rows.filter((p) => p.placement === "gallery").map(pub),
    sessions: published.map((s) => ({
      slug: s.slug,
      title: s.title,
      year: s.year,
      description: s.description,
      photos: s.rows.map(pub),
    })),
  };
}

"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq, max, notInArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { photos, sessions, settings } from "@/db/schema";
import { requireAdmin } from "@/lib/dal";
import { presignPut, objectExists, deleteObjects, photoKey } from "@/lib/r2";
import { HERO_SLOTS, MAX_VARIANT_BYTES } from "@/lib/images";
import { SETTING_KEYS } from "@/lib/content";
import { slugify } from "@/lib/sessions";

const CONTENT_TYPES = { webp: "image/webp", jpg: "image/jpeg" } as const;
const ext = z.enum(["webp", "jpg"]);
const dim = z.number().int().min(1).max(20000);
const short = z.string().trim().max(200);
const uuid = z.string().uuid();

/** Every public page carries the photos and the sessions, so all of them are rebuilt together. */
function refreshSite() {
  revalidatePath("/");
  revalidatePath("/sesja/[slug]", "page");
  revalidatePath("/admin");
  revalidatePath("/admin/sesje");
}

const createSchema = z.object({
  ext,
  variants: z
    .array(z.object({ width: dim, size: z.number().int().min(1).max(MAX_VARIANT_BYTES) }))
    .min(1)
    .max(4),
});

/** Step 1: returns short-lived upload URLs for each resized variant. */
export async function createUpload(input: z.input<typeof createSchema>) {
  await requireAdmin();
  const data = createSchema.parse(input);
  const id = randomUUID();
  const contentType = CONTENT_TYPES[data.ext];
  const uploads = await Promise.all(
    data.variants.map(async (v) => ({
      width: v.width,
      contentType,
      url: await presignPut(photoKey(id, v.width, data.ext), contentType, v.size),
    })),
  );
  return { id, uploads };
}

const finalizeSchema = z.object({
  id: z.string().uuid(),
  ext,
  widths: z.array(dim).min(1).max(4),
  width: dim,
  height: dim,
  title: short,
  year: z.string().trim().max(20),
  camera: short,
  lens: short,
  placement: z.enum(["hero", "gallery", "hidden"]),
  sessionId: uuid.nullable(),
});

/** Step 2: after the browser uploaded the files, store the photo. */
export async function finalizeUpload(input: z.input<typeof finalizeSchema>) {
  await requireAdmin();
  const data = finalizeSchema.parse(input);
  const widths = [...data.widths].sort((a, b) => a - b);
  const present = await Promise.all(widths.map((w) => objectExists(photoKey(data.id, w, data.ext))));
  if (present.includes(false)) throw new Error("Nie wszystkie pliki dotarły do magazynu zdjęć.");

  const d = db();
  const [[last], [lastInSession]] = await Promise.all([
    d
      .select({ m: max(photos.position), n: count() })
      .from(photos)
      .where(eq(photos.placement, data.placement)),
    data.sessionId
      ? d.select({ m: max(photos.sessionPosition) }).from(photos).where(eq(photos.sessionId, data.sessionId))
      : [],
  ]);
  if (data.placement === "hero" && last.n >= HERO_SLOTS) {
    await deleteObjects(widths.map((w) => photoKey(data.id, w, data.ext)));
    return { error: `Na starcie mieści się ${HERO_SLOTS} zdjęć.` };
  }
  await d.insert(photos).values({
    id: data.id,
    ext: data.ext,
    widths,
    width: data.width,
    height: data.height,
    orientation: data.width >= data.height ? "landscape" : "portrait",
    placement: data.placement,
    position: (last.m ?? -1) + 1,
    sessionId: data.sessionId,
    sessionPosition: (lastInSession?.m ?? -1) + 1,
    title: data.title,
    year: data.year,
    camera: data.camera,
    lens: data.lens,
  });
  refreshSite();
  return { ok: true };
}

const layoutSchema = z.array(
  z.object({
    id: z.string().uuid(),
    placement: z.enum(["hero", "gallery", "hidden"]),
    title: short,
    year: z.string().trim().max(20),
    alt: z.string().trim().max(500),
    sessionId: uuid.nullable(),
  }),
).max(2000);

/** Saves order (array order), placement, captions and session links of all photos. */
export async function saveLayout(input: z.input<typeof layoutSchema>) {
  await requireAdmin();
  const items = layoutSchema.parse(input);
  if (items.filter((i) => i.placement === "hero").length > HERO_SLOTS) {
    return { error: `Na starcie mieści się ${HERO_SLOTS} zdjęć.` };
  }
  const d = db();
  const counters = { hero: 0, gallery: 0, hidden: 0 };
  const updates = items.map((i) =>
    d
      .update(photos)
      .set({
        placement: i.placement,
        position: counters[i.placement]++,
        title: i.title,
        year: i.year,
        alt: i.alt,
        sessionId: i.sessionId,
        // A photo that joins a session goes to its end; one that stays keeps its place.
        sessionPosition: i.sessionId
          ? sql`case when ${photos.sessionId} is not distinct from ${i.sessionId}::uuid then ${photos.sessionPosition}
              else (select coalesce(max(p.session_position), -1) + 1 from photos p where p.session_id = ${i.sessionId}::uuid) end`
          : 0,
      })
      .where(eq(photos.id, i.id)),
  );
  if (updates.length) await d.batch(updates as [(typeof updates)[0], ...typeof updates]);
  refreshSite();
  return { ok: true };
}

export async function deletePhoto(id: string) {
  await requireAdmin();
  const pid = z.string().uuid().parse(id);
  const d = db();
  const [p] = await d.select().from(photos).where(eq(photos.id, pid));
  if (!p) return { ok: true };
  await deleteObjects(p.widths.map((w) => photoKey(p.id, w, p.ext)));
  await d.delete(photos).where(eq(photos.id, pid));
  refreshSite();
  return { ok: true };
}

const NO_TITLE = "Podaj tytuł sesji.";

/** Creates an empty session. Its address comes from the title and never changes. */
export async function createSession(input: string) {
  await requireAdmin();
  const title = short.parse(input);
  if (!title) return { error: NO_TITLE };
  const d = db();
  const base = slugify(title);
  const rows = await d.select({ slug: sessions.slug, position: sessions.position }).from(sessions);
  const taken = new Set(rows.map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  const [row] = await d
    .insert(sessions)
    .values({ slug, title, position: Math.max(-1, ...rows.map((r) => r.position)) + 1 })
    .returning({ id: sessions.id, title: sessions.title });
  refreshSite();
  return { session: row };
}

const sessionsSchema = z
  .array(
    z.object({
      id: uuid,
      title: short,
      year: z.string().trim().max(20),
      description: z.string().trim().max(2000),
      photoIds: z.array(uuid).max(500),
    }),
  )
  .min(1)
  .max(500);

/** Saves order (array order), texts and photos of the sessions. */
export async function saveSessions(input: z.input<typeof sessionsSchema>) {
  await requireAdmin();
  const items = sessionsSchema.parse(input);
  if (items.some((s) => !s.title)) return { error: NO_TITLE };
  const d = db();
  const updates = items.flatMap((s, position) => [
    d
      .update(sessions)
      .set({ title: s.title, year: s.year, description: s.description, position })
      .where(eq(sessions.id, s.id)),
    // Photos taken out of the session.
    d
      .update(photos)
      .set({ sessionId: null, sessionPosition: 0 })
      .where(and(eq(photos.sessionId, s.id), s.photoIds.length ? notInArray(photos.id, s.photoIds) : undefined)),
    ...s.photoIds.map((id, k) =>
      d
        .update(photos)
        .set({ sessionPosition: k })
        .where(and(eq(photos.id, id), eq(photos.sessionId, s.id))),
    ),
  ]);
  await d.batch(updates as unknown as [(typeof updates)[0], ...typeof updates]);
  refreshSite();
  return { ok: true };
}

/** Deletes the session only; its photos stay. */
export async function deleteSession(id: string) {
  await requireAdmin();
  await db().delete(sessions).where(eq(sessions.id, uuid.parse(id)));
  refreshSite();
  return { ok: true };
}

const settingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(200),
  email: z.union([z.literal(""), z.string().trim().email().max(200)]),
  instagram: z.union([z.literal(""), z.string().trim().url().max(300)]),
});

export type SettingsState = { ok?: boolean; error?: string } | undefined;

export async function saveSettings(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  await requireAdmin();
  const parsed = settingsSchema.safeParse(
    Object.fromEntries(SETTING_KEYS.map((k) => [k, String(form.get(k) ?? "")])),
  );
  if (!parsed.success) return { error: "Sprawdź pola: e-mail i link do Instagrama muszą być poprawne." };
  const d = db();
  await d
    .insert(settings)
    .values(Object.entries(parsed.data).map(([key, value]) => ({ key, value })))
    .onConflictDoUpdate({ target: settings.key, set: { value: sql`excluded.value` } });
  refreshSite();
  return { ok: true };
}

"use server";

import { randomUUID } from "node:crypto";
import { eq, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { photos, settings } from "@/db/schema";
import { requireAdmin } from "@/lib/dal";
import { presignPut, objectExists, deleteObjects, photoKey } from "@/lib/r2";
import { HERO_SLOTS, MAX_VARIANT_BYTES } from "@/lib/images";
import { SETTING_KEYS } from "@/lib/content";

const CONTENT_TYPES = { webp: "image/webp", jpg: "image/jpeg" } as const;
const ext = z.enum(["webp", "jpg"]);
const dim = z.number().int().min(1).max(20000);
const short = z.string().trim().max(200);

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
});

/** Step 2: after the browser uploaded the files, store the photo. */
export async function finalizeUpload(input: z.input<typeof finalizeSchema>) {
  await requireAdmin();
  const data = finalizeSchema.parse(input);
  const widths = [...data.widths].sort((a, b) => a - b);
  const present = await Promise.all(widths.map((w) => objectExists(photoKey(data.id, w, data.ext))));
  if (present.includes(false)) throw new Error("Nie wszystkie pliki dotarły do magazynu zdjęć.");

  const d = db();
  const [row] = await d
    .select({ m: max(photos.position) })
    .from(photos)
    .where(eq(photos.placement, "gallery"));
  await d.insert(photos).values({
    id: data.id,
    ext: data.ext,
    widths,
    width: data.width,
    height: data.height,
    orientation: data.width >= data.height ? "landscape" : "portrait",
    placement: "gallery",
    position: (row?.m ?? -1) + 1,
    title: data.title,
    year: data.year,
    camera: data.camera,
    lens: data.lens,
  });
  revalidatePath("/");
  revalidatePath("/admin");
  return { ok: true };
}

const layoutSchema = z.array(
  z.object({
    id: z.string().uuid(),
    placement: z.enum(["hero", "gallery", "hidden"]),
    title: short,
    year: z.string().trim().max(20),
    alt: z.string().trim().max(500),
  }),
).max(2000);

/** Saves order (array order), placement and captions of all photos. */
export async function saveLayout(input: z.input<typeof layoutSchema>) {
  await requireAdmin();
  const items = layoutSchema.parse(input);
  if (items.filter((i) => i.placement === "hero").length > HERO_SLOTS) {
    return { error: `Nagłówek mieści maksymalnie ${HERO_SLOTS} zdjęć.` };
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
      })
      .where(eq(photos.id, i.id)),
  );
  if (updates.length) await d.batch(updates as [(typeof updates)[0], ...typeof updates]);
  revalidatePath("/");
  revalidatePath("/admin");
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
  revalidatePath("/");
  revalidatePath("/admin");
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
  revalidatePath("/");
  return { ok: true };
}

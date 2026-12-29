import type { Metadata } from "next";
import { asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { photos, sessions } from "@/db/schema";
import { requireAdmin } from "@/lib/dal";
import { HERO_SLOTS } from "@/lib/images";
import SessionManager from "./SessionManager";

export const metadata: Metadata = { title: "Sesje" };

export default async function AdminSessions() {
  await requireAdmin();
  const d = db();
  const [rows, shots, heroCount] = await Promise.all([
    d.select().from(sessions).orderBy(asc(sessions.position), asc(sessions.createdAt)),
    d
      .select({
        id: photos.id,
        widths: photos.widths,
        ext: photos.ext,
        title: photos.title,
        orientation: photos.orientation,
        placement: photos.placement,
        sessionId: photos.sessionId,
      })
      .from(photos)
      .where(isNotNull(photos.sessionId))
      .orderBy(asc(photos.sessionPosition), asc(photos.createdAt)),
    d.$count(photos, eq(photos.placement, "hero")),
  ]);
  return (
    <SessionManager
      heroFree={HERO_SLOTS - heroCount}
      initial={rows.map(({ id, slug, title, year, description }) => ({
        id,
        slug,
        title,
        year,
        description,
        photos: shots.filter((p) => p.sessionId === id),
      }))}
    />
  );
}

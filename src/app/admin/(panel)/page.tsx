import { asc } from "drizzle-orm";
import { db } from "@/db";
import { photos, sessions } from "@/db/schema";
import { requireAdmin } from "@/lib/dal";
import PhotoManager from "./PhotoManager";

export default async function AdminPhotos() {
  await requireAdmin();
  const d = db();
  const [rows, sessionRows] = await Promise.all([
    d
      .select({
        id: photos.id,
        widths: photos.widths,
        ext: photos.ext,
        orientation: photos.orientation,
        placement: photos.placement,
        title: photos.title,
        year: photos.year,
        alt: photos.alt,
        camera: photos.camera,
        lens: photos.lens,
        sessionId: photos.sessionId,
      })
      .from(photos)
      .orderBy(asc(photos.position), asc(photos.createdAt)),
    d.select({ id: sessions.id, title: sessions.title }).from(sessions).orderBy(asc(sessions.position)),
  ]);
  return <PhotoManager initial={rows} sessions={sessionRows} />;
}

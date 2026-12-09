import { asc } from "drizzle-orm";
import { db } from "@/db";
import { photos } from "@/db/schema";
import { requireAdmin } from "@/lib/dal";
import PhotoManager from "./PhotoManager";

export default async function AdminPhotos() {
  await requireAdmin();
  const rows = await db()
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
    })
    .from(photos)
    .orderBy(asc(photos.position), asc(photos.createdAt));
  return <PhotoManager initial={rows} />;
}

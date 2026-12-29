import { useMemo } from "react";
import type { PublicPhoto, PublicSession } from "@/lib/content";
import { layoutGallery } from "@/lib/gallery-layout";
import { photoCount } from "@/lib/sessions";
import { pad, PhotoLink, type PhotoActions } from "./Photo";

type Props = {
  photos: PublicPhoto[];
  /** Number of the first photo in the captions. */
  firstNumber: number;
  actions: PhotoActions;
  /** Home page: photos may link to these sessions. Left out on a session page. */
  sessions?: PublicSession[];
};

/** The irregular 12-column gallery, shared by the home page and session pages. */
export default function GalleryGrid({ photos, firstNumber, actions, sessions }: Props) {
  const rows = useMemo(
    () => layoutGallery(photos.map((p) => p.orientation), !sessions),
    [photos, sessions],
  );
  return rows.map((row, ri) => (
    <div className="grow" key={ri}>
      {row.map((cell) => {
        const photo = photos[cell.index];
        const n = firstNumber + cell.index;
        const session = sessions?.find((s) => s.slug === photo.session);
        return (
          <figure
            key={photo.id}
            className="gi"
            style={{ gridColumn: `${cell.col} / span ${cell.span}`, marginTop: `${cell.offset}vw` }}
          >
            <div className="rv">
              <div className="zm">
                <PhotoLink
                  photo={photo}
                  label={session ? session.title : `kadr ${pad(n)}${photo.title ? `: ${photo.title}` : ""}`}
                  sizes={`(max-width: 760px) 100vw, ${Math.round((cell.span / 12) * 100)}vw`}
                  actions={actions}
                  link={!!session}
                />
              </div>
            </div>
            <figcaption className="mono pf-cap">
              <span>
                {pad(n)}
                {photo.title ? ` — ${photo.title}` : ""}
              </span>
              {session ? (
                <span className="pf-cap-link">Sesja, {photoCount(session.photos.length)} →</span>
              ) : (
                <span>{photo.year}</span>
              )}
            </figcaption>
          </figure>
        );
      })}
    </div>
  ));
}

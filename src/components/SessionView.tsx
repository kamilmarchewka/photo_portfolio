import type { PublicPhoto, PublicSession } from "@/lib/content";
import { photoCount } from "@/lib/sessions";
import GalleryGrid from "./GalleryGrid";
import { leadSizes, PhotoLink, RawImg, type PhotoActions } from "./Photo";

type Props = {
  session: PublicSession;
  /** All photos of the session, the clicked one first. */
  photos: PublicPhoto[];
  next: PublicSession | null;
  actions: PhotoActions;
};

export default function SessionView({ session, photos, next, actions }: Props) {
  const [lead, ...rest] = photos;
  const cover = next?.photos[0];
  return (
    <>
      <section className={`ses-open ses-${lead.orientation}`}>
        <button
          type="button"
          className="ses-lead"
          data-photo={lead.id}
          aria-label={`Powiększ: ${lead.title || session.title}`}
          onClick={() => actions.openLightbox(lead)}
          onMouseEnter={() => actions.hover("Zobacz")}
          onMouseLeave={() => actions.hover(null)}
        >
          <RawImg photo={lead} sizes={leadSizes(lead)} eager />
        </button>
        <div className="ses-text">
          <h1 className="ses-up">{session.title}</h1>
          <div className="ses-info ses-up">
            <span className="mono">{[session.year, photoCount(photos.length)].filter(Boolean).join(" · ")}</span>
            {session.description && <p>{session.description}</p>}
          </div>
        </div>
      </section>
      <section className="pf-gallery" aria-label={`Zdjęcia z sesji ${session.title}`}>
        <GalleryGrid photos={rest} firstNumber={2} actions={actions} />
      </section>
      {next && cover && (
        <section className={`ses-next ses-next-${cover.orientation}`} aria-label="Następna sesja">
          <div>
            <span className="mono">Następna sesja</span>
            <h2>{next.title}</h2>
          </div>
          <PhotoLink photo={cover} label={next.title} sizes="(max-width: 760px) 100vw, 34vw" actions={actions} link />
        </section>
      )}
    </>
  );
}

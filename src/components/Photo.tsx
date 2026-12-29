import type { PublicPhoto } from "@/lib/content";
import { srcSet, imageUrl } from "@/lib/images";
import { sessionPath } from "@/lib/sessions";

export const pad = (n: number) => String(n).padStart(2, "0");
export const ratio = (p: PublicPhoto) => (p.orientation === "landscape" ? "3 / 2" : "2 / 3");

/** What a view can ask the page to do. */
export type PhotoActions = {
  /** Opens the photo's session page; `from` is the element that grows. */
  openSession: (photo: PublicPhoto, from: HTMLElement) => void;
  openLightbox: (photo: PublicPhoto) => void;
  hover: (label: string | null) => void;
  preload: (photo: PublicPhoto) => void;
};

/** `sizes` of the opening photo on a session page. */
export const leadSizes = (p: PublicPhoto) =>
  p.orientation === "landscape" ? "100vw" : "(max-width: 760px) 100vw, 58vw";

type Props = {
  photo: PublicPhoto;
  label: string;
  sizes: string;
  actions: PhotoActions;
  /** Follow the photo's session link. Off inside the session itself. */
  link: boolean;
  eager?: boolean;
  style?: React.CSSProperties;
};

/** A clickable photo: a link to its session, or a button that opens the lightbox. */
export function PhotoLink({ photo, label, sizes, actions, link, eager, style }: Props) {
  const slug = link ? photo.session : null;
  const common = {
    className: "ph",
    "data-photo": photo.id,
    style,
    onMouseEnter: () => {
      actions.hover(slug ? "Sesja" : "Zobacz");
      if (slug) actions.preload(photo);
    },
    onMouseLeave: () => actions.hover(null),
  };
  const img = <Img photo={photo} sizes={sizes} eager={eager} />;
  if (!slug) {
    return (
      <button type="button" aria-label={`Otwórz ${label}`} onClick={() => actions.openLightbox(photo)} {...common}>
        {img}
      </button>
    );
  }
  return (
    <a
      href={sessionPath(slug)}
      aria-label={`Otwórz sesję: ${label}`}
      draggable={false}
      onClick={(e) => {
        // Let the browser handle "open in a new tab" clicks.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        actions.openSession(photo, e.currentTarget);
      }}
      {...common}
    >
      {img}
    </a>
  );
}

export function Img({ photo, sizes, eager }: { photo: PublicPhoto; sizes: string; eager?: boolean }) {
  return (
    <span className="ph-frame" style={{ aspectRatio: ratio(photo) }}>
      <RawImg photo={photo} sizes={sizes} eager={eager} />
    </span>
  );
}

export function RawImg({ photo, sizes, eager }: { photo: PublicPhoto; sizes: string; eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- images are pre-sized in R2, no image optimization needed
    <img
      src={imageUrl(photo, photo.widths[Math.min(1, photo.widths.length - 1)])}
      srcSet={srcSet(photo)}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={photo.alt || photo.title}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}

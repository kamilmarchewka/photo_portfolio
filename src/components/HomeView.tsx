import type { PublicPhoto, PublicSession, SiteSettings } from "@/lib/content";
import { HERO_LAYOUT, heroWidth } from "@/lib/gallery-layout";
import GalleryGrid from "./GalleryGrid";
import { pad, PhotoLink, type PhotoActions } from "./Photo";

type Props = {
  settings: SiteSettings;
  hero: PublicPhoto[];
  gallery: PublicPhoto[];
  sessions: PublicSession[];
  actions: PhotoActions;
};

export default function HomeView({ settings, hero, gallery, sessions, actions }: Props) {
  return (
    <>
      <section id="top" className="pf-hero">
        <div className="rise pf-hero-photos">
          {hero.slice(0, HERO_LAYOUT.length).map((photo, i) => {
            const slot = HERO_LAYOUT[i];
            const w = heroWidth(slot, photo.orientation);
            return (
              <div
                key={photo.id}
                className="pf-hero-item"
                style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `max(96px, ${w.toFixed(1)}vw)` }}
              >
                <PhotoLink
                  photo={photo}
                  label={sessions.find((s) => s.slug === photo.session)?.title ?? `kadr ${pad(i + 1)}${photo.title ? `: ${photo.title}` : ""}`}
                  sizes={`max(96px, ${w.toFixed(1)}vw)`}
                  actions={actions}
                  link
                  eager
                  style={{ transform: `rotate(${slot.r}deg)` }}
                />
              </div>
            );
          })}
        </div>
        <div className="pf-name">
          <h1>{settings.name}</h1>
          {settings.tagline && <span className="mono">{settings.tagline}</span>}
        </div>
        <span className="mono pf-hint hide-sm">Poruszaj kursorem</span>
        <span className="mono pf-hint pf-hint-r">Przewiń ↓</span>
      </section>

      <section id="galeria" className="pf-gallery" aria-label="Galeria">
        {gallery.length === 0 && hero.length === 0 && <p className="mono pf-empty">Zdjęcia pojawią się wkrótce.</p>}
        <GalleryGrid photos={gallery} firstNumber={hero.length + 1} actions={actions} sessions={sessions} />
      </section>

      <footer id="kontakt" className="pf-foot">
        {settings.email && (
          <a className="pf-mail" href={`mailto:${settings.email}`}>
            {settings.email}
          </a>
        )}
        <div className="mono pf-foot-row">
          {settings.instagram ? (
            <a className="pill" href={settings.instagram} target="_blank" rel="noreferrer">
              Instagram ↗
            </a>
          ) : (
            <span />
          )}
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>
    </>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PublicPhoto, SiteSettings } from "@/lib/content";
import { srcSet, imageUrl } from "@/lib/images";
import { HERO_LAYOUT, heroWidth, layoutGallery } from "@/lib/gallery-layout";

const pad = (n: number) => String(n).padStart(2, "0");
const ratio = (p: PublicPhoto) => (p.orientation === "landscape" ? "3 / 2" : "2 / 3");

type Props = { settings: SiteSettings; hero: PublicPhoto[]; gallery: PublicPhoto[] };

export default function Portfolio({ settings, hero, gallery }: Props) {
  const all = useMemo(() => [...hero, ...gallery], [hero, gallery]);
  const rows = useMemo(() => layoutGallery(gallery.map((p) => p.orientation)), [gallery]);
  const [open, setOpen] = useState<number | null>(null);

  // Elements driven by the animation loop.
  const heroSec = useRef<HTMLElement>(null);
  const nameEl = useRef<HTMLDivElement>(null);
  const heroEls = useRef<(HTMLDivElement | null)[]>([]);
  const revealEls = useRef<(HTMLDivElement | null)[]>([]);
  const zoomEls = useRef<(HTMLDivElement | null)[]>([]);
  const hud = useRef<HTMLDivElement>(null);
  const prog = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const state = useRef({ hover: false, down: false, dark: false });

  const setHover = useCallback((on: boolean, small = false) => {
    state.current.hover = on;
    const r = ring.current;
    if (r) {
      const s = on ? (small ? 64 : 104) : 44;
      r.style.width = r.style.height = s + "px";
      r.style.margin = `${-s / 2}px 0 0 ${-s / 2}px`;
      r.style.backgroundColor = on && !small ? "var(--acc)" : "transparent";
      r.style.borderColor = on && !small ? "var(--acc)" : state.current.dark ? "#EFEFEC" : "#111111";
    }
    if (label.current) label.current.style.opacity = on && !small ? "1" : "0";
    if (dot.current) dot.current.style.opacity = on && !small ? "0" : "1";
  }, []);

  const hoverProps = { onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) };
  const btnHoverProps = { onMouseEnter: () => setHover(true, true), onMouseLeave: () => setHover(false) };

  // Main animation loop: cursor, hero parallax, scroll effects, reveal, HUD.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const m = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = { ...m };
    const p = { x: 0, y: 0 };
    let sy = window.scrollY;
    let vel = 0;
    let raf = 0;
    const t0 = performance.now();
    const heroCount = hero.length;
    const total = all.length;

    const onMove = (e: MouseEvent) => {
      m.x = e.clientX;
      m.y = e.clientY;
    };
    const onDown = () => (state.current.down = true);
    const onUp = () => (state.current.down = false);
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);

    const tick = (now: number) => {
      const dx = m.x - r.x;
      const dy = m.y - r.y;
      r.x += dx * 0.15;
      r.y += dy * 0.15;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const t = (now - t0) / 1000;
      const y = window.scrollY;
      vel += (y - sy - vel) * 0.18;
      sy = y;

      if (!reduce) {
        p.x += ((m.x - W / 2) / W - p.x) * 0.06;
        p.y += ((m.y - H / 2) / H - p.y) * 0.06;
      }
      const skew = reduce ? 0 : Math.max(-5, Math.min(5, vel * 0.12));
      const hh = heroSec.current?.offsetHeight ?? H;
      const sc = Math.min(Math.max(y / hh, 0), 1);
      const se = reduce ? 0 : sc * sc * (3 - 2 * sc);

      if (nameEl.current) {
        nameEl.current.style.transform = `translate(-50%, -50%) scale(${(1 + se * 0.9).toFixed(3)})`;
        nameEl.current.style.opacity = Math.max(0, 1 - se * 1.6).toFixed(3);
      }
      const docH = document.documentElement.scrollHeight - H;
      if (prog.current) prog.current.style.transform = `scaleY(${(docH > 0 ? y / docH : 0).toFixed(4)})`;

      heroEls.current.forEach((el, i) => {
        if (!el) return;
        const slot = HERO_LAYOUT[i];
        const d = slot.d;
        const ox = (slot.x - 50) / 50;
        const oy = (slot.y - 45) / 50;
        const drift = reduce ? 0 : 6 * d;
        const fx = -p.x * 90 * d + Math.sin(t * 0.5 + i * 1.7) * drift + ox * se * 420 * d;
        const fy = -p.y * 70 * d + Math.cos(t * 0.4 + i * 2.3) * drift + oy * se * 320 * d - se * 160 * d;
        el.style.transform = `translate3d(${fx.toFixed(1)}px,${fy.toFixed(1)}px,0) scale(${(1 + se * 0.25 * d).toFixed(3)})`;
      });

      let best = -1;
      let bd = 1e9;
      revealEls.current.forEach((w, i) => {
        const z = zoomEls.current[i];
        if (!w || !z) return;
        const b = w.getBoundingClientRect();
        if (b.bottom < -100 || b.top > H + 100) return;
        const q = Math.min(Math.max((H - b.top) / (H * 0.75), 0), 1);
        const e = reduce ? 1 : 1 - Math.pow(1 - q, 3);
        const ins = ((1 - e) * 22).toFixed(2);
        w.style.clipPath = `inset(${ins}% ${ins}% ${ins}% ${ins}%)`;
        const cy = b.top + b.height / 2;
        if (Math.abs(cy - H / 2) < bd) {
          bd = Math.abs(cy - H / 2);
          best = i;
        }
        const par = reduce ? 0 : (cy - H / 2) * -0.06;
        z.style.transform = `translateY(${par.toFixed(1)}px) skewY(${skew.toFixed(2)}deg) scale(${(1.12 - e * 0.04).toFixed(3)})`;
      });

      if (hud.current) {
        hud.current.style.opacity = sc > 0.6 && best >= 0 ? "1" : "0";
        if (best >= 0) {
          const txt = `KADR ${pad(heroCount + best + 1)} / ${pad(total)}`;
          if (hud.current.textContent !== txt) hud.current.textContent = txt;
        }
      }

      const speed = Math.min(Math.hypot(dx, dy), 120) / 120;
      // No rotation while hovering a photo, so the "Zobacz" label stays level.
      const ang = state.current.hover ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI;
      const st = state.current.hover ? 0 : speed;
      const k = state.current.down ? 0.75 : 1;
      if (ring.current)
        ring.current.style.transform = `translate3d(${r.x}px,${r.y}px,0) rotate(${ang}deg) scale(${(1 + st * 0.5) * k},${(1 - st * 0.25) * k})`;
      if (dot.current) dot.current.style.transform = `translate3d(${m.x}px,${m.y}px,0)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
    };
  }, [hero.length, all.length]);

  const openAt = (i: number) => {
    state.current.dark = true;
    setHover(false);
    setOpen(i);
  };
  const close = useCallback(() => {
    state.current.dark = false;
    setHover(false);
    setOpen(null);
  }, [setHover]);

  return (
    <div className="pf">
      <header className="pf-top">
        <a href="#top">{settings.name}</a>
        <a href="#kontakt">Kontakt</a>
      </header>

      <section id="top" ref={heroSec} className="pf-hero">
        <div className="rise pf-hero-photos">
          {hero.slice(0, HERO_LAYOUT.length).map((photo, i) => {
            const slot = HERO_LAYOUT[i];
            const w = heroWidth(slot, photo.orientation);
            return (
              <div
                key={photo.id}
                ref={(el) => {
                  heroEls.current[i] = el;
                }}
                className="pf-hero-item"
                style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `max(96px, ${w.toFixed(1)}vw)` }}
              >
                <button
                  type="button"
                  className="ph"
                  aria-label={`Otwórz kadr ${pad(i + 1)}${photo.title ? `: ${photo.title}` : ""}`}
                  onClick={() => openAt(i)}
                  style={{ transform: `rotate(${slot.r}deg)` }}
                  {...hoverProps}
                >
                  <Img photo={photo} sizes={`max(96px, ${w.toFixed(1)}vw)`} eager />
                </button>
              </div>
            );
          })}
        </div>
        <div ref={nameEl} className="pf-name">
          <h1>{settings.name}</h1>
          {settings.tagline && <span className="mono">{settings.tagline}</span>}
        </div>
        <span className="mono pf-hint hide-sm">Poruszaj kursorem</span>
        <span className="mono pf-hint pf-hint-r">Przewiń ↓</span>
      </section>

      <section id="galeria" className="pf-gallery" aria-label="Galeria">
        {gallery.length === 0 && hero.length === 0 && <p className="mono pf-empty">Zdjęcia pojawią się wkrótce.</p>}
        {rows.map((row, ri) => (
          <div className="grow" key={ri}>
            {row.map((cell) => {
              const photo = gallery[cell.index];
              const n = hero.length + cell.index + 1;
              const ref = cell.index;
              return (
                <figure
                  key={photo.id}
                  className="gi"
                  style={{ gridColumn: `${cell.col} / span ${cell.span}`, marginTop: `${cell.offset}vw` }}
                >
                  <div
                    className="rv"
                    ref={(el) => {
                      revealEls.current[ref] = el;
                    }}
                  >
                    <div
                      className="zm"
                      ref={(el) => {
                        zoomEls.current[ref] = el;
                      }}
                    >
                      <button
                        type="button"
                        className="ph"
                        aria-label={`Otwórz kadr ${pad(n)}${photo.title ? `: ${photo.title}` : ""}`}
                        onClick={() => openAt(n - 1)}
                        {...hoverProps}
                      >
                        <Img photo={photo} sizes={`(max-width: 760px) 100vw, ${Math.round((cell.span / 12) * 100)}vw`} />
                      </button>
                    </div>
                  </div>
                  <figcaption className="mono pf-cap">
                    <span>
                      {pad(n)}
                      {photo.title ? ` — ${photo.title}` : ""}
                    </span>
                    <span>{photo.year}</span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        ))}
      </section>

      <footer id="kontakt" className="pf-foot">
        {settings.email && (
          <a className="pf-mail" href={`mailto:${settings.email}`}>
            {settings.email}
          </a>
        )}
        <div className="mono pf-foot-row">
          {settings.instagram ? (
            <a href={settings.instagram} target="_blank" rel="noreferrer">
              Instagram ↗
            </a>
          ) : (
            <span />
          )}
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>

      {open !== null && all.length > 0 && (
        <Lightbox photos={all} index={open} onIndex={setOpen} onClose={close} btnHoverProps={btnHoverProps} />
      )}

      <div aria-hidden="true" className="pf-prog hide-sm">
        <div ref={prog} />
      </div>
      <div ref={hud} aria-hidden="true" className="mono pf-hud" />
      <div className="cur" aria-hidden="true">
        <div ref={ring} className="cur-ring">
          <span ref={label}>Zobacz</span>
        </div>
        <div ref={dot} className="cur-dot" />
      </div>
    </div>
  );
}

function Img({ photo, sizes, eager }: { photo: PublicPhoto; sizes: string; eager?: boolean }) {
  return (
    <span className="ph-frame" style={{ aspectRatio: ratio(photo) }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- images are pre-sized in R2, no Vercel optimization needed */}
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
    </span>
  );
}

type HoverProps = { onMouseEnter: () => void; onMouseLeave: () => void };

function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  btnHoverProps,
}: {
  photos: PublicPhoto[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  btnHoverProps: HoverProps;
}) {
  const n = photos.length;
  const stage = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const step = useCallback((d: number) => onIndex((index + d + n) % n), [index, n, onIndex]);

  // Scroll lock and focus: once per opening.
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = overflow;
      prevFocus?.focus?.();
    };
  }, []);

  // Keyboard: arrows and Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, step]);

  // Wheel / trackpad: one photo per gesture (650 ms throttle).
  const lastWheel = useRef(0);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const now = Date.now();
      if (Math.abs(d) < 12 || now - lastWheel.current < 650) return;
      lastWheel.current = now;
      step(d > 0 ? 1 : -1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [step]);

  const touchX = useRef(0);
  const current = photos[index];

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label="Podgląd zdjęć">
      <div className="lb-top">
        <span className="lb-title">{current.title || "Galeria"}</span>
        <span className="mono lb-count" aria-live="polite">
          {pad(index + 1)} / {pad(n)}
        </span>
        <button ref={closeBtn} type="button" className="btn btn-light" onClick={onClose} {...btnHoverProps}>
          Zamknij
        </button>
      </div>
      <div
        ref={stage}
        className="lb-stage"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
        }}
      >
        <div className="lb-track" style={{ transform: `translateX(${-index * 100}%)` }}>
          {photos.map((p, k) => (
            <div className="lb-slide" key={p.id} aria-hidden={k !== index}>
              {Math.abs(k - index) <= 1 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl(p, p.widths[p.widths.length - 1])}
                  srcSet={srcSet(p)}
                  sizes="100vw"
                  alt={p.alt || p.title}
                  className={p.orientation === "landscape" ? "lb-l" : "lb-p"}
                  draggable={false}
                />
              )}
            </div>
          ))}
        </div>
        <button type="button" className="lbarr lbarr-l" aria-label="Poprzednie zdjęcie" onClick={() => step(-1)} {...btnHoverProps}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M16 10H4M9 5l-5 5 5 5" />
          </svg>
        </button>
        <button type="button" className="lbarr lbarr-r" aria-label="Następne zdjęcie" onClick={() => step(1)} {...btnHoverProps}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M4 10h12M11 5l5 5-5 5" />
          </svg>
        </button>
      </div>
      <div className="lb-thumbs">
        {photos.map((p, k) => (
          <button
            key={p.id}
            type="button"
            className="thumb"
            aria-label={`Zdjęcie ${pad(k + 1)}`}
            aria-current={k === index}
            onClick={() => onIndex(k)}
            {...btnHoverProps}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl(p, p.widths[0])} alt="" loading="lazy" style={{ aspectRatio: ratio(p) }} />
          </button>
        ))}
      </div>
    </div>
  );
}

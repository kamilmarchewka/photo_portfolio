"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PublicPhoto } from "@/lib/content";
import { srcSet, largest } from "@/lib/images";

type HoverProps = { onMouseEnter: () => void; onMouseLeave: () => void };

/** Slides kept on each side of the current photo. */
const AROUND = 3;
/** A drag shorter than this (px) springs back; a drag shorter than CLICK is a click. */
const SWIPE = 40;
const CLICK = 6;

/**
 * Photos on one endless strip: the current one in the middle, its neighbours dimmed at the sides.
 * `pos` keeps growing past the last photo, so going from the last to the first is one step, not a rewind.
 */
export default function Lightbox({
  photos,
  start,
  heading,
  onClose,
  btnHoverProps,
}: {
  photos: PublicPhoto[];
  /** Index of the photo to open with. */
  start: number;
  /** Text above a photo: its session, or the site's name. */
  heading: (photo: PublicPhoto) => string;
  onClose: () => void;
  btnHoverProps: HoverProps;
}) {
  const n = photos.length;
  const [pos, setPos] = useState(start);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const step = useCallback((d: number) => n > 1 && setPos((p) => p + d), [n]);

  // Scroll lock and focus: once per opening.
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = overflow;
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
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

  /* ---------- Geometry of the strip ---------- */

  const small = size.w <= 760;
  const gap = small ? 20 : 56;
  const maxW = size.w - 2 * (small ? 36 : Math.min(200, size.w * 0.12));
  const widths = photos.map((p) => Math.min((size.h * p.width) / p.height, maxW));
  const starts: number[] = [];
  let lap = 0;
  for (const w of widths) {
    starts.push(lap);
    lap += w + gap;
  }
  const mod = (v: number) => ((v % n) + n) % n;
  const xOf = (v: number) => Math.floor(v / n) * lap + starts[mod(v)];
  const index = mod(pos);
  const current = photos[index];
  const width = widths[index];
  const shift = size.w / 2 - xOf(pos) - width / 2;
  const slides = n === 1 ? [0] : Array.from({ length: 2 * AROUND + 1 }, (_, i) => pos - AROUND + i);

  /* ---------- Dragging: the strip follows the finger or the mouse ---------- */

  const drag = useRef<{ x: number; dx: number } | null>(null);
  /** True right after a drag, so that letting go does not count as a click. */
  const dragged = useRef(false);
  const release = (cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (track.current) {
      track.current.style.transition = "";
      track.current.style.transform = `translate3d(${shift}px,0,0)`;
    }
    if (!cancelled && Math.abs(d.dx) > SWIPE) step(d.dx < 0 ? 1 : -1);
  };

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label="Podgląd zdjęć">
      <div className="lb-top">
        <span className="lb-heading">{heading(current)}</span>
        <button ref={closeBtn} type="button" className="pill lb-close" onClick={onClose} {...btnHoverProps}>
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 3l12 12M15 3 3 15" />
          </svg>
          Zamknij
        </button>
      </div>
      <div
        ref={stage}
        className="lb-stage"
        onPointerDown={(e) => {
          dragged.current = false;
          if (n > 1 && e.button === 0 && e.isPrimary) drag.current = { x: e.clientX, dx: 0 };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.isPrimary || !track.current) return;
          d.dx = e.clientX - d.x;
          if (!dragged.current) {
            if (Math.abs(d.dx) < CLICK) return;
            dragged.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            track.current.style.transition = "none";
          }
          track.current.style.transform = `translate3d(${shift + d.dx}px,0,0)`;
        }}
        onPointerUp={() => release(false)}
        onPointerCancel={() => release(true)}
      >
        {size.w > 0 && (
          <div ref={track} className="lb-track" style={{ transform: `translate3d(${shift}px,0,0)` }}>
            {slides.map((v) => {
              const p = photos[mod(v)];
              const w = widths[mod(v)];
              const on = v === pos;
              return (
                // Neighbours are a mouse shortcut; the arrow buttons and keys do the same.
                <div
                  key={v}
                  className="lb-slide"
                  data-on={on}
                  aria-hidden={!on}
                  style={{ left: xOf(v), width: w }}
                  onClick={() => !on && !dragged.current && setPos(v)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- images are pre-sized in R2 */}
                  <img
                    src={largest(p)}
                    srcSet={srcSet(p)}
                    sizes={`${Math.ceil(w)}px`}
                    width={p.width}
                    height={p.height}
                    alt={on ? p.alt || p.title : ""}
                    draggable={false}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="lb-caption">
        <h2 key={current.id} aria-live="polite">
          {current.title}
        </h2>
        {n > 1 && (
          <div className="lb-nav">
            <button type="button" className="pill" aria-label="Poprzednie zdjęcie" onClick={() => step(-1)} {...btnHoverProps}>
              <Arrow d="M16 9H3M8 3.5 2.5 9 8 14.5" />
            </button>
            <span aria-live="polite">
              {index + 1} / {n}
            </span>
            <button type="button" className="pill" aria-label="Następne zdjęcie" onClick={() => step(1)} {...btnHoverProps}>
              <Arrow d="M2 9h13M10 3.5 15.5 9 10 14.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Arrow({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

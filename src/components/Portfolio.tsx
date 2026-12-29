"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { PublicPhoto, SiteContent, SiteSettings } from "@/lib/content";
import { srcSet } from "@/lib/images";
import { HERO_LAYOUT } from "@/lib/gallery-layout";
import { flyPhoto } from "@/lib/photo-flight";
import { sessionPath, slugFromPath } from "@/lib/sessions";
import HomeView from "./HomeView";
import Lightbox from "./Lightbox";
import { leadSizes, pad, type PhotoActions } from "./Photo";
import SessionView from "./SessionView";

type Props = SiteContent & {
  settings: SiteSettings;
  /** Session to open first; null on the home page. */
  initialSlug: string | null;
};

/** A mounted view. Only one is visible; the others wait with their scroll position. */
type View = { key: string; slug: string | null; lead: string | null };
const HOME: View = { key: "home", slug: null, lead: null };
const MAX_VIEWS = 5;

const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const jumpTo = (top: number) => window.scrollTo({ top, behavior: "instant" });

export default function Portfolio({ settings, hero, gallery, sessions, initialSlug }: Props) {
  const [views, setViews] = useState<View[]>(() => {
    const s = sessions.find((x) => x.slug === initialSlug);
    return [s ? sessionViewOf(s.slug, s.photos[0].id) : HOME];
  });
  const [active, setActive] = useState(views[0].key);
  /** Session view whose text has not slid in yet. */
  const [waiting, setWaiting] = useState<string | null>(null);
  /** The home intro plays once, not on every return. */
  const [introDone, setIntroDone] = useState(false);
  const [lightbox, setLightbox] = useState<{ photos: PublicPhoto[]; index: number } | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const prog = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const state = useRef({ hover: false, down: false, dark: false });

  const current = views.find((v) => v.key === active) ?? views[0];

  /** Photos of a session with the clicked one first. */
  const ordered = useCallback(
    (v: View) => {
      const photos = sessions.find((s) => s.slug === v.slug)?.photos ?? [];
      const lead = photos.find((p) => p.id === v.lead);
      return lead ? [lead, ...photos.filter((p) => p !== lead)] : photos;
    },
    [sessions],
  );

  const setHover = useCallback((text: string | null, small = false) => {
    const on = text !== null;
    const big = on && !small;
    state.current.hover = on;
    const r = ring.current;
    if (r) {
      const s = on ? (small ? 64 : 104) : 44;
      r.style.width = r.style.height = s + "px";
      r.style.margin = `${-s / 2}px 0 0 ${-s / 2}px`;
      r.style.backgroundColor = big ? "var(--acc)" : "transparent";
      r.style.borderColor = big ? "var(--acc)" : state.current.dark ? "#EFEFEC" : "#111111";
    }
    if (label.current) {
      label.current.style.opacity = big ? "1" : "0";
      if (big) label.current.textContent = text;
    }
    // The dot would cover the icon of a small button.
    if (dot.current) dot.current.style.opacity = on ? "0" : "1";
  }, []);
  const btnHoverProps = useMemo(
    () => ({ onMouseEnter: () => setHover("", true), onMouseLeave: () => setHover(null) }),
    [setHover],
  );

  /* ---------- Navigation between views ---------- */

  const nav = useRef({
    busy: false,
    /** Views visited in this document, for telling "back" from "forward". */
    trail: [current.slug],
    /** Scroll position and last clicked photo, kept even after a view is unmounted. */
    tops: new Map<string, number>(),
    leads: new Map<string, string>(),
  });
  const viewsRef = useRef({ views, active });
  useEffect(() => {
    viewsRef.current = { views, active };
  }, [views, active]);
  /** Applies the scroll effects at once after a jump; set by the animation loop below. */
  const settle = useRef<(view: HTMLElement) => void>(() => {});

  const go = useCallback(
    async (slug: string | null, back: boolean, clicked?: HTMLElement) => {
      const { views: mounted, active: oldKey } = viewsRef.current;
      const container = root.current;
      if (!container) return;
      const session = sessions.find((s) => s.slug === slug);
      const lead = session
        ? (session.photos.find((p) => p.id === nav.current.leads.get(session.slug)) ?? session.photos[0]).id
        : null;
      const next = session && lead ? sessionViewOf(session.slug, lead) : HOME;
      const old = mounted.find((v) => v.key === oldKey);
      if (!old || next.key === oldKey) return;

      nav.current.busy = true;
      const byKeyboard = !!document.activeElement?.matches(":focus-visible");
      nav.current.tops.set(oldKey, window.scrollY);
      // From here on we restore scroll ourselves, otherwise the browser jumps before the photo flies.
      window.history.scrollRestoration = "manual";
      setHover(null);

      flushSync(() => {
        setLightbox(null);
        setIntroDone(true);
        setWaiting(back ? null : next.key);
        setViews((list) => {
          const rest = list.filter((v) => v.key !== next.key && (v.key === oldKey || v.slug !== next.slug));
          const keep = rest.filter((v, i) => v.key === oldKey || i >= rest.length - (MAX_VIEWS - 1));
          return [...keep, list.find((v) => v.key === next.key) ?? next];
        });
      });

      const el = (key: string) => container.querySelector<HTMLElement>(`[data-view="${CSS.escape(key)}"]`)!;
      const oldEl = el(oldKey);
      const newEl = el(next.key);
      let top = back ? (nav.current.tops.get(next.key) ?? 0) : 0;
      const oldTop = window.scrollY;

      const reveal = (show: HTMLElement, hide: HTMLElement, y: number) => {
        hide.hidden = true;
        show.hidden = false;
        jumpTo(y);
        settle.current(show);
      };
      const swap = () => {
        flushSync(() => setActive(next.key));
        reveal(newEl, oldEl, top);
        document.title = session ? `${session.title} · ${settings.name}` : `${settings.name} · Fotografia`;
        if (!back) window.setTimeout(() => setWaiting(null), 300);
      };

      // The photo both views share: the one being left on the way back, the one being opened otherwise.
      const id = back && old.lead ? old.lead : next.lead;
      const find = (view: HTMLElement) =>
        id ? view.querySelector<HTMLElement>(`[data-photo="${CSS.escape(id)}"]`) : null;
      const from = clicked ?? find(oldEl);

      try {
        const flown =
          !!from &&
          !prefersCalm() &&
          (await flyPhoto({
            root: container,
            back,
            from,
            showNew: () => {
              reveal(newEl, oldEl, top);
              const to = find(newEl);
              if (!to) return null;
              // Returning to a photo that is off screen (e.g. a shared link): bring it to the middle.
              const r = to.getBoundingClientRect();
              if (back && (r.bottom < 40 || r.top > window.innerHeight - 40)) {
                top = Math.max(0, window.scrollY + r.top - (window.innerHeight - r.height) / 2);
                reveal(newEl, oldEl, top);
              }
              return to;
            },
            showOld: () => reveal(oldEl, newEl, oldTop),
            swap,
          }));
        if (!flown) swap();
      } finally {
        nav.current.busy = false;
      }
      (find(newEl) ?? newEl.querySelector<HTMLElement>("a, button"))?.focus({
        preventScroll: true,
        // Show the outline only to people who navigate with the keyboard.
        focusVisible: byKeyboard,
      } as FocusOptions);
    },
    [sessions, setHover, settings.name],
  );

  /** Shows the view that matches the address bar. */
  const syncToUrl = useCallback(async () => {
    const n = nav.current;
    if (n.busy) return;
    for (;;) {
      const slug = slugFromPath(window.location.pathname);
      if (slug === undefined || slug === n.trail.at(-1)) return;
      if (slug !== null && !sessions.some((s) => s.slug === slug)) return window.location.reload();
      const back = slug === null || n.trail.at(-2) === slug;
      if (n.trail.at(-2) === slug) n.trail.pop();
      else n.trail.push(slug);
      await go(slug, back);
    }
  }, [go, sessions]);

  const navigate = useCallback(
    async (slug: string | null, clicked?: HTMLElement) => {
      const n = nav.current;
      if (n.busy || n.trail.at(-1) === slug) return;
      // Going up to the page we came from is a real "back", so the history does not pile up.
      if (slug === null && n.trail.at(-2) === null) return window.history.back();
      n.trail.push(slug);
      window.history.pushState(null, "", slug === null ? "/" : sessionPath(slug));
      await go(slug, slug === null, clicked);
      await syncToUrl();
    },
    [go, syncToUrl],
  );

  useEffect(() => {
    const onPop = () => void syncToUrl();
    // Let the browser restore scroll after a reload.
    const onHide = () => (window.history.scrollRestoration = "auto");
    window.addEventListener("popstate", onPop);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("pagehide", onHide);
    };
  }, [syncToUrl]);

  const closeLightbox = useCallback(() => {
    state.current.dark = false;
    setHover(null);
    setLightbox(null);
  }, [setHover]);

  const actionsFor = (v: View): PhotoActions => ({
    hover: setHover,
    openSession: (photo, from) => {
      if (!photo.session || nav.current.busy) return;
      nav.current.leads.set(photo.session, photo.id);
      void navigate(photo.session, from);
    },
    openLightbox: (photo) => {
      if (nav.current.busy) return;
      const photos = v.slug === null ? [...hero, ...gallery] : ordered(v);
      state.current.dark = true;
      setHover(null);
      setLightbox({ photos, index: photos.findIndex((p) => p.id === photo.id) });
    },
    preload: (photo) => {
      const img = new Image();
      img.sizes = leadSizes(photo);
      img.srcset = srcSet(photo);
    },
  });

  /* ---------- Animation loop: cursor, hero parallax, scroll effects, reveal, HUD ---------- */

  useEffect(() => {
    const reduce = prefersCalm();
    const m = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = { ...m };
    const p = { x: 0, y: 0 };
    let sy = window.scrollY;
    let vel = 0;
    let raf = 0;
    let shown: HTMLElement | null = null;
    let parts = partsOf(null);
    const t0 = performance.now();

    const onMove = (e: MouseEvent) => {
      m.x = e.clientX;
      m.y = e.clientY;
    };
    const onDown = () => (state.current.down = true);
    const onUp = () => (state.current.down = false);
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);

    const scrollEffects = (view: HTMLElement) => {
      if (view !== shown) {
        shown = view;
        parts = partsOf(view);
      }
      const W = window.innerWidth;
      const H = window.innerHeight;
      const t = (performance.now() - t0) / 1000;
      const y = window.scrollY;
      vel += (y - sy - vel) * 0.18;
      sy = y;

      if (!reduce) {
        p.x += ((m.x - W / 2) / W - p.x) * 0.06;
        p.y += ((m.y - H / 2) / H - p.y) * 0.06;
      }
      const skew = reduce ? 0 : Math.max(-5, Math.min(5, vel * 0.12));
      const sc = Math.min(Math.max(y / (parts.opening?.offsetHeight || H), 0), 1);
      const se = reduce ? 0 : sc * sc * (3 - 2 * sc);

      if (parts.name) {
        parts.name.style.transform = `translate(-50%, -50%) scale(${(1 + se * 0.9).toFixed(3)})`;
        parts.name.style.opacity = Math.max(0, 1 - se * 1.6).toFixed(3);
      }
      const docH = document.documentElement.scrollHeight - H;
      if (prog.current) prog.current.style.transform = `scaleY(${(docH > 0 ? y / docH : 0).toFixed(4)})`;

      parts.hero.forEach((el, i) => {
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
      parts.reveal.forEach(({ mask, zoom }, i) => {
        const b = mask.getBoundingClientRect();
        if (b.bottom < -100 || b.top > H + 100) return;
        const q = Math.min(Math.max((H - b.top) / (H * 0.75), 0), 1);
        const e = reduce ? 1 : 1 - Math.pow(1 - q, 3);
        const ins = ((1 - e) * 22).toFixed(2);
        mask.style.clipPath = `inset(${ins}% ${ins}% ${ins}% ${ins}%)`;
        const cy = b.top + b.height / 2;
        if (Math.abs(cy - H / 2) < bd) {
          bd = Math.abs(cy - H / 2);
          best = i;
        }
        const par = reduce ? 0 : (cy - H / 2) * -0.06;
        zoom.style.transform = `translateY(${par.toFixed(1)}px) skewY(${skew.toFixed(2)}deg) scale(${(1.12 - e * 0.04).toFixed(3)})`;
      });

      if (hud.current) {
        hud.current.style.opacity = sc > 0.6 && best >= 0 ? "1" : "0";
        if (best >= 0) {
          const before = Number(view.dataset.before);
          const txt = `KADR ${pad(before + best + 1)} / ${pad(before + parts.reveal.length)}`;
          if (hud.current.textContent !== txt) hud.current.textContent = txt;
        }
      }
    };
    settle.current = (view) => {
      // A jump is not a scroll: without this the photos would skew.
      sy = window.scrollY;
      vel = 0;
      scrollEffects(view);
    };

    const tick = () => {
      const view = root.current?.querySelector<HTMLElement>(":scope > .view:not([hidden])");
      if (view) scrollEffects(view);

      const dx = m.x - r.x;
      const dy = m.y - r.y;
      r.x += dx * 0.15;
      r.y += dy * 0.15;
      const speed = Math.min(Math.hypot(dx, dy), 120) / 120;
      // No rotation while hovering a photo, so the label stays level.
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
  }, []);

  const goHome = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    void navigate(null);
  };

  return (
    <div className="pf" ref={root}>
      <header className="pf-top">
        {current.slug === null ? (
          <a href="#top">{settings.name}</a>
        ) : (
          // eslint-disable-next-line @next/next/no-html-link-for-pages -- navigate() animates the switch
          <a href="/" onClick={goHome}>
            {settings.name}
          </a>
        )}
      </header>
      {current.slug === null ? (
        <a href="#kontakt" className="pill corner" {...btnHoverProps}>
          Kontakt
        </a>
      ) : (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- navigate() animates the switch
        <a href="/" className="pill corner" onClick={goHome} {...btnHoverProps}>
          ← Galeria
        </a>
      )}

      {views.map((v) => {
        const actions = actionsFor(v);
        const i = sessions.findIndex((s) => s.slug === v.slug);
        const next = sessions.length > 1 ? sessions[(i + 1) % sessions.length] : null;
        return (
          <main
            key={v.key}
            className="view"
            data-view={v.key}
            data-before={v.slug === null ? hero.length : 1}
            data-intro={introDone ? "done" : undefined}
            data-wait={waiting === v.key ? "" : undefined}
            hidden={v.key !== active}
          >
            {v.slug === null ? (
              <HomeView settings={settings} hero={hero} gallery={gallery} sessions={sessions} actions={actions} />
            ) : (
              <SessionView session={sessions[i]} photos={ordered(v)} next={next} actions={actions} />
            )}
          </main>
        );
      })}

      {lightbox && (
        <Lightbox
          photos={lightbox.photos}
          start={lightbox.index}
          heading={(p) => sessions.find((s) => s.slug === p.session)?.title ?? settings.name}
          onClose={closeLightbox}
          btnHoverProps={btnHoverProps}
        />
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

function sessionViewOf(slug: string, lead: string): View {
  return { key: `${slug}:${lead}`, slug, lead };
}

/** Elements of a view driven by the animation loop. */
function partsOf(view: HTMLElement | null) {
  const all = (q: string) => [...(view?.querySelectorAll<HTMLElement>(q) ?? [])];
  return {
    opening: view?.querySelector<HTMLElement>(".pf-hero, .ses-open") ?? null,
    name: view?.querySelector<HTMLElement>(".pf-name") ?? null,
    hero: all(".pf-hero-item"),
    reveal: all(".rv").map((mask) => ({ mask, zoom: mask.firstElementChild as HTMLElement })),
  };
}

/**
 * The photo-to-page transition (FLIP: First, Last, Invert, Play).
 *
 * Both views live in one document. A copy of the clicked photo flies from its place in the
 * old view to its place in the new one, above the content but below the header and cursor.
 * Only transform and clip-path are animated, so the browser never lays the page out mid-flight.
 */

/** Where the whole (uncropped) image sits on screen, and how much of each side is cropped. */
type Pose = {
  /** Centre of the image, px in the viewport. */
  x: number;
  y: number;
  /** Width of the image before rotation. */
  w: number;
  /** Width / height of the image. */
  ratio: number;
  /** Degrees. */
  angle: number;
  /** Cropped part of each side, 0–1: top, right, bottom, left. */
  crop: [number, number, number, number];
};

const EASE = "cubic-bezier(.72, 0, .14, 1)";
const OPEN_MS = 950;
const BACK_MS = 800;
const COVER_MS = 320;

const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1);

function measure(photo: HTMLElement): Pose | null {
  const img = photo.querySelector("img");
  if (!img) return null;
  const ratio = Number(img.getAttribute("width")) / Number(img.getAttribute("height")) || 1;

  const heroItem = photo.closest<HTMLElement>(".pf-hero-item");
  if (heroItem) {
    // Rotated photo: a bounding box would be too big, so read rotation and scale from the matrices.
    const box = photo.getBoundingClientRect();
    const own = new DOMMatrix(getComputedStyle(photo).transform);
    const scale = Math.hypot(own.a, own.b) * new DOMMatrix(getComputedStyle(heroItem).transform).a;
    const fw = photo.offsetWidth * scale;
    const fh = photo.offsetHeight * scale;
    const w = Math.max(fw, fh * ratio);
    const cx = (1 - fw / w) / 2;
    const cy = (1 - fh / (w / ratio)) / 2;
    return {
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      w,
      ratio,
      angle: (Math.atan2(own.b, own.a) * 180) / Math.PI,
      crop: [cy, cx, cy, cx],
    };
  }

  // The image fills its frame with object-fit: cover; work out its full size.
  const frame = img.getBoundingClientRect();
  const w = Math.max(frame.width, frame.height * ratio);
  const h = w / ratio;
  const x = frame.left + frame.width / 2;
  const y = frame.top + frame.height / 2;

  // The visible window: the gallery's reveal mask (.rv) or the photo itself.
  const mask = photo.closest<HTMLElement>(".rv");
  const win = (mask ?? photo).getBoundingClientRect();
  const inset = mask ? parseFloat(mask.style.clipPath.match(/[\d.]+/)?.[0] ?? "0") / 100 : 0;
  const left = Math.max(win.left + win.width * inset, frame.left);
  const right = Math.min(win.right - win.width * inset, frame.right);
  const top = Math.max(win.top + win.height * inset, frame.top);
  const bottom = Math.min(win.bottom - win.height * inset, frame.bottom);
  return {
    x,
    y,
    w,
    ratio,
    angle: 0,
    crop: [
      clamp01((top - (y - h / 2)) / h),
      clamp01((x + w / 2 - right) / w),
      clamp01((y + h / 2 - bottom) / h),
      clamp01((left - (x - w / 2)) / w),
    ],
  };
}

/** A photo scrolled out of sight starts just outside the edge, not thousands of pixels away. */
function nearViewport(p: Pose): Pose {
  const half = p.w / p.ratio / 2;
  return { ...p, y: Math.min(Math.max(p.y, -half), window.innerHeight + half) };
}

const keyframe = (p: Pose, width: number): Keyframe => ({
  transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) rotate(${p.angle}deg) scale(${p.w / width})`,
  clipPath: `inset(${p.crop.map((c) => `${(c * 100).toFixed(3)}%`).join(" ")})`,
});

export type Flight = {
  /** Element the flying copy is added to; it decides the stacking order. */
  root: HTMLElement;
  back: boolean;
  /** The photo in the view that is on screen now. */
  from: HTMLElement;
  /** Puts the new view on screen (scrolled into place) and returns its photo. */
  showNew: () => HTMLElement | null;
  /** Puts the old view back, exactly as it was. */
  showOld: () => void;
  /** Switches the views for good. Runs while the cover hides the page. */
  swap: () => void;
};

/** Plays the transition. Resolves to false, with nothing changed, when it cannot be played. */
export async function flyPhoto({ root, back, from, showNew, showOld, swap }: Flight): Promise<boolean> {
  // First: where the photo is now.
  const first = measure(from);
  // Last: show the new view, measure, restore. All in one frame, so nothing is painted.
  const to = showNew();
  const last = to && measure(to);
  showOld();
  const source = from.querySelector("img");
  if (!first || !last || !to || !source) return false;

  // Invert: a copy drawn at the larger size, placed over the original.
  const src = source.currentSrc || source.src;
  const width = Math.max(first.w, last.w);
  const copy = document.createElement("div");
  copy.className = "fly";
  copy.style.width = `${width}px`;
  copy.style.height = `${width / first.ratio}px`;
  const img = new Image();
  img.alt = "";
  img.src = src;
  copy.append(img);
  const cover = document.createElement("div");
  cover.className = "fly-cover";
  // Until the large file arrives, the target shows the version we already have.
  if (!back) to.style.backgroundImage = `url("${src}")`;
  await img.decode().catch(() => {});

  // Play.
  try {
    root.append(cover, copy);
    from.style.visibility = "hidden";
    to.style.visibility = "hidden";
    const flight = copy.animate([keyframe(nearViewport(first), width), keyframe(last, width)], {
      duration: back ? BACK_MS : OPEN_MS,
      easing: EASE,
      fill: "both",
    });
    await cover.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COVER_MS, easing: "ease-out", fill: "both" }).finished;
    swap();
    cover.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 420,
      delay: back ? 120 : 0,
      easing: "ease-in-out",
      fill: "both",
    });
    await flight.finished;
  } finally {
    from.style.visibility = "";
    to.style.visibility = "";
    copy.remove();
    cover.remove();
  }
  return true;
}

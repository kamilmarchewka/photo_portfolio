import type { Orientation } from "@/db/schema";

/** One cell of the 12-column gallery grid: start column, span and vertical offset (vw). */
export type Cell = { index: number; col: number; span: number; offset: number };

type Slot = { col: number; span: number; offset: number };

// Templates taken from the approved prototype.
const PAIRS: Record<string, Slot[][]> = {
  "landscape-portrait": [
    [{ col: 2, span: 7, offset: 0 }, { col: 10, span: 3, offset: 20 }],
    [{ col: 1, span: 7, offset: 0 }, { col: 9, span: 3, offset: 24 }],
  ],
  "portrait-landscape": [
    [{ col: 2, span: 3, offset: 10 }, { col: 6, span: 6, offset: 0 }],
    [{ col: 1, span: 4, offset: 0 }, { col: 6, span: 7, offset: 16 }],
  ],
  "portrait-portrait": [
    [{ col: 1, span: 4, offset: 0 }, { col: 6, span: 4, offset: 14 }],
    [{ col: 3, span: 3, offset: 18 }, { col: 8, span: 4, offset: 0 }],
    [{ col: 4, span: 3, offset: 0 }, { col: 8, span: 4, offset: 8 }],
  ],
};
// Session pages only: without it, a session of landscapes would become a plain column.
const LANDSCAPE_PAIRS: Slot[][] = [
  [{ col: 1, span: 7, offset: 0 }, { col: 9, span: 4, offset: 12 }],
  [{ col: 2, span: 4, offset: 14 }, { col: 7, span: 6, offset: 0 }],
];
const SINGLE: Record<Orientation, Slot[]> = {
  landscape: [
    { col: 4, span: 8, offset: 0 },
    { col: 3, span: 8, offset: 0 },
    { col: 2, span: 9, offset: 0 },
  ],
  portrait: [{ col: 5, span: 4, offset: 0 }],
};

/** Groups photos into rows of one or two, mimicking the prototype's rhythm. */
export function layoutGallery(orientations: Orientation[], pairLandscapes = false): Cell[][] {
  const pairs = pairLandscapes ? { ...PAIRS, "landscape-landscape": LANDSCAPE_PAIRS } : PAIRS;
  const rows: Cell[][] = [];
  const used: Record<string, number> = {};
  const pick = <T,>(key: string, list: T[]) => list[(used[key] = (used[key] ?? -1) + 1) % list.length];

  let i = 0;
  while (i < orientations.length) {
    const a = orientations[i];
    const b = orientations[i + 1];
    const key = b ? `${a}-${b}` : "";
    // Every third row is a single photo, for rhythm; two landscapes share a row only on session pages.
    const wantSingle = rows.length % 3 === 2 || !b || !pairs[key];
    if (!wantSingle) {
      const t = pick(key, pairs[key]);
      rows.push(t.map((s, k) => ({ index: i + k, ...s })));
      i += 2;
    } else {
      rows.push([{ index: i, ...pick(`single-${a}`, SINGLE[a]) }]);
      i += 1;
    }
  }
  return rows;
}

/** Hero positions (left %, top %, width vw, rotation deg, parallax depth, designed orientation) from the prototype. */
export const HERO_LAYOUT = [
  { x: 5, y: 9, w: 12.5, r: -3, d: 0.6, o: "portrait" },
  { x: 21, y: 30, w: 18.8, r: 2, d: 1.0, o: "landscape" },
  { x: 9, y: 58, w: 12.5, r: 4, d: 0.8, o: "portrait" },
  { x: 35, y: 76, w: 15.0, r: -2, d: 0.5, o: "landscape" },
  { x: 63, y: 6, w: 12.5, r: 3, d: 0.7, o: "portrait" },
  { x: 77, y: 46, w: 15.0, r: -4, d: 1.1, o: "portrait" },
  { x: 88, y: 13, w: 10.0, r: 2, d: 0.4, o: "portrait" },
  { x: 32, y: 4, w: 13.8, r: -2, d: 0.3, o: "landscape" },
  { x: 58, y: 74, w: 17.5, r: 1, d: 0.9, o: "landscape" },
] as const;

/** Slot width (vw) adjusted when the photo's orientation differs from the designed one. */
export function heroWidth(slot: (typeof HERO_LAYOUT)[number], o: Orientation) {
  if (slot.o === o) return slot.w;
  return o === "landscape" ? slot.w * 1.4 : slot.w / 1.4;
}

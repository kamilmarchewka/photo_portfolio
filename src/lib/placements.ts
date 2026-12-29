import type { Placement } from "@/db/schema";

/** Where a photo can be shown, in the words of the panel. */
export const PLACEMENTS: { key: Placement; label: string; hint: string }[] = [
  { key: "hero", label: "Start", hint: "Zdjęcia rozrzucone wokół nazwiska na górze strony." },
  { key: "gallery", label: "Galeria", hint: "Duże zdjęcia pod nagłówkiem, w tej kolejności." },
  { key: "hidden", label: "Ukryte", hint: "Nie ma ich na stronie głównej, ale zdjęcia z sesji widać na jej podstronie." },
];

/** Polish plural: 1 zmiana, 2 zmiany, 5 zmian. */
export function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return `${n} ${one}`;
  const isFew = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return `${n} ${isFew ? few : many}`;
}

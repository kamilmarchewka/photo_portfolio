/** A session is published once it has this many photos. Shared by server and client. */
export const MIN_SESSION_PHOTOS = 2;

export const sessionPath = (slug: string) => `/sesja/${slug}`;

/** Slug in a pathname, null for the home page, undefined for any other page. */
export function slugFromPath(pathname: string): string | null | undefined {
  if (pathname === "/") return null;
  return pathname.match(/^\/sesja\/([a-z0-9-]+)\/?$/)?.[1];
}

export function slugify(title: string) {
  return (
    title
      .toLowerCase()
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/, "") || "sesja"
  );
}

/** Polish plural: 1 zdjęcie, 2 zdjęcia, 5 zdjęć. */
export function photoCount(n: number) {
  if (n === 1) return "1 zdjęcie";
  const few = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return `${n} ${few ? "zdjęcia" : "zdjęć"}`;
}

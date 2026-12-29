import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Portfolio from "@/components/Portfolio";
import { getSiteContent, getSiteSettings } from "@/lib/content";
import { imageUrl } from "@/lib/images";

// Static, like the home page. Visitors who click a photo never load this route: Portfolio switches
// the view itself. It serves shared links, reloads and search engines.
const content = cache(getSiteContent);

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await content()).sessions.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const s = (await content()).sessions.find((x) => x.slug === slug);
  if (!s) return {};
  const cover = s.photos[0];
  return {
    title: s.title,
    description: s.description || undefined,
    openGraph: {
      title: s.title,
      description: s.description || undefined,
      images: [imageUrl(cover, cover.widths[Math.min(1, cover.widths.length - 1)])],
    },
  };
}

export default async function SessionPage({ params }: Props) {
  const { slug } = await params;
  const [settings, site] = await Promise.all([getSiteSettings(), content()]);
  if (!site.sessions.some((s) => s.slug === slug)) notFound();
  return <Portfolio settings={settings} {...site} initialSlug={slug} />;
}

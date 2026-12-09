import Portfolio from "@/components/Portfolio";
import { getPublishedPhotos, getSiteSettings } from "@/lib/content";

// Static page; the admin panel refreshes it with revalidatePath("/") after each change.
export default async function Home() {
  const [settings, { hero, gallery }] = await Promise.all([getSiteSettings(), getPublishedPhotos()]);
  return <Portfolio settings={settings} hero={hero} gallery={gallery} />;
}

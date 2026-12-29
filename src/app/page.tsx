import Portfolio from "@/components/Portfolio";
import { getSiteContent, getSiteSettings } from "@/lib/content";

// Static page; the admin panel refreshes it (see refreshSite in admin/actions.ts) after each change.
export default async function Home() {
  const [settings, content] = await Promise.all([getSiteSettings(), getSiteContent()]);
  return <Portfolio settings={settings} {...content} initialSlug={null} />;
}

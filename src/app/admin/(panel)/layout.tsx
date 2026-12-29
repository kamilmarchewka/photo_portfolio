import { requireAdmin } from "@/lib/dal";
import { getSiteSettings } from "@/lib/content";
import { logout } from "../login/actions";
import PanelNav from "./PanelNav";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const { name } = await getSiteSettings();
  return (
    <div className="adm-shell">
      <header className="adm-side">
        <b className="adm-name">{name}</b>
        <PanelNav />
        <div className="adm-side-end">
          <a className="adm-btn" href="/" target="_blank" rel="noreferrer">
            Zobacz stronę ↗
          </a>
          <form action={logout}>
            <button className="adm-btn">Wyloguj</button>
          </form>
        </div>
      </header>
      <main className="adm-main">{children}</main>
    </div>
  );
}

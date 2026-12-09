import Link from "next/link";
import { requireAdmin } from "@/lib/dal";
import { logout } from "../login/actions";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <header className="adm-top">
        <nav aria-label="Panel">
          <Link href="/admin">Zdjęcia</Link>
          <Link href="/admin/ustawienia">Ustawienia</Link>
          <a href="/" target="_blank" rel="noreferrer">Zobacz stronę ↗</a>
        </nav>
        <form action={logout}>
          <button className="adm-btn">Wyloguj</button>
        </form>
      </header>
      <main className="adm-main">{children}</main>
    </>
  );
}

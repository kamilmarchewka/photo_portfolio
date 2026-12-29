"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { hasUnsaved } from "./use-draft";

const LINKS = [
  { href: "/admin", label: "Zdjęcia" },
  { href: "/admin/sesje", label: "Sesje" },
  { href: "/admin/ustawienia", label: "Ustawienia" },
];

export default function PanelNav() {
  const path = usePathname();
  return (
    <nav aria-label="Panel">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={path === l.href ? "page" : undefined}
          onNavigate={(e) => {
            if (path !== l.href && hasUnsaved() && !window.confirm("Masz nieopublikowane zmiany. Wyjść bez nich?")) e.preventDefault();
          }}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

import type { Metadata } from "next";
import { requireAdmin } from "@/lib/dal";
import { getSiteSettings } from "@/lib/content";
import SettingsForm from "./SettingsForm";

export const metadata: Metadata = { title: "Ustawienia" };

export default async function SettingsPage() {
  await requireAdmin();
  const s = await getSiteSettings();
  return <SettingsForm initial={s} />;
}

"use client";

import { useActionState } from "react";
import { saveSettings } from "../../actions";
import type { SiteSettings } from "@/lib/content";

export default function SettingsForm({ initial }: { initial: SiteSettings }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  return (
    <form action={action} className="adm-card adm-form">
      <h1>Ustawienia strony</h1>
      <label>
        Imię i nazwisko
        <input name="name" defaultValue={initial.name} required maxLength={120} />
      </label>
      <label>
        Podpis pod imieniem
        <input name="tagline" defaultValue={initial.tagline} maxLength={200} />
      </label>
      <label>
        E-mail kontaktowy
        <input name="email" type="email" defaultValue={initial.email} maxLength={200} />
      </label>
      <label>
        Link do Instagrama
        <input name="instagram" type="url" placeholder="https://instagram.com/…" defaultValue={initial.instagram} />
      </label>
      {state?.error && <p className="adm-error" role="alert">{state.error}</p>}
      {state?.ok && <p className="adm-ok" role="status">Zapisano. Strona odświeży się przy następnej wizycie.</p>}
      <button className="adm-btn adm-btn-primary" disabled={pending}>
        {pending ? "Zapisywanie…" : "Zapisz"}
      </button>
    </form>
  );
}

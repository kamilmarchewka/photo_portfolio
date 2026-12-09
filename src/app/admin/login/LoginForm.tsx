"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="adm-card adm-login">
      <h1>Panel</h1>
      <label>
        Login
        <input name="username" autoComplete="username" required />
      </label>
      <label>
        Hasło
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state?.error && <p className="adm-error" role="alert">{state.error}</p>}
      <button className="adm-btn adm-btn-primary" disabled={pending}>
        {pending ? "Logowanie…" : "Zaloguj"}
      </button>
    </form>
  );
}

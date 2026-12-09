"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { verify } from "@node-rs/argon2";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { clientIp, isLockedOut, recordFailure, clearFailures } from "@/lib/rate-limit";

export type LoginState = { error?: string } | undefined;

const schema = z.object({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(1024),
});

function sameText(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Accepts the base64 form printed by `npm run hash-password`, or a raw $argon2id$ hash. */
function decodeHash(v: string | undefined) {
  if (!v) return undefined;
  return v.startsWith("$argon2") ? v : Buffer.from(v, "base64").toString("utf8");
}

const GENERIC = "Nieprawidłowy login lub hasło.";

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = schema.safeParse({
    username: form.get("username"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: GENERIC };

  const expectedUser = process.env.ADMIN_USERNAME;
  const hash = decodeHash(process.env.ADMIN_PASSWORD_HASH);
  if (!expectedUser || !hash) return { error: "Logowanie nie jest skonfigurowane (brak zmiennych środowiskowych)." };

  const ip = await clientIp();
  if (await isLockedOut(ip)) {
    return { error: "Za dużo nieudanych prób. Spróbuj ponownie za 15 minut." };
  }

  // Always run the hash check so timing doesn't reveal whether the login matched.
  const passwordOk = await verify(hash, parsed.data.password).catch(() => false);
  const userOk = sameText(parsed.data.username, expectedUser);

  if (!passwordOk || !userOk) {
    await recordFailure(ip);
    return { error: GENERIC };
  }

  await clearFailures(ip);
  const session = await getSession();
  session.isAdmin = true;
  session.loggedInAt = Date.now();
  await session.save();
  redirect("/admin");
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/admin/login");
}

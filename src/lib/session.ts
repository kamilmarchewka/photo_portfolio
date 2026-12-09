import "server-only";
import { cookies } from "next/headers";
import { getIronSession, type SessionOptions } from "iron-session";

export type AdminSession = { isAdmin?: boolean; loggedInAt?: number };

import { SESSION_COOKIE } from "./session-cookie";
export { SESSION_COOKIE };
const MAX_AGE = 60 * 60 * 24 * 7; // 7 dni

function options(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error("SESSION_SECRET musi mieć co najmniej 32 znaki.");
  }
  return {
    password,
    cookieName: SESSION_COOKIE,
    ttl: MAX_AGE,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: MAX_AGE,
    },
  };
}

export async function getSession() {
  return getIronSession<AdminSession>(await cookies(), options());
}

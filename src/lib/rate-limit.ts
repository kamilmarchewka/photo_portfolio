import "server-only";
import { and, eq, gt, lt, count } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

export async function clientIp() {
  const h = await headers();
  return (
    // Set by Netlify itself, so a client cannot forge it (unlike x-real-ip).
    h.get("x-nf-client-connection-ip") ??
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

export async function isLockedOut(ip: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  const [row] = await db()
    .select({ n: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ip, ip), gt(loginAttempts.createdAt, since)));
  return (row?.n ?? 0) >= MAX_FAILURES;
}

export async function recordFailure(ip: string) {
  const d = db();
  await d.insert(loginAttempts).values({ ip });
  // Housekeeping: drop entries older than a day.
  await d
    .delete(loginAttempts)
    .where(lt(loginAttempts.createdAt, new Date(Date.now() - 24 * 3600 * 1000)));
}

export async function clearFailures(ip: string) {
  await db().delete(loginAttempts).where(eq(loginAttempts.ip, ip));
}

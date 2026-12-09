import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return drizzle(neon(url), { schema });
}

let instance: ReturnType<typeof create> | undefined;

/** Returns the database client, or null when DATABASE_URL is not set. */
export function getDb() {
  if (instance === undefined) instance = create();
  return instance;
}

/** Same as getDb(), but throws when the database is not configured. */
export function db() {
  const d = getDb();
  if (!d) throw new Error("DATABASE_URL nie jest ustawiony.");
  return d;
}

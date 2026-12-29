import {
  pgTable,
  text,
  integer,
  timestamp,
  uuid,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

/** Where a photo is shown on the public page. */
export type Placement = "hero" | "gallery" | "hidden";
export type Orientation = "portrait" | "landscape";

/** A photo session with its own public page (/sesja/<slug>). */
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Set once from the title, so shared links keep working after a rename. */
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  year: text("year").notNull().default(""),
  description: text("description").notNull().default(""),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").primaryKey(),
    /** Widths (px) of the stored WebP/JPEG variants, ascending. */
    widths: jsonb("widths").$type<number[]>().notNull(),
    ext: text("ext").$type<"webp" | "jpg">().notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    orientation: text("orientation").$type<Orientation>().notNull(),
    placement: text("placement").$type<Placement>().notNull().default("gallery"),
    position: integer("position").notNull().default(0),
    title: text("title").notNull().default(""),
    year: text("year").notNull().default(""),
    alt: text("alt").notNull().default(""),
    camera: text("camera").notNull().default(""),
    lens: text("lens").notNull().default(""),
    /** Session the photo belongs to and, on the home page, links to. */
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    sessionPosition: integer("session_position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("photos_placement_position_idx").on(t.placement, t.position),
    index("photos_session_idx").on(t.sessionId, t.sessionPosition),
  ],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Failed login attempts, used for rate limiting. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    ip: text("ip").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_ip_created_idx").on(t.ip, t.createdAt)],
);

export type Photo = typeof photos.$inferSelect;
export type Session = typeof sessions.$inferSelect;

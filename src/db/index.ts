import "server-only";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

/**
 * Database connection.
 * - DATABASE_URL set  → Neon Postgres (serverless HTTP driver). Use this on Vercel.
 * - DATABASE_URL unset → PGlite, an embedded Postgres stored in ./.data/pglite. Zero setup for local runs.
 * Both run the same migrations and the same Drizzle schema. On first use the DB is migrated and,
 * if empty, filled with demo data.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "src", "db", "migrations");

type Holder = { db?: DB; ready?: Promise<DB> };
const g = globalThis as unknown as { __spotterDb?: Holder };
const holder: Holder = (g.__spotterDb ??= {});

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { migrate } = await import("drizzle-orm/neon-http/migrator");
    const db = drizzle(neon(url), { schema });
    // On Vercel the tables are created once with `npm run db:setup`; skip the migration files at runtime
    // (they may not be bundled, and checking them slows every cold start). Set RUN_MIGRATIONS=1 to force.
    if (!process.env.VERCEL || process.env.RUN_MIGRATIONS === "1") await migrate(db, { migrationsFolder: MIGRATIONS });
    return db as unknown as DB;
  }
  // Vercel's disk is read-only: the embedded local database can't work there.
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. In Vercel: Project → Storage → connect a Neon database, then redeploy.");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as DB;
}

/** Returns the ready database (migrated, seeded on first run). */
export function getDb(): Promise<DB> {
  holder.ready ??= (async () => {
    const db = await connect();
    const { seedIfEmpty } = await import("./seed");
    await seedIfEmpty(db);
    const { applyLocale } = await import("../lib/settings");
    await applyLocale(db);
    holder.db = db;
    return db;
  })().catch((e) => {
    holder.ready = undefined;
    throw e;
  });
  return holder.ready;
}

export { schema };

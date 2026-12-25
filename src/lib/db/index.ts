import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";

type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const globalForDb = globalThis as typeof globalThis & {
  aiStudioPool?: Pool;
  aiStudioDb?: Database;
};

export function getDb(): Database {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to use the database.");
  }

  if (!globalForDb.aiStudioPool) {
    globalForDb.aiStudioPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  globalForDb.aiStudioDb ??= drizzle(globalForDb.aiStudioPool, { schema });
  return globalForDb.aiStudioDb;
}

export function closeDb() {
  return globalForDb.aiStudioPool?.end();
}

export async function withUserContext<T>(
  userId: string,
  callback: (transaction: Transaction) => Promise<T>,
): Promise<T> {
  return getDb().transaction(async (transaction) => {
    await transaction.execute(
      sql`select set_config('app.user_id', ${userId}, true)`,
    );
    return callback(transaction);
  });
}

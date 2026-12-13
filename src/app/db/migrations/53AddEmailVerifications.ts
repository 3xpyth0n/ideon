import { Kysely, sql } from "kysely";
import type { database } from "@lib/types/db";

export async function up(db: Kysely<database>): Promise<void> {
  // The table from the initial schema was never used and requires a user id
  await db.schema.dropTable("emailVerifications").ifExists().execute();

  await db.schema
    .createTable("emailVerifications")
    .addColumn("id", "text", (col) => col.primaryKey())
    .addColumn("email", "text", (col) => col.notNull())
    .addColumn("userId", "text", (col) =>
      col.references("users.id").onDelete("cascade"),
    )
    .addColumn("codeHash", "text", (col) => col.notNull())
    .addColumn("attempts", "integer", (col) => col.notNull().defaultTo(0))
    .addColumn("expiresAt", "bigint", (col) => col.notNull())
    .addColumn("createdAt", "text", (col) =>
      col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`),
    )
    .execute();
}

export async function down(db: Kysely<database>): Promise<void> {
  await db.schema.dropTable("emailVerifications").ifExists().execute();
}

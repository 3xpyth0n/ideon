import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, it, expect, vi } from "vitest";
import { getDb, getPostgresConfig } from "./db";

describe("getPostgresConfig", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("does not use TLS by default", () => {
    vi.stubEnv("DB_SSL", "");
    expect(getPostgresConfig().ssl).toBeUndefined();
  });

  it("verifies the server certificate when TLS is enabled", () => {
    vi.stubEnv("DB_SSL", "true");
    expect(getPostgresConfig().ssl).toEqual({ rejectUnauthorized: true });
  });

  it("trusts the configured CA certificate", () => {
    const caPath = path.join(os.tmpdir(), `ideon-ca-${process.pid}.pem`);
    fs.writeFileSync(caPath, "test-ca");
    vi.stubEnv("DB_SSL", "true");
    vi.stubEnv("DB_SSL_CA", caPath);
    try {
      expect(getPostgresConfig().ssl).toEqual({
        rejectUnauthorized: true,
        ca: "test-ca",
      });
    } finally {
      fs.rmSync(caPath);
    }
  });

  it("only skips verification when explicitly asked to", () => {
    vi.stubEnv("DB_SSL", "true");
    vi.stubEnv("DB_SSL_REJECT_UNAUTHORIZED", "false");
    expect(getPostgresConfig().ssl).toEqual({ rejectUnauthorized: false });
  });
});

describe("database integration", () => {
  it("should be able to query the users table in-memory", async () => {
    const db = getDb();
    const result = await db
      .selectFrom("users")
      .select(({ fn }) => fn.count<number>("id").as("count"))
      .executeTakeFirst();

    // Should be 0 since it's a fresh in-memory DB
    expect(Number(result?.count || 0)).toBe(0);
  });

  it("should be able to insert and retrieve a user", async () => {
    const db = getDb();
    const testUser = {
      id: "test-user-id",
      email: "test@example.com",
      username: "testuser",
      displayName: "Test User",
      role: "member" as const,
      color: "#000000",
      createdAt: new Date().toISOString(),
    };

    await db.insertInto("users").values(testUser).execute();

    const user = await db
      .selectFrom("users")
      .selectAll()
      .where("id", "=", "test-user-id")
      .executeTakeFirst();
    expect(user).toBeDefined();
    expect(user?.email).toBe("test@example.com");
  });
});

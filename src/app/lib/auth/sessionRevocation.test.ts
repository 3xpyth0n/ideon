import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextAuthConfig } from "next-auth";
import type { JWT } from "next-auth/jwt";
import { getDb } from "@lib/db";

const captured = vi.hoisted(() => ({
  factory: null as null | (() => Promise<unknown>),
}));

vi.mock("next-auth", () => ({
  default: vi.fn((factory: () => Promise<unknown>) => {
    captured.factory = factory;
    return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() };
  }),
  CredentialsSignin: class extends Error {},
}));

const USER_ID = "session-revocation-admin";

type JwtCallback = NonNullable<NonNullable<NextAuthConfig["callbacks"]>["jwt"]>;

let jwtCallback: JwtCallback;

function refreshSession(token: JWT) {
  return jwtCallback({ token } as Parameters<JwtCallback>[0]);
}

describe("session refresh", () => {
  beforeAll(async () => {
    await import("@auth");
    const config = (await captured.factory!()) as NextAuthConfig;
    jwtCallback = config.callbacks!.jwt!;
  });

  beforeEach(async () => {
    const db = getDb();
    await db.deleteFrom("users").where("id", "=", USER_ID).execute();
    await db
      .insertInto("users")
      .values({
        id: USER_ID,
        email: `${USER_ID}@example.com`,
        username: USER_ID,
        role: "admin",
        createdAt: new Date().toISOString(),
      })
      .execute();
  });

  it("applies a demotion to an already issued session", async () => {
    await getDb()
      .updateTable("users")
      .set({ role: "member" })
      .where("id", "=", USER_ID)
      .execute();

    const token = await refreshSession({ id: USER_ID, role: "admin" });

    expect(token?.role).toBe("member");
  });

  it("applies a promotion to an already issued session", async () => {
    const token = await refreshSession({ id: USER_ID, role: "member" });

    expect(token?.role).toBe("admin");
  });

  it("ends the session of a deleted account", async () => {
    await getDb().deleteFrom("users").where("id", "=", USER_ID).execute();

    expect(await refreshSession({ id: USER_ID, role: "admin" })).toBeNull();
  });

  it("falls back to the token subject when the id is missing", async () => {
    const token = await refreshSession({ sub: USER_ID, role: "member" });

    expect(token?.role).toBe("admin");
  });

  it("ends a session that identifies no account", async () => {
    expect(await refreshSession({ role: "admin" })).toBeNull();
  });
});

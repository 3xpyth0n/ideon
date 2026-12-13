import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getDb, runTransaction } from "@lib/db";
import { PATCH } from "@/api/account/route";
import { POST } from "@/api/auth/register/route";

const mail = vi.hoisted(() => ({
  codes: new Map<string, string>(),
  delivered: true,
}));
const session = vi.hoisted(() => ({ userId: "" }));

vi.mock("@lib/email", () => ({
  sendVerificationCodeEmail: vi.fn(async (email: string, code: string) => {
    mail.codes.set(email, code);
    return mail.delivered;
  }),
}));
vi.mock("@auth", () => ({
  getAuthUser: vi.fn(async () =>
    session.userId ? { id: session.userId, role: "member" } : null,
  ),
}));
vi.mock("@lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@lib/account-credentials", () => ({
  assertCredentialChangeAllowed: vi.fn(),
}));

vi.stubEnv("SECRET_KEY", "email-verification-test-secret");

const MEMBER_ID = "email-verification-member";
const OLD = "member@example.com";
const NEW = "somebody.else@example.com";

type Handler = typeof PATCH;

async function call(handler: Handler, method: string, body: object) {
  const req = new NextRequest("http://localhost/api", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const res = await handler(req, { params: Promise.resolve({}) });
  return { status: res.status, body: await res.json() };
}

const changeEmail = (verificationCode?: string) =>
  call(PATCH, "PATCH", { email: NEW, verificationCode });

const register = (verificationCode?: string) =>
  call(POST, "POST", {
    email: NEW,
    username: "newcomer",
    password: "a-long-password",
    verificationCode,
  });

const wrongCode = () =>
  mail.codes.get(NEW) === "000000" ? "111111" : "000000";

function emailOf(id: string) {
  return getDb()
    .selectFrom("users")
    .select("email")
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
}

function accountsWith(email: string) {
  return getDb()
    .selectFrom("users")
    .select("id")
    .where("email", "=", email)
    .execute();
}

beforeEach(async () => {
  mail.codes.clear();
  mail.delivered = true;
  session.userId = MEMBER_ID;

  await runTransaction(getDb(), async (trx) => {
    await trx.deleteFrom("emailVerifications").execute();
    await trx.deleteFrom("users").where("email", "in", [OLD, NEW]).execute();
    await trx.deleteFrom("systemSettings").execute();
    await trx
      .insertInto("systemSettings")
      .values({
        id: "settings",
        installed: 1,
        publicRegistrationEnabled: 1,
        ssoRegistrationEnabled: 0,
        passwordLoginEnabled: 1,
        authProvidersJson: "{}",
      })
      .execute();
    await trx
      .insertInto("users")
      .values({
        id: MEMBER_ID,
        email: OLD,
        username: MEMBER_ID,
        role: "member",
        createdAt: new Date().toISOString(),
      })
      .execute();
  });
});

describe("changing the account email", () => {
  it("keeps the old address until the code is entered", async () => {
    const res = await changeEmail();

    expect(res.body).toEqual({ verificationRequired: true });
    expect((await emailOf(MEMBER_ID)).email).toBe(OLD);
  });

  it("saves the new address with the code sent to it", async () => {
    await changeEmail();
    const res = await changeEmail(mail.codes.get(NEW));

    expect(res.body).toEqual({ success: true });
    expect((await emailOf(MEMBER_ID)).email).toBe(NEW);
  });

  it("refuses a wrong code", async () => {
    await changeEmail();
    const res = await changeEmail(wrongCode());

    expect(res.status).toBe(400);
    expect((await emailOf(MEMBER_ID)).email).toBe(OLD);
  });

  it("refuses the right code after five wrong ones", async () => {
    await changeEmail();
    for (let i = 0; i < 5; i++) await changeEmail(wrongCode());

    expect((await changeEmail(mail.codes.get(NEW))).status).toBe(400);
  });

  it("refuses an expired code", async () => {
    await changeEmail();
    await getDb()
      .updateTable("emailVerifications")
      .set({ expiresAt: Date.now() - 1 })
      .execute();

    expect((await changeEmail(mail.codes.get(NEW))).status).toBe(400);
  });

  it("refuses a code requested for a registration", async () => {
    session.userId = "";
    await register();
    session.userId = MEMBER_ID;

    expect((await changeEmail(mail.codes.get(NEW))).status).toBe(400);
  });

  it("fails when the code cannot be sent", async () => {
    mail.delivered = false;

    expect((await changeEmail()).status).toBe(503);
    expect((await emailOf(MEMBER_ID)).email).toBe(OLD);
  });
});

describe("public registration", () => {
  beforeEach(() => {
    session.userId = "";
  });

  it("creates no account before the code is entered", async () => {
    const res = await register();

    expect(res.body).toEqual({ verificationRequired: true });
    expect(await accountsWith(NEW)).toHaveLength(0);
  });

  it("creates the account with the code sent to the address", async () => {
    await register();
    const res = await register(mail.codes.get(NEW));

    expect(res.body).toEqual({ success: true });
    expect(await accountsWith(NEW)).toHaveLength(1);
  });

  it("creates no account with a wrong code", async () => {
    await register();

    expect((await register(wrongCode())).status).toBe(400);
    expect(await accountsWith(NEW)).toHaveLength(0);
  });
});

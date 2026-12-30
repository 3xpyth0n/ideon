import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from "vitest";
import { getDb } from "@lib/db";
import { DELETE } from "./route";

vi.mock("@auth", () => ({ getAuthUser: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue({
    get: vi.fn().mockReturnValue("127.0.0.1"),
  }),
}));

import { getAuthUser } from "@auth";

const ADMIN_ID = "user-delete-admin";
const MEMBER_ID = "user-delete-member";

const revokeUserEverywhere = vi.fn();

function deleteUser(id: string) {
  return DELETE(
    new NextRequest(`http://localhost/api/users/${id}`, { method: "DELETE" }),
    { params: Promise.resolve({ id }) },
  );
}

describe("DELETE /api/users/[id]", () => {
  beforeEach(async () => {
    const db = getDb();
    await db
      .deleteFrom("users")
      .where("id", "in", [ADMIN_ID, MEMBER_ID])
      .execute();
    await db
      .insertInto("users")
      .values(
        [ADMIN_ID, MEMBER_ID].map((id) => ({
          id,
          email: `${id}@example.com`,
          username: id,
          role: id === ADMIN_ID ? ("admin" as const) : ("member" as const),
          createdAt: new Date().toISOString(),
        })),
      )
      .execute();
    revokeUserEverywhere.mockReset();
    globalThis.revokeUserEverywhere = revokeUserEverywhere;
  });

  afterEach(() => {
    delete (globalThis as { revokeUserEverywhere?: unknown })
      .revokeUserEverywhere;
  });

  it("closes the realtime connections of the deleted account", async () => {
    (getAuthUser as Mock).mockResolvedValue({ id: ADMIN_ID, role: "admin" });

    expect((await deleteUser(MEMBER_ID)).status).toBe(200);
    expect(revokeUserEverywhere).toHaveBeenCalledExactlyOnceWith(MEMBER_ID);
  });

  it("keeps connections open when the deletion is refused", async () => {
    (getAuthUser as Mock).mockResolvedValue({ id: MEMBER_ID, role: "member" });

    expect((await deleteUser(ADMIN_ID)).status).toBe(401);
    expect(revokeUserEverywhere).not.toHaveBeenCalled();
  });
});

import type { IncomingMessage } from "http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@lib/db";

const getToken = vi.hoisted(() => vi.fn());
vi.mock("next-auth/jwt", () => ({ getToken }));

import { validateWebsocketRequest } from "./ws-auth";

const OWNER_ID = "ws-auth-owner";
const EDITOR_ID = "ws-auth-editor";
const PROJECT_ID = "ws-auth-project";

function connectAs(userId: string, docName = `project-${PROJECT_ID}`) {
  getToken.mockResolvedValue({ sub: userId });
  return validateWebsocketRequest({ headers: {} } as IncomingMessage, docName);
}

describe("validateWebsocketRequest", () => {
  beforeEach(async () => {
    vi.stubEnv("SECRET_KEY", "test-secret");
    const db = getDb();
    const now = new Date().toISOString();
    await db
      .deleteFrom("projectCollaborators")
      .where("projectId", "=", PROJECT_ID)
      .execute();
    await db.deleteFrom("projects").where("id", "=", PROJECT_ID).execute();
    await db
      .deleteFrom("users")
      .where("id", "in", [OWNER_ID, EDITOR_ID])
      .execute();
    await db
      .insertInto("users")
      .values(
        [OWNER_ID, EDITOR_ID].map((id) => ({
          id,
          email: `${id}@example.com`,
          username: id,
          role: "member" as const,
          createdAt: now,
        })),
      )
      .execute();
    await db
      .insertInto("projects")
      .values({
        id: PROJECT_ID,
        name: "Realtime access",
        description: null,
        ownerId: OWNER_ID,
        folderId: null,
        currentStateId: null,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await db
      .insertInto("projectCollaborators")
      .values({
        projectId: PROJECT_ID,
        userId: EDITOR_ID,
        role: "editor",
        createdAt: now,
      })
      .execute();
  });

  it.each([OWNER_ID, EDITOR_ID])("accepts the active member %s", async (id) => {
    expect(await connectAs(id)).toBe(id);
  });

  it.each([OWNER_ID, EDITOR_ID])(
    "refuses %s once the account is deleted",
    async (id) => {
      await getDb().deleteFrom("users").where("id", "=", id).execute();

      expect(await connectAs(id)).toBeNull();
      expect(await connectAs(id, `project-${PROJECT_ID}-access`)).toBeNull();
    },
  );
});

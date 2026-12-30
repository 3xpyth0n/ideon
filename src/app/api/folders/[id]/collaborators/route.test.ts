import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from "vitest";
import { getDb } from "@lib/db";
import { DELETE } from "./route";

vi.mock("@auth", () => ({ getAuthUser: vi.fn() }));

import { getAuthUser } from "@auth";

const FOLDER_ID = "66666666-7777-4888-8999-aaaaaaaaaaaa";
const OWNER_ID = "folder-owner";
const MEMBER_ID = "folder-member";
const OUTSIDER_ID = "folder-outsider";

const refreshUserEverywhere = vi.fn();

function removeMember(actorId: string) {
  (getAuthUser as Mock).mockResolvedValue({ id: actorId, role: "member" });
  return DELETE(
    new NextRequest(
      `http://localhost/api/folders/${FOLDER_ID}/collaborators?userId=${MEMBER_ID}`,
      { method: "DELETE" },
    ),
    { params: Promise.resolve({ id: FOLDER_ID }) },
  );
}

describe("DELETE /api/folders/[id]/collaborators", () => {
  beforeEach(async () => {
    const db = getDb();
    const now = new Date().toISOString();
    await db
      .deleteFrom("folderCollaborators")
      .where("folderId", "=", FOLDER_ID)
      .execute();
    await db.deleteFrom("folders").where("id", "=", FOLDER_ID).execute();
    await db
      .insertInto("folders")
      .values({
        id: FOLDER_ID,
        name: "Shared folder",
        ownerId: OWNER_ID,
        parentFolderId: null,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await db
      .insertInto("folderCollaborators")
      .values({
        folderId: FOLDER_ID,
        userId: MEMBER_ID,
        role: "editor",
        createdAt: now,
      })
      .execute();
    refreshUserEverywhere.mockReset();
    globalThis.refreshUserEverywhere = refreshUserEverywhere;
  });

  afterEach(() => {
    delete (globalThis as { refreshUserEverywhere?: unknown })
      .refreshUserEverywhere;
  });

  it("rechecks the open connections of a removed member", async () => {
    expect((await removeMember(OWNER_ID)).status).toBe(200);
    expect(refreshUserEverywhere).toHaveBeenCalledExactlyOnceWith(MEMBER_ID);
  });

  it("leaves connections alone when the removal is refused", async () => {
    expect((await removeMember(OUTSIDER_ID)).status).toBe(403);
    expect(refreshUserEverywhere).not.toHaveBeenCalled();
  });
});

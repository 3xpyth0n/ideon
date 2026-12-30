import { EventEmitter } from "events";
import type { IncomingMessage } from "http";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { WebSocket } from "ws";
import * as Y from "yjs";
import * as encoding from "lib0/encoding";
import * as syncProtocol from "y-protocols/sync";
import { v4 as uuidv4 } from "uuid";
import {
  auditRejectedWrite,
  closeUserConnections,
  docs,
  setupWSConnection,
} from "./utils";
import { appendAuditEvent } from "../../app/lib/audit-trail";

vi.mock("../../app/lib/audit-trail", () => ({
  appendAuditEvent: vi.fn(() => Promise.resolve()),
}));

const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";

class FakeSocket extends EventEmitter {
  readyState = 1;
  userRole = "editor";
  binaryType = "";
  send = vi.fn();
  ping = vi.fn();
  close = vi.fn(() => {
    this.readyState = 2;
  });
  constructor(readonly userId: string) {
    super();
  }
}

function connect(docName: string, userId: string) {
  const socket = new FakeSocket(userId);
  setupWSConnection(socket as unknown as WebSocket, {} as IncomingMessage, {
    docName,
  });
  return socket;
}

function blockUpdate(blockId: string) {
  const source = new Y.Doc();
  source.getMap("blocks").set(blockId, { id: blockId });
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0);
  syncProtocol.writeUpdate(encoder, Y.encodeStateAsUpdate(source));
  return Buffer.from(encoding.toUint8Array(encoder));
}

function projectDocName(): string {
  return `project-${uuidv4()}`;
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllTimers();
});

describe("auditRejectedWrite", () => {
  it("audits a rejected write from a read-only connection", () => {
    const docName = projectDocName();
    const projectId = docName.replace("project-", "");

    auditRejectedWrite(docName, USER_A, "viewer", "read-only connection");

    expect(appendAuditEvent).toHaveBeenCalledTimes(1);
    const call = vi.mocked(appendAuditEvent).mock.calls[0][0];
    expect(call.action).toBe("graph.write_rejected");
    expect(call.projectId).toBe(projectId);
    expect(call.userId).toBe(USER_A);
    expect(call.entityType).toBe("project");
    expect(call.entityId).toBe(projectId);
    expect(call.metadata).toEqual({
      role: "viewer",
      reason: "read-only connection",
    });
  });

  it("audits a rejected write from a connection without role", () => {
    const docName = projectDocName();

    auditRejectedWrite(docName, null, null, "missing role");

    expect(appendAuditEvent).toHaveBeenCalledTimes(1);
    const call = vi.mocked(appendAuditEvent).mock.calls[0][0];
    expect(call.userId).toBeNull();
    expect(call.metadata).toEqual({ role: null, reason: "missing role" });
  });

  it("ignores access channels and non-project docs", () => {
    const projectId = uuidv4();
    auditRejectedWrite(
      `project-${projectId}-access`,
      USER_A,
      "viewer",
      "read-only connection",
    );
    auditRejectedWrite(
      "user-settings",
      USER_A,
      "viewer",
      "read-only connection",
    );

    expect(appendAuditEvent).not.toHaveBeenCalled();
  });
});

describe("closeUserConnections", () => {
  it("closes every connection of the user and leaves the others open", () => {
    const first = projectDocName();
    const second = projectDocName();
    const sockets = [
      connect(first, USER_A),
      connect(`${first}-access`, USER_A),
      connect(second, USER_A),
    ];
    const other = connect(first, USER_B);

    closeUserConnections(USER_A, 4003, "Access Revoked");

    for (const socket of sockets) {
      expect(socket.close).toHaveBeenCalledWith(4003, "Access Revoked");
    }
    expect(other.close).not.toHaveBeenCalled();

    for (const socket of [...sockets, other]) socket.emit("close");
  });

  it("ignores edits sent after the connection was closed", async () => {
    const docName = projectDocName();
    const socket = connect(docName, USER_A);
    const blocks = docs.get(docName)!.getMap("blocks");

    socket.emit("message", blockUpdate("before"));
    await vi.waitFor(() => expect(blocks.has("before")).toBe(true));

    closeUserConnections(USER_A, 4003, "Access Revoked");
    socket.emit("message", blockUpdate("after"));

    expect(blocks.has("after")).toBe(false);
    socket.emit("close");
  });
});

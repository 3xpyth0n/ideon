import { afterCommit } from "./db";

type RealtimeAccessGlobals = {
  kickUser?: (projectId: string, userId: string) => void;
  refreshUserAccess?: (projectId: string, userId: string) => void;
  revokeUserEverywhere?: (userId: string) => void;
  refreshUserEverywhere?: (userId: string) => void;
};

function realtimeGlobals(): RealtimeAccessGlobals {
  return globalThis as unknown as RealtimeAccessGlobals;
}

export function revokeRealtimeAccess(projectId: string, userId: string) {
  afterCommit(() => realtimeGlobals().kickUser?.(projectId, userId));
}

export function refreshRealtimeAccess(projectId: string, userId: string) {
  afterCommit(() => realtimeGlobals().refreshUserAccess?.(projectId, userId));
}

export function revokeAllRealtimeAccess(userId: string) {
  afterCommit(() => realtimeGlobals().revokeUserEverywhere?.(userId));
}

export function refreshAllRealtimeAccess(userId: string) {
  afterCommit(() => realtimeGlobals().refreshUserEverywhere?.(userId));
}

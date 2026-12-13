import type {
  ColumnType,
  Generated,
  Selectable,
  Insertable,
  Updateable,
} from "kysely";

export type User = Selectable<usersTable>;
export type NewUser = Insertable<usersTable>;
export type UserUpdate = Updateable<usersTable>;

export type Project = Selectable<projectsTable>;
export type NewProject = Insertable<projectsTable>;
export type ProjectUpdate = Updateable<projectsTable>;
export type ProjectRepositorySync = Selectable<projectRepositorySyncsTable>;
export type NewProjectRepositorySync = Insertable<projectRepositorySyncsTable>;

export type Folder = Selectable<foldersTable>;
export type NewFolder = Insertable<foldersTable>;
export type FolderUpdate = Updateable<foldersTable>;

export type FolderCollaborator = Selectable<folderCollaboratorsTable>;
export type NewFolderCollaborator = Insertable<folderCollaboratorsTable>;

export type ProjectStar = Selectable<projectStarsTable>;
export type NewProjectStar = Insertable<projectStarsTable>;

export type Block = Selectable<blocksTable>;
export type NewBlock = Insertable<blocksTable>;
export type BlockUpdate = Updateable<blocksTable>;

export type BlockReaction = Selectable<blockReactionsTable>;
export type NewBlockReaction = Insertable<blockReactionsTable>;

export type Link = Selectable<linksTable>;
export type NewLink = Insertable<linksTable>;

export type LinkPreview = Selectable<linkPreviewsTable>;
export type NewLinkPreview = Insertable<linkPreviewsTable>;
export type LinkPreviewUpdate = Updateable<linkPreviewsTable>;

export type ProjectCollaborator = Selectable<projectCollaboratorsTable>;
export type NewProjectCollaborator = Insertable<projectCollaboratorsTable>;

export type AutomationRule = Selectable<automationRulesTable>;
export type NewAutomationRule = Insertable<automationRulesTable>;
export type AutomationRuleUpdate = Updateable<automationRulesTable>;

export type AutomationLog = Selectable<automationLogsTable>;
export type NewAutomationLog = Insertable<automationLogsTable>;

export type BlockAutomationState = Selectable<blockAutomationStatesTable>;
export type NewBlockAutomationState = Insertable<blockAutomationStatesTable>;
export type BlockAutomationStateUpdate = Updateable<blockAutomationStatesTable>;

export type ProjectRequest = Selectable<projectRequestsTable>;
export type NewProjectRequest = Insertable<projectRequestsTable>;

export interface usersTable {
  id: Generated<string>;
  email: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  color: string | null;
  passwordHash: string | null;
  role: "superadmin" | "admin" | "member";
  lastOnline: ColumnType<Date, Date | string | undefined, Date | string>;
  invitedByUserId: string | null;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
  vimMode: number | null; // 0 or 1
}

export interface foldersTable {
  id: Generated<string>;
  name: string;
  ownerId: string;
  parentFolderId: string | null;
  isStarred: ColumnType<number, number | undefined, number>;
  deletedAt: ColumnType<
    Date | null,
    Date | string | null | undefined,
    Date | string | null
  >;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
  updatedAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface folderCollaboratorsTable {
  folderId: string;
  userId: string;
  role: "owner" | "admin" | "editor" | "viewer";
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface projectsTable {
  id: Generated<string>;
  name: string;
  description: string | null;
  ownerId: string;
  folderId: string | null;
  currentStateId: string | null;
  shareToken: string | null;
  shareEnabled: number | null; // 0 or 1
  shareCreatedAt: ColumnType<
    Date,
    Date | string | undefined,
    Date | string
  > | null;
  deletedAt: ColumnType<Date, Date | string | undefined, Date | string> | null;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
  updatedAt: ColumnType<Date, Date | string | undefined, Date | string>;
  acceptedAt: ColumnType<Date, Date | string | undefined, Date | string> | null;
  lastOpenedAt: ColumnType<
    Date,
    Date | string | undefined,
    Date | string
  > | null;
}

export interface projectStarsTable {
  projectId: string;
  userId: string;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface projectCollaboratorsTable {
  projectId: string;
  userId: string;
  role: "owner" | "editor" | "viewer";
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface projectRepositorySyncsTable {
  projectId: string;
  remoteProjectId: string;
  repositoryUrl: string | null;
  repositoryUsername: string | null;
  branch: string | null;
  repositoryPath: string;
  lastSyncedCommit: string | null;
  baseManifest: string | null;
  blockIdMap: string;
  linkIdMap: string;
  updatedAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface blocksTable {
  id: Generated<string>;
  projectId: string;
  blockType:
    | "text"
    | "link"
    | "file"
    | "core"
    | "github"
    | "palette"
    | "contact"
    | "video"
    | "snippet"
    | "checklist"
    | "kanban"
    | "sketch"
    | "shell"
    | "folder"
    | "vercel"
    | "frame"
    | "webhook"
    | "cron"
    | "latex"
    | "mermaid"
    | "calendar"
    | "subcanvas"
    | "database"
    | "aframe"
    | "plantuml";
  metadata: string; // JSON string
  parentBlockId: string | null;
  positionX: number;
  positionY: number;
  ownerId: string;
  content: string | null;
  data: string; // JSON string
  width: number | null;
  height: number | null;
  selected: number; // 0 or 1
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
  updatedAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface linksTable {
  id: Generated<string>;
  projectId: string;
  source: string;
  target: string;
  sourceHandle: string | null;
  targetHandle: string | null;
  type: string | null;
  animated: number; // 0 or 1
  sourceX: number | null;
  sourceY: number | null;
  targetX: number | null;
  targetY: number | null;
  sourceOrientation: string | null;
  targetOrientation: string | null;
  data: string | null; // JSON string
  label: string | null;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
  updatedAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface blockReactionsTable {
  id: Generated<string>;
  blockId: string;
  userId: string;
  emoji: string;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface linkPreviewsTable {
  id: Generated<string>;
  blockId: string;
  url: string;
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  fetchedAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface blockSnapshotsTable {
  id: Generated<string>;
  blockId: string;
  content: string | null;
  data: string; // JSON string
  metadata: string; // JSON string
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface invitationsTable {
  id: Generated<string>;
  email: string;
  token: string;
  role: "admin" | "member";
  invitedBy: string;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
  expiresAt: ColumnType<Date, Date | string | undefined, Date | string>;
  acceptedAt: ColumnType<Date, Date | string | undefined, Date | string> | null;
}

export interface temporalStatesTable {
  id: Generated<string>;
  projectId: string;
  parentId: string | null; // Reserved: column kept in schema, reconstruction no longer walks the chain
  authorId: string;
  intent: string;
  diff: string; // JSON patch or similar
  isSnapshot: number; // 0 or 1
  isAuto: number; // 0 or 1
  timestamp: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface systemSettingsTable {
  id: string;
  installed: number;
  publicRegistrationEnabled: number;
  ssoRegistrationEnabled: number;
  passwordLoginEnabled: number;
  authProvidersJson: string;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface sessionsTable {
  id: string;
  userId: string;
  expiresAt: number;
}

export interface emailVerificationsTable {
  id: string;
  email: string;
  userId: string | null;
  codeHash: string;
  attempts: Generated<number>;
  expiresAt: number;
  createdAt: Generated<string>;
}

export interface passwordResetsTable {
  id: string;
  userId: string;
  token: string;
  expiresAt: number;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface auditLogsTable {
  id: string;
  userId: string | null;
  action: string;
  ipAddress: string | null;
  status: string;
  metadata: ColumnType<string, string | undefined, string>;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface auditEventsTable {
  id: string;
  projectId: string | null;
  userId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string;
  metadata: ColumnType<string, string | undefined, string>;
  prevHash: string | null;
  hash: string;
  createdAt: string;
}

export interface sealedStatesTable {
  id: string;
  projectId: string;
  stateId: string;
  authorId: string;
  stateHash: string;
  summary: ColumnType<string, string | undefined, string>;
  createdAt: string;
}

export interface accountsTable {
  id: Generated<string>;
  userId: string;
  provider: string;
  providerAccountId: string;
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  scope: string | null;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface magicLinksTable {
  id: string;
  email: string;
  token: string;
  expiresAt: ColumnType<Date, Date | string | undefined, Date | string>;
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface rateLimitsTable {
  key: string;
  points: number;
  expire: number;
}

import type { userGitTokensTable } from "./userGitTokens.ts";
import type { userVercelTokensTable } from "./userVercelTokens.ts";
import type { userVercelProjectsTable } from "./userVercelProjects.ts";
import type { apiKeysTable } from "./apiKeys.ts";

export interface database {
  users: usersTable;
  folders: foldersTable;
  folderCollaborators: folderCollaboratorsTable;
  projects: projectsTable;
  projectRepositorySyncs: projectRepositorySyncsTable;
  projectStars: projectStarsTable;
  projectCollaborators: projectCollaboratorsTable;
  blocks: blocksTable;
  links: linksTable;
  blockSnapshots: blockSnapshotsTable;
  systemSettings: systemSettingsTable;
  sessions: sessionsTable;
  emailVerifications: emailVerificationsTable;
  passwordResets: passwordResetsTable;
  invitations: invitationsTable;
  auditLogs: auditLogsTable;
  magicLinks: magicLinksTable;
  temporalStates: temporalStatesTable;
  rateLimits: rateLimitsTable;
  githubRepoStats: githubRepoStatsTable;
  linkPreviews: linkPreviewsTable;
  userGitTokens: userGitTokensTable;
  accounts: accountsTable;
  blockReactions: blockReactionsTable;
  projectRequests: projectRequestsTable;
  userVercelTokens: userVercelTokensTable;
  userVercelProjects: userVercelProjectsTable;
  automationRules: automationRulesTable;
  automationLogs: automationLogsTable;
  blockAutomationStates: blockAutomationStatesTable;
  apiKeys: apiKeysTable;
  auditEvents: auditEventsTable;
  sealedStates: sealedStatesTable;
}

export interface projectRequestsTable {
  id: Generated<string>;
  projectId: string;
  userId: string;
  status: "pending" | "rejected";
  createdAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface githubRepoStatsTable {
  id: Generated<string>;
  url: string;
  owner: string;
  repo: string;
  data: string; // JSON string of the stats
  fetchedAt: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface automationRulesTable {
  id: Generated<string>;
  projectId: string;
  name: string;
  enabled: ColumnType<number, number | undefined, number>;
  source: "github" | "custom";
  triggerEvent: string;
  conditions: string | null; // JSON: [{field, op, value}]
  targetBlockId: string | null;
  action: "create_kanban_task" | "set_state" | "update_note" | "set_color";
  actionParams: string | null; // JSON: action-specific params
  webhookSecret: string;
  stateDecayMinutes: ColumnType<number, number | undefined, number>;
  sourceBlockId: string | null;
  lastTriggeredAt: number | null;
  createdAt: number;
}

export interface automationLogsTable {
  id: Generated<string>;
  ruleId: string;
  status: "success" | "error" | "skipped" | "test";
  payload: string | null; // JSON, trimmed to 4KB
  error: string | null;
  appliedAt: number;
}

export interface blockAutomationStatesTable {
  blockId: string;
  ruleId: string | null;
  state: "neutral" | "processing" | "success" | "warning" | "error";
  label: string | null;
  lastUpdated: number;
}

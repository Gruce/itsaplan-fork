import { request, uploadFile } from '@/lib/api/core/client';
import type { SlackApp, SlackAppPatch } from '@/lib/api/endpoints/slack';
import type { DiscordApp, DiscordAppPatch } from '@/lib/api/endpoints/discord';
import type { AvatarResponse } from '@/lib/api/endpoints/avatars';

export type WorkspaceRole = 'owner' | 'admin';

// A workspace the caller sees. `role` is null for somebody who is only in a team of it.
export interface WorkspaceSummary {
  id: number;
  name: string;
  // Its segment in web paths: /acme/ops/MKT.
  slug: string;
  // The slug before the last change; its paths lead to the current one (WorkspaceRoute).
  previousSlug: string | null;
  role: WorkspaceRole | null;
  color: string | null;
  // The relative URL of its uploaded avatar; null shows its initial on its colour.
  image: string | null;
  canCreateTeam: boolean;
  // Its owner has more workspaces than the instance allows one person: nothing in it opens.
  locked: boolean;
}

// Who creates teams in a workspace: the owner alone, the owner and admins, or anyone in
// one of its teams.
export type TeamCreation = 'owner' | 'managers' | 'members';

// Who answers requests to join: the owner, the owner and admins, or the ones picked among them
// (`answersJoinRequests`).
export type JoinRequestResponders = 'owner' | 'managers' | 'chosen';

// `deletion` says whether the owner may delete it: `work` while it has an initiative or a
// team of it holds a project or an AI agent. Its Docs pages, `pageCount` of them, go with it.
// `maxConcurrentRuns` is its own run limit, 0 for none, and `maxConcurrentRunsCap` the highest
// the instance allows it, 0 for no ceiling. `sharingAvailable` is the instance's switch: off,
// the workspace's own do not apply.
export interface Workspace {
  id: number;
  name: string;
  slug: string;
  previousSlug: string | null;
  role: WorkspaceRole;
  managerCount: number;
  color: string | null;
  image: string | null;
  teamCreation: TeamCreation;
  joinRequestResponders: JoinRequestResponders;
  maxConcurrentRuns: number;
  maxConcurrentRunsCap: number;
  sharingAvailable: boolean;
  sharingEnabled: boolean;
  sharingTeamsOnly: boolean;
  sharingTeams: { id: number; name: string; selected: boolean }[];
  deletion: 'allowed' | 'work';
  pageCount: number;
  privatePageCount: number;
}

// Figures over the last 30 days, except `summary` and `schedules`. A project or team with no
// changes is not listed.
export interface WorkspaceDashboard {
  summary: {
    teams: number;
    projects: number;
    people: number;
    agents: number;
    openIssues: number;
    storageBytes: number;
  };
  // The last 6 weeks. A week with nothing created or closed is absent.
  flow: { week: string; created: number; closed: number }[];
  time: {
    days: { date: string; value: number }[];
    people: { userId: string; name: string; image: string | null; minutes: number }[];
  };
  runs: {
    days: { date: string; value: number }[];
    agents: { agentId: number; name: string; image: string | null; runs: number }[];
  };
  schedules: { id: number; name: string; projectName: string; nextRunAt: string }[];
  projects: { id: number; ref: string; name: string; changes: number; openIssues: number }[];
  teams: { id: number; name: string; ref: string; changes: number }[];
}

export interface WorkspacePatch {
  name?: string;
  slug?: string;
  color?: string | null;
  teamCreation?: TeamCreation;
  joinRequestResponders?: JoinRequestResponders;
  joinRequestResponderIds?: string[];
  maxConcurrentRuns?: number;
  sharingEnabled?: boolean;
  sharingTeamsOnly?: boolean;
  sharingTeamIds?: number[];
}

export interface WorkspacePerson {
  userId: string;
  name: string;
  email: string;
  image: string | null;
}

export interface WorkspaceManager extends WorkspacePerson {
  role: WorkspaceRole;
  answersJoinRequests: boolean;
}

export const listWorkspaces = () => request<WorkspaceSummary[]>('/workspaces');

export const getWorkspace = (workspaceId: number) =>
  request<Workspace>(`/workspaces/${workspaceId}`);

export const createWorkspace = (input: { name: string }) =>
  request<Workspace>('/workspaces', { method: 'POST', body: JSON.stringify(input) });

export const updateWorkspace = (workspaceId: number, input: WorkspacePatch) =>
  request<Workspace>(`/workspaces/${workspaceId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });

export const deleteWorkspace = (workspaceId: number) =>
  request<void>(`/workspaces/${workspaceId}`, { method: 'DELETE' });

export const uploadWorkspaceAvatar = (workspaceId: number, file: File) =>
  uploadFile<AvatarResponse>(`/workspaces/${workspaceId}/avatar`, 'POST', file);

export const removeWorkspaceAvatar = (workspaceId: number) =>
  request<void>(`/workspaces/${workspaceId}/avatar`, { method: 'DELETE' });

export const listWorkspaceManagers = (workspaceId: number) =>
  request<WorkspaceManager[]>(`/workspaces/${workspaceId}/managers`);

export const listWorkspaceManagerCandidates = (workspaceId: number, search: string) =>
  request<WorkspacePerson[]>(
    `/workspaces/${workspaceId}/managers/candidates?${new URLSearchParams({ search })}`,
  );

export const addWorkspaceAdmin = (workspaceId: number, userId: string) =>
  request<WorkspaceManager[]>(`/workspaces/${workspaceId}/managers`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });

export const removeWorkspaceAdmin = (workspaceId: number, userId: string) =>
  request<void>(`/workspaces/${workspaceId}/managers/${userId}`, { method: 'DELETE' });

// SCIM provisioning of a workspace, or of the instance in god mode when `workspaceId` is
// null. The token is never returned, only its prefix; a new one is generated with
// createWorkspaceScimToken and shown once.
export interface WorkspaceScimSettings {
  enabled: boolean;
  hasToken: boolean;
  tokenPrefix: string;
  baseUrl: string;
}

// What a provisioned group grants: membership in a project, at a role. The group and
// its members come from the identity provider; the mappings are set here.
export interface WorkspaceScimGroupMapping {
  projectId: number;
  projectKey: string;
  projectName: string;
  role: 'owner' | 'member';
  roleId: number | null;
}

export interface WorkspaceScimGroup {
  id: string;
  displayName: string;
  externalId: string | null;
  memberCount: number;
  mappings: WorkspaceScimGroupMapping[];
}

// A project a group may grant, as the group mapping form picks it, with the roles of
// the team that owns it.
export interface WorkspaceProjectOption {
  id: number;
  key: string;
  name: string;
  roles: { id: number; name: string }[];
}

const scimPath = (workspaceId: number | null) =>
  workspaceId === null ? '/god/scim' : `/workspaces/${workspaceId}/scim`;

export const getWorkspaceScim = (workspaceId: number | null) =>
  request<WorkspaceScimSettings>(scimPath(workspaceId));

export const updateWorkspaceScim = (workspaceId: number | null, patch: { enabled: boolean }) =>
  request<WorkspaceScimSettings>(scimPath(workspaceId), {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });

// Returns the new token in the clear. It is shown once and cannot be read back.
export const createWorkspaceScimToken = (workspaceId: number | null) =>
  request<{ token: string }>(`${scimPath(workspaceId)}/token`, { method: 'POST' });

export const listWorkspaceScimGroups = (workspaceId: number | null) =>
  request<WorkspaceScimGroup[]>(`${scimPath(workspaceId)}/groups`);

export const setWorkspaceScimGroupMappings = (
  workspaceId: number | null,
  groupId: string,
  mappings: { projectId: number; role: 'owner' | 'member'; roleId: number | null }[],
) =>
  request<WorkspaceScimGroup>(`${scimPath(workspaceId)}/groups/${groupId}/mappings`, {
    method: 'PUT',
    body: JSON.stringify({ mappings }),
  });

export const listWorkspaceProjectOptions = (workspaceId: number | null) =>
  request<WorkspaceProjectOption[]>(`${scimPath(workspaceId)}/projects`);

// Whether the workspace's projects send Slack notifications, and through which app: the
// instance's, named by `instanceSlackTeamName` (null while god mode has none on), or the
// workspace's own (`own`).
export interface WorkspaceSlackSettings extends SlackApp {
  enabled: boolean;
  own: boolean;
  instanceSlackTeamName: string | null;
}

export interface WorkspaceSlackSettingsPatch extends SlackAppPatch {
  enabled: boolean;
  own: boolean;
}

export const getWorkspaceSlackSettings = (workspaceId: number) =>
  request<WorkspaceSlackSettings>(`/workspaces/${workspaceId}/slack-settings`);

export const updateWorkspaceSlackSettings = (
  workspaceId: number,
  patch: WorkspaceSlackSettingsPatch,
) =>
  request<WorkspaceSlackSettings>(`/workspaces/${workspaceId}/slack-settings`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });

// The same for Discord: the instance application, named by `instanceApplicationName` (null
// while god mode has none on), or the workspace's own (`own`).
export interface WorkspaceDiscordSettings extends DiscordApp {
  enabled: boolean;
  own: boolean;
  instanceApplicationName: string | null;
}

export interface WorkspaceDiscordSettingsPatch extends DiscordAppPatch {
  enabled: boolean;
  own: boolean;
}

export const getWorkspaceDiscordSettings = (workspaceId: number) =>
  request<WorkspaceDiscordSettings>(`/workspaces/${workspaceId}/discord-settings`);

export const updateWorkspaceDiscordSettings = (
  workspaceId: number,
  patch: WorkspaceDiscordSettingsPatch,
) =>
  request<WorkspaceDiscordSettings>(`/workspaces/${workspaceId}/discord-settings`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });

export const getWorkspaceDashboard = (workspaceId: number) =>
  request<WorkspaceDashboard>(`/workspaces/${workspaceId}/dashboard`);

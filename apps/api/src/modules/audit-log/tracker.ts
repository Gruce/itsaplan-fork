import { sql, type SQL } from 'drizzle-orm';
import { db } from '@repo/db';
import {
  setRequestTracker,
  type TrackedAnswer,
  type TrackedRequest,
} from '#shared/request-tracker';
import { recordAuditEvent } from './service';

const AUDITED_TAGS = new Set([
  'Projects',
  'Teams',
  'Project Templates',
  'Workspaces',
  'Members',
  'Roles',
  'Invites',
  'Join requests',
  'Columns',
  'Issue Types',
  'Labels',
  'AI Agents',
  'Integrations',
  'Agent Skills',
  'Agent Tools',
  'Custom Fields',
  'Issue Templates',
  'Issues',
  'Initiatives',
  'Cycles',
  'Attachments',
  'Views',
  'Share',
  'Actions',
  'Webhooks',
  'Git',
  'Agent Schedules',
  'Agent Workflows',
  'Documents',
  'God',
]);

// Personal settings, discussion and reads sent as a POST, which are no change to audit.
const IGNORED_SEGMENTS = new Set([
  'account',
  'check',
  'checklists',
  'comments',
  'discover',
  'favorite',
  'hidden',
  'initiative-comments',
  'invocation-test',
  'pin',
  'preferences',
  'preview',
  'reorder',
  'session',
  'steps',
  'tab-row',
  'test',
  'threads',
  'visit',
  'watch',
  'watchers',
]);

// A private page or view may be hidden from the workspace's managers, who read the log, so
// its title is left out.
const UNNAMED_SEGMENTS = new Set(['documents', 'views']);

interface Scope {
  workspaceId: number | null;
  place: string | null;
  item: string | null;
}

const NO_SCOPE: Scope = { workspaceId: null, place: null, item: null };

const inProject = (item: SQL, from: SQL) => sql`
  SELECT t.workspace_id AS "workspaceId", p.name AS place, ${item} AS item
    FROM ${from} JOIN project p ON p.id = o.project_id JOIN team t ON t.id = p.team_id`;

const issueItem = sql`p.key || '-' || o.sequence_number || ' ' || o.title`;

// The scope of a route by its first path segment, read from the id that follows it.
const SCOPES: Record<string, (id: string) => SQL> = {
  projects: (ref) => {
    const dot = ref.indexOf('.');
    const team = ref.slice(0, dot);
    const ofTeam =
      dot < 0
        ? sql``
        : sql`AND (t.slug = ${team} OR t.previous_slug = ${team} OR t.id::text = ${team})`;
    return sql`
      SELECT t.workspace_id AS "workspaceId", p.name AS place, NULL AS item
        FROM project p JOIN team t ON t.id = p.team_id
       WHERE p.key = ${ref.slice(dot + 1)} ${ofTeam}`;
  },
  teams: (id) => sql`
    SELECT workspace_id AS "workspaceId", name AS place, NULL AS item FROM team WHERE id = ${id}`,
  workspaces: (id) => sql`
    SELECT id AS "workspaceId", name AS place, NULL AS item FROM workspace WHERE id = ${id}`,
  issues: (id) => sql`${inProject(issueItem, sql`issue o`)} WHERE o.id = ${id}`,
  worklogs: (id) =>
    sql`${inProject(issueItem, sql`issue_worklog w JOIN issue o ON o.id = w.issue_id`)} WHERE w.id = ${id}`,
  'workflow-runs': (id) =>
    sql`${inProject(issueItem, sql`fork_workflow_run w JOIN issue o ON o.id = w.issue_id`)} WHERE w.id = ${id}`,
  attachments: (id) =>
    sql`${inProject(issueItem, sql`issue_attachment a JOIN issue o ON o.id = a.issue_id`)} WHERE a.public_id::text = ${id}`,
  views: (id) => sql`${inProject(sql`NULL`, sql`project_view o`)} WHERE o.id = ${id}`,
  actions: (id) => sql`${inProject(sql`o.name`, sql`project_action o`)} WHERE o.id = ${id}`,
  webhooks: (id) => sql`${inProject(sql`NULL`, sql`webhook o`)} WHERE o.id = ${id}`,
  cycles: (id) => sql`
    SELECT t.workspace_id AS "workspaceId", coalesce(p.name, t.name) AS place, c.name AS item
      FROM cycle c LEFT JOIN project p ON p.id = c.project_id
      JOIN team t ON t.id = coalesce(p.team_id, c.team_id)
     WHERE c.id = ${id}`,
  initiatives: (id) => sql`
    SELECT w.id AS "workspaceId", w.name AS place, o.title AS item
      FROM initiative o JOIN workspace w ON w.id = o.workspace_id WHERE o.id = ${id}`,
  'initiative-attachments': (id) => sql`
    SELECT w.id AS "workspaceId", w.name AS place, o.title AS item
      FROM initiative_attachment a JOIN initiative o ON o.id = a.initiative_id
      JOIN workspace w ON w.id = o.workspace_id WHERE a.public_id::text = ${id}`,
  documents: (id) => sql`
    SELECT d.workspace_id AS "workspaceId", coalesce(p.name, t.name, w.name) AS place, NULL AS item
      FROM project_document d JOIN workspace w ON w.id = d.workspace_id
      LEFT JOIN team t ON t.id = d.team_id LEFT JOIN project p ON p.id = d.project_id
     WHERE d.id = ${id}`,
  invites: (token) => sql`
    SELECT t.workspace_id AS "workspaceId", coalesce(p.name, t.name) AS place, NULL AS item
      FROM team_invite i JOIN team t ON t.id = i.team_id LEFT JOIN project p ON p.id = i.project_id
     WHERE i.token::text = ${token}`,
  'join-requests': (id) => sql`
    SELECT w.id AS "workspaceId", w.name AS place, u.name AS item
      FROM workspace_join_request j JOIN workspace w ON w.id = j.workspace_id
      JOIN "user" u ON u.id = j.user_id WHERE j.id = ${id}`,
};

// The name of what a route changes inside its scope, by the last path parameter.
const ITEM_NAMES: Record<string, (id: string) => SQL> = {
  userId: (id) => sql`SELECT name FROM "user" WHERE id = ${id}`,
  agentId: (id) =>
    sql`SELECT u.name FROM ai_agent a JOIN "user" u ON u.id = a.user_id WHERE a.id = ${id}`,
  projectId: (id) => sql`SELECT name FROM project WHERE id = ${id}`,
  roleId: (id) => sql`SELECT name FROM team_role WHERE id = ${id}`,
  columnId: (id) => sql`SELECT name FROM project_column WHERE id = ${id}`,
  typeId: (id) => sql`SELECT name FROM issue_type WHERE id = ${id}`,
  labelId: (id) => sql`SELECT name FROM label WHERE id = ${id}`,
  workflowId: (id) => sql`SELECT name FROM fork_workflow WHERE id = ${id}`,
  fieldId: (id) => sql`SELECT name FROM custom_field WHERE id = ${id}`,
};

async function first<T>(query: SQL): Promise<T | undefined> {
  const [row] = (await db.execute(query)) as unknown as T[];
  return row;
}

// Two teams may have a project with the same key, so a bare key leads somewhere only while
// one project has it.
async function readScope(query: SQL): Promise<Scope> {
  const rows = (await db.execute(query)) as unknown as Scope[];
  return rows.length === 1 ? rows[0]! : NO_SCOPE;
}

async function scopeOf({ route, params }: TrackedRequest): Promise<Scope> {
  const [segment = '', firstParam = ''] = route.split('/').slice(1);
  const lastParam = route.match(/:(\w+)(?!.*:)/)?.[1] ?? '';
  const read = firstParam.startsWith(':') ? SCOPES[segment] : undefined;
  const scope = read ? await readScope(read(String(params[firstParam.slice(1)]))) : NO_SCOPE;
  const name = ITEM_NAMES[lastParam];
  if (!name) return scope;
  const item = await first<{ name: string }>(name(String(params[lastParam])));
  return { ...scope, item: scope.item ?? item?.name ?? null };
}

function nameIn(source: unknown): string | null {
  if (typeof source !== 'object' || source === null) return null;
  const { title, name, email } = source as Record<string, unknown>;
  const found = [title, name, email].find((value) => typeof value === 'string' && value !== '');
  return (found as string | undefined) ?? null;
}

// The workspace of a route whose path names none: the one a team is created in, or a new
// workspace itself.
async function createdIn({ route, body }: TrackedRequest, value: unknown): Promise<Scope> {
  const id =
    route === '/workspaces'
      ? (value as { id?: number } | undefined)?.id
      : (body as { workspaceId?: number } | undefined)?.workspaceId;
  return id === undefined ? NO_SCOPE : readScope(SCOPES.workspaces!(String(id)));
}

async function record(
  action: string,
  tracked: TrackedRequest,
  before: Scope,
  { status, user, value }: TrackedAnswer,
): Promise<void> {
  if (status >= 400 || !user) return;
  const { route, request, body } = tracked;
  const scope = before.workspaceId === null ? await createdIn(tracked, value) : before;
  const workspaceDeleted = request.method === 'DELETE' && route === '/workspaces/:workspaceId';
  const workspaceId = workspaceDeleted ? null : scope.workspaceId;
  // The instance's log is read by the instance owner, who may have no access to the
  // workspace, so a change whose workspace is not known is left out of it.
  if (workspaceId === null && !workspaceDeleted && !route.startsWith('/god/')) return;
  const unnamed = route.split('/').some((segment) => UNNAMED_SEGMENTS.has(segment));
  await recordAuditEvent({
    workspaceId,
    actorUserId: user.id,
    actorName: user.name,
    action,
    place: scope.place,
    item: unnamed ? null : (before.item ?? nameIn(value) ?? nameIn(body)),
  });
}

interface AppRoute {
  method: string;
  path: string;
  hooks?: { detail?: { tags?: string[]; summary?: string } };
}

// Records every successful change made through the routes of AUDITED_TAGS under the route's
// own summary ("Delete a project").
export function startAuditLog(routes: readonly AppRoute[]): void {
  const actions = new Map<string, string>();
  for (const { method, path, hooks } of routes) {
    const { tags = [], summary } = hooks?.detail ?? {};
    const audited =
      method !== 'GET' &&
      summary !== undefined &&
      tags.some((tag) => AUDITED_TAGS.has(tag)) &&
      !path.split('/').some((segment) => IGNORED_SEGMENTS.has(segment));
    if (audited) actions.set(`${method} ${path}`, summary);
  }

  setRequestTracker((request) => {
    const action = actions.get(`${request.request.method} ${request.route}`);
    if (action === undefined) return undefined;
    return scopeOf(request).then((before) => (answer) => record(action, request, before, answer));
  });
}

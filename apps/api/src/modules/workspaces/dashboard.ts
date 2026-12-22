import { and, count, countDistinct, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { db, workspaceStoredBytes } from '@repo/db';
import {
  agentRun,
  agentSchedule,
  aiAgent,
  issue,
  issueWorklog,
  project,
  projectColumn,
  team,
  teamMember,
  user,
} from '@repo/db/schema';
import { iso } from '#shared/lib';
import { getStats, getThroughput } from '#modules/analytics/service';

// The period of the figures that are counted over time.
const DAYS = 30;
const FLOW_WEEKS = 6;
const LIST_LENGTH = 5;

const since = sql`(CURRENT_DATE - ${DAYS - 1}::int)`;

const periodDays = sql`generate_series(${since}, CURRENT_DATE, interval '1 day')`;

async function getTime(projectIds: number[]) {
  const logged = and(
    inArray(issue.projectId, projectIds),
    sql`${issueWorklog.spentOn} BETWEEN ${since} AND CURRENT_DATE`,
  );
  const minutes = sql<number>`sum(${issueWorklog.minutes})::int`;
  const [days, people] = await Promise.all([
    db.execute(sql`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date, coalesce(sum(w.minutes), 0)::int AS value
        FROM ${periodDays} AS d(day)
        LEFT JOIN (issue_worklog w JOIN issue i ON i.id = w.issue_id
                   AND ${inArray(sql`i.project_id`, projectIds)}) ON w.spent_on = d.day::date
       GROUP BY d.day ORDER BY d.day`),
    db
      .select({ userId: user.id, name: user.name, image: user.image, minutes })
      .from(issueWorklog)
      .innerJoin(issue, eq(issue.id, issueWorklog.issueId))
      .innerJoin(user, eq(user.id, issueWorklog.userId))
      .where(logged)
      .groupBy(user.id)
      .orderBy(sql`${minutes} DESC`, user.id)
      .limit(LIST_LENGTH),
  ]);
  return { days: days as unknown as { date: string; value: number }[], people };
}

async function getAgentRuns(projectIds: number[]) {
  const runs = count();
  const [days, agents] = await Promise.all([
    db.execute(sql`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date, count(r.id)::int AS value
        FROM ${periodDays} AS d(day)
        LEFT JOIN agent_run r ON r.created_at::date = d.day::date
             AND ${inArray(sql`r.project_id`, projectIds)}
       GROUP BY d.day ORDER BY d.day`),
    db
      .select({ agentId: aiAgent.id, name: user.name, image: user.image, runs })
      .from(agentRun)
      .innerJoin(aiAgent, eq(aiAgent.id, agentRun.agentId))
      .innerJoin(user, eq(user.id, aiAgent.userId))
      .where(and(inArray(agentRun.projectId, projectIds), sql`${agentRun.createdAt} >= ${since}`))
      .groupBy(aiAgent.id, user.id)
      .orderBy(sql`${runs} DESC`, aiAgent.id)
      .limit(LIST_LENGTH),
  ]);
  return { days: days as unknown as { date: string; value: number }[], agents };
}

async function getSchedules(projectIds: number[]) {
  const rows = await db
    .select({
      id: agentSchedule.id,
      name: agentSchedule.name,
      projectName: project.name,
      nextRunAt: agentSchedule.nextRunAt,
    })
    .from(agentSchedule)
    .innerJoin(project, eq(project.id, agentSchedule.projectId))
    .where(
      and(
        inArray(agentSchedule.projectId, projectIds),
        eq(agentSchedule.status, 'active'),
        sql`${agentSchedule.nextRunAt} IS NOT NULL`,
      ),
    )
    .orderBy(agentSchedule.nextRunAt)
    .limit(LIST_LENGTH);
  return rows.map((row) => ({ ...row, nextRunAt: iso(row.nextRunAt!) }));
}

// The projects with the most changes in the period, each with its open issues, and the
// same changes added up per team.
async function getActivity(workspaceId: number) {
  const changes = sql<number>`(
    SELECT count(*) FROM issue_activity a JOIN issue i ON i.id = a.issue_id
     WHERE i.project_id = ${project.id} AND a.created_at >= ${since})::int`;
  const openIssues = sql<number>`(
    SELECT count(*) FROM ${issue} JOIN ${projectColumn} ON ${projectColumn.id} = ${issue.columnId}
     WHERE ${issue.projectId} = ${project.id} AND ${issue.archivedAt} IS NULL
       AND ${projectColumn.stateType} NOT IN ('completed', 'canceled'))::int`;
  const rows = await db
    .select({
      id: project.id,
      key: project.key,
      name: project.name,
      teamId: team.id,
      teamName: team.name,
      teamSlug: team.slug,
      changes,
      openIssues,
    })
    .from(project)
    .innerJoin(team, eq(team.id, project.teamId))
    .where(and(eq(team.workspaceId, workspaceId), isNull(project.archivedAt)))
    .orderBy(project.id);

  const teams = new Map<number, { id: number; name: string; ref: string; changes: number }>();
  for (const row of rows) {
    const ref = row.teamSlug ?? String(row.teamId);
    const seen = teams.get(row.teamId) ?? { id: row.teamId, name: row.teamName, ref, changes: 0 };
    teams.set(row.teamId, { ...seen, changes: seen.changes + row.changes });
  }
  const mostActive = <T extends { changes: number }>(items: T[]) =>
    items
      .filter((item) => item.changes > 0)
      .sort((a, b) => b.changes - a.changes)
      .slice(0, LIST_LENGTH);

  return {
    projectIds: rows.map((row) => row.id),
    projects: mostActive(
      rows.map((row) => ({
        id: row.id,
        ref: `${row.teamSlug ?? row.teamId}.${row.key}`,
        name: row.name,
        changes: row.changes,
        openIssues: row.openIssues,
      })),
    ),
    teams: mostActive([...teams.values()]),
  };
}

export async function getWorkspaceDashboard(workspaceId: number) {
  const { projectIds, projects, teams } = await getActivity(workspaceId);
  const inWorkspace = eq(team.workspaceId, workspaceId);
  const [stats, flow, time, runs, schedules, storageBytes, teamCount, agents, [people]] =
    await Promise.all([
      getStats(projectIds),
      getThroughput(projectIds, FLOW_WEEKS),
      getTime(projectIds),
      getAgentRuns(projectIds),
      getSchedules(projectIds),
      workspaceStoredBytes(workspaceId),
      db.$count(team, inWorkspace),
      db.$count(
        aiAgent,
        inArray(aiAgent.teamId, db.select({ id: team.id }).from(team).where(inWorkspace)),
      ),
      db
        .select({ total: countDistinct(teamMember.userId) })
        .from(teamMember)
        .innerJoin(team, eq(team.id, teamMember.teamId))
        .where(and(inWorkspace, ne(teamMember.role, 'agent'))),
    ]);
  return {
    summary: {
      teams: teamCount,
      projects: projectIds.length,
      people: people!.total,
      agents,
      openIssues: stats.open,
      storageBytes,
    },
    flow,
    time,
    runs,
    schedules,
    projects,
    teams,
  };
}

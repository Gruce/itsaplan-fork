import {
  agentRun,
  aiAgent,
  db,
  issue,
  project,
  projectColumn,
  user,
  workflow,
  workflowRun,
  workflowRunStep,
  workflowStep,
  type DbExecutor,
} from '@repo/db';
import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { HttpError, iso, rethrowDuplicate } from '#shared/lib';
import { agentWorksInProject, canTriggerAgent } from '../core/service';
import { stopWorkflowRuns } from './runs';

interface StepInput {
  agentId: number;
  prompt: string;
  needsApproval: boolean;
}

interface WorkflowInput {
  name: string;
  columnId: number;
  endColumnId: number | null;
  steps: StepInput[];
  status?: 'active' | 'paused';
}

function requiredText(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new HttpError(400, `${field} is required`);
  return trimmed;
}

async function assertColumns(projectId: number, columnId: number | null, endId: number | null) {
  if (endId !== null && columnId === endId) {
    throw new HttpError(400, 'The last column must differ from the one that starts the workflow');
  }
  const ids = [columnId, endId].filter((id) => id !== null);
  if (ids.length === 0) return;
  const rows = await db
    .select({ id: projectColumn.id })
    .from(projectColumn)
    .where(and(inArray(projectColumn.id, ids), eq(projectColumn.projectId, projectId)));
  if (rows.length !== ids.length) throw new HttpError(400, 'Select a column of this project');
}

// A workflow starts its agents as a schedule does, so an agent scoped to its owner is added by
// that owner only.
async function checkedSteps(
  projectId: number,
  steps: StepInput[],
  userId: string,
): Promise<StepInput[]> {
  for (const agentId of new Set(steps.map((step) => step.agentId))) {
    if (!(await agentWorksInProject(agentId, projectId))) {
      throw new HttpError(400, 'Select an agent from this project');
    }
    if (!(await canTriggerAgent(agentId, userId))) {
      throw new HttpError(403, 'This agent only takes tasks from its owner');
    }
  }
  return steps.map((step) => ({ ...step, prompt: requiredText(step.prompt, 'Task') }));
}

function insertSteps(executor: DbExecutor, workflowId: number, steps: StepInput[]) {
  return executor
    .insert(workflowStep)
    .values(steps.map((step, position) => ({ workflowId, position, ...step })));
}

const reviewer = alias(user, 'reviewer');
const active = inArray(workflowRun.status, ['running', 'waiting']);

async function readWorkflows(where: SQL | undefined) {
  const rows = await db
    .select({
      id: workflow.id,
      name: workflow.name,
      columnId: workflow.columnId,
      endColumnId: workflow.endColumnId,
      status: sql<'active' | 'paused'>`${workflow.status}`,
      activeRuns: db.$count(workflowRun, and(eq(workflowRun.workflowId, workflow.id), active)),
    })
    .from(workflow)
    .where(where)
    .orderBy(asc(workflow.id));
  if (rows.length === 0) return [];
  const steps = await db
    .select({
      id: workflowStep.id,
      workflowId: workflowStep.workflowId,
      agentId: workflowStep.agentId,
      agentName: user.name,
      agentImage: user.image,
      prompt: workflowStep.prompt,
      needsApproval: workflowStep.needsApproval,
    })
    .from(workflowStep)
    .leftJoin(aiAgent, eq(aiAgent.id, workflowStep.agentId))
    .leftJoin(user, eq(user.id, aiAgent.userId))
    .where(
      inArray(
        workflowStep.workflowId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(workflowStep.position));
  return rows.map((row) => ({
    ...row,
    steps: steps
      .filter((step) => step.workflowId === row.id)
      .map(({ workflowId: _workflowId, ...step }) => step),
  }));
}

export function listWorkflows(projectId: number) {
  return readWorkflows(eq(workflow.projectId, projectId));
}

async function getWorkflow(projectId: number, workflowId: number) {
  const [row] = await readWorkflows(
    and(eq(workflow.projectId, projectId), eq(workflow.id, workflowId)),
  );
  if (!row) throw new HttpError(404, 'Workflow not found');
  return row;
}

export async function createWorkflow(projectId: number, input: WorkflowInput, userId: string) {
  const name = requiredText(input.name, 'Name');
  await assertColumns(projectId, input.columnId, input.endColumnId);
  const steps = await checkedSteps(projectId, input.steps, userId);
  const id = await db
    .transaction(async (tx) => {
      const [row] = await tx
        .insert(workflow)
        .values({
          projectId,
          name,
          columnId: input.columnId,
          endColumnId: input.endColumnId,
          status: input.status,
        })
        .returning({ id: workflow.id });
      await insertSteps(tx, row!.id, steps);
      return row!.id;
    })
    .catch((err: unknown) => rethrowDuplicate(err, 'workflow'));
  return getWorkflow(projectId, id);
}

export async function updateWorkflow(
  projectId: number,
  workflowId: number,
  input: Partial<WorkflowInput>,
  userId: string,
) {
  const current = await getWorkflow(projectId, workflowId);
  const name = input.name === undefined ? undefined : requiredText(input.name, 'Name');
  const columnId = input.columnId ?? current.columnId;
  const endColumnId = input.endColumnId === undefined ? current.endColumnId : input.endColumnId;
  await assertColumns(projectId, columnId, endColumnId);
  const steps = input.steps && (await checkedSteps(projectId, input.steps, userId));
  await db
    .transaction(async (tx) => {
      await tx
        .update(workflow)
        .set({ name, columnId, endColumnId, status: input.status, updatedAt: new Date() })
        .where(eq(workflow.id, workflowId));
      if (!steps) return;
      await tx.delete(workflowStep).where(eq(workflowStep.workflowId, workflowId));
      await insertSteps(tx, workflowId, steps);
    })
    .catch((err: unknown) => rethrowDuplicate(err, 'workflow'));
  return getWorkflow(projectId, workflowId);
}

export async function deleteWorkflow(projectId: number, workflowId: number, userId: string) {
  await getWorkflow(projectId, workflowId);
  await stopWorkflowRuns(eq(workflowRun.workflowId, workflowId), userId);
  await db.delete(workflow).where(eq(workflow.id, workflowId));
}

// The latest runs. A run of an issue that moved to another project since is left out, as the
// run list of the agents leaves it out.
async function readRuns(where: SQL | undefined) {
  const rows = await db
    .select({
      id: workflowRun.id,
      workflowName: workflow.name,
      issueIdentifier: sql<string>`${project.key} || '-' || ${issue.sequenceNumber}`,
      issueTitle: issue.title,
      status: sql<'running' | 'waiting' | 'done' | 'failed' | 'canceled'>`${workflowRun.status}`,
      error: workflowRun.error,
      createdAt: workflowRun.createdAt,
      finishedAt: workflowRun.finishedAt,
    })
    .from(workflowRun)
    .innerJoin(workflow, eq(workflow.id, workflowRun.workflowId))
    .innerJoin(issue, eq(issue.id, workflowRun.issueId))
    .innerJoin(project, eq(project.id, issue.projectId))
    .where(and(where, eq(issue.projectId, workflow.projectId)))
    .orderBy(desc(workflowRun.id))
    .limit(50);
  if (rows.length === 0) return [];
  const steps = await db
    .select({
      runId: workflowRunStep.runId,
      id: workflowRunStep.id,
      agentId: workflowRunStep.agentId,
      agentName: user.name,
      agentImage: user.image,
      prompt: workflowRunStep.prompt,
      needsApproval: workflowRunStep.needsApproval,
      status: sql<
        'pending' | 'running' | 'review' | 'done' | 'failed' | 'canceled'
      >`${workflowRunStep.status}`,
      note: workflowRunStep.note,
      output: agentRun.output,
      error: agentRun.lastError,
      reviewedByName: reviewer.name,
    })
    .from(workflowRunStep)
    .leftJoin(aiAgent, eq(aiAgent.id, workflowRunStep.agentId))
    .leftJoin(user, eq(user.id, aiAgent.userId))
    .leftJoin(agentRun, eq(agentRun.id, workflowRunStep.agentRunId))
    .leftJoin(reviewer, eq(reviewer.id, workflowRunStep.reviewedByUserId))
    .where(
      inArray(
        workflowRunStep.runId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(workflowRunStep.position));
  return rows.map((row) => ({
    ...row,
    createdAt: iso(row.createdAt),
    finishedAt: row.finishedAt ? iso(row.finishedAt) : null,
    steps: steps.filter((step) => step.runId === row.id).map(({ runId: _runId, ...step }) => step),
  }));
}

export async function listWorkflowRuns(projectId: number, workflowId: number) {
  await getWorkflow(projectId, workflowId);
  return readRuns(eq(workflowRun.workflowId, workflowId));
}

export function listIssueWorkflowRuns(issueId: number) {
  return readRuns(eq(workflowRun.issueId, issueId));
}

export async function getWorkflowRun(runId: number) {
  const [run] = await readRuns(eq(workflowRun.id, runId));
  if (!run) throw new HttpError(404, 'Workflow run not found');
  return run;
}

export async function workflowRunProjectId(runId: number): Promise<number | null> {
  const [row] = await db
    .select({ projectId: workflow.projectId })
    .from(workflowRun)
    .innerJoin(workflow, eq(workflow.id, workflowRun.workflowId))
    .innerJoin(
      issue,
      and(eq(issue.id, workflowRun.issueId), eq(issue.projectId, workflow.projectId)),
    )
    .where(eq(workflowRun.id, runId));
  return row?.projectId ?? null;
}

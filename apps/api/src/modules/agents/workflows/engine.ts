import {
  agentRun,
  db,
  issue,
  project,
  workflow,
  workflowRun,
  workflowRunStep,
  type DbExecutor,
} from '@repo/db';
import { and, asc, eq, notExists, sql } from 'drizzle-orm';
import { updateIssue } from '#modules/issues/service';
import { HttpError } from '#shared/lib';
import { enqueueAgentRun } from '../core/run-queue';
import { agentWorksInProject } from '../core/service';

// Moves the running workflows on. A pass reads everything from the rows, so a run whose api
// stopped half way goes on with the next pass, and several replicas share the runs by row lock.

const PREVIOUS_RESULT_LIMIT = 10_000;

type RunStep = typeof workflowRunStep.$inferSelect;

export async function advanceWorkflows(): Promise<void> {
  const due = await db
    .select({ id: workflowRun.id })
    .from(workflowRun)
    .where(
      and(
        eq(workflowRun.status, 'running'),
        notExists(
          db
            .select({ id: workflowRunStep.id })
            .from(workflowRunStep)
            .innerJoin(agentRun, eq(agentRun.id, workflowRunStep.agentRunId))
            .where(
              and(
                eq(workflowRunStep.runId, workflowRun.id),
                eq(workflowRunStep.status, 'running'),
                eq(agentRun.status, 'pending'),
              ),
            ),
        ),
      ),
    )
    .orderBy(asc(workflowRun.id));
  for (const { id } of due) {
    // One run that cannot go on does not hold back the others.
    try {
      if ((await db.transaction((tx) => advanceRun(tx, id))) === 'finished') await finishRun(id);
    } catch (error) {
      console.error(`[workflows] run ${id} failed to go on:`, error);
    }
  }
}

async function advanceRun(tx: DbExecutor, runId: number): Promise<'finished' | void> {
  const [run] = await tx
    .select()
    .from(workflowRun)
    .where(and(eq(workflowRun.id, runId), eq(workflowRun.status, 'running')))
    .for('update', { skipLocked: true });
  if (!run) return;
  const steps = await tx
    .select()
    .from(workflowRunStep)
    .where(eq(workflowRunStep.runId, runId))
    .orderBy(asc(workflowRunStep.position));

  const current = steps.find((step) => step.status === 'running');
  if (current) {
    const result = await stepResult(tx, current);
    if (result.status === 'pending') return;
    if (result.status === 'canceled') return endRun(tx, runId, current, 'canceled', null);
    if (result.status !== 'success') return endRun(tx, runId, current, 'failed', result.error);
    await setStep(tx, current.id, { status: current.needsApproval ? 'review' : 'done' });
    if (current.needsApproval) return setRun(tx, runId, { status: 'waiting' });
  }

  const next = steps.find((step) => step.status === 'pending');
  if (!next) return 'finished';
  await startStep(tx, run, next, steps);
}

async function stepResult(tx: DbExecutor, step: RunStep) {
  const [result] = step.agentRunId
    ? await tx
        .select({ status: agentRun.status, error: agentRun.lastError })
        .from(agentRun)
        .where(eq(agentRun.id, step.agentRunId))
    : [];
  return result ?? { status: 'failed', error: 'The agent of this step was deleted' };
}

async function startStep(
  tx: DbExecutor,
  run: typeof workflowRun.$inferSelect,
  step: RunStep,
  steps: RunStep[],
): Promise<void> {
  const [target] = await tx
    .select({
      workflowName: workflow.name,
      projectId: workflow.projectId,
      issueProjectId: issue.projectId,
      identifier: sql<string>`${project.key} || '-' || ${issue.sequenceNumber}`,
      title: issue.title,
      archived: sql<boolean>`(${issue.archivedAt} IS NOT NULL OR ${project.archivedAt} IS NOT NULL)`,
    })
    .from(workflowRun)
    .innerJoin(workflow, eq(workflow.id, workflowRun.workflowId))
    .innerJoin(issue, eq(issue.id, workflowRun.issueId))
    .innerJoin(project, eq(project.id, issue.projectId))
    .where(eq(workflowRun.id, run.id));
  if (!target) return;
  if (target.archived || target.issueProjectId !== target.projectId) {
    return endRun(tx, run.id, step, 'canceled', null);
  }
  if (step.agentId === null) {
    return endRun(tx, run.id, step, 'failed', 'The agent of this step was deleted');
  }
  if (!(await agentWorksInProject(step.agentId, target.projectId))) {
    return endRun(tx, run.id, step, 'failed', 'The agent of this step left the project');
  }

  const previous = steps[steps.indexOf(step) - 1];
  const agentRunId = await enqueueAgentRun(
    {
      agentId: step.agentId,
      projectId: target.projectId,
      issueId: run.issueId,
      sourceActivityId: null,
      startedByUserId: run.startedByUserId,
      parentRunId: previous?.agentRunId,
      trigger: 'event',
      prompt: stepPrompt(target, step, steps.length, {
        own: step.note ? await outputOf(tx, step.agentRunId) : null,
        previous: await outputOf(tx, previous?.agentRunId ?? null),
      }),
    },
    tx,
  );
  await setStep(tx, step.id, { status: 'running', agentRunId });
  await setRun(tx, run.id, {});
}

async function outputOf(tx: DbExecutor, agentRunId: number | null): Promise<string | null> {
  if (agentRunId === null) return null;
  const [row] = await tx
    .select({ output: agentRun.output })
    .from(agentRun)
    .where(eq(agentRun.id, agentRunId));
  return row?.output?.slice(0, PREVIOUS_RESULT_LIMIT) || null;
}

function stepPrompt(
  target: { identifier: string; title: string; workflowName: string },
  step: RunStep,
  count: number,
  results: { own: string | null; previous: string | null },
): string {
  return [
    `Work item ${target.identifier}: "${target.title}" is at step ${step.position + 1} of ${count} of the "${target.workflowName}" workflow. Your task:`,
    step.prompt,
    results.previous && `The result of the previous step:\n${results.previous}`,
    results.own && `Your earlier result of this step:\n${results.own}`,
    step.note && `A person sent this step back to you with this note:\n${step.note}`,
    step.needsApproval && 'A person reviews your result before the workflow goes on.',
    'Do not change the status of the work item: the workflow moves it. End with a short summary of the result.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function setStep(tx: DbExecutor, id: number, set: Partial<RunStep>) {
  return tx.update(workflowRunStep).set(set).where(eq(workflowRunStep.id, id));
}

// Every change of a step also writes the run, whose trigger tells open screens to read it again.
async function setRun(
  tx: DbExecutor,
  id: number,
  set: Partial<typeof workflowRun.$inferSelect>,
): Promise<void> {
  await tx
    .update(workflowRun)
    .set({ ...set, updatedAt: new Date() })
    .where(eq(workflowRun.id, id));
}

async function endRun(
  tx: DbExecutor,
  runId: number,
  step: RunStep,
  status: 'failed' | 'canceled',
  error: string | null,
): Promise<void> {
  await setStep(tx, step.id, { status });
  await setRun(tx, runId, { status, error, finishedAt: new Date() });
}

// Moves the issue on, then ends the run. In this order a run whose api stops in between is
// finished by the next pass, where the move changes nothing.
async function finishRun(runId: number): Promise<void> {
  const [run] = await db
    .select({ issueId: workflowRun.issueId, endColumnId: workflow.endColumnId })
    .from(workflowRun)
    .innerJoin(workflow, eq(workflow.id, workflowRun.workflowId))
    .innerJoin(
      issue,
      and(eq(issue.id, workflowRun.issueId), eq(issue.projectId, workflow.projectId)),
    )
    .where(and(eq(workflowRun.id, runId), eq(workflowRun.status, 'running')));
  let error: string | null = null;
  if (run?.endColumnId) {
    try {
      await updateIssue(run.issueId, { columnId: run.endColumnId }, { system: 'Workflow' });
    } catch (refusal) {
      if (!(refusal instanceof HttpError)) throw refusal;
      error = `The issue was not moved: ${refusal.message}`;
    }
  }
  await db
    .update(workflowRun)
    .set({ status: 'done', error, finishedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(workflowRun.id, runId), eq(workflowRun.status, 'running')));
}

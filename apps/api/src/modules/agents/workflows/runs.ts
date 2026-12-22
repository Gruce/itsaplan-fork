import { aiAgent, db, workflow, workflowRun, workflowRunStep, workflowStep } from '@repo/db';
import { and, eq, exists, inArray, ne, notExists, sql, type SQL } from 'drizzle-orm';
import { HttpError, pgErrorCode } from '#shared/lib';
import { cancelAgentRun } from '../queue/service';

// What starts, stops and answers the runs of the workflows. The engine (./engine) does the rest:
// each function here only leaves a run in a state it picks up.

const active = inArray(workflowRun.status, ['running', 'waiting']);

// An issue entered a column. A person who moves it out of the column its workflow started from
// takes the work over, so that run stops; the moves of agents and automations do not stop it.
export async function startWorkflows(
  issueIds: number[],
  columnId: number,
  actorUserId: string | null | undefined,
): Promise<void> {
  const actorAgent = actorUserId
    ? await db.select({ id: aiAgent.id }).from(aiAgent).where(eq(aiAgent.userId, actorUserId))
    : [];
  const byPerson = actorUserId != null && actorAgent.length === 0;
  if (byPerson) {
    await stopWorkflowRuns(
      and(
        inArray(workflowRun.issueId, issueIds),
        exists(
          db
            .select({ id: workflow.id })
            .from(workflow)
            .where(
              and(
                eq(workflow.id, workflowRun.workflowId),
                sql`${workflow.columnId} IS DISTINCT FROM ${columnId}`,
              ),
            ),
        ),
      ),
      actorUserId,
    );
  }

  const workflows = await db
    .select({ id: workflow.id })
    .from(workflow)
    .where(
      and(
        eq(workflow.columnId, columnId),
        eq(workflow.status, 'active'),
        // An agent does not start a workflow it works in, as it does not start its schedules.
        actorAgent[0] &&
          notExists(
            db
              .select({ id: workflowStep.id })
              .from(workflowStep)
              .where(
                and(
                  eq(workflowStep.workflowId, workflow.id),
                  eq(workflowStep.agentId, actorAgent[0].id),
                ),
              ),
          ),
      ),
    );
  for (const { id } of workflows) {
    for (const issueId of issueIds) await startRun(id, issueId, actorUserId, byPerson);
  }
}

async function startRun(
  workflowId: number,
  issueId: number,
  actorUserId: string | null | undefined,
  byPerson: boolean,
): Promise<void> {
  await db.transaction(async (tx) => {
    // Two workflows that move an issue into each other's column would otherwise start each
    // other forever, so without a person each one runs once on an issue.
    if (!byPerson) {
      const [earlier] = await tx
        .select({ id: workflowRun.id })
        .from(workflowRun)
        .where(and(eq(workflowRun.workflowId, workflowId), eq(workflowRun.issueId, issueId)))
        .limit(1);
      if (earlier) return;
    }
    const [run] = await tx
      .insert(workflowRun)
      .values({ workflowId, issueId, startedByUserId: actorUserId })
      .onConflictDoNothing()
      .returning({ id: workflowRun.id });
    if (!run) return;
    const steps = await tx
      .select({
        runId: sql<number>`${run.id}::int`,
        position: workflowStep.position,
        agentId: workflowStep.agentId,
        prompt: workflowStep.prompt,
        needsApproval: workflowStep.needsApproval,
      })
      .from(workflowStep)
      .where(eq(workflowStep.workflowId, workflowId));
    await tx.insert(workflowRunStep).values(steps);
  });
}

// Ends the active runs `where` keeps, and stops the agents at work for them.
export async function stopWorkflowRuns(where: SQL | undefined, userId: string): Promise<boolean> {
  const agentRunIds = await db.transaction(async (tx) => {
    const stopped = await tx
      .update(workflowRun)
      .set({ status: 'canceled', updatedAt: new Date(), finishedAt: new Date() })
      .where(and(where, active))
      .returning({ id: workflowRun.id });
    if (stopped.length === 0) return null;
    const steps = await tx
      .update(workflowRunStep)
      .set({ status: 'canceled' })
      .where(
        and(
          inArray(
            workflowRunStep.runId,
            stopped.map((run) => run.id),
          ),
          ne(workflowRunStep.status, 'done'),
        ),
      )
      .returning({ agentRunId: workflowRunStep.agentRunId });
    return steps.flatMap((step) => step.agentRunId ?? []);
  });
  if (!agentRunIds) return false;
  for (const id of agentRunIds) await cancelAgentRun(id, userId);
  return true;
}

// Changes the step a run stands at from `from`, and lets the engine go on with the run.
function answerStep(
  runId: number,
  from: { run: 'waiting' | 'failed'; step: 'review' | 'failed' },
  step: Partial<typeof workflowRunStep.$inferInsert>,
  refusal: string,
): Promise<void> {
  return db.transaction(async (tx) => {
    const [run] = await tx
      .update(workflowRun)
      .set({ status: 'running', error: null, finishedAt: null, updatedAt: new Date() })
      .where(and(eq(workflowRun.id, runId), eq(workflowRun.status, from.run)))
      .returning({ id: workflowRun.id });
    if (!run) throw new HttpError(409, refusal);
    await tx
      .update(workflowRunStep)
      .set(step)
      .where(and(eq(workflowRunStep.runId, runId), eq(workflowRunStep.status, from.step)));
  });
}

const NOT_WAITING = 'This run is not waiting for approval';

export function approveStep(runId: number, userId: string): Promise<void> {
  return answerStep(
    runId,
    { run: 'waiting', step: 'review' },
    { status: 'done', reviewedByUserId: userId },
    NOT_WAITING,
  );
}

export function sendStepBack(runId: number, note: string, userId: string): Promise<void> {
  const trimmed = note.trim();
  if (!trimmed) throw new HttpError(400, 'Note is required');
  return answerStep(
    runId,
    { run: 'waiting', step: 'review' },
    { status: 'pending', note: trimmed, reviewedByUserId: userId },
    NOT_WAITING,
  );
}

export async function retryRun(runId: number): Promise<void> {
  try {
    await answerStep(
      runId,
      { run: 'failed', step: 'failed' },
      { status: 'pending' },
      'Only a failed run can be tried again',
    );
  } catch (error) {
    // One run of a workflow is active on an issue at a time.
    if (pgErrorCode(error) !== '23505') throw error;
    throw new HttpError(409, 'The workflow already runs on this issue');
  }
}

export async function stopRun(runId: number, userId: string): Promise<void> {
  if (!(await stopWorkflowRuns(eq(workflowRun.id, runId), userId))) {
    throw new HttpError(409, 'This run has already ended');
  }
}

import { beforeEach, describe, expect, it } from 'bun:test';
import { agentRun, db } from '@repo/db';
import { desc, eq } from 'drizzle-orm';
import { apiKeyApi, authedApi, createProject, type Api } from '#tests/helpers/app';
import { createAgent } from '#tests/helpers/agents';
import { signUpTestUser } from '#tests/helpers/auth';
import { resetDb } from '#tests/helpers/db';
import { markRunFailed, markRunSuccess } from '#modules/agents/core/run-queue';
import { advanceWorkflows } from '../../engine';

const workflows = (api: Api) => api.projects({ projectKey: 'MKT' }).workflows;

async function setup() {
  const owner = await signUpTestUser({ name: 'Owner' });
  const api = authedApi(owner.cookie);
  await createProject(api, { key: 'MKT', name: 'Marketing' });
  const columns = (await api.projects({ projectKey: 'MKT' }).get()).data!.columns;
  const column = (stateType: string) => columns.find((c) => c.stateType === stateType)!.id;
  const agent = async (username: string) =>
    (await createAgent(api, 'MKT', { name: username, username, kind: 'external' })).data!;
  const writer = await agent('writer');
  const checker = await agent('checker');
  return {
    api,
    writer,
    checker,
    backlog: column('backlog'),
    started: column('started'),
    done: column('completed'),
  };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const body = (s: Setup) => ({
  name: 'Write and check',
  columnId: s.started,
  endColumnId: s.done,
  steps: [
    { agentId: s.writer.agent.id, prompt: 'Write it.', needsApproval: true },
    { agentId: s.checker.agent.id, prompt: 'Check it.', needsApproval: false },
  ],
});

const createIssue = async (api: Api, columnId: number) =>
  (await api.projects({ projectKey: 'MKT' }).issues.post({ columnId, title: 'Checkout' })).data!;

const runsOf = async (api: Api, issueId: number) =>
  (await api.issues({ issueId })['workflow-runs'].get()).data!;

const agentRunsOf = (issueId: number) =>
  db.select().from(agentRun).where(eq(agentRun.issueId, issueId)).orderBy(desc(agentRun.id));

// Starts the workflow on a new issue and lets its first agent answer.
async function startedRun(s: Setup, output = 'The draft') {
  await workflows(s.api).post(body(s));
  const issue = await createIssue(s.api, s.started);
  await advanceWorkflows();
  await markRunSuccess((await agentRunsOf(issue.id))[0]!.id, output, null);
  await advanceWorkflows();
  return { issue, run: (await runsOf(s.api, issue.id))[0]! };
}

describe('workflows', () => {
  beforeEach(resetDb);

  it('runs the agents in turn, waits for the approval, and moves the issue on', async () => {
    const s = await setup();
    expect((await workflows(s.api).post(body(s))).status).toBe(201);
    const issue = await createIssue(s.api, s.backlog);
    expect(await runsOf(s.api, issue.id)).toEqual([]);

    await s.api.issues({ issueId: issue.id }).patch({ columnId: s.started });
    await advanceWorkflows();
    const [first, ...others] = await agentRunsOf(issue.id);
    expect(others).toEqual([]);
    expect(first).toMatchObject({ agentId: s.writer.agent.id, trigger: 'event' });
    expect(first!.prompt).toContain('step 1 of 2');
    expect(first!.prompt).toContain('Write it.');

    await advanceWorkflows();
    expect(await agentRunsOf(issue.id)).toHaveLength(1);

    await markRunSuccess(first!.id, 'The draft', null);
    await advanceWorkflows();
    await advanceWorkflows();
    const [waiting] = await runsOf(s.api, issue.id);
    expect(waiting).toMatchObject({
      status: 'waiting',
      steps: [{ status: 'review', output: 'The draft' }, { status: 'pending' }],
    });
    expect(await agentRunsOf(issue.id)).toHaveLength(1);

    const approved = await s.api['workflow-runs']({ runId: waiting!.id }).approve.post();
    expect(approved.data).toMatchObject({
      status: 'running',
      steps: [{ status: 'done', reviewedByName: 'Owner' }, { status: 'pending' }],
    });
    await advanceWorkflows();
    const [second] = await agentRunsOf(issue.id);
    expect(second).toMatchObject({ agentId: s.checker.agent.id, parentRunId: first!.id });
    expect(second!.prompt).toContain('The draft');

    await markRunSuccess(second!.id, 'Checked', null);
    await advanceWorkflows();
    expect(await runsOf(s.api, issue.id)).toMatchObject([{ status: 'done', error: null }]);
    expect((await s.api.issues({ issueId: issue.id }).get()).data).toMatchObject({
      columnId: s.done,
    });
  });

  it('sends a step back to its agent with the note', async () => {
    const s = await setup();
    const { issue, run } = await startedRun(s);
    const route = s.api['workflow-runs']({ runId: run.id });
    expect((await route['send-back'].post({ note: '  ' })).status).toBe(400);

    expect((await route['send-back'].post({ note: 'Make it shorter' })).status).toBe(200);
    await advanceWorkflows();

    const [again, ...others] = await agentRunsOf(issue.id);
    expect(others).toHaveLength(1);
    expect(again!.agentId).toBe(s.writer.agent.id);
    expect(again!.prompt).toContain('Make it shorter');
    expect(again!.prompt).toContain('The draft');
    expect((await route.approve.post()).status).toBe(409);
  });

  it('refuses an approval by an agent', async () => {
    const s = await setup();
    const { run } = await startedRun(s);
    const asAgent = apiKeyApi(s.writer.apiKey!);
    const answer = await asAgent['workflow-runs']({ runId: run.id }).approve.post();
    expect(answer.status).toBe(403);
    expect((await asAgent['workflow-runs']({ runId: run.id }).stop.post()).status).toBe(403);
  });

  it('fails with its agent and goes on once tried again', async () => {
    const s = await setup();
    await workflows(s.api).post(body(s));
    const issue = await createIssue(s.api, s.started);
    await advanceWorkflows();
    await markRunFailed((await agentRunsOf(issue.id))[0]!.id, 'No model');
    await advanceWorkflows();
    const [failed] = await runsOf(s.api, issue.id);
    expect(failed).toMatchObject({ status: 'failed', error: 'No model' });

    const route = s.api['workflow-runs']({ runId: failed!.id });
    expect((await route.retry.post()).data).toMatchObject({ status: 'running', error: null });
    await advanceWorkflows();
    expect(await agentRunsOf(issue.id)).toHaveLength(2);
    expect((await route.retry.post()).status).toBe(409);
  });

  it('refuses a retry while a later run of the workflow is active on the issue', async () => {
    const s = await setup();
    await workflows(s.api).post(body(s));
    const issue = await createIssue(s.api, s.started);
    await advanceWorkflows();
    await markRunFailed((await agentRunsOf(issue.id))[0]!.id, 'No model');
    await advanceWorkflows();
    const [failed] = await runsOf(s.api, issue.id);
    await s.api.issues({ issueId: issue.id }).patch({ columnId: s.backlog });
    await s.api.issues({ issueId: issue.id }).patch({ columnId: s.started });
    expect((await s.api['workflow-runs']({ runId: failed!.id }).retry.post()).status).toBe(409);
  });

  it('stops, and ends its agent run, when a person moves the issue away', async () => {
    const s = await setup();
    await workflows(s.api).post(body(s));
    const issue = await createIssue(s.api, s.started);
    await advanceWorkflows();

    await s.api.issues({ issueId: issue.id }).patch({ columnId: s.backlog });

    expect(await runsOf(s.api, issue.id)).toMatchObject([
      { status: 'canceled', steps: [{ status: 'canceled' }, { status: 'canceled' }] },
    ]);
    expect(await agentRunsOf(issue.id)).toMatchObject([{ status: 'canceled' }]);
  });

  it('goes on when an agent moves the issue, and does not start on a move of its own agent', async () => {
    const s = await setup();
    await workflows(s.api).post(body(s));
    const asAgent = apiKeyApi(s.writer.apiKey!);
    const issue = await createIssue(s.api, s.started);
    await advanceWorkflows();
    await asAgent.issues({ issueId: issue.id }).patch({ columnId: s.backlog });
    expect(await runsOf(s.api, issue.id)).toMatchObject([{ status: 'running' }]);

    const other = await createIssue(s.api, s.backlog);
    await asAgent.issues({ issueId: other.id }).patch({ columnId: s.started });
    expect(await runsOf(s.api, other.id)).toEqual([]);
  });

  it('starts the workflow of the last column, but two workflows do not start each other forever', async () => {
    const s = await setup();
    const single = (name: string, columnId: number, endColumnId: number) =>
      workflows(s.api).post({
        name,
        columnId,
        endColumnId,
        steps: [{ agentId: s.writer.agent.id, prompt: 'Go.', needsApproval: false }],
      });
    await single('There', s.started, s.done);
    await single('Back', s.done, s.started);
    const issue = await createIssue(s.api, s.started);
    for (let i = 0; i < 5; i++) {
      await advanceWorkflows();
      const [latest] = await agentRunsOf(issue.id);
      await markRunSuccess(latest!.id, 'ok', null);
    }
    await advanceWorkflows();
    expect((await runsOf(s.api, issue.id)).map((run) => run.workflowName)).toEqual([
      'Back',
      'There',
    ]);
  });

  it('keeps the issue in place and says why when its last column is full', async () => {
    const s = await setup();
    await s.api
      .projects({ projectKey: 'MKT' })
      .columns({ columnId: s.done })
      .patch({ wipLimit: 1, wipMode: 'hard' });
    await createIssue(s.api, s.done);
    const { issue, run } = await startedRun(s);
    await s.api['workflow-runs']({ runId: run.id }).approve.post();
    await advanceWorkflows();
    await markRunSuccess((await agentRunsOf(issue.id))[0]!.id, 'Checked', null);
    await advanceWorkflows();
    const [ended] = await runsOf(s.api, issue.id);
    expect(ended!.status).toBe('done');
    expect(ended!.error).toContain('The issue was not moved');
  });

  it('stops at a step whose agent was deleted', async () => {
    const s = await setup();
    const { issue, run } = await startedRun(s);
    await s.api
      .teams({ teamId: s.checker.agent.teamId })
      ['ai-agents']({ agentId: s.checker.agent.id })
      .delete();
    await s.api['workflow-runs']({ runId: run.id }).approve.post();
    await advanceWorkflows();
    expect(await runsOf(s.api, issue.id)).toMatchObject([
      { status: 'failed', error: 'The agent of this step was deleted' },
    ]);
  });

  it('does not start while paused, and an edit leaves the runs under way alone', async () => {
    const s = await setup();
    const { data: created } = await workflows(s.api).post(body(s));
    const route = workflows(s.api)({ workflowId: created!.id });
    const issue = await createIssue(s.api, s.started);
    const patched = await route.patch({
      status: 'paused',
      steps: [{ agentId: s.checker.agent.id, prompt: 'Only this.', needsApproval: false }],
    });
    expect(patched.data).toMatchObject({ status: 'paused', activeRuns: 1, steps: [{}] });
    expect(patched.data!.steps).toHaveLength(1);
    expect((await runsOf(s.api, issue.id))[0]!.steps).toHaveLength(2);

    const other = await createIssue(s.api, s.started);
    expect(await runsOf(s.api, other.id)).toEqual([]);

    expect((await route.delete()).status).toBe(204);
    expect((await workflows(s.api).get()).data).toEqual([]);
  });

  it('checks the name, the columns and the agents of a write', async () => {
    const s = await setup();
    const post = async (change: Partial<ReturnType<typeof body>>) =>
      (await workflows(s.api).post({ ...body(s), ...change })).status;
    await createProject(s.api, { key: 'OPS', name: 'Ops' });
    const foreign = (await s.api.projects({ projectKey: 'OPS' }).get()).data!.columns[0]!.id;
    const step = body(s).steps[0]!;

    expect(await post({ name: ' ' })).toBe(400);
    expect(await post({ columnId: foreign })).toBe(400);
    expect(await post({ endColumnId: foreign })).toBe(400);
    expect(await post({ endColumnId: s.started })).toBe(400);
    expect(await post({ steps: [] })).toBe(400);
    expect(await post({ steps: Array(11).fill(step) })).toBe(400);
    expect(await post({ steps: [{ ...step, prompt: ' ' }] })).toBe(400);
    expect(await post({ steps: [{ ...step, agentId: 999_999 }] })).toBe(400);
    expect(await post({ steps: Array(10).fill(step), endColumnId: null as never })).toBe(201);
    expect(await post({})).toBe(409);
  });

  it('is closed to someone outside the project', async () => {
    const s = await setup();
    const { issue, run } = await startedRun(s);
    const outsider = authedApi((await signUpTestUser({ name: 'Outsider' })).cookie);
    expect((await workflows(outsider).get()).status).toBe(403);
    expect((await outsider.issues({ issueId: issue.id })['workflow-runs'].get()).status).toBe(403);
    expect((await outsider['workflow-runs']({ runId: run.id }).approve.post()).status).toBe(403);
  });
});

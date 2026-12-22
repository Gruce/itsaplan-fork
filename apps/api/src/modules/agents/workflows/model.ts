import { t } from 'elysia';

const status = t.UnionEnum(['active', 'paused'], {
  // t.UnionEnum defaults to its first value, which would resume a paused workflow on a
  // PATCH that leaves the status out.
  default: undefined,
  description: "'paused' starts on no issue. Runs under way go on.",
});

const stepBody = t.Object({
  agentId: t.Integer({ description: 'An agent of the project.' }),
  prompt: t.String({ minLength: 1, maxLength: 20_000, description: 'The task of the step.' }),
  needsApproval: t.Boolean({
    description: "A person approves the step's result before the workflow goes on.",
  }),
});

export const createWorkflowBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 120 }),
  columnId: t.Integer({ description: 'An issue that enters this column starts a run.' }),
  endColumnId: t.Nullable(
    t.Integer({ description: 'Where the issue goes after the last step; null leaves it.' }),
  ),
  steps: t.Array(stepBody, { minItems: 1, maxItems: 10 }),
  status: t.Optional(status),
});

export const updateWorkflowBody = t.Partial(createWorkflowBody);

export const workflowParams = t.Object({ projectKey: t.String(), workflowId: t.Numeric() });
export const workflowRunParams = t.Object({ runId: t.Numeric() });
export const workflowIssueParams = t.Object({ issueId: t.Numeric() });

export const sendBackBody = t.Object({
  note: t.String({ minLength: 1, maxLength: 5_000, description: 'What the agent should change.' }),
});

const stepAgent = {
  agentId: t.Nullable(t.Number()),
  agentName: t.Nullable(t.String({ description: 'Null once the agent is deleted.' })),
  agentImage: t.Nullable(t.String()),
};

export const WorkflowResponse = t.Object({
  id: t.Number(),
  name: t.String(),
  columnId: t.Nullable(t.Number()),
  endColumnId: t.Nullable(t.Number()),
  status,
  activeRuns: t.Number({ description: 'Runs under way or waiting for approval.' }),
  steps: t.Array(
    t.Object({
      id: t.Number(),
      ...stepAgent,
      prompt: t.String(),
      needsApproval: t.Boolean(),
    }),
  ),
});

export const WorkflowListResponse = t.Array(WorkflowResponse);

export const WorkflowRunResponse = t.Object({
  id: t.Number(),
  workflowName: t.String(),
  issueIdentifier: t.String(),
  issueTitle: t.String(),
  status: t.UnionEnum(['running', 'waiting', 'done', 'failed', 'canceled']),
  error: t.Nullable(t.String()),
  createdAt: t.String(),
  finishedAt: t.Nullable(t.String()),
  steps: t.Array(
    t.Object({
      id: t.Number(),
      ...stepAgent,
      prompt: t.String(),
      needsApproval: t.Boolean(),
      status: t.UnionEnum(['pending', 'running', 'review', 'done', 'failed', 'canceled']),
      note: t.Nullable(t.String()),
      output: t.Nullable(t.String()),
      error: t.Nullable(t.String()),
      reviewedByName: t.Nullable(t.String()),
    }),
  ),
});

export const WorkflowRunListResponse = t.Array(WorkflowRunResponse);

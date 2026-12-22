import { Elysia, t } from 'elysia';
import { requireUser, type AuthUser } from '#shared/access';
import { authContext } from '#shared/auth-context';
import { entityGuard, guards } from '#shared/guards';
import { noContent } from '#shared/http';
import { HttpError } from '#shared/lib';
import { accessErrors, commonErrors, errors } from '#shared/responses';
import { getIssueProjectId } from '#modules/issues/service';
import { isAgentUser } from '../core/service';
import {
  createWorkflowBody,
  sendBackBody,
  updateWorkflowBody,
  WorkflowListResponse,
  WorkflowResponse,
  WorkflowRunListResponse,
  WorkflowRunResponse,
  workflowIssueParams,
  workflowParams,
  workflowRunParams,
} from './model';
import { approveStep, retryRun, sendStepBack, stopRun } from './runs';
import {
  createWorkflow,
  deleteWorkflow,
  getWorkflowRun,
  listIssueWorkflowRuns,
  listWorkflowRuns,
  listWorkflows,
  updateWorkflow,
  workflowRunProjectId,
} from './service';

// An approval is a person's check of the agents, so an agent's key does not give one.
async function requirePerson(user: AuthUser | null | undefined): Promise<string> {
  const { id } = requireUser(user);
  if (await isAgentUser(id)) throw new HttpError(403, 'Only a person answers a workflow run');
  return id;
}

export const workflowRoutes = new Elysia({
  name: 'agent-workflows',
  detail: { tags: ['Agent Workflows'] },
})
  .use(authContext)
  .use(guards)
  .macro({
    workflowIssue: entityGuard('agent_schedules', 'Issue not found', (params) =>
      getIssueProjectId(Number(params.issueId)),
    ),
    // Whoever may move the issue started the run that way, and may answer it.
    workflowRun: entityGuard('work_items', 'Workflow run not found', (params) =>
      workflowRunProjectId(Number(params.runId)),
    ),
  })
  .get('/projects/:projectKey/workflows', ({ project }) => listWorkflows(project.id), {
    permission: ['agent_schedules', 'read'],
    response: { 200: WorkflowListResponse, ...accessErrors },
    detail: { summary: "List a project's workflows" },
  })
  .post(
    '/projects/:projectKey/workflows',
    async ({ project, body, user, set }) => {
      const row = await createWorkflow(project.id, body, requireUser(user).id);
      set.status = 201;
      return row;
    },
    {
      permission: ['agent_schedules', 'create'],
      body: createWorkflowBody,
      response: { 201: WorkflowResponse, ...commonErrors, ...errors(409) },
      detail: { summary: 'Create a workflow' },
    },
  )
  .patch(
    '/projects/:projectKey/workflows/:workflowId',
    ({ project, params, body, user }) =>
      updateWorkflow(project.id, params.workflowId, body, requireUser(user).id),
    {
      permission: ['agent_schedules', 'edit'],
      params: workflowParams,
      body: updateWorkflowBody,
      response: { 200: WorkflowResponse, ...commonErrors, ...errors(409) },
      detail: {
        summary: 'Update a workflow',
        description: 'Runs under way keep the steps they started with.',
      },
    },
  )
  .delete(
    '/projects/:projectKey/workflows/:workflowId',
    async ({ project, params, user }) => {
      await deleteWorkflow(project.id, params.workflowId, requireUser(user).id);
      return noContent();
    },
    {
      permission: ['agent_schedules', 'delete'],
      params: workflowParams,
      response: { 204: t.Void(), ...commonErrors },
      detail: {
        summary: 'Delete a workflow',
        description: 'Stops its runs and deletes their history.',
      },
    },
  )
  .get(
    '/projects/:projectKey/workflows/:workflowId/runs',
    ({ project, params }) => listWorkflowRuns(project.id, params.workflowId),
    {
      permission: ['agent_schedules', 'read'],
      params: workflowParams,
      response: { 200: WorkflowRunListResponse, ...commonErrors },
      detail: { summary: 'List the last 50 runs of a workflow' },
    },
  )
  .get('/issues/:issueId/workflow-runs', ({ params }) => listIssueWorkflowRuns(params.issueId), {
    workflowIssue: 'read',
    params: workflowIssueParams,
    response: { 200: WorkflowRunListResponse, ...commonErrors },
    detail: { summary: "List an issue's workflow runs" },
  })
  .post(
    '/workflow-runs/:runId/approve',
    async ({ params, user }) => {
      await approveStep(params.runId, await requirePerson(user));
      return getWorkflowRun(params.runId);
    },
    {
      workflowRun: 'edit',
      params: workflowRunParams,
      response: { 200: WorkflowRunResponse, ...commonErrors, ...errors(409) },
      detail: { summary: 'Approve a workflow step' },
    },
  )
  .post(
    '/workflow-runs/:runId/send-back',
    async ({ params, body, user }) => {
      await sendStepBack(params.runId, body.note, await requirePerson(user));
      return getWorkflowRun(params.runId);
    },
    {
      workflowRun: 'edit',
      params: workflowRunParams,
      body: sendBackBody,
      response: { 200: WorkflowRunResponse, ...commonErrors, ...errors(409) },
      detail: { summary: 'Send a workflow step back to its agent' },
    },
  )
  .post(
    '/workflow-runs/:runId/retry',
    async ({ params, user }) => {
      await requirePerson(user);
      await retryRun(params.runId);
      return getWorkflowRun(params.runId);
    },
    {
      workflowRun: 'edit',
      params: workflowRunParams,
      response: { 200: WorkflowRunResponse, ...commonErrors, ...errors(409) },
      detail: { summary: 'Try the failed step of a workflow run again' },
    },
  )
  .post(
    '/workflow-runs/:runId/stop',
    async ({ params, user }) => {
      await stopRun(params.runId, await requirePerson(user));
      return getWorkflowRun(params.runId);
    },
    {
      workflowRun: 'edit',
      params: workflowRunParams,
      response: { 200: WorkflowRunResponse, ...commonErrors, ...errors(409) },
      detail: { summary: 'Stop a workflow run' },
    },
  );

import { request } from '@/lib/api/core/client';

interface StepAgent {
  // Null once the agent is deleted.
  agentId: number | null;
  agentName: string | null;
  agentImage: string | null;
}

export interface WorkflowStep extends StepAgent {
  id: number;
  prompt: string;
  needsApproval: boolean;
}

export interface Workflow {
  id: number;
  name: string;
  // Null once the column is deleted.
  columnId: number | null;
  endColumnId: number | null;
  status: 'active' | 'paused';
  activeRuns: number;
  steps: WorkflowStep[];
}

export interface WorkflowInput {
  name: string;
  columnId: number;
  endColumnId: number | null;
  steps: { agentId: number; prompt: string; needsApproval: boolean }[];
  status?: Workflow['status'];
}

export interface WorkflowRunStep extends WorkflowStep {
  status: 'pending' | 'running' | 'review' | 'done' | 'failed' | 'canceled';
  // What the person who sent the step back asked for.
  note: string | null;
  output: string | null;
  error: string | null;
  reviewedByName: string | null;
}

export interface WorkflowRun {
  id: number;
  workflowName: string;
  issueIdentifier: string;
  issueTitle: string;
  status: 'running' | 'waiting' | 'done' | 'failed' | 'canceled';
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  steps: WorkflowRunStep[];
}

export type WorkflowRunAnswer =
  { action: 'approve' | 'retry' | 'stop' } | { action: 'send-back'; note: string };

const base = (projectKey: string) => `/projects/${projectKey}/workflows`;

export const listWorkflows = (projectKey: string) => request<Workflow[]>(base(projectKey));

export const createWorkflow = (projectKey: string, input: WorkflowInput) =>
  request<Workflow>(base(projectKey), { method: 'POST', body: JSON.stringify(input) });

export const updateWorkflow = (projectKey: string, id: number, patch: Partial<WorkflowInput>) =>
  request<Workflow>(`${base(projectKey)}/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });

export const deleteWorkflow = (projectKey: string, id: number) =>
  request<void>(`${base(projectKey)}/${id}`, { method: 'DELETE' });

export const listWorkflowRuns = (projectKey: string, id: number) =>
  request<WorkflowRun[]>(`${base(projectKey)}/${id}/runs`);

export const listIssueWorkflowRuns = (issueId: number) =>
  request<WorkflowRun[]>(`/issues/${issueId}/workflow-runs`);

export const answerWorkflowRun = (runId: number, { action, ...body }: WorkflowRunAnswer) =>
  request<WorkflowRun>(`/workflow-runs/${runId}/${action}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

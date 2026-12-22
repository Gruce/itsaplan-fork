import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  answerWorkflowRun,
  createWorkflow,
  deleteWorkflow,
  listIssueWorkflowRuns,
  listWorkflowRuns,
  listWorkflows,
  updateWorkflow,
  type WorkflowInput,
  type WorkflowRunAnswer,
} from '@/lib/api/endpoints/workflows';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { revScope } from '@/utils/revScopes';
import { qk } from './queryKeys';

// The live refresh tells when an agent ends. The workflow goes on shortly after it, so a list with
// a run under way is also polled.
const POLL_MS = 5_000;

export function useWorkflows(projectKey: string, enabled: boolean) {
  useLiveRefresh({
    scope: revScope.runnerQueue,
    targets: [qk.workflows(projectKey)],
    enabled,
  });
  return useQuery({
    queryKey: qk.workflows(projectKey),
    queryFn: () => listWorkflows(projectKey),
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some((workflow) => workflow.activeRuns > 0) ? POLL_MS : false,
  });
}

// Under the key of the workflows, whose live refresh covers it.
export function useWorkflowRuns(projectKey: string, workflowId: number) {
  return useQuery({
    queryKey: qk.workflowRuns(projectKey, workflowId),
    queryFn: () => listWorkflowRuns(projectKey, workflowId),
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.status === 'running') ? POLL_MS : false,
  });
}

export function useIssueWorkflowRuns(issueId: number, enabled: boolean) {
  useLiveRefresh({
    scope: revScope.issue(issueId),
    targets: [qk.issueWorkflowRuns(issueId)],
    enabled,
  });
  return useQuery({
    queryKey: qk.issueWorkflowRuns(issueId),
    queryFn: () => listIssueWorkflowRuns(issueId),
    enabled,
  });
}

export function useSaveWorkflow(projectKey: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: Partial<WorkflowInput> }) =>
      updateWorkflow(projectKey, id, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.workflows(projectKey) }),
  });
}

export function useCreateWorkflow(projectKey: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: WorkflowInput) => createWorkflow(projectKey, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.workflows(projectKey) }),
  });
}

export function useDeleteWorkflow(projectKey: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteWorkflow(projectKey, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.workflows(projectKey) }),
  });
}

// A run shows on its issue and in the history of its workflow.
export function useAnswerWorkflowRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ runId, answer }: { runId: number; answer: WorkflowRunAnswer }) =>
      answerWorkflowRun(runId, answer),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['workflows'] }),
        qc.invalidateQueries({ queryKey: ['issueWorkflowRuns'] }),
      ]),
  });
}

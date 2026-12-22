import { useState } from 'react';
import type { ProjectAgent } from '@/lib/api/endpoints/agents';
import type { Workflow, WorkflowInput } from '@/lib/api/endpoints/workflows';
import type { WorkflowStepDraft } from '../components/workflows/SettingsWorkflowStepFields';

const MAX_STEPS = 10;
export const NO_END_COLUMN = 'none';

// The fields of a workflow in its dialog, and what they save as once they are complete. An agent
// that was deleted or left the project is not picked, so its step asks for another.
export function useWorkflowForm(initial: Workflow | undefined, agents: ProjectAgent[]) {
  const newStep = (): WorkflowStepDraft => ({
    key: crypto.randomUUID(),
    agentId: agents.length === 1 ? String(agents[0]!.id) : '',
    prompt: '',
    needsApproval: false,
  });
  const [name, setName] = useState(initial?.name ?? '');
  const [columnId, setColumnId] = useState(String(initial?.columnId ?? ''));
  const [endColumnId, setEndColumnId] = useState(String(initial?.endColumnId ?? NO_END_COLUMN));
  const [steps, setSteps] = useState<WorkflowStepDraft[]>(
    () =>
      initial?.steps.map((step) => ({
        key: String(step.id),
        agentId: agents.some((agent) => agent.id === step.agentId) ? String(step.agentId) : '',
        prompt: step.prompt,
        needsApproval: step.needsApproval,
      })) ?? [newStep()],
  );

  const complete =
    name.trim() !== '' &&
    columnId !== '' &&
    columnId !== endColumnId &&
    steps.every((step) => step.agentId !== '' && step.prompt.trim() !== '');
  const input: WorkflowInput | null = complete
    ? {
        name: name.trim(),
        columnId: Number(columnId),
        endColumnId: endColumnId === NO_END_COLUMN ? null : Number(endColumnId),
        steps: steps.map((step) => ({
          agentId: Number(step.agentId),
          prompt: step.prompt.trim(),
          needsApproval: step.needsApproval,
        })),
      }
    : null;

  return {
    name,
    setName,
    columnId,
    setColumnId: (id: string) => {
      setColumnId(id);
      if (id === endColumnId) setEndColumnId(NO_END_COLUMN);
    },
    endColumnId,
    setEndColumnId,
    steps,
    changeStep: (key: string, change: Partial<WorkflowStepDraft>) =>
      setSteps((all) => all.map((step) => (step.key === key ? { ...step, ...change } : step))),
    moveStep: (from: number, to: number) =>
      setSteps((all) => {
        const next = all.filter((_, index) => index !== from);
        next.splice(to, 0, all[from]!);
        return next;
      }),
    removeStep: (key: string) => setSteps((all) => all.filter((step) => step.key !== key)),
    addStep: steps.length < MAX_STEPS ? () => setSteps((all) => [...all, newStep()]) : undefined,
    input,
  };
}

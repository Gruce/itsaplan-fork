'use client';

import { ClipboardList, Workflow } from 'lucide-react';
import type { ProjectDetail } from '@/lib/api/endpoints/projects';
import { usePermissions } from '@/hooks/usePermissions';
import type { SettingsSection } from '@/utils/settingsSections';
import SettingsFormsPreview from '@/features/settings/components/forms/SettingsFormsPreview';
import SettingsWorkflowsPage from '@/features/settings/SettingsWorkflowsPage';

// The core's project settings sections with the ones this fork adds: the agent workflows after the
// schedules, to those who read the schedules, and a preview of the forms after the webhooks, to
// the people who govern the project's settings. `project` is null until the Shell has loaded it.
export default function useProjectSettingsSections(
  project: ProjectDetail | null,
  core: SettingsSection[],
): SettingsSection[] {
  const { isAdmin } = usePermissions(project);
  const sections = insertAfter(core, 'schedules', {
    slug: 'workflows',
    icon: Workflow,
    resource: 'agent_schedules',
    group: 'ai-team',
    Component: SettingsWorkflowsPage,
  });
  if (!isAdmin) return sections;
  return insertAfter(sections, 'webhooks', {
    slug: 'forms',
    icon: ClipboardList,
    resource: 'work_items',
    group: 'automation',
    Component: SettingsFormsPreview,
  });
}

function insertAfter(sections: SettingsSection[], slug: string, section: SettingsSection) {
  const at = sections.findIndex((one) => one.slug === slug) + 1;
  return [...sections.slice(0, at), section, ...sections.slice(at)];
}

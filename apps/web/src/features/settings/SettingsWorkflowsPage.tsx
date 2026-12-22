'use client';

import { useShell } from '@/context/shellContext';
import { SettingsResourceProvider } from './context/settingsPermission';
import SettingsWorkflows from './components/workflows/SettingsWorkflows';

// The Workflows page, listed after the schedules in the main sidebar's AI Team group.
export default function SettingsWorkflowsPage() {
  const { project } = useShell();
  if (!project) return null;
  return (
    <SettingsResourceProvider resource="agent_schedules">
      <SettingsWorkflows project={project} />
    </SettingsResourceProvider>
  );
}

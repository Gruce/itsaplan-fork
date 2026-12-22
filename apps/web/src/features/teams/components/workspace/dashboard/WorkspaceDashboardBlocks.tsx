'use client';

import { useTranslations } from 'next-intl';
import type { WorkspaceDashboard } from '@/lib/api/endpoints/workspaces';
import { useWorkspaceSlug } from '@/hooks/useWorkspaceSlug';
import { formatDateTime } from '@/utils/dates';
import { formatMinutes } from '@/utils/estimate';
import { projectPath, teamPath } from '@/utils/paths';
import Avatar from '@/components/common/Avatar';
import WorkspaceDashboardBars from './WorkspaceDashboardBars';
import WorkspaceDashboardBlock from './WorkspaceDashboardBlock';
import WorkspaceDashboardFlow from './WorkspaceDashboardFlow';
import WorkspaceDashboardRow from './WorkspaceDashboardRow';

export default function WorkspaceDashboardBlocks({ dashboard }: { dashboard: WorkspaceDashboard }) {
  const t = useTranslations('teams.workspace.dashboard');
  const tBlocks = useTranslations('sections.previews.dashboard.blocks');
  const ws = useWorkspaceSlug() ?? '';
  const { projects, teams, time, flow, runs, schedules } = dashboard;
  const period = t('period');

  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
      <WorkspaceDashboardBlock
        title={tBlocks('projects')}
        note={period}
        empty={projects.length === 0 && t('empty')}
      >
        <ul>
          {projects.map((project) => (
            <WorkspaceDashboardRow
              key={project.id}
              name={project.name}
              detail={t('openIssues', { count: project.openIssues })}
              value={t('changes', { count: project.changes })}
              href={projectPath(ws, project.ref)}
            />
          ))}
        </ul>
      </WorkspaceDashboardBlock>
      <WorkspaceDashboardBlock
        title={tBlocks('teams')}
        note={period}
        empty={teams.length === 0 && t('empty')}
      >
        <ul>
          {teams.map((team) => (
            <WorkspaceDashboardRow
              key={team.id}
              name={team.name}
              value={t('changes', { count: team.changes })}
              href={teamPath(ws, team.ref)}
            />
          ))}
        </ul>
      </WorkspaceDashboardBlock>
      <WorkspaceDashboardBlock
        title={tBlocks('time')}
        note={period}
        empty={time.people.length === 0 && t('empty')}
      >
        <WorkspaceDashboardBars days={time.days} format={formatMinutes} />
        <ul>
          {time.people.map((person) => (
            <WorkspaceDashboardRow
              key={person.userId}
              icon={<Avatar name={person.name} image={person.image} />}
              name={person.name}
              value={formatMinutes(person.minutes)}
            />
          ))}
        </ul>
      </WorkspaceDashboardBlock>
      <WorkspaceDashboardBlock
        title={tBlocks('flow')}
        note={t('flowPeriod')}
        empty={flow.length === 0 && t('empty')}
      >
        <WorkspaceDashboardFlow flow={flow} />
      </WorkspaceDashboardBlock>
      <WorkspaceDashboardBlock
        title={tBlocks('agents')}
        note={period}
        empty={runs.agents.length === 0 && t('empty')}
      >
        <WorkspaceDashboardBars days={runs.days} />
        <ul>
          {runs.agents.map((agent) => (
            <WorkspaceDashboardRow
              key={agent.agentId}
              icon={<Avatar name={agent.name} image={agent.image} />}
              name={agent.name}
              value={t('runs', { count: agent.runs })}
            />
          ))}
        </ul>
      </WorkspaceDashboardBlock>
      <WorkspaceDashboardBlock
        title={tBlocks('schedules')}
        empty={schedules.length === 0 && t('noSchedules')}
      >
        <ul>
          {schedules.map((schedule) => (
            <WorkspaceDashboardRow
              key={schedule.id}
              name={schedule.name}
              detail={schedule.projectName}
              value={formatDateTime(schedule.nextRunAt)}
            />
          ))}
        </ul>
      </WorkspaceDashboardBlock>
    </div>
  );
}

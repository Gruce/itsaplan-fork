import { beforeEach, describe, expect, it } from 'bun:test';
import { authedApi, createProject } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { resetDb } from '#tests/helpers/db';

const today = () => new Date().toISOString().slice(0, 10);

describe('workspace dashboard', () => {
  beforeEach(resetDb);

  it('answers an empty workspace', async () => {
    const owner = await signUpTestUser({ name: 'Root' });
    const response = await authedApi(owner.cookie)
      .workspaces({ workspaceId: owner.workspaceId! })
      .dashboard.get();
    expect(response.status).toBe(200);
    expect(response.data).toMatchObject({
      summary: { teams: 1, projects: 0, people: 1, agents: 0, openIssues: 0, storageBytes: 0 },
      flow: [],
      projects: [],
      teams: [],
      schedules: [],
    });
    expect(response.data!.time.days).toHaveLength(30);
    expect(response.data!.runs.days).toHaveLength(30);
  });

  it('counts the work of its own projects only', async () => {
    const owner = await signUpTestUser({ name: 'Root' });
    const other = await signUpTestUser({ name: 'Other' });
    const api = authedApi(owner.cookie);
    const addIssue = async (client: typeof api, key: string) => {
      const project = (await createProject(client, { key, name: key })).data!;
      const ref = client.projects({ projectKey: project.ref });
      const columnId = (await ref.get()).data!.columns[0]!.id;
      return (await ref.issues.post({ title: 'Launch', columnId })).data!;
    };
    const issue = await addIssue(api, 'MKT');
    await addIssue(authedApi(other.cookie), 'OPS');
    const logged = await api
      .issues({ issueId: issue.id })
      .worklogs.post({ minutes: 90, spentOn: today() });
    expect(logged.status).toBe(201);

    const { data } = await api.workspaces({ workspaceId: owner.workspaceId! }).dashboard.get();
    expect(data!.summary).toMatchObject({ projects: 1, openIssues: 1 });
    expect(data!.projects).toMatchObject([{ name: 'MKT', openIssues: 1 }]);
    expect(data!.projects[0]!.changes).toBeGreaterThan(0);
    expect(data!.teams).toHaveLength(1);
    expect(data!.time.people).toMatchObject([{ name: 'Root', minutes: 90 }]);
    expect(data!.time.days.reduce((sum, day) => sum + day.value, 0)).toBe(90);
    expect(data!.flow).toMatchObject([{ created: 1, closed: 0 }]);
  });

  it('is read by the managers of the workspace only', async () => {
    const owner = await signUpTestUser({ name: 'Root' });
    const person = authedApi((await signUpTestUser({ name: 'Person' })).cookie);
    const response = await person.workspaces({ workspaceId: owner.workspaceId! }).dashboard.get();
    expect(response.status).toBe(404);
  });
});

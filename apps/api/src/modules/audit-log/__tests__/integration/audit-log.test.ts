import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { setRequestTracker } from '#shared/request-tracker';
import { setOwnedWorkspaceLimit } from '#shared/limits';
import { app, authedApi, createProject } from '#tests/helpers/app';
import { signUpTestUser } from '#tests/helpers/auth';
import { resetDb } from '#tests/helpers/db';
import { startAuditLog } from '../../tracker';

async function setup() {
  const owner = await signUpTestUser({ name: 'Root' });
  const api = authedApi(owner.cookie);
  const workspaceId = owner.workspaceId!;
  const log = async (search?: string) =>
    (await api.workspaces({ workspaceId })['audit-log'].get({ query: { search } })).data!.items;
  return { api, workspaceId, log };
}

describe('audit log', () => {
  beforeAll(() => startAuditLog(app.routes));
  afterAll(() => setRequestTracker());
  beforeEach(resetDb);

  it('names who changed what and where, newest first', async () => {
    const { api, log } = await setup();
    const project = (await createProject(api, { key: 'MKT', name: 'Marketing' })).data!;
    const ref = api.projects({ projectKey: project.ref });
    const columnId = (await ref.get()).data!.columns[0]!.id;
    const issue = (await ref.issues.post({ title: 'Launch', columnId })).data!;
    await api.issues({ issueId: issue.id }).delete();
    await ref.delete();

    const items = await log();
    expect(
      items.map(({ actorName, action, place, item }) => [actorName, action, place, item]),
    ).toEqual([
      ['Root', 'Delete a project', 'Marketing', null],
      ['Root', 'Delete an issue', 'Marketing', 'MKT-1 Launch'],
      ['Root', 'Create an issue', 'Marketing', 'Launch'],
      ['Root', 'Create a project', expect.any(String), 'Marketing'],
    ]);
    expect((await log('launch')).length).toBe(2);
    expect(await log('100%')).toEqual([]);
  });

  it('leaves out refused changes, comments and the titles of documents', async () => {
    const { api, log } = await setup();
    const project = (await createProject(api, { key: 'MKT', name: 'Marketing' })).data!;
    const ref = api.projects({ projectKey: project.ref });
    const columnId = (await ref.get()).data!.columns[0]!.id;
    const issue = (await ref.issues.post({ title: 'Launch', columnId })).data!;
    expect((await api.issues({ issueId: issue.id }).comments.post({ body: 'Hi' })).status).toBe(
      201,
    );
    expect((await ref.columns.post({ name: '', stateType: 'started' })).status).toBe(400);
    expect((await ref.documents.post({ title: 'Salaries' })).status).toBe(201);

    const items = await log();
    expect(items.map((entry) => entry.action)).toEqual([
      'Create a document',
      'Create an issue',
      'Create a project',
    ]);
    expect(items[0]!.item).toBeNull();
  });

  it('keeps each workspace and the instance apart', async () => {
    const { api, log } = await setup();
    setOwnedWorkspaceLimit(0);
    const second = (await api.workspaces.post({ name: 'Second' })).data!;
    await api.workspaces({ workspaceId: second.id }).patch({ name: 'Renamed' });
    await api.god['sharing-settings'].put({ sharingEnabled: true } as never);
    expect(await log()).toEqual([]);
    const own = await api.workspaces({ workspaceId: second.id })['audit-log'].get({ query: {} });
    expect(own.data!.items.map((entry) => entry.action)).toEqual([
      'Update a workspace',
      'Create a workspace',
    ]);

    await api.workspaces({ workspaceId: second.id }).delete();
    const instance = (await api.god['audit-log'].get({ query: {} })).data!.items;
    expect(instance[0]).toMatchObject({ action: 'Delete a workspace', place: 'Renamed' });
    setOwnedWorkspaceLimit();
  });

  it('is read by the managers of the workspace and the instance owner only', async () => {
    const { workspaceId } = await setup();
    const person = authedApi((await signUpTestUser({ name: 'Person' })).cookie);
    const query = { query: {} };
    expect((await person.workspaces({ workspaceId })['audit-log'].get(query)).status).toBe(404);
    expect((await person.god['audit-log'].get(query)).status).toBe(403);
  });
});

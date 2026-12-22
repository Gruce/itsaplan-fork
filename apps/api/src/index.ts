import { startJobEnvMove } from '@repo/db';
import { app } from './app';
import { startBackgroundJobs } from './background';
import { setOwnedWorkspaceLimit } from '#shared/limits';
import { startAuditLog } from '#modules/audit-log/tracker';

// This fork gives a person any number of workspaces. Set before the port is bound, so no
// request sees the default of one.
setOwnedWorkspaceLimit(0);
startAuditLog(app.routes);

// Bind the port. The app itself is assembled in ./app.ts (without `.listen()`)
// so tests can import it and drive routes in memory.
app.listen(Number(process.env.API_PORT ?? 3000));

startJobEnvMove('api');
startBackgroundJobs();

console.log(`🦊 API running at http://${app.server?.hostname}:${app.server?.port}`);

export type { App } from './app';

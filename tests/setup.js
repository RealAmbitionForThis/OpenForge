import { beforeEach } from 'vitest';
import { resetMockClient, resetClients, resetQueue, resetTokenMonitor } from '@openforge/agents';

process.env.OPENFORGE_TEST_MODE = 'true';

beforeEach(() => {
  resetMockClient();
  resetClients();
  resetQueue();
  resetTokenMonitor();
});

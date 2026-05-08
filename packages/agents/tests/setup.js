import { beforeEach } from 'vitest';
import { resetMockClient, resetClients, resetQueue, resetTokenMonitor } from '../src/index.js';

process.env.OPENFORGE_TEST_MODE = 'true';

beforeEach(() => {
  resetMockClient();
  resetClients();
  resetQueue();
  resetTokenMonitor();
});

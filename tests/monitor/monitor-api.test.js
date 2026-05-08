import { describe, it, expect } from 'vitest';
import { GET } from '../../app/api/monitor/route.js';

describe('/api/monitor', () => {
  it('returns active ops, memory, llm status, queue status', async () => {
    const res = await GET();
    const data = await res.json();
    expect(data).toHaveProperty('activeOperations');
    expect(data).toHaveProperty('memory');
    expect(data).toHaveProperty('llm');
    expect(data).toHaveProperty('queue');
    expect(data).toHaveProperty('uptime');
    expect(typeof data.uptime).toBe('number');
  });
});

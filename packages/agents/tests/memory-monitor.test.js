import { describe, it, expect, vi, afterEach } from 'vitest';
import { MemoryMonitor } from '../src/index.js';

const original = process.memoryUsage;

afterEach(() => {
  process.memoryUsage = original;
});

function mockUsage(heapMb) {
  process.memoryUsage = () => ({
    heapUsed: heapMb * 1024 * 1024,
    heapTotal: heapMb * 1024 * 1024 * 1.2,
    rss: heapMb * 1024 * 1024 * 1.5,
    external: 0,
    arrayBuffers: 0,
  });
}

describe('MemoryMonitor', () => {
  it('simulate high heap → warning emitted', () => {
    const onWarning = vi.fn();
    const m = new MemoryMonitor({ thresholdMb: 100, onWarning });
    mockUsage(200);
    const r = m.check();
    expect(onWarning).toHaveBeenCalled();
    expect(r.kind).toBe('high');
    expect(m.warned).toBe(true);
  });

  it('heap drops back → warning resets', () => {
    const onWarning = vi.fn();
    const m = new MemoryMonitor({ thresholdMb: 100, onWarning });
    mockUsage(200);
    m.check();
    expect(m.warned).toBe(true);
    mockUsage(50); // below 70% of threshold (70MB)
    const r = m.check();
    expect(r.kind).toBe('recovered');
    expect(m.warned).toBe(false);
  });
});

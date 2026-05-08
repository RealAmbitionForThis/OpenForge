import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  MonitoredOperation,
  OperationRegistry,
  getRegistry,
  resetRegistry,
} from '../src/index.js';

beforeEach(() => {
  resetRegistry();
});

describe('MonitoredOperation', () => {
  it('completes within timeout → returns result normally', async () => {
    const op = new MonitoredOperation('quick', { timeout: 1000 });
    const result = await op.run(async () => 42);
    expect(result).toBe(42);
    expect(op.status).toBe('complete');
  });

  it('exceeds timeout → throws timeout error and kills children', async () => {
    const op = new MonitoredOperation('slow', { timeout: 80 });
    const fakeProc = { killed: false, kill: vi.fn(function () { this.killed = true; }) };
    await expect(op.run(async (m) => {
      m.trackChild(fakeProc);
      await new Promise((r) => setTimeout(r, 1000));
    })).rejects.toThrow(/timed out after/);
    expect(op.status).toBe('timeout');
    expect(fakeProc.kill).toHaveBeenCalled();
  });

  it('stall detection: no reportProgress for stallThreshold → onStall fires', async () => {
    const onStall = vi.fn();
    const op = new MonitoredOperation('stallable', { timeout: 500, stallThreshold: 50, onStall });
    await op.run(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    expect(onStall).toHaveBeenCalled();
    expect(onStall.mock.calls[0][0]).toBeGreaterThanOrEqual(50);
  });

  it('abort → kills tracked children, status is aborted', async () => {
    const op = new MonitoredOperation('abortable', { timeout: 5000 });
    const fakeProc = { killed: false, kill: vi.fn(function () { this.killed = true; }) };
    const promise = op.run(async (m) => {
      m.trackChild(fakeProc);
      await new Promise((_, reject) => {
        m.signal().addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      });
    });
    setTimeout(() => op.abort(), 30);
    await expect(promise).rejects.toThrow();
    expect(op.status).toBe('aborted');
    expect(fakeProc.kill).toHaveBeenCalled();
  });

  it('nested operations: inner timeout does not kill outer operation', async () => {
    const outer = new MonitoredOperation('outer', { timeout: 1000 });
    const result = await outer.run(async (outerMonitor) => {
      const inner = new MonitoredOperation('inner', { timeout: 30, parent: outerMonitor });
      try {
        await inner.run(async () => new Promise((r) => setTimeout(r, 200)));
      } catch {
        // inner timed out — outer continues
      }
      return 'outer-finished';
    });
    expect(result).toBe('outer-finished');
    expect(outer.status).toBe('complete');
  });
});

describe('OperationRegistry', () => {
  it('tracks active operations, moves to history on complete', async () => {
    const registry = new OperationRegistry();
    const op = new MonitoredOperation('tracked', { timeout: 200 });
    registry.register(op);
    expect(registry.getActive().length).toBe(1);
    await op.run(async () => 'ok');
    registry.complete(op);
    expect(registry.getActive().length).toBe(0);
    expect(registry.getHistory().length).toBe(1);
  });

  it('abortAll kills everything', async () => {
    const registry = new OperationRegistry();
    const op1 = new MonitoredOperation('op1', { timeout: 5000 });
    const op2 = new MonitoredOperation('op2', { timeout: 5000 });
    registry.register(op1);
    registry.register(op2);
    const p1 = op1.run(async (m) => new Promise((_, reject) => {
      m.signal().addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    const p2 = op2.run(async (m) => new Promise((_, reject) => {
      m.signal().addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    registry.abortAll();
    await expect(p1).rejects.toThrow();
    await expect(p2).rejects.toThrow();
  });

  it('global registry singleton persists across imports', () => {
    const r1 = getRegistry();
    const r2 = getRegistry();
    expect(r1).toBe(r2);
  });
});

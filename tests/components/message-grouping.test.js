import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import '../setup.js';
import { Message } from '../../components/chat/Message.js';
import { groupSegments } from '../../components/chat/ToolCallStack.js';
import { useStore } from '../../lib/store.js';

// React 19 testing flag — silences the "act not configured" warning while
// allowing async render flushes to behave deterministically.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function resetStore() {
  useStore.setState({ messages: [], expandedToolCalls: {}, expandedToolGroups: {}, expandedThinking: {}, streamingMessageId: null });
}

function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root.render(node); });
  return container;
}

beforeEach(() => {
  resetStore();
});

afterEach(() => {
  if (root) act(() => root.unmount());
  if (container) container.remove();
  root = null;
  container = null;
});

function makeCall(id, name, opts = {}) {
  return {
    id,
    name,
    args: opts.args || {},
    status: opts.status || 'complete',
    duration: opts.duration ?? 1000,
    result: opts.result ?? `result of ${id}`,
  };
}

function $$(sel) { return [...container.querySelectorAll(sel)]; }
function $(sel) { return container.querySelector(sel); }
function byTestId(id) { return container.querySelector(`[data-testid="${id}"]`); }
function allByTestId(id) { return [...container.querySelectorAll(`[data-testid="${id}"]`)]; }
function click(el) { act(() => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); }); }

describe('groupSegments', () => {
  it('groups consecutive tool segments of length >= 2', () => {
    const segs = [{ type: 'tool', id: 't1' }, { type: 'tool', id: 't2' }];
    const byId = { t1: makeCall('t1', 'read_file'), t2: makeCall('t2', 'grep') };
    const out = groupSegments(segs, byId);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('group');
    expect(out[0].calls.map((c) => c.id)).toEqual(['t1', 't2']);
  });

  it('keeps single tool segments inline (not a group)', () => {
    const segs = [
      { type: 'text', content: 'before' },
      { type: 'tool', id: 't1' },
      { type: 'text', content: 'after' },
    ];
    const byId = { t1: makeCall('t1', 'read_file') };
    const out = groupSegments(segs, byId);
    expect(out.map((e) => e.kind)).toEqual(['text', 'tool', 'text']);
  });

  it('produces group, text, group for 2-tools, text, 3-tools', () => {
    const segs = [
      { type: 'tool', id: 't1' }, { type: 'tool', id: 't2' },
      { type: 'text', content: 'middle' },
      { type: 'tool', id: 't3' }, { type: 'tool', id: 't4' }, { type: 'tool', id: 't5' },
    ];
    const byId = {
      t1: makeCall('t1', 'a'), t2: makeCall('t2', 'b'),
      t3: makeCall('t3', 'c'), t4: makeCall('t4', 'd'), t5: makeCall('t5', 'e'),
    };
    const out = groupSegments(segs, byId);
    expect(out.map((e) => e.kind)).toEqual(['group', 'text', 'group']);
    expect(out[0].calls).toHaveLength(2);
    expect(out[2].calls).toHaveLength(3);
  });
});

describe('Message rendering', () => {
  it('renders a collapsed group with count, tool names, and total duration', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [
        makeCall('t1', 'read_file', { duration: 1200 }),
        makeCall('t2', 'grep', { duration: 800 }),
      ],
      segments: [{ type: 'tool', id: 't1' }, { type: 'tool', id: 't2' }],
    };
    mount(<Message message={message} />);
    expect(byTestId('tool-group-count').textContent).toMatch(/2 tool calls/);
    expect(byTestId('tool-group-names').textContent).toContain('read_file');
    expect(byTestId('tool-group-names').textContent).toContain('grep');
    expect(byTestId('tool-group-duration').textContent).toMatch(/2\.0s/);
    // Args/results should be hidden while collapsed.
    expect(container.textContent).not.toContain('result of t1');
  });

  it('expands group on click to show individual cards', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [makeCall('t1', 'read_file'), makeCall('t2', 'grep')],
      segments: [{ type: 'tool', id: 't1' }, { type: 'tool', id: 't2' }],
    };
    mount(<Message message={message} />);
    click(byTestId('tool-group-toggle'));
    // Both tool names should appear inside the now-expanded card list.
    const cardSpans = $$('span').map((el) => el.textContent);
    expect(cardSpans.filter((t) => t === 'read_file').length).toBeGreaterThan(0);
    expect(cardSpans.filter((t) => t === 'grep').length).toBeGreaterThan(0);
  });

  it('expanding an individual call inside a group shows its args and result', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [
        makeCall('t1', 'read_file', { args: { path: 'foo.js' }, result: 'file body' }),
        makeCall('t2', 'grep', { args: { pattern: 'x' }, result: 'matches' }),
      ],
      segments: [{ type: 'tool', id: 't1' }, { type: 'tool', id: 't2' }],
    };
    mount(<Message message={message} />);
    click(byTestId('tool-group-toggle'));
    // Find the specific tool card button by walking up from the "read_file" span.
    const readFileSpan = $$('span').find((el) => el.textContent === 'read_file');
    expect(readFileSpan).toBeTruthy();
    click(readFileSpan.closest('button'));
    expect(container.textContent).toContain('foo.js');
    expect(container.textContent).toContain('file body');
  });

  it('renders warning icon when any call in the group failed', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [
        makeCall('t1', 'read_file', { status: 'complete' }),
        makeCall('t2', 'grep', { status: 'failed', result: { error: 'nope' } }),
      ],
      segments: [{ type: 'tool', id: 't1' }, { type: 'tool', id: 't2' }],
    };
    mount(<Message message={message} />);
    expect(byTestId('tool-group-toggle').textContent).toContain('⚠');
  });

  it('renders single tool between text as inline card, not a group', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [makeCall('t1', 'read_file')],
      segments: [
        { type: 'text', content: 'before' },
        { type: 'tool', id: 't1' },
        { type: 'text', content: 'after' },
      ],
    };
    mount(<Message message={message} />);
    expect(byTestId('tool-group')).toBeNull();
    expect(container.textContent).toContain('read_file');
    expect(container.textContent).toContain('before');
    expect(container.textContent).toContain('after');
  });

  it('renders group, text, group for the 2/text/3 pattern', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [
        makeCall('t1', 'read_file'), makeCall('t2', 'grep'),
        makeCall('t3', 'write_file'), makeCall('t4', 'edit_file'), makeCall('t5', 'bash'),
      ],
      segments: [
        { type: 'tool', id: 't1' }, { type: 'tool', id: 't2' },
        { type: 'text', content: 'thinking out loud' },
        { type: 'tool', id: 't3' }, { type: 'tool', id: 't4' }, { type: 'tool', id: 't5' },
      ],
    };
    mount(<Message message={message} />);
    const groups = allByTestId('tool-group');
    expect(groups).toHaveLength(2);
    expect(container.textContent).toContain('thinking out loud');
    const counts = allByTestId('tool-group-count').map((n) => n.textContent);
    expect(counts).toEqual(['2 tool calls', '3 tool calls']);
  });
});

describe('store mutations track segment order', () => {
  it('appendToLastMessage and startToolCall produce ordered segments', () => {
    const store = useStore.getState();
    store.addMessage({ role: 'assistant', content: '' });
    useStore.getState().appendToLastMessage('hello ');
    useStore.getState().startToolCall({ id: 't1', name: 'read_file', args: {} });
    useStore.getState().completeToolCall({ id: 't1', ok: true, result: 'ok', durationMs: 100 });
    useStore.getState().appendToLastMessage('there');
    useStore.getState().startToolCall({ id: 't2', name: 'grep', args: {} });
    useStore.getState().startToolCall({ id: 't3', name: 'glob', args: {} });

    const msg = useStore.getState().messages[0];
    const types = msg.segments.map((s) => s.type + ':' + (s.id || s.content));
    expect(types).toEqual(['text:hello ', 'tool:t1', 'text:there', 'tool:t2', 'tool:t3']);
  });

  it('completeToolCall with ok=false marks the call failed', () => {
    const store = useStore.getState();
    store.addMessage({ role: 'assistant', content: '' });
    useStore.getState().startToolCall({ id: 't1', name: 'bash', args: {} });
    useStore.getState().completeToolCall({ id: 't1', ok: false, result: { error: 'boom' }, durationMs: 50 });
    const msg = useStore.getState().messages[0];
    expect(msg.toolCalls[0].status).toBe('failed');
  });
});

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import '../setup.js';
import { Block } from '../../components/chat/Block.js';
import { useStore } from '../../lib/store.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function resetStore() {
  useStore.setState({ messages: [], expandedToolCalls: {}, streamingMessageId: null });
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
function click(el) { act(() => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); }); }

describe('Block tool-call rendering', () => {
  it('renders one ToolCard per tool segment, in segment order', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [
        makeCall('t1', 'read_file', { duration: 1200 }),
        makeCall('t2', 'grep', { duration: 800 }),
      ],
      segments: [
        { type: 'tool', id: 't1' },
        { type: 'tool', id: 't2' },
      ],
    };
    mount(<Block block={message} />);
    expect(container.textContent).toContain('read_file');
    expect(container.textContent).toContain('grep');
    expect(container.textContent).toContain('1.2s');
    expect(container.textContent).toContain('800ms');
    expect(container.textContent).not.toContain('result of t1');
  });

  it('preserves interleaved text/tool/text order', () => {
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
    mount(<Block block={message} />);
    const text = container.textContent;
    expect(text).toContain('before');
    expect(text).toContain('read_file');
    expect(text).toContain('after');
    expect(text.indexOf('before')).toBeLessThan(text.indexOf('read_file'));
    expect(text.indexOf('read_file')).toBeLessThan(text.indexOf('after'));
  });

  it('expands a tool card on click to reveal args and result', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [makeCall('t1', 'read_file', { args: { path: 'foo.js' }, result: 'file body' })],
      segments: [{ type: 'tool', id: 't1' }],
    };
    mount(<Block block={message} />);
    const button = $$('button').find((b) => b.textContent.includes('read_file'));
    expect(button).toBeTruthy();
    click(button);
    expect(container.textContent).toContain('foo.js');
    expect(container.textContent).toContain('file body');
  });

  it('shows failed status marker for a failed tool call', () => {
    const message = {
      id: 'm1',
      role: 'assistant',
      content: '',
      toolCalls: [makeCall('t1', 'bash', { status: 'failed', result: { error: 'boom' } })],
      segments: [{ type: 'tool', id: 't1' }],
    };
    mount(<Block block={message} />);
    const dot = container.querySelector('[aria-label="failed"]');
    expect(dot).toBeTruthy();
  });
});

describe('store mutations track segment order', () => {
  it('appendToLastMessage and addToolCall produce ordered segments', () => {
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

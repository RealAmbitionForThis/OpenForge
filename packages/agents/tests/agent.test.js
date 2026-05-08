import { describe, it, expect } from 'vitest';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import './setup.js';
import { Agent } from '../src/index.js';

function tmpdir() {
  const dir = path.join(os.tmpdir(), 'openforge-test-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(dir, { recursive: true });
  return dir;
}

describe('Agent', () => {
  it('runs end-to-end against MockLLMClient with an inline template (no file)', async () => {
    const agent = new Agent('summarizer', {}, {
      template: {
        name: 'summarizer',
        prompt: 'You summarize. Context: {{context}}\n\nTask: {{task}}',
        schema: 'text',
      },
    });
    const r = await agent.run({ task: 'Summarize this', context: 'long content' });
    expect(r.response.content).toMatch(/Phase complete/);
  });

  it('injects {{context}} and {{task}} placeholders into the system prompt', () => {
    const agent = new Agent('test', {}, {
      template: {
        name: 'test',
        prompt: 'Context: {{context}}\nTask: {{task}}\nPlatform: {{platform}}',
      },
    });
    const sys = agent.buildSystemPrompt({ context: 'C', task: 'T' });
    expect(sys).toContain('Context: C');
    expect(sys).toContain('Task: T');
    expect(sys).toContain('Platform: ' + process.platform);
  });

  it('builds fresh messages array per call (anti-leak: no shared state)', () => {
    const agent = new Agent('test', {}, {
      template: { name: 'test', prompt: 'Sys' },
    });
    const m1 = agent.buildMessages({ task: 'A' });
    const m2 = agent.buildMessages({ task: 'B' });
    expect(m1).not.toBe(m2);
    expect(m1[1].content).toContain('A');
    expect(m2[1].content).toContain('B');
    m1.push({ role: 'user', content: 'leak!' });
    expect(m2.length).toBe(2);
  });

  it('loads a YAML template from a custom directory', async () => {
    const dir = tmpdir();
    try {
      writeFileSync(path.join(dir, 'my-agent.yaml'),
        'name: my-agent\nprompt: |\n  Hello {{task}}\nschema: text\n');
      const agent = new Agent('my-agent', {}, { customDir: dir });
      expect(agent.template.name).toBe('my-agent');
      expect(agent.template.prompt).toContain('{{task}}');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('prefers project .forge/agents/<name>.yaml over custom dir', async () => {
    const projectDir = tmpdir();
    const customDir = tmpdir();
    try {
      mkdirSync(path.join(projectDir, '.forge', 'agents'), { recursive: true });
      writeFileSync(path.join(projectDir, '.forge', 'agents', 'priority.yaml'),
        'name: priority\nprompt: PROJECT VERSION\n');
      writeFileSync(path.join(customDir, 'priority.yaml'),
        'name: priority\nprompt: CUSTOM VERSION\n');
      const agent = new Agent('priority', {}, { projectRoot: projectDir, customDir });
      expect(agent.template.prompt).toBe('PROJECT VERSION');
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
      rmSync(customDir, { recursive: true, force: true });
    }
  });

  it('throws a clear error when template not found', () => {
    expect(() => new Agent('nonexistent-template-12345', {}, {})).toThrow(/Template not found/);
  });
});

import { createLogger } from './log.js';

const log = createLogger('llm-mock');

const MOCK_DELAYS = {
  fast: 80,
  normal: 250,
  slow: 600,
  thinking: 900,
};

export const MOCK_RESPONSES = {
  planner: {
    content: JSON.stringify({
      steps: [
        { id: 1, description: 'Create Order model with status lifecycle', files: ['models/Order.js'], action: 'create', dependencies: [] },
        { id: 2, description: 'Add order CRUD routes', files: ['routes/orders.js'], action: 'create', dependencies: [1] },
        { id: 3, description: 'Write order lifecycle tests', files: ['tests/orders.test.js'], action: 'create', dependencies: [1] },
      ],
      estimatedFiles: 3,
      affectedSubsystems: ['orders', 'api'],
    }),
    thinking: 'Decomposing the goal into orderable steps with explicit dependencies...',
  },

  critic: {
    content: JSON.stringify({
      findings: [
        {
          id: 'CRIT-001',
          severity: 'critical',
          category: 'race-condition',
          location: 'routes/orders.js:42-58',
          title: 'Concurrent order creation can double-charge',
          description: 'Reads balance, checks if sufficient, then deducts. Between read and deduct, another request can pass the same check.',
          evidence: 'const balance = await getBalance(userId);\nif (balance >= total) {\n  await deductBalance(userId, total);\n}',
          fix: 'Wrap in a database transaction with SELECT FOR UPDATE.',
        },
        {
          id: 'MINOR-001',
          severity: 'minor',
          category: 'missing-validation',
          location: 'routes/orders.js:15',
          title: 'No input validation on order items array',
          description: 'The items array is not validated for empty arrays or negative quantities.',
          evidence: 'const { items } = req.body;\n// no validation',
          fix: 'Add a Zod schema requiring at least one item with positive quantity.',
        },
      ],
      summary: 'Found 1 critical race condition and 1 minor validation gap.',
    }),
    thinking: 'Looking for race conditions, missing validation, and silent failures...',
  },

  advocate: {
    content: JSON.stringify({
      findings: [
        {
          id: 'POS-001',
          severity: 'nit',
          category: 'good-pattern',
          location: 'routes/orders.js:1-10',
          title: 'Auth middleware applied correctly',
          description: 'The route uses requireAuth and validateRequest middleware.',
          evidence: 'router.post("/", requireAuth, validateRequest, async (req, res) => {',
          fix: 'No change needed.',
        },
      ],
      summary: 'Implementation follows established patterns. Auth middleware correctly applied.',
    }),
    thinking: 'Identifying what this code does well...',
  },

  consolidator: {
    content: JSON.stringify({
      findings: [
        {
          id: 'MERGED-001',
          severity: 'critical',
          category: 'race-condition',
          location: 'routes/orders.js:42-58',
          title: 'Concurrent order creation can double-charge',
          description: 'Confirmed by critic; advocate did not dispute.',
          evidence: 'See CRIT-001',
          fix: 'Use a database transaction with SELECT FOR UPDATE.',
          agreedBy: ['critic', 'advocate'],
        },
      ],
      summary: '1 critical finding confirmed by all council members.',
    }),
  },

  nitpicker: {
    content: JSON.stringify({
      challenges: [],
      satisfied: true,
      summary: 'All findings are backed by evidence. No further challenges.',
    }),
  },

  summarizer: {
    content: 'Phase complete. 3 files planned. 1 critical race condition surfaced. Council approved with changes.',
  },

  architect: {
    content: JSON.stringify({
      language: 'javascript',
      framework: 'express',
      testFramework: 'vitest',
      entryPoints: ['src/server.js'],
      subsystems: [
        { name: 'auth', files: ['src/routes/auth.js', 'src/middleware/auth.js'], description: 'Authentication and authorization' },
        { name: 'orders', files: ['src/routes/orders.js'], description: 'Order management' },
      ],
      totalFiles: 8,
      totalLines: 220,
    }),
  },

  coder: {
    content: null,
    toolCalls: [
      { id: 'tc_read_1', type: 'function', function: { name: 'read_file', arguments: '{"path":"src/server.js"}' } },
    ],
  },

  coder_followup: {
    content: null,
    toolCalls: [
      { id: 'tc_write_1', type: 'function', function: { name: 'write_file', arguments: '{"path":"models/Order.js","content":"export default class Order {}\\n"}' } },
    ],
  },

  coder_done: {
    content: 'Created Order model at models/Order.js with status lifecycle. Added CRUD routes at routes/orders.js. Wrote 3 unit tests.',
    toolCalls: [],
  },

  task_classifier: {
    content: JSON.stringify({
      categories: [
        { name: 'errors', confidence: 0.7, reason: 'mock fixture default — most coding tasks touch error paths' },
        { name: 'refactor', confidence: 0.5, reason: 'mock fixture default — most coding tasks touch existing structure' },
      ],
      summary: 'Mock classification for test mode — returns errors + refactor by default.',
    }),
  },

  mode_selector: {
    content: JSON.stringify({
      mode: 'careful',
      reason: 'Mock fixture default for test mode — returns careful unless overridden per-test.',
    }),
  },

  tradeoff_researcher: {
    content: JSON.stringify({
      summary: 'Mock fixture: tradeoff between two equally valid paths.',
      positionA: { name: 'positionA', evidence: [{ source: 'mock://docs/a', claim: 'Path A is well-supported.', weight: 'moderate' }] },
      positionB: { name: 'positionB', evidence: [{ source: 'mock://docs/b', claim: 'Path B has community traction.', weight: 'moderate' }] },
      knownUnknowns: ['Mock fixture — real run would surface unknowns from web search.'],
    }),
  },

  tradeoff_skeptic: {
    content: JSON.stringify({
      againstPositionA: [{ concern: 'Path A has migration risk.', severity: 'important', scenario: 'Mock fixture failure scenario.' }],
      againstPositionB: [{ concern: 'Path B locks in a vendor.', severity: 'important', scenario: 'Mock fixture failure scenario.' }],
      researcherCritique: 'Mock fixture — both sources are documentation, not production lessons.',
      leastBadPath: 'positionA',
    }),
  },

  tradeoff_decider: {
    content: JSON.stringify({
      chosen: 'positionA',
      label: 'Path A (mock decision)',
      reasoning: 'Mock fixture default. In a real run the decider weighs researcher evidence against skeptic concerns.',
      confidence: 0.7,
      tripwire: 'If migration takes more than X hours, reverse and try positionB.',
      synthesisPlan: null,
    }),
  },

  safety_diff: {
    content: JSON.stringify({
      findings: [
        {
          id: 'SAFE-MOCK-1',
          severity: 'critical',
          category: 'SAFETY_REMOVAL',
          location: 'mock/file.js:1-3',
          title: 'Mock SAFETY_REMOVAL — try/catch removed without replacement',
          description: 'Mock fixture default for safety-diff in test mode.',
          evidence: '- try { ... } catch (err) { ... }',
          fix: 'Restore the catch or add equivalent error handling.',
        },
      ],
      summary: 'Mock safety-diff result.',
    }),
  },

  diff_reviewer: {
    content: JSON.stringify({
      findings: [
        {
          id: 'DIFF-MOCK-1',
          severity: 'important',
          category: 'DROPPED_EDGE_CASE',
          location: 'mock/file.js:5',
          title: 'Mock DROPPED_EDGE_CASE — conditional branch shrunk',
          description: 'Mock fixture default for diff-reviewer in test mode.',
          evidence: '- if (status === "paid" || status === "refunded")\n+ if (status === "paid")',
          fix: 'Restore the OR clause.',
        },
      ],
      summary: 'Mock diff-reviewer result.',
    }),
  },

  default: {
    content: JSON.stringify({
      findings: [
        {
          id: 'NIT-AUTO-1',
          severity: 'nit',
          category: 'style',
          location: 'unknown',
          title: 'Consistency check passed',
          description: 'No notable issues from this perspective.',
          evidence: '',
          fix: 'No change needed.',
        },
      ],
      summary: 'No notable issues from this agent.',
    }),
  },

  // Pragmatist's mock vote depends on context. The visual-testing flows look
  // for `decision` ("run"/"skip"/"fix"/"defer"/"dismiss"/"pass"/"fail"),
  // others read it as a generic position. The mock returns the default
  // pragmatist shape; visual-testing tests can override by setting an
  // override map on the mock client (see setVisualOverride).
  pragmatist: {
    content: JSON.stringify({
      findings: [],
      summary: 'Mock pragmatist default — defers to override when set.',
      position: 'neutral',
      confidence: 0.6,
      keyPoints: ['Mock pragmatist default response'],
      newEvidence: [],
      concessions: [],
      remainingDisagreement: '',
      decision: 'run',
      reason: 'Mock pragmatist default — assumes the action is worth running unless overridden.',
    }),
  },

  'ux-reviewer': {
    content: JSON.stringify({
      findings: [],
      summary: 'Mock ux-reviewer default — no UX issues detected.',
      position: 'for',
      confidence: 0.7,
      keyPoints: ['Mock UX review default'],
      newEvidence: [],
      concessions: [],
      remainingDisagreement: '',
    }),
  },

  accessibility: {
    content: JSON.stringify({
      findings: [],
      summary: 'Mock accessibility default — no a11y issues detected.',
      position: 'for',
      confidence: 0.7,
      keyPoints: ['Mock accessibility review default'],
      newEvidence: [],
      concessions: [],
      remainingDisagreement: '',
    }),
  },

  // Vision-analyzer's mock returns plain text per its schema:text declaration.
  // Visual-testing tests can override this per-call to simulate findings.
  vision_analyzer: {
    content: 'No issues found.',
  },

  // Rule-extractor returns a single concise one-liner per its schema:text.
  rule_extractor: {
    content: 'Use createServiceLogger, never console.log',
  },
};

export const FAILURE_SCENARIOS = {
  network_error: () => {
    const err = new Error('ECONNREFUSED: connect ECONNREFUSED 127.0.0.1:8080');
    err.code = 'ECONNREFUSED';
    throw err;
  },
  timeout: () => new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Request timed out after 120000ms')), 50),
  ),
  invalid_json: () => ({
    content: 'Sure! Here is the analysis:\n```json\n{invalid json here\n```',
    thinking: null,
    toolCalls: [],
    usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
  }),
  empty_response: () => ({
    content: '',
    thinking: null,
    toolCalls: [],
    usage: { prompt_tokens: 100, completion_tokens: 0, total_tokens: 100 },
  }),
  thinking_only: () => ({
    content: '',
    thinking: 'I analyzed everything but forgot to write the final output...',
    toolCalls: [],
    usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 },
  }),
  json_in_thinking: () => ({
    content: '',
    thinking: '{"findings": [{"id": "WRONG-PLACE", "severity": "critical", "title": "Test", "category": "x", "location": "x", "description": "x", "evidence": "", "fix": ""}], "summary": "test"}',
    toolCalls: [],
    usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 },
  }),
  partial_json: () => ({
    content: '{"findings": [{"id": "CUT-OFF", "severity":',
    thinking: null,
    toolCalls: [],
    usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 },
  }),
  markdown_wrapped: () => ({
    content: '```json\n{"findings": [], "summary": "Clean"}\n```',
    thinking: null,
    toolCalls: [],
    usage: { prompt_tokens: 100, completion_tokens: 15, total_tokens: 115 },
  }),
  repeated_tool_call: () => ({
    content: null,
    toolCalls: [{ id: 'tc_loop_' + Math.random().toString(36).slice(2, 8), type: 'function', function: { name: 'read_file', arguments: '{"path":"same/file.js"}' } }],
    usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
  }),
};

const AGENT_KEY_MAP = {
  critic: 'critic',
  'code-critic': 'critic',
  attacker: 'critic',
  'edge-case': 'critic',
  advocate: 'advocate',
  'code-advocate': 'advocate',
  planner: 'planner',
  'goal-planner': 'planner',
  consolidator: 'consolidator',
  nitpicker: 'nitpicker',
  summarizer: 'summarizer',
  architect: 'architect',
  researcher: 'architect',
  'task-classifier': 'task_classifier',
  'mode-selector': 'mode_selector',
  'tradeoff-researcher': 'tradeoff_researcher',
  'tradeoff-skeptic': 'tradeoff_skeptic',
  'tradeoff-decider': 'tradeoff_decider',
  'safety-diff': 'safety_diff',
  'diff-reviewer': 'diff_reviewer',
  pragmatist: 'pragmatist',
  'ux-reviewer': 'ux-reviewer',
  accessibility: 'accessibility',
  'vision-analyzer': 'vision_analyzer',
  'rule-extractor': 'rule_extractor',
};

export class MockLLMClient {
  constructor(options = {}) {
    this.failureSchedule = options.failureSchedule || [];
    this.callCount = 0;
    this.agentCallCounts = {};
    this.history = [];
    // Per-agent response overrides keyed by agentName. Used by tests so they
    // can simulate, e.g., advocate saying "run" while pragmatist says "skip".
    this.overrides = {};
    this.profile = options.profile || { context_size: 65536, max_tokens: 32768 };
  }

  reset() {
    this.callCount = 0;
    this.agentCallCounts = {};
    this.history = [];
    this.overrides = {};
  }

  // Set or clear a per-agent response. Pass content as JSON-string or null
  // to clear. Optional `roundFilter(round)` lets tests vary by round.
  setOverride(agentName, content) {
    if (content == null) {
      delete this.overrides[agentName];
    } else {
      this.overrides[agentName] = { content: typeof content === 'string' ? content : JSON.stringify(content) };
    }
  }
  clearOverrides() { this.overrides = {}; }

  setFailureSchedule(schedule) {
    this.failureSchedule = schedule || [];
  }

  getCallCount() {
    return this.callCount;
  }

  getHistory() {
    return [...this.history];
  }

  _resolveAgentKey(name, sessionId = null) {
    // Counter is keyed by (sessionId, agentName). Without per-session keying
    // the singleton would accumulate counts across HTTP requests, so the
    // 4th `coder` call ever made jumps straight to coder_done — exactly the
    // smoke-test bug where build mode stopped emitting tool calls.
    const key = `${sessionId || '__global__'}::${name}`;
    if (!this.agentCallCounts[key]) this.agentCallCounts[key] = 0;
    this.agentCallCounts[key]++;
    if (name === 'coder') {
      const count = this.agentCallCounts[key];
      if (count === 1) return 'coder';
      if (count === 2) return 'coder_followup';
      return 'coder_done';
    }
    return AGENT_KEY_MAP[name] || 'default';
  }

  resetAgentSession(sessionId, agentName = null) {
    if (agentName) {
      delete this.agentCallCounts[`${sessionId || '__global__'}::${agentName}`];
    } else {
      const prefix = `${sessionId || '__global__'}::`;
      for (const k of Object.keys(this.agentCallCounts)) {
        if (k.startsWith(prefix)) delete this.agentCallCounts[k];
      }
    }
  }

  async chat(messages, options = {}) {
    this.callCount++;
    const agentName = options.agent?.template?.name || 'default';
    const sessionId = options.sessionId || null;

    const scheduledFailure = this.failureSchedule.find(
      (f) => f.callNumber === this.callCount,
    );
    if (scheduledFailure) {
      log.warn('simulating failure', { callNumber: this.callCount, type: scheduledFailure.type });
      const failFn = FAILURE_SCENARIOS[scheduledFailure.type];
      if (failFn) {
        const result = failFn();
        if (result instanceof Promise) return result;
        return result;
      }
    }

    // Mock pacing: pretend thinking is on whenever the caller explicitly
    // requested it via options.thinking. Profile-driven; templates no longer
    // vote on this.
    const wantsThinking = options.thinking === true;
    const delay = wantsThinking ? MOCK_DELAYS.thinking : MOCK_DELAYS.normal;
    await new Promise((r) => setTimeout(r, delay));

    this.history.push({
      callNumber: this.callCount,
      agent: agentName,
      sessionId,
      messageCount: messages.length,
    });

    const mockKey = this._resolveAgentKey(agentName, sessionId);
    // Per-agent override beats the default mock map.
    const override = this.overrides[agentName];
    const response = override || MOCK_RESPONSES[mockKey] || MOCK_RESPONSES.default;

    if (options.stream && options.onToken) {
      const content = response.content || '';
      const thinking = response.thinking || '';
      if (thinking) {
        for (let i = 0; i < thinking.length; i += 8) {
          options.onToken(thinking.slice(i, i + 8), 'thinking');
          await new Promise((r) => setTimeout(r, 12));
        }
      }
      for (let i = 0; i < content.length; i += 6) {
        options.onToken(content.slice(i, i + 6), 'content');
        await new Promise((r) => setTimeout(r, 18));
      }
    }

    const inputTokens = messages.reduce(
      (sum, m) => sum + Math.ceil((typeof m.content === 'string' ? m.content.length : 0) / 4),
      0,
    );
    const outputTokens = response.content ? Math.ceil(response.content.length / 4) : 0;

    return {
      content: response.content ?? null,
      thinking: response.thinking ?? null,
      toolCalls: response.toolCalls ? response.toolCalls.map((t) => ({ ...t, id: t.id + '_' + this.callCount })) : [],
      finishReason: response.toolCalls?.length ? 'tool_calls' : 'stop',
      usage: {
        prompt_tokens: inputTokens,
        completion_tokens: outputTokens,
        total_tokens: inputTokens + outputTokens,
      },
    };
  }
}

export function getMockClient(options) {
  if (!globalThis.__openforgeMockClient) {
    globalThis.__openforgeMockClient = new MockLLMClient(options);
  }
  return globalThis.__openforgeMockClient;
}

export function resetMockClient() {
  if (globalThis.__openforgeMockClient) {
    globalThis.__openforgeMockClient.reset();
  }
}

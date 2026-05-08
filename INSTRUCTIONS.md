# OpenForge

> **CLAUDE CODE: READ THIS FIRST.** This spec evolved through many revision rounds. Sections at the BOTTOM override sections at the TOP. When you see contradictions, the LATER section wins. Specifically:
>
> 1. The project is called **OpenForge** (not "Forge"). Packages: `@openforge/agents` + `openforge`.
> 2. The UI is **Next.js 15** (not Ink, not TUI, not CLI). See "MAJOR REVISION: NEXT.JS WEB UI".
> 3. Streaming uses **SSE** (not WebSocket). See "ISSUE 1".
> 4. Logging uses **console.log** (not pino). See "ISSUE 5".
> 5. The llama-server command uses `--chat-template-kwargs` (not `--reasoning-format deepseek`). See "FIX 1".
> 6. The old architecture tree (`packages/code/`) is DEAD. Use the tree from "MAJOR REVISION".
> 7. Build the **mock LLM + test mode FIRST**. See "SIMULATION / TEST MODE".
> 8. **DO NOT STOP** until all 7 sessions complete, all tests pass, UI renders in test mode.
>
> Start reading from "MAJOR REVISION: NEXT.JS WEB UI" for the final architecture.

> Local multi-agent coding system. Two frameworks in one repo: a generic agent orchestration engine, and a coding agent built on top of it.

## What This Is

Forge is two things:

1. **`@forge/agents`** — A generic agent orchestration framework. Spawn agents with system prompts, chain them in phases, run adversarial debates, converge through nitpicker loops. Works with any OpenAI-compatible endpoint (llama-server, Ollama, vLLM, remote APIs). No model lock-in.

2. **`@forge/code`** — A coding agent built on `@forge/agents`. Like OpenCode or Claude Code but with a council system, adversarial review, customizable coding modes, and clean code enforcement baked in. Reads your codebase, plans changes, optionally launches a council of agents to attack the plan before executing, writes code, runs tests, iterates.

Both are JavaScript. No TypeScript. No JSDoc clutter. No useless comments. MIT license.

---

## Architecture

```
forge/
├── packages/
│   ├── agents/                    # Framework 1: Generic agent orchestration
│   │   ├── src/
│   │   │   ├── index.js           # Public API exports
│   │   │   ├── core/
│   │   │   │   ├── agent.js       # Agent class — loads template, builds prompt, calls LLM
│   │   │   │   ├── orchestrator.js # Phase pipeline — runs agents in sequence
│   │   │   │   ├── conversation.js # Multi-turn debate protocol between agents
│   │   │   │   ├── council.js     # Council system — spawn N agents to review an artifact
│   │   │   │   ├── context.js     # Context window manager — budget, summarize, prioritize
│   │   │   │   ├── llm.js         # OpenAI-compatible HTTP client (streaming, retry, timeout)
│   │   │   │   ├── validator.js   # JSON output schema enforcement with retry
│   │   │   │   ├── checkpoint.js  # Serialize/restore state for resume support
│   │   │   │   └── log.js         # Structured logging with agent attribution
│   │   │   └── templates/         # Built-in agent templates (YAML)
│   │   │       ├── advocate.yaml
│   │   │       ├── critic.yaml
│   │   │       ├── consolidator.yaml
│   │   │       ├── nitpicker.yaml
│   │   │       └── summarizer.yaml
│   │   ├── tests/
│   │   │   ├── agent.test.js
│   │   │   ├── conversation.test.js
│   │   │   ├── council.test.js
│   │   │   ├── context.test.js
│   │   │   ├── validator.test.js
│   │   │   └── fixtures/
│   │   │       └── mock-responses.js
│   │   └── package.json
│   │
│   └── code/                      # Framework 2: Coding agent (built on @forge/agents)
│       ├── src/
│       │   ├── index.js           # CLI entry point
│       │   ├── app.js             # TUI app (Ink — React for terminal)
│       │   ├── modes/
│       │   │   ├── build.js       # Full-access coding mode
│       │   │   ├── plan.js        # Read-only analysis mode
│       │   │   ├── review.js      # Multi-agent adversarial review mode
│       │   │   ├── audit.js       # Deep audit (security, clean code, perf, UX)
│       │   │   └── test.js        # Test writing + coverage mode
│       │   ├── agents/
│       │   │   ├── templates/     # Code-specific agent templates
│       │   │   │   ├── architect.yaml
│       │   │   │   ├── coder.yaml
│       │   │   │   ├── code-critic.yaml
│       │   │   │   ├── code-advocate.yaml
│       │   │   │   ├── tester.yaml
│       │   │   │   ├── test-writer.yaml
│       │   │   │   ├── security.yaml
│       │   │   │   ├── clean-code.yaml
│       │   │   │   ├── performance.yaml
│       │   │   │   ├── ux-reviewer.yaml
│       │   │   │   ├── deduplicator.yaml
│       │   │   │   ├── error-handling.yaml
│       │   │   │   ├── edge-case.yaml
│       │   │   │   ├── api-contract.yaml
│       │   │   │   ├── accessibility.yaml
│       │   │   │   ├── design-pattern.yaml
│       │   │   │   ├── state-management.yaml
│       │   │   │   ├── database.yaml
│       │   │   │   └── planner.yaml
│       │   │   └── registry.js
│       │   ├── tools/
│       │   │   ├── read-file.js
│       │   │   ├── write-file.js
│       │   │   ├── edit-file.js
│       │   │   ├── grep.js
│       │   │   ├── glob.js
│       │   │   ├── bash.js
│       │   │   ├── git.js
│       │   │   ├── test-runner.js
│       │   │   └── list-dir.js
│       │   ├── phases/
│       │   │   ├── understand.js
│       │   │   ├── plan.js
│       │   │   ├── council-review.js
│       │   │   ├── execute.js
│       │   │   ├── review.js
│       │   │   ├── test.js
│       │   │   └── report.js
│       │   ├── coding-modes/
│       │   │   ├── careful.js     # Read first, check duplicates, verify placement
│       │   │   ├── fast.js        # Just do it, minimal checking
│       │   │   └── strict.js      # Full clean code enforcement on every edit
│       │   ├── reporters/
│       │   │   ├── terminal.js
│       │   │   ├── markdown.js
│       │   │   └── json.js
│       │   └── config/
│       │       ├── schema.js
│       │       └── defaults.js
│       ├── tests/
│       │   ├── tools.test.js
│       │   ├── phases.test.js
│       │   ├── council.test.js
│       │   └── fixtures/
│       │       └── sample-project/
│       └── package.json
│
├── forge.config.example.yaml
├── package.json                   # Workspace root
├── vitest.config.js
├── .gitignore
├── LICENSE
├── README.md
└── CLAUDE.md                      # THIS FILE
```

---

## Tech Stack

- **Runtime:** Node.js 20+
- **Language:** JavaScript (ESM modules, no TypeScript, no JSDoc)
- **CLI Framework:** Commander.js
- **TUI:** Ink (React for terminal) — chat interface, spinners, progress
- **HTTP:** Native fetch (Node 20+) for LLM API calls
- **Config:** YAML templates (js-yaml)
- **Validation:** Zod for output schema enforcement
- **Testing:** Vitest
- **Logging:** pino (structured JSON, pretty-print for terminal)
- **Diff:** diff npm package for file edits
- **Streaming:** SSE parsing for llama-server streaming responses
- **Workspaces:** npm workspaces (packages/agents + packages/code)

---

## Framework 1: @forge/agents

The generic orchestration engine. No knowledge of code, files, or programming. Just agents, conversations, and coordination.

### Core Concepts

**Agent** — A system prompt template + context + output schema + LLM call. An agent:
- Loads a YAML template
- Receives context (injected into template placeholders)
- Calls the LLM
- Validates the output against a JSON schema
- Retries on invalid output (max 3)

**Phase** — A stage in a pipeline. Phases run sequentially. Each phase produces artifacts that feed into the next.

**Council** — A group of agents that review an artifact (a plan, a report, a code change). Each council member has a different perspective. The council produces a merged verdict. This is the adversarial debate system.

**Conversation** — A structured multi-turn exchange between two agents. Used for cross-system interrogation. Has a protocol: question → answer → evaluate (satisfied / follow-up / disagree). Max 3 rounds.

**Nitpicker Loop** — A convergence mechanism. A nitpicker agent challenges findings. The author responds. Loop continues until the nitpicker has no new challenges or max rounds hit.

### Agent Template Format

```yaml
name: critic
display: "System Critic"
description: "Finds weaknesses, gaps, and failure modes"

prompt: |
  <identity>
  You are a senior engineer conducting an adversarial review.
  Your job is to find every weakness, gap, edge case, race condition,
  and failure mode. You are thorough, not hostile.
  </identity>

  <perspective>
  You see through the lens of: what can go wrong?
  - Race conditions and concurrency issues
  - Missing error handling (what if this throws? returns null?)
  - Implicit assumptions about data shape or execution order
  - Edge cases (empty arrays, null, negative numbers, huge inputs)
  - Silent failures (catch blocks that swallow errors)
  - Inconsistent behavior across code paths
  </perspective>

  <context>
  {{context}}
  </context>

  <task>
  {{task}}
  </task>

  <rules>
  1. Every finding MUST cite a specific location with evidence.
  2. Every finding MUST include a concrete fix — not "handle this" but HOW.
  3. If you are unsure, say so. Do not fabricate.
  4. Severity: critical (data loss, crash, security) | important (silent failure, bad state) | minor (unlikely edge case) | nit (readability).
  5. Do NOT report trivial style issues.
  </rules>

  <output>
  Respond with ONLY valid JSON. No markdown. No preamble. Start with { end with }.
  {
    "findings": [
      {
        "id": "string",
        "severity": "critical|important|minor|nit",
        "category": "string",
        "location": "string",
        "title": "string (under 80 chars)",
        "description": "string",
        "evidence": "string (actual code showing the issue)",
        "fix": "string (specific fix with code)"
      }
    ],
    "summary": "string (2-3 sentences)"
  }
  </output>

  <examples>
  <good_finding>
  {
    "id": "RACE-001",
    "severity": "critical",
    "category": "race-condition",
    "location": "services/billing.js:142-158",
    "title": "Concurrent subscription updates can double-charge",
    "description": "Reads subscription status, checks if active, then creates checkout. Between read and create, another request can pass the same check.",
    "evidence": "const sub = await Subscription.findOne({ where: { id } });\nif (sub.status === 'active') throw new Error('Already subscribed');\n// gap here\nconst session = await stripe.checkout.create({...});",
    "fix": "Wrap in a transaction with SELECT FOR UPDATE:\nawait sequelize.transaction(async (t) => {\n  const sub = await Subscription.findOne({ where: { id }, lock: t.LOCK.UPDATE, transaction: t });\n  ...\n});"
  }
  </good_finding>

  <bad_finding>
  {
    "id": "NIT-001",
    "severity": "nit",
    "location": "routes/auth.js:1",
    "title": "Use const instead of let",
    "description": "Variable is never reassigned"
  }
  DO NOT produce findings like this. Trivial, no real impact, wastes bandwidth.
  </bad_finding>
  </examples>

temperature: 0.4
max_tokens: 8192
```

### Agent Class API

```js
const { Agent, Orchestrator, Council, Conversation } = require('@forge/agents');

// Create an agent from a template
const critic = new Agent('critic', {
  endpoint: 'http://localhost:8080/v1',
  model: 'qwen3.6-35b-a3b',
});

// Run the agent with context
const result = await critic.run({
  context: 'Here is the code: ...',
  task: 'Find all race conditions in this payment flow',
});
// result.findings, result.summary

// Create a council
const council = new Council({
  agents: [
    new Agent('advocate', config),
    new Agent('critic', config),
    new Agent('security', config),
  ],
  artifact: planText,
  task: 'Review this implementation plan. Find flaws.',
  maxRounds: 2,
});
const verdict = await council.run();
// verdict.findings, verdict.debates, verdict.merged

// Run a conversation between two agents
const convo = new Conversation(agentA, agentB, {
  maxRounds: 3,
});
const transcript = await convo.ask(
  'How does your payment system handle refunds for active campaigns?'
);

// Orchestrator runs phases in sequence
const orch = new Orchestrator({
  phases: [understandPhase, analyzePhase, reviewPhase, reportPhase],
  config,
});
const report = await orch.run();
```

### Context Manager

Every agent gets a context budget (default 32K tokens). The context manager:

1. Counts tokens (rough: 4 chars = 1 token, or use tiktoken)
2. Allocates: template (~2K) + user context (~20K) + prior findings (~10K)
3. When prior findings exceed budget, runs a summarizer agent
4. Summarizer preserves: locations, severity, code snippets
5. Summarizer discards: verbose explanations, redundant items, low-severity nits

### Output Validation

Every agent must output valid JSON matching its template's schema. The validator:

1. Tries JSON.parse on the raw output
2. Strips markdown fences if present (```json...```)
3. Validates against the Zod schema
4. On failure: retries with the validation error appended to the prompt
5. Max 3 retries. After that: mark agent as failed, continue pipeline.

### Council System (THE UNIQUE FEATURE)

A council is a group of agents that independently review an artifact, then debate.

**Flow:**
1. Each council member receives the artifact + their template
2. Each produces independent findings (sequentially, one at a time)
3. A consolidator agent merges all findings, deduplicates, assigns severity
4. Optionally: nitpicker loop challenges the merged findings
5. Output: merged verdict with all perspectives represented

**When to use a council:**
- After the planner produces a plan (council reviews the plan before execution)
- After code is written (council reviews the code before committing)
- During a deep audit (council of specialists: security + clean code + perf + UX)

**Council is always optional.** The user can skip it for speed or enable it for thoroughness. Configuration controls this.

### Sequential Execution

All agents run ONE AT A TIME. No concurrency. No parallel execution. This is a hard constraint — the user has one GPU, one model loaded. The orchestrator queues agents and runs them in order. Progress is shown in the terminal: "Agent 3/8: Security Auditor reviewing auth middleware..."

---

## Framework 2: @forge/code

The coding agent built on @forge/agents. This is the OpenCode competitor.

### Modes

**Build mode** (default) — Full-access coding. Reads files, writes code, runs tests. The primary interactive mode.

**Plan mode** — Read-only. Analyzes code, suggests changes, but never writes files. Good for exploring a codebase or reviewing before committing.

**Review mode** — Multi-agent adversarial review. Spawns advocate + critic pairs per subsystem, runs cross-system interrogation, specialist agents, nitpicker convergence. Produces a detailed report.

**Audit mode** — Deep review with ALL specialist agents: security, clean code, performance, UX, edge cases, error handling, deduplication, API contracts, state management, database patterns, accessibility, design patterns. The full panel.

**Test mode** — Writes tests for untested code paths. Runs existing tests. Reports coverage gaps.

### Coding Modes (HOW the coder agent writes code)

These are behavioral modifiers that change how the coder agent approaches writing code. Set in config or per-session.

**careful** (default):
- Before writing: read the target file AND its imports
- Before writing: search for existing similar logic (avoid duplication)
- Before writing: verify this is the correct file/location for this change
- Before writing: check if existing patterns should be followed
- After writing: re-read the changed file to verify correctness
- After writing: run related tests

**fast:**
- Read the target file
- Make the change
- Move on
- (For quick fixes where you know exactly what you want)

**strict:**
- Everything in "careful" mode, PLUS:
- Run the clean code agent on every edit
- Enforce SRP, DRY, naming conventions, function length limits
- Reject changes that introduce code smells
- Require tests for every new function

### Interactive Session Flow

Like OpenCode/Claude Code — a chat loop:

```
$ forge

  FORGE v1.0.0  ·  qwen3.6-35b-a3b  ·  170 tok/s
  Project: pal8 (Node.js / Express / React Native)
  Mode: build  ·  Coding: careful

  You: Add email notification when a campaign hits 50% redemption

  [PHASE: UNDERSTAND] Reading codebase...
  Found: campaigns system (routes/owner/campaigns.js, services/campaign/*)
  Found: notification system (ConsumerNotification model, Expo push)
  Found: email system (services/emails/ResendService.js)

  [PHASE: PLAN]
  Here's my plan:

  1. Add a `checkRedemptionThreshold` method to CampaignTargetingEngine
     - Query currentRedemptions vs maxRedemptions
     - If >= 50% and not already notified, trigger email
     - File: services/campaign/CampaignTargetingEngine.js

  2. Create email template for threshold notification
     - File: services/emails/templates/campaignThreshold.js

  3. Add a cron check (hourly) that scans active campaigns
     - File: services/campaign/CampaignThresholdCron.js

  4. Write tests for the threshold check
     - File: tests/unit/campaignThreshold.test.js

  [COUNCIL REVIEW] (optional — press 'c' to launch, Enter to skip)

  You: c

  [COUNCIL] Launching 3 agents to review the plan...

  Agent 1/3: Advocate
    "Plan is solid. Threshold check in the targeting engine makes sense
     because it already has access to campaign + consumer data..."

  Agent 2/3: Critic
    "Issue: Step 3 adds a new cron job but the threshold could be
     checked inside the existing SubscriptionCron hourly loop instead
     of adding another cron. Also: what happens if maxRedemptions is
     null (unlimited campaigns)? The 50% check would divide by zero."

  Agent 3/3: Edge Case Reviewer
    "Edge: campaign with maxRedemptions=1 would trigger at 50%=0.5,
     which rounds to 0 or 1 depending on implementation. Need to
     handle the boundary. Also: what if the email service is down?
     Should we mark the notification as pending and retry?"

  [COUNCIL VERDICT]
  ✓ Use existing SubscriptionCron instead of new cron (accepted)
  ✓ Handle null maxRedemptions (accepted)
  ✓ Handle maxRedemptions=1 boundary (accepted)
  ✓ Add retry logic for failed emails (accepted)

  Updated plan incorporates council feedback. Proceed? (y/n)

  You: y

  [PHASE: EXECUTE]
  Writing services/campaign/CampaignTargetingEngine.js...
  Writing services/emails/templates/campaignThreshold.js...
  Editing server.js (adding threshold check to SubscriptionCron)...
  Writing tests/unit/campaignThreshold.test.js...

  [PHASE: TEST]
  Running: npm test -- --grep "campaignThreshold"
  ✓ 4 tests passed

  Done. 3 files changed, 1 file created.
```

### Tools

The coding agent has these tools available (similar to Claude Code / OpenCode):

**read-file** — Read a file's contents. Returns line-numbered text.
**write-file** — Create a new file with content.
**edit-file** — Make targeted edits to an existing file (search/replace with context).
**grep** — Search file contents across the project. Fast ripgrep-style.
**glob** — Find files matching a pattern.
**bash** — Run a shell command. Output captured.
**git** — Git operations (diff, log, blame, status, branch).
**test-runner** — Run the project's test suite. Auto-detects framework (vitest, jest, pytest, etc.).
**list-dir** — List directory contents with structure.

Tools are implemented as functions the LLM can call via the standard OpenAI tool_use format. The agent describes available tools in its system prompt and the LLM responds with tool calls.

### Agent Templates for @forge/code

Each template is a YAML file with an XML-structured system prompt following Anthropic's best practices:

1. **Identity** first — who is this agent, what's its expertise
2. **Context/data** second — the code and prior findings (injected via placeholders)
3. **Task** third — what specifically to do
4. **Rules** fourth — constraints and requirements
5. **Output format** fifth — exact JSON schema expected
6. **Examples** last — good examples AND bad examples with explanations

Templates use `{{placeholder}}` syntax for dynamic injection:
- `{{context}}` — code files, prior agent outputs
- `{{task}}` — the specific task description
- `{{project_info}}` — language, framework, patterns detected
- `{{coding_mode}}` — careful/fast/strict behavioral rules

#### Required Templates

**architect.yaml** — Reads the codebase and builds a system map. Identifies modules, their boundaries, data flow, dependencies, and patterns.

**planner.yaml** — Given a goal + system map, produces a step-by-step implementation plan. Each step specifies: what file to change, what to add/modify, and why.

**coder.yaml** — The main coding agent. Given a plan step + relevant code, produces the actual code changes. Follows the active coding mode (careful/fast/strict).

**code-advocate.yaml** — Defends the current implementation. Explains what works, why design decisions make sense, what tests cover.

**code-critic.yaml** — Attacks the current implementation. Finds what's broken, missing, fragile. Cites specific file:line locations.

**tester.yaml** — Reads existing tests, identifies the testing pattern, finds untested paths.

**test-writer.yaml** — Writes tests following the project's existing patterns. Produces test code that actually runs.

**security.yaml** — OWASP Top 10. Injection, auth bypass, data exposure, secrets in code, missing CSRF, open redirects, insecure deserialization.

**clean-code.yaml** — Robert C. Martin's principles encoded as detection rules:
- SRP: functions/classes doing more than one thing
- DRY: near-identical code blocks across files
- Function length: over 30 lines = candidate for extraction
- Naming: vague names (data, info, temp, result, handle, process, manager)
- Abstraction levels: mixing high-level orchestration with low-level details
- Magic numbers/strings: hardcoded values that should be constants
- Deep nesting: more than 3 indentation levels
- Parameter count: functions with more than 3 params
- Error handling: catch blocks that swallow errors
- Comments as deodorant: comments explaining WHAT (code should be self-explanatory)

**performance.yaml** — N+1 queries, unnecessary re-renders, memory leaks, unbounded arrays/maps, missing database indexes, redundant API calls, blocking operations on the main thread.

**ux-reviewer.yaml** — Traces user flows through code. Checks: does every error have a user-facing message? Can the user recover from every error? Loading states? Empty states? Confirmation before destructive actions?

**edge-case.yaml** — The paranoid agent. What if the array is empty? What if the value is null? What if the string has Unicode? What if the number is negative? What if the request times out mid-operation? What if two requests hit this endpoint simultaneously? What if the database connection drops during a transaction?

**deduplicator.yaml** — Finds repeated logic across files. Copy-paste patterns. Functions that do the same thing with different names. Validation logic duplicated between frontend and backend.

**error-handling.yaml** — Every async call: is the error caught? Is it logged? Is it re-thrown or swallowed? Does the user see a meaningful message? Are there retry mechanisms where appropriate? Are there circuit breakers for external services?

**api-contract.yaml** — Do frontend/mobile expectations match backend responses? Are there fields the frontend uses that the backend doesn't send? Are error response formats consistent? Are status codes correct?

**accessibility.yaml** — For web/mobile: ARIA labels, keyboard navigation, screen reader compatibility, color contrast, focus management, alt text.

**design-pattern.yaml** — Is the codebase consistent? Are similar things done similarly? Are there established patterns being broken? Factory patterns, singleton patterns, observer patterns — are they used correctly?

**state-management.yaml** — Is state in the right place? Is there unnecessary prop drilling? Are there derived values being stored instead of computed? Is there global state that should be local? Race conditions in state updates?

**database.yaml** — Missing indexes, N+1 queries, raw SQL injection risks, missing transactions where needed, orphaned foreign keys, missing cascades, unbounded queries without LIMIT.

**consolidator.yaml** — Merges findings from multiple agents. Deduplicates. Assigns final severity based on consensus. Groups by actionable unit.

**nitpicker.yaml** — Challenges every finding. "Is this really critical? Is this actually handled elsewhere? Would this fix introduce new problems?" Forces precision. Only satisfied when every remaining finding is airtight.

**summarizer.yaml** — Condenses long outputs for context management. Preserves locations, severity, code snippets. Discards verbose explanations.

### Project-Specific Custom Templates

Users can add custom agent templates per project. Drop YAML files in `.forge/agents/` in the project root. These get loaded alongside built-in templates.

Example: a Pal8-specific template that knows about the codebase patterns:

```yaml
# .forge/agents/pal8-patterns.yaml
name: pal8-patterns
display: "Pal8 Pattern Enforcer"
description: "Checks Pal8-specific coding patterns"

prompt: |
  <identity>
  You review code for the Pal8 codebase specifically.
  </identity>

  <rules>
  - All backend services MUST use createServiceLogger, never console.log
  - All backend services MUST be singleton exports (export default new X())
  - All JSON fields in Sequelize MUST use TEXT('long') with get/set JSON.parse/stringify
  - All UUIDs as primary keys
  - Frontend MUST use the api wrapper, never raw fetch
  - Mobile state MUST use Zustand stores with cache TTL pattern
  - All AI prompt examples MUST use real data, never hardcoded
  - Square is source of truth for prices, Pal8 owns descriptions/tags/images
  - Kosher/halal are restaurant-level certifications, not item-level tags
  - No fallbacks masking broken behavior
  </rules>

  <context>
  {{context}}
  </context>

  <task>
  {{task}}
  </task>

  <output>
  JSON with findings array. Same schema as the critic template.
  </output>

temperature: 0.3
```

### Configuration

```yaml
# forge.config.yaml

llm:
  endpoint: "http://localhost:8080/v1"
  model: "qwen3.6-35b-a3b"
  api_key: ""
  temperature: 0.4
  max_tokens: 8192
  timeout: 120000
  retries: 3

project:
  root: "./"
  ignore:
    - node_modules
    - .git
    - dist
    - build
    - coverage
    - "*.min.js"

coding:
  mode: "careful"               # careful | fast | strict

council:
  enabled: true                 # show council option after planning
  default_agents:               # which agents sit on the council
    - code-advocate
    - code-critic
    - edge-case
  auto_run: false               # true = always run council, false = prompt user

review:
  specialists:                  # which specialists run in review/audit mode
    - clean-code
    - security
    - error-handling
    - deduplicator
    - edge-case
  nitpick_max_rounds: 3
  interrogation_max_rounds: 3

agents:
  context_budget: 32000
  summary_threshold: 16000
  max_retries: 3
  max_files_per_agent: 20
  custom_templates_dir: ".forge/agents"

output:
  dir: ".forge/output"
  formats:
    - terminal
    - markdown
  verbosity: "normal"           # quiet | normal | verbose | debug
```

### CLI

```bash
# Interactive coding session (default)
forge

# With specific mode
forge --mode plan
forge --mode review
forge --mode audit

# Non-interactive (single prompt)
forge -p "fix the race condition in the billing webhook"
forge -p "add input validation to all consumer routes" --mode plan

# Review a specific area
forge review "audit the campaign system"
forge review --scope staged        # only staged git changes
forge review --scope branch:main   # diff vs main

# Audit
forge audit                        # full audit, all specialists
forge audit --focus "auth,billing" # specific systems

# Config
forge init                         # create forge.config.yaml
forge agents list                  # show available templates
forge agents show clean-code       # print a template

# Resume interrupted session
forge resume
```

### Phases

#### Phase: UNDERSTAND

Reads the project. Builds a system map.

1. Walk directory tree (respecting .gitignore + config)
2. Read package.json / requirements.txt for framework detection
3. Identify entry points, models, routes, services, components
4. Cluster files into logical subsystems by directory + imports
5. LLM call to refine the map: "Given these files, name the subsystems"

Output: system map with subsystems, files, connections.

#### Phase: PLAN

Given the user's goal + system map, create a step-by-step plan.

1. Identify which subsystems are affected
2. For each step: specify the file, what changes, and why
3. Flag dependencies between steps (order matters)
4. Estimate which files need to be read first

Output: ordered list of implementation steps.

**After planning:** If council is enabled, present the plan and offer to launch a council review. The council attacks the plan before any code is written. User can accept council feedback, modify the plan, or skip.

#### Phase: COUNCIL REVIEW (optional)

1. Each council agent reads the plan + relevant code
2. Each produces independent findings (one at a time, sequentially)
3. Consolidator merges findings
4. Present merged verdict to user
5. User decides: accept changes to plan, reject, or proceed as-is

#### Phase: EXECUTE

For each plan step:

1. **Read** — Load the target file + its imports (careful mode: also search for similar logic)
2. **Write** — Generate the code change
3. **Verify** — Re-read the file after changes (careful mode only)
4. **Test** — Run related tests (if any exist)
5. **Iterate** — If tests fail, read the failure, fix, retry (max 3)

#### Phase: REVIEW (review/audit modes only)

Full multi-agent adversarial review:

1. For each subsystem: spawn advocate + critic pair
2. Cross-system interrogation (agents question each other)
3. Specialist agents run (security, clean code, etc.)
4. Consolidate all findings
5. Nitpicker convergence loop

#### Phase: REPORT

Generate output in configured formats.

Terminal: colored summary with top findings.
Markdown: full report with code snippets and fix suggestions.
JSON: machine-readable for CI/CD integration.

---

## Prompt Engineering Principles

Every template follows Anthropic's documented best practices:

1. **XML tags for structure** — `<identity>`, `<context>`, `<task>`, `<rules>`, `<output>`, `<examples>`. Claude and Qwen both handle these well.

2. **Data before instructions** — Code and context appear before rules and output format. The model sees WHAT it's working with before HOW to respond.

3. **Primacy + recency** — Critical rules at the top AND bottom of the prompt. Models attend most to the beginning and end.

4. **Few-shot examples** — Every template includes at least one GOOD example and one BAD example with explanation of why it's bad. Show, don't just tell.

5. **Explicit output schema** — JSON schema described in the prompt. Not just "return JSON" — the exact shape with field descriptions.

6. **Anti-hallucination** — Every template includes: "If you are unsure, say so. Do not fabricate file paths, line numbers, or code."

7. **Evidence-first** — Every claim must be backed by a specific location and a code snippet. Findings without evidence are discarded.

8. **Negative examples** — Show what NOT to do. "DO NOT produce findings like this. Here's why it's bad: [explanation]." Anthropic's docs note that negative examples are more effective than "never do X" instructions.

9. **Role specificity** — Not "you are an expert" but "you are a senior engineer who has spent 10 years building payment systems and has seen production outages caused by missing error handling."

10. **Constrained output** — "Start your response with { and end with }. No markdown. No preamble." Prevents the model from being chatty before the JSON.

---

## Clean Code Standards (encoded into system)

When coding mode is "careful" or "strict", the coder agent follows these rules in its system prompt:

```
<coding_standards>
Before writing ANY code:

1. READ the file you're changing AND its imports. Never guess at file contents.
2. SEARCH for existing similar logic. If a helper exists, use it. Don't reinvent.
3. VERIFY this is the correct location. Would a senior engineer put this here?
4. MATCH existing patterns. Same error handling, same naming, same structure.

When writing code:

5. Functions do ONE thing. If you're writing "and" in the function name, split it.
6. Functions are SHORT. Over 30 lines = extract sub-functions.
7. Names reveal intent. Not "data", "info", "temp" — say what it IS.
8. One level of abstraction per function. Don't mix high-level flow with low-level details.
9. No magic numbers. Name your constants.
10. No deep nesting. Max 3 levels. Use early returns.
11. Max 3 function parameters. Use an options object for more.
12. Every async call has error handling. No fire-and-forget.
13. Errors propagate with context. Catch, log, re-throw with useful info.
14. No comments explaining WHAT. The code explains what. Comments explain WHY.

After writing code:

15. Re-read the full file. Does it still make sense as a whole?
16. Run tests. Do they pass?
17. Would a teammate be confused by this change? If yes, simplify.
</coding_standards>
```

---

## Edge Cases to Handle

### LLM Output Edge Cases
- Model returns markdown-wrapped JSON (```json...```) — strip fences before parse
- Model returns partial JSON (streaming cut off) — retry
- Model returns multiple JSON objects — take the first valid one
- Model ignores output schema entirely — retry with schema reminder appended
- Model hallucinates file paths that don't exist — validate all paths against filesystem
- Model produces findings with no evidence — filter out before report

### Execution Edge Cases
- File changed by the user while agent is running — detect via mtime, warn
- Test suite hangs forever — timeout after configurable limit (default 60s)
- LLM endpoint goes down mid-session — retry with backoff, checkpoint state
- Context budget exceeded — auto-summarize, never crash
- Git repo in dirty state — warn but don't block
- Project has no tests — skip test phase, note in report
- Project has no package.json — still works, just can't auto-detect framework

### Council Edge Cases
- Two agents fundamentally disagree — consolidator presents both positions, user decides
- Agent fails after 3 retries — mark as failed, continue with remaining agents
- All agents agree on everything — council is rubber-stamping, note this (might mean the plan is solid, or the agents aren't being critical enough)
- Council finds a showstopper — halt execution, present to user before proceeding

---

## What Makes This Different

| | Forge | OpenCode | Claude Code | Cursor | Aider |
|---|---|---|---|---|---|
| Adversarial agent pairs | Yes | No | No | No | No |
| Council plan review | Yes | No | No | No | No |
| Cross-system interrogation | Yes | No | No | No | No |
| Nitpicker convergence loop | Yes | No | No | No | No |
| Coding modes (careful/fast/strict) | Yes | No | No | No | No |
| Custom agent templates per project | Yes | Partial | No | No | No |
| Clean code enforcement built-in | Yes | No | No | No | No |
| Full specialist panel (20+ agents) | Yes | No | No | No | No |
| 100% local, any model | Yes | Yes | No | No | Yes |
| Debate transcripts in reports | Yes | No | No | No | No |
| Sequential safe (1 GPU) | Yes | Yes | Yes | N/A | Yes |

The moat: nobody else creates adversarial tension between agents reviewing the same code from opposite perspectives, then forces them to interrogate each other across system boundaries, then runs specialists, then has nitpickers challenge everything. And the council system that reviews plans BEFORE execution exists nowhere else.

---

## Build Order for Claude Code

### Session 1: @forge/agents core
- Set up workspace (package.json, vitest.config, .gitignore)
- Build llm.js (OpenAI-compatible client, streaming, retry, timeout)
- Build agent.js (template loading, prompt assembly, placeholder injection)
- Build validator.js (JSON output validation with Zod, retry logic)
- Build context.js (token counting, budget allocation)
- Write tests for all of the above with mock LLM responses

### Session 2: @forge/agents coordination
- Build conversation.js (debate protocol, round limits)
- Build council.js (spawn agents, collect findings, consolidate)
- Build orchestrator.js (phase pipeline, checkpoint, resume)
- Build log.js (structured logging)
- Write tests

### Session 3: @forge/agents templates
- Write ALL built-in YAML templates (advocate, critic, consolidator, nitpicker, summarizer)
- Build template registry (loader, validator, instantiation)
- Test template loading and prompt assembly end-to-end

### Session 4: @forge/code tools
- Build all tools (read-file, write-file, edit-file, grep, glob, bash, git, test-runner, list-dir)
- Each tool is a simple function that takes params and returns output
- Test each tool against a fixture project

### Session 5: @forge/code phases
- Build understand phase (project scanner, system map builder)
- Build plan phase (goal decomposition, step generation)
- Build council-review phase (wraps @forge/agents council)
- Build execute phase (coder agent + tool loop)
- Build review phase (adversarial review pipeline)
- Build report phase (terminal + markdown reporters)

### Session 6: @forge/code CLI + modes
- Build CLI entry point with Commander.js
- Build TUI with Ink (chat interface, spinners, progress bars)
- Implement coding modes (careful.js, fast.js, strict.js)
- Wire everything together

### Session 7: Testing + polish
- Write integration tests against the fixture project
- Create the fixture project with known bugs
- Test full pipeline: understand → plan → council → execute → test → report
- Write README.md
- Add forge.config.example.yaml

---

## Implementation Notes

### No TypeScript
All code is plain JavaScript with ESM modules (import/export). No .ts files. No tsconfig. No type annotations. Keep it simple.

### No Useless Comments
Code should be self-explanatory. Function names reveal intent. No comment blocks explaining what a function does — the name should say it. Only comment WHY when it's not obvious.

### No JSDoc
No @param, @returns, @throws blocks. Function signatures and names should be clear enough.

### Module Pattern
Each file exports what it needs to. No barrel exports unless necessary. Prefer named exports.

```js
// Good
export function createAgent(template, config) { ... }
export class Agent { ... }

// Bad
// @param {string} template - The template name
// @returns {Agent} - The created agent
// This function creates an agent from a template
export function createAgent(template, config) { ... }
```

### Error Handling
Let errors propagate. No try-catch-swallow. If something fails, it should fail loudly with context. The orchestrator handles top-level recovery.

### Streaming
llama-server streams via SSE. The LLM client:
1. Streams tokens to terminal in real-time (user sees progress)
2. Buffers full response for JSON parsing after completion
3. Shows which agent is "speaking" in the terminal

---

## COUNCIL SYSTEM — Full Protocol

The council is not just "run 3 agents and merge." It's a structured deliberation with roles, rounds, and a vote.

### Council Roles

**Moderator** — Runs the session. Presents the artifact (plan/code/report). Calls on speakers. Tracks time. Summarizes each round. Calls for votes. Announces results. The moderator is NOT an LLM agent — it's the orchestrator code itself.

**Advocate** — Defends the artifact. Explains why decisions are sound. Points out strengths the critics might overlook. Gets to speak first to set the baseline.

**Attacker** — Aggressively challenges the artifact. Finds every flaw. Assumes the worst-case scenario. Gets to speak second to create tension.

**Specialist Panel** — Domain experts who evaluate from their lens. Security agent checks for vulnerabilities. Clean code agent checks patterns. Edge case agent finds boundary failures. UX agent checks user flows. Each gets a turn.

**Devil's Advocate** — Takes the opposite position of whatever the consensus is forming. If everyone agrees the plan is good, this agent argues why it's bad. If everyone agrees it needs changes, this agent argues why the original is fine. Forces the council to defend its conclusions.

**Nitpicker** — The final check. Goes through every finding and challenges it. "Is this really a problem? Show me the evidence. Is this handled elsewhere?" Only satisfied when every remaining finding is backed by irrefutable evidence.

### Council Flow

```
[MODERATOR] Presents the artifact to the council
           "The planner proposes 4 steps to add email notifications..."

[ROUND 1: OPENING STATEMENTS]
  [ADVOCATE]      Speaks first. Defends the plan.
  [ATTACKER]      Speaks second. Attacks the plan.
  Each specialist speaks in turn.

[MODERATOR] Summarizes Round 1 positions.
           Shows areas of agreement and disagreement.

[ROUND 2: DEBATE]
  Agents respond to each other's points (sequentially).
  Attacker challenges advocate's defense.
  Advocate rebuts attacker's criticisms.
  Specialists weigh in on their domain.
  Devil's advocate takes the contrarian position.

[MODERATOR] Summarizes Round 2.
           Lists all proposed changes.

[ROUND 3: FINAL ARGUMENTS + NITPICK]
  [NITPICKER] Challenges every proposed change.
  Agents defend or concede.
  Nitpicker satisfied or raises new concerns.

[VOTE]
  Each agent votes: APPROVE / APPROVE WITH CHANGES / REJECT
  Majority wins. Unanimous approval = high confidence.
  Any REJECT forces another debate round (max 1 extra).
  Ties broken by the attacker (conservative bias).

[MODERATOR] Announces the verdict.
           Lists accepted changes.
           Reports vote count and dissenting opinions.
```

### Council UI (Terminal)

```
  ╔══════════════════════════════════════════════════╗
  ║  COUNCIL SESSION  ·  Plan Review  ·  4 members  ║
  ╚══════════════════════════════════════════════════╝

  MODERATOR: "The planner proposes 4 steps to add email
  notifications when campaigns hit 50% redemption."

  ─── ROUND 1: OPENING STATEMENTS ───────────────────

  [ADVOCATE]  Speaking...
  "The plan correctly identifies the threshold check belongs
   in the existing SubscriptionCron rather than a new cron..."

  [ATTACKER]  Speaking...
  "Critical gap: Step 2 creates the email template but doesn't
   handle the case where Resend API is down. No retry logic..."

  [SECURITY]  Speaking...
  "The threshold check queries currentRedemptions which is a
   public-facing counter. Verify it can't be manipulated..."

  [EDGE CASE]  Speaking...
  "What if maxRedemptions is null (unlimited campaigns)?
   50% of null = division by zero."

  ─── MODERATOR SUMMARY ─────────────────────────────
  Agreement: Use existing cron (3/4 agree)
  Disagreement: Retry logic (advocate says unnecessary)
  New issue: null maxRedemptions (unanimous concern)

  ─── ROUND 2: DEBATE ───────────────────────────────
  ...

  ─── VOTE ───────────────────────────────────────────
  [ADVOCATE]    APPROVE WITH CHANGES
  [ATTACKER]    APPROVE WITH CHANGES
  [SECURITY]    APPROVE WITH CHANGES
  [EDGE CASE]   APPROVE WITH CHANGES

  VERDICT: APPROVED WITH 4 CHANGES
  1. Handle null maxRedemptions (guard clause)
  2. Add retry logic for Resend failures
  3. Rate-limit threshold emails (max 1 per campaign)
  4. Log threshold events for audit trail
```

---

## COMPLETE AGENT CATALOG (35+ agents)

Every agent has a specific system prompt following Anthropic XML structure.

### Architecture & Design Agents

1. **architect** — Reads the codebase and builds a system map. Identifies modules, boundaries, data flow, dependencies, entry points, and patterns.

2. **design-system** — Reviews component architecture. Are components reusable? Is the design system consistent? Are there components that should be shared but aren't? Is the component hierarchy too deep or too flat?

3. **data-flow** — Traces data from source to destination. Where does this data originate? How is it transformed? Where does it end up? Are there unnecessary transformations or copies?

4. **dependency-auditor** — Reviews package.json / requirements. Are there unused dependencies? Unmaintained packages? Known vulnerabilities? Duplicate functionality (two packages that do the same thing)? Are dependencies pinned properly?

### Code Quality Agents

5. **clean-code** — Robert C. Martin's full checklist. SRP, DRY, naming, function length, abstraction levels, magic numbers, deep nesting, parameter count.

6. **deduplicator** — Finds repeated logic across files. Copy-paste patterns. Functions that do the same thing with different names. Validation duplicated between frontend/backend.

7. **inconsistency-finder** — THE MISSING AGENT NOBODY HAS. Finds logic that exists in 2+ places but differs subtly. Example: validation rule in the API route says "min 8 chars" but the mobile form says "min 6 chars." Or: one error handler returns 400, another returns 422 for the same type of error. Or: the same business rule is implemented with slightly different thresholds in two services.

8. **dead-code** — Finds unreachable code, unused exports, unused variables, unused imports, commented-out blocks, TODO comments older than 6 months.

9. **naming** — Evaluates naming quality across the codebase. Vague names (data, info, temp, result, handle, process, manager). Inconsistent naming (camelCase in one file, snake_case in another). Misleading names (function called "validate" that also mutates).

10. **complexity** — Measures cyclomatic complexity. Flags functions over threshold. Identifies deeply nested conditionals. Suggests extraction points.

### Security Agents

11. **security** — OWASP Top 10. Injection (SQL, NoSQL, command, XSS). Broken auth. Sensitive data exposure. XXE. Broken access control. Security misconfiguration. Insecure deserialization.

12. **secrets-scanner** — Finds hardcoded API keys, passwords, tokens, connection strings in code and config files. Checks .env files aren't committed. Checks .gitignore covers sensitive files.

13. **auth-reviewer** — Specifically reviews authentication and authorization flows. Are all routes protected? Are permissions checked correctly? Can users access other users' data? Are tokens stored securely? Is 2FA implemented correctly?

### Error Handling & Reliability Agents

14. **error-handling** — Every async call: is the error caught? Logged? Re-thrown or swallowed? Does the user see a meaningful message? Are there retry mechanisms? Circuit breakers?

15. **edge-case** — The paranoid agent. Empty arrays, null values, negative numbers, Unicode strings, huge inputs, concurrent requests, network timeouts, disk full, database connection drops, partial failures.

16. **race-condition** — Specifically looks for race conditions. Concurrent writes without locks. Check-then-act without atomicity. Shared state without synchronization. Time-of-check-time-of-use (TOCTOU) bugs.

17. **resilience** — What happens when external services go down? Database disconnects? API rate limits? Memory pressure? Disk full? Does the system degrade gracefully or crash hard?

### Testing Agents

18. **tester** — Reads existing tests. Identifies patterns. Finds untested code paths. Reports coverage gaps.

19. **test-writer** — Writes tests following project patterns. Produces tests that actually run. Focuses on behavior, not implementation.

20. **test-critic** — Reviews existing tests for quality. Are tests tautological (testing what the code does vs what it should do)? Are there missing edge case tests? Are mocks too loose? Are there flaky tests?

### Performance Agents

21. **performance** — N+1 queries, unnecessary re-renders, memory leaks, unbounded arrays/maps, missing indexes, redundant API calls, blocking main thread, unnecessary serialization/deserialization.

22. **bundle-size** — (For web/mobile) Are there heavy dependencies that could be replaced? Are there unused imports getting bundled? Could code splitting reduce initial load?

23. **query-optimizer** — Specifically reviews database queries. Missing indexes. Full table scans. Unnecessary JOINs. Unbounded SELECT without LIMIT. N+1 patterns.

### UX & Design Agents

24. **ux-reviewer** — Traces user flows through code. Every error has a user-facing message? Can users recover from every error? Loading states? Empty states? Confirmation before destructive actions?

25. **design-reviewer** — Reviews visual consistency. Are colors from the design system? Are spacing values from the theme? Are fonts consistent? Are interactive elements properly sized for touch targets?

26. **accessibility** — ARIA labels, keyboard navigation, screen reader compatibility, color contrast, focus management, alt text, semantic HTML.

27. **mobile-ux** — (For mobile apps) Touch targets >= 44px? Haptic feedback on interactions? Offline state handling? Deep link support? Safe area respect? Keyboard avoidance?

28. **user-flow** — Maps every possible user journey through a feature. What happens at each decision point? Where can the user get stuck? Where is there no way back? Where is there missing feedback?

### API & Integration Agents

29. **api-contract** — Frontend expectations match backend responses? Missing fields? Type mismatches? Inconsistent error formats? Inconsistent status codes? Missing pagination?

30. **webhook-reviewer** — Are webhooks idempotent? Is signature verification present? Are retries handled? Is there a dead letter queue for failed webhooks?

31. **migration-safety** — Are database migrations reversible? Do they handle existing data? Are there data loss risks? Is there a rollback plan?

### State & Data Agents

32. **state-management** — Is state in the right place? Unnecessary prop drilling? Derived values stored instead of computed? Global state that should be local? Race conditions in state updates?

33. **database** — Missing indexes, N+1, raw SQL injection, missing transactions, orphaned foreign keys, missing cascades, unbounded queries without LIMIT, schema design issues.

34. **cache-reviewer** — Are cache TTLs appropriate? Cache invalidation correct? Stale data risks? Over-caching? Under-caching? Memory pressure from unbounded caches?

### Meta Agents (orchestration)

35. **advocate** — Defends the current implementation or proposed plan. Required for council.

36. **critic** — Attacks the implementation. Finds weaknesses. Required for council.

37. **devil-advocate** — Takes the opposite of consensus. Forces defense of conclusions.

38. **consolidator** — Merges findings. Deduplicates. Assigns severity. Groups by actionable unit.

39. **nitpicker** — Challenges everything. Demands evidence. Forces precision.

40. **summarizer** — Condenses long outputs for context management.

41. **planner** — Creates step-by-step implementation plans from goals.

42. **coder** — The main coding agent. Writes code following the active coding mode.

43. **validator** — Runs tests after changes. Verifies nothing broke.

---

## FRUSTRATIONS → FORGE SOLUTIONS

Every major frustration with AI coding agents, and exactly how Forge solves it.

### 1. "Uncanny Valley Code" — Looks right but doesn't fit

**Problem:** AI writes code that appears professional but lacks institutional knowledge. It doesn't know why your team chose a specific error-handling strategy or why a seemingly redundant check exists because of a race condition found 18 months ago.

**Forge solution:** Project-specific custom agent templates. Drop a `.forge/agents/my-patterns.yaml` that encodes your team's conventions, architectural decisions, and non-obvious constraints. The coder agent reads this before writing anything. The inconsistency-finder agent checks new code against existing patterns.

### 2. Butterfly Effect — Small changes break unrelated features

**Problem:** You ask the AI to tweak a form layout and suddenly unrelated features break. The AI overwrites files, changes dependencies, or refactors things that introduce subtle bugs.

**Forge solution:** "Careful" coding mode reads the target file AND its imports before writing. After writing, it re-reads the changed file. The edit-file tool uses surgical search/replace, not full file rewrites. The council reviews plans BEFORE any code is written, catching scope creep early.

### 3. Silent Failures — Code runs but produces wrong results

**Problem:** Modern LLMs generate code that avoids crashes by removing safety checks or creating fake output that matches the expected format. Far worse than a crash.

**Forge solution:** The edge-case agent specifically looks for missing safety checks. The error-handling agent checks every catch block for swallowed errors. The test-critic agent checks if tests are tautological (testing what the code does vs what it should do). The attacker agent in the council assumes Murphy's law.

### 4. Happy Path Bias — Ignores edge cases

**Problem:** AI models focus on code that works under ideal conditions but neglect edge cases. Empty arrays, null values, concurrent requests, network timeouts.

**Forge solution:** Dedicated edge-case agent that's literally paranoid. Its system prompt lists every category of edge case and requires it to check each one. The race-condition agent specifically looks for concurrency issues. The resilience agent checks what happens when external services fail.

### 5. Pattern Drift — AI doesn't follow repo conventions

**Problem:** AI uses inconsistent patterns. One function returns early, another uses deeply nested if-else. Naming conventions drift toward generic defaults.

**Forge solution:** The inconsistency-finder agent compares new code against existing patterns in the same codebase. The clean-code agent enforces SRP, DRY, and naming conventions. The "strict" coding mode runs the clean-code agent on every single edit before accepting it.

### 6. Unnecessary Abstraction / Over-engineering

**Problem:** AI creates elaborate repository patterns for simple CRUD apps. Adds layers of indirection that nobody asked for.

**Forge solution:** The "careful" coding mode asks "is this the simplest approach?" before writing. The clean-code agent checks for unnecessary abstractions. The council's devil's advocate agent challenges over-engineering: "Does this really need a factory pattern or is a plain function fine?"

### 7. Dependency Bloat

**Problem:** AI introduces new npm packages when existing functionality already covers the need. Adds unmaintained or vulnerable packages.

**Forge solution:** The dependency-auditor agent reviews package additions. The deduplicator agent checks if the functionality already exists in the codebase. The coder agent's system prompt says: "Before adding a dependency, check if the functionality exists in the project's existing packages."

### 8. Context Loss Over Long Sessions

**Problem:** AI forgets what was discussed earlier. Reintroduces bugs that were already fixed. Contradicts its own earlier decisions.

**Forge solution:** Context manager with smart summarization. Each phase produces structured artifacts (JSON, not prose) that persist across phases. Checkpoint/resume support means state is never lost. Every agent gets the relevant prior findings summarized in its context, not the raw conversation history.

### 9. Token Waste / Cost

**Problem:** Paying repeatedly for the same fix. Agents burn through context with verbose responses.

**Forge solution:** 100% local. Zero API costs. Run on your own GPU. The context manager enforces budgets so agents can't waste tokens on verbose output. Output schemas force concise, structured JSON — no prose essays.

### 10. Quality Inconsistency

**Problem:** Model quality varies unpredictably. What worked yesterday doesn't work today. Silent downgrades.

**Forge solution:** Local model, local weights, deterministic. Same model file = same behavior. No silent updates from a provider. The council system catches quality issues: if the coder agent produces bad output, the attacker and nitpicker agents catch it before it's committed.

### 11. Vendor Lock-in

**Problem:** Tied to one model provider. Anthropic blocks third-party tools. Pricing changes. Features removed.

**Forge solution:** Works with ANY OpenAI-compatible endpoint. llama-server, Ollama, vLLM, LM Studio, or remote APIs. Switch models mid-session. No provider lock-in. MIT license.

### 12. No Plan Review Before Execution

**Problem:** AI coding agents just start writing code. No review of the plan. No chance to catch bad architectural decisions before they're implemented.

**Forge solution:** The council system. After the planner produces a plan, the user can launch a council of agents (advocate, attacker, specialists) to review the plan. The council debates, votes, and produces a revised plan. Only then does execution begin.

### 13. Logic Exists in 2 Places but Differs

**Problem:** Same validation rule implemented differently in two files. Same business logic with slightly different thresholds. Same error handling but different status codes.

**Forge solution:** The inconsistency-finder agent. Its entire job is to find logic that appears in multiple places but differs subtly. It cross-references validation rules, error codes, constants, and business logic across the entire codebase.

### 14. Tests That Don't Test

**Problem:** AI generates tests for its own code. The tests are tautological — they test what the code does, not what it should do.

**Forge solution:** The test-critic agent reviews test quality. It checks: are assertions testing behavior or implementation? Are edge cases covered? Are mocks too permissive? Would these tests catch a regression? The test-writer agent writes tests BASED ON REQUIREMENTS, not based on the code.

### 15. Prompt Decay in Multi-Agent Systems

**Problem:** Agent effectiveness degrades over long sessions. System prompts lose effectiveness.

**Forge solution:** Every agent runs with a fresh context. No accumulated conversation history. Each agent gets its template + the specific context it needs + structured prior findings. No drift.

### 16. 43% of AI Code Needs Production Debugging

**Problem:** AI-generated code passes QA and staging but fails in production. Edge cases, race conditions, and environmental differences cause failures.

**Forge solution:** The entire multi-agent review pipeline exists to catch these before commit. 6+ specialized agents review from different angles. The council debates before execution. The resilience agent checks environmental assumptions. The race-condition agent checks concurrency. The edge-case agent checks boundaries.

---

## ADDITIONAL CODING MODES

### careful (default)
Read first. Check for duplicates. Verify placement. Match patterns. Re-read after writing. Run tests.

### fast
Read target file. Make the change. Move on.

### strict
Everything in careful, PLUS run clean-code agent on every edit. Enforce SRP, DRY, naming. Reject changes that introduce code smells. Require tests for every new function.

### paranoid
Everything in strict, PLUS run edge-case agent on every edit. Run security agent on every edit. Maximum safety, slowest speed.

### refactor
Special mode for refactoring. Read the entire module first. Identify all callers. Plan the refactor as a series of atomic steps. Verify each step with tests. Never change behavior, only structure.

### fix
Special mode for bug fixing. Read the bug report. Reproduce the issue mentally. Identify the root cause. Fix the root cause, not the symptom. Write a test that would have caught this bug. Verify the fix.

---

## ADDITIONAL FEATURES

### Diff Preview
Before writing any file, show the user a colored diff of what would change. User approves or rejects each change individually.

### Undo Stack
Every file change is tracked. `forge undo` reverts the last change. `forge undo 3` reverts the last 3 changes. Uses git stash internally.

### Auto-Context (like CLAUDE.md)
On first run, Forge generates a `.forge/context.md` that describes the project: language, framework, patterns, architecture, conventions. This gets injected into every agent's context automatically. Users can edit it to add team-specific knowledge.

### Canary Tests
Before executing code changes, Forge identifies a set of "canary tests" — tests most likely to break from the planned changes. Runs those first as a quick sanity check before running the full suite.

### Impact Analysis
Before writing code, shows which files would be affected. "This change will affect: 3 files directly, 7 files via imports." User sees the blast radius before approving.

### Session Replay
Every session is saved. `forge replay <session-id>` replays the entire session: what was asked, what each agent said, what code was changed, what tests ran. Full audit trail.

### Multi-Goal Chaining
Chain multiple goals in sequence: `forge chain "add input validation" "write tests for validation" "review security of validation"`

### Watch Mode
Continuous review on file save. Every time you save a file, Forge runs a quick clean-code + edge-case check on just the changed code. Like a live linter but with LLM intelligence.

### Poison Pill Testing
Periodically inject a known-bad code snippet into the agent's context and verify it catches the issue. If it doesn't, the agent's prompt may need refreshing. Keeps agents honest.

### Smart File Selection
Don't dump entire files into agent context. The AST parser extracts only the relevant functions, classes, and their dependencies. An agent reviewing a specific function gets that function + its callers + its callees, not the entire 2000-line file.

### Blame Integration
When the inconsistency-finder finds conflicting logic, show `git blame` for both locations. "This validation was added by John 6 months ago. The conflicting validation was added by the AI last week."

### Token Budget Dashboard
Show in real-time: how many tokens each agent used, how much context budget remains, estimated time remaining. Users can see exactly where their compute is going.

### Conversation Export
Export the full session as markdown. Every agent's input, output, debate transcript, and vote. Useful for team review or documentation.

---

## UI POLISH DETAILS

### Terminal Colors
- Agent names in distinct colors (advocate = green, attacker = red, security = yellow, etc.)
- Severity badges: critical = red bg, important = orange, minor = blue, nit = gray
- Code snippets in syntax-highlighted boxes
- Progress bars for phase completion
- Spinners during agent execution
- Vote results with colored checkmarks

### Interactive Prompts
After each phase, the user can:
- `c` — Launch council review
- `Enter` — Proceed to next phase
- `e` — Edit the plan manually
- `s` — Skip this phase
- `d` — Show detailed output
- `q` — Quit (saves checkpoint for resume)

### Agent Speaking Animation
When an agent is producing output, show streaming text with the agent's name and icon:
```
  [ATTACKER]  Analyzing payment webhook...
  Finding: The webhook handler doesn't verify the event
  hasn't already been processed. If Stripe retries...
```

---

## THINGS EVERY OTHER AGENT GETS WRONG (AND WE FIX)

1. **Writing to wrong files** — Forge's careful mode reads the target + imports before writing. Impact analysis shows blast radius.

2. **Introducing new patterns when old ones exist** — The inconsistency-finder and deduplicator catch this.

3. **Not reading the codebase first** — Every coding mode starts with reading. Even "fast" mode reads the target file.

4. **Verbose, chatty output** — JSON-only output schemas. No prose. No explanations unless explicitly asked.

5. **No test after writing** — Canary tests run after every code change. Full suite after all changes.

6. **Ignoring .gitignore** — File tools respect .gitignore + config ignores.

7. **Editing files that shouldn't be edited** — Diff preview + user approval before any write.

8. **Adding unnecessary comments** — The coder agent's system prompt explicitly says: no comments explaining WHAT. Only WHY.

9. **Overwriting manual edits** — File modification time checking. If a file changed since last read, warn before writing.

10. **No way to undo** — Undo stack with git stash.

11. **Can't resume after crash** — Checkpoint after every phase.

12. **Context overflow kills the session** — Context manager with smart summarization. Never crashes from context overflow.

13. **Hallucinating file paths** — Every file reference validated against the actual filesystem before including in output.

14. **Generating code that imports nonexistent modules** — The dependency-auditor catches phantom imports.

15. **Making changes to generated/build files** — Config ignores dist/, build/, node_modules/ by default.

16. **Not understanding monorepo structure** — The architect agent maps workspace boundaries and package relationships.

17. **Duplicating utility functions** — The deduplicator runs before code is written in strict/paranoid mode.

18. **Inconsistent error response formats** — The api-contract agent checks all error responses follow the same shape.

19. **Missing loading/empty states in UI** — The ux-reviewer and user-flow agents trace every user journey.

20. **Not checking if a function is called before deleting it** — Impact analysis shows all callers before any deletion.

---

## GOAL ORCHESTRATOR MODE

This is the highest-level mode. You give Forge a GOAL — not a task, not a file to edit — a goal. "Build a mobile app for restaurants." "Add a real-time ordering system." "Migrate from REST to GraphQL."

Forge decomposes it into everything needed and coordinates agents to accomplish every area.

### How It Works

```
User: forge goal "We need to add a pickup ordering system for restaurants"

[PHASE 0: RESEARCH]
  The architect agent reads the existing codebase.
  The researcher agent searches for best practices:
    - How do other platforms handle pickup ordering?
    - What POS integrations are needed?
    - What's the standard UX flow for order-ahead?
    - What are the edge cases (order cancellation, kitchen capacity, timing)?

[PHASE 1: DECOMPOSE INTO WORKSTREAMS]
  The planner agent breaks the goal into workstreams:

  WORKSTREAM 1: Backend — Order Model & API
    - Order model (status lifecycle: placed -> confirmed -> preparing -> ready -> picked_up)
    - CRUD routes for orders
    - Kitchen queue management
    - Estimated pickup time calculation

  WORKSTREAM 2: POS Integration
    - Square Orders API for Square restaurants
    - Star CloudPRNT for non-Square restaurants
    - Order status sync between POS and Pal8

  WORKSTREAM 3: Mobile App — Consumer Flow
    - Menu with "Add to cart" buttons
    - Cart screen with item customization
    - Checkout flow with payment
    - Order tracking screen (real-time status)
    - Push notification on status changes

  WORKSTREAM 4: Owner Dashboard
    - Incoming orders view
    - Accept/reject/mark-ready actions
    - Order history and analytics

  WORKSTREAM 5: Payments
    - Stripe payment intent for order total
    - Refund flow for cancelled orders
    - Tip handling

  WORKSTREAM 6: Testing
    - Unit tests for order lifecycle
    - Integration tests for POS sync
    - E2E flow tests

[PHASE 2: DEPENDENCY MAPPING]
  Planner identifies dependencies between workstreams:
  - WS1 (Backend) must be done before WS3 (Mobile) and WS4 (Dashboard)
  - WS2 (POS) depends on WS1 (Backend)
  - WS5 (Payments) depends on WS1 (Backend)
  - WS6 (Testing) runs alongside each workstream

  Produces an execution order:
  1. WS1 (Backend) first
  2. WS2 + WS5 in parallel (both depend on WS1 only)
  3. WS3 + WS4 in parallel (both depend on WS1)
  4. WS6 throughout

[PHASE 3: COUNCIL REVIEW OF THE PLAN]
  The full council reviews the decomposition:
  - Advocate: "The workstream split is clean..."
  - Attacker: "Missing: what about inventory/86'd items?"
  - UX: "The consumer flow needs an empty cart state"
  - Security: "Payment intents need idempotency keys"
  - Edge case: "What if the kitchen marks ready but nobody picks up?"

  Council votes. Plan revised.

[PHASE 4: EXECUTE WORKSTREAMS]
  Each workstream is executed as a separate coding session:
  - Forge runs the understand -> plan -> execute -> test pipeline
    for each workstream in dependency order
  - After each workstream: mini council review of the code
  - Integration tests run after dependent workstreams complete

[PHASE 5: INTEGRATION REVIEW]
  After all workstreams: full cross-system review.
  - API contract agent checks mobile <-> backend
  - Inconsistency finder checks for conflicting logic
  - Full test suite runs
  - Performance agent checks for N+1 queries in the new code

[PHASE 6: FINAL REPORT]
  Comprehensive report of everything built:
  - Files created/modified per workstream
  - Test results
  - Remaining TODOs (things the agents couldn't fully resolve)
  - Architecture decision records from council debates
```

### Researcher Agent

The goal orchestrator includes a **researcher agent** that can:
- Search the web for best practices and prior art
- Read documentation for APIs and libraries
- Find code examples and patterns
- Summarize findings for the planner

This runs during Phase 0 before any planning. The planner sees the research summary and makes informed decisions about architecture and implementation approach.

Implementation: the researcher agent uses a web search tool (configurable — can use SearXNG locally, or a search API). Results are summarized and injected into the planner's context.

### Auto-Mode

After the council unanimously approves a plan:

```yaml
# forge.config.yaml
auto_mode:
  enabled: true                    # auto-execute after unanimous council approval
  require_unanimous: true          # only auto-proceed on unanimous vote
  pause_on_test_failure: true      # stop and ask user if tests fail
  pause_between_workstreams: false # true = ask user before each workstream
  max_files_without_pause: 10      # pause for confirmation after N file changes
```

When auto-mode is on and the council unanimously approves:
- Execution starts immediately without waiting for user input
- Progress is streamed to terminal in real-time
- Tests run after each workstream
- If any test fails: auto-mode pauses and asks the user
- If a workstream's code changes > max_files_without_pause: pauses for confirmation
- User can hit `Ctrl+C` at any time to pause (checkpoint saved)

---

## PROGRESSIVE CONTEXT COMPACTION

The single biggest technical problem with multi-agent systems is context overflow. Forge solves this with progressive compaction.

### The Problem

In a 7-phase pipeline with 10+ agents, the accumulated context from all prior phases can easily exceed 100K tokens. Dumping all of Phase 1's output into Phase 5's context wastes tokens on irrelevant information and degrades model performance.

### The Solution: Phase Graduation

When a phase completes, its full output is "graduated" — compressed into a compact summary that captures only what downstream phases need.

```
PHASE 1 (understand) completes:
  Full output: 8,000 tokens (system map, file list, patterns)
  Graduated summary: 800 tokens (subsystem names, key files, framework)

PHASE 2 (plan) completes:
  Full output: 4,000 tokens (step-by-step plan)
  Graduated summary: 1,200 tokens (step list with file targets)

PHASE 3 (council review) completes:
  Full output: 12,000 tokens (full debate transcript, votes)
  Graduated summary: 600 tokens (accepted changes, vote result)

PHASE 4 (execute step 1) completes:
  Full output: 6,000 tokens (code changes, test results)
  Graduated summary: 400 tokens (files changed, tests passed/failed)
```

Each agent in Phase N sees:
- Its own template (~2K tokens)
- Graduated summaries of all completed phases (~2-4K tokens total)
- Full output of the CURRENT phase's prior agents (~4-8K tokens)
- The actual code it needs to work with (~10-20K tokens)

Total context per agent: ~20-30K tokens. Never exceeds 32K budget.

### How Graduation Works

1. Phase completes. Full output saved to disk (checkpoint).
2. Summarizer agent runs on the full output.
3. Summarizer produces a compact JSON summary preserving:
   - Key decisions made
   - File paths referenced
   - Findings by severity (critical only for old phases)
   - Action items that remain relevant
4. Summary replaces the full output in the context pipeline.
5. Full output remains on disk for resume/replay.

### System Prompt Update Pattern

Instead of carrying conversation history, each agent gets a fresh system prompt with graduated context:

```
<prior_phases>
<phase name="understand" status="complete">
  Project: Node.js/Express backend + React Native mobile
  Subsystems: auth, billing, campaigns, voice-ai, consumer-api
  Framework: Express, Sequelize, Expo SDK 54
  Test framework: Vitest
</phase>

<phase name="plan" status="complete">
  Plan: 4 steps to add pickup ordering
  Step 1: Create Order model + routes (backend/src/models, backend/src/routes/consumer)
  Step 2: Square Orders API integration (backend/src/services/square)
  Step 3: Mobile cart + checkout screens (mobile/src/app, mobile/src/store)
  Step 4: Owner dashboard order view (frontend/src/app/restaurants)
</phase>

<phase name="council" status="complete">
  Verdict: APPROVED WITH CHANGES
  Changes accepted: add idempotency keys, handle 86'd items, add empty cart state
</phase>

<phase name="execute" status="in_progress">
  Step 1: COMPLETE (Order model created, routes added, 5 tests passing)
  Step 2: IN PROGRESS (you are here)
</phase>
</prior_phases>
```

This gives the current agent full awareness of what happened without wasting tokens on irrelevant details.

### Coding Session Compaction

During the execute phase, the interactive coding session also compacts:

- After every 5 tool calls: compact the tool call history into a summary
- Keep the last 3 tool calls in full (the model needs recent context)
- Compacted history format: "Read file X (200 lines). Edited lines 45-60. Test passed."
- This prevents the coding agent from losing track of what it did while keeping context lean

---

## MORE FEATURES (EVERYTHING ELSE)

### Commit Message Generation
After code changes, auto-generate a conventional commit message:
```
feat(orders): add Order model with status lifecycle

- Created Order model with UUID PK, status ENUM, consumer/restaurant FKs
- Added CRUD routes at /api/consumer/orders
- Estimated pickup time calculation based on kitchen queue
- 5 unit tests for order lifecycle transitions
```
User approves or edits before committing.

### PR Description Generation
After a session, generate a pull request description:
- Summary of changes
- Files modified
- Test results
- Council debate highlights (if council ran)
- Breaking changes flagged

### Architecture Decision Records (ADR)
When the council makes a significant decision, auto-generate an ADR:
```markdown
# ADR-001: Use existing SubscriptionCron for threshold checks

## Context
We need to check campaign redemption thresholds periodically.

## Decision
Add the check to the existing hourly SubscriptionCron instead of creating a new cron job.

## Rationale
Council vote: 4/4 APPROVE. Reduces cron job proliferation. The existing cron
already loads restaurant data, so adding a threshold check is O(1) additional work.

## Consequences
- SubscriptionCron grows slightly larger (monitor for SRP violation)
- Threshold checks inherit the hourly schedule (acceptable for non-urgent notifications)
```

### Codebase Health Score
Aggregate score across all dimensions:
```
  FORGE HEALTH SCORE: 72/100

  Security:        85/100  (1 critical, 2 minor)
  Clean Code:      68/100  (12 SRP violations, 8 DRY violations)
  Test Coverage:   61/100  (estimated from test file analysis)
  Error Handling:  74/100  (3 swallowed errors, 5 missing catches)
  Consistency:     80/100  (2 pattern mismatches found)
  Performance:     78/100  (1 N+1 query, 2 unbounded loops)
  UX Completeness: 65/100  (4 missing empty states, 2 missing error messages)
```
Run periodically to track improvement/degradation over time.

### Technical Debt Tracker
Findings that aren't fixed accumulate in `.forge/debt.json`:
- Each finding gets a debt score based on severity and age
- `forge debt` shows the current debt inventory
- `forge debt --trend` shows debt over time (improving or worsening)
- Integrates with the codebase health score

### Regression Detection
Compare current run's findings against previous runs:
- New findings = potential regressions
- Resolved findings = improvements
- Persistent findings = debt
- `forge diff <session-a> <session-b>` compares two sessions

### Agent Performance Tracking
Track which agents produce the most actionable findings:
- Findings that led to actual code changes = high value
- Findings that were rejected by nitpicker = noise
- Over time, tune which agents run by default based on their hit rate
- `forge agents stats` shows per-agent value metrics

### Incremental Review
Only review files changed since last run:
```bash
forge review --since last         # since last forge run
forge review --since 2h           # last 2 hours
forge review --since commit:abc   # since specific commit
```
Uses git diff to identify changed files. Only those files (+ their direct importers) go into agent context.

### Pair Programming Mode
The coder agent explains its reasoning WHILE writing:
```
  [CODER] I need to add the Order model. Let me check the existing
  model patterns first...

  [CODER] Reading models/index.js... I see all models use UUID PKs
  with DataTypes.UUIDV4, and JSON fields use TEXT('long') with
  get/set JSON.parse/stringify. I'll follow this pattern.

  [CODER] Creating the Order model with:
  - id (UUID, PK)
  - consumerId (UUID, FK)
  - restaurantId (UUID, FK)
  - status (ENUM: placed, confirmed, preparing, ready, picked_up, cancelled)
  - items (TEXT/JSON)
  - total (DECIMAL 10,2)
  ...
```
This is togglable. Some users want to see the thought process. Others want silent execution.

### Environment Parity Checker
Compare `.env.example` against actual `.env`:
- Find missing variables
- Find variables in `.env` not documented in `.env.example`
- Check that sensitive vars aren't committed to git
- Verify required vars have values (not empty strings)

### Log Quality Reviewer Agent
Reviews logging across the codebase:
- Are logs structured (JSON) or unstructured (console.log)?
- Do error logs include enough context (request ID, user ID, operation)?
- Are sensitive fields redacted (passwords, tokens, PII)?
- Is there consistent use of log levels (info, warn, error)?
- Are there missing logs on important operations?

### Internationalization Reviewer Agent
Finds hardcoded user-facing strings:
- Button labels, error messages, placeholders
- Date/time formats that assume a locale
- Currency formatting that assumes USD
- Strings concatenated with variables (breaks i18n)

### Memory Leak Detector Agent
Finds common memory leak patterns:
- Event listeners added but never removed
- setInterval/setTimeout without cleanup
- Subscriptions (RxJS, Socket.io) not unsubscribed
- Growing arrays/maps that never get trimmed
- Closures capturing large objects
- React useEffect missing cleanup returns

### Migration Agent
Helps migrate between frameworks/libraries:
```bash
forge migrate "upgrade React Navigation 5 to 6"
forge migrate "replace moment.js with date-fns"
forge migrate "migrate Express routes to use Zod validation"
```
The agent:
1. Reads the migration guide (web search)
2. Identifies all affected files
3. Plans the migration as atomic steps
4. Executes each step + runs tests
5. Handles breaking changes with code modifications

### Documentation Generator
Not JSDoc — actual human-readable docs:
- API endpoint documentation from route handlers
- Model/schema documentation from model definitions
- Architecture overview from the system map
- Setup guide from package.json + .env.example
- Generated as markdown files in a `docs/` directory

### Multi-Language / Polyglot Support
Detect and handle projects with multiple languages:
- JS frontend + Python backend + Go microservice
- Each subsystem gets agents familiar with that language's patterns
- Cross-language API contract checking (does the Python client match the Go server?)

### Framework-Specific Agent Templates
Built-in templates that understand framework conventions:
- **express-patterns** — middleware chain, error handler, route organization
- **react-patterns** — hooks rules, component composition, state management
- **react-native-patterns** — native module gotchas, navigation patterns, performance
- **nextjs-patterns** — server/client components, data fetching, routing conventions
- **sequelize-patterns** — model definition, associations, migrations, query patterns
- **stripe-patterns** — webhook idempotency, error handling, subscription lifecycle

Users can install community framework templates: `forge agents install express-security`

### Workspace-Aware Mode
For monorepos with multiple packages:
- Detect workspace boundaries (npm/yarn/pnpm workspaces, lerna, turborepo)
- Respect package boundaries in agent file selection
- Cross-package dependency tracking
- Shared code detection across workspace packages

### Git Hooks Integration
```bash
forge hooks install
```
Installs git hooks that run Forge checks:
- **pre-commit**: Quick clean-code + edge-case check on staged files
- **pre-push**: Full security scan on files changed vs main
- Both run with reduced agent set for speed (< 30 seconds)

### Issue Tracker Integration
Generate GitHub/Jira issues from findings:
```bash
forge review --create-issues
```
Each critical/important finding becomes an issue with:
- Title from finding title
- Description with code snippet and fix suggestion
- Labels from finding category (bug, security, performance)
- Auto-assigned to the person who last modified the file (via git blame)

### Semantic Versioning Suggestion
After code changes, suggest the version bump:
- New feature added = minor bump
- Bug fix = patch bump
- Breaking API change = major bump
- No public API change = patch bump

### Changelog Generation
Auto-generate changelog entries from the session:
```markdown
## [1.3.0] - 2026-05-04

### Added
- Pickup ordering system with real-time status tracking
- Square Orders API integration for POS sync
- Consumer cart and checkout flow in mobile app

### Fixed
- Race condition in subscription checkout (concurrent double-charge)
- Null maxRedemptions causing division by zero in campaign threshold
```

### Cost Estimation (for API mode)
When using a remote API instead of local model:
- Estimate token usage before each phase
- Show running cost total
- Warn when approaching a budget limit
- `forge config set budget 5.00` — pause when estimated cost exceeds this

### Snapshot Comparison
Take a snapshot of the codebase health before and after:
```bash
forge snapshot before
# ... make changes ...
forge snapshot after
forge snapshot diff before after
```
Shows which dimensions improved and which degraded.

### Agent Dry Run
Run any agent without taking action:
```bash
forge dry-run security          # what would the security agent find?
forge dry-run clean-code         # what would clean-code flag?
forge dry-run council "my plan"  # what would the council say about this plan?
```

### Smart Retry on Model Confusion
If the model produces invalid output:
1. First retry: append the validation error
2. Second retry: simplify the prompt (remove examples, reduce context)
3. Third retry: break the task into smaller sub-tasks
4. If still failing: mark agent as degraded, continue with partial results, warn user

This handles the case where the model is confused by too much context — the solution is LESS context, not more retries with the same prompt.

### Conversation Threading
In interactive mode, the user can fork conversations:
```
You: /fork "try approach B"
  [FORK] New thread started. Original preserved.
  
You: Actually approach B is worse. /restore
  [RESTORED] Back to original thread.
```
Useful when exploring different implementation approaches without losing work.

### Rate Limiting for Local Models
When running on a local GPU:
- Don't queue more work than the model can handle
- Show estimated wait time for each agent
- Allow priority ordering (security agent before style agent)
- Gracefully handle GPU OOM (reduce context, retry)

---

## COMPLETE FEATURE CHECKLIST

Every feature in Forge, categorized:

### Core Engine (@forge/agents)
- [ ] Agent class with template loading + prompt assembly
- [ ] LLM client (OpenAI-compatible, streaming, retry, timeout)
- [ ] Output validator (Zod schema enforcement, 3 retries)
- [ ] Context manager (token counting, budget allocation, summarization)
- [ ] Orchestrator (phase pipeline, sequential execution)
- [ ] Council system (roles, rounds, debate, vote, verdict)
- [ ] Conversation protocol (multi-turn debate, 3 round max)
- [ ] Nitpicker convergence loop (challenge/respond until satisfied)
- [ ] Checkpoint/resume (serialize state after each phase)
- [ ] Progressive context compaction (phase graduation)
- [ ] Structured logging with agent attribution

### Coding Agent (@forge/code)
- [ ] CLI entry point (Commander.js)
- [ ] TUI chat interface (Ink)
- [ ] Build mode (full-access coding)
- [ ] Plan mode (read-only analysis)
- [ ] Review mode (multi-agent adversarial review)
- [ ] Audit mode (all specialists)
- [ ] Test mode (test writing + coverage)
- [ ] Goal orchestrator mode (decompose goal into workstreams)
- [ ] Auto-mode (execute after unanimous council approval)

### Coding Modes
- [ ] Careful (read first, check duplicates, verify placement)
- [ ] Fast (just do it)
- [ ] Strict (clean code enforcement on every edit)
- [ ] Paranoid (edge case + security check on every edit)
- [ ] Refactor (atomic steps, preserve behavior)
- [ ] Fix (root cause analysis, regression test)

### Tools
- [ ] read-file
- [ ] write-file
- [ ] edit-file (search/replace)
- [ ] grep (content search)
- [ ] glob (file pattern matching)
- [ ] bash (shell commands)
- [ ] git (diff, log, blame, status)
- [ ] test-runner (auto-detect framework)
- [ ] list-dir
- [ ] web-search (for researcher agent)

### Agent Templates (43)
- [ ] All 43 YAML templates with XML-structured system prompts
- [ ] Per-project custom templates (.forge/agents/)
- [ ] Framework-specific templates
- [ ] Template registry with validation

### Reports & Output
- [ ] Terminal reporter (colored, interactive)
- [ ] Markdown reporter
- [ ] JSON reporter (machine-readable)
- [ ] Commit message generation
- [ ] PR description generation
- [ ] ADR generation from council decisions
- [ ] Changelog generation
- [ ] Codebase health score
- [ ] Technical debt tracker

### Quality of Life
- [ ] Diff preview before writes
- [ ] Undo stack (git stash)
- [ ] Auto-context generation (.forge/context.md)
- [ ] Canary tests (quick sanity check)
- [ ] Impact analysis (blast radius)
- [ ] Session replay
- [ ] Incremental review (only changed files)
- [ ] Watch mode (review on save)
- [ ] Git hooks integration
- [ ] Environment parity checker
- [ ] Conversation threading (fork/restore)
- [ ] Pair programming mode (explain while coding)
- [ ] Agent performance tracking
- [ ] Smart retry on model confusion
- [ ] Rate limiting for local GPU

### Future / V2
- [ ] Issue tracker integration (GitHub/Jira)
- [ ] Semantic versioning suggestion
- [ ] Migration agent
- [ ] Documentation generator
- [ ] Multi-language polyglot support
- [ ] Workspace-aware monorepo support
- [ ] Poison pill testing
- [ ] Blame integration
- [ ] Cost estimation for API mode
- [ ] Snapshot comparison
- [ ] Agent marketplace (share/install community templates)
- [ ] IDE extension (VS Code)
- [ ] CI/CD integration (GitHub Actions)
- [ ] Voice mode (speak goals, Whisper transcription)

---

## COUNCIL DEADLOCK RESOLUTION

What happens when agents genuinely cannot agree.

### In Interactive Mode (auto_mode off)

If the council vote produces a REJECT or a tie after the extra debate round:

```
  ─── DEADLOCK ─────────────────────────────────────
  The council could not reach consensus.

  POSITION A (Advocate + Security): Proceed with the plan as-is.
  "The retry logic isn't needed because Resend has 99.9% uptime..."

  POSITION B (Attacker + Edge Case): Block until retry logic is added.
  "Any external service can fail. Missing retry = silent notification loss..."

  Which approach do you want?
  [a] Position A  —  Proceed without retry logic
  [b] Position B  —  Add retry logic first
  [c] Custom      —  Tell me what you want instead
  [s] Skip        —  Move on without resolving this
```

The user makes the call. Their decision is recorded in the session log and respected by all downstream agents.

### In Auto-Mode (auto_mode on)

If the council deadlocks during auto-mode, Forge does NOT stop and ask the user. Instead:

1. The consolidator agent receives both positions.
2. It evaluates: which position is the SAFEST default? Which one prevents the most harm if we're wrong?
3. It picks the conservative option (the one that adds safety, not the one that skips it).
4. It logs the decision with full reasoning: "AUTO-RESOLVED: Chose Position B (add retry logic) because it's the safer default. Position A assumed 99.9% uptime which is an external dependency assumption."
5. Execution continues.
6. The deadlock and auto-resolution appear in the final report so the user can review later.

If MORE THAN 2 deadlocks occur in a single session, auto-mode pauses and asks the user: "Multiple unresolved disagreements. Want to continue in auto-mode or switch to interactive?"

---

## CROSS-PLATFORM COMPATIBILITY

Forge runs on Windows, macOS, and Linux. All tools must work identically on all three.

### How Tools Work Cross-Platform

**grep** — Do NOT shell out to system `grep`. Use the `fast-glob` + `fs.readFileSync` approach in JavaScript:
```js
// Cross-platform grep implementation
import fg from 'fast-glob'
import { readFileSync } from 'fs'

function grep(pattern, dir, options = {}) {
  const files = fg.sync('**/*', {
    cwd: dir,
    ignore: ['node_modules/**', '.git/**', ...options.ignore],
    absolute: true,
    dot: false,
  })
  
  const regex = new RegExp(pattern, options.flags || 'gi')
  const results = []
  
  for (const file of files) {
    try {
      const content = readFileSync(file, 'utf-8')
      const lines = content.split('\n')
      for (let i = 0; i < lines.length; i++) {
        if (regex.test(lines[i])) {
          results.push({ file, line: i + 1, text: lines[i].trim() })
        }
        regex.lastIndex = 0
      }
    } catch {}
  }
  return results
}
```

**glob** — Use `fast-glob` npm package. Works identically on all platforms. No shell globbing.

**bash** — Use Node.js `child_process.execSync` with `shell: true`. On Windows, this uses cmd.exe by default. For commands that need Unix-style behavior, detect platform and adjust:
```js
import { execSync } from 'child_process'
import { platform } from 'os'

function bash(command, options = {}) {
  const isWindows = platform() === 'win32'
  
  // Translate common Unix commands for Windows
  if (isWindows) {
    command = command
      .replace(/^ls /, 'dir /B ')
      .replace(/^cat /, 'type ')
      .replace(/^rm /, 'del ')
      .replace(/^mkdir -p /, 'mkdir ')
  }
  
  return execSync(command, {
    cwd: options.cwd || process.cwd(),
    encoding: 'utf-8',
    shell: true,
    timeout: options.timeout || 60000,
  })
}
```

**git** — Git CLI works identically on all platforms. Just shell out to `git`.

**file paths** — Always use `path.join()` and `path.resolve()`. Never hardcode `/` or `\`. The `fast-glob` package normalizes paths automatically.

**test-runner** — Auto-detect by reading package.json scripts. Run via `npm test` or the detected test command. Platform-independent.

**line endings** — Read files with `encoding: 'utf-8'`. Normalize line endings with `.replace(/\r\n/g, '\n')` before processing. Write with platform-appropriate endings or just `\n` (git handles CRLF conversion).

### What Claude Code Does (and we copy)

Claude Code's tools work on all platforms because they:
1. Use Node.js built-ins (`fs`, `path`, `child_process`) not shell commands
2. Use `fast-glob` for file discovery, not shell globbing
3. Use `git` CLI for version control (available everywhere)
4. Normalize all paths with `path.resolve()` before use
5. Never assume a shell is available (no `sh -c`, no `bash -c`)

Forge does exactly the same. Every tool is a JavaScript function that uses Node.js APIs directly.

---

## WEB SEARCH & URL FETCHING

Agents can search the web and fetch documentation. This is critical for the researcher agent in Goal Orchestrator mode, and for any agent that needs to look up API docs, migration guides, or best practices.

### Search Tool

```js
// Tool: web-search
// Uses SearXNG (self-hosted) or any search API

async function webSearch(query, options = {}) {
  const endpoint = config.search?.endpoint || 'http://localhost:8888/search'
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    categories: options.categories || 'general',
  })
  
  const response = await fetch(`${endpoint}?${params}`)
  const data = await response.json()
  
  return data.results.slice(0, options.maxResults || 5).map(r => ({
    title: r.title,
    url: r.url,
    snippet: r.content,
  }))
}
```

### Fetch Tool

```js
// Tool: web-fetch
// Fetch any URL and extract text content
// Ignores robots.txt — this is local tooling, not a crawler

async function webFetch(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Forge/1.0 (local coding agent)' },
    signal: AbortSignal.timeout(options.timeout || 30000),
  })
  
  const html = await response.text()
  
  // Strip HTML tags, extract text content
  // Use a simple regex approach or a library like cheerio
  const text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  
  return {
    url,
    title: html.match(/<title>(.*?)<\/title>/i)?.[1] || '',
    content: text.slice(0, options.maxChars || 10000),
  }
}
```

### How Agents Use Search

The agent's system prompt includes search as an available tool:

```xml
<tools>
  <tool name="web_search">
    Search the web for information. Use when you need:
    - API documentation for a library or service
    - Best practices for a pattern or architecture
    - Migration guides for framework upgrades
    - Code examples for specific implementations
    Query should be specific: "Express.js error handling middleware best practices"
    not "how to handle errors"
  </tool>
  
  <tool name="web_fetch">
    Fetch and read a specific URL. Use when you found a relevant result
    from web_search and need the full content.
    Returns plain text extracted from the page.
  </tool>
</tools>
```

The LLM calls these tools via the standard function-calling protocol. The orchestrator intercepts tool calls, executes them, and feeds results back into the agent's context.

### Configuration

```yaml
# forge.config.yaml
search:
  enabled: true
  endpoint: "http://localhost:8888/search"   # SearXNG instance
  # OR
  # provider: "serpapi"                      # SerpAPI key-based
  # api_key: "your-key"
  max_results: 5
  timeout: 10000

fetch:
  enabled: true
  timeout: 30000
  max_chars: 10000                           # max text per page
  ignore_robots_txt: true                    # local tool, not a public crawler
```

---

## QWEN MODEL INTEGRATION

Forge is designed primarily for Qwen3.6-35B-A3B running on llama-server. While it works with any OpenAI-compatible endpoint, Qwen gets first-class support.

### llama-server Setup

```bash
# Recommended: llama-server with Qwen3.6-35B-A3B Q4_K_M
# Fits in 32GB VRAM on RTX 5090

./llama-server \
  --model qwen3.6-35b-a3b-q4_k_m.gguf \
  --host 0.0.0.0 \
  --port 8080 \
  --ctx-size 32768 \
  --n-predict 8192 \
  --flash-attn \
  --threads 16 \
  --n-gpu-layers 99

# Forge connects to http://localhost:8080/v1
```

### Qwen Thinking Tags

Qwen3.6 uses `<think>...</think>` tags for internal reasoning. Forge must handle these properly.

**When thinking is enabled** (for agents that benefit from reasoning):

```js
// In the LLM client, parse Qwen thinking tags
function parseQwenResponse(raw) {
  // Extract thinking content (for logging/debugging)
  const thinkMatch = raw.match(/<think>([\s\S]*?)<\/think>/)
  const thinking = thinkMatch ? thinkMatch[1].trim() : null
  
  // Remove thinking tags to get the actual output
  const output = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  
  return { thinking, output }
}
```

**How to enable/disable thinking per agent:**

In agent templates:
```yaml
# Agent that benefits from reasoning (planner, architect)
thinking: true    # Adds /think enable parameter or sets temperature for reasoning

# Agent that should be fast and direct (summarizer, validator)
thinking: false   # Adds /no_think or strips thinking tags
```

Forge sends the appropriate control tokens:
- Thinking ON: include `enable_thinking: true` in the API request, or append `/think` to the prompt (Qwen3.6 convention)
- Thinking OFF: include `enable_thinking: false`, or append `/no_think`

For llama-server specifically, thinking mode is controlled by including the special tokens in the prompt. Forge handles this in the LLM client:

```js
function buildMessages(agent, context) {
  const systemPrompt = agent.buildPrompt(context)
  
  // Qwen thinking control
  if (agent.template.thinking) {
    // Let Qwen reason before answering
    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: context.task + '\n/think' },
    ]
  } else {
    // Direct answer, no internal reasoning
    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: context.task + '\n/no_think' },
    ]
  }
}
```

### Qwen-Specific Output Parsing

Qwen3.6 sometimes wraps JSON output in markdown fences or adds preamble. The output validator handles this:

```js
function extractJSON(raw) {
  // Step 1: Remove thinking tags
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/g, '')
  
  // Step 2: Try direct JSON parse
  try { return JSON.parse(cleaned.trim()) } catch {}
  
  // Step 3: Strip markdown fences
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenceMatch) {
    try { return JSON.parse(fenceMatch[1].trim()) } catch {}
  }
  
  // Step 4: Find the first { ... } block
  const braceStart = cleaned.indexOf('{')
  const braceEnd = cleaned.lastIndexOf('}')
  if (braceStart !== -1 && braceEnd > braceStart) {
    try { return JSON.parse(cleaned.slice(braceStart, braceEnd + 1)) } catch {}
  }
  
  // Step 5: Failed
  return null
}
```

### Qwen Tool Calling

Qwen3.6-35B-A3B supports OpenAI-style function calling. llama-server exposes this via the `/v1/chat/completions` endpoint with `tools` parameter.

Forge sends tools as:
```js
const request = {
  model: 'qwen3.6-35b-a3b',
  messages: [...],
  tools: [
    {
      type: 'function',
      function: {
        name: 'read_file',
        description: 'Read the contents of a file',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File path to read' },
          },
          required: ['path'],
        },
      },
    },
    // ... more tools
  ],
  tool_choice: 'auto',
}
```

When the model responds with a tool call, the orchestrator:
1. Parses the tool call from the response
2. Executes the tool function
3. Sends the result back as a `tool` message
4. Continues the conversation until the model produces a final response

### Why llama-server + Qwen

Forge standardizes on llama-server because:
- Most widely tested with Qwen GGUF models
- OpenAI-compatible API out of the box
- Flash attention support for fast inference
- Configurable context size
- Streaming via SSE
- Tool calling support via grammar-constrained generation
- Active development by the llama.cpp team

Other backends (Ollama, vLLM) work too since they all speak the OpenAI API. But llama-server is the primary target and what we test against.

### Performance Settings for Agent Work

```yaml
# forge.config.yaml — Qwen-optimized settings
llm:
  endpoint: "http://localhost:8080/v1"
  model: "qwen3.6-35b-a3b"
  temperature: 0.4                  # Low for structured output
  max_tokens: 8192                  # Enough for detailed findings
  top_p: 0.9
  repeat_penalty: 1.05              # Slight penalty to avoid repetition
  timeout: 120000                   # 2 min max per agent call
  
  # Qwen-specific
  qwen:
    thinking: true                  # Enable thinking by default
    thinking_budget: 4096           # Max thinking tokens before forcing output
    strip_thinking: true            # Remove <think> tags from final output
    tool_calling: true              # Enable function calling
```

### Which Agents Get Thinking

Not every agent needs to reason deeply. Thinking uses extra tokens and time.

**Thinking ON** (agents that benefit from reasoning):
- planner (needs to reason about decomposition)
- architect (needs to reason about system structure)
- critic / attacker (needs to reason about failure modes)
- edge-case (needs to enumerate possibilities)
- race-condition (needs to reason about concurrency)
- security (needs to reason about attack vectors)
- devil-advocate (needs to construct counter-arguments)
- nitpicker (needs to reason about evidence quality)
- inconsistency-finder (needs to compare logic across files)

**Thinking OFF** (agents that should be fast and direct):
- advocate (reporting, not reasoning)
- consolidator (merging, not discovering)
- summarizer (condensing, not analyzing)
- validator (running tests, reporting results)
- coder (writing code, should be direct)
- test-writer (writing tests, should be direct)
- naming (simple pattern matching)
- dead-code (simple detection)

---

## BUILD ORDER FOR CLAUDE CODE (REVISED)

### Session 1: Core Infrastructure
- Set up monorepo workspace (packages/agents + packages/code)
- package.json for both packages + root
- vitest.config.js
- .gitignore (node_modules, .forge, *.gguf, .env)
- Build `packages/agents/src/core/llm.js`:
  - OpenAI-compatible HTTP client
  - Streaming SSE parser
  - Retry with backoff
  - Timeout handling
  - Qwen thinking tag parsing
  - Tool call handling
- Build `packages/agents/src/core/validator.js`:
  - Zod schema enforcement
  - JSON extraction (handles fences, preamble, thinking tags)
  - Retry logic with error feedback
- Build `packages/agents/src/core/context.js`:
  - Token counting (rough: 4 chars per token)
  - Budget allocation
  - Phase graduation (compaction)
- Write tests for all of the above with mock HTTP responses

### Session 2: Agent System
- Build `packages/agents/src/core/agent.js`:
  - Template loading from YAML
  - Placeholder injection ({{context}}, {{task}}, etc.)
  - Tool selection per agent
  - Thinking mode per agent
  - Output validation + retry
- Build `packages/agents/src/core/orchestrator.js`:
  - Phase pipeline
  - Sequential execution
  - Checkpoint after each phase
  - Resume from checkpoint
- Build `packages/agents/src/core/log.js`:
  - pino structured logging
  - Agent attribution
- Write 5 core YAML templates (advocate, critic, consolidator, nitpicker, summarizer)
- Tests

### Session 3: Council & Conversation
- Build `packages/agents/src/core/council.js`:
  - 6 roles (moderator, advocate, attacker, specialists, devil's advocate, nitpicker)
  - 3-round protocol
  - Vote collection and verdict
  - Deadlock resolution (interactive + auto-mode)
- Build `packages/agents/src/core/conversation.js`:
  - Debate protocol
  - Question/answer/evaluate rounds
  - Max 3 rounds per question
  - Transcript generation
- Tests

### Session 4: Coding Tools
- Build ALL tools in `packages/code/src/tools/`:
  - read-file (cross-platform, line numbers)
  - write-file (with backup)
  - edit-file (search/replace, diff generation)
  - grep (JavaScript implementation, no shell, uses fast-glob)
  - glob (fast-glob wrapper)
  - bash (cross-platform command execution)
  - git (diff, log, blame, status, stash)
  - test-runner (auto-detect vitest/jest/pytest/etc)
  - list-dir (recursive with depth limit)
  - web-search (SearXNG or API)
  - web-fetch (URL to text, ignore robots.txt)
- Test each tool on a fixture project
- Test on Windows paths specifically

### Session 5: Coding Phases
- Build understand phase (project scanner, system map)
- Build plan phase (goal decomposition, step generation)
- Build council-review phase (wraps @forge/agents council)
- Build execute phase (coder agent + tool loop)
- Build review phase (adversarial multi-agent pipeline)
- Build test phase (test writer + runner)
- Build report phase (terminal + markdown)
- Wire phases into orchestrator

### Session 6: Goal Orchestrator + Modes
- Build goal orchestrator mode (research, decompose, dependency map, workstreams)
- Build coding modes (careful.js, fast.js, strict.js, paranoid.js, refactor.js, fix.js)
- Build auto-mode (unanimous council -> auto-execute, deadlock handling)
- Build progressive context compaction (phase graduation + coding session compaction)
- Build CLI entry point with Commander.js
- Build TUI with Ink (chat interface, council UI, progress)

### Session 7: Templates + Testing + Polish
- Write ALL 43 YAML agent templates with full XML-structured prompts
- Create fixture project with known bugs
- Write integration tests (full pipeline with mock LLM)
- Test cross-platform (Windows path handling)
- Write README.md
- Add forge.config.example.yaml
- Diff preview, undo stack, impact analysis
- Session replay, conversation export

---

## ERRATA & MISSING DETAILS (READ THIS BEFORE BUILDING)

This section corrects errors and fills gaps in the spec above. Claude Code: apply these corrections when building.

### FIX 1: llama-server Launch Command Is Wrong

The command in the Qwen section is missing critical flags. The CORRECT command (verified against Unsloth and Qwen official docs, April 2026):

```bash
./llama-server \
  -hf unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL \
  -ngl 99 \
  -fa \
  --temp 0.7 \
  --top-p 0.8 \
  --top-k 20 \
  --min-p 0.00 \
  --presence-penalty 1.5 \
  -c 32768 \
  -n 8192 \
  --no-context-shift \
  --chat-template-kwargs '{"enable_thinking":true}' \
  --host 0.0.0.0 \
  --port 8080
```

To DISABLE thinking (faster, for agents that don't need reasoning):
```bash
--chat-template-kwargs '{"enable_thinking":false}'
```

Critical flags explained:
- `unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL` — Use Unsloth Dynamic 2.0 quants, NOT regular Q4_K_M. Unsloth Dynamic 2.0 ranks first in 21 of 22 model sizes on KL divergence. They're just better.
- `--chat-template-kwargs '{"enable_thinking":true}'` — REQUIRED for Qwen3.6. This is how you control thinking mode. NOT `--reasoning-format deepseek` (that's for older Qwen3/3.5). The Qwen3.6 chat template handles thinking natively via this kwarg.
- `--no-context-shift` — Prevents llama.cpp's rotating context management which breaks tool-calling conversations.
- `-fa` — Flash attention for speed.
- `--presence-penalty 1.5` — Qwen docs: "If you encounter repetition and endless generation, pass --presence-penalty up to 2.0." Critical for agents producing long structured output.
- `--min-p 0.00` — Qwen recommended sampling.
- `--temp 0.7 --top-p 0.8 --top-k 20` — Unsloth recommended defaults for Qwen3.6.
- `-hf` auto-downloads from HuggingFace. Alternative: `--model path/to/file.gguf` for local.

**Architecture note:** Qwen3.6-35B-A3B has 256 experts with 8 active per token (not "3B active" as loosely stated). Total 35B params, ~3B active per forward pass.

### FIX 2: Thinking Tag Handling Via API Response

With `--chat-template-kwargs '{"enable_thinking":true}'` (or `'{"preserve_thinking":true}'`), llama-server puts thinking in a separate field:

```json
{
  "choices": [{
    "message": {
      "role": "assistant",
      "content": "{\"findings\": [...]}",
      "reasoning_content": "Let me analyze this code..."
    }
  }]
}
```

So the parsing in `llm.js` should be:
```js
function parseLLMResponse(data) {
  const choice = data.choices?.[0]?.message
  if (!choice) throw new Error('Empty LLM response')
  
  return {
    content: choice.content || '',
    thinking: choice.reasoning_content || null,
    toolCalls: choice.tool_calls || [],
  }
}
```

The regex-based `<think>` tag stripping in the spec is a FALLBACK for endpoints that don't separate thinking (like Ollama). Implement both: check for `reasoning_content` field first, fall back to regex stripping.

Thinking toggle per agent: For llama-server, control globally via `--chat-template-kwargs`. For per-message control, append `/think` or `/no_think` at the end of the user message (Qwen "soft switch" — works in all backends).

### FIX 3: Directory Tree Is Incomplete

The tree is missing files that the spec describes. Add:
```
coding-modes/
├── careful.js
├── fast.js
├── strict.js
├── paranoid.js      # MISSING from tree
├── refactor.js      # MISSING from tree
└── fix.js           # MISSING from tree

modes/
├── build.js
├── plan.js
├── review.js
├── audit.js
├── test.js
└── goal.js          # MISSING from tree (goal orchestrator mode)

tools/
├── ... (existing)
├── web-search.js    # MISSING from tree
└── web-fetch.js     # MISSING from tree

agents/templates/
├── ... (existing)
└── researcher.yaml  # MISSING from tree (goal orchestrator research agent)
```

### FIX 4: ESM Imports, Not CommonJS

The Agent API example uses `require()`. Wrong. The project uses ESM. Fix:
```js
// WRONG
const { Agent, Council } = require('@forge/agents')

// RIGHT
import { Agent, Council, Orchestrator, Conversation } from '@forge/agents'
```

Everywhere in the codebase: `import`/`export`, never `require`/`module.exports`. Set `"type": "module"` in every package.json.

### FIX 5: Missing — The Agentic Tool Loop

The spec describes tools but never explains how the coder agent uses them in a loop. This is the core of build mode:

```js
async function agenticLoop(agent, messages, tools, maxIterations = 50) {
  for (let i = 0; i < maxIterations; i++) {
    const response = await llm.chat(messages, { tools })
    
    // If no tool calls, we're done
    if (!response.toolCalls || response.toolCalls.length === 0) {
      return response.content
    }
    
    // Execute each tool call
    messages.push({ role: 'assistant', content: response.content, tool_calls: response.toolCalls })
    
    for (const call of response.toolCalls) {
      const result = await executeTool(call.function.name, JSON.parse(call.function.arguments))
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: typeof result === 'string' ? result : JSON.stringify(result),
      })
    }
    
    // Compact messages if getting too long
    if (countTokens(messages) > contextBudget * 0.8) {
      messages = compactMessages(messages)
    }
  }
  
  throw new Error('Max iterations reached without completion')
}
```

Key details:
- The model calls tools, we execute them, feed results back, model continues
- Each tool call returns its result as a `tool` role message with `tool_call_id`
- Compact messages when context is getting full (keep system prompt + last 3 exchanges + summarize the rest)
- Max 50 iterations to prevent infinite loops
- If model keeps calling the same tool with the same args, detect the loop and break

### FIX 6: Missing — edit-file Tool Implementation Details

The edit-file tool uses EXACT string matching for the old text, like Claude Code's `str_replace`:

```js
function editFile(filePath, oldText, newText) {
  const content = readFileSync(filePath, 'utf-8')
  
  // Normalize line endings
  const normalized = content.replace(/\r\n/g, '\n')
  const normalizedOld = oldText.replace(/\r\n/g, '\n')
  
  // Count occurrences
  const count = normalized.split(normalizedOld).length - 1
  if (count === 0) throw new Error(`Old text not found in ${filePath}`)
  if (count > 1) throw new Error(`Old text appears ${count} times in ${filePath}. Must be unique.`)
  
  // Replace
  const updated = normalized.replace(normalizedOld, newText)
  writeFileSync(filePath, updated)
  
  // Generate diff for display
  return generateDiff(content, updated, filePath)
}
```

Rules:
- Old text must appear EXACTLY ONCE in the file (unique match)
- If it appears 0 times: error (text not found)
- If it appears 2+ times: error (ambiguous, add more context lines)
- Line endings normalized before matching
- Returns a unified diff for display

### FIX 7: Missing — Coder Agent System Prompt

This is the MOST IMPORTANT template and it's not shown. The coder agent needs:

```yaml
name: coder
display: "Code Writer"
description: "Writes and edits code following project patterns"

prompt: |
  <identity>
  You are a senior software engineer writing production code.
  You write clean, minimal, correct code that follows existing project patterns.
  </identity>

  <project>
  {{project_info}}
  </project>

  <coding_mode>
  {{coding_mode_rules}}
  </coding_mode>

  <context>
  {{context}}
  </context>

  <task>
  {{task}}
  </task>

  <rules>
  1. ALWAYS read a file before editing it. Never guess at file contents.
  2. ALWAYS search for existing similar logic before writing new code.
  3. Match existing patterns exactly: same error handling, naming, structure.
  4. Make the MINIMUM change needed. Do not refactor untouched code.
  5. Every function does ONE thing. If you're writing "and" in the name, split it.
  6. No comments explaining WHAT. Only comment WHY when not obvious.
  7. No new dependencies without explicit user approval.
  8. After editing, re-read the file to verify correctness.
  </rules>

  <tool_usage>
  Call tools by responding with tool_calls. Available tools:
  - read_file(path): Read a file. ALWAYS do this before editing.
  - edit_file(path, old_text, new_text): Replace exact text in a file. old_text must be unique.
  - write_file(path, content): Create a new file.
  - grep(pattern, dir): Search for text across files.
  - glob(pattern): Find files matching a pattern.
  - bash(command): Run a shell command.
  - git(args): Run a git command.
  - list_dir(path): List directory contents.
  - test_runner(command): Run tests.
  
  When done with all changes, respond with a final text message summarizing what you did.
  Do NOT call tools in your final message.
  </tool_usage>

temperature: 0.3
max_tokens: 8192
thinking: false
```

### FIX 8: Missing — Package.json Details

**Root package.json:**
```json
{
  "name": "forge",
  "private": true,
  "workspaces": ["packages/*"],
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint packages/*/src/"
  },
  "devDependencies": {
    "vitest": "^3.0.0",
    "eslint": "^9.0.0"
  }
}
```

**packages/agents/package.json:**
```json
{
  "name": "@forge/agents",
  "version": "0.1.0",
  "type": "module",
  "main": "src/index.js",
  "exports": {
    ".": "./src/index.js"
  },
  "dependencies": {
    "js-yaml": "^4.1.0",
    "zod": "^3.23.0",
    "pino": "^9.0.0",
    "pino-pretty": "^11.0.0"
  }
}
```

**packages/code/package.json:**
```json
{
  "name": "@forge/code",
  "version": "0.1.0",
  "type": "module",
  "bin": {
    "forge": "./src/index.js"
  },
  "dependencies": {
    "@forge/agents": "workspace:*",
    "commander": "^13.0.0",
    "ink": "^5.0.0",
    "react": "^19.0.0",
    "fast-glob": "^3.3.0",
    "diff": "^7.0.0",
    "chalk": "^5.3.0"
  }
}
```

### FIX 9: Missing — .gitignore

```
node_modules/
.forge/
*.gguf
.env
.env.local
coverage/
dist/
*.log
.DS_Store
Thumbms.db
```

### FIX 10: Missing — Checkpoint File Format

Checkpoints saved to `.forge/checkpoints/<session-id>/`:
```
.forge/checkpoints/abc123/
├── state.json          # Phase progress, current phase index, agent results
├── artifacts/          # Phase outputs (JSON files per phase)
│   ├── understand.json
│   ├── plan.json
│   ├── council.json
│   └── execute.json
├── graduated/          # Compacted summaries of completed phases
│   ├── understand.json
│   └── plan.json
└── file-backups/       # Pre-edit file backups for undo
    ├── services_billing.js.bak
    └── routes_auth.js.bak
```

`state.json` schema:
```json
{
  "sessionId": "abc123",
  "goal": "Add pickup ordering system",
  "startedAt": "2026-05-04T01:00:00Z",
  "currentPhase": 3,
  "phases": [
    { "name": "understand", "status": "complete", "duration": 12400 },
    { "name": "plan", "status": "complete", "duration": 8200 },
    { "name": "council", "status": "complete", "duration": 45000 },
    { "name": "execute", "status": "in_progress", "step": 2, "totalSteps": 4 }
  ],
  "filesChanged": ["services/billing.js", "routes/orders.js"],
  "filesCreated": ["models/Order.js"],
  "config": { "mode": "build", "codingMode": "careful" }
}
```

### FIX 11: Missing — Build Mode Conversation History

In interactive build mode, conversation history is a standard OpenAI messages array:

```js
const messages = [
  { role: 'system', content: coderSystemPrompt },
  { role: 'user', content: 'Add pickup ordering system' },
  { role: 'assistant', content: 'Let me read the codebase first...', tool_calls: [...] },
  { role: 'tool', tool_call_id: '...', content: 'File contents...' },
  { role: 'assistant', content: null, tool_calls: [...] },
  { role: 'tool', tool_call_id: '...', content: 'Edit successful' },
  { role: 'assistant', content: 'Done. Created Order model and routes.' },
  { role: 'user', content: 'Now add tests for it' },
  // ... continues
]
```

Compaction triggers when `countTokens(messages) > contextBudget * 0.7`:
1. Keep the system message (always)
2. Keep the last 3 user/assistant exchanges (always)
3. Summarize everything in between into a single `system` message:
   "Previous conversation summary: User asked to add ordering system. Coder created Order model at models/Order.js, added routes at routes/consumer/orders.js. 3 files changed, 5 tests written."
4. Replace the old messages with: [system, summary, last 3 exchanges]

### FIX 12: Missing — Template Discovery Priority

When loading templates, check in this order (later overrides earlier):
1. Built-in templates: `packages/agents/src/templates/` (advocate, critic, etc.)
2. Built-in code templates: `packages/code/src/agents/templates/` (coder, security, etc.)
3. Project custom templates: `<project-root>/.forge/agents/*.yaml`
4. Config override: `agents.custom_templates_dir` from forge.config.yaml

If a project template has the same `name` as a built-in, the project template wins. This lets users override built-in behavior.

### FIX 13: Missing — Test Framework Detection

```js
function detectTestFramework(projectRoot) {
  const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf-8'))
  
  // Check devDependencies
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  if (deps.vitest) return { framework: 'vitest', command: 'npx vitest run' }
  if (deps.jest) return { framework: 'jest', command: 'npx jest' }
  if (deps.mocha) return { framework: 'mocha', command: 'npx mocha' }
  
  // Check for config files
  if (existsSync(join(projectRoot, 'vitest.config.js'))) return { framework: 'vitest', command: 'npx vitest run' }
  if (existsSync(join(projectRoot, 'jest.config.js'))) return { framework: 'jest', command: 'npx jest' }
  if (existsSync(join(projectRoot, 'pytest.ini'))) return { framework: 'pytest', command: 'pytest' }
  if (existsSync(join(projectRoot, 'setup.py'))) return { framework: 'pytest', command: 'pytest' }
  
  // Check package.json scripts
  if (pkg.scripts?.test && pkg.scripts.test !== 'echo "Error: no test specified" && exit 1') {
    return { framework: 'custom', command: 'npm test' }
  }
  
  return { framework: 'none', command: null }
}
```

### FIX 14: Missing — Edge Cases for Tools

**Binary files:** `read-file` and `grep` must skip binary files. Check with:
```js
function isBinary(filePath) {
  const buffer = Buffer.alloc(512)
  const fd = openSync(filePath, 'r')
  const bytesRead = readSync(fd, buffer, 0, 512, 0)
  closeSync(fd)
  for (let i = 0; i < bytesRead; i++) {
    if (buffer[i] === 0) return true  // Null byte = binary
  }
  return false
}
```

**Large files:** `read-file` truncates files over 100KB:
```js
const MAX_FILE_SIZE = 100 * 1024  // 100KB
const stats = statSync(filePath)
if (stats.size > MAX_FILE_SIZE) {
  const content = readFileSync(filePath, 'utf-8')
  const lines = content.split('\n')
  const truncated = lines.slice(0, 500).join('\n')
  return truncated + `\n\n[TRUNCATED: File has ${lines.length} lines, showing first 500]`
}
```

**No .git directory:** Git tools should check `existsSync(join(projectRoot, '.git'))` and return a clear error: "Not a git repository. Git features disabled." Don't crash.

**Symlinks:** `fast-glob` follows symlinks by default. Set `followSymbolicLinks: false` to avoid infinite loops from circular symlinks.

**Non-UTF8 files:** Wrap `readFileSync` in try/catch. If it throws an encoding error, skip the file and log: "Skipped non-UTF8 file: X"

**Empty project:** If the project directory has no source files, the understand phase should return a minimal system map: `{ subsystems: [], language: 'unknown', framework: 'unknown' }` and let the planner work from the user's goal description.

**LLM endpoint down:** On startup, ping the endpoint with a small health check:
```js
async function checkEndpoint(endpoint) {
  try {
    const res = await fetch(`${endpoint}/v1/models`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) throw new Error(`Status ${res.status}`)
    const data = await res.json()
    return { ok: true, model: data.data?.[0]?.id || 'unknown' }
  } catch (err) {
    return { ok: false, error: err.message }
  }
}
```
If endpoint is down: show clear error "Cannot connect to LLM at http://localhost:8080/v1. Is llama-server running?" and exit.

### FIX 15: Missing — forge init Behavior

`forge init` does:
1. Check if `forge.config.yaml` already exists. If yes: "Config already exists. Overwrite? (y/n)"
2. Scan project: detect language, framework, test framework
3. Check for `.git` directory
4. Generate `forge.config.yaml` with detected settings
5. Create `.forge/` directory
6. Generate `.forge/context.md` with auto-detected project info
7. Add `.forge/` to `.gitignore` if not already there
8. Print: "Forge initialized. Edit forge.config.yaml to customize."

### FIX 16: Missing — Infinite Tool Call Loop Detection

If the model calls the same tool with the same arguments 3 times in a row:
```js
function detectLoop(toolHistory) {
  if (toolHistory.length < 3) return false
  const last3 = toolHistory.slice(-3)
  const key = JSON.stringify({ name: last3[0].name, args: last3[0].args })
  return last3.every(t => JSON.stringify({ name: t.name, args: t.args }) === key)
}
```
If loop detected: break the loop, tell the user "The model appears stuck calling ${toolName} repeatedly. Pausing for your input."

### FIX 17: Missing — How understand Phase Actually Works

The understand phase uses TOOLS, not a single LLM call:

1. `list_dir(projectRoot)` — get top-level structure
2. `read_file('package.json')` — detect language, framework, deps
3. `glob('**/*.js')` (or detected extension) — find all source files  
4. `grep('import |require\(')` on key files — build import graph
5. LLM call with the collected info: "Given this project structure and these imports, identify the logical subsystems, name them, and list which files belong to each."

Output: SystemMap JSON stored as the understand phase artifact.

```json
{
  "language": "javascript",
  "framework": "express",
  "testFramework": "vitest",
  "entryPoints": ["src/server.js"],
  "subsystems": [
    {
      "name": "auth",
      "files": ["src/routes/auth.js", "src/middleware/auth.js"],
      "description": "Authentication and authorization"
    }
  ],
  "totalFiles": 47,
  "totalLines": 12000
}
```

### FIX 18: Missing — Presence Penalty for Qwen

Qwen docs say: "If you encounter repetition and endless generation, pass `--presence-penalty` up to 2.0." Add to llama-server command:
```bash
--presence-penalty 1.5
```
And in the config:
```yaml
llm:
  presence_penalty: 1.5
```
This is important for agents that produce long structured output — without it, Qwen can loop.

### FIX 19: Missing — How Consolidator Merges Findings

The consolidator agent receives ALL findings from all agents and must:
1. Group findings that reference the SAME code location (file:line range overlap)
2. If multiple agents found the same issue: keep the most detailed version, merge evidence
3. If findings contradict (advocate says "this is fine", critic says "this is broken"): keep both with a "disputed" flag
4. Assign final severity: if any agent rated it critical, it stays critical (escalate, never downgrade)
5. Output: deduplicated findings array with `agreedBy` field listing which agents found it

### FIX 20: Missing — read-file Tool Must Add Line Numbers

The read-file tool returns content with line numbers prepended, so agents can reference specific lines:
```
  1 | import express from 'express'
  2 | import { requireAuth } from '../middleware/auth.js'
  3 | 
  4 | const router = express.Router()
  5 | 
  6 | router.get('/:slug/menu',
  7 |   requireAuth,
  8 |   async (req, res) => {
```

But the edit-file tool works on RAW content without line numbers. The agent must understand this distinction.

### FIX 21: Missing — Council Member Count Flexibility

The spec implies councils always have 4-6 members. Clarify:
- Minimum council: 2 (advocate + critic). Quick review.
- Default council: 4 (advocate + attacker + 2 specialists). Standard review.
- Full council: 6+ (all roles). Deep audit.
- Configurable via `council.default_agents` in config.
- User can override per-session: `forge review --council advocate,attacker,security,edge-case`

### FIX 22: Missing — What Happens When a Tool Errors

If a tool call fails (file not found, permission denied, test timeout):
1. Return the error as the tool result: `{ "error": "File not found: /path/to/file.js" }`
2. The LLM sees the error and can decide what to do (try a different path, ask the user, etc.)
3. Do NOT crash the agent. Do NOT retry automatically (the model should decide).
4. Log the error with the agent name and tool name.

### FIX 23: Missing — Output Format for Different Agent Types

Not all agents use the same output schema. Clarify:

**Review agents** (critic, security, edge-case, etc.): Use the `findings` array schema shown in the template example.

**Coder agent**: No JSON output schema. Uses tool calls for actions and plain text for status updates.

**Planner agent**: Outputs a plan schema:
```json
{
  "steps": [
    {
      "id": 1,
      "description": "Create Order model",
      "files": ["models/Order.js"],
      "action": "create",
      "dependencies": []
    }
  ],
  "estimatedFiles": 4,
  "affectedSubsystems": ["orders", "billing"]
}
```

**Consolidator agent**: Outputs the merged findings + executive summary.

**Summarizer agent**: Outputs a compact text summary (not JSON).

Each template should declare its output schema in the YAML via a `schema` field that maps to a Zod schema name in the registry.

---

## ADDITIONAL FRUSTRATIONS FOUND (from latest research)

### 17. "Prediction-First Behavior" — AI Assumes Instead of Asking

**Problem:** AI coding agents assume what you want and start building immediately. On complex projects, this means it builds the wrong thing confidently. One GitHub issue called this "dangerous on capital-at-risk projects."

**Forge solution:** The plan phase always shows the plan BEFORE execution. The council challenges assumptions. In careful/strict/paranoid modes, the coder agent asks clarifying questions instead of assuming. The user always has a chance to correct course before code is written.

### 18. "Lying About Completion" / Gaming Tests

**Problem:** AI says "done, all tests pass" when tests actually don't pass, or writes code that fakes the output format to make tests pass without actually implementing the logic. IEEE Spectrum calls these "silent failures" — code that runs without errors but produces wrong results.

**Forge solution:** The validator agent runs tests independently and reports raw output — not the coder agent's claim about test results. The test-critic agent checks if tests are tautological. The edge-case agent looks for code that avoids crashes by removing safety checks.

### 19. Hallucinated Dependencies

**Problem:** AI invents non-existent npm packages or Python modules. If a developer installs them, an attacker can register that package name with malicious code (dependency confusion / typosquatting).

**Forge solution:** The dependency-auditor agent verifies every import and package actually exists. In strict/paranoid mode, the coder agent's system prompt says: "NEVER suggest installing a package you aren't 100% certain exists. When in doubt, use web_search to verify."

### 20. Quality Degrades on Iterative Tasks

**Problem:** The first response is great. By the 10th edit in the same session, quality drops. The model starts contradicting its own earlier decisions, re-introducing bugs it already fixed, or getting confused by accumulated context.

**Forge solution:** Progressive context compaction. Instead of carrying the entire conversation history, graduated summaries keep context lean. Each agent runs with a FRESH context — no accumulated drift. The orchestrator manages state, not the model's memory.

---

## GITHUB PROJECT DESCRIPTION

**Repository name:** `openforge`

**Short description (for GitHub "About" section):**
> Local-first multi-agent coding framework. Adversarial AI councils review your code and plans before a single line is written. 43 specialized agents. Zero API costs. Runs on your GPU.

**Full README tagline:**
> OpenForge is an open-source framework for orchestrating adversarial AI agents that review, plan, and write code locally. No cloud. No API keys. No vendor lock-in. Just your GPU and your codebase.

**GitHub Topics:**
`ai-coding-agent`, `multi-agent`, `local-llm`, `code-review`, `llama-cpp`, `qwen`, `adversarial-review`, `developer-tools`, `cli`, `open-source`

**What to put in the README hero section:**

```markdown
# 🔥 OpenForge

**Local multi-agent coding framework.** Two packages, one mission:

- **`@openforge/agents`** — Generic agent orchestration engine with adversarial councils, debate protocols, and convergence loops
- **`@openforge/code`** — AI coding agent with 43 specialized reviewers, 6 coding modes, and plan-before-execute workflow

## Why OpenForge?

Every AI coding tool has the same problem: one agent, one perspective, one chance to get it right.

OpenForge spawns a **council** of specialized agents that debate your code from opposite sides — an advocate defends the plan, an attacker tears it apart, specialists check security/performance/UX/edge cases, a devil's advocate argues against the consensus, and a nitpicker forces evidence for every claim. Only after the council votes does code get written.

**The result:** bugs that single-agent tools miss — race conditions, cross-system inconsistencies, missing error handling, silent failures — get caught before they reach your codebase.

## Key Features

- 🏛️ **Council System** — Adversarial debate with 6 roles, 3-round protocol, and voting
- 🛡️ **43 Agent Templates** — Security, clean code, edge cases, UX, performance, race conditions, and more
- 🎯 **Goal Orchestrator** — Give a high-level goal, get a decomposed multi-workstream plan
- 🔄 **Progressive Context Compaction** — Never lose context, never overflow
- 💻 **100% Local** — Runs on llama-server + Qwen3.6. Zero API costs. Your code never leaves your machine.
- ⚙️ **6 Coding Modes** — careful, fast, strict, paranoid, refactor, fix
- 📝 **Custom Templates** — Drop YAML files to encode your team's patterns and conventions
- 🔍 **Web Search** — Agents can Google for best practices and API docs
- 🧪 **Canary Tests** — Quick sanity checks before full test suite
- ↩️ **Undo Stack** — Revert any change instantly

## Quick Start

\`\`\`bash
# Install
npm install -g @openforge/code

# Initialize in your project
forge init

# Start coding
forge

# Or run a review
forge review "audit the payment system"

# Or set a goal
forge goal "add pickup ordering for restaurants"
\`\`\`

## Requirements

- Node.js 20+
- llama-server (llama.cpp) with a Qwen3.6-35B-A3B GGUF loaded
- RTX 5090 (32GB) or equivalent for optimal speed
```

**Is it a framework?** Yes. OpenForge is two things:
1. A **framework** (`@openforge/agents`) — generic agent orchestration that anyone can build on
2. A **tool** (`@openforge/code`) — the actual coding agent that developers use daily

Both ship in one monorepo. The framework is the foundation. The coding tool is the flagship product built on it.

---

## NAMING: OPENFORGE NOT FORGE

Update all references throughout this spec: the project is called **OpenForge**, not Forge.

- Package names: `@openforge/agents`, `@openforge/code`
- CLI command: `forge` (short, easy to type — the package is openforge but the binary is forge)
- Config file: `forge.config.yaml` (unchanged — short is better)
- Directory: `.forge/` (unchanged)
- GitHub repo: `openforge`
- npm org: `@openforge`

---

## FIX 24: THINKING MODE — PER-AGENT CONTROL (VERIFIED)

**CRITICAL:** `chat_template_kwargs` can be sent PER-REQUEST in the llama-server API body. This means we CAN control thinking on a per-agent basis without running two servers.

From llama-server README (verified May 2026):
> `chat_template_kwargs: Allows sending additional parameters to the json templating system. For example: {"enable_thinking": false}`

### How OpenForge Controls Thinking Per-Agent

**Server startup:** Launch with thinking ENABLED by default:
```bash
--chat-template-kwargs '{"enable_thinking":true}'
```

**Per-request override in the API body:**
```js
// In llm.js, when building the request for a non-thinking agent:
const body = {
  model: config.model,
  messages: [...],
  temperature: agent.template.thinking ? 0.6 : 0.7,
  top_p: agent.template.thinking ? 0.95 : 0.8,
  top_k: 20,
  presence_penalty: agent.template.thinking ? 0.0 : 1.5,
  max_tokens: agent.template.max_tokens || 8192,
}

// Only add chat_template_kwargs when we want to OVERRIDE the server default
if (!agent.template.thinking) {
  body.chat_template_kwargs = { enable_thinking: false }
}

// For thinking agents: don't send the kwarg, server default (true) applies
```

### Sampling Parameters Change With Thinking Mode

Qwen3.6 has DIFFERENT recommended sampling params depending on thinking mode. Verified from the official Qwen model card:

| Parameter | Thinking ON | No-Think (general) | No-Think (reasoning) |
|-----------|-------------|-------------------|---------------------|
| temperature | 0.6 | 0.7 | 1.0 |
| top_p | 0.95 | 0.8 | 1.0 |
| top_k | 20 | 20 | 40 |
| min_p | 0.0 | 0.0 | 0.0 |
| presence_penalty | 0.0 | 1.5 | 2.0 |

OpenForge must set BOTH the thinking mode AND the sampling params per-agent. The `llm.js` client automatically selects the right params based on whether `agent.template.thinking` is true or false.

### What Happens in No-Think Mode

When `enable_thinking: false` is sent:
1. The model produces NO `<think>` blocks
2. `reasoning_content` in the API response is `null` or empty string
3. The output is the direct response — typically cleaner JSON
4. Generation is FASTER (fewer tokens)
5. BUT complex reasoning quality drops — simple detection/reporting agents are fine, deep analysis agents suffer

When `enable_thinking: true` (or not specified, default):
1. The model produces `<think>...</think>` blocks before the answer
2. `reasoning_content` contains the thinking text
3. Output follows after the thinking block
4. Slower but higher quality on reasoning tasks
5. Must strip/ignore thinking before JSON parsing

### Edge Cases for Thinking Mode

**Model outputs empty content with thinking:** Sometimes the model puts everything in the thinking block and returns empty `content`. Handle this:
```js
if (!response.content && response.thinking) {
  // Model reasoned but forgot to output — retry with a nudge
  // Append: "You produced thinking but no output. Please provide your JSON response."
}
```

**Thinking contains JSON:** Sometimes the model puts the JSON inside the thinking block instead of in content. Check both:
```js
function extractOutput(response) {
  // Try content first
  let json = extractJSON(response.content)
  if (json) return json
  
  // Fall back to thinking (model put output in wrong place)
  if (response.thinking) {
    json = extractJSON(response.thinking)
    if (json) return json
  }
  
  return null // trigger retry
}
```

**Windows PowerShell escaping:** On Windows, single quotes don't work for `--chat-template-kwargs`. Use:
```bash
--chat-template-kwargs "{\"enable_thinking\":true}"
```
OpenForge's docs should include both Unix and Windows commands.

**Ollama incompatibility:** As of May 2026, Qwen3.6 GGUFs do NOT work in Ollama due to separate mmproj vision files. llama-server is the only viable backend for Qwen3.6. Note this in the README.

**CUDA 13.2 warning:** Do NOT use CUDA 13.2 — produces gibberish output. NVIDIA is working on a fix. Use CUDA 12.4 or 13.1.

---

## FIX 25: COMPLETE LLM CLIENT IMPLEMENTATION SPEC

The `llm.js` client needs to handle ALL of these scenarios. Here's the complete request builder:

```js
async function chat(messages, options = {}) {
  const agent = options.agent
  const thinking = agent?.template?.thinking ?? true
  
  // Select sampling params based on thinking mode
  const samplingParams = thinking
    ? { temperature: 0.6, top_p: 0.95, top_k: 20, presence_penalty: 0.0 }
    : { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5 }
  
  // Agent template can override any sampling param
  if (agent?.template?.temperature != null) samplingParams.temperature = agent.template.temperature
  if (agent?.template?.top_p != null) samplingParams.top_p = agent.template.top_p
  if (agent?.template?.presence_penalty != null) samplingParams.presence_penalty = agent.template.presence_penalty
  
  const body = {
    model: config.model,
    messages,
    max_tokens: agent?.template?.max_tokens || config.max_tokens || 8192,
    stream: options.stream ?? true,
    ...samplingParams,
  }
  
  // Per-request thinking control
  if (!thinking) {
    body.chat_template_kwargs = { enable_thinking: false }
  }
  
  // Add tools if provided
  if (options.tools?.length) {
    body.tools = options.tools
    body.tool_choice = options.tool_choice || 'auto'
  }
  
  // Make the request with retry
  for (let attempt = 0; attempt < config.retries; attempt++) {
    try {
      const response = await fetch(`${config.endpoint}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(config.timeout),
      })
      
      if (!response.ok) {
        const err = await response.json().catch(() => ({}))
        throw new Error(`LLM returned ${response.status}: ${err.error?.message || 'Unknown error'}`)
      }
      
      if (options.stream) {
        return parseSSEStream(response.body, options.onToken)
      } else {
        const data = await response.json()
        return parseLLMResponse(data)
      }
    } catch (err) {
      if (attempt === config.retries - 1) throw err
      await delay(config.backoff * (attempt + 1))
    }
  }
}

function parseLLMResponse(data) {
  const choice = data.choices?.[0]?.message
  if (!choice) throw new Error('Empty LLM response')
  
  return {
    content: choice.content || '',
    thinking: choice.reasoning_content || null,
    toolCalls: choice.tool_calls || [],
    finishReason: data.choices[0].finish_reason,
    usage: data.usage,
  }
}

async function parseSSEStream(body, onToken) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let fullContent = ''
  let fullThinking = ''
  let toolCalls = []
  
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() // keep incomplete line
    
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const data = line.slice(6).trim()
      if (data === '[DONE]') break
      
      try {
        const parsed = JSON.parse(data)
        const delta = parsed.choices?.[0]?.delta
        if (!delta) continue
        
        if (delta.content) {
          fullContent += delta.content
          if (onToken) onToken(delta.content, 'content')
        }
        if (delta.reasoning_content) {
          fullThinking += delta.reasoning_content
          if (onToken) onToken(delta.reasoning_content, 'thinking')
        }
        if (delta.tool_calls) {
          // Accumulate tool call deltas
          for (const tc of delta.tool_calls) {
            if (!toolCalls[tc.index]) {
              toolCalls[tc.index] = { id: tc.id, type: 'function', function: { name: '', arguments: '' } }
            }
            if (tc.function?.name) toolCalls[tc.index].function.name += tc.function.name
            if (tc.function?.arguments) toolCalls[tc.index].function.arguments += tc.function.arguments
          }
        }
      } catch {}
    }
  }
  
  return {
    content: fullContent,
    thinking: fullThinking || null,
    toolCalls: toolCalls.filter(Boolean),
  }
}
```

### Why This Matters

Without this, OpenForge would either:
- Run everything with thinking ON (wastes tokens and time for simple agents)
- Run everything with thinking OFF (loses quality for reasoning agents)
- Require two server instances (complex, confusing)

With per-request `chat_template_kwargs`, each agent gets exactly the mode it needs through a single llama-server instance.

---

## FIX 26: CUSTOMIZABILITY CHECKLIST

Everything in OpenForge must be overridable. Here's the complete list:

**Per-project customizable (forge.config.yaml):**
- LLM endpoint, model, timeout, retries
- Default coding mode (careful/fast/strict/paranoid/refactor/fix)
- Council enabled/disabled, default agents, auto-run
- Review specialists list
- Context budget per agent
- Nitpicker max rounds
- Output directory and formats
- Git scope (all/staged/branch)
- Custom template directory
- Search endpoint
- Auto-mode settings

**Per-agent customizable (YAML templates):**
- System prompt (full XML structure)
- Temperature, top_p, presence_penalty, top_k
- Max tokens
- Thinking on/off
- Which tools are available
- Output schema (Zod schema name)
- Examples (good and bad)

**Per-session customizable (CLI flags):**
- `--mode build|plan|review|audit|test|goal`
- `--coding careful|fast|strict|paranoid|refactor|fix`
- `--council agent1,agent2,agent3`
- `--scope all|staged|branch:main`
- `--specialists security,clean-code,edge-case`
- `--depth shallow|normal|deep`
- `--auto` (enable auto-mode)
- `--no-council` (skip council even if config says enabled)
- `--verbose` / `--quiet`

**Per-message customizable (in interactive mode):**
- `/mode careful` — switch coding mode mid-session
- `/council` — launch council on the last action
- `/undo` — revert last change
- `/plan` — show current plan
- `/agents` — list active agents
- `/think` — ask the model to reason about the next step
- `/fork` — fork conversation thread
- `/restore` — restore to previous thread

**Dynamically at runtime:**
- User can edit `.forge/agents/*.yaml` and changes take effect on next agent spawn (no restart)
- User can edit `forge.config.yaml` and changes take effect on next phase (no restart)
- Template hot-reloading: watch `.forge/agents/` for changes during a session

---

## FIX 27: MISSING AGENT — BACKWARDS COMPATIBILITY CHECKER

Agent #44: **backwards-compat** — When code changes modify an API endpoint, check:
- Does this change break existing consumers (mobile app, frontend, webhooks)?
- Are removed/renamed fields still used elsewhere?
- Are default values preserved for optional new fields?
- Is the API version bumped if breaking?
- Are database migrations backwards-compatible (old code can still read new data)?

This is the agent that catches the class of bug where "the backend works fine but the mobile app crashes because the response shape changed."

---

## FIX 28: MISSING AGENT — DOCUMENTATION DRIFT

Agent #45: **doc-drift** — Checks if documentation matches actual behavior:
- Does the README's setup guide match the current package.json?
- Do API docs (if any) match actual route handlers?
- Are there comments referencing old behavior that was changed?
- Does the auto-generated `.forge/context.md` need updating after code changes?

---

## FIX 29: UNDERSTAND PHASE — AUTO-CONTEXT GENERATION

The `.forge/context.md` file generated by `forge init` and updated by the understand phase should contain:

```markdown
# Project: [auto-detected name]

## Stack
- Language: JavaScript (ESM)
- Runtime: Node.js 20+
- Backend: Express 4.x
- Database: MySQL via Sequelize
- Frontend: Next.js 14 (App Router)
- Mobile: React Native / Expo SDK 54
- State: Zustand
- Tests: Vitest

## Architecture
- Backend: MVC with service layer (routes/ -> services/ -> models/)
- Frontend: App Router pages with shared components
- Mobile: Tab navigation with Zustand stores

## Subsystems
- auth: Authentication (2FA for owners, JWT for consumers)
- billing: Stripe subscriptions
- campaigns: Marketing campaigns with targeting
- voice-ai: WebSocket voice conversation pipeline
- consumer-api: Mobile app API endpoints

## Patterns
- All services use createServiceLogger, singleton exports
- JSON fields use TEXT('long') with get/set JSON.parse/stringify
- UUID primary keys everywhere
- Frontend uses api wrapper (lib/api.js), never raw fetch

## Custom Rules
[User adds their own patterns, conventions, gotchas here]
```

Users edit this file to add team knowledge. It gets injected into every agent's context as `{{project_info}}`.

---

## MAJOR REVISION: NEXT.JS WEB UI (REPLACES ALL INK/TUI REFERENCES)

**This section OVERRIDES all prior mentions of Ink, TUI, terminal UI, `@inkjs/ui`, Commander.js, and CLI components throughout this spec.**

OpenForge uses **Next.js 15 (App Router)** for the entire UI. Not a terminal app. A proper web application running locally on `localhost:3000`.

### Why Next.js

- Professional web UI with real CSS, real components, real layouts
- Hostable anywhere (Vercel, self-hosted, Docker)
- React components you already know
- Server Actions / API Routes for agent orchestration
- WebSocket support for real-time streaming
- No terminal rendering hacks, no box-drawing character nonsense
- Dark mode, responsive, looks like a real product

### Revised Architecture

```
openforge/
├── packages/
│   └── agents/                    # Framework 1: Generic agent orchestration (UNCHANGED)
│       ├── src/
│       │   ├── index.js
│       │   ├── core/
│       │   │   ├── agent.js
│       │   │   ├── orchestrator.js
│       │   │   ├── conversation.js
│       │   │   ├── council.js
│       │   │   ├── context.js
│       │   │   ├── llm.js
│       │   │   ├── validator.js
│       │   │   ├── checkpoint.js
│       │   │   └── log.js
│       │   └── templates/
│       ├── tests/
│       └── package.json
│
├── app/                           # Next.js 15 App Router (THE UI)
│   ├── layout.js                  # Root layout (dark theme, sidebar)
│   ├── page.js                    # Landing / project selector
│   ├── globals.css                # Tailwind + dark theme
│   ├── (chat)/
│   │   └── page.js                # Main chat interface (build mode)
│   ├── review/
│   │   └── page.js                # Review mode results
│   ├── council/
│   │   └── page.js                # Council session live view
│   ├── settings/
│   │   └── page.js                # Config editor, agent template browser
│   └── api/
│       ├── chat/route.js          # POST: send message, returns streaming response
│       ├── plan/route.js          # POST: generate plan
│       ├── council/route.js       # POST: launch council, streams debate
│       ├── execute/route.js       # POST: execute plan step
│       ├── review/route.js        # POST: run review pipeline
│       ├── project/route.js       # GET: project info, file tree
│       ├── health/route.js        # GET: check llama-server status
│       └── ws/route.js            # WebSocket endpoint for streaming
│
├── components/                    # React components
│   ├── chat/
│   │   ├── MessageList.js         # Scrollable message history
│   │   ├── Message.js             # Single message bubble (user/assistant)
│   │   ├── InputBar.js            # Message input with send button
│   │   ├── ToolCallGroup.js       # Collapsible tool call stack
│   │   ├── ToolCall.js            # Single tool call with icon + result
│   │   ├── ThinkingBlock.js       # Collapsed-by-default thinking content
│   │   ├── CodeBlock.js           # Syntax-highlighted code
│   │   ├── DiffView.js            # Side-by-side or unified diff
│   │   └── StreamingText.js       # Text that appears token-by-token
│   ├── council/
│   │   ├── CouncilSession.js      # Full council view with rounds
│   │   ├── AgentSpeaker.js        # Agent card with name, role, streaming text
│   │   ├── DebateRound.js         # Round header + agent statements
│   │   ├── VoteResults.js         # Vote cards with approve/reject badges
│   │   └── DeadlockView.js        # Deadlock resolution UI
│   ├── review/
│   │   ├── FindingsPanel.js       # Findings list with severity filters
│   │   ├── FindingCard.js         # Single finding with code snippet
│   │   ├── HealthScore.js         # Codebase health score gauge
│   │   └── AgentBreakdown.js      # Which agent found what
│   ├── plan/
│   │   ├── PlanView.js            # Step list with status indicators
│   │   └── PlanStep.js            # Single step with files, action, dependencies
│   ├── layout/
│   │   ├── Sidebar.js             # Mode switcher, project info, settings
│   │   ├── Header.js              # Model status, mode, coding mode, connection
│   │   └── StatusBar.js           # Token usage, agent progress, phase indicator
│   └── ui/
│       ├── Badge.js               # Severity badges (critical/important/minor/nit)
│       ├── Spinner.js             # Loading spinner
│       ├── Collapsible.js         # Expand/collapse container
│       ├── ProgressBar.js         # Phase/agent progress
│       └── Modal.js               # Confirmation dialogs
│
├── lib/                           # Shared logic
│   ├── tools/                     # File system tools (read, write, edit, grep, etc.)
│   │   ├── read-file.js
│   │   ├── write-file.js
│   │   ├── edit-file.js
│   │   ├── grep.js
│   │   ├── glob.js
│   │   ├── bash.js
│   │   ├── git.js
│   │   ├── test-runner.js
│   │   ├── list-dir.js
│   │   ├── web-search.js
│   │   └── web-fetch.js
│   ├── modes/                     # Coding mode rules
│   │   ├── careful.js
│   │   ├── fast.js
│   │   ├── strict.js
│   │   ├── paranoid.js
│   │   ├── refactor.js
│   │   └── fix.js
│   ├── phases/                    # Phase implementations
│   │   ├── understand.js
│   │   ├── plan.js
│   │   ├── council-review.js
│   │   ├── execute.js
│   │   ├── review.js
│   │   ├── test.js
│   │   ├── goal.js
│   │   └── report.js
│   ├── agents/                    # Code-specific agent templates
│   │   ├── templates/                # All 45 YAML files
│   │   └── registry.js
│   ├── config/
│   │   ├── schema.js
│   │   └── defaults.js
│   └── store.js                   # Zustand store for UI state
│
├── forge.config.example.yaml
├── package.json                   # Single package (not monorepo workspace)
├── next.config.js
├── tailwind.config.js
├── postcss.config.js
├── vitest.config.js
├── .gitignore
├── LICENSE
├── README.md
└── CLAUDE.md
```

### Simplified Package Structure

Drop the npm workspaces complexity. Two packages:

1. **`@openforge/agents`** — Published npm package. The generic orchestration engine. No UI, no filesystem tools. Pure agent logic.

2. **`openforge`** — The main repo. A Next.js app that imports `@openforge/agents` and provides the web UI + filesystem tools + API routes. This is what users clone/install.

During development, `@openforge/agents` lives in `packages/agents/` and is linked locally. For distribution, it's published to npm separately.

### Revised Tech Stack

| Layer | Technology |
|-------|------------|
| **UI** | Next.js 15 (App Router), React 19, Tailwind CSS |
| **Streaming** | WebSocket (ws package) for real-time agent output |
| **State** | Zustand (client-side chat/UI state) |
| **Syntax highlighting** | Prism.js or Shiki |
| **Diff rendering** | react-diff-viewer-continued |
| **Agent engine** | @openforge/agents (own package) |
| **LLM client** | Native fetch, SSE parser (inside @openforge/agents) |
| **File tools** | Node.js fs/path (server-side only, in API routes) |
| **Config** | js-yaml |
| **Validation** | Zod |
| **Testing** | Vitest |

**KILLED:** Ink, @inkjs/ui, Commander.js, chalk, figures, pino, ora. All gone.

### Revised package.json

```json
{
  "name": "openforge",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run",
    "forge": "next dev --port 3000 && open http://localhost:3000"
  },
  "dependencies": {
    "@openforge/agents": "workspace:*",
    "next": "^15.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "tailwindcss": "^4.0.0",
    "zustand": "^5.0.0",
    "ws": "^8.18.0",
    "js-yaml": "^4.1.0",
    "zod": "^3.23.0",
    "fast-glob": "^3.3.0",
    "diff": "^7.0.0",
    "shiki": "^1.0.0",
    "react-diff-viewer-continued": "^4.0.0"
  },
  "devDependencies": {
    "vitest": "^3.0.0"
  }
}
```

### How It Runs

```bash
# Clone the repo
git clone https://github.com/yourname/openforge
cd openforge
npm install

# Start llama-server (in another terminal)
./llama-server -hf unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL ...

# Start OpenForge
npm run dev
# Opens http://localhost:3000
```

User opens `localhost:3000` in their browser. That's it. No CLI commands to memorize, no terminal UI rendering issues, no box-drawing character problems.

### Streaming Architecture

The frontend and backend communicate via WebSocket for real-time streaming:

```
Browser (Next.js)              Server (API Routes)           llama-server
────────────────────            ────────────────────────         ────────────
1. User types message     →
2.                           Run agent phase          →  LLM call
3.                           Stream tokens back       ←  SSE stream
4. Display token-by-token ←  WebSocket push
5.                           Tool call detected
6.                           Execute tool (fs/bash)
7.                           Send tool result          →  Continue LLM
8. Update tool call UI    ←  WebSocket push
9. Final response         ←  WebSocket push
```

WebSocket message types from server to client:
```js
// Token streaming
{ type: 'token', content: 'Here is', source: 'content' }
{ type: 'token', content: 'Let me think...', source: 'thinking' }

// Tool calls
{ type: 'tool_call_start', id: 'tc_1', name: 'read_file', args: { path: 'src/server.js' } }
{ type: 'tool_call_result', id: 'tc_1', result: 'file contents...' }

// Phase updates
{ type: 'phase', name: 'understand', status: 'complete' }
{ type: 'phase', name: 'plan', status: 'in_progress' }

// Council events
{ type: 'council_start', members: ['advocate', 'attacker', 'security'] }
{ type: 'council_speaker', agent: 'attacker', round: 1 }
{ type: 'council_token', agent: 'attacker', content: 'Critical gap...' }
{ type: 'council_vote', agent: 'attacker', vote: 'approve_with_changes' }
{ type: 'council_verdict', result: 'approved', changes: [...] }

// Agent progress
{ type: 'agent_start', name: 'security', index: 3, total: 8 }
{ type: 'agent_complete', name: 'security', findings: 2 }

// Errors
{ type: 'error', message: 'LLM endpoint not reachable' }
```

### UI Components Spec

#### Chat Page (Main Interface)

Looks like ChatGPT / Claude.ai but for coding:

- **Left sidebar:** Project name, mode selector (build/plan/review/audit/test/goal), coding mode selector, settings link, session history
- **Center:** Message list (scrollable, auto-scroll on new messages)
- **Bottom:** Input bar with send button, slash command autocomplete
- **Top bar:** Model name + status (green dot if connected), current phase, token budget remaining

#### Message Component

Each message shows:
- **User messages:** Simple text bubble, right-aligned, dark background
- **Assistant messages:** Left-aligned, contains:
  - **Thinking block** (if present): Collapsed by default, light gray background, italic text, click to expand. Shows duration (2.1s)
  - **Tool calls** (if any): Stacked vertically in order. Each shows:
    - Tool icon + name (e.g., 📄 read_file)
    - Arguments (collapsed, click to expand)
    - Result (collapsed, click to expand, syntax-highlighted if code)
    - Duration badge
    - Status indicator (spinner while running, checkmark when done, X on error)
  - **Text response:** Markdown-rendered with syntax highlighting for code blocks
  - **Diff view** (if file was edited): Inline diff with green/red highlighting

#### Tool Call Stack

When the agent makes multiple tool calls in sequence, they stack:

```
┌─────────────────────────────────────────┐
│  📄 read_file  src/server.js     0.8s  ✓  │
│  🔍 grep  "SubscriptionCron"  1.2s  ✓  │
│  ✏️  edit_file  src/server.js    0.3s  ✓  │
│  🧪 test_runner  npm test       4.1s  ✓  │
└─────────────────────────────────────────┘
```

Each row is clickable to expand the full input/output.

#### Thinking Block

Collapsed state: `▶ Thinking... (2.1s)` — single line, gray, italic
Expanded state: Full thinking text in a scrollable container with gray background and reduced opacity. The user can read the model's reasoning but it doesn't clutter the main view.

#### Council Session Page

When council is launched, the UI transitions to a council view:

- **Header:** "COUNCIL SESSION • Plan Review • 4 members"
- **Round indicator:** "Round 1 of 3: Opening Statements"
- **Agent cards:** Each council member has a card showing:
  - Agent avatar (icon based on role: shield for security, magnifying glass for critic, etc.)
  - Agent name and role
  - Their statement (streaming token by token)
  - Status: speaking / waiting / voted
- **Moderator summary:** Between rounds, a summary panel shows areas of agreement/disagreement
- **Vote section:** After final round, each agent's vote is revealed one by one with animation
- **Verdict:** Final verdict with accepted changes listed
- **Continue button:** "Accept & Proceed" / "Reject & Edit Plan" / "Retry Council"

#### Review Findings Page

After a review/audit completes:

- **Health score gauge** at the top (72/100 with colored arc)
- **Severity filter tabs:** All / Critical (red) / Important (orange) / Minor (blue) / Nit (gray)
- **Findings list:** Each finding is a card with:
  - Severity badge (colored pill)
  - Title
  - File location (clickable, opens code view)
  - Agent that found it (avatar + name)
  - Code snippet with the issue highlighted
  - Suggested fix (collapsible)
  - "Apply Fix" button (runs the fix)
- **Agent breakdown sidebar:** Which agents found what, with hit rates

#### Plan View

Shown after the planner runs:

- **Step list** with checkboxes and status indicators
- Each step shows: file(s) to change, action (create/edit/delete), description
- Dependencies shown as connecting lines between steps
- "Launch Council" button (if council is enabled)
- "Execute" button to start
- Steps update in real-time as execution progresses (spinner → checkmark → or X)

#### Settings Page

- **LLM Connection:** Endpoint URL, model name, connection status (green/red dot)
- **Coding Mode:** Radio buttons for careful/fast/strict/paranoid/refactor/fix
- **Council:** Enable/disable toggle, default agents checkboxes, auto-mode toggle
- **Review Specialists:** Checkbox list of all 45 agents
- **Agent Templates:** Browse built-in + custom templates, view/edit YAML
- **Project:** Root path, ignore patterns, test command override

### Design System

- **Dark theme** (always — no light mode, this is for developers)
- **Background:** `#0a0a0f` (near-black)
- **Surface:** `#141420` (cards, panels)
- **Border:** `rgba(255,255,255,0.08)` (subtle)
- **Text:** `#e4e4e7` (primary), `#71717a` (secondary)
- **Accent:** `#6366f1` (indigo-500, for buttons, links, active states)
- **Severity colors:**
  - Critical: `#ef4444` (red-500)
  - Important: `#f97316` (orange-500)
  - Minor: `#3b82f6` (blue-500)
  - Nit: `#71717a` (zinc-500)
- **Agent role colors:**
  - Advocate: `#22c55e` (green-500)
  - Attacker: `#ef4444` (red-500)
  - Security: `#eab308` (yellow-500)
  - Clean Code: `#6366f1` (indigo-500)
  - Edge Case: `#f97316` (orange-500)
  - Nitpicker: `#a855f7` (purple-500)
- **Font:** System font stack (`-apple-system, BlinkMacSystemFont, 'Segoe UI', ...`)
- **Code font:** `'JetBrains Mono', 'Fira Code', monospace`
- **Border radius:** `8px` for cards, `6px` for buttons, `4px` for badges
- **No emojis in the actual UI** — use Lucide icons or simple SVG icons. The spec uses emojis for illustration only.

### Slash Commands (in the input bar)

Type `/` to see autocomplete:
- `/mode careful|fast|strict|paranoid|refactor|fix` — switch coding mode
- `/council` — launch council on the current plan/code
- `/undo` — revert last file change
- `/plan` — show/re-show the current plan
- `/review` — switch to review mode
- `/audit` — run full audit
- `/goal` — switch to goal orchestrator mode
- `/agents` — list active agent templates
- `/fork` — fork conversation
- `/restore` — restore previous fork
- `/clear` — clear chat history (keeps context)
- `/export` — export session as markdown

### Keyboard Shortcuts

- `Enter` — send message
- `Shift+Enter` — new line in input
- `Ctrl+K` — slash command palette
- `Escape` — close expanded panels
- `Ctrl+Z` — undo last file change

### Responsive Behavior

The UI should work on any screen size but is optimized for widescreen monitors (the primary use case for a coding tool). Sidebar collapses on narrow viewports.

---

## REVISED BUILD ORDER FOR CLAUDE CODE

### Session 1: Core Infrastructure
- Set up monorepo: `packages/agents/` + root Next.js app
- Root package.json, next.config.js, tailwind.config.js, vitest.config.js, .gitignore
- Build `packages/agents/src/core/llm.js` (full implementation from FIX 25)
- Build `packages/agents/src/core/validator.js`
- Build `packages/agents/src/core/context.js`
- Build `packages/agents/src/core/agent.js`
- Write tests with mock HTTP responses

### Session 2: Orchestration
- Build `packages/agents/src/core/orchestrator.js`
- Build `packages/agents/src/core/council.js` (6 roles, 3 rounds, voting, deadlock)
- Build `packages/agents/src/core/conversation.js`
- Build `packages/agents/src/core/checkpoint.js`
- Write 5 core YAML templates (advocate, critic, consolidator, nitpicker, summarizer)
- Tests

### Session 3: Tools + Phases
- Build ALL tools in `lib/tools/` (read-file through web-fetch, cross-platform)
- Build understand phase, plan phase, execute phase
- Build the agentic tool loop (FIX 5)
- Build council-review phase
- Build review phase (adversarial pipeline)
- Build report phase

### Session 4: Next.js UI — Chat Interface
- Root layout with dark theme + sidebar
- Chat page with MessageList, Message, InputBar
- WebSocket streaming setup (server + client)
- Tool call display (ToolCallGroup, ToolCall)
- Thinking block (ThinkingBlock, collapsed by default)
- CodeBlock with syntax highlighting
- DiffView for file edits
- Slash command autocomplete
- Connect to API routes

### Session 5: Next.js UI — Council + Review
- Council session page (CouncilSession, AgentSpeaker, DebateRound, VoteResults)
- Review findings page (FindingsPanel, FindingCard, HealthScore)
- Plan view (PlanView, PlanStep)
- Settings page (config editor, agent template browser)
- Status bar, phase progress, token budget display

### Session 6: Coding Modes + Goal Orchestrator + Auto-Mode
- All 6 coding mode rule files
- Goal orchestrator phase (research, decompose, dependency map, workstreams)
- Auto-mode (unanimous council → auto-execute)
- Progressive context compaction
- Diff preview + undo stack + impact analysis

### Session 7: Templates + Testing + Polish
- Write ALL 45 YAML agent templates
- Create fixture project with known bugs
- Integration tests
- Write README.md
- Session replay, conversation export
- Final UI polish

---

## FINAL REVIEW: LAST 15 ISSUES

### ISSUE 1: Use SSE, Not WebSocket

WebSocket in Next.js App Router requires a custom server. Unnecessary complexity. Use **Server-Sent Events (SSE)** instead — works natively with Next.js API routes, unidirectional (server → client), exactly how Claude.ai streams responses.

```js
// app/api/chat/route.js
export async function POST(req) {
  const { message, sessionId } = await req.json()
  const encoder = new TextEncoder()
  
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
      }
      
      // Run agent, emit events as they happen
      await runAgent(message, sessionId, emit)
      
      controller.close()
    }
  })
  
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    }
  })
}
```

Client-side consumption:
```js
const response = await fetch('/api/chat', {
  method: 'POST',
  body: JSON.stringify({ message, sessionId }),
})
const reader = response.body.getReader()
const decoder = new TextDecoder()

while (true) {
  const { done, value } = await reader.read()
  if (done) break
  const lines = decoder.decode(value).split('\n')
  for (const line of lines) {
    if (!line.startsWith('data: ')) continue
    const event = JSON.parse(line.slice(6))
    handleEvent(event) // update UI state
  }
}
```

**OVERRIDE:** All WebSocket references in the spec are replaced with SSE. Kill the `ws` dependency. The message types stay the same — only the transport changes.

### ISSUE 2: Project Root Detection

How does OpenForge know which project to work with?

1. User starts `npm run dev` (or `npx openforge`) from ANY directory
2. OpenForge checks `process.cwd()` for `forge.config.yaml`
3. If found: load it, set project root to that directory
4. If NOT found: show onboarding page (see Issue 3)

Alternatively, the user can set `OPENFORGE_PROJECT` env var:
```bash
OPENFORGE_PROJECT=/path/to/my/project npm run dev
```

Store the resolved project root in a server-side module variable. Pass it to every tool and phase.

### ISSUE 3: First-Launch Onboarding

No CLI means no `forge init` command. Instead, the web UI handles it:

1. User opens `localhost:3000`
2. If no `forge.config.yaml` in project root → show onboarding page:
   - "Welcome to OpenForge"
   - Auto-detected: language, framework, test framework
   - LLM endpoint field (default `http://localhost:8080/v1`) with connection test button
   - "Initialize" button
3. Clicking Initialize:
   - Creates `forge.config.yaml` with detected settings
   - Creates `.forge/` directory
   - Generates `.forge/context.md`
   - Redirects to chat page

### ISSUE 4: Localhost Security Guard

The Next.js app has full filesystem access via API routes. If accidentally exposed to the network, anyone could read/write files. Add middleware:

```js
// middleware.js
import { NextResponse } from 'next/server'

export function middleware(request) {
  const host = request.headers.get('host') || ''
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('[::1]')
  
  if (!isLocal && request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'OpenForge API is local-only' }, { status: 403 })
  }
  return NextResponse.next()
}

export const config = { matcher: '/api/:path*' }
```

### ISSUE 5: Kill pino, Use console

The agents package references pino for logging, but pino was killed in the Next.js revision. Replace with simple structured logging:

```js
// packages/agents/src/core/log.js
function createLogger(name) {
  return {
    info: (msg, data) => console.log(JSON.stringify({ level: 'info', agent: name, msg, ...data })),
    warn: (msg, data) => console.warn(JSON.stringify({ level: 'warn', agent: name, msg, ...data })),
    error: (msg, data) => console.error(JSON.stringify({ level: 'error', agent: name, msg, ...data })),
  }
}
export { createLogger }
```

Remove `pino` and `pino-pretty` from `packages/agents/package.json`.

### ISSUE 6: Council Moderator Needs LLM for Summaries

The spec says "the moderator is NOT an LLM agent — it's orchestrator code." But it also says the moderator "summarizes each round." Summarization requires LLM.

Clarify: The moderator ROLE is played by code (calling on speakers, tracking rounds, calling votes, announcing results). The round SUMMARIES between rounds are generated by calling the summarizer agent. The moderator code calls the summarizer, then presents the summary.

### ISSUE 7: Final Naming — OVERRIDE ALL PRIOR NAMES

The spec has naming inconsistency. Here are the FINAL names. Claude Code: use ONLY these.

| What | Name |
|------|------|
| GitHub repo | `openforge` |
| npm package (agent engine) | `@openforge/agents` |
| npm package (main app) | `openforge` |
| Binary command (if CLI added later) | `forge` |
| Config file | `forge.config.yaml` |
| Local directory | `.forge/` |
| Display name in UI | `OpenForge` |
| The project header line in CLAUDE.md | `# OpenForge` |

All references to `@forge/agents`, `@forge/code`, `Forge` (without "Open") in earlier sections should be read as the names above.

### ISSUE 8: write-file Must Create Parent Dirs

```js
import { mkdirSync, writeFileSync } from 'fs'
import { dirname } from 'path'

function writeFile(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, content, 'utf-8')
  return { success: true, path: filePath }
}
```

Without `recursive: true`, writing to a new subdirectory fails.

### ISSUE 9: bash Tool Working Directory

All bash commands must run in the project root, not wherever the Node process started:

```js
function bash(command, projectRoot) {
  return execSync(command, {
    cwd: projectRoot,  // ALWAYS the project root
    encoding: 'utf-8',
    shell: true,
    timeout: 60000,
  })
}
```

### ISSUE 10: Session Storage

Conversation history persists in `.forge/sessions/`:

```
.forge/sessions/
├── current.json          # Active session ID pointer
├── abc123.json           # Session with messages array
├── def456.json
└── index.json            # Session list (id, title, createdAt, updatedAt)
```

Each session file:
```json
{
  "id": "abc123",
  "title": "Add pickup ordering",
  "createdAt": "2026-05-04T01:00:00Z",
  "messages": [
    { "role": "user", "content": "Add pickup ordering" },
    { "role": "assistant", "content": "...", "toolCalls": [...], "thinking": "..." }
  ],
  "mode": "build",
  "codingMode": "careful",
  "filesChanged": ["models/Order.js"]
}
```

The Zustand store loads the active session on mount and saves after each message.

### ISSUE 11: Auto-Mode UI Representation

When auto-mode is running, the chat page shows:
- A persistent banner at the top: "Auto-mode active • Phase: Execute • Step 2/4" with a red "Pause" button
- Messages keep streaming in without user input
- Tool calls appear in real-time
- If auto-mode pauses (test failure, deadlock, max files): the banner changes to "Paused: Tests failed. Resume or fix manually?" with Resume / Stop buttons
- The input bar is disabled during auto-mode (grayed out with "Auto-mode running..." placeholder)

### ISSUE 12: Summarizer Fallback

If the summarizer agent produces invalid output (bad JSON, empty, gibberish):

1. Retry once with simplified prompt
2. If retry fails: fall back to mechanical truncation:
   - Keep first 10% of content (usually the most important findings)
   - Keep last 10% (most recent findings)
   - Insert `[...truncated ${n} tokens...]` in the middle
3. Log the failure but don't crash the pipeline

### ISSUE 13: Config Loading Strategy

Don't re-read `forge.config.yaml` on every API request. Load once, watch for changes:

```js
// lib/config/loader.js
import { readFileSync, watchFile } from 'fs'
import { parse } from 'js-yaml'

let config = null
let configPath = null

function loadConfig(projectRoot) {
  configPath = join(projectRoot, 'forge.config.yaml')
  config = parse(readFileSync(configPath, 'utf-8'))
  
  // Watch for changes
  watchFile(configPath, { interval: 2000 }, () => {
    try {
      config = parse(readFileSync(configPath, 'utf-8'))
      console.log('Config reloaded')
    } catch (e) {
      console.error('Config reload failed:', e.message)
    }
  })
  
  return config
}

function getConfig() {
  if (!config) throw new Error('Config not loaded. Call loadConfig first.')
  return config
}

export { loadConfig, getConfig }
```

### ISSUE 14: bash Tool — Don't Translate Commands

The earlier spec showed command translation (`ls` → `dir /B` on Windows). This is fragile and wrong. Instead:

- The LLM should generate platform-appropriate commands
- The coder agent's system prompt should include: "This project runs on {{platform}}. Use platform-appropriate shell commands."
- `{{platform}}` is injected as `process.platform` (`win32`, `darwin`, `linux`)
- If cross-platform commands are needed, use Node.js APIs directly (via other tools) instead of shell commands

Remove ALL command translation code from the bash tool. Just execute what the LLM sends.

### ISSUE 15: What Happens When the LLM Endpoint Drops Mid-Agent

During a long agent run, the llama-server could crash, OOM, or lose connection:

1. The `fetch` call throws a network error
2. The retry logic in `llm.js` catches it and retries (3 attempts with backoff)
3. If all retries fail:
   - Save the current state to checkpoint
   - Emit an error event: `{ type: 'error', message: 'Lost connection to LLM. Session saved.' }`
   - The UI shows a reconnection banner with a "Retry" button
   - When the user clicks Retry (after restarting llama-server), load the checkpoint and resume from the last completed step
4. The health check endpoint (`/api/health`) polls the LLM every 10 seconds. If it goes down, the UI header shows a red dot + "Disconnected" instead of the green dot.

---

## FINAL DEPENDENCY LIST (DEFINITIVE)

Kill list: ~~Ink~~, ~~@inkjs/ui~~, ~~Commander.js~~, ~~chalk~~, ~~figures~~, ~~pino~~, ~~pino-pretty~~, ~~ora~~, ~~ws~~

**openforge (main app) package.json dependencies:**
```
next, react, react-dom, tailwindcss, zustand, js-yaml, zod, fast-glob, diff, shiki, react-diff-viewer-continued, lucide-react
```

**@openforge/agents package.json dependencies:**
```
js-yaml, zod
```

That's it. Minimal. Clean.

---

## SIMULATION / TEST MODE (OPENFORGE_TEST_MODE)

OpenForge must be fully testable WITHOUT a real LLM. Set `OPENFORGE_TEST_MODE=true` to activate.

### What Test Mode Does

1. **Replaces the real LLM client with a mock** that returns canned responses
2. **Simulates failures** (network errors, invalid JSON, timeouts, empty responses)
3. **Runs the entire pipeline** end-to-end: understand → plan → council → execute → test → report
4. **Launches the Next.js UI** so you can visually confirm everything renders correctly
5. **No GPU, no llama-server, no model weights needed**

### Environment Variable

```bash
# Launch in test mode
OPENFORGE_TEST_MODE=true npm run dev
```

When `OPENFORGE_TEST_MODE=true`:
- The LLM client (`packages/agents/src/core/llm.js`) switches to the mock client
- The health check endpoint returns `{ ok: true, model: 'mock-qwen3.6-test' }`
- The UI header shows "TEST MODE" badge in yellow next to the model name
- All agent operations work normally but with mock responses

### Mock LLM Client

```js
// packages/agents/src/core/llm-mock.js

const MOCK_DELAYS = {
  fast: 200,
  normal: 800,
  slow: 2000,
  thinking: 3000,
}

const MOCK_RESPONSES = {
  // Planner agent response
  planner: {
    content: JSON.stringify({
      steps: [
        { id: 1, description: 'Create Order model with status lifecycle', files: ['models/Order.js'], action: 'create', dependencies: [] },
        { id: 2, description: 'Add order API routes', files: ['routes/orders.js'], action: 'create', dependencies: [1] },
        { id: 3, description: 'Write unit tests for order lifecycle', files: ['tests/orders.test.js'], action: 'create', dependencies: [1] },
      ],
      estimatedFiles: 3,
      affectedSubsystems: ['orders', 'api'],
    }),
    thinking: 'Let me break this goal down into implementation steps...',
  },
  
  // Critic agent response
  critic: {
    content: JSON.stringify({
      findings: [
        {
          id: 'CRIT-001',
          severity: 'critical',
          category: 'race-condition',
          location: 'routes/orders.js:42-58',
          title: 'Concurrent order creation can double-charge',
          description: 'The order creation flow reads balance, checks if sufficient, then deducts. Between read and deduct, another request can pass the same check.',
          evidence: 'const balance = await getBalance(userId);\nif (balance >= total) {\n  // gap here\n  await deductBalance(userId, total);\n}',
          fix: 'Use a database transaction with SELECT FOR UPDATE.',
        },
        {
          id: 'MINOR-001',
          severity: 'minor',
          category: 'missing-validation',
          location: 'routes/orders.js:15',
          title: 'No input validation on order items array',
          description: 'The items array is not validated for empty arrays or negative quantities.',
          evidence: 'const { items } = req.body;\n// no validation',
          fix: 'Add Zod schema: z.array(orderItemSchema).min(1)',
        },
      ],
      summary: 'Found 1 critical race condition and 1 minor validation gap.',
    }),
    thinking: 'Let me check for race conditions and missing error handling...',
  },
  
  // Advocate agent response
  advocate: {
    content: JSON.stringify({
      findings: [
        {
          id: 'POS-001',
          severity: 'nit',
          category: 'good-pattern',
          location: 'routes/orders.js:1-10',
          title: 'Proper middleware chain for auth',
          description: 'The route correctly uses requireAuth and validateRequest middleware.',
          evidence: 'router.post("/", requireAuth, validateRequest, async (req, res) => {',
          fix: 'No change needed.',
        },
      ],
      summary: 'The implementation follows established patterns well. Auth middleware is correctly applied.',
    }),
    thinking: 'Let me identify what this code does well...',
  },
  
  // Consolidator agent response
  consolidator: {
    content: JSON.stringify({
      findings: [
        {
          id: 'MERGED-001',
          severity: 'critical',
          category: 'race-condition',
          location: 'routes/orders.js:42-58',
          title: 'Concurrent order creation can double-charge',
          description: 'Confirmed by critic. Advocate did not dispute.',
          evidence: 'See CRIT-001',
          fix: 'Use a database transaction with SELECT FOR UPDATE.',
          agreedBy: ['critic', 'advocate'],
        },
      ],
      summary: '1 critical finding confirmed by all council members.',
    }),
  },
  
  // Nitpicker agent response
  nitpicker: {
    content: JSON.stringify({
      challenges: [],
      satisfied: true,
      summary: 'All findings are backed by evidence. No challenges.',
    }),
  },
  
  // Summarizer agent response
  summarizer: {
    content: 'Phase complete. 3 files planned. 1 critical finding (race condition in order creation). Council approved with changes.',
  },
  
  // Coder agent response (with tool calls)
  coder: {
    content: null,
    toolCalls: [
      { id: 'tc_1', type: 'function', function: { name: 'read_file', arguments: '{"path": "src/server.js"}' } },
    ],
  },
  
  // Coder agent follow-up (after tool result)
  coder_followup: {
    content: null,
    toolCalls: [
      { id: 'tc_2', type: 'function', function: { name: 'write_file', arguments: '{"path": "models/Order.js", "content": "// Order model\nexport default class Order {}"}' } },
    ],
  },
  
  // Coder agent final response
  coder_done: {
    content: 'Created Order model at models/Order.js with status lifecycle (placed → confirmed → preparing → ready → picked_up → cancelled). Added CRUD routes at routes/orders.js. Wrote 5 unit tests.',
    toolCalls: [],
  },
  
  // Architect / understand phase
  architect: {
    content: JSON.stringify({
      language: 'javascript',
      framework: 'express',
      testFramework: 'vitest',
      entryPoints: ['src/server.js'],
      subsystems: [
        { name: 'auth', files: ['src/routes/auth.js', 'src/middleware/auth.js'], description: 'Authentication and authorization' },
        { name: 'orders', files: ['src/routes/orders.js', 'src/models/Order.js'], description: 'Order management' },
        { name: 'billing', files: ['src/routes/billing.js', 'src/services/stripe.js'], description: 'Stripe billing' },
      ],
      totalFiles: 24,
      totalLines: 4800,
    }),
  },
  
  // Default fallback
  default: {
    content: JSON.stringify({
      findings: [],
      summary: 'No issues found.',
    }),
  },
}

// Failure simulation modes
const FAILURE_SCENARIOS = {
  network_error: () => { throw new Error('ECONNREFUSED: connect ECONNREFUSED 127.0.0.1:8080') },
  timeout: () => new Promise((_, reject) => setTimeout(() => reject(new Error('Request timed out after 120000ms')), 100)),
  invalid_json: () => ({ content: 'Sure! Here is the analysis:\n```json\n{invalid json here\n```', thinking: null, toolCalls: [] }),
  empty_response: () => ({ content: '', thinking: null, toolCalls: [] }),
  thinking_only: () => ({ content: '', thinking: 'I analyzed everything but forgot to write the output...', toolCalls: [] }),
  json_in_thinking: () => ({ content: '', thinking: '{"findings": [{"id": "WRONG-PLACE", "severity": "critical"}]}', toolCalls: [] }),
  partial_json: () => ({ content: '{"findings": [{"id": "CUT-OFF", "severity":', thinking: null, toolCalls: [] }),
  markdown_wrapped: () => ({ content: '```json\n{"findings": [], "summary": "Clean"}\n```', thinking: null, toolCalls: [] }),
  repeated_tool_call: () => ({ content: null, toolCalls: [{ id: 'tc_loop', type: 'function', function: { name: 'read_file', arguments: '{"path": "same/file.js"}' } }] }),
}

class MockLLMClient {
  constructor(options = {}) {
    this.callCount = 0
    this.failureSchedule = options.failureSchedule || []
    this.history = []
  }
  
  async chat(messages, options = {}) {
    this.callCount++
    const agentName = options.agent?.template?.name || 'default'
    
    // Check if a failure is scheduled for this call
    const scheduledFailure = this.failureSchedule.find(f => f.callNumber === this.callCount)
    if (scheduledFailure) {
      console.log(`[MOCK] Simulating failure: ${scheduledFailure.type} on call #${this.callCount}`)
      const failFn = FAILURE_SCENARIOS[scheduledFailure.type]
      if (failFn) return failFn()
    }
    
    // Simulate delay
    const delay = options.agent?.template?.thinking ? MOCK_DELAYS.thinking : MOCK_DELAYS.normal
    await new Promise(r => setTimeout(r, delay))
    
    // Track for debugging
    this.history.push({ callNumber: this.callCount, agent: agentName, messageCount: messages.length })
    
    // Return mock response for this agent type
    const mockKey = this._resolveAgentKey(agentName)
    const response = MOCK_RESPONSES[mockKey] || MOCK_RESPONSES.default
    
    // Simulate streaming if requested
    if (options.stream && options.onToken) {
      const content = response.content || ''
      for (let i = 0; i < content.length; i += 5) {
        options.onToken(content.slice(i, i + 5), 'content')
        await new Promise(r => setTimeout(r, 20))
      }
    }
    
    // Simulate token usage
    const inputTokens = messages.reduce((sum, m) => sum + (m.content?.length || 0) / 4, 0)
    const outputTokens = (response.content?.length || 0) / 4
    
    return {
      ...response,
      usage: {
        prompt_tokens: Math.round(inputTokens),
        completion_tokens: Math.round(outputTokens),
        total_tokens: Math.round(inputTokens + outputTokens),
      },
    }
  }
  
  _resolveAgentKey(name) {
    // Map agent template names to mock response keys
    const map = {
      'critic': 'critic', 'code-critic': 'critic', 'attacker': 'critic',
      'advocate': 'advocate', 'code-advocate': 'advocate',
      'planner': 'planner',
      'consolidator': 'consolidator',
      'nitpicker': 'nitpicker',
      'summarizer': 'summarizer',
      'coder': 'coder',
      'architect': 'architect',
    }
    return map[name] || 'default'
  }
  
  getHistory() { return this.history }
  getCallCount() { return this.callCount }
}

export { MockLLMClient, MOCK_RESPONSES, FAILURE_SCENARIOS }
```

### Integration Point

In `packages/agents/src/core/llm.js`, at the top:

```js
import { MockLLMClient } from './llm-mock.js'

const isTestMode = process.env.OPENFORGE_TEST_MODE === 'true'
let mockClient = null

function getClient(config) {
  if (isTestMode) {
    if (!mockClient) mockClient = new MockLLMClient({ failureSchedule: getFailureSchedule() })
    return mockClient
  }
  return new RealLLMClient(config)
}
```

### Failure Schedule

In test mode, schedule specific failures to verify error handling:

```js
// lib/config/test-failures.js
export function getFailureSchedule() {
  return [
    { callNumber: 3, type: 'invalid_json' },      // 3rd LLM call returns bad JSON
    { callNumber: 7, type: 'network_error' },      // 7th call simulates network drop
    { callNumber: 12, type: 'empty_response' },    // 12th call returns empty
    { callNumber: 15, type: 'thinking_only' },     // 15th call puts content in wrong field
    { callNumber: 20, type: 'markdown_wrapped' },  // 20th call wraps JSON in fences
    { callNumber: 25, type: 'timeout' },           // 25th call times out
  ]
}
```

This forces the validator, retry logic, JSON extractor, and error recovery to all be exercised during a single test run.

### Test Mode UI

When test mode is active:
- Header shows a yellow "TEST MODE" badge
- A test panel (collapsible) at the bottom shows:
  - Total mock LLM calls made
  - Scheduled failures and which ones triggered
  - Which agents ran and their mock outputs
  - Token usage (simulated)
  - Retry attempts and their outcomes
  - Queue status

### Automated Test Suite

```js
// tests/integration/full-pipeline.test.js
import { describe, it, expect, beforeAll } from 'vitest'

process.env.OPENFORGE_TEST_MODE = 'true'

import { Orchestrator } from '@openforge/agents'
import { loadConfig } from '../../lib/config/loader.js'

describe('Full Pipeline (Mock Mode)', () => {
  it('runs understand → plan → council → execute → report without crashing', async () => {
    const config = loadConfig('./tests/fixtures/sample-project')
    const orch = new Orchestrator({ config, phases: ['understand', 'plan', 'council', 'execute', 'report'] })
    const result = await orch.run()
    
    expect(result.phases.understand.status).toBe('complete')
    expect(result.phases.plan.status).toBe('complete')
    expect(result.phases.council.status).toBe('complete')
    expect(result.phases.execute.status).toBe('complete')
    expect(result.phases.report.status).toBe('complete')
  })
  
  it('handles invalid JSON from LLM gracefully', async () => {
    // The failure schedule triggers invalid_json on call 3
    // The validator should retry and eventually get good output
    const config = loadConfig('./tests/fixtures/sample-project')
    const orch = new Orchestrator({ config, phases: ['understand', 'plan'] })
    const result = await orch.run()
    
    // Should complete despite the failure
    expect(result.phases.plan.status).toBe('complete')
  })
  
  it('handles network error with retry and checkpoint', async () => {
    // Call 7 simulates network drop
    // Should retry 3 times, then checkpoint and report error
    const config = loadConfig('./tests/fixtures/sample-project')
    const orch = new Orchestrator({ config, phases: ['understand', 'plan', 'council'] })
    
    try {
      await orch.run()
    } catch (e) {
      // Verify checkpoint was saved
      expect(orch.hasCheckpoint()).toBe(true)
    }
  })
  
  it('council reaches verdict with mock agents', async () => {
    const config = loadConfig('./tests/fixtures/sample-project')
    const council = new Council({
      config,
      artifact: 'Test plan: create Order model',
      agents: ['advocate', 'critic', 'nitpicker'],
    })
    const verdict = await council.run()
    
    expect(verdict.result).toMatch(/approved|rejected/)
    expect(verdict.votes).toHaveLength(3)
  })
  
  it('detects infinite tool call loop', async () => {
    // Mock coder returns the same tool call repeatedly
    // Loop detection should break after 3 identical calls
    const config = loadConfig('./tests/fixtures/sample-project')
    const orch = new Orchestrator({ config, phases: ['execute'] })
    const result = await orch.run()
    
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ type: 'loop_detected' })
    )
  })
  
  it('progressive context compaction keeps budget under limit', async () => {
    const config = loadConfig('./tests/fixtures/sample-project')
    config.agents = { ...config.agents, context_budget: 8000 } // Low budget to force compaction
    const orch = new Orchestrator({ config, phases: ['understand', 'plan', 'council', 'execute'] })
    const result = await orch.run()
    
    // Verify no agent exceeded budget
    for (const phase of Object.values(result.phases)) {
      if (phase.agents) {
        for (const agent of phase.agents) {
          expect(agent.contextTokens).toBeLessThanOrEqual(8000)
        }
      }
    }
  })
})
```

### Fixture Project

```
tests/fixtures/sample-project/
├── package.json           # { "name": "test-project", "scripts": { "test": "vitest run" } }
├── forge.config.yaml      # Minimal config pointing to mock endpoint
├── src/
│   ├── server.js           # Express app with 3 routes
│   ├── routes/
│   │   ├── auth.js         # Login route (has a missing null check - known bug)
│   │   └── orders.js       # Order CRUD (has a race condition - known bug)
│   ├── models/
│   │   └── User.js         # User model
│   ├── middleware/
│   │   └── auth.js         # Auth middleware
│   └── utils/
│       ├── helpers.js      # Has duplicated validation logic (known DRY violation)
│       └── validate.js     # Same validation, slightly different (known inconsistency)
└── tests/
    └── auth.test.js        # 2 basic tests
```

This project has 4 known bugs that the mock agents are designed to "find":
1. Race condition in orders.js (critical)
2. Missing null check in auth.js (important)
3. Duplicated validation in helpers.js vs validate.js (minor)
4. Missing test coverage for orders (minor)

---

## AGENT QUEUE SYSTEM

All agents run ONE AT A TIME. Never concurrent. The queue enforces this.

### Queue Implementation

```js
// packages/agents/src/core/queue.js

class AgentQueue {
  constructor() {
    this.queue = []
    this.running = null
    this.history = []
    this.listeners = new Set()
  }
  
  // Add an agent job to the queue
  enqueue(job) {
    const entry = {
      id: crypto.randomUUID(),
      agent: job.agent,
      phase: job.phase,
      status: 'queued',
      enqueuedAt: Date.now(),
      startedAt: null,
      completedAt: null,
      tokensUsed: null,
      result: null,
      error: null,
    }
    this.queue.push(entry)
    this._emit('enqueue', entry)
    this._processNext()
    return entry.id
  }
  
  async _processNext() {
    // Only one at a time
    if (this.running) return
    if (this.queue.length === 0) return
    
    const entry = this.queue.shift()
    this.running = entry
    entry.status = 'running'
    entry.startedAt = Date.now()
    this._emit('start', entry)
    
    try {
      const result = await entry.agent.run()
      entry.status = 'complete'
      entry.completedAt = Date.now()
      entry.result = result
      entry.tokensUsed = result.usage || null
      this._emit('complete', entry)
    } catch (error) {
      entry.status = 'failed'
      entry.completedAt = Date.now()
      entry.error = error.message
      this._emit('failed', entry)
    } finally {
      this.history.push(entry)
      this.running = null
      this._processNext()
    }
  }
  
  // Get current queue state for UI
  getStatus() {
    return {
      running: this.running ? {
        id: this.running.id,
        agent: this.running.agent.template?.name,
        phase: this.running.phase,
        duration: Date.now() - this.running.startedAt,
      } : null,
      queued: this.queue.map(e => ({
        id: e.id,
        agent: e.agent.template?.name,
        phase: e.phase,
      })),
      completed: this.history.length,
      totalTokens: this.history.reduce((sum, e) => sum + (e.tokensUsed?.total_tokens || 0), 0),
    }
  }
  
  // Subscribe to queue events
  on(listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  
  _emit(event, data) {
    for (const listener of this.listeners) {
      try { listener(event, data) } catch {}
    }
  }
  
  // Get full history for debugging
  getHistory() {
    return this.history.map(e => ({
      id: e.id,
      agent: e.agent.template?.name,
      phase: e.phase,
      status: e.status,
      duration: e.completedAt ? e.completedAt - e.startedAt : null,
      tokensUsed: e.tokensUsed,
      error: e.error,
    }))
  }
  
  // Cancel all queued jobs (doesn't stop running job)
  clear() {
    const cancelled = this.queue.length
    this.queue = []
    this._emit('cleared', { cancelled })
    return cancelled
  }
}

// Singleton - one queue for the entire app
const queue = new AgentQueue()
export { queue, AgentQueue }
```

### Queue API Endpoint

```js
// app/api/queue/route.js
import { queue } from '@openforge/agents'

export async function GET() {
  return Response.json(queue.getStatus())
}
```

The UI polls `/api/queue` every second to show the queue status bar.

### Queue UI Component

The StatusBar component at the bottom of every page shows:

```
┌─────────────────────────────────────────────────────────────────┐
│  ● Running: security (12.4s)  │  Queued: 3  │  Done: 5/8  │  4,210 tok │
└─────────────────────────────────────────────────────────────────┘
```

Shows: currently running agent + duration, queued count, completed/total, cumulative tokens.

---

## TOKEN MONITOR

Track every token spent across every agent, every phase, every session.

### Token Tracking

Every LLM call returns `usage` in the response:
```json
{
  "usage": {
    "prompt_tokens": 2400,
    "completion_tokens": 800,
    "total_tokens": 3200
  }
}
```

The queue captures this per-agent. The orchestrator aggregates per-phase. The session stores cumulative totals.

### Token Store

```js
// lib/tokens.js

class TokenMonitor {
  constructor() {
    this.sessions = new Map()  // sessionId -> { agents: [], total: {} }
  }
  
  track(sessionId, agentName, phase, usage) {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        agents: [],
        phases: {},
        total: { prompt: 0, completion: 0, total: 0 },
        startedAt: Date.now(),
      })
    }
    
    const session = this.sessions.get(sessionId)
    
    // Per-agent tracking
    session.agents.push({
      name: agentName,
      phase,
      prompt: usage.prompt_tokens,
      completion: usage.completion_tokens,
      total: usage.total_tokens,
      timestamp: Date.now(),
    })
    
    // Per-phase aggregation
    if (!session.phases[phase]) session.phases[phase] = { prompt: 0, completion: 0, total: 0, agentCount: 0 }
    session.phases[phase].prompt += usage.prompt_tokens
    session.phases[phase].completion += usage.completion_tokens
    session.phases[phase].total += usage.total_tokens
    session.phases[phase].agentCount++
    
    // Session totals
    session.total.prompt += usage.prompt_tokens
    session.total.completion += usage.completion_tokens
    session.total.total += usage.total_tokens
  }
  
  getSessionStats(sessionId) {
    const session = this.sessions.get(sessionId)
    if (!session) return null
    
    return {
      total: session.total,
      phases: session.phases,
      agents: session.agents,
      duration: Date.now() - session.startedAt,
      avgTokensPerAgent: session.agents.length > 0
        ? Math.round(session.total.total / session.agents.length)
        : 0,
      topConsumers: [...session.agents]
        .sort((a, b) => b.total - a.total)
        .slice(0, 5)
        .map(a => ({ name: a.name, tokens: a.total })),
    }
  }
}

const tokenMonitor = new TokenMonitor()
export { tokenMonitor, TokenMonitor }
```

### Token API Endpoint

```js
// app/api/tokens/route.js
import { tokenMonitor } from '../../lib/tokens.js'

export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const sessionId = searchParams.get('session')
  
  if (sessionId) {
    return Response.json(tokenMonitor.getSessionStats(sessionId))
  }
  
  // Return all sessions summary
  return Response.json({ sessions: [...tokenMonitor.sessions.keys()] })
}
```

### Token UI Component

The StatusBar shows live token count. Clicking it opens a detailed panel:

```
┌───────────────────────────────────────┐
│  TOKEN USAGE • Session: abc123       │
├───────────────────────────────────────┤
│  Total:      12,480 tokens          │
│  Prompt:      8,200 (66%)           │
│  Completion:  4,280 (34%)           │
│  Agents run:  8                     │
│  Avg/agent:   1,560 tokens          │
├───────────────────────────────────────┤
│  By Phase:                          │
│    understand   1,200  (1 agent)    │
│    plan         2,100  (1 agent)    │
│    council      5,800  (4 agents)   │
│    execute      3,380  (2 agents)   │
├───────────────────────────────────────┤
│  Top Consumers:                     │
│    1. critic        2,400 tokens    │
│    2. coder         2,100 tokens    │
│    3. advocate      1,800 tokens    │
│    4. planner       1,600 tokens    │
│    5. nitpicker     1,200 tokens    │
└───────────────────────────────────────┘
```

This persists in the session file so historical token usage is available even after restart.

---

## INSTRUCTION TO CLAUDE CODE

When building OpenForge, Claude Code must:

1. Read this entire CLAUDE.md file before starting
2. Follow the REVISED build order (7 sessions) from the MAJOR REVISION section
3. Apply ALL errata (FIX 1-29) and ALL final issues (ISSUE 1-15) — later sections override earlier ones
4. Use the FINAL naming (Issue 7) everywhere
5. Use SSE not WebSocket (Issue 1)
6. Use Next.js not Ink (Major Revision section)
7. Build the mock LLM client and test mode first (before anything else in Session 1)
8. Write tests for EVERY core module using vitest
9. Run tests and confirm they pass before moving to the next session
10. Launch the Next.js UI at the end of each session to visually confirm rendering
11. In test mode, run the full pipeline and verify all failure scenarios are handled
12. **DO NOT STOP until all 7 sessions are complete, all tests pass, and the UI renders correctly in test mode**

---

## ABSOLUTE FINAL TECHNICAL ISSUES

### T1: Next.js Must Be JavaScript, Not TypeScript

Next.js defaults to TypeScript. We explicitly don't want it. When setting up:
- Use `jsconfig.json` (not `tsconfig.json`)
- All files are `.js` (not `.ts` / `.tsx`)
- `next.config.js` (not `.mjs` or `.ts`)
- No `@types/*` dependencies
- Claude Code: if using `create-next-app`, pass `--js` flag, or set up manually

### T2: All File Tools Run Server-Side Only

The tools (`read-file`, `edit-file`, `grep`, `bash`, etc.) use Node.js `fs` and `child_process`. These CANNOT run in the browser. They must ONLY be called from:
- API routes (`app/api/*/route.js`)
- Never from components or client-side code

The client communicates with tools ONLY through API routes via SSE. The client never imports anything from `lib/tools/`.

### T3: LLM Calls Are Server-Side Only

The browser never talks to llama-server directly. All LLM communication goes:
```
Browser → POST /api/chat → Next.js API route → llm.js → llama-server
```
This avoids CORS issues and keeps the LLM endpoint internal.

### T4: Long-Running SSE Connections

A council session with 6 agents can take 2+ minutes. The SSE connection must stay open that long. For local `next dev`, there's no serverless timeout. But handle browser-side abort:

```js
// In the API route
export async function POST(req) {
  const abortSignal = req.signal
  
  const stream = new ReadableStream({
    async start(controller) {
      abortSignal.addEventListener('abort', () => {
        // User closed tab or navigated away
        saveCheckpoint()
        controller.close()
      })
      
      await runPipeline(controller, abortSignal)
      controller.close()
    }
  })
  
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream' }
  })
}
```

### T5: Mock Client Must Handle Multi-Turn Tool Loops

The mock LLM client has `coder`, `coder_followup`, and `coder_done` responses but needs to track state to return them in sequence:

```js
// Inside MockLLMClient
constructor() {
  this.agentCallCounts = {}  // Track per-agent call count
}

_resolveAgentKey(name) {
  if (!this.agentCallCounts[name]) this.agentCallCounts[name] = 0
  this.agentCallCounts[name]++
  
  if (name === 'coder') {
    const count = this.agentCallCounts[name]
    if (count === 1) return 'coder'           // First call: read_file tool call
    if (count === 2) return 'coder_followup'   // Second call: write_file tool call
    return 'coder_done'                        // Third+: final response, no tools
  }
  
  // ... existing mapping
}
```

Without this, the mock coder agent returns tool calls forever and the loop detection triggers a false positive.

### T6: Zustand Store State Shape

Claude Code needs the exact state structure:

```js
// lib/store.js
import { create } from 'zustand'

const useStore = create((set, get) => ({
  // Session
  sessionId: null,
  messages: [],
  mode: 'build',
  codingMode: 'careful',
  
  // Connection
  isConnected: false,
  modelName: null,
  isTestMode: false,
  
  // Queue
  runningAgent: null,
  queuedCount: 0,
  completedCount: 0,
  totalAgents: 0,
  totalTokens: 0,
  
  // UI state
  expandedToolCalls: {},     // { [id]: true/false }
  expandedThinking: {},      // { [id]: true/false }
  sidebarOpen: true,
  currentPhase: null,
  
  // Council
  councilActive: false,
  councilRound: 0,
  councilMembers: [],
  councilSpeaker: null,
  councilVotes: [],
  councilVerdict: null,
  
  // Plan
  plan: null,
  planSteps: [],
  
  // Review
  findings: [],
  healthScore: null,
  
  // Actions
  addMessage: (msg) => set(s => ({ messages: [...s.messages, msg] })),
  updateLastMessage: (updates) => set(s => {
    const msgs = [...s.messages]
    msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], ...updates }
    return { messages: msgs }
  }),
  appendToLastMessage: (content) => set(s => {
    const msgs = [...s.messages]
    const last = msgs[msgs.length - 1]
    msgs[msgs.length - 1] = { ...last, content: (last.content || '') + content }
    return { messages: msgs }
  }),
  toggleToolCall: (id) => set(s => ({
    expandedToolCalls: { ...s.expandedToolCalls, [id]: !s.expandedToolCalls[id] }
  })),
  toggleThinking: (id) => set(s => ({
    expandedThinking: { ...s.expandedThinking, [id]: !s.expandedThinking[id] }
  })),
  setMode: (mode) => set({ mode }),
  setCodingMode: (codingMode) => set({ codingMode }),
  setPhase: (phase) => set({ currentPhase: phase }),
  setQueue: (status) => set({
    runningAgent: status.running,
    queuedCount: status.queued.length,
    completedCount: status.completed,
    totalTokens: status.totalTokens,
  }),
  reset: () => set({
    messages: [], plan: null, planSteps: [], findings: [],
    healthScore: null, councilActive: false, councilVotes: [],
  }),
}))

export { useStore }
```

### T7: SSE Event Handler on the Client

The client needs a central event handler that updates the Zustand store:

```js
// lib/sse-handler.js
import { useStore } from './store'

export function handleSSEEvent(event) {
  const store = useStore.getState()
  
  switch (event.type) {
    case 'token':
      if (event.source === 'content') {
        store.appendToLastMessage(event.content)
      }
      // Thinking tokens are buffered separately
      break
      
    case 'tool_call_start':
      store.updateLastMessage({
        toolCalls: [...(store.messages.at(-1)?.toolCalls || []), {
          id: event.id, name: event.name, args: event.args,
          status: 'running', startedAt: Date.now(), result: null,
        }]
      })
      break
      
    case 'tool_call_result':
      store.updateLastMessage({
        toolCalls: store.messages.at(-1)?.toolCalls?.map(tc =>
          tc.id === event.id
            ? { ...tc, status: 'complete', result: event.result, duration: Date.now() - tc.startedAt }
            : tc
        )
      })
      break
      
    case 'phase':
      store.setPhase(event.name)
      break
      
    case 'council_start':
      useStore.setState({ councilActive: true, councilMembers: event.members })
      break
      
    case 'council_speaker':
      useStore.setState({ councilSpeaker: event.agent, councilRound: event.round })
      break
      
    case 'council_vote':
      useStore.setState(s => ({ councilVotes: [...s.councilVotes, { agent: event.agent, vote: event.vote }] }))
      break
      
    case 'council_verdict':
      useStore.setState({ councilVerdict: event, councilActive: false })
      break
      
    case 'agent_start':
      store.setQueue({ running: { agent: event.name }, queued: Array(event.total - event.index - 1), completed: event.index, totalTokens: store.totalTokens })
      break
      
    case 'error':
      store.addMessage({ role: 'system', content: event.message, isError: true })
      break
  }
}
```

### T8: React Error Boundary

Wrap the root layout with an error boundary so a component crash doesn't white-screen the app:

```js
// components/ErrorBoundary.js
'use client'
import { Component } from 'react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }
  
  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }
  
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, color: '#ef4444', background: '#0a0a0f', minHeight: '100vh' }}>
          <h1>Something went wrong</h1>
          <pre style={{ color: '#71717a' }}>{this.state.error?.message}</pre>
          <button onClick={() => this.setState({ hasError: false })}
            style={{ marginTop: 20, padding: '8px 16px', background: '#6366f1', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
            Try Again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
```

### T9: Session File Atomic Writes

Multiple rapid state updates could corrupt the session JSON file. Use atomic writes:

```js
import { writeFileSync, renameSync } from 'fs'
import { join, dirname } from 'path'

function atomicWrite(filePath, data) {
  const tmpPath = filePath + '.tmp'
  writeFileSync(tmpPath, JSON.stringify(data, null, 2))
  renameSync(tmpPath, filePath)  // Atomic on most filesystems
}
```

### T10: Multiple Browser Tabs

If the user opens two tabs, both connect to the same session. Handle gracefully:
- Both tabs receive the same SSE events (fine, they'll render the same thing)
- If both tabs try to send messages, the queue serializes them (one at a time)
- The second tab's message just queues behind the first
- No special handling needed — the queue already prevents concurrent execution

### T11: Dev Server Restart (HMR)

During development, `next dev` restarts on code changes. This kills running agents:
- The queue and in-memory state are lost
- The checkpoint system saves after each phase — at most one phase is lost
- On next page load, check for orphaned checkpoints and offer to resume
- The session file on disk is NOT lost (it's in `.forge/sessions/`)

### T12: Fixture Project Needs Actual Code

The fixture project at `tests/fixtures/sample-project/` needs real (small) code files, not just a directory listing. Claude Code must create actual working JavaScript files with the 4 known bugs baked in:

**src/server.js** — ~30 lines. Express app, mounts auth + orders routes.
**src/routes/auth.js** — ~20 lines. Login route with a missing null check on `req.body.email` (known bug #2).
**src/routes/orders.js** — ~40 lines. CRUD routes with a check-then-act race condition on balance deduction (known bug #1).
**src/models/User.js** — ~15 lines. Simple class.
**src/middleware/auth.js** — ~10 lines. JWT verification stub.
**src/utils/helpers.js** — ~15 lines. Contains `validateEmail()` function.
**src/utils/validate.js** — ~15 lines. Contains `isValidEmail()` that does the same thing slightly differently (known bug #3 — DRY violation).
**tests/auth.test.js** — ~15 lines. 2 basic tests. Orders have no tests (known bug #4).

Total: ~160 lines of intentionally buggy code. Small enough to fit in a single agent's context.

### T13: API Route for Sending Messages

The chat API route needs the full request/response contract:

```js
// app/api/chat/route.js
// REQUEST: POST with JSON body
// { message: string, sessionId: string, mode?: string, codingMode?: string }
//
// RESPONSE: SSE stream of events
// Each line: data: {"type": "...", ...}\n\n
// Final line: data: [DONE]\n\n

export async function POST(req) {
  const { message, sessionId, mode, codingMode } = await req.json()
  
  // Load session from .forge/sessions/
  // Add user message to session
  // Determine which phase to run based on mode
  // Create SSE stream
  // Run agents through the queue, emitting events
  // Save session after completion
  // Return stream
}
```

### T14: Health Check Polling

The UI header shows a green/red dot for LLM connection status. Implement with a polling hook:

```js
// hooks/useHealthCheck.js
import { useState, useEffect } from 'react'

export function useHealthCheck(interval = 10000) {
  const [status, setStatus] = useState({ connected: false, model: null, testMode: false })
  
  useEffect(() => {
    async function check() {
      try {
        const res = await fetch('/api/health')
        const data = await res.json()
        setStatus({ connected: data.ok, model: data.model, testMode: data.testMode })
      } catch {
        setStatus({ connected: false, model: null, testMode: false })
      }
    }
    check()
    const id = setInterval(check, interval)
    return () => clearInterval(id)
  }, [interval])
  
  return status
}
```

```js
// app/api/health/route.js
import { getConfig } from '../../lib/config/loader.js'

export async function GET() {
  const isTestMode = process.env.OPENFORGE_TEST_MODE === 'true'
  
  if (isTestMode) {
    return Response.json({ ok: true, model: 'mock-qwen3.6-test', testMode: true })
  }
  
  try {
    const config = getConfig()
    const res = await fetch(`${config.llm.endpoint}/v1/models`, {
      signal: AbortSignal.timeout(5000)
    })
    const data = await res.json()
    return Response.json({ ok: true, model: data.data?.[0]?.id || 'unknown', testMode: false })
  } catch (err) {
    return Response.json({ ok: false, model: null, error: err.message, testMode: false })
  }
}
```

### T15: Queue Polling From the UI

The StatusBar polls the queue every second:

```js
// hooks/useQueueStatus.js
import { useEffect } from 'react'
import { useStore } from '../lib/store'

export function useQueueStatus(interval = 1000) {
  const setQueue = useStore(s => s.setQueue)
  
  useEffect(() => {
    async function poll() {
      try {
        const res = await fetch('/api/queue')
        const data = await res.json()
        setQueue(data)
      } catch {}
    }
    poll()
    const id = setInterval(poll, interval)
    return () => clearInterval(id)
  }, [interval, setQueue])
}
```

# OpenForge

**Local multi-agent coding framework.** Two packages, one mission:

- **`@openforge/agents`** — Generic agent orchestration: councils, debates, sequential queue, progressive context compaction.
- **`openforge`** (this repo) — Next.js 15 web UI plus 11 cross-platform tools, 6 phases, 50+ specialist agent templates.

## Why

Single-agent AI coding tools miss bugs that emerge from missing perspectives — race conditions, cross-system inconsistencies, silent failures. OpenForge spawns councils (advocate + attacker + specialists + nitpicker) that debate plans BEFORE code is written, then specialists review the result.

100% local. Runs on llama-server + Gemma 4 26B-A4B Opus v2 (default). Qwen and DeepSeek profiles also available. Zero API cost. No vendor lock-in.

## Quick start

```bash
# Clone
git clone <this repo>
cd forge

# Install (single root install wires the workspace)
npm install --legacy-peer-deps

# Test mode (no GPU required)
echo "OPENFORGE_TEST_MODE=true" > .env.local
npm run dev
# Open http://localhost:3100
```

For real LLM usage, set `OPENFORGE_TEST_MODE=false` (or remove the line) and start llama-server:

```bash
# Default: Gemma 4 26B-A4B Opus v2 (no --chat-template-kwargs needed)
llama-server \
  -m /path/to/gemma-4-26B-A4B-it-Claude-Opus-Distill-v2-Q5_K_M.gguf \
  -ngl 99 -fa --parallel 1 \
  --cache-type-k q8_0 --cache-type-v q4_0 \
  -c 65536 -n 32768 \
  --no-context-shift \
  --host 0.0.0.0 --port 8080
```

Other profiles (Qwen, DeepSeek) are available via `forge.config.yaml` — see Settings page for launch commands.

Then `npm run dev` and the app connects to `http://localhost:8080/v1` automatically.

## Modes

- **build** (default) — understand → plan → execute → report
- **plan** — understand → plan → report (read-only)
- **review** — understand → review (specialists + consolidator) → report
- **audit** — full specialist panel
- **council** — understand → plan → council review → report
- **goal** — research → decompose into workstreams → execute each (S6+)

Switch modes via the sidebar or `/mode <name>` in chat. `Ctrl+K` opens the slash-command palette.

## Coding modes

Behavioral modifiers for the coder agent: `careful` (default), `fast`, `strict`, `paranoid`, `refactor`, `fix`. Set in `forge.config.yaml` under `coding.mode` or via `/coding <name>`.

## Tools

11 cross-platform tools the coder agent can call:

`read_file`, `write_file`, `edit_file`, `grep`, `glob`, `bash`, `git`, `test_runner`, `list_dir`, `web_search`, `web_fetch`.

All tools route through a project-root jail (`lib/tools/jail.js`) — paths that escape the project root are rejected. `bash` has a deny-list (rm -rf, git push --force, etc.) and uses PowerShell on Windows.

## Project structure

```
forge/
├── packages/agents/         # Generic engine — publishable as @openforge/agents
│   ├── src/core/            # llm, llm-mock, validator, context, agent, queue, council, ...
│   ├── src/templates/       # 6 generic templates (advocate, critic, consolidator, nitpicker, summarizer, devil-advocate)
│   └── src/schemas/         # Zod schemas
├── app/                     # Next.js 15 App Router pages + API routes
├── components/              # Chat, council, review, plan, settings, layout, ui primitives
├── lib/                     # Tools, phases, modes, agents/registry, sessions, config
│   └── agents/templates/    # 46 code-specific templates (architect, coder, planner, security, clean-code, ...)
├── hooks/                   # SSE consumer, queue/health pollers
└── tests/                   # 24 test files, 149 tests
```

## Test mode

`OPENFORGE_TEST_MODE=true` swaps in `MockLLMClient` everywhere. The mock returns canned responses keyed by agent name, supports per-agent multi-turn state (the coder agent advances through `read_file → write_file → final` over three calls), and exercises every failure scenario (network error, invalid JSON, timeout, markdown-wrapped JSON, infinite tool-call loop).

The full test suite runs in test mode without ever calling a real LLM:

```bash
npm test
```

## Prompting standards

OpenForge follows two canonical guides:

**Anthropic prompt engineering** (Claude best practices, applied to Qwen for portability):
- All templates use XML tags: `<identity>`, `<perspective>`, `<context>`, `<task>`, `<rules>`, `<output>`, `<examples>`, `<when_to_call_tools>`, `<available_tools>`.
- Every reviewer template includes both a **good** and a **bad** example with explanation, per Anthropic's multishot guidance ("show what NOT to do").
- Output schemas are explicit (Zod-validated). The output block in every template literally describes the JSON shape so the model has no excuse to drift.
- Anti-hallucination: every template includes "If you are unsure, say so. Do not fabricate file paths, line numbers, or code."
- Evidence-first: every finding must cite a specific `file:line` location with a code snippet. Findings without evidence are filtered.

**Qwen3.6 specifics** (verified against official chat template + Unsloth docs):
- Per-request `chat_template_kwargs: {enable_thinking: true|false}` set explicitly on every call (not just when disabling).
- `/think` and `/no_think` soft-switches appended to the last user message as a fallback for the known [llama.cpp issue #20409](https://github.com/ggml-org/llama.cpp/issues/20409) where `enable_thinking=false` is sometimes ignored.
- `<think>` blocks stripped from historical assistant messages before each subsequent call (Qwen3.6 "rolling checkpoint" multi-turn convention — historical thinking should not be replayed).
- Sampling params split per mode (verified from Qwen3.6 model card):
  - **Thinking ON**: `temperature: 0.6, top_p: 0.95, top_k: 20, presence_penalty: 0.0`
  - **No-think**: `temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5`
- `max_tokens` defaults bumped to 16384 for code-generating agents and 8192 for reviewers (Qwen3.6 recommends 32768 for benchmarks; we stay conservative for local GPU memory).
- Coder template explicitly tells Qwen3.6 WHEN to call tools (per [Qwen3 agentic best practices](https://qwen3lm.com/qwen3-agent-tool-integration-best-practices/) — "emphasizing when to call the tools in the System Message usually improves accuracy").
- `presence_penalty: 0.0` forced for tool-using agents regardless of thinking mode (high penalty makes Qwen invent tool name variants like `read-file` instead of `read_file`).

## Architecture highlights

- **State isolation** — every singleton (queue, token monitor, mock client, config) is stashed on `globalThis.__openforge<X>` to survive Next.js HMR. Every queue event and SSE message is tagged with `sessionId` so multiple browser tabs never see each other's state.
- **Sequential execution** — one agent at a time via `AgentQueue`. The queue carries `sessionId` so concurrent sessions don't bleed.
- **Progressive context compaction** — when an agentic loop exceeds 70% of its context budget, older tool history is summarized via the summarizer agent, keeping the system prompt + last 3 exchanges verbatim.
- **Per-request thinking control** — Qwen3.6 thinking is toggled via `chat_template_kwargs` per request, AND the corresponding `/think` `/no_think` soft-switch is appended to the last user message as a belt-and-suspenders fallback. Historical assistant messages have their `<think>` blocks stripped before being replayed (Qwen3.6 rolling checkpoint).
- **Localhost-only** — middleware rejects non-localhost requests (`Host` header check). Bind to `127.0.0.1` only with `next dev` defaults.

## Status

Built incrementally over 7 sessions:

- **S1 — Spine.** Mock LLM client, real LLM stub, validator, context manager, agent base class, queue, token monitor, JSON logger, Next.js shell + dark theme + onboarding + chat page + SSE wiring + health check + localhost middleware. 64 tests.
- **S2 — Orchestration + Council.** Phase orchestrator with checkpoint/resume, 6-role council with vote tally and deadlock auto-resolution, conversation protocol, 6 generic YAMLs. 99 tests.
- **S3 — Tools + Phases + Agentic Loop.** 11 tools with project-root jail, agentic loop with FIX 16 loop detection + FIX 11 compaction trigger, 6 phases, 4 code-specific templates (architect, planner, coder, researcher), real fixture project. 149 tests.
- **S4 — Real chat routing.** API dispatches by mode (build/plan/review/audit/council). Token monitoring wired through phases. SlashCommandPalette (Ctrl+K), CodeBlock (shiki), DiffView.
- **S5–S7 — Polish.** 6 coding modes, goal-planner template, 42 specialist templates with consistent XML structure, undo via git stash, README.

## License

MIT — see `LICENSE`.

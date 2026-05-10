export const defaultConfig = Object.freeze({
  // Endpoint + auth (shared across all models — only one llama-server is running).
  llm: {
    endpoint: 'http://localhost:8080/v1',
    api_key: '',
    // Per-call hard cap for the inner llm-call MonitoredOperation.
    timeout: 3600000,
  },
  // Model profiles. The user picks `models.active` and the entire system
  // (sampling, thinking format, tool support, context budget) is derived from
  // the active profile. Switching models means stopping llama-server and
  // restarting with a different GGUF, then setting `models.active` here.
  models: {
    active: 'gemma-opus',
    profiles: {
      'gemma-opus': {
        display_name: 'Gemma 4 26B-A4B Opus v2',
        type: 'text',
        local_path: 'D:\\models\\gemma-4-26B-A4B-it-Claude-Opus-Distill-v2-Q5_K_M.gguf',
        endpoint: 'http://localhost:8080/v1',
        gguf: 'gemma-4-26b-a4b-opus-v2',
        context_size: 65536,
        max_tokens: 32768,
        vram_estimate_gb: 19.1,
        thinking: {
          supported: true,
          format: 'gemma',
          strip_from_history: true,
        },
        sampling: {
          thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
        },
        tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
        dry: {
          multiplier: 0.8, base: 1.75, allowed_length: 2,
          penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
        },
        loopDetector: {
          enabled: true, checkInterval: 50, windowSize: 2000,
          patternMinLength: 100, patternMaxLength: 500, threshold: 3,
        },
        draft_model_path: null,
        draft_max_tokens: 5,
        server_command:
          'llama-server' +
          ' -m D:\\models\\gemma-4-26B-A4B-it-Claude-Opus-Distill-v2-Q5_K_M.gguf' +
          ' -ngl 99 -fa --parallel 1' +
          ' --cache-type-k q8_0 --cache-type-v q4_0' +
          ' -c 65536 -n 32768' +
          ' --no-context-shift' +
          ' --host 0.0.0.0 --port 8080',
        server_command_with_drafter:
          'llama-server' +
          ' -m D:\\models\\gemma-4-26B-A4B-it-Claude-Opus-Distill-v2-Q5_K_M.gguf' +
          ' -md D:\\models\\gemma-4-26B-A4B-it-assistant.gguf' +
          ' --draft-max 5 -ngl 99 -ngld 99' +
          ' -fa --parallel 1' +
          ' --cache-type-k q8_0 --cache-type-v q4_0' +
          ' -c 65536 -n 32768' +
          ' --no-context-shift' +
          ' --host 0.0.0.0 --port 8080',
        timeout: 3600000,
        retries: 3,
      },
      'gemma4': {
        display_name: 'Gemma 4 26B-A4B',
        type: 'text',
        gguf: 'gemma-4-26b-a4b-it',
        local_path: 'D:\\models\\gemma-4-26B-A4B-it-Q5_K_M.gguf',
        endpoint: 'http://localhost:8080/v1',
        context_size: 65536,
        max_tokens: 32768,
        vram_estimate_gb: 19.1,
        thinking: {
          supported: true,
          format: 'gemma',
          strip_from_history: true,
        },
        sampling: {
          thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
        },
        tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
        dry: {
          multiplier: 0.8, base: 1.75, allowed_length: 2,
          penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
        },
        loopDetector: {
          enabled: true, checkInterval: 50, windowSize: 2000,
          patternMinLength: 100, patternMaxLength: 500, threshold: 3,
        },
        server_command:
          'llama-server' +
          ' -m D:\\models\\gemma-4-26B-A4B-it-Q5_K_M.gguf' +
          ' -ngl 99 -fa --parallel 1' +
          ' --cache-type-k q8_0 --cache-type-v q4_0' +
          ' -c 65536 -n 32768' +
          ' --no-context-shift' +
          ' --host 0.0.0.0 --port 8080',
        timeout: 3600000,
        retries: 3,
      },
      // 5080-friendly default: 9B Q4_K_M sits at ~5.3 GB on disk, leaves
      // headroom for the vision model on a 16 GB card. Local GGUF — no
      // -hf, no auto-download. Update local_path when swapping models.
      'qwen3.5-9b': {
        display_name: 'Qwen3.5-9B',
        gguf: 'qwen3.5-9b',
        local_path: 'D:\\models\\Qwen3.5-9B\\Qwen3.5-9B-Q4_K_M.gguf',
        context_size: 32768,
        max_tokens: 8192,
        vram_estimate_gb: 6.5,
        thinking: {
          supported: true,
          format: 'qwen',
          enable_param: 'chat_template_kwargs',
          enable_value: { enable_thinking: true },
          disable_value: { enable_thinking: false },
          soft_switch: true,
          strip_from_history: true,
        },
        sampling: {
          thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 1.5 },
        },
        tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
        dry: {
          multiplier: 0.8, base: 1.75, allowed_length: 2,
          penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
        },
        loopDetector: {
          enabled: true, checkInterval: 50, windowSize: 2000,
          patternMinLength: 100, patternMaxLength: 500, threshold: 3,
        },
        server_command:
          'D:/llama-server/llama-server -m D:/models/Qwen3.5-9B/Qwen3.5-9B-Q4_K_M.gguf -ngl 99 -fa on --parallel 1 ' +
          '-c 32768 -n 8192 --no-context-shift --host 0.0.0.0 --port 8080',
        timeout: 3600000,
        retries: 3,
      },
      'qwen3.6': {
        display_name: 'Qwen3.6-35B-A3B',
        gguf: 'unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL',
        context_size: 65536,
        max_tokens: 32768,
        vram_estimate_gb: 21.6,
        thinking: {
          supported: true,
          format: 'qwen',
          enable_param: 'chat_template_kwargs',
          enable_value: { enable_thinking: true },
          disable_value: { enable_thinking: false },
          soft_switch: true,
          strip_from_history: true,
        },
        sampling: {
          thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 1.5 },
        },
        tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
        dry: {
          multiplier: 0.8, base: 1.75, allowed_length: 2,
          penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
        },
        loopDetector: {
          enabled: true, checkInterval: 50, windowSize: 2000,
          patternMinLength: 100, patternMaxLength: 500, threshold: 3,
        },
        server_command:
          './llama-server -hf unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL -ngl 99 -fa on --parallel 1 ' +
          '--temp 0.7 --top-p 0.8 --top-k 20 --min-p 0.00 --presence-penalty 1.5 ' +
          '-c 65536 -n 32768 --no-context-shift ' +
          "--chat-template-kwargs '{\"enable_thinking\":true}' --host 0.0.0.0 --port 8080",
        timeout: 3600000,
        retries: 3,
      },
      'deepseek-r1-32b': {
        display_name: 'DeepSeek-R1-0528 32B',
        gguf: 'unsloth/DeepSeek-R1-0528-Qwen3-8B-GGUF:Q4_K_M',
        context_size: 65536,
        max_tokens: 32768,
        vram_estimate_gb: 20.0,
        thinking: {
          supported: true,
          format: 'deepseek',
          enable_param: 'chat_template_kwargs',
          enable_value: { enable_thinking: true },
          disable_value: { enable_thinking: false },
          soft_switch: false,
          strip_from_history: true,
        },
        sampling: {
          thinking: { temperature: 0.6, top_p: 0.95, top_k: 50, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.7, top_p: 0.9, top_k: 50, min_p: 0.0, presence_penalty: 0.0 },
        },
        tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
        dry: {
          multiplier: 0.8, base: 1.75, allowed_length: 2,
          penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
        },
        loopDetector: {
          enabled: true, checkInterval: 50, windowSize: 2000,
          patternMinLength: 100, patternMaxLength: 500, threshold: 3,
        },
        server_command:
          './llama-server -hf unsloth/DeepSeek-R1-0528-Qwen3-8B-GGUF:Q4_K_M -ngl 99 -fa on --parallel 1 ' +
          '-c 65536 -n 32768 --no-context-shift ' +
          "--chat-template-kwargs '{\"enable_thinking\":true}' --host 0.0.0.0 --port 8080",
        timeout: 3600000,
        retries: 3,
      },
      'qwen3-32b': {
        display_name: 'Qwen3-32B',
        gguf: 'unsloth/Qwen3-32B-GGUF:Q4_K_M',
        context_size: 65536,
        max_tokens: 32768,
        vram_estimate_gb: 20.0,
        thinking: {
          supported: true,
          format: 'qwen',
          enable_param: 'chat_template_kwargs',
          enable_value: { enable_thinking: true },
          disable_value: { enable_thinking: false },
          soft_switch: true,
          strip_from_history: true,
        },
        sampling: {
          thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 1.5 },
        },
        tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
        dry: {
          multiplier: 0.8, base: 1.75, allowed_length: 2,
          penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
        },
        loopDetector: {
          enabled: true, checkInterval: 50, windowSize: 2000,
          patternMinLength: 100, patternMaxLength: 500, threshold: 3,
        },
        server_command:
          './llama-server -hf unsloth/Qwen3-32B-GGUF:Q4_K_M -ngl 99 -fa on --parallel 1 ' +
          '-c 65536 -n 32768 --no-context-shift ' +
          "--chat-template-kwargs '{\"enable_thinking\":true}' --host 0.0.0.0 --port 8080",
        timeout: 3600000,
        retries: 3,
      },
      'qwen-opus': {
        display_name: 'Qwen3.6-35B-A3B Opus',
        type: 'text',
        local_path: 'D:\\models\\Qwen3.6-35B-A3B-Claude-4.7-Opus-Reasoning-Distilled.IQ4_XS.gguf',
        endpoint: 'http://localhost:8080/v1',
        gguf: 'qwen3.6-35b-a3b-opus',
        context_size: 65536,
        max_tokens: 32768,
        vram_estimate_gb: 18.9,
        thinking: {
          supported: true,
          format: 'qwen',
          enable_param: 'chat_template_kwargs',
          enable_value: { enable_thinking: true },
          disable_value: { enable_thinking: false },
          soft_switch: true,
          strip_from_history: true,
        },
        sampling: {
          thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 1.5 },
        },
        tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
        dry: {
          multiplier: 0.8, base: 1.75, allowed_length: 2,
          penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
        },
        loopDetector: {
          enabled: true, checkInterval: 50, windowSize: 2000,
          patternMinLength: 100, patternMaxLength: 500, threshold: 3,
        },
        draft_model_path: null,
        draft_max_tokens: 5,
        server_command:
          'llama-server' +
          ' -m D:\\models\\Qwen3.6-35B-A3B-Claude-4.7-Opus-Reasoning-Distilled.IQ4_XS.gguf' +
          ' -ngl 99 -fa --parallel 1' +
          ' --cache-type-k q8_0 --cache-type-v q4_0' +
          ' -c 65536 -n 32768' +
          ' --no-context-shift' +
          ' --chat-template-kwargs \'{"enable_thinking":true}\'' +
          ' --host 0.0.0.0 --port 8080',
        timeout: 3600000,
        retries: 3,
      },
      // Vision model profile. User downloads the GGUF + the matching mmproj
      // (vision projector) themselves and points local_path/mmproj_path at
      // them. No -hf, no auto-download. Visual testing launches a SECOND
      // llama-server on its own port using this profile.
      //
      // Default points at Qwen3-VL-8B-Instruct (NOT the Thinking variant) —
      // visual-testing wants fast deterministic answers, not chain-of-thought.
      // thinking.supported=false so no thinking params or chat_template_kwargs
      // ever leak into the request body. tools.supported=false because the
      // vision model only describes screenshots; it doesn't call functions.
      vision: {
        display_name: 'Qwen3-VL 8B Instruct',
        type: 'vision',
        local_path: 'D:\\models\\Qwen3-VL-8B-Instruct\\Qwen3-VL-8B-Instruct-Q4_K_M.gguf',
        mmproj_path: 'D:\\models\\Qwen3-VL-8B-Instruct\\mmproj-F16.gguf',
        gguf: 'qwen3-vl-8b-instruct',
        endpoint: 'http://localhost:8081/v1',
        context_size: 8192,
        max_tokens: 2048,
        vram_estimate_gb: 5.0,
        thinking: { supported: false, format: 'none' },
        // Vision is deterministic — same params for both modes since "thinking"
        // is never on. Both blocks present so resolveSamplingParams handles
        // either branch without a special case.
        sampling: {
          thinking: { temperature: 0.3, top_p: 0.9, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
          no_thinking: { temperature: 0.3, top_p: 0.9, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
        },
        tools: { supported: false, format: 'none' },
        loopDetector: { enabled: false },
        timeout: 30000,
        retries: 2,
      },
    },
  },
  project: {
    root: './',
    ignore: ['node_modules', '.git', '.next', 'dist', 'build', 'coverage', '*.min.js'],
  },
  coding: {
    mode: 'careful',
    diff_preview: true,
  },
  council: {
    enabled: true,
    default_agents: ['advocate', 'critic', 'edge-case'],
    auto_run: false,
    // Dynamic composition: classify the user's task and seat specialists
    // matching the categories detected. When false, default_agents is used
    // verbatim regardless of task content.
    dynamic: true,
    // Always seated when dynamic composition is on — these never get pruned.
    always_include: ['error-handling', 'edge-case'],
    // Force-seat these agents (in addition to dynamic picks).
    override_include: [],
    // Never seat these agents, even if classification matches.
    override_exclude: [],
    min_specialists: 2,
    max_specialists: 8,
    // Hard safety cap for ALL debate types (council, nitpicker, conversation).
    // Debate runs until consensus / genuine_tradeoff / stale, with this as the
    // absolute ceiling. There is no separate per-mode round limit anymore —
    // the old nitpick_max_rounds and interrogation_max_rounds are deleted.
    max_rounds: 20,
    // Consecutive rounds with no new evidence + no position change → stale.
    stale_threshold: 2,
    // 8 hour hard cap per debate. Stall fires at 10 min without round progress.
    timeout: 28800000,
    stall_threshold_ms: 600000,
  },
  review: {
    specialists: ['clean-code', 'security', 'error-handling', 'deduplicator', 'edge-case'],
  },
  agents: {
    // Reviewer agents must read code AND write detailed findings — give them
    // generous room. Must stay < profile.context_size minus profile.max_tokens
    // (the output reserve). With context 65536 + max_tokens 32768, the budget
    // floor is 32768; we set 32000 to leave a small safety margin.
    context_budget: 32000,
    summary_threshold: 24000,
    max_retries: 3,
    max_files_per_agent: 50,
    custom_templates_dir: '.forge/agents',
    // 4 hour hard cap per agent (covers full tool loop). Queue stall detection trips at 2x this.
    execution_timeout: 14400000,
    stall_threshold: 600000,
    llm_stall_threshold: 300000,
  },
  // Monitoring + watchdog defaults. Heartbeat polls llama-server, memory
  // monitor warns when heap exceeds threshold, queue stall detection
  // force-fails agents that exceed 2x execution_timeout.
  monitoring: {
    heartbeat_interval: 15000,
    keepalive_interval: 15000,
    sse_dead_threshold: 30000,
    memory_warning_mb: 1500,
    queue_stall_check: 30000,
    memory_check_interval: 60000,
  },
  test_timeout: 3600000,
  tools: {
    require_approval: ['write_file', 'edit_file', 'bash'],
    bash: { allow_dangerous: false, timeout: 600000, stall_threshold: 300000 },
    test_runner: { timeout: 3600000 },
  },
  git: {
    // Every successful write_file / edit_file becomes a commit. Set false to
    // disable; agents still write files, just without commits.
    auto_commit: true,
    // Optional: create a forge/session-<short-id> branch per session and put
    // every commit on it. User merges or deletes when done.
    branch_per_session: false,
    commit_prefix: 'forge',
  },
  execute: {
    // After execute phase: run safety-diff and diff-reviewer over the staged
    // changes, then run build + test in a clean subprocess. Set false to skip
    // for speed.
    verify_after_execute: true,
    // safety-diff and diff-reviewer are post-execute hooks (not council).
    post_hooks: ['safety-diff', 'diff-reviewer'],
  },
  auto_mode: {
    enabled: false,
    require_unanimous: true,
    pause_on_test_failure: true,
    pause_between_workstreams: false,
    max_files_without_pause: 10,
  },
  // Correction learning: detect rule-style corrections from the user, extract
  // a one-line rule, prompt the user (UI toast), auto-accept after N seconds,
  // periodically clean up duplicates/contradictions via a small council.
  learning: {
    enabled: true,
    auto_accept_seconds: 10,
    cleanup_threshold: 20,
    cleanup_interval_days: 7,
    soft_context_token_cap: 500,
  },
  output: {
    dir: '.forge/output',
    formats: ['markdown', 'json'],
    verbosity: 'normal',
  },
  // Visual testing: after execute completes, optionally launch Playwright,
  // screenshot configured pages, send to a vision model, and run three
  // councils (should-we-run, are-findings-real, did-fixes-work). Disabled
  // by default — user enables via /settings or the "Run Visual Test Now"
  // button (which skips Council 1).
  visual_testing: {
    enabled: false,
    vision_model: 'vision',
    auto_start_server: true,
    max_fix_cycles: 2,
    server_start_timeout: 120000,
    page_timeout: 30000,
    target: {
      url: 'http://localhost:3000',
      wait_after_load: 2000,
    },
    auth: { type: 'none' },
    pages: [
      { path: '/', name: 'Landing', actions: [] },
      {
        path: '/chat',
        name: 'Chat',
        actions: [
          { type: 'click', selector: "[data-testid='mode-selector']" },
          { type: 'wait', ms: 500 },
          { type: 'screenshot', name: 'mode-dropdown-open' },
        ],
      },
      { path: '/settings', name: 'Settings', actions: [] },
    ],
    checks: [
      'Are all text elements readable? No cut-off or overflowing text.',
      'Is the layout correct? No overlapping elements, no unexpected gaps.',
      'Are interactive elements visible and properly sized?',
      'Is the color scheme consistent with a dark theme?',
      'Are loading states shown where expected?',
      'Are there blank areas where content should be?',
      'Is navigation visible and correctly structured?',
    ],
    report: {
      save_screenshots: true,
      output: '.forge/visual-report',
    },
  },
});

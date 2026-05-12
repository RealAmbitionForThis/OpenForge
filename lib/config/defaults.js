export const defaultConfig = Object.freeze({
  llm: {
    endpoint: 'http://localhost:8080/v1',
    api_key: '',
    timeout: 3600000,
  },
  models: {
    active: 'qwopus3.5-27b',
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
      'qwen3.5-35b-a3b': {
        display_name: 'Qwen3.5-35B-A3B',
        type: 'text',
        local_path: 'C:\\Users\\yos\\Desktop\\models\\Qwen3.5-35B-A3B-UD-Q4_K_XL.gguf',
        endpoint: 'http://localhost:8080/v1',
        gguf: 'qwen3.5-35b-a3b',
        context_size: 65536,
        max_tokens: 8192,
        vram_estimate_gb: 22.2,
        thinking: { supported: false, format: 'none' },
        sampling: {
          thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 1.5 },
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
          ' -m C:\\Users\\yos\\Desktop\\models\\Qwen3.5-35B-A3B-UD-Q4_K_XL.gguf' +
          ' -ngl 99 -fa --parallel 1' +
          ' --cache-type-k q8_0 --cache-type-v q4_0' +
          ' -c 65536 -n 8192' +
          ' --no-context-shift' +
          ' --chat-template-kwargs \'{"enable_thinking":false}\'' +
          ' --host 0.0.0.0 --port 8080',
        timeout: 3600000,
        retries: 3,
      },
      'qwen3.6': {
        display_name: 'Qwen3.6-35B-A3B',
        gguf: 'palmfuture/Qwen3.6-35B-A3B-GPTQ-Int4',
        context_size: 16384,
        max_tokens: 8192,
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
      'qwopus3.5-27b': {
        display_name: 'Qwen3.5-27B Opus',
        type: 'text',
        local_path: 'C:\\Users\\yos\\Desktop\\models\\Qwen3.5-27B-Claude-4.6-Opus-Reasoning-Distilled-Q4_K_M.gguf',
        endpoint: 'http://localhost:8080/v1',
        gguf: 'qwopus3.5-27b',
        context_size: 65536,
        max_tokens: 8192,
        vram_estimate_gb: 18,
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
          'C:\\Users\\yos\\Desktop\\llama\\llama.cpp\\build\\bin\\Release\\llama-server.exe' +
          ' -m "C:\\Users\\yos\\Desktop\\models\\Qwen3.5-27B-Claude-4.6-Opus-Reasoning-Distilled-Q4_K_M.gguf"' +
          ' -ngl 99 -fa on --parallel 1' +
          ' --cache-type-k q8_0 --cache-type-v q8_0' +
          ' -c 65536 -n 8192' +
          ' --jinja --host 0.0.0.0 --port 8080',
        timeout: 3600000,
        retries: 3,
      },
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
    dynamic: true,
    always_include: ['error-handling', 'edge-case'],
    override_include: [],
    override_exclude: [],
    min_specialists: 2,
    max_specialists: 8,
    max_rounds: 20,
    stale_threshold: 2,
    timeout: 28800000,
    stall_threshold_ms: 600000,
  },
  review: {
    specialists: ['clean-code', 'security', 'error-handling', 'deduplicator', 'edge-case'],
  },
  agents: {
    context_budget: 32000,
    summary_threshold: 24000,
    max_retries: 3,
    max_files_per_agent: 50,
    custom_templates_dir: '.forge/agents',
    execution_timeout: 14400000,
    stall_threshold: 600000,
    llm_stall_threshold: 300000,
  },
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
    auto_commit: true,
    branch_per_session: false,
    commit_prefix: 'forge',
  },
  execute: {
    verify_after_execute: true,
    post_hooks: ['safety-diff', 'diff-reviewer'],
    review_plan_first: true,
    replan_on_failure: false,
  },
  auto_mode: {
    enabled: false,
    require_unanimous: true,
    pause_on_test_failure: true,
    pause_between_workstreams: false,
    max_files_without_pause: 10,
  },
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

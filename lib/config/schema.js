import { z } from 'zod';

const samplingBlockSchema = z.object({
  temperature: z.number().optional(),
  top_p: z.number().optional(),
  top_k: z.number().optional(),
  min_p: z.number().optional(),
  presence_penalty: z.number().optional(),
}).passthrough();

const thinkingBlockSchema = z.object({
  supported: z.boolean().optional(),
  format: z.string().optional(),
  enable_param: z.string().optional(),
  enable_value: z.any().optional(),
  disable_value: z.any().optional(),
  soft_switch: z.boolean().optional(),
  strip_from_history: z.boolean().optional(),
}).passthrough();

const toolsBlockSchema = z.object({
  supported: z.boolean().optional(),
  format: z.string().optional(),
  presence_penalty_override: z.number().optional(),
}).passthrough();

const dryBlockSchema = z.object({
  multiplier: z.number().optional(),
  base: z.number().optional(),
  allowed_length: z.number().optional(),
  penalty_last_n: z.number().optional(),
  sequence_breakers: z.array(z.string()).optional(),
}).passthrough();

const loopDetectorSchema = z.object({
  enabled: z.boolean().optional(),
  checkInterval: z.number().optional(),
  windowSize: z.number().optional(),
  patternMinLength: z.number().optional(),
  patternMaxLength: z.number().optional(),
  threshold: z.number().optional(),
}).passthrough();

// Profile contract. Vision profiles add mmproj_path; other fields are shared.
// passthrough() so fields like server_command, vram_estimate_gb stay attached
// to the parsed object without needing schema entries for every key.
export const modelProfileSchema = z.object({
  display_name: z.string().optional(),
  type: z.string().optional(),
  gguf: z.string().optional(),
  local_path: z.string().optional(),
  mmproj_path: z.string().optional(),
  endpoint: z.string().optional(),
  context_size: z.number().optional(),
  max_tokens: z.number().optional(),
  vram_estimate_gb: z.number().optional(),
  draft_model_path: z.string().nullable().optional(),
  draft_max_tokens: z.number().optional(),
  server_command_with_drafter: z.string().nullable().optional(),
  thinking: thinkingBlockSchema.optional(),
  sampling: z.object({
    thinking: samplingBlockSchema.optional(),
    no_thinking: samplingBlockSchema.optional(),
  }).optional(),
  tools: toolsBlockSchema.optional(),
  dry: dryBlockSchema.optional(),
  loopDetector: loopDetectorSchema.optional(),
  timeout: z.number().optional(),
  retries: z.number().optional(),
  server_command: z.string().optional(),
}).passthrough();

export function validateProfile(profile, profileName = 'unknown') {
  const parsed = modelProfileSchema.safeParse(profile);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid model profile "${profileName}": ${issues}`);
  }
  return parsed.data;
}

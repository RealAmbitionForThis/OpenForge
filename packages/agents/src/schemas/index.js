import { z } from 'zod';

const findingSchema = z.object({
  id: z.string(),
  severity: z.enum(['critical', 'important', 'minor', 'nit']),
  category: z.string(),
  location: z.string(),
  title: z.string(),
  description: z.string(),
  evidence: z.preprocess((v) => v ?? '', z.string()).default(''),
  fix: z.preprocess((v) => v ?? '', z.string()).default(''),
  agreedBy: z.array(z.string()).nullish(),
  disputed: z.boolean().nullish(),
});

// Pass-through so visual-testing council agents can attach decision-shape
// fields like `verdicts` and `decision` without them being stripped during
// parsing. Existing consumers read only findings + summary; extras are inert.
export const findingsSchema = z.object({
  findings: z.array(findingSchema),
  summary: z.string().optional().default(''),
}).passthrough();

export const planSchema = z.object({
  steps: z.array(
    z.object({
      id: z.union([z.number(), z.string()]),
      description: z.string(),
      files: z.array(z.string()).default([]),
      action: z.enum(['create', 'edit', 'delete']).optional(),
      dependencies: z.array(z.union([z.number(), z.string()])).default([]),
    }),
  ),
  estimatedFiles: z.number().optional(),
  affectedSubsystems: z.array(z.string()).optional().default([]),
});

export const workstreamsSchema = z.object({
  workstreams: z.array(
    z.object({
      id: z.union([z.number(), z.string()]),
      name: z.string(),
      description: z.string(),
      dependencies: z.array(z.union([z.number(), z.string()])).default([]),
      steps: z.array(z.string()).default([]),
    }),
  ),
});

export const verdictSchema = z.object({
  result: z.enum(['approved', 'approved_with_changes', 'rejected', 'auto_resolved', 'deadlock']),
  votes: z.array(
    z.object({
      agent: z.string(),
      vote: z.enum(['approve', 'approve_with_changes', 'reject', 'abstain']),
      reason: z.string().optional(),
    }),
  ),
  changes: z.array(z.string()).optional().default([]),
  unanimous: z.boolean().optional(),
});

// LLMs commonly emit `null` instead of omitting an optional field. Accept both
// for the fields most likely to be missing on minimal projects.
const fileEntrySchema = z.object({
  exports: z.array(z.object({ name: z.string(), line: z.number().optional() })).default([]),
  imports: z.array(z.object({ from: z.string(), names: z.array(z.string()).default([]) })).default([]),
  functions: z.array(z.object({ name: z.string(), line: z.number().optional(), endLine: z.number().optional() })).default([]),
  classes: z.array(z.object({ name: z.string(), line: z.number().optional() })).default([]),
  constants: z.array(z.object({ name: z.string(), line: z.number().optional() })).default([]),
  totalLines: z.number().nullish(),
});

export const systemMapSchema = z.object({
  language: z.string(),
  framework: z.string().nullish(),
  testFramework: z.string().nullish(),
  entryPoints: z.array(z.string()).default([]),
  subsystems: z.array(
    z.object({
      name: z.string(),
      files: z.array(z.string()),
      description: z.string().nullish(),
    }),
  ),
  totalFiles: z.number().nullish(),
  totalLines: z.number().nullish(),
  fileMap: z.record(z.string(), fileEntrySchema).optional().default({}),
});

export { fileEntrySchema };

export const summarySchema = z.object({
  phase: z.string(),
  status: z.string(),
  summary: z.string(),
  decisions: z.array(z.string()).optional().default([]),
  filesReferenced: z.array(z.string()).optional().default([]),
  actionItems: z.array(z.string()).optional().default([]),
});

export const VALID_CODING_MODES = ['careful', 'fast', 'strict', 'paranoid', 'refactor', 'fix'];
export const codingModeSchema = z.object({
  mode: z.enum(VALID_CODING_MODES),
  reason: z.string().default(''),
});

export const finding = findingSchema;

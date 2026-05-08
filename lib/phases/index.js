export { understandPhase } from './understand.js';
export { planPhase } from './plan.js';
export { councilReviewPhase } from './council-review.js';
export { executePhase } from './execute.js';
export { reviewPhase } from './review.js';
export { reportPhase } from './report.js';

import { understandPhase } from './understand.js';
import { planPhase } from './plan.js';
import { councilReviewPhase } from './council-review.js';
import { executePhase } from './execute.js';
import { reviewPhase } from './review.js';
import { reportPhase } from './report.js';

export const PHASES = {
  understand: { name: 'understand', run: understandPhase },
  plan: { name: 'plan', run: planPhase },
  council: { name: 'council', run: councilReviewPhase },
  execute: { name: 'execute', run: executePhase },
  review: { name: 'review', run: reviewPhase },
  report: { name: 'report', run: reportPhase },
};

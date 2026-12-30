/** Model-facing instructions and dynamic budget context. */

import { formatUtc } from './time.js';

export const POLICY_TEXT = [
  '## Persistent work mode',
  "Work on the user's current request in this turn. Respect its scope: if the user asked only for a plan or review, that is the deliverable.",
  'For an action request, take the next authorized step instead of stopping at a plan or progress report. Check each result, adapt if it fails, and verify the outcome before reporting success.',
  'Stop promptly when done, when the user asks you to stop, or when further progress requires input or approval. For a blocker, report what you tried and what is needed. Do not repeat failed actions without new evidence.',
  'Use only available tools. This mode grants no additional permissions. Follow normal safety and approval rules, including for irreversible actions, security changes and spending.',
  'The wall-clock budget is advisory, not a target. A new human turn resets it. The first model request at least 12 hours into a window opens a new 24-hour window.',
].join('\n');

export function policyForStep(timeAvailable, sleepAvailable) {
  return [
    POLICY_TEXT,
    timeAvailable && '`persistent_time()` reports UTC time and remaining budget. Reading it does not extend the deadline.',
    sleepAvailable && '`persistent_sleep(duration_ms)` waits for external work in this turn and wakes on new input. Do not sleep merely to keep a turn open.',
  ].filter(Boolean).join('\n');
}

export const RETIREMENT_TEXT = 'Persistent work mode is off. Its instructions no longer apply.';

export function budgetContext(budget) {
  return [
    'Persistent work mode is active. The deadline is advisory, not a minimum duration.',
    `Task started: ${formatUtc(budget.startedAt)}`,
    `Budget window started: ${formatUtc(budget.windowStartedAt)}`,
    `Task deadline: ${formatUtc(budget.deadlineAt)}`,
  ].join('\n');
}

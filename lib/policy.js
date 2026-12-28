/** Model-facing instructions and dynamic budget context. */

import { formatUtc } from './time.js';

export const POLICY_TEXT = [
  '## Persistent work mode',
  '',
  'Persistent work mode is active for this session.',
  '',
  "Continue working toward the user's current request in this same turn until the outcome is complete and verified. Do not end the turn merely because you reached a checkpoint, produced a plan, or made partial progress. After each tool result, decide the next concrete step and keep going. Verify your work with evidence before reporting completion.",
  '',
  'Resolve routine, reversible choices from the request, workspace, and tool results and continue. For irreversible or destructive actions, security or permission changes, spending, or anything outside the scope the user authorized, follow the normal confirmation and approval rules; this mode never expands authority. If a blocking problem requires the user, state the concrete blocker and what was tried.',
  '',
  'Two utilities are available while this mode is active:',
  '- `persistent_time()` returns the current UTC time, task deadline, and remaining budget.',
  '- `persistent_sleep(duration_ms)` waits for external work or new input without ending the turn. It wakes early when new user input arrives.',
  '',
  'The task deadline is a wall-clock budget, not a minimum or target. It restarts when a new human turn begins and may refresh after 12 hours in the same turn. Finish promptly once the work is verified; small tasks should still finish quickly. DSH does not enforce this deadline.',
  '',
  'This mode does not change permissions or authority. Continue following system instructions and all normal approval rules.',
].join('\n');

export const RETIREMENT_TEXT = 'Persistent work mode is off. Its instructions no longer apply.';

export function budgetContext(state, budget) {
  return [
    'Persistent work mode is active.',
    `Task started: ${formatUtc(state.startedAt)}`,
    `Task deadline: ${formatUtc(budget.deadlineAt)}`,
    'Call persistent_time() for current UTC time and remaining budget.',
    'The deadline is a wall-clock, model-visible budget; a new human turn resets it and DSH does not enforce it.',
  ].join('\n');
}

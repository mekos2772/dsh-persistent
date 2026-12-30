/** Time-budget helpers for Persistent work mode. */

export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const RENEW_AFTER_MS = 12 * 60 * 60 * 1000;
export const MAX_SLEEP_MS = 12 * 60 * 60 * 1000;

export function createState(now) {
  return { startedAt: now, windowStartedAt: now };
}

export function budgetOf({ startedAt, windowStartedAt }, now) {
  const deadlineAt = windowStartedAt + WINDOW_MS;
  return {
    startedAt,
    windowStartedAt,
    deadlineAt,
    remainingMs: Math.max(0, deadlineAt - now),
  };
}

export function renewBudget(state, now) {
  if (now - state.windowStartedAt >= RENEW_AFTER_MS) state.windowStartedAt = now;
  return budgetOf(state, now);
}

export function formatUtc(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
}

export function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${totalSeconds % 60}s`;
  return `${totalSeconds}s`;
}

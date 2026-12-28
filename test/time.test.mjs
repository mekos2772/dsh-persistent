import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SLEEP_MS, RENEW_AFTER_MS, WINDOW_MS, budgetOf, createState, formatRemaining, formatUtc, renewBudget,
} from '../lib/time.js';

test('Persistent budget starts at 24h and read views do not renew', () => {
  const t0 = Date.UTC(2026, 11, 16, 0, 0, 0);
  const state = createState(t0);
  const first = budgetOf(state, t0 + 1_000);
  assert.equal(first.startedAt, t0);
  assert.equal(first.deadlineAt, t0 + WINDOW_MS);
  assert.equal(first.remainingMs, WINDOW_MS - 1_000);
  const due = budgetOf(state, t0 + RENEW_AFTER_MS);
  assert.equal(due.startedAt, t0 + RENEW_AFTER_MS);
  assert.equal(state.startedAt, t0);
  const renewed = renewBudget(state, t0 + RENEW_AFTER_MS);
  assert.equal(renewed.deadlineAt, t0 + RENEW_AFTER_MS + WINDOW_MS);
  assert.equal(state.startedAt, t0 + RENEW_AFTER_MS);
});

test('Persistent sleep budget and UTC formatting are bounded and stable', () => {
  assert.equal(MAX_SLEEP_MS, 12 * 60 * 60 * 1000);
  assert.equal(formatUtc(Date.UTC(2026, 11, 16, 10, 8, 9)), '2026-12-16 10:08:09 UTC');
  assert.equal(formatRemaining(24 * 60 * 60 * 1000), '24h 0m');
  assert.equal(formatRemaining(59 * 1000), '59s');
  assert.equal(formatRemaining(0), '0s');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SLEEP_MS, RENEW_AFTER_MS, WINDOW_MS, budgetOf, createState, formatRemaining, formatUtc, renewBudget,
} from '../lib/time.js';

const t0 = Date.UTC(2026, 11, 16);

test('budget reads keep the original deadline even after 12h and expiry', () => {
  const state = Object.freeze(createState(t0));
  assert.equal(WINDOW_MS, 24 * 60 * 60 * 1000);
  assert.equal(RENEW_AFTER_MS, WINDOW_MS / 2);
  for (const elapsed of [0, RENEW_AFTER_MS - 1, RENEW_AFTER_MS, RENEW_AFTER_MS + 1, WINDOW_MS + 1]) {
    const view = budgetOf(state, t0 + elapsed);
    assert.equal(view.startedAt, t0);
    assert.equal(view.deadlineAt, t0 + WINDOW_MS);
    assert.equal(view.remainingMs, Math.max(0, WINDOW_MS - elapsed));
  }
});

test('each renewal is measured from the last window, not the task start', () => {
  const state = createState(t0);
  const due = t0 + RENEW_AFTER_MS;
  assert.equal(renewBudget(state, due - 1).deadlineAt, t0 + WINDOW_MS);
  const renewed = renewBudget(state, due);
  assert.equal(renewed.deadlineAt, due + WINDOW_MS);
  assert.equal(renewed.startedAt, t0);
  assert.equal(renewed.windowStartedAt, due);
  assert.equal(renewBudget(state, due + RENEW_AFTER_MS - 1).windowStartedAt, due);
  const late = due + WINDOW_MS + 1;
  renewBudget(state, late);
  assert.deepEqual(budgetOf(state, late), {
    startedAt: t0, windowStartedAt: late, deadlineAt: late + WINDOW_MS, remainingMs: WINDOW_MS,
  });
});

test('Persistent sleep budget and UTC formatting are bounded and stable', () => {
  assert.equal(MAX_SLEEP_MS, 12 * 60 * 60 * 1000);
  assert.equal(formatUtc(Date.UTC(2026, 11, 16, 10, 8, 9)), '2026-12-16 10:08:09 UTC');
  assert.equal(formatRemaining(24 * 60 * 60 * 1000), '24h 0m');
  assert.equal(formatRemaining(59 * 1000), '59s');
  assert.equal(formatRemaining(0), '0s');
});

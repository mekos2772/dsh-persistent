import test from 'node:test';
import assert from 'node:assert/strict';
import { POLICY_TEXT } from '../lib/policy.js';
import { WINDOW_MS, formatUtc } from '../lib/time.js';

let apply;
let skip = false;
try {
  if (!process.env.DSH_INSTALL_DIR) throw new Error('DSH_INSTALL_DIR is not set');
  ({ apply } = await import('../index.js'));
} catch (error) {
  skip = `needs a DSH installation (${error.message})`;
}

function makeHarness() {
  const handlers = new Map();
  const sections = [];
  const contexts = [];
  const commands = new Map();
  const cleanups = [];
  let registry;
  const ctx = {
    effect(callback) {
      const disposer = callback();
      if (typeof disposer === 'function') cleanups.push(disposer);
      return disposer;
    },
    on(name, callback) {
      const values = handlers.get(name) ?? [];
      values.push(callback);
      handlers.set(name, values);
      return () => {};
    },
    tools: { include(value) { registry = value; return () => {}; } },
    systemPrompt: {
      section(value) { sections.push(value); return () => {}; },
      context(value) { contexts.push(value); return () => {}; },
    },
    inject(_dependencies, callback) {
      callback({ commands: { register(definition) { commands.set(definition.name, definition); return () => {}; } } });
    },
  };
  apply(ctx);
  return {
    handlers, sections, contexts, commands, cleanups,
    get registry() { return registry; },
    emit(name, ...args) { for (const callback of handlers.get(name) ?? []) callback(...args); },
  };
}

function makeAgent(id) {
  const agent = { id, inbox: { nextStep: [], nextTurn: [] }, masked: false };
  agent.ctx = { tools: { restrict() { agent.masked = true; return () => { agent.masked = false; }; } } };
  return agent;
}

test('Persistent command enables prompt/tools and off wakes sleep', { skip }, async () => {
  const harness = makeHarness();
  const agent = makeAgent('persistent-test-session');
  harness.emit('agent/created', { agent });
  const command = harness.commands.get('persistent');
  assert.ok(command);
  assert.equal(harness.sections[0].text({ agent }), '');
  assert.equal(harness.registry.get('persistent_time', agent), undefined);

  const on = await command.handler({ agent, rawInput: ' on' });
  assert.match(on.text, /Persistent work: ON/);
  assert.equal(harness.sections[0].text({ agent }), POLICY_TEXT);
  assert.equal(agent.masked, true);
  const timeTool = harness.registry.get('persistent_time', agent);
  const sleepTool = harness.registry.get('persistent_sleep', agent);
  assert.ok(timeTool && sleepTool);
  assert.match(await timeTool.execute({}, { agent, signal: new AbortController().signal }), /Task deadline:/);

  const waiting = sleepTool.execute({ duration_ms: 5_000 }, { agent, signal: new AbortController().signal });
  await new Promise(resolve => setTimeout(resolve, 20));
  const off = await command.handler({ agent, rawInput: ' off' });
  assert.match(off.text, /Persistent work: OFF/);
  assert.match(await waiting, /^Woke: persistent mode turned off;/);
  assert.equal(agent.masked, false);
  assert.equal(harness.registry.get('persistent_time', agent), undefined);
});

test('Persistent sleep wakes when new input arrives and validates duration', { skip }, async () => {
  const harness = makeHarness();
  const agent = makeAgent('persistent-input-session');
  harness.emit('agent/created', { agent });
  await harness.commands.get('persistent').handler({ agent, rawInput: ' on' });
  const sleepTool = harness.registry.get('persistent_sleep', agent);
  const waiting = sleepTool.execute({ duration_ms: 5_000 }, { agent, signal: new AbortController().signal });
  await new Promise(resolve => setTimeout(resolve, 20));
  harness.emit('agent/inbox/inserted', { agent });
  assert.match(await waiting, /^Woke: new input;/);
  await assert.rejects(sleepTool.execute({ duration_ms: 0 }, { agent, signal: new AbortController().signal }), /duration_ms/);
});

test('a fresh human turn resets the 24-hour budget', { skip }, async () => {
  const harness = makeHarness();
  const agent = makeAgent('persistent-turn-session');
  harness.emit('agent/created', { agent });
  const command = harness.commands.get('persistent');
  await command.handler({ agent, rawInput: ' on' });
  const budgetContext = harness.contexts.find(value => value.name === 'dsh-persistent:budget');
  const realNow = Date.now;
  const t0 = Date.UTC(2026, 11, 16, 0, 0, 0);
  try {
    let now = t0;
    Date.now = () => now;
    await command.handler({ agent, rawInput: ' on' });
    now = t0 + 3 * 60 * 60 * 1000;
    harness.emit('session/event', { id: agent.id }, { type: 'turn/start' });
    assert.ok(budgetContext.text({ agent }).includes(formatUtc(now + WINDOW_MS)));
  } finally {
    Date.now = realNow;
  }
});

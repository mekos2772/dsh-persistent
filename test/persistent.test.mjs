import test from 'node:test';
import { getEventListeners } from 'node:events';
import assert from 'node:assert/strict';
import { POLICY_TEXT } from '../lib/policy.js';
import { WINDOW_MS, formatUtc } from '../lib/time.js';

const skip = process.env.DSH_INSTALL_DIR ? false : 'DSH_INSTALL_DIR is not set';
// With an explicit installation, an import failure is a broken test run, not a skip.
const apply = skip ? undefined : (await import('../index.js')).apply;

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
  agent.ctx = { get() {}, tools: { restrict() { agent.masked = true; return () => { agent.masked = false; }; } } };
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
  assert.match(sleepTool.parameters.properties.duration_ms.description, /run_code.*timeoutMs/);
  assert.match(sleepTool.parameters.properties.duration_ms.description, /43200000/);
  assert.match(await timeTool.execute({}, { agent, signal: new AbortController().signal }), /Task deadline:/);

  const waiting = sleepTool.execute({ duration_ms: 5_000 }, { agent, signal: new AbortController().signal });
  await new Promise(resolve => setTimeout(resolve, 20));
  const off = await command.handler({ agent, rawInput: ' off' });
  assert.match(off.text, /Persistent work: OFF/);
  assert.match(await waiting, /^Woke: persistent mode turned off;/);
  assert.equal(agent.masked, false);
  assert.equal(harness.registry.get('persistent_time', agent), undefined);
});

test('failed activation does not leave a false ON state and can be retried', { skip }, () => {
  const harness = makeHarness();
  const agent = makeAgent('failed-activation');
  const command = rawInput => harness.commands.get('persistent').handler({ agent, rawInput });
  const restrict = agent.ctx.tools.restrict;
  agent.ctx.tools.restrict = () => { throw new Error('scope unavailable'); };
  assert.throws(() => command('on'), /scope unavailable/);
  assert.match(command('status').text, /Persistent work: OFF/);
  assert.equal(harness.sections[0].text({ agent }), '');
  assert.equal(harness.registry.get('persistent_time', agent), undefined);
  agent.ctx.tools.restrict = restrict;
  assert.match(command('on').text, /Persistent work: ON/);
  assert.ok(harness.registry.get('persistent_time', agent));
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

test('sleep rejects with the same abort reason before and during a wait', { skip }, async () => {
  const harness = makeHarness();
  const agent = makeAgent('abort');
  harness.commands.get('persistent').handler({ agent, rawInput: 'on' });
  const sleep = harness.registry.get('persistent_sleep', agent);
  for (const reason of ['cancelled', { code: 'stop' }, new Error('cancelled'), null, undefined]) {
    for (const before of [true, false]) {
      const controller = new AbortController();
      const { signal } = controller;
      if (before) controller.abort(reason);
      const waiting = sleep.execute({ duration_ms: 5000 }, { agent, signal });
      if (!before) controller.abort(reason);
      await assert.rejects(waiting, cause => cause === signal.reason);
    }
  }
});

test('sleep cleanup isolates agents and removes completed waits', { skip }, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const harness = makeHarness();
  const a = makeAgent('a');
  const b = makeAgent('b');
  for (const agent of [a, b]) harness.commands.get('persistent').handler({ agent, rawInput: 'on' });
  const { signal } = new AbortController();
  const sleep = agent => harness.registry.get('persistent_sleep', agent).execute({ duration_ms: 100 }, { agent, signal });
  const first = sleep(a), second = sleep(a), other = sleep(b);
  harness.emit('agent/inbox/inserted', { agent: a });
  assert.match(await first, /^Woke: new input;/);
  assert.match(await second, /^Woke: new input;/);
  assert.equal(getEventListeners(signal, 'abort').length, 1);
  t.mock.timers.tick(100);
  assert.match(await other, /^Woke: timer elapsed;/);
  assert.equal(getEventListeners(signal, 'abort').length, 0);

  const disposed = sleep(a), unloaded = sleep(b);
  harness.emit('agent/disposed', { agent: a });
  await assert.rejects(disposed, /disposed/);
  for (const cleanup of harness.cleanups.reverse()) cleanup();
  await assert.rejects(unloaded, /unloaded/);
  assert.equal(getEventListeners(signal, 'abort').length, 0);
});

test('only a model request renews the window; a fresh turn resets both clocks', { skip }, async t => {
  const t0 = Date.UTC(2026, 11, 16);
  let now = t0;
  t.mock.method(Date, 'now', () => now);
  const harness = makeHarness();
  const agent = makeAgent('persistent-turn-session');
  harness.emit('agent/created', { agent });
  const command = rawInput => harness.commands.get('persistent').handler({ agent, rawInput }).text;
  command('on');
  const context = harness.contexts.find(value => value.name === 'dsh-persistent:budget');
  const time = harness.registry.get('persistent_time', agent);
  const deadline = formatUtc(t0 + WINDOW_MS);
  now += WINDOW_MS / 2;
  assert.ok(command('status').includes(deadline));
  assert.ok(command('on').includes(deadline));
  assert.ok((await time.execute({}, { agent })).includes('Remaining budget: 12h 0m'));
  assert.ok(context.text({ agent }).includes(deadline));

  const [request] = harness.handlers.get('agent/request');
  const config = Object.freeze({ provider: 'provider', model: 'model' });
  const next = async () => config;
  assert.equal(await request({ agent, signal: AbortSignal.abort() }, next), config);
  assert.ok(command('status').includes(deadline));
  now += 60_000;
  assert.equal(await request({ agent, signal: new AbortController().signal }, next), config);
  const renewed = context.text({ agent });
  assert.ok(renewed.includes(`Task started: ${formatUtc(t0)}`));
  assert.ok(renewed.includes(`Task deadline: ${formatUtc(now + WINDOW_MS)}`));
  assert.ok(command('status').includes(`任务开始: ${formatUtc(t0)}`));
  assert.ok(command('status').includes(`预算窗口开始: ${formatUtc(now)}`));

  now += 60_000;
  harness.emit('session/event', { id: agent.id }, { type: 'turn/start' });
  const fresh = context.text({ agent });
  assert.ok(fresh.includes(`Task started: ${formatUtc(now)}`));
  assert.ok(fresh.includes(`Task deadline: ${formatUtc(now + WINDOW_MS)}`));
  assert.ok(command('status').includes(`预算窗口开始: ${formatUtc(now)}`));
});

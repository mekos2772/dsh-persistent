import test from 'node:test';
import assert from 'node:assert/strict';
import { slider } from './helpers/slider.mjs';

test('manual command outcomes are visible while internal menu reads stay quiet', async t => {
  const ui = slider(t);
  const view = (text, kind = 'success') => ui.commandView({ node: { outcome: { kind, text } } });
  assert.equal(view('Persistent work: ON'), null);
  assert.equal(view('Persistent work: OFF'), null);
  const status = 'Persistent work: ON\n任务开始: 2026-12-30';
  assert.equal(view(status)?.children[0], status);
  assert.equal(view('invalid', 'error')?.props.role, 'alert');
  const execute = ui.remote.commands.execute;
  const submitted = [];
  ui.remote.commands.execute = (id, command) => { submitted.push(command); return execute(id, command); };
  await ui.open();
  assert.deepEqual(submitted, ['/persistent --ui status']);
});

test('opening the menu again observes an external slash command', async t => {
  const ui = slider(t);
  await ui.open();
  ui.close();
  ui.setMode(true);
  await ui.open();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
  assert.deepEqual(ui.calls, ['status', 'status']);
});

test('unknown mode keeps the native menu available and allows retry', async t => {
  const ui = slider(t, { on: true });
  const execute = ui.remote.commands.execute;
  ui.remote.commands.execute = async () => ({ ok: true, value: { result: { text: 'unexpected response' } } });
  await ui.open();
  assert.ok(ui.find('dp-slider-track'));
  assert.equal(ui.find('dp-slider-infinity'), undefined);
  ui.remote.commands.execute = execute;
  assert.equal(ui.find('dp-slider-retry').props.role, 'menuitem');
  ui.find('dp-slider-retry').props.onClick();
  ui.render();
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
});

test('switching session does not let the previous state control the new one', async t => {
  const ui = slider(t, { on: true });
  await ui.open();
  ui.props.sessionId = 'b';
  ui.setMode(false);
  ui.render();
  assert.equal(ui.find('dp-slider-infinity')?.props['aria-checked'], undefined);
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], false);
});

test('read-only children do not query mode or expose selection controls', async t => {
  const ui = slider(t);
  let reads = 0;
  ui.remote.models.catalog = async () => { reads++; return { ok: false }; };
  ui.props.useSession = select => select({ subagent: { address: { mode: 'one-shot' } } });
  await ui.open();
  assert.equal(reads, 0);
  assert.equal(ui.find('dp-slider'), undefined);
  assert.deepEqual(ui.calls, []);
});

test('continuable children select only through their own host route', async t => {
  const ui = slider(t);
  ui.props.useSession = select => select({ subagent: { address: { mode: 'continuable' } } });
  ui.remote.subagents = { selectModelByUser: async request => {
    ui.calls.push({ ...request });
    ui.selection.reasoningEffort = request.reasoningEffort;
    return { ok: true };
  } };
  await ui.open();
  assert.equal(ui.find('dp-slider-infinity'), undefined);
  ui.key('End');
  await ui.tick(400);
  assert.deepEqual(ui.calls, [{
    childSessionId: 'a', provider: 'provider', model: 'model', reasoningEffort: 'max',
  }]);
});

test('a malformed mode confirmation triggers a fresh read instead of lighting the switch', async t => {
  const ui = slider(t, { tier: 'max' });
  const execute = ui.remote.commands.execute;
  ui.remote.commands.execute = (id, command) => command.endsWith(' on')
    ? Promise.resolve({ ok: true, value: { result: { text: 'Persistent work: ONLY' } } }) : execute(id, command);
  await ui.open();
  ui.infinity();
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], false);
  assert.deepEqual(ui.calls, ['status', 'status']);
});

test('dragging to the right edge selects Max without activating Persistent', async t => {
  const ui = slider(t);
  await ui.open();
  ui.down(26);
  ui.fire('pointerup', 251);
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'select max']);
  assert.equal(ui.find('dp-slider-track').props['aria-valuemax'], 2);
});

test('End and ArrowRight stop at the last ordinary tier', async t => {
  const ui = slider(t);
  await ui.open();
  ui.key('End');
  await ui.tick(400);
  ui.key('ArrowRight');
  await ui.tick(400);
  assert.deepEqual(ui.calls, ['status', 'select max']);
});

test('Enter and Space without a preview leave Persistent unchanged', async t => {
  const ui = slider(t, { on: true, tier: 'max' });
  await ui.open();
  ui.key('Enter');
  ui.key(' ');
  await ui.flush();
  assert.deepEqual(ui.calls, ['status']);
});

test('slash-command activation keeps the projected effort visible', async t => {
  const ui = slider(t, { on: true });
  await ui.open();
  assert.equal(ui.find('dp-slider-track').props['aria-valuetext'], 'low');
  assert.equal(ui.find('dp-slider-track').props.style['--dp-progress'], '0%');
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
  ui.key('ArrowRight');
  ui.key('Enter');
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'select medium', 'off']);
});

test('only the infinity button combines Max with Persistent; toggling off retains Max', async t => {
  const ui = slider(t);
  await ui.open();
  ui.infinity();
  await ui.flush();
  ui.infinity();
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'select max', 'on', 'off']);
  assert.equal(ui.selection.reasoningEffort, 'max');
});

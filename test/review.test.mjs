import test from 'node:test';
import assert from 'node:assert/strict';
import { slider } from './helpers/slider.mjs';

test('read-only discovery avoids command records, refreshes after external changes and reuses the host catalog', async t => {
  const ui = slider(t);
  let active = false;
  let readCount = 0;
  const { value } = await ui.remote.models.catalog();
  ui.remote.models.catalog = () => assert.fail('should reuse the shared catalog');
  ui.directories.readCatalog = async () => ({ status: 'ready', value });
  ui.remote.commands.list = async id => {
    assert.equal(id, 'a');
    readCount++;
    return { ok: true, value: [{ name: 'persistent', definitionId: `dsh-persistent:${active ? 'on' : 'off'}` }] };
  };
  await ui.open();
  assert.ok(ui.find('dp-slider-track'));
  assert.deepEqual(ui.calls, []);
  active = true;
  ui.commandsChanged();
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
  assert.equal(readCount, 2);
  ui.key('End');
  await ui.tick(400);
  assert.deepEqual(ui.calls, ['select max', 'off']);
});

for (const [tier, direction] of [
  ['max', 'ArrowRight'], ['max', 'ArrowUp'], ['max', 'End'],
  ['low', 'ArrowLeft'], ['low', 'ArrowDown'], ['low', 'Home'],
]) {
  test(`${direction} at ${tier} cannot deactivate Persistent without moving`, async t => {
    const ui = slider(t, { tier, on: true });
    await ui.open();
    ui.key(direction);
    await ui.tick(400);
    assert.deepEqual(ui.calls, ['status']);
    assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
  });
}

test('a boundary key does not discard an existing preview', async t => {
  const ui = slider(t, { tier: 'medium', on: true });
  await ui.open();
  ui.key('ArrowRight');
  ui.key('ArrowRight');
  await ui.tick(400);
  assert.deepEqual(ui.calls, ['status', 'select max', 'off']);
});

test('status timeout allows ordinary effort selection and a fresh retry', async t => {
  const ui = slider(t);
  const execute = ui.remote.commands.execute;
  let finish;
  ui.remote.commands.execute = () => new Promise(resolve => { finish = resolve; });
  await ui.open();
  await ui.tick(2500);
  assert.ok(ui.find('dp-slider-retry'));
  assert.ok(ui.find('dp-slider-track'));
  ui.key('End');
  await ui.tick(400);
  assert.deepEqual(ui.calls, ['select max']);
  assert.match(ui.find('dp-slider-status').children[0], /effortOnly/);
  ui.remote.commands.execute = execute;
  ui.find('dp-slider-retry').props.onClick();
  await ui.flush();
  finish({ ok: true, value: { result: { text: 'Persistent work: ON' } } });
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], false);
});

test('failed retries keep the same keyboard control mounted and suppress double clicks', async t => {
  const ui = slider(t);
  let requests = 0;
  ui.remote.commands.list = async () => { requests++; throw new Error('unavailable'); };
  await ui.open();
  ui.find('dp-slider-retry').props.onClick();
  ui.render();
  const pending = ui.find('dp-slider-retry');
  assert.equal(pending.props['aria-disabled'], true);
  pending.props.onClick();
  await ui.flush();
  assert.equal(requests, 2);
  assert.equal(ui.find('dp-slider-retry').props['aria-disabled'], false);
});

test('catalog timeout degrades to mode-only; a late catalog cannot change the interaction', async t => {
  const ui = slider(t);
  const value = await ui.remote.models.catalog();
  let finish;
  ui.remote.models.catalog = () => new Promise(resolve => { finish = resolve; });
  await ui.open();
  await ui.tick(2500);
  ui.infinity();
  await ui.flush();
  finish(value);
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'on']);
  assert.equal(ui.find('dp-slider-track'), undefined);
});

test('a late host activation must settle before a newer ordinary selection turns it off', async t => {
  const ui = slider(t, { tier: 'max' });
  const execute = ui.remote.commands.execute;
  let finish;
  ui.remote.commands.execute = (id, line) => line.endsWith(' on')
    ? new Promise(resolve => { finish = () => resolve(execute(id, line)); }) : execute(id, line);
  await ui.open();
  ui.infinity();
  await ui.flush();
  await ui.tick(2500);
  assert.notEqual(ui.find('dp-slider-infinity')?.props['aria-checked'], false);
  ui.key('Home');
  await ui.tick(400);
  assert.equal(ui.selection.reasoningEffort, 'low');
  finish();
  await ui.flush();
  assert.deepEqual(ui.calls.filter(x => x === 'on' || x === 'off'), ['on', 'off']);
  ui.close();
  await ui.open();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], false);
});

test('reopening while a timed-out write settles reconciles actual host state', async t => {
  const ui = slider(t, { tier: 'max' });
  const execute = ui.remote.commands.execute;
  let finish;
  ui.remote.commands.execute = (id, line) => line.endsWith(' on')
    ? new Promise(resolve => { finish = () => resolve(execute(id, line)); }) : execute(id, line);
  await ui.open();
  ui.infinity();
  await ui.flush();
  assert.equal(ui.find('dp-slider').props['aria-busy'], true);
  await ui.tick(2500);
  ui.close();
  await ui.open();
  finish();
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
});

test('a changed same-model projection cancels a stale keyboard timer', async t => {
  const ui = slider(t);
  await ui.open();
  ui.key('ArrowRight');
  ui.selection.reasoningEffort = 'max';
  await ui.flush();
  await ui.tick(400);
  assert.equal(ui.selection.reasoningEffort, 'max');
});

test('a missing command cannot be mistaken for a known off state', async t => {
  const ui = slider(t);
  ui.remote.commands.list = async () => ({ ok: true, value: [] });
  await ui.open();
  assert.ok(ui.find('dp-slider-retry'));
  assert.equal(ui.find('dp-slider-infinity'), undefined);
  assert.deepEqual(ui.calls, []);
});

test('a timed-out combined change clears its warning after a late confirmed activation', async t => {
  const ui = slider(t);
  const execute = ui.remote.commands.execute;
  let finish;
  ui.remote.commands.execute = (id, line) => line.endsWith(' on')
    ? new Promise(resolve => { finish = () => resolve(execute(id, line)); }) : execute(id, line);
  await ui.open();
  ui.infinity();
  await ui.flush();
  await ui.tick(2500);
  assert.match(ui.find('dp-slider-status').children[0], /partialChange/);
  finish();
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
  assert.equal(ui.find('dp-slider-status'), undefined);
  assert.deepEqual(ui.calls, ['status', 'select max', 'on', 'status']);
});

test('mode-only saves explain their own pending state and timeout', async t => {
  const ui = slider(t);
  ui.remote.models.catalog = async () => ({ ok: true, value: { groups: [] } });
  await ui.open();
  const execute = ui.remote.commands.execute;
  ui.remote.commands.execute = (id, line) => line.endsWith(' on') ? new Promise(() => {}) : execute(id, line);
  ui.infinity();
  await ui.flush();
  assert.equal(ui.find('dp-slider').props['aria-busy'], true);
  assert.match(ui.find('dp-slider-status').children[0], /enabling/);
  await ui.tick(2500);
  assert.match(ui.find('dp-slider-status').children[0], /modeUnconfirmed/);
});

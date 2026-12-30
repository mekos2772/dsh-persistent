import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { slider } from './helpers/slider.mjs';

function delaySelection(ui) {
  let resolve;
  const result = new Promise(done => { resolve = done; });
  ui.remote.session.selectModel = () => result;
  return () => {
    ui.selection.reasoningEffort = 'max';
    resolve({ ok: true });
  };
}

for (const cause of ['timeout', 'unmount', 'session change']) {
  test(`a late model response after ${cause} cannot start a mode command`, async t => {
    const ui = slider(t);
    await ui.open();
    const finish = delaySelection(ui);
    ui.infinity();
    if (cause === 'timeout') await ui.tick(2500);
    if (cause === 'unmount') ui.close();
    if (cause === 'session change') { ui.props.sessionId = 'b'; await ui.flush(); }
    finish();
    await setImmediate();
    assert.ok(!ui.calls.includes('on'));
  });
}

test('mode command waits for the model projection as well as the RPC', async t => {
  const ui = slider(t);
  await ui.open();
  ui.remote.session.selectModel = async () => ({ ok: true });
  ui.infinity();
  await ui.flush();
  assert.deepEqual(ui.calls, ['status']);
  assert.equal(ui.find('dp-slider-track').props['data-pending'], true);
  ui.selection.reasoningEffort = 'max';
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'on']);
  assert.equal(ui.find('dp-slider-track').props['data-pending'], false);
});

test('a failed second step reports partial success and refreshes mode', async t => {
  const ui = slider(t);
  await ui.open();
  const execute = ui.remote.commands.execute;
  ui.remote.commands.execute = (id, command) => command.endsWith(' on')
    ? Promise.resolve({ ok: false, error: { code: 'busy', message: 'retry' } }) : execute(id, command);
  ui.infinity();
  await ui.flush();
  assert.equal(ui.selection.reasoningEffort, 'max');
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], false);
  assert.match(ui.find('dp-slider-status').children[0], /partialChange/);
  assert.deepEqual(ui.calls, ['status', 'select max', 'status']);
});

test('a late mode response cannot overwrite a newer selection', async t => {
  const ui = slider(t, { tier: 'max' });
  await ui.open();
  let finish;
  const execute = ui.remote.commands.execute;
  ui.remote.commands.execute = (id, command) => command.endsWith(' on')
    ? new Promise(resolve => { finish = resolve; }) : execute(id, command);
  ui.infinity();
  await ui.flush();
  await ui.tick(2500);
  ui.key('Home');
  await ui.tick(400);
  finish({ ok: true, value: { result: { kind: 'success', text: 'Persistent work: ON' } } });
  await ui.flush();
  assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], false);
  assert.equal(ui.selection.reasoningEffort, 'low');
});

test('Escape releases the drag and pointerup does not commit', async t => {
  const ui = slider(t);
  await ui.open();
  ui.down(126);
  ui.key('Escape');
  assert.equal(ui.track.captured, undefined);
  ui.fire('pointerup', 226);
  await ui.flush();
  assert.deepEqual(ui.calls, ['status']);
});

test('a drag supersedes keyboard preview and ignores secondary pointers', async t => {
  const ui = slider(t);
  await ui.open();
  ui.key('ArrowRight');
  ui.down(26);
  ui.down(126, 2);
  ui.fire('pointerup', 126, 2);
  await ui.tick(400);
  assert.deepEqual(ui.calls, ['status']);
  ui.fire('pointerup', 226);
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'select max']);
});

for (const cause of ['lock', 'blur', 'switch session']) {
  test(`${cause} cancels the keyboard timer`, async t => {
    const ui = slider(t);
    await ui.open();
    ui.key('ArrowRight');
    if (cause === 'lock') ui.props.locked = true;
    if (cause === 'blur') ui.fire('blur');
    if (cause === 'switch session') ui.props.sessionId = 'b';
    await ui.flush();
    await ui.tick(400);
    assert.equal(ui.selection.reasoningEffort, 'low');
  });
}

test('single tier and Auto remain selectable via native buttons', async t => {
  const ui = slider(t);
  const catalog = await ui.remote.models.catalog();
  catalog.value.groups[0].models[0].reasoning.efforts = [{ id: 'high', name: 'High' }];
  ui.selection.reasoningEffort = undefined;
  await ui.open();
  const single = ui.find('dp-slider-auto dp-slider-single');
  assert.equal(single.type, 'button');
  assert.equal(single.props.role, 'menuitemradio');
  assert.equal(single.props['aria-checked'], false);
  single.props.onClick();
  await ui.flush();
  assert.equal(ui.selection.reasoningEffort, 'high');
  const auto = ui.find('dp-slider-auto');
  assert.equal(auto.props.role, 'menuitemradio');
  assert.equal(auto.props['aria-checked'], false);
  auto.props.onClick();
  await ui.flush();
  assert.equal(ui.selection.reasoningEffort, undefined);
  assert.equal(ui.find('dp-slider-auto').props['aria-checked'], true);
});

test('host menu navigation can enter the slider without committing a selection', async t => {
  const ui = slider(t);
  const catalog = await ui.remote.models.catalog();
  catalog.value.groups[0].models[0].reasoning.defaultEffort = 'low';
  await ui.open();
  let focused = false;
  ui.track.focus = () => { focused = true; };
  const entry = ui.find('dp-slider-badge');
  assert.equal(entry.type, 'button');
  assert.equal(entry.props.role, 'menuitem');
  entry.props.onClick();
  assert.equal(focused, true);
  const toggle = ui.find('dp-slider-infinity');
  assert.equal(toggle.props.role, 'switch');
  assert.equal(toggle.props['aria-checked'], false);
  ui.key('ArrowRight');
  ui.find('dp-slider-track').props.onBlur();
  await ui.tick(400);
  assert.deepEqual(ui.calls, ['status']);
});

test('a pending change keeps the focused switch mounted without accepting another click', async t => {
  const ui = slider(t);
  await ui.open();
  const finish = delaySelection(ui);
  ui.infinity();
  const toggle = ui.find('dp-slider-infinity');
  assert.equal(toggle.props.disabled, false);
  assert.equal(toggle.props['aria-disabled'], true);
  ui.infinity();
  finish();
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'on']);
});

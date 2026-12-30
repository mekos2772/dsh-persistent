import test from 'node:test';
import assert from 'node:assert/strict';
import { slider } from './helpers/slider.mjs';

for (const scenario of [
  'no reasoning', 'empty efforts', 'missing model', 'catalog failure', 'unknown effort',
  'invalid tiers', 'no selection', 'malformed catalog', 'duplicate IDs', 'missing tier name',
]) {
  test(`mode remains usable without model writes: ${scenario}`, async t => {
    const ui = slider(t);
    const { value } = await ui.remote.models.catalog();
    const model = value.groups[0].models[0];
    if (scenario === 'no reasoning') delete model.reasoning;
    if (scenario === 'empty efforts') model.reasoning.efforts = [];
    if (scenario === 'missing model') ui.selection.model = 'not-listed';
    if (scenario === 'catalog failure') ui.remote.models.catalog = async () => { throw new Error('unavailable'); };
    if (scenario === 'unknown effort') ui.selection.reasoningEffort = 'legacy-tier';
    if (scenario === 'invalid tiers') model.reasoning.efforts = [{ id: 'low', name: 'Low' }, { name: 'Invalid' }];
    if (scenario === 'no selection') ui.props.useProjection = () => ({ next: null });
    if (scenario === 'malformed catalog') ui.remote.models.catalog = async () => ({ ok: true, value: { groups: {} } });
    if (scenario === 'duplicate IDs') model.reasoning.efforts[2].id = 'low';
    if (scenario === 'missing tier name') delete model.reasoning.efforts[2].name;
    const original = { ...ui.selection };
    await ui.open();
    assert.ok(ui.find('dp-slider-infinity'));
    assert.equal(ui.find('dp-slider-track'), undefined);
    assert.equal(ui.find('dp-slider-auto'), undefined);
    ui.infinity();
    await ui.flush();
    assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], true);
    ui.infinity();
    await ui.flush();
    assert.equal(ui.find('dp-slider-infinity').props['aria-checked'], false);
    assert.deepEqual(ui.calls, ['status', 'on', 'off']);
    assert.deepEqual(ui.selection, original);
  });
}

test('provider-specific tiers use catalog order, not English names or a hardcoded max', async t => {
  const ui = slider(t, { tier: 'off' });
  const { value } = await ui.remote.models.catalog();
  value.groups[0].models[0].reasoning.efforts = [
    { id: 'off', name: '关闭' }, { id: 'deep:beta', name: '深入' }, { id: 'effort-9', name: '最高' },
  ];
  await ui.open();
  assert.equal(ui.find('dp-slider-track').props['aria-valuetext'], '关闭');
  ui.infinity();
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'select effort-9', 'on']);
});

test('switching to an unranked model keeps the active switch and never rewrites the new model', async t => {
  const ui = slider(t, { on: true });
  const { value } = await ui.remote.models.catalog();
  value.groups[0].models.push({ id: 'plain' });
  ui.remote.models.catalog = async () => ({ ok: true, value });
  await ui.open();
  ui.key('End');
  ui.selection.model = 'plain';
  delete ui.selection.reasoningEffort;
  await ui.flush();
  await ui.tick(400);
  assert.equal(ui.find('dp-slider-infinity')?.props['aria-checked'], true);
  ui.infinity();
  await ui.flush();
  assert.deepEqual(ui.calls, ['status', 'off']);
  assert.equal(ui.selection.model, 'plain');
});

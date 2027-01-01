import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../client.js', import.meta.url), 'utf8');

// Exercise the registered slot and its event handlers without installing the desktop host.
// Only the hooks used by this slot are simulated; layout and focus need a real browser.
export function slider(t, { on = false, tier = 'low' } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const model = { id: 'model', reasoning: { efforts: ['low', 'medium', 'max'].map(id => ({ id, name: id })) } };
  const selection = { provider: 'provider', model: model.id, reasoningEffort: tier };
  const directories = {};
  let commandsChanged;
  const remote = {
    $on(name, fn) { if (name === 'commands/change') commandsChanged = fn; },
    models: { catalog: async () => ({ ok: true, value: { groups: [{ id: selection.provider, models: [model] }] } }) },
    session: { selectModel: async request => {
      calls.push(`select ${request.reasoningEffort}`);
      selection.reasoningEffort = request.reasoningEffort;
      return { ok: true, value: { selected: { ...selection } } };
    } },
    commands: { execute: async (_sessionId, command) => {
      const action = command.split(' ').at(-1);
      calls.push(action);
      if (action !== 'status') on = action === 'on';
      return { ok: true, value: { result: { kind: 'success', text: `Persistent work: ${on ? 'ON' : 'OFF'}` } } };
    } },
  };
  const props = {
    sessionId: 'a', locked: false, t: key => key,
    useProjection: () => ({ next: selection }), useSession: select => select({}),
  };
  const listeners = new Map();
  let plugin, component, commandView, root, cursor, dirty;
  const hooks = [], effects = [];
  function memo(create, deps) {
    const index = cursor++;
    const old = hooks[index];
    if (!old || deps.some((item, i) => !Object.is(item, old.deps[i]))) {
      hooks[index] = { deps, value: create(old) };
    }
    return hooks[index].value;
  }
  const React = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useMemo: memo, useCallback: (fn, deps) => memo(() => fn, deps),
    useRef: value => memo(() => ({ current: value }), []),
    useState(initial) {
      const state = memo(() => ({ value: initial }), []);
      return [state.value, value => {
        if (!Object.is(state.value, value)) { state.value = value; dirty = true; }
      }];
    },
    useEffect(fn, deps) {
      const slot = memo(old => {
        effects.push(() => { old?.value.cleanup?.(); slot.cleanup = fn(); });
        return {};
      }, deps);
    },
  };
  const window = {
    __ModuleLoader__: { load: ({ factory }) => { plugin = factory(() => React); } },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => listeners.get(type)?.delete(fn),
  };
  runInNewContext(source, { window, Error, setTimeout, clearTimeout,
    requestAnimationFrame: fn => setTimeout(fn, 16), cancelAnimationFrame: clearTimeout }, { filename: 'client.js' });
  plugin.apply({ remote, get: key => key === 'modelDirectories' ? directories : undefined, effect() {}, slots: {
    inject: (_, fn) => fn(), register(def, entry) {
      if (def.name === 'conversation.input.model.options') component = entry(props).children.at(-1).type;
      if (def.name === 'conversation.chat.commandview') commandView = entry;
    },
  } });
  const track = {
    clientWidth: 252, dataset: {}, getBoundingClientRect: () => ({ left: 0, width: 252 }),
    setPointerCapture(id) { this.captured = id; }, hasPointerCapture(id) { return this.captured === id; },
    releasePointerCapture() { this.captured = undefined; },
  };
  function find(className, node = root) {
    if (node?.props?.className === className) return node;
    for (const child of node?.children ?? []) {
      if (!child) continue;
      const match = find(className, child);
      if (match) return match;
    }
  }
  function render() {
    do {
      cursor = 0;
      dirty = false;
      root = component(props);
      const sliderTrack = find('dp-slider-track');
      if (sliderTrack) sliderTrack.props.ref.current = track;
      for (const effect of effects.splice(0)) effect();
    } while (dirty);
  }
  function close() {
    for (const hook of hooks.splice(0)) hook.value?.cleanup?.();
    root = null;
  }
  t.after(close);
  const event = { currentTarget: track, button: 0, pointerId: 1, preventDefault() {}, stopPropagation() {} };
  return {
    calls, remote, props, selection, track, find, render, close, commandView,
    directories, commandsChanged: () => commandsChanged(),
    setMode(value) { on = value; },
    async flush() {
      // A catalog response can start a second request in the next effect.
      do { render(); await setImmediate(); } while (dirty);
      render();
    },
    async open() { render(); await this.flush(); },
    async tick(ms) { t.mock.timers.tick(ms); await this.flush(); },
    key(key) { find('dp-slider-track').props.onKeyDown({ ...event, key }); render(); },
    infinity() { find('dp-slider-infinity').props.onClick(); render(); },
    down(clientX, pointerId = 1) { find('dp-slider-track').props.onPointerDown({ ...event, clientX, pointerId }); render(); },
    fire(type, clientX, pointerId = 1) {
      for (const fn of listeners.get(type) ?? []) fn({ ...event, clientX, pointerId });
      render();
    },
  };
}

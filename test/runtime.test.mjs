import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const install = process.env.DSH_INSTALL_DIR;
const skip = install ? false : 'DSH_INSTALL_DIR is not set';

// Use the real DSH command, session, prompt, agent loop and tool pipeline. Only
// storage and the model transport are local stand-ins. No profile or API keys.
async function runtime(t, allow) {
  const sdk = createRequire(resolve(install, 'package.json'));
  const dsh = name => sdk(`@deepseek-ai/dsh-${name}`);
  const { Context, Service } = sdk('@deepseek-ai/cordis');
  const { ArraySessionData, SessionDataService } = dsh('session-data');
  const { createUserMessage } = dsh('llm');
  const { defineTool } = dsh('tools');
  class MemoryData extends SessionDataService {
    async createData(header) {
      return new ArraySessionData({ header, inheritedEventCount: 0, events: [] }, this);
    }
  }
  const requests = [];
  const errors = [];
  let nextTool;
  class OfflineModel extends Service {
    constructor(ctx) { super(ctx, 'llm'); }
    async prepareCall(config) {
      return { config, adapterDefaults: {}, stream: reply };
    }
  }
  async function* reply(request) {
    requests.push(request);
    const block = nextTool
      ? { type: 'tool-call', id: `call-${requests.length}`, name: nextTool.name, arguments: JSON.stringify(nextTool.args) }
      : { type: 'text', text: 'Done.' };
    nextTool = undefined;
    yield { type: 'block-start', index: 0, blockType: block.type };
    yield { type: 'block-end', index: 0, block };
    yield { type: 'finish', reason: { kind: block.type === 'text' ? 'stop' : 'tool-calls' } };
  }

  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(MemoryData);
  for (const name of ['session-store', 'session-projection', 'agent', 'system-prompt', 'tools']) {
    await ctx.plugin(dsh(name).default);
  }
  await ctx.plugin(dsh('tool-registry-native'), { allow });
  await ctx.plugin(OfflineModel);
  await ctx.plugin(dsh('commands').default);
  await ctx.plugin(dsh('agent-loop').default);
  await ctx.plugin(await import('../index.js'));
  ctx.on('agent/error', ({ error }) => errors.push(error));
  ctx.tools.register(defineTool({
    name: 'ask_user_question', description: 'Fixture', parameters: {},
    output: { schema: { type: 'string' }, render: () => [] }, async execute() { return 'unused'; },
  }));
  const { agent } = await ctx.agents.create({
    sessionId: 'offline-session', agentOptions: { provider: 'local', model: 'plain' },
  });
  const commandEvents = [];
  ctx.on('session/event', (_, e) => {
    if (e.type.startsWith('command/')) commandEvents.push(e.type);
  }, { global: true });
  return {
    agent,
    commandEvents,
    descriptor: (target = agent) => ctx.commands.list(target).find(c => c.name === 'persistent'),
    createOther: async () => (await ctx.agents.create({
      sessionId: 'other-session', agentOptions: { provider: 'local', model: 'plain' },
    })).agent,
    async command(action) {
      const execution = await ctx.commands.execute(agent, `/persistent ${action}`, [], new AbortController().signal);
      assert.equal(execution?.result.kind, 'success', execution?.result.text);
      return execution.result.text;
    },
    async turn(name, args = {}) {
      const from = requests.length;
      nextTool = name && { name, args };
      agent.followup(createUserMessage({ content: [{ type: 'text', text: 'Run fixture.' }], source: { kind: 'user' } }));
      await agent.whenIdle();
      if (errors.length) throw errors[0];
      return requests.slice(from);
    },
  };
}

const names = request => (request.tools ?? []).map(tool => tool.name).sort();
const text = message => message.content.map(block => block.text).join('\n');
const latest = (request, role) => text(request.messages.findLast(message => message.role === role));

test('read-only mode discovery is scoped, reversible, and writes no history', { skip }, async t => {
  const app = await runtime(t);
  const other = await app.createOther();
  assert.equal(app.descriptor().definitionId, 'dsh-persistent:off');
  assert.deepEqual(app.commandEvents, []);
  await app.command('on');
  await app.command('on');
  assert.equal(app.descriptor().definitionId, 'dsh-persistent:on');
  assert.equal(app.descriptor(other).definitionId, 'dsh-persistent:off');
  await app.command('off');
  assert.equal(app.descriptor().definitionId, 'dsh-persistent:off');
  assert.deepEqual(app.commandEvents, Array(3).fill(['command/run', 'command/done']).flat());
});

test('DSH delivers Persistent across model changes, executes tools and retracts it on off', { skip }, async t => {
  const app = await runtime(t);
  const [before] = await app.turn();
  assert.deepEqual(names(before), ['ask_user_question']);
  assert.doesNotMatch(latest(before, 'system'), /Persistent work mode/);
  assert.equal(await app.command('--ui status'), 'Persistent work: OFF');
  assert.equal(await app.command('--ui on'), 'Persistent work: ON');
  assert.match(await app.command('status'), /Persistent work: ON\n任务开始:/);
  const requests = await app.turn('persistent_time');
  assert.equal(requests.length, 2);
  const [active, continued] = requests;
  assert.equal(active.model, 'plain');
  assert.equal(active.reasoningEffort, undefined);
  assert.deepEqual(names(active), ['persistent_sleep', 'persistent_time']);
  assert.match(latest(active, 'system'), /Persistent work mode/);
  assert.match(latest(active, 'system'), /persistent_sleep/);
  assert.match(latest(active, 'system'), /persistent_time/);
  assert.match(latest(active, 'user'), /Task deadline:/);
  assert.match(latest(continued, 'tool'), /Remaining budget:/);

  const route = { provider: 'other', model: 'custom', reasoningEffort: 'deliberate-v2' };
  app.agent.model.select(route);
  const [switched, woke] = await app.turn('persistent_sleep', { duration_ms: 1 });
  assert.match(latest(woke, 'tool'), /Woke: timer elapsed/);
  for (const [key, value] of Object.entries(route)) assert.equal(switched[key], value);
  assert.deepEqual(names(switched), names(active));
  assert.match(latest(switched, 'system'), /Persistent work mode/);
  assert.equal(await app.command('--ui off'), 'Persistent work: OFF');
  assert.match(await app.command('status'), /Persistent work: OFF。/);
  const [off] = await app.turn();
  assert.deepEqual(names(off), ['ask_user_question']);
  assert.match(latest(off, 'system'), /no longer apply/);
  assert.doesNotMatch(latest(off, 'user'), /Persistent work mode is active/);
});

for (const allow of [[], ['persistent_time']]) {
  test(`DSH mode only advertises tools exposed by the root: ${allow.join() || 'none'}`, { skip }, async t => {
    const app = await runtime(t, allow);
    const response = await app.command('on');
    const [request] = await app.turn();
    assert.deepEqual(names(request), allow);
    const instructions = latest(request, 'system') + latest(request, 'user');
    assert.match(instructions, /Persistent work mode/);
    assert.doesNotMatch(instructions + response, /persistent_sleep/);
    assert.equal(instructions.includes('persistent_time'), allow.includes('persistent_time'));
  });
}

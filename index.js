/**
 * ThinkShift-style reasoning slider and harness-level Persistent work mode.
 * Persistent state is per Agent and process-local; the session command is the
 * single operation entry point used by both slash commands and the Client UI.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { MAX_SLEEP_MS, budgetOf, createState, formatRemaining, formatUtc, renewBudget } from './lib/time.js';
import { POLICY_TEXT, RETIREMENT_TEXT, budgetContext } from './lib/policy.js';

const root = process.env.DSH_INSTALL_DIR ?? (process.resourcesPath && join(process.resourcesPath, 'app.asar', 'dsh'));
const sdk = createRequire(root ? join(root, 'package.json') : import.meta.url);
const { defineTool } = sdk('@deepseek-ai/dsh-tools');
const { AgentToolRegistry } = sdk('@deepseek-ai/dsh-tools/pipeline');

const TIME_TOOL = 'persistent_time';
const SLEEP_TOOL = 'persistent_sleep';
const SLEEP_TIMEOUT_MS = MAX_SLEEP_MS + 30_000;
const ASK_TOOL = 'ask_user_question';

export const name = 'dsh-persistent';
export const inject = ['tools', 'systemPrompt'];

const TEXT_OUTPUT = {
  schema: { type: 'string' },
  render: (_args, text) => [{ type: 'text', text }],
};

export function apply(ctx) {
  const states = new Map();
  const waits = new Set();
  const masks = new Map();
  const registry = new AgentToolRegistry();

  function finishWaits(agent, outcome) {
    for (const wait of [...waits]) if (wait.agent === agent) wait.finish(outcome);
  }

  function syncAgent(agent) {
    const active = states.has(agent.id);
    const currentMask = masks.get(agent);
    if (active && currentMask === undefined) {
      masks.set(agent, agent.ctx.tools.restrict({ deny: [ASK_TOOL] }));
    } else if (!active && currentMask !== undefined) {
      masks.delete(agent);
      currentMask();
    }
    registry.set(agent, active ? [TIME_TOOL, SLEEP_TOOL] : []);
  }

  function activate(agent) {
    if (!states.has(agent.id)) {
      states.set(agent.id, createState(Date.now()));
      syncAgent(agent);
    }
    const state = states.get(agent.id);
    const budget = budgetOf(state, Date.now());
    return `Persistent work: ON\n任务截止时间: ${formatUtc(budget.deadlineAt)}（剩余 ${formatRemaining(budget.remainingMs)}）\n已启用 ${TIME_TOOL} / ${SLEEP_TOOL}，并隐藏 ask_user_question。现在可继续当前任务；用 /persistent off 关闭。\n模式只在当前 DSH 进程内有效，重启后需重新开启。它不会改变权限或审批。`;
  }

  function deactivate(agent) {
    if (!states.delete(agent.id)) return 'Persistent work: OFF。';
    finishWaits(agent, 'persistent mode turned off');
    syncAgent(agent);
    return 'Persistent work: OFF。Persistent 指令、时间工具和 ask_user_question 限制已撤销。';
  }

  function status(agent) {
    const state = states.get(agent.id);
    if (state === undefined) return 'Persistent work: OFF。用 /persistent on 开启。';
    const budget = budgetOf(state, Date.now());
    return [
      'Persistent work: ON',
      `任务开始: ${formatUtc(budget.startedAt)}`,
      `任务截止时间: ${formatUtc(budget.deadlineAt)}（剩余 ${formatRemaining(budget.remainingMs)}）`,
      '预算窗口 24 小时（墙钟）：新 turn 开始时重新计时；同一 turn 内经过 12 小时后，下一次模型请求重算 24 小时。',
      '状态只存在当前 DSH 进程中。',
    ].join('\n');
  }

  function runCommand(agent, rawInput) {
    const input = rawInput.trim().toLowerCase();
    const action = input === '' ? (states.has(agent.id) ? 'off' : 'on') : input;
    if (action === 'on') return { kind: 'success', text: activate(agent) };
    if (action === 'off') return { kind: 'success', text: deactivate(agent) };
    if (action === 'status') return { kind: 'success', text: status(agent) };
    return { kind: 'error', text: '用法：/persistent [on|off|status]。不带参数会在 on / off 间切换。' };
  }

  const timeTool = defineTool({
    name: TIME_TOOL,
    description: 'Return the current UTC time, task deadline, and remaining budget for ThinkShift Persistent work mode.',
    parameters: {},
    output: TEXT_OUTPUT,
    async execute(_args, exec) {
      const agent = exec.agent;
      if (agent === undefined) throw new Error(`${TIME_TOOL} requires a calling agent`);
      const state = states.get(agent.id);
      if (state === undefined) throw new Error('Persistent work mode is not active in this session');
      const budget = budgetOf(state, Date.now());
      return [
        `Current UTC time: ${formatUtc(Date.now())}`,
        `Task deadline: ${formatUtc(budget.deadlineAt)}`,
        `Remaining budget: ${formatRemaining(budget.remainingMs)}`,
      ].join('\n');
    },
  });

  const sleepTool = defineTool({
    name: SLEEP_TOOL,
    description: 'Wait in this same turn until the duration elapses, new user input arrives, or Persistent work mode is turned off.',
    parameters: {
      duration_ms: {
        type: 'integer',
        required: true,
        description: `Milliseconds to wait: 1–${MAX_SLEEP_MS} (at most 12 hours).`,
      },
    },
    timeoutMs: SLEEP_TIMEOUT_MS,
    output: TEXT_OUTPUT,
    async execute(args, exec) {
      const agent = exec.agent;
      if (agent === undefined) throw new Error(`${SLEEP_TOOL} requires a calling agent`);
      if (!states.has(agent.id)) throw new Error('Persistent work mode is not active in this session');
      const ms = args.duration_ms;
      if (!Number.isInteger(ms) || ms < 1 || ms > MAX_SLEEP_MS) {
        throw new Error(`duration_ms must be an integer from 1 to ${MAX_SLEEP_MS}`);
      }
      const signal = exec.signal;
      if (signal?.aborted) throw signal.reason ?? new Error(`${SLEEP_TOOL} aborted`);
      const started = Date.now();
      const outcome = await new Promise((resolve, reject) => {
        let timer;
        const wait = { agent, finish };
        const onAbort = () => finish(signal?.reason ?? new Error(`${SLEEP_TOOL} aborted`));
        function finish(result) {
          if (!waits.delete(wait)) return;
          clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
          if (result instanceof Error) reject(result);
          else resolve(result);
        }
        waits.add(wait);
        timer = setTimeout(() => finish('timer elapsed'), ms);
        signal?.addEventListener('abort', onAbort, { once: true });
        if (agent.inbox?.nextStep?.length || agent.inbox?.nextTurn?.length) finish('new input');
      });
      return `Woke: ${outcome}; elapsed_ms=${Date.now() - started}; ${formatUtc(Date.now())}`;
    },
  });

  ctx.effect(() => registry.register(timeTool), `Register ${TIME_TOOL}`);
  ctx.effect(() => registry.register(sleepTool), `Register ${SLEEP_TOOL}`);
  ctx.effect(() => ctx.tools.include(registry), 'ThinkShift Persistent: expose tool registry');

  ctx.systemPrompt.section({
    name: 'dsh-persistent:policy',
    retirement: RETIREMENT_TEXT,
    order: 550,
    interpolate: false,
    text: context => {
      const agent = context.agent;
      return agent !== undefined && states.has(agent.id) ? POLICY_TEXT : '';
    },
  });

  ctx.systemPrompt.context({
    name: 'dsh-persistent:budget',
    order: 130,
    required: true,
    interpolate: false,
    text: context => {
      const agent = context.agent;
      if (agent === undefined) return '';
      const state = states.get(agent.id);
      if (state === undefined) return '';
      return budgetContext(state, renewBudget(state, Date.now()));
    },
  });

  ctx.on('agent/created', ({ agent }) => { syncAgent(agent); }, { global: true });
  ctx.on('agent/disposed', ({ agent }) => {
    finishWaits(agent, new Error('the agent was disposed while sleeping'));
    const mask = masks.get(agent);
    masks.delete(agent);
    if (mask !== undefined) { try { mask(); } catch { /* agent scope may already be unwound */ } }
    registry.set(agent, []);
  }, { global: true });
  ctx.on('agent/inbox/inserted', ({ agent }) => { finishWaits(agent, 'new input'); }, { global: true });
  ctx.on('session/event', (session, event) => {
    if (event.type !== 'turn/start') return;
    const state = states.get(session.id);
    if (state !== undefined) state.startedAt = Date.now();
  }, { global: true });

  ctx.inject(['commands'], commandCtx => {
    commandCtx.commands.register({
      definitionId: 'dsh-persistent',
      name: 'persistent',
      description: '开启或关闭 Persistent work（同回合持续推进、时间工具、隐藏提问）',
      input: { hint: '[on|off|status]' },
      recordInput: false,
      handler: ({ agent, rawInput }) => runCommand(agent, rawInput),
    });
  });

  ctx.effect(() => () => {
    for (const wait of [...waits]) wait.finish(new Error('ThinkShift Persistent plugin unloaded'));
    waits.clear();
    for (const mask of [...masks.values()]) { try { mask(); } catch { /* agent scope may already be gone */ } }
    masks.clear();
    states.clear();
  }, 'ThinkShift Persistent: cleanup');
}

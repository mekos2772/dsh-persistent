/**
 * ThinkShift-style reasoning slider and harness-level Persistent work mode.
 * Persistent state is per Agent and process-local; the session command is the
 * single operation entry point used by both slash commands and the Client UI.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { MAX_SLEEP_MS, budgetOf, createState, formatRemaining, formatUtc, renewBudget } from './lib/time.js';
import { RETIREMENT_TEXT, budgetContext, policyForStep } from './lib/policy.js';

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
  const waits = new Map();
  const masks = new Map();
  const registry = new AgentToolRegistry();

  function finishWaits(agent, outcome) {
    for (const finish of waits.get(agent) ?? []) finish(outcome);
  }

  function enableTools(agent) {
    if (masks.has(agent)) return;
    const restore = agent.ctx.tools.restrict({ deny: [ASK_TOOL] });
    let unregister;
    try {
      registry.set(agent, [TIME_TOOL, SLEEP_TOOL]);
      // The active /persistent definition shadows the global one for this Agent
      // only. commands.list can then report the switch without a command/run.
      unregister = agent.ctx.get('commands')?.register(commandDefinition(true));
    } catch (error) {
      registry.set(agent, []);
      restore();
      throw error;
    }
    masks.set(agent, () => {
      try { unregister?.(); } finally { restore(); }
    });
  }

  function disableTools(agent) {
    registry.set(agent, []);
    const restore = masks.get(agent);
    masks.delete(agent);
    restore?.();
  }

  function activate(agent) {
    // Do not publish ON if scoped tool setup failed. A later /on can retry.
    enableTools(agent);
    if (!states.has(agent.id)) states.set(agent.id, createState(Date.now()));
    const budget = budgetOf(states.get(agent.id), Date.now());
    return `Persistent work: ON\n任务截止时间: ${formatUtc(budget.deadlineAt)}（剩余 ${formatRemaining(budget.remainingMs)}）\n从下一次模型请求起生效，可用工具由宿主决定。用 /persistent off 关闭。\n模式只在当前 DSH 进程内有效，重启后需重新开启。它不会改变权限或审批。`;
  }

  function deactivate(agent) {
    if (!states.delete(agent.id)) return 'Persistent work: OFF。';
    finishWaits(agent, { wake: 'persistent mode turned off' });
    disableTools(agent);
    return 'Persistent work: OFF。Persistent 指令、时间工具和 ask_user_question 限制已撤销。';
  }

  function status(agent) {
    const state = states.get(agent.id);
    if (state === undefined) return 'Persistent work: OFF。用 /persistent on 开启。';
    const budget = budgetOf(state, Date.now());
    return [
      'Persistent work: ON',
      `任务开始: ${formatUtc(budget.startedAt)}`,
      `预算窗口开始: ${formatUtc(budget.windowStartedAt)}`,
      `任务截止时间: ${formatUtc(budget.deadlineAt)}（剩余 ${formatRemaining(budget.remainingMs)}）`,
      '预算窗口 24 小时（墙钟）：新 turn 开始时重新计时；同一 turn 内经过 12 小时后，下一次模型请求重算 24 小时。',
      '状态只存在当前 DSH 进程中。',
    ].join('\n');
  }

  function runCommand(agent, rawInput) {
    const input = rawInput.trim().toLowerCase();
    // Both callers create command history. Only menu calls get a one-line acknowledgment.
    const uiAction = /^--ui (on|off|status)$/u.exec(input)?.[1];
    const action = uiAction ?? (input || (states.has(agent.id) ? 'off' : 'on'));
    let text;
    if (action === 'on') text = activate(agent);
    else if (action === 'off') text = deactivate(agent);
    else if (action === 'status') text = status(agent);
    else return { kind: 'error', text: '用法：/persistent [on|off|status]。不带参数会在 on / off 间切换。' };
    if (uiAction) text = states.has(agent.id) ? 'Persistent work: ON' : 'Persistent work: OFF';
    return { kind: 'success', text };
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
      const now = Date.now();
      const budget = budgetOf(state, now);
      return [
        `Current UTC time: ${formatUtc(now)}`,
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
        description: `Milliseconds: 1–${MAX_SLEEP_MS} (native limit: 12 hours). Inside run_code, stay below its remaining timeoutMs including overhead; the outer deadline cancels this wait.`,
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
      if (signal?.aborted) throw signal.reason;
      const started = Date.now();
      const outcome = await new Promise((resolve, reject) => {
        const group = waits.get(agent) ?? new Set();
        waits.set(agent, group);
        const onAbort = () => finish({ error: signal.reason });
        function finish(result) {
          if (!group.delete(finish)) return;
          if (!group.size) waits.delete(agent);
          clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
          if ('error' in result) reject(result.error);
          else resolve(result.wake);
        }
        group.add(finish);
        const timer = setTimeout(() => finish({ wake: 'timer elapsed' }), ms);
        signal?.addEventListener('abort', onAbort, { once: true });
        if (agent.inbox?.nextStep?.length || agent.inbox?.nextTurn?.length) finish({ wake: 'new input' });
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
      if (!agent || !states.has(agent.id)) return '';
      // The selected root can filter or wrap tools. Describe only this step's actual entries.
      return policyForStep(context.toolStep?.declares(timeTool), context.toolStep?.declares(sleepTool));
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
      return budgetContext(budgetOf(state, Date.now()));
    },
  });

  // DSH assembles a preview before pre-step approval, then refreshes context after agent/request.
  ctx.on('agent/request', async ({ agent, signal }, next) => {
    const config = await next();
    const state = states.get(agent.id);
    if (state && !signal.aborted) renewBudget(state, Date.now());
    return config;
  }, { global: true });
  ctx.on('agent/created', ({ agent }) => {
    if (states.has(agent.id)) enableTools(agent);
  }, { global: true });
  ctx.on('agent/disposed', ({ agent }) => {
    finishWaits(agent, { error: new Error('the agent was disposed while sleeping') });
    try { disableTools(agent); } catch { /* agent scope may already be unwound */ }
  }, { global: true });
  ctx.on('agent/inbox/inserted', ({ agent }) => { finishWaits(agent, { wake: 'new input' }); }, { global: true });
  ctx.on('session/event', (session, event) => {
    if (event.type !== 'turn/start') return;
    if (states.has(session.id)) states.set(session.id, createState(Date.now()));
  }, { global: true });

  function commandDefinition(active) {
    return {
      definitionId: active ? 'dsh-persistent:on' : 'dsh-persistent:off',
      name: 'persistent',
      description: active ? '关闭持续工作（当前已开启）或查看预算' : '开启持续工作（当前已关闭）或查看状态',
      input: { hint: '[on|off|status]' },
      recordInput: false,
      handler: ({ agent, rawInput }) => runCommand(agent, rawInput),
    };
  }

  ctx.inject(['commands'], commandCtx => {
    commandCtx.commands.register(commandDefinition(false));
  });

  ctx.effect(() => () => {
    for (const agent of waits.keys()) finishWaits(agent, { error: new Error('ThinkShift Persistent plugin unloaded') });
    for (const mask of [...masks.values()]) { try { mask(); } catch { /* agent scope may already be gone */ } }
    masks.clear();
    states.clear();
  }, 'ThinkShift Persistent: cleanup');
}

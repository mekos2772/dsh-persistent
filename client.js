window.__ModuleLoader__.load({
  id: 'dsh-persistent',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'dsh-persistent';
    const AUTO = 'dsh-persistent:auto';
    const PERSISTENT = 'dsh-persistent:persistent';
    const TRACK_INSET = 19;
    const statusReads = new Map();
    const modeObservers = new Set();
    const TIER_COLORS = ['#727684', '#5c9d98', '#5b8ab4', '#777eb2', '#9d76a5', '#b07179', '#b18850'];
    const HIDDEN_OFF_PROVIDERS = new Set(['deepseek-account', 'deepseek-official']);
    let remote;

    const dictionaries = {
      en: {
        adjust: 'Adjust',
        modeOn: 'Persistent: On',
        modeOff: 'Persistent: Off',
        enableMax: 'Enable Persistent at the highest effort. Choosing a regular level or Auto turns it off.',
        enableOnly: 'Enable Persistent without changing effort.',
        disable: 'Turn off Persistent and keep the current effort.',
        tierHint: 'Selecting an effort turns off Persistent.',
        saving: 'Saving effort…',
        enabling: 'Enabling Persistent…',
        disabling: 'Disabling Persistent…',
        modeUnconfirmed: 'Persistent change not confirmed. Checking status…',
        waiting: 'Waiting for the previous change…',
        effortOnly: 'Only the effort changed. Persistent status is unknown.',
        label: 'Thinking effort',
        menuEntry: 'ThinkShift slider',
        auto: 'Auto',
        persistent: 'Persistent work',
        statusRetry: 'Persistent status unavailable. Retry',
        persistentFailed: 'Persistent work could not be changed',
        loading: 'Loading…',
        catalogError: 'Model tiers unavailable',
        modeOnly: 'Keep current model and effort',
        saveFailed: 'Selection failed',
        partialChange: 'Effort changed, but Persistent was not confirmed',
        notConfirmed: 'The host did not confirm the selection.',
        default: 'Default',
      },
      zh: {
        adjust: '调节',
        modeOn: '持续工作 · 开',
        modeOff: '持续工作 · 关',
        enableMax: '开启持续工作并切到最高档。选普通档或自动会关闭持续工作。',
        enableOnly: '开启持续工作，保持当前模型和档位。',
        disable: '关闭持续工作，保留当前档位。',
        tierHint: '选档会关闭持续工作。',
        saving: '正在切换档位…',
        enabling: '正在开启持续工作…',
        disabling: '正在关闭持续工作…',
        modeUnconfirmed: '持续工作状态未确认，正在核对…',
        waiting: '等待上次切换完成…',
        effortOnly: '已切换档位，持续工作状态未确认。',
        label: '思考强度',
        menuEntry: '思考强度滑块',
        auto: '自动',
        persistent: '持续工作',
        statusRetry: '无法读取持续工作状态，点击重试',
        persistentFailed: '持续工作模式切换失败',
        loading: '读取中…',
        catalogError: '模型档位不可用',
        modeOnly: '保持当前模型和档位',
        saveFailed: '选档失败',
        partialChange: '档位已变更，但持续工作模式未确认',
        notConfirmed: '宿主未确认此次选档。',
        default: '默认',
      },
    };

    const CSS = [
      '.dp-slider{--dp-progress:0%;--dp-inset:' + TRACK_INSET + 'px;--dp-stops:2;display:block;box-sizing:border-box;width:100%;min-width:0;padding:8px 8px 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:default;user-select:none}',
      '.dp-slider button{border:0;font-family:inherit}',
      '.dp-slider button:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px}',
      '.dp-slider-single,.dp-slider-mode{flex:1 1 auto;min-width:0}',
      '.dp-slider-mode small{display:block;margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.dp-slider *{box-sizing:border-box}',
      '.dp-slider-head{display:flex;align-items:center;gap:6px;margin-bottom:7px;min-width:0}',
      '.dp-slider-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dp-slider-badge{display:block;min-width:0;min-height:24px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 8px;border-radius:99px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-size:12px;line-height:16px;font-weight:600}',
      '.dp-slider-auto{flex-shrink:0;white-space:nowrap;min-height:24px;padding:2px 9px;border-radius:99px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;cursor:pointer}',
      '.dp-slider-auto[aria-checked="true"]{color:var(--dsw-alias-label-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2)}',
      '.dp-slider button.dp-slider-badge{cursor:pointer}',
      '.dp-slider .dp-slider-single{min-height:34px;flex-shrink:1;overflow:hidden;text-overflow:ellipsis}',
      '.dp-slider-state{margin-inline-start:auto;flex:none;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.dp-slider-state[data-on=true]{color:var(--dsw-alias-label-primary);font-weight:600}',
      '.dp-slider .dp-slider-retry{display:block;width:100%;min-height:32px;padding:5px 6px;border-radius:7px;font-size:12px;color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-interactive-bg-hover);cursor:pointer}',
      '.dp-slider-row+.dp-slider-retry{margin-top:6px}',
      '.dp-slider button:not([aria-disabled=true]):hover{box-shadow:inset 0 0 0 1px var(--dsw-alias-label-secondary)}',
      '.dp-slider button[aria-disabled="true"]{opacity:.5;cursor:default}',
      '.dp-slider-track{position:relative;width:100%;height:34px;overflow:hidden;border-radius:17px;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 1px 2px rgba(0,0,0,.14);touch-action:none;cursor:grab}',
      '.dp-slider-track:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px}',
      '.dp-slider-track[data-dragging="true"]{cursor:grabbing}',
      '.dp-slider-row{display:flex;align-items:center;gap:10px;width:100%;min-width:0}',
      '.dp-slider-row .dp-slider-track{flex:1 1 auto;width:auto;min-width:0}',
      '.dp-slider-infinity{flex:0 0 34px;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary);font-size:20px;line-height:1;box-shadow:inset 0 1px 2px rgba(0,0,0,.14);cursor:pointer;user-select:none;transition:color .16s ease,box-shadow .16s ease,background .16s ease}',
      '.dp-slider-infinity[data-active="true"]{color:#fff;background:#6743ce;box-shadow:0 0 0 2px rgba(114,88,255,.2),0 0 10px rgba(114,88,255,.35)}',
      '.dp-slider-rail{position:absolute;inset:0 var(--dp-inset);pointer-events:none}',
      '.dp-slider-rail::before{content:"";position:absolute;inset:calc(50% - 1.5px) -1.5px auto;height:3px;background:radial-gradient(circle at 1.5px center,var(--dsw-alias-label-tertiary) 1px,transparent 1.5px) left center/calc((100% - 3px)/(var(--dp-stops) - 1)) 3px repeat-x;opacity:.56}',
      '.dp-slider-fill{position:absolute;left:calc(-1 * var(--dp-inset));top:50%;transform:translateY(-50%);width:calc(var(--dp-progress) + var(--dp-inset));height:28px;overflow:hidden;border-radius:14px;background:var(--dp-tier-color,#7c7f91);mask-image:radial-gradient(circle,#000 .7px,transparent .95px),url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 160 28%27 preserveAspectRatio=%27none%27%3E%3Cpath d=%27M0 9 C20 9 25 16 43 13 S70 5 86 7 S112 5 129 3 S150 2 160 1 L160 27 C139 24 133 18 116 21 S88 25 70 23 S50 21 36 22 S11 17 0 17Z%27/%3E%3C/svg%3E");mask-size:3px 3px,100% 100%;mask-repeat:repeat,no-repeat;mask-composite:intersect;transition:width 200ms cubic-bezier(.2,.86,.28,1.12)}',
      '.dp-slider-track[data-max="true"] .dp-slider-fill{left:calc(-1 * var(--dp-inset));width:calc(100% + 2 * var(--dp-inset));background:repeating-linear-gradient(90deg,#5eead4 0%,#60a5fa 7%,#a78bfa 14%,#f472b6 21%,#fb923c 29%,#facc15 36%,#4ade80 43%,#5eead4 50%);background-size:200% 100%;animation:dp-spectrum-flow 6s linear infinite}',
      '.dp-slider-fill:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(255,255,255,.25),transparent 38%,rgba(255,255,255,.12));pointer-events:none}',
      '.dp-slider-thumb{position:absolute;top:2px;left:var(--dp-progress);display:flex;align-items:center;justify-content:center;gap:2px;width:30px;height:30px;border:1px solid rgba(255,255,255,.88);border-radius:11px;background:#fff;color:#64636a;box-shadow:0 0 0 2px rgba(92,105,255,.12),0 0 14px rgba(121,82,255,.45),0 2px 7px rgba(0,0,0,.3);transform:translateX(-50%);transition:left 200ms cubic-bezier(.2,.86,.28,1.12),transform 160ms ease,box-shadow 180ms ease;pointer-events:none}',
      '.dp-slider-thumb i{display:block;width:3px;height:3px;border-radius:50%;background:currentColor}',
      '.dp-slider-track[data-pending="true"] .dp-slider-thumb i{animation:dp-pending 840ms ease-in-out infinite both}',
      '.dp-slider-track[data-pending="true"] .dp-slider-thumb i:nth-child(2){animation-delay:100ms}',
      '.dp-slider-track[data-pending="true"] .dp-slider-thumb i:nth-child(3){animation-delay:200ms}',
      '.dp-slider-track[data-max="true"] .dp-slider-thumb{box-shadow:0 0 0 3px rgba(119,99,255,.18),0 0 22px rgba(135,78,255,.76),0 0 34px rgba(53,121,255,.34),0 3px 8px rgba(0,0,0,.3)}',
      '.dp-slider-track[data-dragging="true"] .dp-slider-thumb{transform:translateX(-50%) scale(1.1,.94);transition:none;box-shadow:0 0 0 3px rgba(113,115,255,.25),0 0 20px rgba(74,145,255,.86),0 0 31px rgba(171,53,255,.66),0 3px 8px rgba(0,0,0,.32)}',
      '.dp-slider-track[data-dragging="true"] .dp-slider-fill{transition:none;will-change:width}',
      '.dp-slider-track[data-auto="true"] .dp-slider-fill{visibility:hidden}',
      '.dp-slider-track[data-auto="true"] .dp-slider-thumb{background:transparent;box-shadow:inset 0 0 0 2px var(--dsw-alias-label-secondary);color:var(--dsw-alias-label-secondary)}',
      '.dp-slider-status{margin-top:6px;color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:15px}',
      '.dp-slider-status[data-saving=true]{color:var(--dsw-alias-label-secondary)}',
      '.dp-slider-loading{padding:14px;color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}',
      '@keyframes dp-spectrum-flow{from{background-position:0% 50%}to{background-position:100% 50%}}',
      '@keyframes dp-pending{0%,75%,100%{opacity:.4}35%{opacity:1}}',
      '@media(prefers-reduced-motion:reduce){.dp-slider *{transition:none!important;animation:none!important}}',
    ].join('\n');

    function keyFor(selection, reasoning) {
      if (selection?.reasoningEffort !== undefined) return `tier:${selection.reasoningEffort}`;
      if (reasoning?.defaultEffort !== undefined) return `tier:${reasoning.defaultEffort}`;
      return AUTO;
    }

    // Effort IDs are opaque. Only DSH's ordered catalog for this route defines a maximum.
    function selectableEfforts(selection, reasoning) {
      if (!Array.isArray(reasoning?.efforts)) return [];
      const ids = new Set();
      for (const item of reasoning.efforts) {
        if (typeof item?.id !== 'string' || !item.id.trim() || ids.has(item.id)
          || typeof item.name !== 'string' || !item.name.trim()) return [];
        ids.add(item.id);
      }
      const visible = reasoning.efforts.filter(option => option.id !== 'off'
        || !HIDDEN_OFF_PROVIDERS.has(selection.provider) || option.id === reasoning.defaultEffort);
      const current = selection.reasoningEffort ?? reasoning.defaultEffort;
      if (current !== undefined && !visible.some(item => item.id === current)) return [];
      return visible;
    }

    function detentPosition(fraction, width, stops) {
      if (stops <= 1 || width <= 0) return fraction;
      const interval = width / (stops - 1);
      const center = Math.round(fraction * (stops - 1)) / (stops - 1);
      const distance = (fraction - center) * width;
      const radius = Math.min(12, interval * .28);
      const hold = Math.min(3.5, radius * .38);
      if (Math.abs(distance) >= radius) return fraction;
      if (Math.abs(distance) <= hold) return center;
      const t = (Math.abs(distance) - hold) / (radius - hold);
      return center + (fraction - center) * t * t * (3 - 2 * t);
    }

    async function runPersistentCommand(sessionId, action) {
      const response = await remote.commands.execute(sessionId, `/persistent --ui ${action}`, []);
      if (!response.ok) throw new Error(`${response.error.code}: ${response.error.message}`);
      const execution = response.value;
      if (!execution) throw new Error('Persistent command is not registered for this session');
      if (execution.result?.kind === 'error') throw new Error(execution.result.text || 'Persistent command failed');
      const match = /^Persistent work: (ON|OFF)\b/u.exec(execution.result?.text ?? '');
      if (!match) throw new Error('Unknown Persistent status');
      return match[1] === 'ON';
    }

    const CONFIRM_TIMEOUT = 2500;
    const modeWrites = new Map();
    let modelDirectories;

    function readWithTimeout(request) {
      let timer;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Read timed out')), CONFIRM_TIMEOUT);
      });
      return Promise.race([request, timeout]).finally(() => clearTimeout(timer));
    }

    async function readCatalog() {
      // Newer DSH versions share a generation-aware catalog with the native menu.
      if (modelDirectories?.readCatalog) {
        const state = await modelDirectories.readCatalog();
        if (state.status !== 'ready' || !state.value) throw new Error(state.error || 'Catalog unavailable');
        return state.value;
      }
      const result = await remote.models.catalog();
      if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
      return result.value;
    }

    // A UI timeout cannot cancel a dispatched command. Keep writes ordered across
    // menu remounts; an explicit new tier can supersede a late activation.
    function writeMode(sessionId, on) {
      const previous = modeWrites.get(sessionId);
      if (previous?.on === on) return previous.promise;
      statusReads.delete(sessionId);
      const send = () => runPersistentCommand(sessionId, on ? 'on' : 'off');
      const promise = (previous ? previous.promise.then(send, send) : send()).finally(() => {
        if (modeWrites.get(sessionId)?.promise === promise) modeWrites.delete(sessionId);
      });
      modeWrites.set(sessionId, { on, promise });
      return promise;
    }

    async function discoverMode(sessionId) {
      if (typeof remote.commands.list === 'function') {
        const result = await remote.commands.list(sessionId);
        if (!result.ok) throw new Error(result.error.message);
        const command = result.value.find(entry => entry.name === 'persistent');
        if (!command) throw new Error('Persistent command is unavailable');
        const id = command.definitionId;
        if (id === 'dsh-persistent:on') return true;
        if (id === 'dsh-persistent:off') return false;
        if (id !== NS && id !== undefined) throw new Error('Unexpected Persistent command');
      }
      // Older hosts and 0.1.1 do not expose separate command identities.
      return runPersistentCommand(sessionId, 'status');
    }

    function readMode(sessionId) {
      let read = statusReads.get(sessionId);
      if (!read) {
        read = readWithTimeout(discoverMode(sessionId)).finally(() => {
          if (statusReads.get(sessionId) === read) statusReads.delete(sessionId);
        });
        statusReads.set(sessionId, read);
      }
      return read;
    }

    function usePersistentMode(sessionId, enabled) {
      const [mode, setMode] = React.useState(null);
      const [attempt, setAttempt] = React.useState(0);
      const retryStatus = React.useCallback(() => setAttempt(attempt + 1), [attempt]);
      const readToken = React.useRef(null);
      const confirmMode = React.useCallback(on => {
        readToken.current = null;
        setMode({ sessionId, on });
      }, [sessionId]);
      React.useEffect(() => {
        setMode(null);
        if (!enabled) return;
        const refresh = (initial = false) => {
          const token = {};
          readToken.current = token;
          const retryIfCurrent = () => { if (readToken.current === token) refresh(); };
          const pending = modeWrites.get(sessionId);
          if (pending) {
            if (initial) setMode({ sessionId, on: null });
            pending.promise.then(retryIfCurrent, retryIfCurrent);
            return;
          }
          const finish = on => {
            if (readToken.current !== token) return;
            if (modeWrites.has(sessionId)) refresh();
            else confirmMode(on);
          };
          readMode(sessionId).then(finish, () => finish(null));
        };
        refresh(true);
        modeObservers.add(refresh);
        return () => {
          modeObservers.delete(refresh);
          readToken.current = null;
        };
      }, [sessionId, enabled, attempt, confirmMode]);
      const persistentOn = mode?.sessionId === sessionId ? mode.on : undefined;
      return { persistentOn, retryStatus, confirmMode, retrying: attempt > 0 && mode === null };
    }

    function ThinkShiftPublicSlider({ sessionId, locked, reportFailure, useProjection, useSession, t }) {
      const projection = useProjection('modelSelection');
      const childAddress = useSession(snapshot => snapshot.subagent?.address ?? null);
      const childReadOnly = childAddress !== null && childAddress.mode !== 'continuable';
      const canSelect = !!sessionId && !childReadOnly;
      const [catalog, setCatalog] = React.useState(null);
      const [loading, setLoading] = React.useState(true);
      const [catalogError, setCatalogError] = React.useState('');
      const [previewKey, setPreviewKey] = React.useState(null);
      const [previewFraction, setPreviewFraction] = React.useState(null);
      const [pendingKey, setPendingKey] = React.useState(null);
      const [accepted, setAccepted] = React.useState(null);
      const [feedback, setFeedback] = React.useState(null);
      const pendingRef = React.useRef(null);
      const pointerRef = React.useRef(null);
      const windowPointerCleanupRef = React.useRef(null);
      const keyTimerRef = React.useRef(undefined);
      const trackRef = React.useRef(null);
      const switchRef = React.useRef(null);
      const restoreFocus = React.useRef(false);

      React.useEffect(() => {
        if (!canSelect) return;
        let live = true;
        setLoading(true);
        setCatalog(null);
        setCatalogError('');
        readWithTimeout(readCatalog()).then(value => {
          if (live) setCatalog(value);
        }).catch(cause => {
          if (live) setCatalogError(cause instanceof Error ? cause.message : String(cause));
        }).finally(() => { if (live) setLoading(false); });
        return () => { live = false; };
      }, [sessionId, canSelect]);

      const selection = projection?.next ?? (childAddress === null ? catalog?.default : null) ?? null;
      const models = selection && Array.isArray(catalog?.groups)
        ? catalog.groups.find(group => group?.id === selection.provider)?.models : undefined;
      const model = Array.isArray(models) ? models.find(entry => entry?.id === selection.model) : undefined;
      const reasoning = model?.reasoning;
      const efforts = React.useMemo(() => selectableEfforts(selection, reasoning),
        [reasoning, selection?.provider, selection?.reasoningEffort]);
      const currentKey = keyFor(selection, reasoning);
      const persistentKey = efforts.length ? `tier:${efforts.at(-1).id}` : currentKey;
      const preview = previewKey === PERSISTENT ? persistentKey : (previewKey ?? currentKey);
      const autoAvailable = efforts.length > 0 && reasoning.defaultEffort === undefined;

      // Work mode belongs to the session, not to a provider's reasoning capability.
      // commands.execute rejects all child-owned sessions, even continuable ones.
      const canReadMode = canSelect && childAddress === null;
      const { persistentOn, retryStatus, confirmMode, retrying } = usePersistentMode(sessionId, canReadMode);
      const persistentReady = typeof persistentOn === 'boolean';
      React.useEffect(() => {
        if (!persistentReady || !feedback || modeWrites.has(sessionId)) return;
        if (feedback.effortOnly || feedback.expected === persistentOn) setFeedback(null);
        else if (feedback.expected !== undefined) setFeedback({ message: t('persistentFailed') });
      }, [persistentReady, persistentOn, feedback, sessionId, t]);

      const stopIndex = efforts.findIndex(option => `tier:${option.id}` === preview);
      const progress = previewFraction ?? Math.max(0, stopIndex) / Math.max(1, efforts.length - 1);
      const routeKey = selection ? `${sessionId}\u0000${selection.provider}\u0000${selection.model}` : `${sessionId}\u0000none`;

      const clearPending = React.useCallback((record, nextFeedback) => {
        if (pendingRef.current !== record) return;
        clearTimeout(record.timer);
        pendingRef.current = null;
        setAccepted(null);
        setPendingKey(null);
        setPreviewKey(null);
        setPreviewFraction(null);
        if (nextFeedback) setFeedback(nextFeedback);
      }, []);

      const releaseInput = React.useCallback(() => {
        clearTimeout(keyTimerRef.current);
        keyTimerRef.current = undefined;
        windowPointerCleanupRef.current?.();
      }, []);
      const cancelInput = React.useCallback(() => {
        releaseInput();
        if (!pendingRef.current) {
          setPreviewKey(null);
          setPreviewFraction(null);
        }
      }, [releaseInput]);

      React.useEffect(() => () => {
        clearTimeout(pendingRef.current?.timer);
        pendingRef.current = null;
      }, []);

      React.useEffect(() => {
        cancelInput();
        const escape = event => {
          if (event.key !== 'Escape' || (pointerRef.current === null && keyTimerRef.current === undefined)) return;
          event.preventDefault();
          event.stopPropagation();
          cancelInput();
        };
        window.addEventListener('blur', cancelInput);
        window.addEventListener('keydown', escape, true);
        return () => {
          releaseInput();
          window.removeEventListener('blur', cancelInput);
          window.removeEventListener('keydown', escape, true);
        };
      }, [routeKey, currentKey, locked, childReadOnly, persistentOn, cancelInput, releaseInput]);

      const failPending = React.useCallback((record, cause) => {
        if (pendingRef.current !== record) return;
        const partial = record.modelChange && record.modeSent;
        const label = partial ? t('partialChange')
          : record.modeSent ? t(cause ? 'persistentFailed' : 'modeUnconfirmed')
          : t(cause ? 'saveFailed' : 'notConfirmed');
        const message = cause ? label + ': ' + (cause instanceof Error ? cause.message : String(cause)) : label;
        clearPending(record, { message, expected: !cause && record.modeSent ? record.wantsPersistent : undefined });
        // A command may have taken effect even if its reply timed out.
        if (record.modeSent) retryStatus();
        if (cause) reportFailure?.(message);
      }, [clearPending, retryStatus, reportFailure, t]);

      // Both the RPC and the projection must confirm the effort, in either order.
      React.useEffect(() => {
        const record = pendingRef.current;
        if (!record) return;
        if (record.routeKey !== routeKey || locked || !canSelect || (record.persistentChange && !canReadMode)) {
          clearPending(record);
          if (record.modeSent) retryStatus();
          return;
        }
        if (record !== accepted || record.modelKey !== currentKey || record.modeSent) return;
        if (!record.persistentChange) {
          clearPending(record, canReadMode && !persistentReady ? { message: t('effortOnly'), effortOnly: true } : null);
          return;
        }
        record.modeSent = true;
        const on = record.wantsPersistent;
        writeMode(sessionId, on).then(confirmed => {
          if (pendingRef.current !== record) return;
          if (confirmed !== on) throw new Error(t('persistentFailed'));
          confirmMode(on);
          clearPending(record);
        }).catch(cause => failPending(record, cause));
      }, [accepted, currentKey, routeKey, locked, canSelect, canReadMode, persistentReady, clearPending,
        retryStatus, confirmMode, sessionId, failPending, t]);

      const commit = React.useCallback(async targetKey => {
        clearTimeout(keyTimerRef.current);
        keyTimerRef.current = undefined;
        if (locked || pointerRef.current !== null || pendingRef.current || !canSelect) return;
        const wantsPersistent = targetKey === PERSISTENT;
        const modelKey = wantsPersistent ? persistentKey : targetKey;
        const tier = efforts.find(item => 'tier:' + item.id === modelKey);
        const modelChange = modelKey !== currentKey;
        if (wantsPersistent && (!canReadMode || !persistentReady)) return;
        // Queue an explicit OFF behind an unconfirmed activation, not behind
        // ordinary no-op selections or a failed initial status lookup.
        const persistentChange = canReadMode && (modeWrites.has(sessionId)
          || (persistentReady && wantsPersistent !== persistentOn));
        const invalidSelection = modelChange && (!selection || !model || (modelKey !== AUTO && !tier));
        if (invalidSelection || (!modelChange && !persistentChange)) {
          setPreviewKey(null);
          return;
        }
        setFeedback(null);
        setPreviewKey(targetKey);
        setPreviewFraction(null);
        setPendingKey(targetKey);
        const record = { routeKey, modelKey, modelChange, persistentChange, wantsPersistent, modeSent: false };
        pendingRef.current = record;
        record.timer = setTimeout(() => failPending(record), CONFIRM_TIMEOUT);
        try {
          if (modelChange) {
            const selected = {
              provider: selection.provider,
              model: selection.model,
              ...(tier === undefined ? {} : { reasoningEffort: tier.id }),
            };
            const result = childAddress?.mode === 'continuable'
              ? await remote.subagents.selectModelByUser({ childSessionId: sessionId, ...selected })
              : await remote.session.selectModel({ sessionId, ...selected });
            if (pendingRef.current !== record) return;
            if (!result.ok) throw new Error(result.error.code + ': ' + result.error.message);
          }
          setAccepted(record);
        } catch (cause) {
          failPending(record, cause);
        }
      }, [locked, canSelect, canReadMode, persistentReady, selection, model, efforts, currentKey, routeKey,
        childAddress, sessionId, persistentOn, persistentKey, failPending]);

      const pointerFraction = event => {
        const bounds = trackRef.current?.getBoundingClientRect();
        if (!bounds) return 0;
        const railLeft = bounds.left + TRACK_INSET;
        const railWidth = Math.max(1, bounds.width - 2 * TRACK_INSET);
        return Math.max(0, Math.min(1, (event.clientX - railLeft) / railWidth));
      };
      const keyAtFraction = fraction => `tier:${efforts[Math.round(fraction * (efforts.length - 1))].id}`;
      const previewAt = (fraction, width) => detentPosition(fraction, width, efforts.length);
      const onPointerDown = event => {
        if (locked || pendingRef.current || !canSelect || efforts.length < 2
          || event.button !== 0 || event.isPrimary === false || pointerRef.current !== null) return;
        event.preventDefault();
        releaseInput();
        const track = event.currentTarget;
        const pointerId = event.pointerId;
        const width = track.clientWidth - 2 * TRACK_INSET;
        let latestFraction = pointerFraction(event);
        let raf = 0;
        const applyMove = () => {
          raf = 0;
          setPreviewKey(keyAtFraction(latestFraction));
          setPreviewFraction(previewAt(latestFraction, width));
        };
        const detach = () => {
          if (raf) cancelAnimationFrame(raf);
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', cancel);
          window.removeEventListener('lostpointercapture', cancel);
          pointerRef.current = null;
          windowPointerCleanupRef.current = null;
          delete track.dataset.dragging;
          if (track.hasPointerCapture?.(pointerId)) track.releasePointerCapture?.(pointerId);
        };
        const move = e => {
          if (e.pointerId !== pointerId || pointerRef.current !== pointerId) return;
          latestFraction = pointerFraction(e);
          if (!raf) raf = requestAnimationFrame(applyMove);
        };
        const up = e => {
          if (e.pointerId !== pointerId || pointerRef.current !== pointerId) return;
          const targetKey = keyAtFraction(pointerFraction(e));
          detach();
          setPreviewFraction(null);
          void commit(targetKey);
        };
        const cancel = e => {
          if (e.pointerId === pointerId && pointerRef.current === pointerId) cancelInput();
        };
        track.focus?.({ preventScroll: true });
        track.setPointerCapture?.(pointerId);
        pointerRef.current = pointerId;
        track.dataset.dragging = 'true';
        windowPointerCleanupRef.current = detach;
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', cancel);
        window.addEventListener('lostpointercapture', cancel);
        applyMove();
      };
      const onTrackKeyDown = event => {
        if (event.key === 'Escape') {
          if (pointerRef.current === null && keyTimerRef.current === undefined) return;
          event.preventDefault();
          event.stopPropagation();
          cancelInput();
          return;
        }
        if (locked || pendingRef.current || pointerRef.current !== null || !canSelect || !efforts.length) return;
        let next;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(0, stopIndex - 1);
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(efforts.length - 1, stopIndex + 1);
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = efforts.length - 1;
        else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          if (previewKey !== null) void commit(previewKey);
          return;
        } else return;
        event.preventDefault();
        event.stopPropagation();
        if (next === stopIndex) return;
        const targetKey = `tier:${efforts[next].id}`;
        setPreviewKey(targetKey);
        setPreviewFraction(null);
        clearTimeout(keyTimerRef.current);
        keyTimerRef.current = setTimeout(() => void commit(targetKey), 400);
      };

      React.useEffect(() => {
        if (!persistentReady || !restoreFocus.current) return;
        restoreFocus.current = false;
        const button = switchRef.current;
        if (button && button.ownerDocument.activeElement === button.ownerDocument.body) {
          button.focus({ preventScroll: true });
        }
      }, [persistentReady]);

      if (!canSelect) return null;
      if ((loading && catalog === null) || (canReadMode && persistentOn === undefined && !retrying)) {
        return h('div', { className: 'dp-slider-loading', role: 'status' }, t('loading'));
      }
      if (!canReadMode && !efforts.length) return null;
      const currentOption = efforts[stopIndex];
      const badge = currentOption?.name ?? t('auto');
      const extreme = stopIndex >= 0 && stopIndex === efforts.length - 1;
      const tierColor = TIER_COLORS[Math.max(0, Math.min(TIER_COLORS.length - 1, stopIndex))];
      const hasTrack = efforts.length > 1;
      const hint = canReadMode && persistentOn ? t('tierHint') : '';
      const desc = [badge, currentOption?.description, hint].filter(Boolean).join(' · ');
      const modeLabel = t(persistentOn ? 'modeOn' : 'modeOff');
      const modeHint = t(persistentOn ? 'disable' : efforts.length ? 'enableMax' : 'enableOnly');
      const saving = pendingKey !== null;
      const progressLabel = pendingKey === PERSISTENT ? 'enabling'
        : persistentOn && pendingKey === currentKey ? 'disabling' : 'saving';
      const waiting = canReadMode && !persistentReady && modeWrites.has(sessionId);
      const notice = saving ? t(progressLabel) : feedback?.message || (waiting ? t('waiting') : '');
      const rootDisabled = locked || saving;
      // Disabling a focused button during a save can blur and close the host menu.
      // Keep focus while pending; commit() already rejects concurrent changes.
      const buttonProps = { type: 'button', disabled: locked, 'aria-disabled': rootDisabled };

      return h('div', {
        className: 'dp-slider', role: 'group', 'aria-busy': saving || waiting || retrying,
        'aria-label': t(efforts.length ? 'label' : 'persistent'), onClick: event => event.stopPropagation(),
      },
        efforts.length && (hasTrack || autoAvailable || canReadMode) ? h('div', { className: 'dp-slider-head' },
          // Only native menu buttons receive the host's arrow-key focus. Keep the
          // badge shrinkable, and reserve the full width of Auto and the mode label.
          hasTrack ? h('button', {
            ...buttonProps, role: 'menuitem', className: 'dp-slider-badge', title: desc,
            'aria-label': `${t('menuEntry')}: ${badge}`,
            onClick: () => { if (!rootDisabled) trackRef.current?.focus(); },
          }, preview === AUTO ? t('adjust') : badge) : null,
          autoAvailable ? h('button', {
            ...buttonProps, role: 'menuitemradio', className: 'dp-slider-auto', title: hint,
            'aria-checked': preview === AUTO, onClick: () => void commit(AUTO),
          }, t('auto')) : null,
          canReadMode ? h('span', { className: 'dp-slider-state', 'data-on': !!persistentOn,
            title: persistentReady ? modeHint : undefined,
          }, persistentReady ? modeLabel : null) : null) : null,
        efforts.length || persistentReady ? h('div', { className: 'dp-slider-row' },
          !efforts.length ? h('div', { className: 'dp-slider-mode' },
            h('span', { className: 'dp-slider-title' }, modeLabel),
            h('small', null, t(catalogError ? 'catalogError' : 'modeOnly')))
          : hasTrack ? h('div', {
            ref: trackRef, className: 'dp-slider-track', role: 'slider', tabIndex: rootDisabled ? -1 : 0,
            'aria-label': t('label'), 'aria-valuemin': 0, 'aria-description': hint || undefined, title: hint,
            'aria-valuetext': badge,
            'aria-disabled': rootDisabled, 'aria-valuemax': efforts.length - 1, 'aria-valuenow': Math.max(0, stopIndex),
            'data-pending': pendingKey !== null, 'data-auto': preview === AUTO,
            'data-max': extreme, 'data-dragging': pointerRef.current !== null,
            style: { '--dp-progress': `${progress * 100}%`, '--dp-tier-color': tierColor, '--dp-stops': String(efforts.length) },
            onPointerDown,
            onKeyDown: onTrackKeyDown,
            onBlur: cancelInput,
          }, h('div', { className: 'dp-slider-rail' },
            h('div', { className: 'dp-slider-fill' }),
            h('div', { className: 'dp-slider-thumb', 'aria-hidden': true }, h('i'), h('i'), h('i'))))
          : h('button', {
            ...buttonProps, role: 'menuitemradio', className: 'dp-slider-auto dp-slider-single',
            title: [efforts[0].name, hint].filter(Boolean).join(' · '),
            'aria-checked': stopIndex === 0, onClick: () => void commit(`tier:${efforts[0].id}`),
          }, efforts[0].name),
          canReadMode && persistentReady ? h('button', {
            ...buttonProps, ref: switchRef, role: 'switch', className: 'dp-slider-infinity',
            'data-active': persistentOn ? 'true' : undefined, title: modeHint,
            'aria-label': t('persistent'), 'aria-checked': persistentOn, 'aria-description': modeHint,
            onClick: () => void commit(persistentOn ? currentKey : PERSISTENT),
          }, '∞') : null) : null,
        canReadMode && (persistentOn === null || retrying) && !waiting ? h('button', {
          ...buttonProps, role: 'menuitem', className: 'dp-slider-retry', 'aria-disabled': rootDisabled || retrying,
          onClick: () => {
            if (rootDisabled || retrying) return;
            restoreFocus.current = true;
            setFeedback(null);
            retryStatus();
          },
        }, t(retrying ? 'loading' : 'statusRetry')) : null,
        notice ? h('div', { className: 'dp-slider-status', role: 'status', 'data-saving': saving || waiting }, notice) : null);
    }

    function ThinkShiftEntry(props) {
      return h(React.Fragment, null,
        h('style', { 'data-dp-style': true, dangerouslySetInnerHTML: { __html: CSS } }),
        h(ThinkShiftPublicSlider, { ...props, key: props.sessionId }));
    }

    function PersistentCommandView({ node }) {
      const outcome = node.outcome;
      if (!outcome?.text) return null;
      if (outcome.kind === 'success' && /^Persistent work: (ON|OFF)$/u.test(outcome.text)) return null;
      return h('div', {
        role: outcome.kind === 'error' ? 'alert' : 'status',
        style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
      }, outcome.text);
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.models', 'remote.session', 'remote.subagents', 'remote.commands'],
      apply(ctx) {
        remote = ctx.remote;
        modelDirectories = ctx.get?.('modelDirectories');
        remote.$on?.('commands/change', () => {
          if (typeof remote.commands.list !== 'function') return;
          statusReads.clear();
          for (const refresh of modeObservers) refresh();
        });
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'dsh-persistent: dictionaries');
        ctx.slots.inject('conversation.chat.commandview', () => ctx.slots.register({
          name: 'conversation.chat.commandview',
          key: 'persistent',
        }, PersistentCommandView));
        ctx.slots.inject('conversation.input.model.options', () => ctx.slots.register({
          name: 'conversation.input.model.options',
          id: 'dsh-persistent-slider',
          order: 100,
          label: () => ctx.locale.bind(NS)('menuEntry'),
          locale: NS,
        }, ThinkShiftEntry));
      },
    };
  },
});

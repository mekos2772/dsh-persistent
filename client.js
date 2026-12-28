window.__ModuleLoader__.load({
  id: 'dsh-persistent',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'dsh-persistent';
    const AUTO = 'dsh-persistent:auto';
    const PERSISTENT = 'dsh-persistent:persistent';
    const MAX_VISUAL_FRACTION = 1;
    const PERSISTENT_HANDLE_FRACTION = 1;
    const PERSISTENT_THRESHOLD = 0.985;
    const PERSISTENT_STATUS_CACHE = new Map();
    const TIER_COLORS = ['#727684', '#5c9d98', '#5b8ab4', '#777eb2', '#9d76a5', '#b07179', '#b18850'];
    const HIDDEN_OFF_PROVIDERS = new Set(['deepseek-account', 'deepseek-official']);
    let remote;

    const dictionaries = {
      en: {
        label: 'Thinking effort',
        menuEntry: 'ThinkShift slider',
        auto: 'Auto',
        persistent: 'Persistent work',
        persistentOn: 'Persistent work: on',
        persistentOff: 'Persistent work: off',
        persistentFailed: 'Persistent work could not be changed',
        loading: 'Loading…',
        catalogError: 'Model tiers unavailable',
        unavailable: 'This model does not expose reasoning tiers.',
        saveFailed: 'Selection failed',
        notConfirmed: 'The host did not confirm the selection.',
        default: 'Default',
      },
      zh: {
        label: '思考强度',
        menuEntry: '思考强度滑块',
        auto: '自动',
        persistent: '持续工作',
        persistentOn: '持续工作：已开启',
        persistentOff: '持续工作：未开启',
        persistentFailed: '持续工作模式切换失败',
        loading: '读取中…',
        catalogError: '模型档位不可用',
        unavailable: '此模型未提供推理档位。',
        saveFailed: '选档失败',
        notConfirmed: '宿主未确认此次选档。',
        default: '默认',
      },
    };

    const CSS = [
      '.dp-slider{--dp-progress:0%;--dp-first-stop:21px;--dp-stops:2;display:block;box-sizing:border-box;width:100%;min-width:0;padding:8px 8px 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:default;user-select:none}',
      '.dp-slider:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:-2px}',
      '.dp-slider *{box-sizing:border-box}',
      '.dp-slider-head{display:grid;grid-template-columns:max-content max-content minmax(0,1fr);align-items:center;column-gap:8px;margin-bottom:8px;min-width:0}',
      '.dp-slider-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.dp-slider-badge{display:inline-flex;align-items:center;min-height:20px;padding:2px 8px;border-radius:99px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-size:12px;line-height:16px;font-weight:600}',
      '.dp-slider-auto{justify-self:end;min-height:22px;padding:2px 9px;border-radius:99px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;cursor:pointer}',
      '.dp-slider-auto[aria-pressed="true"]{color:var(--dsw-alias-label-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2)}',
      '.dp-slider-auto:disabled{opacity:.5;cursor:default}',
      '.dp-slider-track{position:relative;width:100%;height:34px;overflow:hidden;border-radius:17px;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 1px 2px rgba(0,0,0,.14);touch-action:none;cursor:grab}',
      '.dp-slider-track:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px}',
      '.dp-slider-track[data-dragging="true"]{cursor:grabbing}',
      '.dp-slider-row{display:flex;align-items:center;gap:10px;width:100%;min-width:0}',
      '.dp-slider-row .dp-slider-track{flex:1 1 auto;width:auto;min-width:0}',
      '.dp-slider-infinity{flex:0 0 34px;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary);font-size:20px;line-height:1;box-shadow:inset 0 1px 2px rgba(0,0,0,.14);cursor:pointer;user-select:none;transition:color .16s ease,box-shadow .16s ease,background .16s ease}',
      '.dp-slider-infinity[data-active="true"]{color:#7258ff;background:rgba(114,88,255,.14);box-shadow:inset 0 0 0 1px rgba(114,88,255,.35),0 0 12px rgba(114,88,255,.55);text-shadow:0 0 8px rgba(114,88,255,.65)}',
      '.dp-slider-rail{position:absolute;inset:0 26px;pointer-events:none}',
      '.dp-slider-rail::before{content:"";position:absolute;inset:calc(50% - 1.5px) -1.5px auto;height:3px;background:radial-gradient(circle at 1.5px center,var(--dsw-alias-label-tertiary) 1px,transparent 1.5px) left center/calc((100% - 3px)/(var(--dp-stops) - 1)) 3px repeat-x;opacity:.56}',
      '.dp-slider-fill{position:absolute;left:-26px;top:50%;transform:translateY(-50%);width:calc(var(--dp-progress) + 26px);height:28px;overflow:hidden;border-radius:14px;background:var(--dp-tier-color,#7c7f91);mask-image:radial-gradient(circle,#000 .7px,transparent .95px),url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 160 28%27 preserveAspectRatio=%27none%27%3E%3Cpath d=%27M0 9 C20 9 25 16 43 13 S70 5 86 7 S112 5 129 3 S150 2 160 1 L160 27 C139 24 133 18 116 21 S88 25 70 23 S50 21 36 22 S11 17 0 17Z%27/%3E%3C/svg%3E");mask-size:3px 3px,100% 100%;mask-repeat:repeat,no-repeat;mask-composite:intersect;transition:width 200ms cubic-bezier(.2,.86,.28,1.12)}',
      '.dp-slider-track[data-max="true"] .dp-slider-fill,.dp-slider-track[data-persistent="true"] .dp-slider-fill{left:-26px;width:calc(100% + 52px);background:repeating-linear-gradient(90deg,#5eead4 0%,#60a5fa 7%,#a78bfa 14%,#f472b6 21%,#fb923c 29%,#facc15 36%,#4ade80 43%,#5eead4 50%);background-size:200% 100%;animation:dp-spectrum-flow 6s linear infinite}',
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
      '.dp-slider-loading{padding:14px;color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}',
      '[data-model-menu]:has(.dp-slider) > button[role="menuitem"]:nth-of-type(2),[data-model-menu]:has(.dp-slider[data-replace-effort="true"]) > button[role="menuitem"]:nth-of-type(2){display:none!important}',
      '@keyframes dp-spectrum-flow{from{background-position:0% 50%}to{background-position:100% 50%}}',
      '@keyframes dp-pending{0%,75%,100%{opacity:.4}35%{opacity:1}}',
      '@media(prefers-reduced-motion:reduce){.dp-slider *{transition:none!important;animation:none!important}}',
    ].join('\n');

    function keyFor(selection, reasoning) {
      if (selection?.reasoningEffort !== undefined) return `tier:${selection.reasoningEffort}`;
      if (reasoning?.defaultEffort !== undefined) return `tier:${reasoning.defaultEffort}`;
      return AUTO;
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

    function ThinkShiftPublicSlider({ sessionId, locked, reportFailure, useProjection, useSession, t }) {
      const projection = useProjection('modelSelection');
      const childAddress = useSession(snapshot => snapshot.subagent?.address ?? null);
      const [catalog, setCatalog] = React.useState(null);
      const [loading, setLoading] = React.useState(true);
      const [catalogError, setCatalogError] = React.useState('');
      const [previewKey, setPreviewKey] = React.useState(null);
      const [previewFraction, setPreviewFraction] = React.useState(null);
      const [pendingKey, setPendingKey] = React.useState(null);
      const [persistentOn, setPersistentOn] = React.useState(false);
      const [persistentReady, setPersistentReady] = React.useState(false);
      const [error, setError] = React.useState('');
      const pendingRef = React.useRef(null);
      const pointerRef = React.useRef(null);
      const windowPointerCleanupRef = React.useRef(null);
      const keyTimerRef = React.useRef(undefined);
      const trackRef = React.useRef(null);
      const runPersistentCommand = React.useCallback(async action => {
        const response = await remote.commands.execute(sessionId, `/persistent ${action}`, []);
        if (!response.ok) throw new Error(`${response.error.code}: ${response.error.message}`);
        const execution = response.value;
        if (!execution) throw new Error('Persistent command is not registered for this session');
        if (execution.result?.kind === 'error') throw new Error(execution.result.text || 'Persistent command failed');
        return execution.result?.text ?? '';
      }, [sessionId]);

      React.useEffect(() => {
        let live = true;
        setLoading(true);
        setCatalogError('');
        remote.models.catalog().then(result => {
          if (!live) return;
          if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
          setCatalog(result.value);
        }).catch(cause => {
          if (live) setCatalogError(cause instanceof Error ? cause.message : String(cause));
        }).finally(() => { if (live) setLoading(false); });
        return () => { live = false; };
      }, [sessionId]);

      React.useEffect(() => {
        let live = true;
        let read = PERSISTENT_STATUS_CACHE.get(sessionId);
        if (read === undefined) {
          read = runPersistentCommand('status').then(text => /^Persistent work: ON\b/u.test(text));
          PERSISTENT_STATUS_CACHE.set(sessionId, read);
          read.catch(() => PERSISTENT_STATUS_CACHE.delete(sessionId));
        }
        read.then(value => {
          if (live) setPersistentOn(value);
        }).catch(() => {
          if (live) setPersistentOn(false);
        }).finally(() => {
          if (live) setPersistentReady(true);
        });
        return () => { live = false; };
      }, [runPersistentCommand]);

      const selection = projection?.next ?? (childAddress === null ? catalog?.default : null) ?? null;
      const childReadOnly = childAddress !== null && childAddress.mode !== 'continuable';
      const model = selection === null ? undefined : catalog?.groups
        .find(group => group.id === selection.provider)?.models
        .find(entry => entry.id === selection.model);
      const reasoning = model?.reasoning;
      const efforts = React.useMemo(() => {
        if (!reasoning) return [];
        return reasoning.efforts.filter(option => option.id !== 'off'
          || !HIDDEN_OFF_PROVIDERS.has(selection?.provider ?? '')
          || option.id === reasoning.defaultEffort);
      }, [reasoning, selection?.provider]);
      const currentKey = keyFor(selection, reasoning);
      const preview = previewKey ?? currentKey;
      const autoAvailable = reasoning !== undefined && reasoning.defaultEffort === undefined;
      const stopIndex = efforts.findIndex(option => `tier:${option.id}` === preview);
      const progress = previewFraction ?? (stopIndex < 0 ? 0 : (efforts.length <= 1 ? .5 : stopIndex / (efforts.length - 1) * MAX_VISUAL_FRACTION));
      const routeKey = selection ? `${sessionId}\u0000${selection.provider}\u0000${selection.model}` : `${sessionId}\u0000none`;

      const clearPending = React.useCallback((rollback, message) => {
        const pending = pendingRef.current;
        if (pending?.timer !== undefined) clearTimeout(pending.timer);
        pendingRef.current = null;
        setPendingKey(null);
        setPreviewKey(null);
        setPreviewFraction(null);
        if (message) setError(message);
        else if (rollback) setError(t('notConfirmed'));
      }, [t]);

      React.useEffect(() => () => {
        if (pendingRef.current?.timer !== undefined) clearTimeout(pendingRef.current.timer);
        clearTimeout(keyTimerRef.current);
        windowPointerCleanupRef.current?.();
        windowPointerCleanupRef.current = null;
        pointerRef.current = null;
      }, []);

      React.useEffect(() => {
        const cancelOnBlur = () => {
          if (pointerRef.current === null) return;
          windowPointerCleanupRef.current?.();
          windowPointerCleanupRef.current = null;
          pointerRef.current = null;
          setPreviewKey(null);
          setPreviewFraction(null);
        };
        window.addEventListener('blur', cancelOnBlur);
        return () => window.removeEventListener('blur', cancelOnBlur);
      }, []);

      React.useEffect(() => {
        const pending = pendingRef.current;
        if (!pending) return;
        if (pending.routeKey !== routeKey) clearPending(true, t('saveFailed'));
        else if (!pending.persistentChange && pending.modelKey === currentKey) clearPending(false);
      }, [currentKey, routeKey, clearPending, t]);

      const rollback = React.useCallback(message => {
        clearPending(true, message ?? t('notConfirmed'));
      }, [clearPending, t]);

      const commit = React.useCallback(async targetKey => {
        clearTimeout(keyTimerRef.current);
        keyTimerRef.current = undefined;
        if (locked || pendingKey !== null || pendingRef.current || childReadOnly || !persistentReady || selection === null || model === undefined) return;
        const wantsPersistent = targetKey === PERSISTENT;
        const modelKey = wantsPersistent && efforts.length > 0
          ? `tier:${efforts[efforts.length - 1].id}`
          : targetKey;
        const tier = modelKey === AUTO ? undefined : efforts.find(item => `tier:${item.id}` === modelKey);
        if (modelKey !== AUTO && !tier) { setPreviewKey(null); return; }
        const modelChange = modelKey !== currentKey;
        const persistentChange = wantsPersistent !== persistentOn;
        if (!modelChange && !persistentChange) { setPreviewKey(null); return; }
        setError('');
        setPreviewKey(targetKey);
        setPreviewFraction(null);
        setPendingKey(targetKey);
        const record = { targetKey, modelKey, persistentChange, routeKey, timer: undefined };
        record.timer = setTimeout(() => {
          if (pendingRef.current === record) rollback(t('notConfirmed'));
        }, 2500);
        pendingRef.current = record;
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
            if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
          }
          if (persistentChange) {
            const text = await runPersistentCommand(wantsPersistent ? 'on' : 'off');
            if (!text.startsWith(`Persistent work: ${wantsPersistent ? 'ON' : 'OFF'}`)) {
              throw new Error(text || t('persistentFailed'));
            }
            setPersistentOn(wantsPersistent);
            PERSISTENT_STATUS_CACHE.set(sessionId, Promise.resolve(wantsPersistent));
          }
          if (pendingRef.current === record && persistentChange) clearPending(false);
        } catch (cause) {
          if (pendingRef.current === record) rollback(`${t('saveFailed')}: ${cause instanceof Error ? cause.message : String(cause)}`);
          reportFailure?.(cause instanceof Error ? cause.message : String(cause));
        }
      }, [locked, pendingKey, childReadOnly, persistentReady, selection, model, efforts, currentKey, routeKey, childAddress, sessionId, persistentOn, runPersistentCommand, rollback, clearPending, reportFailure, t]);

      const pointerFraction = event => {
        const bounds = trackRef.current?.getBoundingClientRect();
        if (!bounds) return 0;
        const railLeft = bounds.left + 26;
        const railWidth = Math.max(1, bounds.width - 52);
        return Math.max(0, Math.min(1, (event.clientX - railLeft) / railWidth));
      };
      const keyAtFraction = fraction => {
        if (fraction >= PERSISTENT_THRESHOLD && efforts.length > 0) return PERSISTENT;
        if (!efforts.length) return AUTO;
        const scaled = Math.max(0, Math.min(1, fraction / MAX_VISUAL_FRACTION));
        const index = efforts.length === 1 ? 0 : Math.min(efforts.length - 1, Math.round(scaled * (efforts.length - 1)));
        return `tier:${efforts[index].id}`;
      };
      const previewAt = (fraction, width) => {
        if (fraction >= PERSISTENT_THRESHOLD) return PERSISTENT_HANDLE_FRACTION;
        if (fraction > MAX_VISUAL_FRACTION) {
          return MAX_VISUAL_FRACTION
            + ((fraction - MAX_VISUAL_FRACTION) / (PERSISTENT_THRESHOLD - MAX_VISUAL_FRACTION)) * (PERSISTENT_HANDLE_FRACTION - MAX_VISUAL_FRACTION);
        }
        return detentPosition(Math.max(0, Math.min(1, fraction / MAX_VISUAL_FRACTION)), Math.max(1, width * MAX_VISUAL_FRACTION), efforts.length) * MAX_VISUAL_FRACTION;
      };
      const onPointerDown = event => {
        if (locked || pendingKey !== null || pendingRef.current || childReadOnly || !persistentReady || efforts.length < 2 || event.button !== 0) return;
        event.preventDefault();
        const track = event.currentTarget;
        const pointerId = event.pointerId;
        const width = track.clientWidth - 52;
        let latestFraction = pointerFraction(event);
        let raf = 0;
        const applyMove = () => {
          raf = 0;
          setPreviewKey(keyAtFraction(latestFraction));
          setPreviewFraction(previewAt(latestFraction, width));
        };
        pointerRef.current = pointerId;
        track.setPointerCapture?.(pointerId);
        track.dataset.dragging = 'true';
        const detach = () => {
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', cancel);
        };
        const move = e => {
          if (e.pointerId !== pointerId || pointerRef.current !== pointerId) return;
          latestFraction = pointerFraction(e);
          if (!raf) raf = requestAnimationFrame(applyMove);
        };
        const up = e => {
          if (e.pointerId !== pointerId || pointerRef.current !== pointerId) return;
          const targetKey = keyAtFraction(pointerFraction(e));
          pointerRef.current = null;
          detach();
          delete track.dataset.dragging;
          if (track.hasPointerCapture?.(pointerId)) track.releasePointerCapture?.(pointerId);
          setPreviewFraction(null);
          void commit(targetKey);
        };
        const cancel = e => {
          if (e.pointerId !== pointerId || pointerRef.current !== pointerId) return;
          pointerRef.current = null;
          detach();
          delete track.dataset.dragging;
          if (track.hasPointerCapture?.(pointerId)) track.releasePointerCapture?.(pointerId);
          setPreviewFraction(null);
          setPreviewKey(null);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', cancel);
        windowPointerCleanupRef.current = detach;
        const fraction = pointerFraction(event);
        const targetKey = keyAtFraction(fraction);
        setPreviewKey(targetKey);
        setPreviewFraction(previewAt(fraction, width));
      };
      const onTrackKeyDown = event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          clearTimeout(keyTimerRef.current);
          keyTimerRef.current = undefined;
          setPreviewKey(null);
          setPreviewFraction(null);
          return;
        }
        if (locked || pendingKey !== null || pendingRef.current || childReadOnly || !persistentReady) return;
        const selectedKey = previewKey ?? (persistentOn ? PERSISTENT : currentKey);
        const selectedIndex = selectedKey === PERSISTENT ? efforts.length : efforts.findIndex(option => `tier:${option.id}` === selectedKey);
        let next = selectedIndex;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(0, (selectedIndex < 0 ? 0 : selectedIndex) - 1);
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(efforts.length, (selectedIndex < 0 ? 0 : selectedIndex) + 1);
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = efforts.length;
        else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          void commit(previewKey ?? currentKey);
          return;
        } else return;
        event.preventDefault();
        event.stopPropagation();
        const targetKey = next >= efforts.length ? PERSISTENT : `tier:${efforts[next].id}`;
        setPreviewKey(targetKey);
        setPreviewFraction(targetKey === PERSISTENT ? 1 : null);
        clearTimeout(keyTimerRef.current);
        keyTimerRef.current = setTimeout(() => void commit(targetKey), 400);
      };

      if (loading && catalog === null) return h('div', { className: 'dp-slider-loading' }, t('loading'));
      if (catalogError && catalog === null) return h('div', { className: 'dp-slider-loading', role: 'status' }, t('catalogError'));
      if (childReadOnly || !model || !reasoning || (!efforts.length && !autoAvailable)) return null;
      const previewPersistent = previewKey !== null ? previewKey === PERSISTENT : persistentOn;
      const visualKey = previewPersistent && efforts.length > 0 ? `tier:${efforts[efforts.length - 1].id}` : (previewKey ?? currentKey);
      const currentOption = efforts.find(item => `tier:${item.id}` === visualKey);
      const badge = previewPersistent ? `${currentOption?.name ?? efforts[efforts.length - 1]?.name ?? t('auto')} ∞` : (currentOption?.name ?? t('auto'));
      const extreme = currentOption !== undefined && efforts.indexOf(currentOption) === efforts.length - 1;
      const tierColor = currentOption === undefined ? TIER_COLORS[0] : (TIER_COLORS[Math.min(TIER_COLORS.length - 1, efforts.indexOf(currentOption))] ?? TIER_COLORS[0]);
      const hasTrack = efforts.length > 1;
      const desc = currentOption?.description ?? '';
      const rootDisabled = locked || pendingKey !== null || childReadOnly || !persistentReady;

      return h('button', {
        type: 'button', className: 'dp-slider', 'data-replace-effort': true, role: 'menuitem',
        'aria-label': `${t('label')}: ${badge}`, disabled: rootDisabled,
        onClick: event => {
          if (event.target?.closest?.('.dp-slider-track')) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          if (event.target?.closest?.('[data-dp-inf]')) {
            event.preventDefault();
            event.stopPropagation();
            void commit(previewPersistent ? currentKey : PERSISTENT);
            return;
          }
          if (event.target?.closest?.('[data-dp-auto]')) {
            event.preventDefault();
            event.stopPropagation();
            void commit(AUTO);
          }
        },
        onKeyDown: onTrackKeyDown,
      },
        h('div', { className: 'dp-slider-head' },
          h('span', { className: 'dp-slider-title' }, t('label')),
          h('span', { className: 'dp-slider-badge', title: desc }, badge),
          autoAvailable ? h('span', { className: 'dp-slider-auto', 'data-dp-auto': '' }, t('auto')) : null),
        hasTrack ? h('div', { className: 'dp-slider-row' },
          h('div', {
            ref: trackRef, className: 'dp-slider-track', role: 'slider', tabIndex: rootDisabled ? -1 : 0,
            'aria-label': t('label'), 'aria-valuemin': 0,
            'aria-valuetext': badge,
            'aria-disabled': rootDisabled, 'aria-valuemax': efforts.length, 'aria-valuenow': previewPersistent ? efforts.length : (currentOption ? efforts.indexOf(currentOption) : 0),
            'data-pending': pendingKey !== null, 'data-auto': (previewKey ?? currentKey) === AUTO,
            'data-max': extreme || (previewKey === PERSISTENT), 'data-persistent': persistentOn,
            'data-persistent-preview': previewPersistent, 'data-dragging': pointerRef.current !== null,
            style: { '--dp-progress': `${previewPersistent ? PERSISTENT_HANDLE_FRACTION * 100 : progress * 100}%`, '--dp-tier-color': tierColor, '--dp-stops': String(efforts.length) },
            onPointerDown,
            onKeyDown: onTrackKeyDown,
          }, h('div', { className: 'dp-slider-rail' },
            h('div', { className: 'dp-slider-fill' }),
            h('div', { className: 'dp-slider-thumb', 'aria-hidden': true }, h('i'), h('i'), h('i')))),
          h('span', {
            className: 'dp-slider-infinity', 'data-dp-inf': '',
            'data-active': previewPersistent ? 'true' : undefined,
            role: 'button', 'aria-label': t('persistent'), 'aria-pressed': previewPersistent,
          }, '∞')) : efforts.length === 1 ? h('span', { className: 'dp-slider-auto' }, efforts[0].name) : null,
        error ? h('div', { className: 'dp-slider-status', role: 'status' }, error) : null);
    }

    function ThinkShiftEntry(props) {
      return h(React.Fragment, null,
        h('style', { 'data-dp-style': true, dangerouslySetInnerHTML: { __html: CSS } }),
        h(ThinkShiftPublicSlider, props));
    }

    function HiddenPersistentCommand() {
      return null;
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.models', 'remote.session', 'remote.subagents', 'remote.commands'],
      apply(ctx) {
        remote = ctx.remote;
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'dsh-persistent: dictionaries');
        ctx.slots.inject('conversation.chat.commandview', () => ctx.slots.register({
          name: 'conversation.chat.commandview',
          key: 'persistent',
        }, HiddenPersistentCommand));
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

## 目标与完成标准

仅修改 `dsh-persistent` 主仓库，按 `OPTIMIZATION.md` 优化，不开子代理。用户最新要求：「再看ui部分 优化空间很大」。前三阶段（稳定性、预算与菜单兼容、Persistent 生效审查和模型泛化）已完成，第四阶段 UI 专项尚未开始。请直接继续：先看实际渲染和交互，写 Markdown 计划后落地优化，不能只给建议。未授权安装、修改桌面 profile 或默认模型、调用付费接口、提交、推送或发布。

**本次 UI 优先行动（优先于后文部署备忘）**：
1. 核对 `git status --short --branch`，查看 `docs/slider-low.png`、`docs/slider-max.png` 作为旧外观参考，结合 `client.js` 的样式和渲染分支。用隔离浏览器模拟菜单并看当前截图，勿把 README 旧图当成现状。先在 `OPTIMIZATION.md` 补第四阶段计划。
2. 重点评估：保留原生行后信息重复和垂直空间；轨道与 ∞ 区分、当前档位与开关状态可辨识度（避免仅靠颜色）；单档、Auto、无档位、加载、失败重试的视觉一致性；深浅主题、窄菜单、中英文、键盘焦点和减少动效。保留 ThinkShift 设计语言和单文件免构建入口，在真实渲染中确认优化。
3. 先补回归再改，验证普通最高档不会误开 ∞、无档位不写模型、原生菜单导航不受损。执行语法和相关测试；在隔离浏览器复验并展示前后效果。上次临时浏览器夹具已清理，可从本机 DSH 的 app.asar 获取 dsh-client-ui-react/lib 的 client.rolldown-runtime.js、client.react.js、client.react-dom.js、client.react-dom-client.js，经 window.__ModuleLoader__ 加载，使用临时 Chrome 配置和模拟 Remote。不要直接操作用户真实桌面。

## 已完成改动

- `main` 基线 `b83f193`，改动未暂存、未提交。未更改旁边的 `dsh-persistent-mode-ui`，未增加依赖或修改版本号。
- `client.js`：普通档与 ∞ 分离、按会话读取模式、保护两步提交、取消、原生菜单键盘导航。无推理档位、目录异常或当前档位无法确认时展示模式开关，不发选模 RPC；有档位则使用目录顺序。手动斜杠命令显示结果，内部 `--ui` 成功回执不显示。
- `lib/time.js`、`lib/policy.js`、`index.js`：分开任务与预算窗口，按请求续期，等待分组并正确拒绝取消。先初始化工具再记录 ON；按 `toolStep.declares` 介绍可用工具。持续工作指令强调执行、验证和遇到真实阻塞及时停止，不强制额外模型轮次。
- `test/` 新增模拟客户端、模型兼容性和 DSH 离线运行时测试，扩充后端用例；同步 `locale/`、`README.md` 和 `OPTIMIZATION.md`。

## 已验证结果

- Node 26.13.0：`node --check client.js`、`node --check index.js`、`node --check lib/policy.js`、两种语言 JSON 解析和 `git diff --check` 通过。`node --test test/*.mjs` 默认 41 通过、0 失败、9 跳过（未配置宿主）；临时使用本机 DSH 0.3.0-rc.4 完整相关运行模块时 50 通过、0 失败、0 跳过。临时测试目录已清理。
- `test/runtime.test.mjs`：真实 DSH 命令、Agent 循环、系统提示及原生工具管线，搭配内存存储和模拟模型。验证无推理模型、跨 provider 切换、工具过滤、两个时间工具执行和结果回传、关闭及提问工具恢复。不是在线模型遵循度测试。
- 第二阶段曾在隔离 Chrome 加载本机 `ModelSelect.tsx`、React 19.3.1 和当时的客户端，模拟外观组件、目录和远端，焦点与无障碍树通过。未启动真实 DSH 桌面或实际 VoiceOver。
- 只读核对：标准 desktop profile 当前引用 `@local/dsh-persistent-mode-ui`，链接到旁边旧目录，没有链接本仓库。旧版后端用独立离线 DSH 实测也能注入指令、调用时间工具并撤销；旧客户端会在模型缺 reasoning 数据时隐藏开关。不能据此判断当前正在运行的具体会话已经开启。

## 下一步精确行动

1. 核对 `git status --short --branch` 和 `OPTIMIZATION.md` 第三阶段记录。若用户没有明确授权切换桌面插件，不要改 profile 或旁边旧仓库。
2. 如果用户授权部署，先核对实际 bundle 与依赖配置并备份，避免两个 `/persistent` 注册冲突；前后端配套切换。仅在获准的测试环境执行桌面清单，选档前确认允许改写默认模型。
3. 如要测试真实模型遵循度，先确认模型、授权与费用边界，再分别验证有/无推理档位、工具能力差异。不要把离线验证当作真实提供方实测。

## 踩坑与红线备忘

- `session.selectModel` 异步写应用默认模型；清除预览不会撤销宿主修改。`commands.execute` 即使 `recordInput: false` 仍有生命周期事件，不能轮询。客户端的 `--ui` 需要新版后端。
- DSH 0.3.0-rc.4 原生 effort 行没有独立标记，按位置隐藏会阻断方向键。不同模型的推理档位 ID 不通用，使用目录原顺序，不猜 `max`。
- `agent/request` 前预组装提示，之后刷新动态上下文。只读查询不能续期。`signal.reason` 不限 Error。Node 测试要指向可读的 DSH 模块目录，不能直接用 Electron 的 `app.asar`；新运行时测试还需要 Cordis、Agent、会话、命令等模块，不能只有 dsh-tools。

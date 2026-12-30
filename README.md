# dsh-persistent

在 DeepSeek Harness（DSH）Composer 的原生模型菜单中增加 ThinkShift 风格的**推理强度滑块**和独立的 `∞` **持续工作开关**。有可用档位时，开启 `∞` 会联动最高档；没有档位时，仍能单独开关 Persistent。

| Low 档 | Max 档 |
| --- | --- |
| ![Low 档：滑块贴轨道左缘](docs/slider-low.png) | ![Max 档：滑块贴轨道右缘，∞ 独立在轨道外并发光](docs/slider-max.png) |

- 适配：DSH `^0.3.0-rc.4`
- 许可证：MIT
- 界面与交互参考 [sduhantao-maker/codexhost-thinkshift](https://github.com/sduhantao-maker/codexhost-thinkshift)（LGPL-3.0-only）。本包未复制其源码，是按同一套视觉语言在 DSH 公开接口上重新实现。

## 效果

- 34px 高的胶囊轨道，档位刻度点，28px 宽的波形填充；普通档位为单色，最高档为全宽流动彩虹。
- 30px 圆角方形滑块，内部三颗点；拖动时放大、待确认时三颗点依次闪烁。
- 轨道左右内缩对称，Low 与 Max 都能贴到轨道边缘；`∞` 在轨道外，任何档位都不会盖住它。
- 激活 Persistent 时 `∞` 变紫发光。

## 安装

DSH 以 profile 方式加载插件。请勿同时加载另一个注册 `/persistent` 的插件；升级时应将前端和后端一起更新。把本包放到任意目录后，在 profile 目录里加依赖与 bundle：

```bash
cd ~/.dsh/profiles/desktop
pnpm add link:/path/to/dsh-persistent
```

然后在 `~/.dsh/profiles/desktop/package.json` 的 `dsh.profile.bundles` 里追加 `dsh-persistent`，重启 DSH 或让其重新加载 profile。

也可以直接把本包放进 profile 的 `node_modules` 并用 `cordis.patch.yml` 插入条目（见包内的 `cordis.patch.yml`）。

```yaml
- insert:
    - id: dsh-persistent
      name: 'dsh-persistent'
      config: {}
```

## 使用

打开 Composer 的模型菜单，在原生选项下方找到「思考强度」。DSH 0.3.0-rc.4 没有给原生 effort 行单独的标记，按位置隐藏会阻断键盘导航，因此两个入口都保留。

- 拖动松手提交一次；拖动过程只预览最近档位。
- 在菜单里用 `↑` / `↓` 找到当前档位标签，按 `Enter` 进入多档滑块。单档、Auto 和 `∞` 可直接用方向键定位，用 `Enter` / `Space` 操作。注意：DSH 也会用 `Tab` 激活已聚焦的菜单按钮。
- 在轨道上用方向键逐档预览，停止 400ms 后提交；`Enter` / `Space` 立即提交；`Esc` 或焦点离开轨道取消未提交的移动。
- 轨道最右侧和 `End` 只选普通最高档，不开启 Persistent；`Home` 跳到第一档。没有预览时，滑块上的 `Enter` / `Space` 不改变模式。
- 有可用档位时，点击 `∞` 选择最高档并开启 Persistent，再点一次只关闭模式。通过插件提交普通档位或 Auto 也会关闭模式；宿主原生选档不联动 Persistent。
- 无推理档位、模型未收录、当前档位不在目录中或目录读取失败时，只显示持续工作开关。此时 `∞` 不调用选模接口，不修改默认模型。
- `/persistent on` 只改变工作模式，不修改推理档位。重新打开菜单时会读取当前模式；读取失败时保留原生选档入口并提供重试。
- 组合操作先等待模型选择和会话投影确认，再切换模式。2.5 秒内未确认会清除预览并提示；已经提交给宿主的修改不会被自动撤销。

## Persistent 工作模式

`∞` 位对应的就是本包内置的 Persistent 模式，也可以用斜杠命令控制：

```text
/persistent on
/persistent off
/persistent status
```

手动命令会在聊天中显示状态或错误，菜单的内部查询不会显示成功回执。`/persistent status` 显示的是**当前会话的开关和预算**，不是模型执行进度。模式保存在当前进程内，切换模型不会自动关闭，重启 DSH 则需重新开启。

Persistent 通过 DSH 在后续模型请求中加入工作指令和预算，鼓励模型在同一轮内执行、检查并验证任务。它不会强制重新发起已结束的请求，也不会把 24 小时变成最低工作时长。不同模型对指令和工具的支持程度不同；完整替换系统提示的宿主配置可能会排除普通插件指令。

开启后：

- 每轮任务有 24 小时墙钟预算，仅作提示，不强制中断。当前窗口满 12 小时后，下一次模型请求才会开启新的 24 小时窗口，任务开始时间不变；新 turn 会同时重置这两个时间。
- `/persistent status`、重复开启和 `persistent_time()` 都不会续期。即使窗口已过期，查询也只会显示剩余时间为零。
- `persistent_sleep(duration_ms)` 最多等待 12 小时。新输入或关闭模式会正常唤醒；取消、Agent 销毁或插件卸载会中断等待，不会返回正常唤醒消息。只向模型介绍该步实际声明的工具；宿主限制工具时仍可使用持续工作指令。
- 对该 Agent 限制 `ask_user_question`。
- 不改变权限、审批与任何 provider 侧参数。

## 实现与边界

- 档位来自官方模型目录的 `reasoning.efforts`，按原生顺序排列；切换只改 `reasoningEffort`，保留 provider / model。
- 选档走官方 Session projection 与 Remote：普通 Session 用 `session.selectModel`，可继续的子 Agent 用 `subagents.selectModelByUser`。
- 不读取其他插件的 DOM，不运行时导入 UI primitives；只用公开 slot（`conversation.input.model.options`、`conversation.chat.commandview`）。
- 官方 `session.selectModel` 会把完整选择异步存为应用默认模型，这是 API 行为。
- `deepseek-account` / `deepseek-official` 的 `off` 档与原生菜单一致地被隐藏。
- 仅在宿主渲染 `conversation.input.model.options` 时显示插件控件。一次性子 Agent 会话为只读，不查询或切换模式。
- 卸载本包只会移除滑块，原生模型与 effort 选择仍然可用。

## 开发

```bash
node --check client.js
node --check index.js
node --test test/*.mjs
# 使用 Node 可读取的完整 DSH 运行时，不能直接传入 Electron 的 app.asar：
DSH_INSTALL_DIR=/path/to/dsh node --test test/*.mjs
```

未设置 `DSH_INSTALL_DIR` 时跳过依赖宿主的测试。`test/runtime.test.mjs` 用真实 DSH 命令、Agent 循环、系统提示和原生工具注册表，搭配内存会话与离线模拟模型，检查请求内容、工具执行、跨模型切换和关闭撤销；不调用外部 API。

## 许可

本包以 MIT 发布，见 [LICENSE](LICENSE)。

内置 Persistent 实现改编自 MIT 许可的 `dsh-persistent-work`，其许可文本保留在 [LICENSE-PERSISTENT](LICENSE-PERSISTENT)。
ThinkShift 上游为 LGPL-3.0-only；本包未包含其源码，仅参考视觉与交互设计。

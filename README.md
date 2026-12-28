# dsh-persistent

把 ThinkShift 风格的**推理强度滑块**放进 DeepSeek Harness（DSH）Composer 的原生模型菜单：保留原生模型行，用一条自绘轨道替换原生 effort 行；轨道右侧的独立 `∞` 按钮把「最高档」和 **Persistent 工作模式**合并成一个开关。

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

DSH 以 profile 方式加载插件。把本包放到任意目录后，在 profile 目录里加依赖与 bundle：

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

打开 Composer 的模型菜单，原本单独的 effort 行会被替换成「思考强度」滑块：

- 拖动松手提交一次；拖动过程只预览最近档位。
- 方向键逐档预览，停止 400ms 后提交；`Enter` / `Space` 立即提交；`Esc` 取消未提交的移动。
- `Home` / `End` 跳到首尾档位。
- 点击 `∞` 直达「最高档 + Persistent 开启」，再点一次回到普通档位。
- 2.5 秒内宿主未确认，自动回滚到原档位并提示。

## Persistent 工作模式

`∞` 位对应的就是本包内置的 Persistent 模式，也可以用斜杠命令控制：

```text
/persistent on
/persistent off
/persistent status
```

开启后（按 Agent 生效、进程内有效）：

- 注入同一 turn 内继续工作的提示与 24 小时墙钟预算；新的人类 turn 会重置预算，同一 turn 内每 12 小时续期一次。
- 提供 `persistent_time()` 与可被新输入唤醒的 `persistent_sleep(ms)`。
- 对该 Agent 限制 `ask_user_question`。
- 不改变权限、审批与任何 provider 侧参数。

## 实现与边界

- 档位来自官方模型目录的 `reasoning.efforts`，按原生顺序排列；切换只改 `reasoningEffort`，保留 provider / model。
- 选档走官方 Session projection 与 Remote：普通 Session 用 `session.selectModel`，可继续的子 Agent 用 `subagents.selectModelByUser`。
- 不读取其他插件的 DOM，不运行时导入 UI primitives；只用公开 slot（`conversation.input.model.options`、`conversation.chat.commandview`）。
- 官方 `session.selectModel` 会把完整选择异步存为应用默认模型，这是 API 行为。
- `deepseek-account` / `deepseek-official` 的 `off` 档与原生菜单一致地被隐藏。
- 模型没有 reasoning 元数据时滑块不显示；一次性子 Agent 会话为只读。
- 卸载本包只会移除滑块，原生模型与 effort 选择仍然可用。

## 开发

```bash
node --check client.js
node --check index.js
node --test test/*.mjs
```

## 许可

本包以 MIT 发布，见 [LICENSE](LICENSE)。

内置 Persistent 实现改编自 MIT 许可的 `dsh-persistent-work`，其许可文本保留在 [LICENSE-PERSISTENT](LICENSE-PERSISTENT)。
ThinkShift 上游为 LGPL-3.0-only；本包未包含其源码，仅参考视觉与交互设计。

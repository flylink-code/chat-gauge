---
status: active
updated: 2026-12-21
---

# 计划与进度

## 当前目标

`v0.4.6` 基于 `v0.4.5`，修复展开「上下文构成」后面板在临界尺寸下持续闪烁的问题。

## 最近一次验证

- 2026-12-21，Windows x64，Node 24。`781f586` 修复前在 482px 视口复现图表宽度逐帧交替，修复后临界尺寸回归、63 组面板检查和 112 项单元测试通过，用户确认实机不再闪烁。

- 2026-12-17，Windows x64，Node 24，Orca 桌面版。`npm run typecheck`、`npm test`（112 项）、`npm run check`、`orca plugin validate . --json` 通过；`node scripts/check-panel.mjs --scenario detailed,missing,codex,antigravity,agy-stale,no-context,empty --no-screenshots` 通过 63 组检查；真实窗口加载开发版 `local.chat-gauge` 并抓取 Claude 运行中会话，确认显示「上次报告」与分类构成。
- 2026-12-16，Windows x64，Node 24，Orca 桌面版。`npm run typecheck`、`npm test`（110 项）、`npm run check`、`orca plugin validate . --json` 通过；`node scripts/check-panel.mjs --scenario detailed,missing,codex,antigravity,agy-stale,no-context,empty --no-screenshots` 通过 63 组检查；只读复测本机 66 条 Antigravity 记录（40 条匹配速率、36 条匹配解码速度、30 条匹配上下文分类明细），真实窗口加载 `local.chat-gauge` 验收通过。
- 2026-12-15，Windows x64，Node 24，Orca 1.4.309。发布前 `npm run typecheck`、`npm test`（107 项）、`npm run check`、`orca plugin validate . --json` 通过；`node scripts/check-panel.mjs --scenario detailed,missing,codex,antigravity,agy-stale,no-context,empty --no-screenshots` 通过 63 组检查。
- 2026-12-14，Windows x64，Node 24，Orca 1.4.309。`npm run typecheck`、`npm test`（107 项）、`npm run check`、`orca plugin validate . --json` 通过。
- `node scripts/check-panel.mjs --scenario detailed,missing,codex,antigravity,agy-stale,no-context,empty --no-screenshots` 通过 63 组检查。另用本机 Antigravity 历史快照在浏览器回放，截图在 `.orca/check/agy-history-dark-360.png`。数据覆盖见 `agent/context/research/agy-throughput.md`。
- 桌面验收重点核对生成期间与完成后的切换、缓存命中率、工具排行及历史缺失时的降级显示。

## v0.4.0 桌面验收

- 2026-12-14，Windows x64，Node v24.15.0，Orca 1.4.309，Codex 0.177.4。以 `5645ebf` 加 0.4.0 版本号加载开发插件，桌面截图位于本地 `.orca/shots/rc*.png`。切换 Codex 对话后，侧栏和状态栏同步显示 13,213 token、约 1.9 tok/s。切回运行中对话后旧速率清空、用量继续刷新，整个窗口视图和工具排行均可操作。
- 跨工作区复核成功。Claude 显示 120,230 token 和分类树图，Antigravity 显示 5,147 输出 token、3 次调用、约 137.7 tok/s 解码速度。验收后已恢复原工作区并卸载临时开发插件。
- `npm run typecheck`、`npm test`（101 项）、`npm run check`、`orca plugin validate . --json` 均通过。复现步骤见 `README.md` 的 Develop 节。
- `node scripts/check-panel.mjs` 默认 27 组浏览器检查通过。另在浏览器回放本工程 Worker 快照（上报 217,181 token）和本机独立历史压缩样本（267,685 → 16,704 token）。截图在 `.orca/check/`。5 个 Codex 线程中 4 个取得构成，1 个存在多份同线程文件，跳过估算。
- 只读复测 5 个本机 Codex 会话，3 个有宿主成功轮次，3 个均经 `providerRate` 返回五项新增字段，另外 2 个缺少可用宿主轮次。逐响应解码时长缺少可靠来源，见 `agent/context/research/codex-usage.md`。

## 发布记录

- `v0.4.6`（2026-12-21）为垂直滚动条预留空间，修复上下文构成闪烁，并增加逐帧宽度回归检查。

- `v0.4.5`（2026-12-17）修复 Claude 运行中轮次保留最近报告的分类构成并标注上次报告时间。
- `v0.4.4`（`aa223ae`，2026-12-16）更新插件商店浅/深色展示图，并同步中英文 README 与支持矩阵说明。
- `v0.4.3`（`cf1e1ad`，2026-12-16）合并双上下文进度条为顶部统一上下文卡片（默认收起构成树图），并适配新版 Orca 的 Antigravity 隔离会话目录与恢复轮次启动延迟。
- `v0.4.2`（`b16adea`，2026-12-15）发布上下文构成折叠与色块缩放。
- `v0.4.1`（2026-12-15）发布 Antigravity 用量、首 token 延迟与缓存命中率、上下文分类估算、工具调用排行和逐调用计时匹配修正。
- `v0.4.0`（`7979fa7`）发布 Codex 用量统计、上下文分类估算、工具排行和压缩历史。

- `v0.3.3`（`1cb1d65`）发布 Antigravity 解码速度卡片。整轮吞吐与解码速度的口径见 `README_zh.md`。
- `v0.3.2`（`71f6edb`）合入双语插件描述、图标和截图。
- `v0.3.1`（`dbb0de9`，PR #2）合入手动选择对话标签，按工作区记住选择。焦点跟随的取舍见 `docs/adr/0002-manual-chat-tabs.md` 和 `agent/context/archive/chat-focus-follow.md`。候选版通过 90 项测试及 `node scripts/check-panel.mjs` 的标签切换检查。
- `v0.2.0` 发布响应式 HTML 侧栏、Claude 彩色上下文树图、缺数据提示和精简状态栏。发布前 28 项测试通过，见 `docs/ui-v2.md`。

## Antigravity 历史验证

- 本机历史已验证当前成功轮次和可匹配的整轮吞吐，见 `agent/context/research/agy-throughput.md`。解码速度开发阶段通过 93 项测试。
- 5 个本机会话（含正在使用的库）只读解码成功。2026-11-27 真实 Orca 1.4.278 + Antigravity 氢模型（gemini-4-hydrogen-high）发起一次极短请求：整轮 5.38 s、33 token，`gauge.get` 返回 decode 首字 4.65 s、流式 0.16 s、1 次调用；流式不足 1 s 不显示解码速度（样本太短）。面板卡片已用合成数据渲染确认。第二次请求（约 500 词）会话库读出 1 次调用、5,489 输出 token、流式 24.9 s、首字 3.3 s，约 220 tok/s；当时 Orca 活动工作区已切换，插件名单只剩另一个对话，未能经 `gauge.get` 端到端复核这一次。

## 下一步

1. Codex 多账号和同线程多份日志场景继续核对匹配范围。
2. OpenCode 1.x/2.x、Copilot、Pi、Gemini 原生会话逐一核对账号绑定、完成时刻与显示口径。
3. 其余 ACP Agent 先验证宿主窗口与轮次事实，取得同一会话的真实输出计数与计时后再增加专用速率。
4. 社区目录收录结果待核对状态页，发布入口见 `docs/marketplace.md`。官方分类遥测 RPC 待用户决定。

---
status: active
updated: 2026-12-14
---

# 计划与进度

## 当前目标

以 `v0.3.3`（`1cb1d65`）为基线，补齐 Windows 本机原生 Chat 的真机会话验证。`docs/multi-agent.md` 按 Orca 1.4.274 的 20 个 ACP 注册项和 3 个独立原生适配器记录支持范围。终端、WSL 和远程会话在范围外。

## 最近一次验证

- 2026-12-14，Windows x64，Node v24.15.0，Orca CLI 1.4.309。`4baec5a` 与 `v0.3.3` 仅进度卡有差异。
- 首次接手时缺少 `tsc` 和 `.orca/types/`。按根入口执行 `npm ci` 和 `orca plugin types . --json` 后，独立会话复测 `npm run typecheck` 通过。
- `npm test` 的 94 项合成测试全部通过，`npm run check` 通过，`orca plugin validate . --json` 返回 `valid: true`。
- 依据为本次命令输出，复现步骤见 `README.md` 的 Develop 节。本次未运行浏览器面板交互、真实会话读取或桌面窗口验证。

## 发布记录

- `v0.3.3`（`1cb1d65`）发布 Antigravity 解码速度卡片。整轮吞吐与解码速度的口径见 `README_zh.md`。
- `v0.3.2`（`71f6edb`）合入双语插件描述、图标和截图。
- `v0.3.1`（`dbb0de9`，PR #2）合入手动选择对话标签，按工作区记住选择。焦点跟随的取舍见 `docs/adr/0002-manual-chat-tabs.md` 和 `agent/context/archive/chat-focus-follow.md`。候选版通过 90 项测试及 `node scripts/check-panel.mjs` 的标签切换检查。
- `v0.2.0` 发布响应式 HTML 侧栏、Claude 彩色上下文树图、缺数据提示和精简状态栏。发布前 28 项测试通过，见 `docs/ui-v2.md`。

## Antigravity 历史验证

- 本机历史已验证当前成功轮次和可匹配的整轮吞吐，见 `agent/context/research/agy-throughput.md`。解码速度开发阶段通过 93 项测试。
- 5 个本机会话（含正在使用的库）只读解码成功。2026-11-27 真实 Orca 1.4.278 + Antigravity 氢模型（gemini-4-hydrogen-high）发起一次极短请求：整轮 5.38 s、33 token，`gauge.get` 返回 decode 首字 4.65 s、流式 0.16 s、1 次调用；流式不足 1 s 不显示解码速度（样本太短）。面板卡片已用合成数据渲染确认。第二次请求（约 500 词）会话库读出 1 次调用、5,489 输出 token、流式 24.9 s、首字 3.3 s，约 220 tok/s；当时 Orca 活动工作区已切换，插件名单只剩另一个对话，未能经 `gauge.get` 端到端复核这一次。

## 下一步

1. 获得真实窗口审批后，切换对话并核对状态栏、侧栏与所选会话。复核 Antigravity 长样本时保持工作区和会话一致，比对 `gauge.get` 与会话库的输出数及流式时长。
2. 在真实 Codex、OpenCode 1.x/2.x、Copilot、Pi、Gemini 原生会话上逐一核对账号绑定、完成时刻与显示口径。无法精确匹配时指标留空。
3. 其余 ACP Agent 先验证宿主窗口与轮次事实，取得同一会话的真实输出计数与计时后再增加专用速率。
4. 社区目录收录结果待核对状态页，发布入口见 `docs/marketplace.md`。官方分类遥测 RPC 待用户决定。

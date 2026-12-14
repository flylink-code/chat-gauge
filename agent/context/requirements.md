---
status: active
updated: 2026-12-14
---

# 需求摘要卡

## 事实源

- `docs/multi-agent.md`：当前各 Agent 的指标来源和验证范围。`docs/mvp.md` 仅记录 0.1 的验收条件。
- `README_zh.md`：面向用户的显示口径与支持范围。

## 当前结论

- 本机 Windows 原生 Chat，状态栏与右侧栏共用快照；不嵌入聊天输入框。各 Agent 的指标来源和验收状态以 `docs/multi-agent.md` 为准。
- 吞吐用 tok/s，上下文用 token 数；窗口上限未知不显示百分比。工作区多会话时列出全部对话标签，默认第一个，用户手动选择并按工作区记住，不猜焦点。

## 未决项

- 真实窗口验收需用户审批。逐项核对切换对话后状态栏和面板是否对应同一会话，以及各 Agent 的计量口径，见 `agent/context/plan.md`。

## 最后更新

- 2026-12-14 / Codex 对照 v0.3.3 文档复核。

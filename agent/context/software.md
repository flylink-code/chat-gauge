---
status: active
updated: 2026-12-14
---

# 软件摘要卡

## 事实源

- `orca-plugin.json`：宿主版本、插件贡献点与权限。
- `docs/multi-agent.md`：当前采集架构与支持矩阵；`docs/mvp.md` 记录初版方案。
- `README.md` 的 Develop 节与 `package.json`：Node 24、TypeScript 开发环境和 Orca CLI 验证命令。

## 当前结论

- `src/source.ts` 负责工作区 Chat 枚举、会话映射和精确查找 transcript。
- `src/codex-context.ts` 按日志增量回放 Codex 上下文，依据宿主报告时间与总量绑定快照。`Snapshot.codexContext` 仅传分类、工具汇总与压缩前后计数，`src/html-map.ts` 与 Claude 共用树图。估算与回退条件见 `docs/multi-agent.md`。
- Codex 的 `src/turn-metrics.ts` 按响应核对整轮累计快照，向 `src/html-panel.ts` 提供 `ProviderRate.codex`。用量按最近成功轮次及截至该轮的线程累计展示，窗口占用单独取宿主报告。计时证据见 `agent/context/research/codex-usage.md`。
- Antigravity 的 `src/agy-metrics.ts` 绑定根轮次，`src/agy-gen.ts` 核对逐次调用计时，`src/agy-history.ts` 处理连续历史和工具统计。`src/context-estimate.ts` 与 Codex 共用分类估算的总量校准逻辑。口径见 `docs/multi-agent.md`。
- `src/context.ts` 用只读 SQL 投影选中会话主线程的上下文事实；`src/transcript.ts` 和 `src/tail.ts` 追读 Claude JSONL，`src/format.ts` 统一计量口径。
- 状态栏与 HTML 侧栏读同一份快照。桌面侧栏从隔离框架的 `window.orca.plugin` 获取会话数据；矩形图默认按已占用分类展示，完整报告可切换整窗视图。见 `docs/ui-v2.md`。

## 未决项

- Orca 内部 SQLite schema 与 Claude JSONL 需要跨版本复测。Codex 已验证本机数据读取和桌面窗口，见 `agent/context/plan.md`。OpenCode 和 Pi 的本机 Chat 数据尚待验证。

## 最后更新

- 2026-12-14 / Codex 对照 `feat/antigravity-0.4.1` 源码和支持矩阵复核。

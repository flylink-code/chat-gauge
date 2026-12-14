---
status: active
updated: 2026-12-14
topic: Codex 原生 Chat 用量与计时
---

# Codex 原生 Chat 用量与计时

## 本机验证

2026-12-14，Windows，Orca 1.4.309，Codex 0.177.4，Chat Gauge v0.3.3。只读核对 Orca 会话记录与对应账号下的 rollout JSONL，未验证桌面面板。

- `node scripts/smoke.mjs '<工作区路径>'` 在本仓库读到 1 个 Codex 上下文。默认 `active` 选择器返回 `selector_not_found`。脚本的 transcript 样本计数仅覆盖 Claude。
- 用 `src/source.ts` 的 `resolveRecord`、`nativeContext`、`nativeTurn` 和 `src/provider-sources.ts` 的 `providerRate` 核对 4 个本机 Codex 会话。4 个均有上下文报告，3 个有可匹配的成功轮次和吞吐，另 1 个当时没有可用的宿主轮次。
- 按末端 `threadId` 和 `CODEX_HOME` 定位 4 份日志。11 个已完成轮次共有 109 条 `token_usage_record`，每轮 1 至 23 个不同的 `response_id`。逐响应 `usage` 的输入、缓存输入、输出、推理输出和总量之和分别等于本轮末条 `turn_token_usage` 的对应值。现有 `token_count` 去重算法的整轮输出也在 11 轮中全部吻合。
- 100 条响应的 `cached_input_tokens` 大于零，6 轮有正的 `reasoning_output_tokens`。11 轮的 `total_tokens` 均等于输入加输出。11 个 `task_complete` 均有正的 `time_to_first_token_ms` 和 `duration_ms`。

## 解码速度复核

- 本机 Codex CLI 0.177.4 的 `codex app-server generate-json-schema --experimental --out <临时目录>` 导出 495 份 JSON。`AgentMessageDeltaNotification` 和 `ReasoningTextDeltaNotification` 有线程、轮次和条目标识，缺少模型端生成时间戳。`ThreadTokenUsageUpdatedNotification` 有用量，缺少逐响应流式时长。
- 2026-12-14 扩大样本后，按本机 Orca 的 Codex 线程与已完成轮次关联 `logs_2.sqlite`。14 轮共 141 个响应，`codex_core::stream_events_utils` 中有 381 个 `codex.response.receive_wait_ms`，其中 176 个值为零。仅 1 轮的记录数恰好等于响应数，包含这些计时的日志可精确关联的 `response_id` 为 0 个。工具日志还会重复携带这些字段。
- 维持整轮平均和独立首 token 延迟。若后续日志提供逐响应流式时长或首末生成时间，先用 `thread_id`、`turn_id`、`response_id` 和输出数核对完整性，再计算整轮输出除以各次流式时长之和。

## 适配口径

- 沿用 `src/turn-metrics.ts` 的账号、线程和轮次边界。校验 `thread_id`、`turn_id`，按 `response_id` 去重。取本轮末条累计值，避免叠加累计快照或与 `token_count` 重复计数。旧格式沿用已有吞吐路径。
- 整轮缓存读取占比用缓存输入合计除以输入合计。推理输出单列，缺值留空。`turn_context.effort` 表示配置，`token_usage_record.model` 表示响应记录中的模型。`thread_token_usage` 为线程累计用量。上下文占用仍取宿主报告，勿把整轮多次重复输入写进 `src/format.ts` 的单次请求估算。
- 首 token 延迟按轮展示。日志缺逐响应流式时长，整轮耗时扣掉首次等待仍包含工具和后续请求等待。样本未见有效的 `rate_limits.primary` 或 `secondary`，额度展示待有数据的账号验证。

## 复核条件

Codex 日志格式或 Orca 绑定方式变化时重新核对。补测长日志截断、压缩、取消、多账号、子线程和缺失字段后再扩展面板。

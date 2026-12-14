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

## 内部遥测与 OpenTelemetry（2026-12-14）

Codex CLI 0.177.4 可以接收服务端的 token 间隔（Time Between Tokens，TBT）。当前 Orca 会话使用 HTTP，标准 OTLP 指标也缺少按响应关联的标识，Chat Gauge 暂无可靠的单轮解码速度来源。

### 本机与官方实现

- 本机 5 个 Orca Codex 线程在 `logs_2.sqlite` 可识别的 `transport` 均为 `responses_http`，未见引擎 TBT 数值。用户配置未显式启用 `runtime_metrics` 或配置 OTLP 导出。
- `codex.response.receive_wait_ms` 计量客户端一次 `next()` 等待事件的时间。`response.completed` 导出输出数和可选 `ttft_ms`，后者从客户端开始接收响应流计至首次 `OutputItemAdded`。两者均缺少服务端首末 token 生成时间。[接收循环](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/src/session/turn.rs#L3468) · [TTFT 计时](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/src/client.rs#L3207) · [完成日志](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/otel/src/events/session_telemetry.rs#L1212)
- `runtime_metrics` 在该版本处于开发阶段，默认关闭。开启后 WebSocket 握手携带 `x-responsesapi-include-timing-metrics: true`，是否返回 `responsesapi.websocket_timing` 取决于服务端。[功能开关](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/features/src/lib.rs#L1615) · [官方合成测试](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/tests/suite/client_websockets.rs#L1651)
- 在该事件的 `timing_metrics` 内，Codex 读取 `engine_service_total_ms`、`engine_service_ttft_total_ms` 和 `engine_{service,iapi}_tbt_across_engine_calls_ms` 等字段。内部运行时摘要对 TBT 直方图取 **sum**，多次观测之和无法直接换算 tok/s。[WebSocket 解析](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/otel/src/events/session_telemetry.rs#L1433) · [运行时摘要](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/otel/src/metrics/runtime_metrics.rs#L148)

### 回环验证

用本机 `codex exec --ephemeral --ignore-user-config --ignore-rules`，在临时目录以命令行参数指定回环地址的合成 Responses 服务及 OTLP HTTP JSON 接收端。分别采集日志、指标和追踪。下表时间均为注入的测试值。

| 条件 | 实际结果 |
| --- | --- |
| HTTP SSE，开启运行时指标，同样注入计时事件 | 日志有事件名，未导出引擎 TBT 指标 |
| WebSocket，关闭运行时指标 | 握手缺少请求计时的头，模拟服务按约定省略计时事件 |
| WebSocket，开启运行时指标，仅正式请求返回计时 | 握手头为 `true`，指标读到引擎服务总耗时 800 ms、TTFT 350 ms、TBT 8.75 ms |
| WebSocket，刻意给预热与正式请求分别注入 5.25 和 8.75 ms | `codex.responses_api_engine_service_tbt.duration_ms` 合并为同一数据点，count 2、sum 14、min 5.25、max 8.75、exemplars 0 |

引擎指标属性只有 `app.version`、`model`、`originator`、`session_source`。资源属性也缺线程、轮次和响应 ID。即使单次导出只有一个样本，也无法从指标本身证明它属于当前对话。回环测试验证客户端行为，真实服务端的字段支持和 TBT 加权口径仍待核实。

### 当前账号真实请求（2026-12-14）

通过本机 Magpie 的 Responses 入口，与当前 Orca 线程的 provider 和模型 `8tou/gpt-6.3-astra` 核对一致。测试使用短数字序列。WebSocket 请求携带 `OpenAI-Beta: responses_websockets=2026-02-06` 和 `x-responsesapi-include-timing-metrics: true`。下表数字取自各响应的 usage 和本地 OTLP 接收端。

| 入口 | 输入 / 输出 token | 文本增量 | 计时证据 |
| --- | --- | --- | --- |
| WebSocket 直连 | 32 / 129（含 4 推理） | 119 | 握手 101，首末文本增量间隔 2546 ms |
| HTTP SSE 直连 | 32 / 123 | 119 | HTTP 200，首末文本增量间隔 2125 ms |
| Codex CLI 0.177.4 临时启用 WebSocket、runtime_metrics 和本机 OTLP Metrics | 13523 / 83 | 79 | 1 次连接、2 个完成事件，整轮 TTFT 4263 ms。文本增量等待时间累计 1300 ms，收到的引擎计时指标为 0 条 |
| WebSocket 直连，完成后继续监听 5 秒 | 32 / 163 | 159 | 首末文本增量间隔 2922 ms，158 个间隔中有 147 个短于 1 ms，完成后无事件 |

4 次均正常完成。直连响应仅见 `created_at`、`completed_at`，未收到 `responsesapi.websocket_timing`。本机入口支持 WebSocket，但当前路由缺少引擎 TBT、引擎 TTFT 和推理总时长。无法区分上游未提供和中间层未转发。客户端增量分批到达，且文本增量数与输出 token 数不同，不能据此报告真实解码速度。再次验证的触发条件为模型路由、计时透传能力或 Codex 计时协议发生变化。

### 接入条件

优先在提供方或 Codex 聚合前保留可与 `token_usage_record` 核对的线程、轮次、响应标识、输出计数和生成时长。若只提供 TBT，先核实单位、跨调用加权、推理 token 范围和首 token 处理；仅当它是同一输出范围的平均 token 间隔时，才可用 `1000 / TBT(ms)` 表示该范围的速率。多响应按有效间隔数与总时长计算。当前插件继续显示整轮平均与首 token 延迟。

## 适配口径

- 沿用 `src/turn-metrics.ts` 的账号、线程和轮次边界。校验 `thread_id`、`turn_id`，按 `response_id` 去重。取本轮末条累计值，避免叠加累计快照或与 `token_count` 重复计数。旧格式沿用已有吞吐路径。
- 整轮缓存读取占比用缓存输入合计除以输入合计。推理输出单列，缺值留空。`turn_context.effort` 表示配置，`token_usage_record.model` 表示响应记录中的模型。`thread_token_usage` 为线程累计用量。上下文占用仍取宿主报告，勿把整轮多次重复输入写进 `src/format.ts` 的单次请求估算。
- 首 token 延迟按轮展示。日志缺逐响应流式时长，整轮耗时扣掉首次等待仍包含工具和后续请求等待。样本未见有效的 `rate_limits.primary` 或 `secondary`，额度展示待有数据的账号验证。

## 上下文构成（2026-12-14）

- 本机 5 个 Orca Codex 会话的最新 `contextUsage.used` 报告都有总量，分类数组均为空。历史中有一条带分类的其他模型报告，不能沿用到当前窗口。`src/context.ts` 读取最新事实。自 `de6a685` 起，`src/html-panel.ts` 为 Claude 和 Codex 共用树图，Codex 缺少宿主分类时由 `src/codex-context.ts` 估算，匹配条件见 `docs/multi-agent.md`。
- Codex 0.177.4 的 `ThreadTokenUsage` 提供最近一次与累计用量，`ThreadUsageBreakdownGroup` 依据模型、推理强度、速度等组织计费数据。两者均缺少按内容类别拆分的当前窗口计数。[用量协议](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L2315) · [计费分组](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/app-server-protocol/src/protocol/v2/thread_usage.rs#L24)
- 以本工程会话第 6 个 `task_complete` 为截止点，按 `session_meta.base_instructions`、`response_item` 的消息文本、调用参数和字符串结果统计，共 424,907 字符。其中工具结果 266,474 字符，占 62.7%。`exec_command` 返回 258,097 字符。排除 2 个图片结果、66 条加密推理、工具定义等。仅代表选定历史字段的字符量，无法据此拆分宿主 token 总数。
- 实现建议：优先展示同一会话当前有效的宿主分类。缺分类时可单列日志构成，按角色和工具类型统计数量、文本体量。项目指令、技能、环境等标签依赖消息格式。仅向面板发送固定类别和汇总数。若估算窗口，先处理压缩替换历史、回滚、工具截断、未记录项及起点不完整等情况，避免重复累计。Codex 内部亦使用模型可见字节估算，含专用多媒体处理。[历史估算](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/src/context_manager/history.rs#L1558) · [压缩与回放](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/src/session/rollout_reconstruction.rs#L364)

## 复核条件

Codex 日志格式或 Orca 绑定方式变化时重新核对。压缩、回滚和增量读取的验证结果见 `agent/context/plan.md`。桌面窗口验收时重点核对取消、多账号和子线程场景下的会话归属。

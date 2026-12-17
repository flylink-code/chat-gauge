# Windows 本机原生 Chat 指标

范围按 Orca v1.4.274 的 [ACP 启动表](https://github.com/stablyai/orca/blob/v1.4.274/src/main/acp/launch/acp-launch-registry.ts) 加 Claude Code、Codex、Pi 三个原生适配器，共 23 个标识。不是终端 Agent 菜单。仅显示本机工作区会话；不启动 Agent、不向模型发送请求。

| Agent | 已接入的吞吐或用量 | 验证范围 |
| --- | --- | --- |
| Claude Code | 已完成请求的输出 / 请求耗时（含首 token 等待）；缓存与上下文构成 | 合成测试、本机 Chat |
| Antigravity（agy） | 主模型整轮吞吐、解码速度、首 token 延迟中位数、模型与调用次数、缓存及用量、上下文估算树图和工具调用排行 | 合成测试、本机历史与浏览器回放，见[证据和限制](../agent/context/research/agy-throughput.md) |
| Codex | 整轮平均吞吐、首 token 延迟、推理强度、响应次数、缓存命中率、本轮和会话累计用量、上下文构成估算、工具排行和压缩记录 | 合成测试、本机原生 Chat 数据链路、浏览器侧栏回放，见[用量与计时](../agent/context/research/codex-usage.md) |
| OpenCode、OpenCode 2 | 选中账号和会话 SQLite 的已完成 assistant 消息：输出 / 消息耗时 | 两版及迁移、托管账号均有合成测试 |
| GitHub Copilot | 根会话完成调用的输出与耗时，排除子 Agent；状态提示按消息平均标注 | 合成测试；本机 CLI 记录字段已核对，未验证 Orca 端到端 |
| Pi | 当前分支已完成 assistant 消息**显式提供时长**才出速率；只有时间戳不推算 | 合成测试；不保证标准 Pi 日志含时长 |
| Gemini CLI | 最近完成消息的输出 token；没有匹配的调用时长，不出速率 | 合成测试 |
| Grok、OMP、Kimi、Cursor、Hermes、Kiro、Goose、Auggie、Kilocode、MiMo Code、Droid、Qwen Code、Cline、Devin、CodeBuddy | 共用下述上下文和整轮计时；没有专用 token 速率适配 | 上游注册表、合成公共链路；不是逐个真机验证 |

**通用读数**：`report` 用 provider 上报的窗口，`estimate` 用输入及缓存计数；`unknown` 不沿用旧读数。无事实不显示数字。非 Claude 会话可单独显示 Orca 最近成功根轮次的耗时，条件是当前 epoch、最近一次 clear 之后，且最新一轮已完成并明确成功；含工具/等待，不是生成耗时。不拿窗口增量计算 tok/s，也不把 ACP 快照的占位零当输出计数。

**会话绑定**：同一工作区多会话要明确选择。专用适配器读取所选会话的 provider handle 与账号限定的本机记录；输出和时间不能对应、超出读取上限、存储缺失或格式变化时，该指标留空。模型调用、消息、整轮是不同分母，侧栏和状态栏悬停提示注明口径。消息/整轮速率不参与上下文或缓存命中率计算。

**Codex 构成估算**。Worker 按账号和线程定位唯一日志，取最近 8 个 `token_count` 中总量一致、与宿主报告相差至多 5 秒的记录。优先使用响应计数时的快照，排除其后才返回的工具结果。文本按 UTF-8 每 4 字节约 1 token 估算，图片按默认缩放图估算。推理依据可匹配的响应计数，密文长度不参与推理估算。工具排名包含参数及返回内容，与树图中的分类重叠。自定义工具名称归入固定分组。

压缩后从 `replacement_history` 重新计量，保留压缩前末次、压缩后首次上报的总量。历史不完整、回滚超出最近 128 个用户轮次检查点、单次读取超过 64 MiB、单行超过 16 MiB 或无法匹配时，省略日志估算。宿主提供的分类优先显示。

**Antigravity 用量与计时**。同时支持 `GEMINI_HOME` 下的历史目录与新版 Orca 的隔离会话目录（`%APPDATA%/orca/agy-sessions/<sha256(sessionId)>`），若同一 `nativeId` 同时出现在多个目录则拒绝猜测。轮次绑定要求宿主窗口 `[startedAt - 1s, completedAt]` 内恰好有一条 `USER_INPUT`（兼容恢复/冷启动时的启动延迟）。最近成功根轮次中每条 `PLANNER_RESPONSE` 的 `input_tokens` 是非缓存输入。整轮缓存命中率为缓存读取合计除以非缓存输入与缓存读取之和。模型名取末次调用。会话累计按主模型调用求和，排除检查点计数。`gen_metadata` 数量与数据库模型步骤数相符时按顺序核对，出现额外记录时要求本轮各调用的非缓存输入、缓存读取、输出三项组合唯一且顺序一致。首 token 延迟取有效值的中位数。所有调用流式时长有效且合计至少 1 秒才显示解码速度。

**Antigravity 构成估算**。优先读同一会话的 `transcript_full.jsonl`，缺失时尝试单文件日志。全量分析限 32 MiB，步骤编号须从 0 连续到本轮末次模型调用。上下文采样须在本轮内，总量须与末次调用的输入加输出相等。按最近一个完成的 `CHECKPOINT` 或会话起点统计文本，每 4 个 UTF-8 字节约 1 token。差额列为未分类，超出总量则等比缩放。检查点仅用作估算起点。并行工具的返回内容无法可靠归属，排行按调用次数排序，仅估算参数。思考文本占用与计费用量分别展示。

**展示**。顶部上下文卡片统一承载用量进度条与可折叠的构成区：有匹配分类构成时进度条按分类配色分段，默认收起树图与图例以优先露出缓存与吞吐指标，点击进度条或卡片内标题行就地展开；展开后默认仅画已占用分类、支持点击色块缩放，报告一致时可切换整个窗口。运行中轮次只有估算时沿用最近一份完整报告的分类构成并标注上次报告时间，树图按该报告自身的用量与窗口绘制。预留、剩余与按需加载分别列出，旧报告注明时间。缓存命中率只用明确报告的缓存读取数 / 全部输入。

来源：[Orca 上下文类型](https://github.com/stablyai/orca/blob/v1.4.274/src/shared/agent-session/conversation-context/agent-session-context-usage.ts)、[ACP 窗口快照](https://github.com/stablyai/orca/blob/v1.4.274/src/main/acp/timeline/acp-context-usage.ts)、[整轮计时](https://github.com/stablyai/orca/blob/v1.4.274/src/shared/agent-session/view/structured-agent-session-turn-timing.ts)。这些本机存储不是稳定的公开 API，更新 Orca 或 Agent 后需复测。

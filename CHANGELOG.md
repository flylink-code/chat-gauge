# 更新记录

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。

## [0.4.6] - 2026-12-21

### Fixed

- 修复在特定侧栏宽度下展开「上下文构成」时，垂直滚动条反复出现和消失导致面板持续闪烁的问题。

## [0.4.5] - 2026-12-17

### Fixed

- Claude 会话轮次运行期间，Orca 写入不含分类的估算上下文事实时不再丢弃最近一份完整报告；上下文卡片会标注「上次报告」并继续显示分类树图与图例，同时按该报告自身的用量与窗口绘制构成。

## [0.4.4] - 2026-12-16

### Changed

- 更新插件商店浅色与深色展示图（中英文并排呈现统一分类配色上下文条、展开后的卡片内树图与图例、缓存命中率与吞吐指标）。
- 同步 `README.md`、`README_zh.md` 与 `docs/multi-agent.md` 中的统一上下文卡片交互、色块缩放及新版 Orca Antigravity 隔离目录说明。

## [0.4.3] - 2026-12-16

### Changed

- 将顶部「上下文窗口」进度条与底部「上下文构成」合并为一张统一上下文卡片：有匹配分类构成时已用段直接按分类配色分段（悬停可查看各分类占比），右侧衔接压缩预留与剩余空间；移除折叠后的第二条摘要进度条和重复时间戳。
- 「上下文构成」默认收起在上下文卡片底部以优先露出缓存命中率与吞吐指标，点击进度条或卡片内标题行即可就地展开树图与图例。

### Fixed

- 适配新版 Orca 的 Antigravity 隔离会话目录（`%APPDATA%\orca\agy-sessions\<sha256(sessionId)>`），并兼容恢复/冷启动轮次中 `USER_INPUT` 晚于 `turn.startedAt` 数秒写入的情况，恢复 Antigravity 详细上下文分类、解码速度与用量显示。

## [0.4.2] - 2026-12-15

### Added

- 上下文构成标题行新增折叠开关，收起后仅显示用量摘要与配色条；快照刷新保留折叠状态，切换对话恢复展开。
- 上下文构成矩形图支持点击色块缩放：单分类铺满图幅，「其他」组按成员分类展开，右上角「返回」恢复全图。

### Changed

- 上下文构成矩形图高度随面板宽度增长，上限从 210 px 提高到 320 px。

## [0.4.1] - 2026-12-15

### Added

- Antigravity 侧栏显示末次调用模型、调用次数、首 token 延迟中位数、缓存命中率和用量；输入包含缓存读取，会话累计汇总完整历史中的主模型调用。
- Antigravity 上下文估算：本轮末次调用与 Orca 上下文估算匹配时，树图按最近检查点或会话开始以来的文本估算分类。
- Antigravity 工具排行按调用次数排序并估算参数占用，工具返回内容在树图单列。

### Changed

- Antigravity 逐调用计时按非缓存输入、缓存读取和输出与 `gen_metadata` 唯一有序匹配，并跳过占位行。
- 仅当所有调用的流式时长有效且合计至少 1 秒时显示解码速度。
- 历史记录存在缺口时，面板可能只显示本轮用量。

### Fixed

- 修正额外生成记录造成的逐调用计时错位，并保留短流的首 token 延迟。

## [0.4.0] - 2026-12-14

### Added

- Codex 上下文分析：树图支持切换已占用 token 和整个窗口，工具占用排行显示调用次数与估算占用，上下文压缩历史对照压缩前后的上报用量。
- Codex 用量：对照最近一轮与会话累计的输入、缓存输入、输出和推理用量；日志提供相应字段时显示首 token 延迟、推理强度和模型响应次数。
- Codex 上下文分类估算：上下文总量取自 Orca，缺少分类时按匹配的本机 Codex 历史估算，面板标明估算来源并单列未分类 token。

[0.4.6]: https://github.com/flylink-code/chat-gauge/compare/v0.4.5...v0.4.6
[0.4.5]: https://github.com/flylink-code/chat-gauge/compare/v0.4.4...v0.4.5
[0.4.4]: https://github.com/flylink-code/chat-gauge/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/flylink-code/chat-gauge/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/flylink-code/chat-gauge/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/flylink-code/chat-gauge/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/flylink-code/chat-gauge/compare/v0.3.3...v0.4.0

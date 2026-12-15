# 更新记录

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。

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

[0.4.1]: https://github.com/flylink-code/chat-gauge/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/flylink-code/chat-gauge/compare/v0.3.3...v0.4.0

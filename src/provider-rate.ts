import type { ContextAnalysis } from './protocol'

/** Model streaming only (no tool or approval time): output tokens over summed stream time. */
export type AgyDecode = { outputTokens: number; streamMs: number; firstTokenMs: number | null; calls: number }
export type TokenUsage = {
  input: number
  cached: number | null
  output: number
  reasoning: number | null
  total: number
}
export type CodexMetrics = {
  firstTokenMs?: number
  effort?: string
  responses?: number
  turn?: TokenUsage
  thread?: TokenUsage
}
export type AgyMetrics = {
  calls: number
  model?: string
  firstTokenMs?: number
  turn?: TokenUsage
  thread?: TokenUsage
  lastTotal?: number
  analysis?: ContextAnalysis
}
export type ProviderRate = {
  scope: 'turn' | 'message'
  outputTokens: number
  durationMs: number
  completedAt: number
  decode?: AgyDecode
  codex?: CodexMetrics
  agy?: AgyMetrics
}

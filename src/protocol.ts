import type { Locale } from './i18n'

export type Chat = { id: string; title: string; state: string; agent: string }
export type ContextCategory = { name: string; tokens: number; deferred?: true }
export type ContextKey = 'system' | 'systemMessage' | 'developer' | 'project' | 'skills' | 'environment' | 'user' | 'assistant'
  | 'arguments' | 'results' | 'definitions' | 'images' | 'reasoning' | 'summary' | 'checkpoint' | 'other'
export type ContextAnalysis = {
  categories: { key: ContextKey; tokens: number }[]
  tools: { name: string; calls: number; tokens: number }[]
  compactions: { before: number | null; after: number | null; at: number | null }[]
  scaled: boolean
}
export type ContextReport = {
  usedTokens: number
  windowTokens: number | null
  model: string | null
  capturedAt: number
  categories: ContextCategory[]
}
export type ContextSample =
  | { kind: 'unknown'; capturedAt: number }
  | { kind: 'report'; usedTokens: number; windowTokens: number | null; model: string | null; capturedAt: number; categories?: ContextCategory[] }
  | { kind: 'estimate'; usedTokens: number; windowTokens: number | null; model: string | null; capturedAt: number; report?: ContextReport }
export type Sample = {
  model: string
  completedAt: number
  inputTokens: number
  cacheReadTokens?: number
  outputTokens: number
  durationMs: number | null
}
export type Snapshot = {
  phase: 'loading' | 'unavailable' | 'empty' | 'waiting' | 'missing' | 'ready'
  locale: Locale
  chats: Chat[]
  selected: string | null
  providerRate?: import('./provider-rate').ProviderRate
  codexContext?: ContextAnalysis
  turn?: import('./native-turn').NativeTurn
  messageUsage?: { model: string | null; inputTokens: number; outputTokens: number; completedAt: number }
  sample: Sample | null
  context: ContextSample | null
  windowTokens: number | null
}
export const emptySnapshot: Snapshot = {
  phase: 'loading', locale: 'en', chats: [], selected: null, sample: null, context: null, windowTokens: null
}

declare module 'orca' {
  interface PluginRequests {
    'gauge.get': { output: Snapshot }
    'gauge.select': { input: { id: string }; output: Snapshot }
  }
  interface PluginPanelEvents {
    'gauge.changed': Snapshot
  }
}

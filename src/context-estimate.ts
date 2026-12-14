import type { ContextAnalysis, ContextKey } from './protocol'

export type ContextTotals = {
  categories: Partial<Record<ContextKey, number>>
  tools: Map<string, ContextAnalysis['tools'][number]>
  compactions: ContextAnalysis['compactions']
}

export function estimateContext(state: ContextTotals, used: number): ContextAnalysis {
  const categories: ContextAnalysis['categories'] = []
  let sum = 0
  for (const key of Object.keys(state.categories) as ContextKey[]) {
    const amount = state.categories[key] ?? 0
    if (amount > 0) categories.push({ key, tokens: amount })
    sum += amount
  }
  // Cap overshoots proportionally. Never distribute missing context among known categories.
  const scale = sum > used ? used / sum : 1
  let remaining = used
  for (const row of categories) {
    row.tokens = Math.floor(row.tokens * scale)
    remaining -= row.tokens
  }
  if (remaining && scale < 1) {
    const largest = categories.reduce((a, b) => a.tokens >= b.tokens ? a : b)
    largest.tokens += remaining
  } else if (remaining) categories.push({ key: 'other', tokens: remaining })
  const tools = [...state.tools.values()].map(tool => ({ ...tool, tokens: Math.floor(tool.tokens * scale) }))
  tools.sort((a, b) => b.tokens - a.tokens || b.calls - a.calls)
  return { categories: categories.filter(row => row.tokens), tools, compactions: state.compactions, scaled: scale < 1 }
}

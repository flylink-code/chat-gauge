import { Buffer } from 'node:buffer'
import type { CallCounts } from './agy-gen'
import type { AgyStep } from './agy-metrics'
import { estimateContext, type ContextTotals } from './context-estimate'
import type { TokenUsage } from './provider-rate'
import type { ContextKey } from './protocol'
import { isRecord, tokenCount } from './transcript'

// Antigravity records uncached input separately from cache reads.
export function sumUsage(calls: CallCounts[]): TokenUsage | null {
  let input = 0, cached = 0, output = 0
  for (const call of calls) {
    if (call.fresh === null || call.cached === null) return null
    input += call.fresh + call.cached
    cached += call.cached
    output += call.outputTokens
  }
  const total = input + output
  return Number.isSafeInteger(total) ? { input, cached, output, total, reasoning: null } : null
}

const toolNames = new Set([
  'read_file', 'run_command', 'view_file', 'write_file', 'write_to_file', 'edit_file', 'replace_file_content',
  'multi_replace_file_content', 'manage_task', 'update_steps', 'search_web', 'call_mcp_tool', 'ask_question',
  'enter_plan_mode', 'exit_plan_mode', 'schedule', 'list_dir', 'find_by_name', 'grep_search', 'command_status'
])
const resultTypes = new Set(['GENERIC', 'RUN_COMMAND', 'VIEW_FILE', 'CODE_ACTION', 'ASK_QUESTION'])
const estimate = (value: unknown) => typeof value === 'string' ? Math.ceil(Buffer.byteLength(value) / 4) : 0

function addContent(state: ContextTotals, row: Record<string, unknown>) {
  const add = (key: ContextKey, amount: number) => {
    state.categories[key] = (state.categories[key] ?? 0) + amount
  }
  const text = estimate(row.content)
  if (row.type === 'USER_INPUT') add('user', text)
  else if (row.type === 'SYSTEM_MESSAGE') add('systemMessage', text)
  else if (row.type === 'CHECKPOINT') add('checkpoint', text)
  else if (typeof row.type === 'string' && resultTypes.has(row.type)) add('results', text)
  else if (row.type === 'PLANNER_RESPONSE') {
    add('assistant', text)
    add('reasoning', estimate(row.thinking))
    if (!Array.isArray(row.tool_calls)) return
    for (const tool of row.tool_calls) {
      if (!isRecord(tool)) continue
      const name = typeof tool.name === 'string' && toolNames.has(tool.name) ? tool.name : 'other'
      const amount = estimate(typeof tool.args === 'string' ? tool.args : JSON.stringify(tool.args))
      add('arguments', amount)
      // Concurrent GENERIC results have no reliable call ID, so rank calls by frequency.
      const prior = state.tools.get(name)
      state.tools.set(name, { name, calls: (prior?.calls ?? 0) + 1, tokens: (prior?.tokens ?? 0) + amount })
    }
  }
}

export function analyzeAgyHistory(data: Buffer, steps: (AgyStep & CallCounts)[]) {
  const last = steps[steps.length - 1]
  const used = sumUsage([last])?.total
  if (!used || last.step > 100_000) return null
  const rows = new Map<number, Record<string, unknown>>()
  for (const line of data.toString('utf8').split('\n')) {
    if (!line) continue
    const row: unknown = JSON.parse(line)
    if (!isRecord(row)) return null
    const step = tokenCount(row.step_index)
    if (step === null || rows.has(step) || step > last.step) return null
    rows.set(step, row)
  }
  if (rows.size !== last.step + 1) return null
  const expected = new Map(steps.map(step => [step.step, step]))
  const all: CallCounts[] = []
  let boundary = 0
  for (let index = 0; index <= last.step; index++) {
    const row = rows.get(index)!
    if (row.type === 'CHECKPOINT' && row.status === 'DONE') boundary = index
    if (row.type !== 'PLANNER_RESPONSE') {
      if (expected.has(index)) return null
      continue
    }
    const outputTokens = tokenCount(row.output_tokens)
    if (outputTokens === null || row.status !== 'DONE' || row.source !== 'MODEL') return null
    if (Array.isArray(row.truncated_fields) && row.truncated_fields.some(field =>
      field === 'input_tokens' || field === 'cache_read_tokens' || field === 'output_tokens')) return null
    const fresh = tokenCount(row.input_tokens), cached = tokenCount(row.cache_read_tokens)
    const step = expected.get(index)
    if (step && (step.outputTokens !== outputTokens || step.fresh !== fresh || step.cached !== cached ||
      typeof row.created_at !== 'string' || Date.parse(row.created_at) !== step.createdAt)) return null
    if (!step && index >= steps[0].step) return null
    all.push({ fresh, cached, outputTokens })
  }
  const thread = sumUsage(all) ?? undefined
  const state: ContextTotals = { categories: {}, tools: new Map(), compactions: [] }
  for (let index = boundary; index <= last.step; index++) {
    const row = rows.get(index)!
    if (row.truncated_fields != null && (!Array.isArray(row.truncated_fields) || row.truncated_fields.length)) return { thread }
    addContent(state, row)
  }
  if (!Object.values(state.categories).some(value => value > 0)) return { thread }
  const analysis = estimateContext(state, used)
  analysis.tools.sort((a, b) => b.calls - a.calls || b.tokens - a.tokens)
  return { thread, analysis }
}

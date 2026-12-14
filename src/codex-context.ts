import { Buffer } from 'node:buffer'
import { open } from 'node:fs/promises'
import type { CodexCategory, CodexContext, ContextSample } from './protocol'
import { isRecord, tokenCount } from './transcript'

type Row = Record<string, unknown>
type Tool = CodexContext['tools'][number]
type Report = Exclude<ContextSample, { kind: 'unknown' }>
const IMAGE_TOKENS = 1844 // Codex 0.177.4 default resized image estimate, ceil(7373 / 4).
const MAX_READ = 64 * 1024 * 1024
const MAX_LINE = 16 * 1024 * 1024
type Totals = {
  categories: Partial<Record<CodexCategory, number>>
  tools: Map<string, Tool>
  compactions: CodexContext['compactions']
  valid: boolean
}

// Only fixed tool labels cross the worker boundary. Custom names can contain private identifiers.
const knownTools = new Set([
  'exec_command', 'write_stdin', 'apply_patch', 'view_image', 'shell', 'shell_command',
  'update_plan', 'spawn_agent', 'send_input', 'wait', 'close_agent', 'resume_agent',
  'list_agents', 'wait_agent', 'send_message', 'tool_search', 'web_search', 'image_gen',
  'list_mcp_resources', 'read_mcp_resource', 'list_mcp_resource_templates', 'request_user_input'
])

function toolName(value: unknown): string {
  if (typeof value !== 'string') return 'other'
  if (value.startsWith('mcp__')) return 'MCP'
  const name = value.replace(/^functions\./, '').replace(/^collaboration__/, '')
  return knownTools.has(name) ? name : 'other'
}

function messageKind(role: unknown, text: string): CodexCategory {
  if (role === 'assistant') return 'assistant'
  if (/^\s*(# AGENTS\.md\b|<user_instructions>|<project_instructions>)/i.test(text)) return 'project'
  if (/^\s*<(skills_instructions|skill)>/.test(text)) return 'skills'
  if (/^\s*<(environment_context|permissions instructions|command_sessions|sandbox_mode)>/.test(text)) return 'environment'
  if (role === 'system') return 'system'
  return role === 'user' ? 'user' : 'developer'
}

const bytes = (value: unknown) => typeof value === 'string' ? Buffer.byteLength(value) : 0
const tokens = (size: number) => Math.ceil(size / 4)

function contentSize(content: unknown): { text: number; images: number } {
  let text = bytes(content)
  let images = 0
  if (Array.isArray(content)) {
    for (const part of content) {
      if (!isRecord(part)) continue
      if (part.type === 'input_image') images += IMAGE_TOKENS
      else text += bytes(part.text)
    }
  }
  return { text: tokens(text), images }
}

function empty(base: number): Totals {
  return { categories: { system: base }, tools: new Map(), compactions: [], valid: true }
}

function copy(state: Totals): Totals {
  return {
    ...state, categories: { ...state.categories }, tools: new Map(state.tools),
    compactions: state.compactions.map(event => ({ ...event }))
  }
}

function estimate(state: Totals, used: number): CodexContext {
  const categories: CodexContext['categories'] = []
  let sum = 0
  for (const key of Object.keys(state.categories) as CodexCategory[]) {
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

// Keep only counters, call bindings and recent usage boundaries, never the parsed messages.
class Replay {
  private base = 0
  private state = empty(0)
  private calls = new Map<string, string>()
  private checkpoints: Totals[] = []
  private start: Totals | null = null
  private lastUsage: number | null = null
  private pending: { used: number; state: Totals } | null = null
  private reports: { used: number; at: number; state: Totals }[] = []
  private outputLimit = Infinity
  private reasoningPending = false

  private add(key: CodexCategory, amount: number) {
    const counts = this.state.categories
    counts[key] = (counts[key] ?? 0) + amount
  }

  private tool(name: string, calls: number, amount: number) {
    const prior = this.state.tools.get(name)
    this.state.tools.set(name, { name, calls: (prior?.calls ?? 0) + calls, tokens: (prior?.tokens ?? 0) + amount })
  }

  private item(item: Row, summary?: unknown) {
    const kind = item.type
    if (kind === 'message' || kind === 'agent_message') {
      const parts = Array.isArray(item.content) ? item.content : [item.content]
      for (const part of parts) {
        if (isRecord(part) && part.type === 'input_image') {
          this.add('images', IMAGE_TOKENS)
          continue
        }
        const text = isRecord(part) ? part.text : part
        if (typeof text !== 'string' || !text) continue
        const key = text === summary ? 'summary' : messageKind(item.role ?? 'assistant', text)
        if (key === 'user' && this.start) {
          this.checkpoints.push(this.start)
          if (this.checkpoints.length > 128) this.checkpoints.shift()
          this.start = null
        }
        this.add(key, tokens(bytes(text)))
      }
      return
    }
    if (kind === 'reasoning') {
      this.reasoningPending = true
      return
    }
    if (kind === 'compaction' || kind === 'context_compaction') {
      this.add('summary', tokens(bytes(item.encrypted_content) / 3))
      return
    }
    if (kind === 'tool_search_output' || kind === 'tool_declarations') {
      if (Array.isArray(item.tools)) this.add('definitions', tokens(bytes(JSON.stringify(item.tools))))
      if (typeof item.call_id === 'string') this.calls.delete(item.call_id)
      return
    }
    const id = typeof item.call_id === 'string' && item.call_id.length <= 512 ? item.call_id : null
    if (kind === 'function_call' || kind === 'custom_tool_call' || kind === 'tool_search_call') {
      const name = kind === 'tool_search_call' ? 'tool_search' : toolName(item.name)
      if (id && this.calls.size < 4096) this.calls.set(id, name)
      const args = item.arguments ?? item.input
      const amount = tokens(bytes(item.name) + bytes(isRecord(args) ? JSON.stringify(args) : args))
      this.add('arguments', amount)
      this.tool(name, 1, amount)
    } else if (kind === 'function_call_output' || kind === 'custom_tool_call_output') {
      const { text, images } = contentSize(item.output)
      const amount = Math.min(text, this.outputLimit)
      this.add('results', amount)
      this.add('images', images)
      this.tool((id && this.calls.get(id)) || toolName(item.name), 0, amount + images)
      if (id) this.calls.delete(id)
    }
  }

  private boundary() {
    this.calls.clear()
    this.pending = null
    this.reports = []
    this.start = null
    this.lastUsage = null
    this.reasoningPending = false
  }

  consume(row: Row, expected: string) {
    const p = row.payload
    if (row.type === 'session_meta' && (!isRecord(p) || p.id !== expected)) throw new Error('Mismatched Codex thread')
    if (!isRecord(p)) return
    const at = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN
    if (row.type === 'session_meta') {
      if (isRecord(p.base_instructions)) this.base = tokens(bytes(p.base_instructions.text))
      this.state.categories.system = this.base
    } else if (row.type === 'turn_context') {
      const policy = p.truncation_policy
      const limit = isRecord(policy) ? tokenCount(policy.limit) : null
      this.outputLimit = isRecord(policy) && limit !== null ? (policy.mode === 'bytes' ? tokens(limit) : limit) : Infinity
    } else if (row.type === 'response_item') {
      this.item(p)
    } else if (row.type === 'token_usage_record' && p.thread_id === expected && isRecord(p.usage)) {
      const used = tokenCount(p.usage.total_tokens)
      // Encrypted envelopes vary by provider. Attribute only explicit response counters.
      const reasoning = tokenCount(p.usage.reasoning_output_tokens)
      if (this.reasoningPending && reasoning && reasoning <= (tokenCount(p.usage.output_tokens) ?? 0)) {
        this.add('reasoning', reasoning)
      }
      this.reasoningPending = false
      this.pending = used ? { used, state: copy(this.state) } : null
    } else if (row.type === 'compacted') {
      const events = this.state.compactions
      events.push({ before: this.lastUsage, after: null, at: Number.isFinite(at) ? at : null })
      this.boundary()
      this.state = empty(this.base)
      this.state.compactions = events
      this.state.valid = Array.isArray(p.replacement_history)
      if (Array.isArray(p.replacement_history)) {
        for (const item of p.replacement_history) if (isRecord(item)) this.item(item, p.message)
      }
    } else if (row.type === 'event_msg') {
      if (p.type === 'task_started' || p.type === 'turn_started') {
        this.start = copy(this.state)
      } else if (p.type === 'thread_rolled_back') {
        const n = tokenCount(p.num_turns)
        this.boundary()
        if (!n || n > this.checkpoints.length) {
          this.state.valid = false
          this.checkpoints = []
        } else this.state = this.checkpoints.splice(-n)[0]
      } else if (p.type === 'token_count' && isRecord(p.info) && isRecord(p.info.last_token_usage)) {
        const used = tokenCount(p.info.last_token_usage.total_tokens)
        if (!used || !Number.isFinite(at)) return
        const last = this.state.compactions.at(-1)
        if (last && last.after === null) {
          last.after = used
          const pendingLast = this.pending?.state.compactions.at(-1)
          if (pendingLast) pendingLast.after = used
        }
        const prior = this.reports.at(-1)
        // Results can arrive between a response's usage record and its token_count notification.
        let state: Totals
        if (this.pending?.used === used) state = this.pending.state
        else if (!this.pending && prior?.used === used) state = prior.state
        else state = copy(this.state)
        if (p.info.last_usage_includes_reasoning === false) delete state.categories.reasoning
        this.pending = null
        this.reasoningPending = false
        this.lastUsage = used
        this.reports.push({ used, at, state })
        if (this.reports.length > 8) this.reports.shift()
      }
    }
  }

  match(report: Report): CodexContext | null {
    const match = [...this.reports].reverse().find(entry => entry.used === report.usedTokens && Math.abs(entry.at - report.capturedAt) <= 5000)
    if (!match?.state.valid || !Object.values(match.state.categories).some(amount => amount > 0)) return null
    return estimate(match.state, match.used)
  }
}

let cache: { identity: string; offset: number; modified: number; replay: Replay } | undefined

export async function analyzeRollout(path: string, expected: string, report: Report): Promise<CodexContext | null> {
  const file = await open(path, 'r')
  try {
    const stat = await file.stat()
    const identity = `${expected}:${path}:${stat.dev}:${stat.ino}:${stat.birthtimeMs}`
    const prior = cache?.identity === identity && (stat.size > cache.offset ||
      (stat.size === cache.offset && stat.mtimeMs === cache.modified)) ? cache : undefined
    const replay = prior?.replay ?? new Replay()
    let offset = prior?.offset ?? 0
    if (!stat.isFile() || stat.size - offset > MAX_READ) return null
    if (offset === stat.size) return replay.match(report)
    // Commit only newline-terminated rows. A partial append is retried from its start.
    const stream = file.createReadStream({ start: offset, end: stat.size - 1, autoClose: false, highWaterMark: 256 * 1024 })
    let pending: Buffer[] = []
    let pendingBytes = 0
    for await (const chunk of stream) {
      let start = 0
      for (let end = chunk.indexOf(10); end >= 0; end = chunk.indexOf(10, start)) {
        const tail = chunk.subarray(start, end)
        if (pendingBytes + tail.length > MAX_LINE) throw new Error('Oversized Codex record')
        const line = (pending.length ? Buffer.concat([...pending, tail]) : tail).toString('utf8')
        const row: unknown = JSON.parse(line.replace(/^\uFEFF/, ''))
        if (!isRecord(row) || (!offset && row.type !== 'session_meta')) throw new Error('Invalid Codex record')
        replay.consume(row, expected)
        offset += pendingBytes + tail.length + 1
        start = end + 1
        pending = []
        pendingBytes = 0
      }
      pending.push(chunk.subarray(start))
      pendingBytes += chunk.length - start
      if (pendingBytes > MAX_LINE) throw new Error('Oversized Codex record')
    }
    cache = { identity, offset, modified: stat.mtimeMs, replay }
    return replay.match(report)
  } catch {
    cache = undefined
    return null
  } finally { await file.close() }
}

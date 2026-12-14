import { Buffer } from 'node:buffer'
import { lstat } from 'node:fs/promises'

/**
 * Per-model-call timing from agy's own conversation database
 * (`<GEMINI_HOME>/<root>/conversations/<id>.db`, table `gen_metadata`).
 *
 * The field numbers were reverse-engineered by the third-party q1uuuu/agy-context
 * plugin and re-checked locally against transcript output counts; Google does not
 * document them. Every consumer must therefore cross-check the counts and treat
 * any mismatch as "no data". Only numeric fields are read; no text leaves SQLite.
 *
 * gen_metadata.data = message { f1: call { f4: usage { f2: fresh, f3: output, f5: cached },
 *   f11: Duration first_text, f12: Duration stream } }
 */
export type CallCounts = { fresh: number | null; cached: number | null; outputTokens: number }
export type GenCall = CallCounts & { firstTokenMs: number | null; streamMs: number | null }

const MAX_BLOB_BYTES = 16 * 1024 * 1024
const MAX_ROWS = 20_000
const PLANNER_STEP_TYPE = 15

type Field = { num: number; wire: number; varint: bigint | null; bytes: Buffer | null }

function varint(buf: Buffer, at: number): { value: bigint; next: number } {
  let value = 0n
  let shift = 0n
  for (let offset = at; offset < buf.length && shift < 70n; offset++) {
    const byte = buf[offset]
    value |= BigInt(byte & 0x7f) << shift
    if ((byte & 0x80) === 0) return { value, next: offset + 1 }
    shift += 7n
  }
  throw new Error('bad varint')
}

function fields(buf: Buffer): Field[] {
  const out: Field[] = []
  let at = 0
  while (at < buf.length) {
    const tag = varint(buf, at)
    at = tag.next
    const num = Number(tag.value >> 3n)
    const wire = Number(tag.value & 7n)
    if (wire === 0) {
      const v = varint(buf, at)
      at = v.next
      out.push({ num, wire, varint: v.value, bytes: null })
    } else if (wire === 2) {
      const len = varint(buf, at)
      const end = len.next + Number(len.value)
      if (!Number.isSafeInteger(end) || end > buf.length) throw new Error('bad length')
      out.push({ num, wire, varint: null, bytes: buf.subarray(len.next, end) })
      at = end
    } else if (wire === 1 || wire === 5) {
      at += wire === 1 ? 8 : 4
      if (at > buf.length) throw new Error('bad fixed')
    } else throw new Error('bad wire')
  }
  return out
}

const message = (buf: Buffer | null, num: number): Buffer | null =>
  buf ? fields(buf).find((f) => f.num === num && f.wire === 2)?.bytes ?? null : null

const integer = (buf: Buffer | null, num: number): number | null => {
  const value = buf ? fields(buf).find((f) => f.num === num && f.wire === 0)?.varint : null
  return value === null || value === undefined || value > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(value)
}

/** protobuf Duration -> milliseconds; absent, zero or malformed is null. */
function durationMs(buf: Buffer | null): number | null {
  if (!buf) return null
  const seconds = integer(buf, 1) ?? 0
  const nanos = integer(buf, 2) ?? 0
  if (nanos >= 1e9) return null
  const ms = seconds * 1000 + nanos / 1e6
  return Number.isFinite(ms) && ms > 0 ? ms : null
}

export function decodeGenCall(data: Uint8Array): GenCall | null {
  try {
    const call = message(Buffer.from(data), 1)
    const usage = message(call, 4)
    const outputTokens = integer(usage, 3)
    if (outputTokens === null) return null
    const fresh = integer(usage, 2)
    // Proto3 omits zero cache reads. Older records may only carry an output count.
    const cached = integer(usage, 5) ?? (fresh === null ? null : 0)
    return { fresh, cached, outputTokens, firstTokenMs: durationMs(message(call, 11)), streamMs: durationMs(message(call, 12)) }
  } catch {
    return null
  }
}

function key(call: CallCounts): string | null {
  if (call.fresh === null || call.cached === null) return null
  return `${call.fresh}:${call.cached}:${call.outputTokens}`
}

// Extra generation rows can shift every ordinal. Only accept unique, ordered matches.
function matchCalls(planners: number[], calls: GenCall[], steps: (CallCounts & { step: number })[], shifted: boolean): GenCall[] | null {
  const positions = new Map(planners.map((step, index) => [step, index]))
  if (positions.size !== planners.length || calls.length < planners.length) return null
  const byCounts = new Map<string, number>()
  if (shifted) {
    for (const [index, call] of calls.entries()) {
      const counts = key(call)
      if (counts !== null) byCounts.set(counts, byCounts.has(counts) ? -1 : index)
    }
  }
  const matched: GenCall[] = []
  let previous = -1
  for (const step of steps) {
    const ordinal = positions.get(step.step)
    if (ordinal === undefined) return null
    const stepKey = key(step)
    const index = shifted ? byCounts.get(stepKey ?? '') : ordinal
    if (index === undefined || index <= previous) return null
    const call = calls[index]
    if (call.outputTokens !== step.outputTokens) return null
    const callKey = key(call)
    if (stepKey !== null && callKey !== null && stepKey !== callKey) return null
    previous = index
    matched.push(call)
  }
  return matched
}

export async function readGenCalls(path: string, steps: (CallCounts & { step: number })[]): Promise<GenCall[] | null> {
  const stat = await lstat(path).catch(() => null)
  if (!stat?.isFile() || stat.isSymbolicLink()) return null
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    db.exec('BEGIN')
    const planners = db.prepare('SELECT idx FROM steps WHERE step_type = ? ORDER BY idx LIMIT ?').all(PLANNER_STEP_TYPE, MAX_ROWS + 1)
    if (!planners.length || planners.length > MAX_ROWS) return null
    const indices: number[] = []
    for (const row of planners) {
      if (typeof row.idx !== 'number' || !Number.isSafeInteger(row.idx)) return null
      indices.push(row.idx)
    }
    const rows = db.prepare(
      'SELECT idx, CASE WHEN length(data) <= ? THEN data ELSE NULL END AS data FROM gen_metadata ORDER BY idx LIMIT ?'
    ).iterate(MAX_BLOB_BYTES, MAX_ROWS + 1)
    const calls: GenCall[] = []
    let last = -1, rowCount = 0
    for (const row of rows) {
      rowCount++
      if (rowCount > MAX_ROWS || typeof row.idx !== 'number' || row.idx <= last || !(row.data instanceof Uint8Array)) return null
      last = row.idx
      const call = decodeGenCall(row.data)
      if (!call) {
        // Observed agy placeholder: a usage message containing only field 1, no counters.
        const usage = message(message(Buffer.from(row.data), 1), 4)
        const entries = usage && fields(usage)
        if (entries?.length === 1 && entries[0].num === 1) continue
        return null
      }
      calls.push(call)
    }
    return matchCalls(indices, calls, steps, rowCount !== indices.length)
  } finally {
    db.close()
  }
}

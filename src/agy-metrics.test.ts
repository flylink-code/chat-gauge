import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { DatabaseSync } from 'node:sqlite'
import { readAgyRate, readAgySteps } from './agy-metrics'

const nativeId = '00000000-0000-0000-0000-000000000001'
const otherId = '00000000-0000-0000-0000-000000000002'
const t0 = Date.UTC(2026, 0, 1, 0, 0, 0)
const iso = (ms: number) => new Date(ms).toISOString()

const user = (at: number) => ({
  type: 'USER_INPUT', source: 'USER_EXPLICIT', status: 'DONE', step_index: 0,
  created_at: iso(at), content: 'synthetic'
})
const planner = (step: number, at: number, output: number | null, extra: Record<string, unknown> = {}) => ({
  type: 'PLANNER_RESPONSE', source: 'MODEL', status: 'DONE', step_index: step,
  created_at: iso(at), model: 'synthetic/model', output_tokens: output, ...extra
})
const generic = (step: number, at: number, status = 'DONE') => ({
  type: 'GENERIC', source: 'MODEL', status, step_index: step, created_at: iso(at), content: 'synthetic'
})
const errorRow = (at: number) => ({
  type: 'ERROR_MESSAGE', source: 'SYSTEM', status: 'DONE', created_at: iso(at), error: 'synthetic'
})

const text = (rows: readonly Record<string, unknown>[]) => rows.map((row) => JSON.stringify(row)).join('\n') + '\n'

function record(home: string, patch: Record<string, unknown> = {}) {
  return {
    schemaVersion: 2,
    provider: 'antigravity',
    location: { executionHostId: 'local', wslDistro: null, workspaceId: 'folder:synthetic' },
    accountHome: { variable: 'GEMINI_HOME', path: home },
    options: { model: 'synthetic/model' },
    providerHandleChain: [{
      linkId: `antigravity-2-${nativeId}`,
      handle: { transport: 'acp', agent: 'antigravity', nativeId },
      origin: 'created'
    }],
    lease: { provenHandleLinkId: `antigravity-2-${nativeId}` },
    ...patch
  }
}

const turn = (startedAt: number, durationMs: number, completedAt = startedAt + durationMs) =>
  ({ startedAt, completedAt, durationMs })

type WriteOptions = { root?: string; id?: string }

async function writeSession(home: string, body: string | readonly Record<string, unknown>[], options: WriteOptions = {}) {
  const id = options.id ?? nativeId
  const logs = join(home, options.root ?? 'antigravity-cli', 'brain', id, '.system_generated', 'logs')
  await mkdir(join(logs, 'chunks', 'transcript'), { recursive: true })
  const bytes = typeof body === 'string' ? body : text(body)
  await writeFile(join(logs, 'transcript.jsonl'), bytes)
  await writeFile(join(logs, 'chunks', 'transcript', '00000000.jsonl'), bytes)
  return logs
}

async function fixture(run: (home: string) => Promise<void>) {
  const home = await mkdtemp(join(tmpdir(), 'chat-gauge-agy-'))
  try { await run(home) } finally { await rm(home, { recursive: true, force: true }) }
}

test('reads a whole-turn primary output count only from the selected native session', () => fixture(async (home) => {
  await writeSession(home, [
    user(t0),
    planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] }),
    generic(2, t0 + 1500),
    planner(3, t0 + 2000, 50)
  ])
  // A tempting newer transcript in the same brain root must never be considered.
  await writeSession(home, [user(t0 + 60_000), planner(1, t0 + 61_000, 99_999)], { id: otherId })

  const window = turn(t0 + 250, 3750, t0 + 4000)
  const rate = await readAgyRate(record(home), window)
  assert.deepEqual(rate, { scope: 'turn', outputTokens: 150, durationMs: 3750, completedAt: t0 + 4000, agy: { calls: 2, model: 'synthetic/model' } })
  assert.deepEqual(await readAgySteps(record(home), window), [
    { step: 1, createdAt: t0 + 1000, outputTokens: 100, model: 'synthetic/model' },
    { step: 3, createdAt: t0 + 2000, outputTokens: 50, model: 'synthetic/model' }
  ])
}))

test('rejects every record that does not name one exact local ACP agy session', () => fixture(async (home) => {
  await writeSession(home, [user(t0), planner(1, t0 + 1000, 100)])
  const window = turn(t0 + 250, 3750, t0 + 4000)
  const cases: unknown[] = [
    null,
    {},
    record(home, { schemaVersion: 1 }),
    record(home, { provider: 'claude' }),
    record(home, { location: { executionHostId: 'remote', wslDistro: null } }),
    record(home, { location: { executionHostId: 'local', wslDistro: 'Ubuntu' } }),
    record(home, { accountHome: { variable: 'GEMINI_HOME', path: 'relative/home' } }),
    record(home, { accountHome: { variable: 'HOME', path: home } }),
    record(home, { providerHandleChain: [{ linkId: 'x', handle: { transport: 'acp', agent: 'antigravity', nativeId: '../other' } }] }),
    record(home, { providerHandleChain: [{ linkId: 'x', handle: { transport: 'cli', agent: 'antigravity', nativeId } }] }),
    record(home, { providerHandleChain: [{ linkId: 'x', handle: { transport: 'acp', agent: 'codex', nativeId } }] }),
    record(home, { lease: { provenHandleLinkId: 'different-link' } })
  ]
  for (const value of cases) assert.equal(await readAgyRate(value, window), null)
  assert.equal(await readAgySteps(cases[0], window), null)
}))

test('requires exact turn correspondence and never uses a neighbouring timestamp', () => fixture(async (home) => {
  await writeSession(home, [user(t0 - 1500), planner(1, t0 - 500, 100)])
  const window = turn(t0 + 250, 3750, t0 + 4000)
  assert.equal(await readAgyRate(record(home), window), null)

  // Two prompts inside agy's one-second timestamp precision are ambiguous.
  await writeSession(home, [user(t0), user(t0 + 600), planner(1, t0 + 1000, 100)])
  assert.equal(await readAgyRate(record(home), window), null)
  assert.equal(await readAgySteps(record(home), window), null)

  // A second prompt before Orca finished the turn means one prompt did not bound it.
  await writeSession(home, [user(t0), user(t0 + 2000), planner(1, t0 + 3000, 100)])
  assert.equal(await readAgyRate(record(home), window), null)
}))

test('selects the caller turn, not the newest user input in the transcript', () => fixture(async (home) => {
  await writeSession(home, [
    user(t0), planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] }), planner(2, t0 + 2000, 25),
    user(t0 + 5000), planner(3, t0 + 6000, 900, { tool_calls: [{ name: 'run_command' }] }), planner(4, t0 + 7000, 900)
  ])
  const rate = await readAgyRate(record(home), turn(t0 + 250, 2750, t0 + 3000))
  assert.deepEqual(rate, { scope: 'turn', outputTokens: 125, durationMs: 2750, completedAt: t0 + 3000, agy: { calls: 2, model: 'synthetic/model' } })
}))

test('accepts a stale non-primary RUNNING tool row but not an unfinished tail', () => fixture(async (home) => {
  const window = turn(t0 + 250, 3750, t0 + 4000)
  await writeSession(home, [user(t0), generic(1, t0 + 500, 'RUNNING'), planner(2, t0 + 1000, 100)])
  assert.equal((await readAgyRate(record(home), window))?.outputTokens, 100)

  // The same running row after the last model call leaves the turn unfinished.
  await writeSession(home, [
    user(t0), planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] }), generic(2, t0 + 1500, 'RUNNING')
  ])
  assert.equal(await readAgyRate(record(home), window), null)
}))

test('rejects incomplete, failed, duplicated or truncated primary counts', () => fixture(async (home) => {
  const window = turn(t0 + 250, 3750, t0 + 4000)
  const cases: Record<string, unknown>[][] = [
    [user(t0), planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] }), planner(2, t0 + 2000, null)],
    [user(t0), planner(1, t0 + 1000, 100, { status: 'RUNNING' })],
    [user(t0), planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] }), errorRow(t0 + 2000)],
    [user(t0), errorRow(t0 + 500), planner(1, t0 + 1000, 100)],
    [user(t0), planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] })],
    [user(t0), planner(1, t0 + 1000, 100, { truncated_fields: ['output_tokens'] })],
    [user(t0), planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] }), planner(1, t0 + 2000, 100)],
    [user(t0), planner(1, t0 + 1000, 100, { source: 'SUBAGENT' })],
    [user(t0), generic(1, t0 + 1000)],
    [user(t0), planner(1, t0 + 1000, 0)],
    [user(t0), planner(1, t0 + 5000, 100)]
  ]
  for (const rows of cases) {
    await writeSession(home, rows)
    assert.equal(await readAgyRate(record(home), window), null)
  }
}))

test('rejects unreadable or ambiguous transcript evidence', () => fixture(async (home) => {
  const window = turn(t0 + 250, 3750, t0 + 4000)

  // A final record without its newline may be half-written.
  await writeSession(home, text([user(t0), planner(1, t0 + 1000, 100)]).trimEnd())
  assert.equal(await readAgyRate(record(home), window), null)

  // The merged file must agree byte-for-byte with the chunk it claims to concatenate.
  const logs = await writeSession(home, [user(t0), planner(1, t0 + 1000, 100)])
  await writeFile(join(logs, 'transcript.jsonl'), text([user(t0), planner(1, t0 + 1000, 100)]) + 'x')
  assert.equal(await readAgyRate(record(home), window), null)

  // The same native ID under two agy homes is ambiguous.
  await writeSession(home, [user(t0), planner(1, t0 + 1000, 100)])
  await writeSession(home, [user(t0), planner(1, t0 + 1000, 100)], { root: 'antigravity-acp' })
  assert.equal(await readAgyRate(record(home), window), null)
}))

test('returns nothing when the bound transcript is absent', () => fixture(async (home) => {
  const window = turn(t0 + 250, 3750, t0 + 4000)
  assert.equal(await readAgyRate(record(home), window), null)
  await mkdir(join(home, 'antigravity-cli', 'brain', nativeId, '.system_generated', 'logs'), { recursive: true })
  assert.equal(await readAgyRate(record(home), window), null)
}))

test('requires contiguous chunks but can read them when the merged file is gone', () => fixture(async (home) => {
  const window = turn(t0 + 250, 3750, t0 + 4000)
  const rows = [user(t0), planner(1, t0 + 1000, 100)]
  const logs = await writeSession(home, rows)
  const chunks = join(logs, 'chunks', 'transcript')

  await rename(join(chunks, '00000000.jsonl'), join(chunks, '00000001.jsonl'))
  assert.equal(await readAgyRate(record(home), window), null)

  await rename(join(chunks, '00000001.jsonl'), join(chunks, '00000000.jsonl'))
  await rm(join(logs, 'transcript.jsonl'))
  assert.equal((await readAgyRate(record(home), window))?.outputTokens, 100)
}))

// agy stores one protobuf blob per model call; these helpers build the same shape.
const varint = (value: number): number[] => {
  const out: number[] = []
  let rest = value
  while (rest >= 0x80) { out.push((rest % 0x80) | 0x80); rest = Math.floor(rest / 0x80) }
  return [...out, rest]
}
const field = (num: number, payload: number[]): number[] => [...varint(num * 8 + 2), ...varint(payload.length), ...payload]
const intField = (num: number, value: number): number[] => [...varint(num * 8), ...varint(value)]
const duration = (ms: number): number[] => [...intField(1, Math.floor(ms / 1000)), ...intField(2, (ms % 1000) * 1_000_000)]
const genBlob = ({ output, first: firstMs, stream: streamMs, fresh, cached, placeholder }: GenRow): Buffer => Buffer.from(field(1, [
  ...field(4, placeholder ? intField(1, 1) : [
    ...(fresh === undefined ? [] : intField(2, fresh)), ...intField(3, output), ...(cached ? intField(5, cached) : [])
  ]),
  ...(firstMs === null ? [] : field(11, duration(firstMs))),
  ...(streamMs === null ? [] : field(12, duration(streamMs)))
]))

type GenRow = { output: number; first: number | null; stream: number | null; fresh?: number; cached?: number; placeholder?: boolean }
function writeDatabase(home: string, planners: readonly number[], gens: readonly GenRow[], id = nativeId) {
  const dir = join(home, 'antigravity-cli', 'conversations')
  return mkdir(dir, { recursive: true }).then(() => {
    const db = new DatabaseSync(join(dir, `${id}.db`))
    try {
      db.exec('CREATE TABLE steps (idx INTEGER, step_type INTEGER); CREATE TABLE gen_metadata (idx INTEGER, data BLOB, size INTEGER)')
      let step = 0
      for (const planner of planners) {
        for (; step < planner; step++) db.prepare('INSERT INTO steps VALUES (?, 1)').run(step)
        db.prepare('INSERT INTO steps VALUES (?, 15)').run(planner)
        step++
      }
      gens.forEach((gen, index) => db.prepare('INSERT INTO gen_metadata VALUES (?, ?, 0)').run(index, genBlob(gen)))
    } finally { db.close() }
  })
}

const decodeRows = [user(t0), planner(1, t0 + 1000, 100, { tool_calls: [{ name: 'run_command' }] }), generic(2, t0 + 1500), planner(3, t0 + 2000, 50)]
const decodeWindow = turn(t0 + 250, 3750, t0 + 4000)

test('adds streaming decode speed only when every call matches the conversation database', () => fixture(async (home) => {
  await writeSession(home, decodeRows)
  await writeDatabase(home, [1, 3], [{ output: 100, first: 2000, stream: 2000 }, { output: 50, first: 1000, stream: 500 }])
  const rate = await readAgyRate(record(home), decodeWindow)
  assert.deepEqual(rate, {
    scope: 'turn', outputTokens: 150, durationMs: 3750, completedAt: t0 + 4000,
    agy: { calls: 2, model: 'synthetic/model', firstTokenMs: 1500 },
    decode: { outputTokens: 150, streamMs: 2500, firstTokenMs: 1500, calls: 2 }
  })
}))

test('keeps the turn average when the conversation database is missing or disagrees', () => fixture(async (home) => {
  await writeSession(home, decodeRows)
  const average = { scope: 'turn', outputTokens: 150, durationMs: 3750, completedAt: t0 + 4000, agy: { calls: 2, model: 'synthetic/model' } }
  assert.deepEqual(await readAgyRate(record(home), decodeWindow), average)

  const cases: [number[], GenRow[]][] = [
    // Output count differs from the transcript.
    [[1, 3], [{ output: 100, first: 2000, stream: 2000 }, { output: 51, first: 1000, stream: 500 }]],
    // Planner rows and timing rows disagree in number.
    [[1, 3], [{ output: 100, first: 2000, stream: 2000 }]],
    // The bound call is not among the database's planner steps.
    [[1, 4], [{ output: 100, first: 2000, stream: 2000 }, { output: 50, first: 1000, stream: 500 }]]
  ]
  for (const [planners, gens] of cases) {
    await rm(join(home, 'antigravity-cli', 'conversations'), { recursive: true, force: true })
    await writeDatabase(home, planners, gens)
    assert.deepEqual(await readAgyRate(record(home), decodeWindow), average)
  }

  // Not a database at all.
  await rm(join(home, 'antigravity-cli', 'conversations'), { recursive: true, force: true })
  await mkdir(join(home, 'antigravity-cli', 'conversations'), { recursive: true })
  await writeFile(join(home, 'antigravity-cli', 'conversations', `${nativeId}.db`), 'not sqlite')
  assert.deepEqual(await readAgyRate(record(home), decodeWindow), average)
}))

test('omits first-token latency when no call reports one', () => fixture(async (home) => {
  await writeSession(home, decodeRows)
  await writeDatabase(home, [1, 3], [{ output: 100, first: null, stream: 2000 }, { output: 50, first: null, stream: 500 }])
  assert.equal((await readAgyRate(record(home), decodeWindow))?.decode?.firstTokenMs, null)
}))
test('does not report a decode speed for a sub-second stream', () => fixture(async (home) => {
  await writeSession(home, decodeRows)
  await writeDatabase(home, [1, 3], [{ output: 100, first: 2000, stream: 300 }, { output: 50, first: 1000, stream: 200 }])
  const rate = await readAgyRate(record(home), decodeWindow)
  assert.equal(rate?.decode, undefined)
  assert.equal(rate?.agy?.firstTokenMs, 1500)
}))

test('keeps latency when a call has no stream duration', () => fixture(async (home) => {
  await writeSession(home, decodeRows)
  await writeDatabase(home, [1, 3], [{ output: 100, first: 2000, stream: null }, { output: 50, first: 1000, stream: 500 }])
  const rate = await readAgyRate(record(home), decodeWindow)
  assert.equal(rate?.decode, undefined)
  assert.equal(rate?.agy?.firstTokenMs, 1500)
  assert.equal(rate?.outputTokens, 150)
}))

const counted = [user(t0),
  planner(1, t0 + 1000, 50, { input_tokens: 10, cache_read_tokens: 0, tool_calls: [{ name: 'read_file', args: { path: 'private' } }] }),
  generic(2, t0 + 1500), planner(3, t0 + 2000, 50, { input_tokens: 15, cache_read_tokens: 85, content: 'private' })]
const early = { output: 50, fresh: 10, cached: 0, first: 200, stream: 1100 }
const late = { output: 50, fresh: 15, cached: 85, first: 400, stream: 500 }
const placeholder = { output: 0, first: null, stream: null, placeholder: true }

test('matches shifted generation rows by unique usage triples, counting cached input once', () => fixture(async home => {
  await writeSession(home, counted)
  await writeDatabase(home, [1, 3], [early, placeholder, late])
  const rate = await readAgyRate(record(home), decodeWindow)
  assert.deepEqual(rate?.decode, { outputTokens: 100, streamMs: 1600, firstTokenMs: 300, calls: 2 })
  assert.deepEqual(rate?.agy?.turn, { input: 110, cached: 85, output: 100, total: 210, reasoning: null })
  assert.deepEqual(rate?.agy?.thread, rate?.agy?.turn)
  assert.equal(rate?.agy?.lastTotal, 150)
  assert.equal(rate?.agy?.analysis?.categories.reduce((n, row) => n + row.tokens, 0), 150)
  assert.equal(rate?.agy?.analysis?.tools[0].name, 'read_file')
  assert.equal(JSON.stringify(rate).includes('private'), false)
}))

test('rejects duplicate, reversed and inconsistent generation counters without losing usage', () => fixture(async home => {
  await writeSession(home, counted)
  for (const gens of [[early, early, late], [late, placeholder, early], [early, { ...late, cached: 84 }]]) {
    await writeDatabase(home, [1, 3], gens)
    const rate = await readAgyRate(record(home), decodeWindow)
    assert.equal(rate?.decode, undefined)
    assert.equal(rate?.agy?.turn?.total, 210)
    await rm(join(home, 'antigravity-cli', 'conversations', `${nativeId}.db`))
  }
}))

test('missing or truncated counters preserve the whole-turn average and never invent a cache percentage', () => fixture(async home => {
  for (const extra of [{ input_tokens: 10 }, { input_tokens: 10, cache_read_tokens: 50, truncated_fields: ['cache_read_tokens'] }]) {
    await writeSession(home, [user(t0), planner(1, t0 + 1000, 20, extra)])
    const rate = await readAgyRate(record(home), decodeWindow)
    assert.equal(rate?.outputTokens, 20)
    assert.equal(rate?.agy?.turn, undefined)
    assert.equal(rate?.agy?.thread, undefined)
    assert.equal(rate?.agy?.analysis, undefined)
  }
}))

test('tool ranking groups custom names and drops content when transcript snapshots disagree', () => fixture(async home => {
  const rows = [user(t0), planner(1, t0 + 1000, 50, { input_tokens: 10, cache_read_tokens: 0,
    tool_calls: [{ name: 'private', args: { key: 'private' } }, { name: 'read_file' }, { name: 'read_file' }] }), ...counted.slice(2)]
  const logs = await writeSession(home, rows)
  const rate = await readAgyRate(record(home), decodeWindow)
  assert.deepEqual(rate?.agy?.analysis?.tools.map(t => [t.name, t.calls]), [['read_file', 2], ['other', 1]])
  assert.equal(JSON.stringify(rate).includes('private'), false)
  await writeFile(join(logs, 'transcript_full.jsonl'), text([...rows.slice(0, 3), { ...rows[3], output_tokens: 51 }]))
  const stale = await readAgyRate(record(home), decodeWindow)
  assert.equal(stale?.agy?.turn?.total, 210)
  assert.equal(stale?.agy?.thread, undefined)
  assert.equal(stale?.agy?.analysis, undefined)
}))

test('uses the full transcript after a checkpoint, retaining earlier usage but dropping earlier tools', () => fixture(async home => {
  const prefix = [user(t0 - 5000), planner(1, t0 - 4000, 20, { input_tokens: 70, cache_read_tokens: 0, tool_calls: [{ name: 'run_command' }] }),
    { ...generic(2, t0 - 3000), type: 'CHECKPOINT', source: 'SYSTEM' }]
  const full = [...prefix, ...counted.map((row, index) => ({ ...row, step_index: index + 3 }))]
  const logs = await writeSession(home, full.map(row => ({ ...row, truncated_fields: ['content'] })))
  const path = join(logs, 'transcript_full.jsonl')
  await writeFile(path, text(full))
  const details = (await readAgyRate(record(home), decodeWindow))?.agy
  assert.equal(details?.turn?.total, 210)
  assert.equal(details?.thread?.total, 300)
  assert.deepEqual(details?.analysis?.tools.map(t => t.name), ['read_file'])
  assert.equal(details?.analysis?.categories.some(c => c.key === 'checkpoint'), true)
  await writeFile(path, text(full.slice(1)))
  const partial = (await readAgyRate(record(home), decodeWindow))?.agy
  assert.equal(partial?.thread, undefined)
  assert.equal(partial?.analysis, undefined)
  assert.equal(partial?.turn?.total, 210)
}))

test('reads isolated Orca agy-sessions homes and tolerates resumed turn startup delay', () => fixture(async home => {
  const sessionId = '11111111-1111-1111-1111-111111111111'
  const hash = createHash('sha256').update(sessionId).digest('hex').slice(0, 32)
  const appData = join(home, 'appdata')
  const agyRoot = join(appData, 'orca', 'agy-sessions', hash)
  const logs = join(agyRoot, 'brain', nativeId, '.system_generated', 'logs')
  await mkdir(join(logs, 'chunks', 'transcript'), { recursive: true })
  const rows = [
    user(t0 + 4500),
    planner(1, t0 + 5000, 50, { input_tokens: 10, cache_read_tokens: 0, tool_calls: [{ name: 'read_file', args: { path: 'private' } }] }),
    generic(2, t0 + 6000),
    planner(3, t0 + 7000, 50, { input_tokens: 15, cache_read_tokens: 85, content: 'private' })
  ]
  const bytes = text(rows)
  await writeFile(join(logs, 'transcript.jsonl'), bytes)
  await writeFile(join(logs, 'transcript_full.jsonl'), bytes)
  await writeFile(join(logs, 'chunks', 'transcript', '00000000.jsonl'), bytes)

  const resumedTurn = turn(t0, 9000, t0 + 9000)
  const rate = await readAgyRate(record(home, { sessionId }), resumedTurn, appData)
  assert.equal(rate?.outputTokens, 100)
  assert.equal(rate?.agy?.lastTotal, 150)
  assert.equal(rate?.agy?.analysis?.categories.reduce((n, row) => n + row.tokens, 0), 150)
  assert.equal(rate?.agy?.analysis?.tools[0].name, 'read_file')

  // Duplicating the same nativeId under GEMINI_HOME makes the source ambiguous.
  await writeSession(home, rows)
  assert.equal(await readAgyRate(record(home, { sessionId }), resumedTurn, appData), null)
}))

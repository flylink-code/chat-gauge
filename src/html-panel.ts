import { agentLabel, compact, count, metrics } from './format'
import { contextCopy, localTimestamp, messages, resolveLocale } from './i18n'
import { emptySnapshot, type Snapshot, type ContextAnalysis } from './protocol'
import { analysisCopy, categoryNames } from './codex-copy'
import { analyzeBreakdown, barSegments, disposeMap, renderMap, type MapHandle } from './html-map'
import { agyCopy, codexCopy, rateCopy } from './rate-copy'
import type { TokenUsage } from './provider-rate'

const extra = {
  en: {
    why: 'Why is this unavailable?', na: 'Unavailable', noMap: 'No category breakdown',
    buffer: 'Reserved for compaction', manual: 'Custom limit', failed: 'Could not switch chats.',
    expand: 'Click to expand context breakdown', collapse: 'Click to collapse context breakdown',
    categories: (n: number) => n === 1 ? '1 category' : `${n} categories`,
    estimatedCategories: (n: number) => `Estimated · ${n}`
  },
  'zh-CN': {
    why: '为什么没有？', na: '暂无', noMap: '没有分类明细',
    buffer: '压缩预留', manual: '手动上限', failed: '未能切换对话。',
    expand: '点击展开上下文构成', collapse: '点击收起上下文构成',
    categories: (n: number) => `${n} 项分类`,
    estimatedCategories: (n: number) => `估算 · ${n} 项`
  },
  'zh-TW': {
    why: '為什麼沒有？', na: '暫無', noMap: '沒有分類明細',
    buffer: '壓縮預留', manual: '手動上限', failed: '未能切換對話。',
    expand: '點擊展開上下文構成', collapse: '點擊收起上下文構成',
    categories: (n: number) => `${n} 項分類`,
    estimatedCategories: (n: number) => `估算 · ${n} 項`
  }
}
const stateLabels = new Map(Object.entries({ working: 'working', done: 'idle', waiting: 'waitingState', blocked: 'blocked' } as const))
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text !== undefined) node.textContent = text
  return node
}
function contextDetails(details: ContextAnalysis, locale: Snapshot['locale'], agy: boolean) {
  const copy = analysisCopy[locale]
  const fragment = document.createDocumentFragment()
  function group(key: string, title: string, note: string, columns: string[]) {
    const panel = el('details', 'details')
    panel.dataset.state = key
    const table = el('table', 'codex-usage cg-stats')
    const header = table.createTHead().insertRow()
    for (const name of columns) header.append(el('th', '', name))
    panel.append(el('summary', '', title), el('p', 'note', note), table)
    fragment.append(panel)
    return table.createTBody()
  }
  if (details.tools.length) {
    const total = details.tools.reduce((sum, tool) => sum + tool.tokens, 0)
    const ranking = agy ? agyCopy[locale].ranking : copy.tools
    const scope = agy ? agyCopy[locale].scope : copy.scope
    const heading = agy ? `${ranking} · ${count(details.tools.reduce((sum, tool) => sum + tool.calls, 0))}` : `${ranking} · ≈${compact(total)} tok`
    const body = group('tools', heading, scope, [copy.tool, copy.calls, agy ? agyCopy[locale].args : '≈ tok'])
    const mostCalls = details.tools[0].calls
    for (const tool of details.tools) {
      const row = body.insertRow()
      row.append(el('th', '', tool.name === 'other' ? copy.other : tool.name), el('td', '', count(tool.calls)), el('td', '', count(tool.tokens)))
      if (agy && mostCalls) row.style.setProperty('--share', `${100 * tool.calls / mostCalls}%`)
      else if (total) row.style.setProperty('--share', `${100 * tool.tokens / total}%`)
    }
  }
  if (agy) return fragment
  if (details.compactions.length) {
    const body = group('compactions', `${copy.history} · ${details.compactions.length}`, copy.boundary, [copy.time, copy.before, copy.after])
    for (const event of [...details.compactions].reverse()) {
      const time = event.at ? localTimestamp(event.at, locale) : '—'
      const row = body.insertRow()
      row.append(el('th', '', time), el('td', '', event.before === null ? '—' : count(event.before)),
        el('td', '', event.after === null ? '—' : count(event.after)))
    }
  } else fragment.append(el('p', 'note', `${copy.history} · 0`))
  return fragment
}

function usageTable(turn: TokenUsage, thread: TokenUsage | undefined, locale: Snapshot['locale']) {
  const copy = codexCopy[locale]
  const t = messages(locale)
  const table = el('table', 'codex-usage')
  const header = table.createTHead().insertRow()
  header.append(el('th', '', t.tokens), el('th', '', copy.turn))
  if (thread) header.append(el('th', '', copy.thread))
  const body = table.createTBody()
  function row(label: string, read: (usage: TokenUsage) => number | null) {
    const values = thread ? [read(turn), read(thread)] : [read(turn)]
    if (values.every(value => value === null)) return
    const line = body.insertRow()
    line.append(el('th', '', label))
    for (const value of values) line.append(el('td', '', value === null ? '—' : count(value)))
  }
  row(t.input, usage => usage.input)
  row(copy.cached, usage => usage.cached)
  row(copy.fresh, usage => usage.cached === null ? null : usage.input - usage.cached)
  row(t.output, usage => usage.output)
  row(copy.reasoning, usage => usage.reasoning)
  row(copy.total, usage => usage.total)
  return table
}

const session = document.getElementById('session')!, tabs = document.getElementById('tabs')!, content = document.getElementById('content')!
let snapshot: Snapshot = { ...emptySnapshot, locale: resolveLocale('auto', window.orca?.locale) }
let mode: 'used' | 'window' = 'used'
let mapCollapsed = true
let revision = 0, tabsKey = ''
let mountedMap: HTMLElement | null = null
const tabError = el('p','note'); tabError.setAttribute('role','alert'); tabError.hidden = true; tabs.after(tabError)
const failure = (text: string) => { tabError.textContent = text; tabError.hidden = !text }

function paintTabs() {
  const { chats, selected, locale } = snapshot
  tabs.hidden = chats.length < 2
  tabs.setAttribute('aria-label', messages(locale).selectChat)
  const key = JSON.stringify([locale, selected, chats.map(a => [a.id, a.agent, a.title, a.state])])
  if (key === tabsKey) return
  tabsKey = key
  const had = tabs.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined
  tabs.replaceChildren(...chats.map(a => {
    const tab = el('button', 'tab'), on = a.id === selected
    tab.type = 'button'; tab.dataset.id = a.id; tab.title = `${agentLabel(a.agent)} · ${a.title}`
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1
    tab.append(el('i', a.state === 'working' ? 'dot working' : 'dot'), el('span', 'tab-title', a.title))
    tab.onclick = () => void choose(a.id)
    return tab
  }))
  if (had) tabs.querySelector<HTMLElement>(`[data-id="${CSS.escape(had)}"]`)?.focus({ preventScroll: true })
}
tabs.onkeydown = (event) => {
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 0, End: 0 }
  if (!(event.key in keys)) return
  const ids = snapshot.chats.map(a => a.id), at = ids.indexOf(snapshot.selected ?? '')
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? ids.length - 1 : (at + keys[event.key] + ids.length) % ids.length
  event.preventDefault(); tabs.querySelector<HTMLElement>(`[data-id="${CSS.escape(ids[next])}"]`)?.focus(); void choose(ids[next])
}
async function choose(id: string) {
  if (id === snapshot.selected) return
  const started = revision; failure('')
  try { const next = await window.orca.plugin.request('gauge.select', { id }); if (revision === started) accept(next) }
  catch { failure(extra[snapshot.locale].failed) }
}

function paint() {
  const { chats, selected, locale, sample, context, phase } = snapshot
  const chat = chats.find((row) => row.id === selected), t = messages(locale), c = contextCopy[locale], x = extra[locale]
  const agy = chat?.agent === 'antigravity' || chat?.agent === 'agy'
  const m = metrics(snapshot)
  document.documentElement.lang = locale
  const focus = document.activeElement as HTMLElement | null
  const focusKey = focus?.id || ''
  const focusedSummary = focus?.tagName === 'SUMMARY' ? focus.textContent : null
  const expanded = new Set(Array.from(content.querySelectorAll('details[open]')).map(n => (n as HTMLElement).dataset.state || n.querySelector('summary')?.textContent))
  if (mountedMap) { disposeMap(mountedMap); mountedMap = null }
  const title = el('h1', '', chat?.title || t.workspace); title.title = title.textContent || ''
  const meta = el('div', 'meta')
  if (chat) {
    const state = el('span','pill'); state.append(el('i', chat.state === 'working' ? 'dot working' : 'dot'),t[stateLabels.get(chat.state) ?? 'unknown'])
    meta.append(el('span','pill',agentLabel(chat.agent)), state)
  }
  session.replaceChildren(title,meta); paintTabs()
  const frag = document.createDocumentFragment()
  if (!chat || (m.used === null && !sample && !snapshot.turn && !m.rate)) {
    const p = el('p','notice',t[phase]); p.setAttribute('role','status'); frag.append(p)
  } else {
    const codex = snapshot.providerRate?.codex
    const gravity = agy ? snapshot.providerRate?.agy : undefined
    const provider = codex ?? gravity
    const labels = agyCopy[locale]
    const copy = codexCopy[locale]
    const usage = provider?.turn
    const matched = gravity && snapshot.turn && gravity.lastTotal === m.used && context &&
      context.capturedAt >= snapshot.turn.startedAt && context.capturedAt <= snapshot.turn.completedAt
    const analysis = matched ? gravity.analysis : chat.agent === 'codex' ? snapshot.codexContext : undefined
    const estimated = analysis?.categories.map(row => ({ name: categoryNames[locale][row.key], tokens: row.tokens }))
    const categories = m.breakdown?.categories ?? estimated
    const hasCategories = Boolean(context && context.kind !== 'unknown' && categories?.length)
    const isMapAgent = chat.agent === 'claude' || chat.agent === 'codex' || agy
    const mapWindowTokens = hasCategories && context && context.kind !== 'unknown'
      ? (m.breakdown ? (m.breakdown.windowTokens ?? context.windowTokens) : m.window)
      : null
    const mapCategories = hasCategories && categories && context && context.kind !== 'unknown'
      ? (!m.breakdown && mapWindowTokens && mapWindowTokens > context.usedTokens
        ? [...categories, { name: 'Free space', tokens: mapWindowTokens - context.usedTokens }]
        : categories)
      : null
    const mapBreakdown = hasCategories && isMapAgent && mapCategories && context && context.kind !== 'unknown'
      ? { at: m.breakdown ? m.breakdown.at : context.capturedAt, categories: mapCategories,
          usedTokens: m.breakdown ? m.breakdown.usedTokens : context.usedTokens, windowTokens: mapWindowTokens }
      : null
    const mapSummary = mapBreakdown ? analyzeBreakdown(mapBreakdown) : null
    const breakdownMatches = Boolean(
      mapSummary && mapSummary.occupied.length > 0 && context && context.kind !== 'unknown' &&
      (m.breakdown ? m.breakdown.at === m.contextAt : m.used === context.usedTokens)
    )

    const overview = el('section'); overview.id = 'overview'
    const head = el('div','headrow'); head.append(el('h2','',t.context)); overview.append(head)
    if (m.percent !== null) {
      const pct = el('span',`percent ${m.tone}`,`${m.percent}%`); pct.title = m.tone === 'danger' ? t.nearLimit : m.tone === 'warning' ? t.high : t.used; head.append(pct)
    }
    const hero = el('div','hero'); hero.append(el('b','',m.used === null ? '—' : compact(m.used)), el('span','unit',m.window ? `/ ${compact(m.window)} ${t.tokens}` : t.tokens)); overview.append(hero)
    let reserve = 0
    let bar: HTMLElement | null = null
    let mapHandle: MapHandle | null = null
    if (m.percent !== null && m.window && m.used !== null) {
      bar = el('div', mapBreakdown ? 'bar bar--interactive' : 'bar')
      bar.setAttribute('role','meter'); bar.setAttribute('aria-label',t.contextUsed); bar.setAttribute('aria-valuemin','0'); bar.setAttribute('aria-valuemax',String(m.window)); bar.setAttribute('aria-valuenow',String(Math.min(m.used,m.window))); bar.setAttribute('aria-valuetext',`${count(m.used)} / ${count(m.window)} ${t.tokens}`)
      const usedPct = Math.min(100, m.used / m.window * 100)
      if (breakdownMatches && mapSummary) {
        const fill = el('span', 'fill segmented')
        fill.style.width = `${usedPct}%`
        for (const segment of barSegments(mapSummary, m.window)) {
          const seg = el('span', 'seg')
          seg.style.flexGrow = String(segment.tokens)
          seg.style.backgroundColor = segment.color
          const pct = segment.windowPercent > 0 && segment.windowPercent < 0.05 ? '<0.1%' : `${segment.windowPercent.toFixed(1)}%`
          seg.title = `${segment.index} · ${segment.name} · ${count(segment.tokens)} ${t.tokens} (${pct})`
          fill.append(seg)
        }
        bar.append(fill)
      } else {
        const fill = el('span','fill'); fill.style.width = `${usedPct}%`; bar.append(fill)
      }
      if (context?.kind === 'report' && m.breakdown?.at === m.contextAt && context.windowTokens === m.window) {
        const n = context.categories?.filter(a => !a.deferred && /^autocompact buffer$/i.test(a.name)).reduce((s,a)=>s+a.tokens,0) ?? 0
        if (n > 0 && n <= (m.free ?? 0)) {
          reserve = n
          const r = el('span','reserve')
          r.style.width = `${n/m.window*100}%`
          r.title = `${x.buffer} · ${count(n)} ${t.tokens}`
          bar.append(r)
        }
      }
      if (mapBreakdown) {
        bar.title = mapCollapsed ? x.expand : x.collapse
        bar.onclick = () => mapHandle?.toggle()
      }
      overview.append(bar)
    }
    const facts = el('div','facts'); if (m.used !== null) facts.append(el('span','',`${t.used} ${count(m.used)}`)); if (m.free !== null) facts.append(el('span','',`${c.free} ${count(m.free)}`)); overview.append(facts)
    overview.append(el('p','note',[m.used === null ? t.contextUnavailable : m.contextEstimated ? t.estimated : t.reported, !m.window ? t.windowUnknown : snapshot.windowTokens ? `${x.manual} ${count(m.window)}` : `${t.windowLimit} ${count(m.window)}`,reserve ? `${x.buffer} ${compact(reserve)}` : '', m.contextAt ? localTimestamp(m.contextAt,locale) : ''].filter(Boolean).join(' · ')))
    if (mapBreakdown && mapSummary) {
      const section = el('div', 'overview-breakdown')
      section.id = 'map-view'
      overview.append(section)
      mountedMap = section
      let collapsedHint = ''
      let bodyNote: string | undefined
      if (m.breakdown) {
        if (m.breakdown.at === m.contextAt) {
          collapsedHint = mapSummary.occupied.length ? x.categories(mapSummary.occupied.length) : ''
        } else {
          const prev = `${c.previous} · ${localTimestamp(m.breakdown.at, locale)}`
          collapsedHint = prev
          bodyNote = prev
        }
      } else {
        const estCopy = agy ? labels : analysisCopy[locale]
        collapsedHint = mapSummary.occupied.length ? x.estimatedCategories(mapSummary.occupied.length) : ''
        bodyNote = analysis?.scaled ? estCopy.scaled : estCopy.estimate
      }
      const interactiveBar = bar
      mapHandle = renderMap(section, mapBreakdown, locale, mode, next => { mode = next; paint() }, {
        collapsed: mapCollapsed,
        collapsedHint,
        bodyNote,
        onToggle: next => {
          mapCollapsed = next
          if (interactiveBar) interactiveBar.title = next ? x.expand : x.collapse
        }
      })
    } else if (hasCategories && m.breakdown) {
      const plain = el('details', 'overview-breakdown')
      plain.dataset.state = 'breakdown'
      plain.append(el('summary', '', c.breakdown))
      if (m.breakdown.at !== m.contextAt) {
        plain.append(el('p', 'note report-at', `${c.previous} · ${localTimestamp(m.breakdown.at, locale)}`))
      }
      for (const row of m.breakdown.categories) plain.append(el('p', 'note', `${row.name}${row.deferred ? ` · ${c.deferred}` : ''}: ${count(row.tokens)}`))
      overview.append(plain)
    }
    frag.append(overview)
    const cards = el('div'); cards.id = 'metrics'
    if (usage && usage.cached !== null && usage.input > 0) {
      const card = el('section', 'metric')
      card.append(el('h2', '', c.cache), el('b', 'reading', `${(100 * usage.cached / usage.input).toFixed(1)}%`),
        el('p', 'note', `${compact(usage.cached)} / ${compact(usage.input)} · ${copy.turn}`))
      cards.append(card)
    }
    if (m.cache && sample) { const card = el('section','metric'); card.append(el('h2','',c.cache),el('b','reading',`${m.cache.percent.toFixed(1)}%`),el('p','note',`${compact(m.cache.read)} / ${compact(sample.inputTokens)} · ${c.last}`)); cards.append(card) }
    const rate = el('section',`metric${m.rate ? '' : ' unavailable'}`); rate.append(el('h2','',t.throughput),el('b','reading',m.rate ?? x.na))
    if (m.rate) rate.append(el('p','note',m.rateNote)); else { const why = el('details'); why.dataset.state = 'rate'; why.append(el('summary','',x.why),el('p','note',agy ? c.agyRate : t.timingUnavailable)); rate.append(why) }
    cards.append(rate)
    if (m.decode) {
      const card = el('section', 'metric')
      const note = gravity ? labels.streaming : rateCopy[locale].decodeNote.replace('{n}', String(m.decode.calls))
      card.append(el('h2', '', rateCopy[locale].decode), el('b', 'reading', m.decode.rate), el('p', 'note', note))
      if (!gravity && m.decode.first) card.append(el('p', 'note', `${rateCopy[locale].firstToken}: ${m.decode.first}`))
      cards.append(card)
    }
    if (provider?.firstTokenMs !== undefined) {
      const card = el('section', 'metric')
      card.append(el('h2', '', gravity ? rateCopy[locale].firstToken : copy.first), el('b', 'reading', `${(provider.firstTokenMs / 1000).toFixed(3)} s`))
      cards.append(card)
    }
    if (gravity) {
      const card = el('section', 'metric')
      card.append(el('h2', '', labels.calls), el('b', 'reading', count(gravity.calls)), el('p', 'note', copy.turn))
      cards.append(card)
    }
    if (snapshot.turn) {
      const clock = el('section','metric'); clock.append(el('h2','',rateCopy[locale].elapsed),el('b','reading',`${(snapshot.turn.durationMs/1000).toFixed(2)} s`),el('p','note',`${rateCopy[locale].finished} · ${localTimestamp(snapshot.turn.completedAt,locale)}`)); cards.append(clock)
    }
    frag.append(cards)
    if (hasCategories && analysis) {
      frag.append(contextDetails(analysis, locale, agy))
    } else if (!hasCategories && m.used !== null) {
      const note = el('aside', 'notice')
      note.append(el('strong', '', x.noMap), el('p', 'note', gravity ? labels.unavailable : agy ? c.agy : c.missing))
      frag.append(note)
    }
    if (provider) {
      const section = el('section', 'details')
      const list = el('dl')
      section.append(el('h2', '', copy.turn), list)
      if (gravity?.model) list.append(pair(labels.model, gravity.model))
      if (codex?.effort) list.append(pair(copy.effort, codex.effort))
      if (codex?.responses) list.append(pair(copy.responses, count(codex.responses)))
      if (usage) section.append(usageTable(usage, provider.thread, locale))
      if (list.childElementCount || usage) frag.append(section)
    }
    const model = sample?.model ?? snapshot.messageUsage?.model ?? (context?.kind === 'report' ? context.model : null)
    if (sample || model || snapshot.messageUsage || snapshot.providerRate) {
      const d = el('details','details'); d.dataset.state = 'request'; const list = el('dl'); d.append(el('summary','',t.details),list)
      const add = (label: string, value: string) => list.append(pair(label, value))
      if (snapshot.messageUsage) { add(t.output,count(snapshot.messageUsage.outputTokens)); add(t.requestRecorded,localTimestamp(snapshot.messageUsage.completedAt,locale)) }
      if (snapshot.providerRate) {
        if (!usage) add(t.output, count(snapshot.providerRate.outputTokens))
        add(rateCopy[locale][snapshot.providerRate.scope], `${(snapshot.providerRate.durationMs / 1000).toFixed(2)} s`)
        add(rateCopy[locale].finished, localTimestamp(snapshot.providerRate.completedAt, locale))
      }
      if (model) add(t.model, model)
      if (sample) {
        add(t.input, count(sample.inputTokens))
        add(t.output, count(sample.outputTokens))
        add(t.duration, sample.durationMs === null ? '—' : `≈${(sample.durationMs / 1000).toFixed(2)} s`)
        add(t.requestRecorded, localTimestamp(sample.completedAt, locale))
      }
      frag.append(d)
    }
  }
  content.replaceChildren(frag)
  for (const d of Array.from(content.querySelectorAll('details'))) if (expanded.has(d.dataset.state || d.querySelector('summary')?.textContent)) d.open = true
  const target = focusedSummary ? Array.from(content.querySelectorAll('summary')).find(s => s.textContent === focusedSummary)
    : focusKey ? document.getElementById(focusKey) : null
  target?.focus({preventScroll:true})
}
function pair(label: string, value: string) {
  const row = el('div', 'pair')
  row.append(el('dt', '', label), el('dd', '', value))
  return row
}

function accept(next: Snapshot) {
  if (next.selected !== snapshot.selected) {
    mode = 'used'; mapCollapsed = true; failure(''); content.replaceChildren()
  }
  snapshot=next; paint()
}
paint()
const initialRevision=revision
try {
  const sub=window.orca.plugin.on('gauge.changed',next=>{revision++; accept(next)})
  window.addEventListener('pagehide',()=>{ sub.dispose(); if (mountedMap) disposeMap(mountedMap) },{once:true})
  void window.orca.plugin.request('gauge.get',undefined).then(next=>{if(revision===initialRevision) accept(next)}).catch(()=>{if(revision===initialRevision) accept({...snapshot,phase:'unavailable'})})
} catch {accept({...snapshot,phase:'unavailable'})}

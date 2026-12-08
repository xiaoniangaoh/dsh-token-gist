/**
 * dsh-token-gist — cumulative token usage tracker with GitHub gist backup.
 *
 * Host half. It folds provider-reported token usage out of the `session/event`
 * feed into a running total that lives in its own file — NOT derived from
 * session logs — so deleting or compacting a conversation never reduces the
 * total. The total is written locally and synced to a GitHub gist.
 *
 * It also registers a Typert remote (read by the browser card) and a
 * `/token-usage` slash command.
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

import Schema from '@deepseek-ai/schemastery'

import { parsePrices, priceFor, estimateCost, cacheSavings, modelKey } from './pricing.js'
import {
  buildPayload, resolveConflict, mergePayloads, fetchGist, pushGist, pushWebDAV, pushS3,
  withRetry, recordHistory,
} from './sync.js'
import { collectHistory, defaultRoots } from './backfill.js'
import { exportJSON, exportCSV } from './export.js'
import { badgeMarkdown, renderBadge, compactNumber } from './badge.js'

const PACKAGE = 'dsh-token-gist'
const ROW_ID = 'dsh-token-gist'
const REMOTE_SERVICE = 'dshTokenGist'
const REMOTE_NAMESPACE = 'tokenGist'
const STATE_VERSION = 2
const BACKUP_TARGETS = ['gist', 'webdav', 's3']

export const Config = Schema.object({
  gistToken: Schema.string()
    .description('GitHub personal access token with gist write scope; or set env DSH_TOKEN_GIST_TOKEN.'),
  gistId: Schema.string()
    .description('Existing gist id to update. Empty = create a new gist on the first sync.'),
  gistFilename: Schema.string()
    .default('dsh-token-usage.json')
    .description('Filename inside the gist.'),
  autoSync: Schema.boolean()
    .default(true)
    .description('Sync to gist automatically on an interval.'),
  syncIntervalMinutes: Schema.natural()
    .default(30)
    .max(1440)
    .description('Auto-sync interval in minutes (1-1440).'),
  description: Schema.string()
    .default('DSH token usage total')
    .description('Gist description.'),
  prices: Schema.string()
    .default(JSON.stringify({
      'our-free-model/kilo-auto/free': { inputUsdPerM: 0, outputUsdPerM: 0, cacheReadUsdPerM: 0, cacheWriteUsdPerM: 0 },
      'default': { inputUsdPerM: 1.50, outputUsdPerM: 5.00, cacheReadUsdPerM: 0.25, cacheWriteUsdPerM: 0.50 },
    }))
    .description('Per-model price table (USD per 1M tokens) as JSON, keyed by "provider/model" plus a "default" key.'),
  conflictStrategy: Schema.string()
    .default('local-wins')
    .description('Gist sync conflict strategy: local-wins | remote-wins | merge.'),
  maxRetries: Schema.natural()
    .default(3)
    .max(10)
    .description('Max auto-sync retry attempts on failure (0 disables retry).'),
  cardMode: Schema.string()
    .default('compact')
    .description('Sidebar card display mode: compact | detailed.'),
  backupTargets: Schema.string()
    .default(JSON.stringify(['gist']))
    .description('Backup targets as JSON array: gist | webdav | s3.'),
  betaBackfill: Schema.boolean()
    .default(false)
    .description('Beta: enable importing historical usage from local session logs (risk of double counting).'),
  backfillPaths: Schema.string()
    .default(JSON.stringify([]))
    .description('Beta: extra session-log root directories to scan, as JSON array.'),
  showCacheSection: Schema.boolean()
    .default(true)
    .description('Show cache-savings panel on sidebar card.'),
  showTrendSection: Schema.boolean()
    .default(true)
    .description('Show trend chart panel on sidebar card.'),
  webdavUrl: Schema.string()
    .default('')
    .description('WebDAV target base URL, e.g. https://dav.example.com/dsh.'),
  webdavUsername: Schema.string()
    .default('')
    .description('WebDAV username.'),
  webdavPassword: Schema.string()
    .default('')
    .description('WebDAV password or app password.'),
  s3Endpoint: Schema.string()
    .default('')
    .description('S3-compatible endpoint, e.g. https://s3.us-east-1.amazonaws.com.'),
  s3Region: Schema.string()
    .default('us-east-1')
    .description('S3 region.'),
  s3Bucket: Schema.string()
    .default('')
    .description('S3 bucket name.'),
  s3AccessKeyId: Schema.string()
    .default('')
    .description('S3 access key id.'),
  s3SecretAccessKey: Schema.string()
    .default('')
    .description('S3 secret access key.'),
  s3Prefix: Schema.string()
    .default('')
    .description('S3 key prefix (optional).'),
})

const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const STATE_DIR = process.env.DSH_TOKEN_GIST_DIR || path.join(dshHome, 'dsh-token-gist')
const STATE_FILE = path.join(STATE_DIR, 'state.json')
const BACKUP_DIR = path.join(STATE_DIR, 'backups')

const emptyBuckets = () => ({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 })

function num(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0
}

/**
 * Parse a config value that may be a JSON array, a comma-separated string, or a
 * doubly-encoded JSON string left behind by older settings pages (each save used
 * to stringify the string again). Nested encodings are unwrapped, so a value
 * such as '["[\"gist\"]"]' still resolves to ['gist'].
 */
function parseStringList(value, fallback = []) {
  const flatten = (input, out, depth) => {
    if (input === undefined || input === null || depth > 8) return
    if (Array.isArray(input)) {
      for (const item of input) flatten(item, out, depth + 1)
      return
    }
    if (typeof input === 'string') {
      const text = input.trim()
      if (!text) return
      if (text.startsWith('[') || text.startsWith('"')) {
        try {
          flatten(JSON.parse(text), out, depth + 1)
          return
        } catch {
          // not JSON after all: fall through to comma splitting
        }
      }
      for (const part of text.split(',')) {
        const piece = part.trim()
        if (piece) out.push(piece)
      }
      return
    }
    out.push(String(input).trim())
  }

  const list = []
  flatten(value, list, 0)
  const unique = [...new Set(list.filter(Boolean))]
  return unique.length > 0 ? unique : [...fallback]
}

/** Canonical form for the `Schema.string()` list configs: a JSON array string. */
function listToConfigString(value, fallback = []) {
  return JSON.stringify(parseStringList(value, fallback))
}

/** Validate + canonicalize the `prices` JSON-string config field. */
function normalizePricesString(value) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value === 'object') return JSON.stringify(value)
  const text = String(value).trim()
  if (!text) return ''
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('价格表不是合法 JSON，示例：{"default":{"inputUsdPerM":1.5,"outputUsdPerM":5,"cacheReadUsdPerM":0.25,"cacheWriteUsdPerM":0.5}}')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('价格表必须是 JSON 对象（key 为 "provider/model"，另可加 "default"）')
  }
  return JSON.stringify(parsed)
}

const bucketsOf = (usage) => ({
  inputTokens: num(usage && usage.inputTokens),
  outputTokens: num(usage && usage.outputTokens),
  cacheReadTokens: num(usage && usage.cacheReadTokens),
  cacheWriteTokens: num(usage && usage.cacheWriteTokens),
})

const bucketsEqual = (a, b) =>
  a.inputTokens === b.inputTokens
  && a.outputTokens === b.outputTokens
  && a.cacheReadTokens === b.cacheReadTokens
  && a.cacheWriteTokens === b.cacheWriteTokens

const totalOf = (b) => b.inputTokens + b.outputTokens + b.cacheReadTokens + b.cacheWriteTokens

/** Last `usage` chunk in a compact assistant stream, scanning backwards. */
function lastUsageFromStream(stream) {
  if (!Array.isArray(stream)) return undefined
  for (let i = stream.length - 1; i >= 0; i -= 1) {
    const record = stream[i]
    if (record && record.type === 'chunk' && record.chunk && record.chunk.type === 'usage') {
      return record.chunk.usage
    }
  }
  return undefined
}

/** Mirrors token-meter's `usageOf`: settled usage, else the stream's last usage. */
function usageOf(event) {
  if (event.type === 'assistant/message' && event.data && event.data.usage !== undefined) {
    return event.data.usage
  }
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return undefined
  return lastUsageFromStream(event.data && event.data.stream)
}

function localDayKey(ms) {
  const d = new Date(ms)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function atomicWrite(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2))
  fs.renameSync(tmp, file)
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && parsed.totals && parsed.perDay && parsed.last) {
      // Migrate v1 -> v2 in place.
      if (parsed.version === 1) {
        parsed.version = STATE_VERSION
        parsed.perModel = {}
        parsed.syncHistory = []
        parsed.backfilledSeq = {}
        parsed.currentModel = ''
        parsed.costUsd = 0
        atomicWrite(STATE_FILE, parsed)
      }
      if (parsed.version === STATE_VERSION) {
        parsed.perModel = parsed.perModel || {}
        parsed.syncHistory = parsed.syncHistory || []
        parsed.backfilledSeq = parsed.backfilledSeq || {}
        parsed.currentModel = parsed.currentModel || ''
        parsed.costUsd = typeof parsed.costUsd === 'number' ? parsed.costUsd : 0
        return parsed
      }
    }
  } catch {
    // first run or unreadable state: start fresh
  }
  return {
    version: STATE_VERSION,
    updatedAt: Date.now(),
    totals: emptyBuckets(),
    perDay: {},
    last: {},
    lastSync: null,
    perModel: {},
    syncHistory: [],
    backfilledSeq: {},
    currentModel: '',
    costUsd: 0,
  }
}

class Tracker {
  constructor(config) {
    // Copy: the profile may hand over a shared object, and setConfig mutates this.
    this.config = { ...(config || {}) }
    this.normalizeConfig()
    this.state = loadState()
    this.persistTimer = undefined
    this.syncTimer = undefined
    this.firstSyncTimer = undefined
    this.syncing = false
    this.retryTimer = undefined
    this.sessionModels = new Map()
    this.configPersister = undefined
  }

  /** Rewrite list fields to canonical JSON so legacy escaped values keep working. */
  normalizeConfig() {
    this.config.backupTargets = listToConfigString(this.config.backupTargets, ['gist'])
    this.config.backfillPaths = listToConfigString(this.config.backfillPaths, [])
    return this.config
  }

  /** Wired by the Remote service so a discovered gist id can be persisted. */
  setConfigPersister(fn) {
    this.configPersister = fn
  }

  /** Config as shown by the settings page, with state-backed fallbacks. */
  configView() {
    const view = {}
    for (const key of CONFIG_FIELDS) view[key] = this.config[key]
    view.backupTargets = listToConfigString(this.config.backupTargets, ['gist'])
    view.backfillPaths = listToConfigString(this.config.backfillPaths, [])
    view.gistId = String(this.config.gistId || '').trim()
      || String((this.state.lastSync && this.state.lastSync.gistId) || '')
    return view
  }

  token() {
    return this.config.gistToken || process.env.DSH_TOKEN_GIST_TOKEN || ''
  }

  /** Configured price table, parsed once per access (the user may edit it). */
  prices() {
    return parsePrices(this.config.prices)
  }

  /** Track the active model per session so usage can be attributed. */
  noteModel(sessionId, provider, model) {
    if (!model) return
    const key = provider ? `${provider}/${model}` : model
    this.sessionModels.set(sessionId, key)
  }

  modelFor(sessionId) {
    return this.sessionModels.get(sessionId) || this.state.currentModel || 'unknown'
  }

  /** Fold one usage event into the running totals (mirrors the token-meter fold). */
  fold(sessionId, turn, step, usage, timeMs, model) {
    const buckets = bucketsOf(usage)
    const last = this.state.last[sessionId]
    const previous = last && last.turn === turn && last.step === step ? last.buckets : undefined
    if (previous && bucketsEqual(previous, buckets)) return

    const delta = {
      inputTokens: buckets.inputTokens - (previous ? previous.inputTokens : 0),
      outputTokens: buckets.outputTokens - (previous ? previous.outputTokens : 0),
      cacheReadTokens: buckets.cacheReadTokens - (previous ? previous.cacheReadTokens : 0),
      cacheWriteTokens: buckets.cacheWriteTokens - (previous ? previous.cacheWriteTokens : 0),
    }

    const t = this.state.totals
    t.inputTokens += delta.inputTokens
    t.outputTokens += delta.outputTokens
    t.cacheReadTokens += delta.cacheReadTokens
    t.cacheWriteTokens += delta.cacheWriteTokens

    const key = localDayKey(timeMs || Date.now())
    const day = this.state.perDay[key] || emptyBuckets()
    day.inputTokens += delta.inputTokens
    day.outputTokens += delta.outputTokens
    day.cacheReadTokens += delta.cacheReadTokens
    day.cacheWriteTokens += delta.cacheWriteTokens
    this.state.perDay[key] = day

    // Per-model breakdown + cost estimate (feature 1).
    const modelKey = model || this.modelFor(sessionId)
    const perModel = this.state.perModel[modelKey] || {
      ...emptyBuckets(), attempts: 0,
    }
    perModel.inputTokens += delta.inputTokens
    perModel.outputTokens += delta.outputTokens
    perModel.cacheReadTokens += delta.cacheReadTokens
    perModel.cacheWriteTokens += delta.cacheWriteTokens
    perModel.attempts = (perModel.attempts || 0) + 1
    this.state.perModel[modelKey] = perModel

    const price = priceFor(this.prices(), modelKey)
    const cost = estimateCost(delta, price)
    this.state.costUsd = (this.state.costUsd || 0) + cost
    perModel.costUsd = (perModel.costUsd || 0) + cost

    this.state.last[sessionId] = { turn, step, buckets, at: Date.now() }
    this.state.updatedAt = Date.now()
    this.pruneLast()
    this.schedulePersist()
  }

  retryStarted(sessionId, turn, step) {
    const last = this.state.last[sessionId]
    if (last && last.turn === turn && last.step === step) delete this.state.last[sessionId]
  }

  pruneLast() {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000
    for (const sid of Object.keys(this.state.last)) {
      if (this.state.last[sid].at < cutoff) delete this.state.last[sid]
    }
  }

  schedulePersist() {
    if (this.persistTimer) return
    this.persistTimer = setTimeout(() => {
      this.persistTimer = undefined
      this.persist()
    }, 800)
  }

  persist() {
    try {
      atomicWrite(STATE_FILE, this.state)
    } catch {
      // non-fatal: keep counting in memory and retry on the next write
    }
  }

  /**
   * Pull shared history into the local state (multi-device pull). Merging is
   * max-per-bucket, so adopting an older or smaller remote payload can never
   * shrink the local totals.
   */
  adoptPayload(payload) {
    if (!payload || typeof payload !== 'object') return
    const merged = mergePayloads(buildPayload(this.state), payload)
    this.state.totals = merged.totals
    this.state.perDay = merged.perDay
    this.state.perModel = merged.perModel
    this.state.costUsd = merged.costUsd
    this.state.updatedAt = Date.now()
  }

  summary() {
    const s = this.state
    const totals = { ...s.totals }
    const price = priceFor(this.prices(), 'default')
    const totalsCost = estimateCost(totals, price)
    const totalsCache = cacheSavings(totals, price)
    return {
      totals,
      totalTokens: totalOf(totals),
      estimatedCostUsd: totalsCost,
      cacheHitRate: totalsCache.hitRate,
      cacheSavedUsd: totalsCache.savedUsd,
      perDay: { ...s.perDay },
      perModel: { ...s.perModel },
      costUsd: s.costUsd || 0,
      lastSync: s.lastSync ? { ...s.lastSync } : null,
      syncHistory: s.syncHistory || [],
      updatedAt: s.updatedAt,
      configured: Boolean(this.token()),
      gistId: String(this.config.gistId || '').trim() || ((s.lastSync && s.lastSync.gistId) || ''),
      betaBackfill: Boolean(s.betaBackfill || this.config.betaBackfill),
      cardMode: this.config.cardMode === 'detailed' ? 'detailed' : 'compact',
      showCacheSection: this.config.showCacheSection !== false,
      showTrendSection: this.config.showTrendSection !== false,
      backupTargets: parseStringList(this.config.backupTargets, ['gist']),
    }
  }

  summaryText() {
    const s = this.summary()
    const fmt = (n) => n.toLocaleString('en-US')
    const lines = [
      `Token 总用量：${fmt(s.totalTokens)}`,
      `  输入 ${fmt(s.totals.inputTokens)} · 输出 ${fmt(s.totals.outputTokens)} · 缓存读 ${fmt(s.totals.cacheReadTokens)} · 缓存写 ${fmt(s.totals.cacheWriteTokens)}`,
      `  估算费用：$${s.estimatedCostUsd.toFixed(4)} · 缓存节约 $${s.cacheSavedUsd.toFixed(4)}`,
    ]
    const days = Object.keys(s.perDay).sort()
    const today = days[days.length - 1]
    if (today) lines.push(`今日（${today}）：${fmt(totalOf(s.perDay[today]))} tokens`)
    if (s.lastSync) {
      const status = s.lastSync.ok ? '成功' : `失败：${s.lastSync.error || '未知'}`
      lines.push(`最近 gist 同步：${new Date(s.lastSync.at).toLocaleString()} — ${status}${s.lastSync.gistId ? `（gist ${s.lastSync.gistId}）` : ''}`)
    } else {
      lines.push('最近 gist 同步：尚未同步')
    }
    if (!s.configured) lines.push('（未配置 gist token —— 请在插件配置里设置 gistToken，或设置环境变量 DSH_TOKEN_GIST_TOKEN）')
    if (s.syncHistory && s.syncHistory.length > 0) {
      const last = s.syncHistory[0]
      if (last && last.error) lines.push(`最近重试告警：${last.error}`)
    }
    return lines.join('\n')
  }

  /** Remote helper: full export data in JSON/CSV. */
  exportData(format = 'json') {
    if (format === 'csv') {
      return { format: 'csv', data: exportCSV(this.state, this.config), mime: 'text/csv; charset=utf-8' }
    }
    return { format: 'json', data: exportJSON(this.state, this.config), mime: 'application/json' }
  }

  /** Remote helper: shareable badge + markdown. */
  badge() {
    const s = this.summary()
    const value = s.costUsd > 0 ? `${compactNumber(s.totalTokens)} · $${s.costUsd.toFixed(2)}` : compactNumber(s.totalTokens)
    return badgeMarkdown({ totalTokens: s.totalTokens, costUsd: s.costUsd || 0, gistUrl: s.lastSync && s.lastSync.url })
  }

  /** Remote helper: manual one-shot beta backfill from local session logs. */
  async backfill() {
    const enabled = Boolean(this.config.betaBackfill || this.state.betaBackfill)
    if (!enabled) return { ok: false, error: 'betaBackfill 未启用（在插件配置里打开 betaBackfill，或通过 /token-usage backfill on 临时开启）' }
    const roots = defaultRoots(parseStringList(this.config.backfillPaths, []))
    const existing = this.state.backfilledSeq || {}
    const { results, filesScanned, filesSkipped } = collectHistory(roots, existing)
    let imported = 0
    const importedModels = {}
    const price = priceFor(this.prices(), 'default')
    for (const result of results) {
      const lastSeq = Number(existing[result.sessionId]) || 0
      for (const record of result.records) {
        try {
          const buckets = bucketsOf(record.usage)
          const model = record.model || this.modelFor(result.sessionId)
          const perModel = this.state.perModel[model] || { ...emptyBuckets(), attempts: 0 }
          perModel.inputTokens += buckets.inputTokens
          perModel.outputTokens += buckets.outputTokens
          perModel.cacheReadTokens += buckets.cacheReadTokens
          perModel.cacheWriteTokens += buckets.cacheWriteTokens
          perModel.attempts = (perModel.attempts || 0) + 1
          const p = priceFor(this.prices(), model)
          perModel.costUsd = (perModel.costUsd || 0) + estimateCost(buckets, p)
          this.state.perModel[model] = perModel
          const t = this.state.totals
          t.inputTokens += buckets.inputTokens
          t.outputTokens += buckets.outputTokens
          t.cacheReadTokens += buckets.cacheReadTokens
          t.cacheWriteTokens += buckets.cacheWriteTokens
          this.state.costUsd = (this.state.costUsd || 0) + estimateCost(buckets, p)
          this.state.currentModel = model
          imported += 1
          importedModels[model] = (importedModels[model] || 0) + 1
        } catch {
          // skip unparseable record, never fail the whole backfill
        }
      }
      existing[result.sessionId] = Math.max(lastSeq, result.maxSeq || lastSeq)
    }
    this.state.backfilledSeq = existing
    this.state.updatedAt = Date.now()
    this.schedulePersist()
    return {
      ok: true,
      imported,
      filesScanned,
      filesSkipped,
      models: importedModels,
      note: '按 sessionId + seq 去重，可重复执行不重复计数',
    }
  }

  async syncNow() {
    if (this.syncing) throw new Error('已有同步正在进行')
    const token = this.token()
    if (!token) throw new Error('未配置 gist token（请在插件配置里设置 gistToken，或设置环境变量 DSH_TOKEN_GIST_TOKEN）')
    this.syncing = true
    try {
      this.persist()
      const filename = this.config.gistFilename || 'dsh-token-usage.json'
      const configuredGistId = String(this.config.gistId || '').trim()
      const rememberedGistId = String((this.state.lastSync && this.state.lastSync.gistId) || '').trim()
      const gistId = configuredGistId || rememberedGistId
      const payload = buildPayload(this.state)

      const results = []
      const requestedTargets = parseStringList(this.config.backupTargets, ['gist'])
      const targets = requestedTargets.length > 0 ? requestedTargets : ['gist']
      const unknownTargets = targets.filter((t) => t !== '*' && !BACKUP_TARGETS.includes(t))
      if (unknownTargets.length > 0) {
        throw new Error(`备份目标无效：${unknownTargets.join(', ')}；可选 ${BACKUP_TARGETS.join(' / ')}（配置值 ${JSON.stringify(this.config.backupTargets)}）`)
      }
      const maxRetries = Math.max(0, Number(this.config.maxRetries) || 0)
      const conflictStrategy = this.config.conflictStrategy || 'local-wins'

      // ── gist target ──
      if (targets.includes('gist') || targets.includes('*')) {
        const targetResult = await withRetry(async () => {
          const remote = gistId ? await fetchGist(token, gistId, filename) : null
          const { payload: resolved, conflict, winner } = resolveConflict(conflictStrategy, payload, remote)
          // Multi-device pull: with merge/remote-wins the resolved payload is the
          // shared history, so adopt it locally instead of only uploading it.
          if (remote && conflictStrategy !== 'local-wins') this.adoptPayload(resolved)
          const description = this.config.description || 'DSH token usage total'
          let pushed
          try {
            pushed = await pushGist(token, gistId, filename, description, resolved)
          } catch (error) {
            // The remembered gist was deleted or became unreadable: start a new one
            // instead of failing every sync from now on.
            if (!gistId || (error && error.status !== 404)) throw error
            pushed = await pushGist(token, '', filename, description, resolved)
          }
          return { target: 'gist', gistId: pushed.gistId, url: pushed.url, conflict, winner, payload: resolved }
        }, maxRetries, 'gist')
        recordHistory(this.state, { ...targetResult, ok: true })
        results.push(targetResult)
      }

      // ── additional backup targets ──
      if (targets.includes('webdav') || targets.includes('*')) {
        const targetResult = await withRetry(async () => {
          const pushed = await pushWebDAV(this.config.webdavUrl, this.config.webdavUsername, this.config.webdavPassword, filename, payload)
          return { target: 'webdav', ...pushed, conflict: false, winner: 'local', payload }
        }, maxRetries, 'webdav')
        recordHistory(this.state, { ...targetResult, ok: true })
        results.push(targetResult)
      }
      if (targets.includes('s3') || targets.includes('*')) {
        const targetResult = await withRetry(async () => {
          const pushed = await pushS3({
            endpoint: this.config.s3Endpoint,
            region: this.config.s3Region,
            bucket: this.config.s3Bucket,
            accessKeyId: this.config.s3AccessKeyId,
            secretAccessKey: this.config.s3SecretAccessKey,
            prefix: this.config.s3Prefix,
          }, filename, payload)
          return { target: 's3', ...pushed, conflict: false, winner: 'local', payload }
        }, maxRetries, 's3')
        recordHistory(this.state, { ...targetResult, ok: true })
        results.push(targetResult)
      }

      if (results.length === 0) {
        throw new Error(`没有启用任何备份目标（配置：${JSON.stringify(this.config.backupTargets)}）`)
      }

      const gistCreated = results.find((r) => r.target === 'gist' && r.gistId)
      const anyConflict = results.some((r) => r.conflict)
      this.state.lastSync = {
        at: Date.now(),
        ok: true,
        error: null,
        gistId: (gistCreated && gistCreated.gistId) || gistId,
        url: (gistCreated && gistCreated.url) || ((this.state.lastSync && this.state.lastSync.url) || ''),
        results,
        conflict: anyConflict,
        strategy: conflictStrategy,
      }
      if (gistCreated && gistCreated.gistId && !configuredGistId) {
        // Remember a freshly created gist in the live config and the profile.
        this.config.gistId = gistCreated.gistId
        if (typeof this.configPersister === 'function') {
          try {
            await this.configPersister({ gistId: gistCreated.gistId })
          } catch {
            // the sync itself succeeded; a failed profile write must not fail it
          }
        }
      }
      this.persist()
      return { ok: true, results, conflict: anyConflict, at: this.state.lastSync.at, gistId: this.state.lastSync.gistId }
    } catch (error) {
      const message = error && error.message ? error.message : String(error)
      recordHistory(this.state, { ok: false, error: message, gistId: this.config.gistId || '' })
      this.state.lastSync = { at: Date.now(), ok: false, error: message, gistId: this.config.gistId || '' }
      this.persist()
      throw error
    } finally {
      this.syncing = false
    }
  }

  start() {
    this.restartAutoSync()
  }

  /** (Re)arm auto-sync from the current config; safe to call after a config edit. */
  restartAutoSync() {
    this.clearSyncTimers()
    if (this.config.autoSync === false || !this.token()) return
    const mins = Math.max(1, Math.min(1440, Number(this.config.syncIntervalMinutes) || 30))
    this.syncTimer = setInterval(() => {
      void this.syncNow().catch(() => {})
    }, mins * 60 * 1000)
    if (this.syncTimer && typeof this.syncTimer.unref === 'function') this.syncTimer.unref()
    const lastAt = Number(this.state.lastSync && this.state.lastSync.at) || 0
    if (Date.now() - lastAt > 5 * 60 * 1000) {
      this.firstSyncTimer = setTimeout(() => {
        void this.syncNow().catch(() => {})
      }, 15000)
      if (this.firstSyncTimer && typeof this.firstSyncTimer.unref === 'function') this.firstSyncTimer.unref()
    }
  }

  clearSyncTimers() {
    if (this.syncTimer) clearInterval(this.syncTimer)
    if (this.firstSyncTimer) clearTimeout(this.firstSyncTimer)
    this.syncTimer = undefined
    this.firstSyncTimer = undefined
  }

  stop() {
    this.clearSyncTimers()
    if (this.persistTimer) {
      clearTimeout(this.persistTimer)
      this.persistTimer = undefined
    }
    this.persist()
  }
}

// ── Remote result/parameter codecs ──────────────────────────────────────────

const codec = (typeSymbol, parse) => ({ mode: 'strict', typeSymbol, create: () => ({ parse }) })

function descriptor(method, parameters, typeSymbol, parse) {
  return {
    id: `${PACKAGE}#${REMOTE_NAMESPACE}/${method}`,
    service: REMOTE_SERVICE,
    namespace: REMOTE_NAMESPACE,
    method,
    invocation: { kind: 'direct' },
    parameters,
    result: codec(`${PACKAGE}#${typeSymbol}`, parse),
  }
}

const jsonParameter = (name, typeSymbol, parse, acceptsUndefined = false) => ({
  name,
  wire: name,
  source: 'json',
  codec: codec(`${PACKAGE}#${typeSymbol}`, parse),
  acceptsUndefined,
})

const assertObject = (value, label) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label}: not an object`)
  }
  return value
}

const parseSummary = (value) => {
  const v = assertObject(value, 'tokenGist/summary')
  if (typeof v.totals !== 'object' || v.totals === null || typeof v.totalTokens !== 'number') {
    throw new TypeError('tokenGist/summary: bad totals')
  }
  return v
}

const parseSyncResult = (value) => assertObject(value, 'tokenGist/syncNow')

const parseConfigView = (value) => assertObject(value, 'tokenGist/config')

const parseConfigPatch = (value) => {
  const v = assertObject(value, 'tokenGist/setConfig patch')
  return { ...v }
}

const SUMMARY_DESCRIPTOR = descriptor('summary', [], 'Summary', parseSummary)
const SYNC_DESCRIPTOR = descriptor('syncNow', [], 'SyncResult', parseSyncResult)
const CONFIG_DESCRIPTOR = descriptor('config', [], 'ConfigView', parseConfigView)
const SET_CONFIG_DESCRIPTOR = descriptor('setConfig', [jsonParameter('patch', 'ConfigPatch', parseConfigPatch)], 'ConfigView', parseConfigView)
const EXPORT_DESCRIPTOR = descriptor('exportData', [jsonParameter('format', 'ExportFormat', (v) => String(v || 'json'))], 'ExportResult', (v) => assertObject(v, 'tokenGist/exportData'))
const BADGE_DESCRIPTOR = descriptor('badge', [], 'Badge', (v) => assertObject(v, 'tokenGist/badge'))
const BACKFILL_DESCRIPTOR = descriptor('backfill', [], 'BackfillResult', (v) => assertObject(v, 'tokenGist/backfill'))

const CONFIG_FIELDS = [
  'gistToken', 'gistId', 'gistFilename', 'autoSync', 'syncIntervalMinutes', 'description',
  'prices', 'conflictStrategy', 'maxRetries', 'cardMode', 'backupTargets', 'betaBackfill',
  'backfillPaths', 'showCacheSection', 'showTrendSection',
  'webdavUrl', 'webdavUsername', 'webdavPassword',
  's3Endpoint', 's3Region', 's3Bucket', 's3AccessKeyId', 's3SecretAccessKey', 's3Prefix',
]

/** The Remote receiver, one instance per plugin activation. */
class TokenGistService {
  constructor(tracker) {
    this.tracker = tracker
    this.configEditor = undefined
  }

  attachConfigEditor(configEditor) {
    this.configEditor = configEditor
    this.tracker.setConfigPersister((patch) => this.setConfig(patch))
  }

  entry() {
    if (!this.configEditor) return undefined
    const rows = this.configEditor.configuration()
    const mine = rows.find((item) => (
      item.entry && (item.entry.options && item.entry.options.name === PACKAGE
        || (typeof item.entry.id === 'string' && item.entry.id.includes(ROW_ID)))
    ))
    return mine && mine.entry
  }

  async summary() {
    return this.tracker.summary()
  }

  async syncNow() {
    return this.tracker.syncNow()
  }

  async config() {
    return { ...this.tracker.configView(), writable: this.entry() !== undefined }
  }

  async setConfig(patch) {
    const entry = this.entry()
    if (entry === undefined) throw new Error(`未找到 ${PACKAGE} 的 Loader 配置项；请直接编辑 cordis.patch.yml`)
    const next = {}
    for (const key of CONFIG_FIELDS) {
      if (patch[key] !== undefined) next[key] = patch[key]
    }
    // Canonicalize every field whose schema is a string but whose meaning is a
    // list / JSON object, so repeated saves cannot re-escape the stored value.
    if ('backupTargets' in next) next.backupTargets = listToConfigString(next.backupTargets, ['gist'])
    if ('backfillPaths' in next) next.backfillPaths = listToConfigString(next.backfillPaths, [])
    if ('prices' in next) next.prices = normalizePricesString(next.prices)
    if ('gistId' in next) next.gistId = String(next.gistId || '').trim()
    if ('gistFilename' in next) next.gistFilename = String(next.gistFilename || '').trim() || 'dsh-token-usage.json'
    if ('autoSync' in next) next.autoSync = next.autoSync !== false && next.autoSync !== 'false'
    if ('syncIntervalMinutes' in next) next.syncIntervalMinutes = Math.max(1, Math.min(1440, Number(next.syncIntervalMinutes) || 30))
    if ('maxRetries' in next) next.maxRetries = Math.max(0, Math.min(10, Number(next.maxRetries) || 0))
    if ('cardMode' in next) next.cardMode = next.cardMode === 'detailed' ? 'detailed' : 'compact'
    if ('conflictStrategy' in next) {
      const strategy = String(next.conflictStrategy || '')
      next.conflictStrategy = ['local-wins', 'remote-wins', 'merge'].includes(strategy) ? strategy : 'local-wins'
    }
    if ('betaBackfill' in next) next.betaBackfill = Boolean(next.betaBackfill)
    if ('showCacheSection' in next) next.showCacheSection = next.showCacheSection !== false
    if ('showTrendSection' in next) next.showTrendSection = next.showTrendSection !== false

    await this.configEditor.edit(entry, (current) => ({ ...current, ...next }))
    Object.assign(this.tracker.config, next)
    this.tracker.normalizeConfig()
    // Interval / toggle edits must take effect without restarting the app.
    this.tracker.restartAutoSync()
    return { ...this.tracker.configView(), writable: true }
  }

  async exportData(format) {
    return this.tracker.exportData(format)
  }

  async badge() {
    return this.tracker.badge()
  }

  async backfill() {
    return this.tracker.backfill()
  }
}

// ── plugin entry ────────────────────────────────────────────────────────────

export const inject = ['sessions', 'commands']

export function apply(ctx, config) {
  const tracker = new Tracker(config)

  // Accumulate token usage from every session's committed events. This runs on
  // NEW appends only (restore/fork history is not replayed), so the counter is
  // independent of the session logs and survives conversation deletion.
  ctx.on('session/event', (session, event) => {
    try {
      if (event.type === 'llm/retry-started') {
        tracker.retryStarted(session.id, event.data && event.data.turn, event.data && event.data.step)
        return
      }
      // Track the active model so usage can be attributed per model (feature 1).
      if (event.type === 'model/selection' && event.data) {
        tracker.noteModel(session.id, event.data.provider, event.data.model)
        return
      }
      if (event.type === 'request/header' && event.data && event.data.header && event.data.header.config) {
        const cfg = event.data.header.config
        if (cfg.model) tracker.noteModel(session.id, cfg.provider, cfg.model)
        return
      }
      const usage = usageOf(event)
      if (usage === undefined) return
      tracker.fold(session.id, event.data.turn, event.data.step, usage, event.time)
    } catch {
      // never let accounting break the session feed
    }
  })

  // Slash command: `/token-usage` shows totals; subcommands add actions.
  ctx.commands.register({
    name: 'token-usage',
    description: '查看 DSH token 总用量与同步状态（"sync" 立即同步，"export csv|json" 导出，"badge" 生成徽章，"backfill" 回填历史数据）',
    handler: async ({ rawInput }) => {
      const arg = (rawInput || '').trim().toLowerCase()
      if (arg === 'sync' || arg === 'push') {
        try {
          const result = await tracker.syncNow()
          const gist = (result.results || []).find((r) => r.target === 'gist')
          const gistText = gist ? `已同步到 gist ${gist.gistId}${gist.url ? ` — ${gist.url}` : ''}` : '已同步'
          const others = (result.results || []).filter((r) => r.target !== 'gist')
            .map((r) => `${r.target}: ${r.url || 'ok'}`).join('，')
          const conflictText = result.conflict ? '\n⚠ 检测到远端更新，已按配置的冲突策略处理。' : ''
          return { kind: 'success', text: `${gistText}${others ? ` · ${others}` : ''}${conflictText}` }
        } catch (error) {
          const message = error && error.message ? error.message : String(error)
          return { kind: 'error', text: `同步失败：${message}（已自动重试 ${Math.max(0, Number(tracker.config.maxRetries) || 0)} 次）` }
        }
      }
      if (arg === 'export' || arg.startsWith('export ')) {
        const format = arg.split(/\s+/)[1] === 'csv' ? 'csv' : 'json'
        const result = tracker.exportData(format)
        return {
          kind: 'success',
          text: `已生成 ${format.toUpperCase()} 导出（${result.data.length} 字符）：\n\n${result.data.slice(0, 2000)}${result.data.length > 2000 ? '\n…（内容较长，请从插件页下载完整文件）' : ''}`,
        }
      }
      if (arg === 'badge') {
        const result = tracker.badge()
        return { kind: 'success', text: `徽章 Markdown：\n${result.markdown}\n\n数值：${result.value}` }
      }
      if (arg === 'backfill' || arg.startsWith('backfill ')) {
        try {
          const result = await tracker.backfill()
          if (!result.ok) return { kind: 'error', text: result.error }
          return { kind: 'success', text: `历史数据回填完成：导入 ${result.imported} 条记录（扫描 ${result.filesScanned} 个会话文件，跳过 ${result.filesSkipped} 个）。\n${result.note}` }
        } catch (error) {
          return { kind: 'error', text: `回填失败：${error && error.message ? error.message : String(error)}` }
        }
      }
      return { kind: 'success', text: tracker.summaryText() }
    },
  })

  // Auto-sync interval + first sync.
  tracker.start()

  // Expose the Remote for the browser card / config form.
  ctx.inject(['typert'], (remoteCtx) => {
    const service = new TokenGistService(tracker)
    service.typertRemote = Object.freeze({ service, serviceKey: REMOTE_SERVICE, namespace: REMOTE_NAMESPACE })
    remoteCtx.reflect.provide(REMOTE_SERVICE, service)

    remoteCtx.inject(['configEditor'], (configCtx) => {
      service.attachConfigEditor(configCtx.configEditor)
    })

    const unregister = remoteCtx.typert.register({
      package: PACKAGE,
      face: 'host',
      schemas: [],
      model: { services: [], events: [], objects: [] },
      invocations: [SUMMARY_DESCRIPTOR, SYNC_DESCRIPTOR, CONFIG_DESCRIPTOR, SET_CONFIG_DESCRIPTOR, EXPORT_DESCRIPTOR, BADGE_DESCRIPTOR, BACKFILL_DESCRIPTOR],
    })
    remoteCtx.effect(() => () => void unregister(), `${PACKAGE}: remote`)
  })

  ctx.on('dispose', () => tracker.stop())
}

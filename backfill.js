/**
 * Beta: import historical usage from local DSH session logs.
 *
 * Session logs live under `$DSH_HOME/sessions/<encoded-cwd>/<session-id>/
 * session.v4.jsonl.zstd`. The file is a *multi-frame* zstd stream: each frame
 * starts with the zstd magic `28 B5 2F FD`, so the whole file must be split on
 * frame boundaries and decompressed frame by frame.
 *
 * Duplicate-count protection: every session keeps the highest event `seq` that
 * has already been folded (`state.backfilledSeq[sessionId]`). Only events with
 * a larger seq are folded, so re-running the import is idempotent.
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import zlib from 'node:zlib'

const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

/** Decompress a possibly multi-frame zstd file into text. */
export function decompressFrames(buffer) {
  const starts = []
  let i = buffer.indexOf(ZSTD_MAGIC)
  while (i !== -1) {
    starts.push(i)
    i = buffer.indexOf(ZSTD_MAGIC, i + 1)
  }
  if (starts.length === 0) {
    // Single-frame file (or a file with an unusual header): try it as one.
    try {
      return zlib.zstdDecompressSync(buffer).toString('utf8')
    } catch {
      return ''
    }
  }
  let text = ''
  for (let k = 0; k < starts.length; k += 1) {
    const end = k + 1 < starts.length ? starts[k + 1] : buffer.length
    try {
      text += zlib.zstdDecompressSync(buffer.subarray(starts[k], end)).toString('utf8')
    } catch {
      // Skip a broken frame but keep the rest of the log.
    }
  }
  return text
}

/** Parse a JSONL session log into event objects. */
export function parseSessionLog(text) {
  const events = []
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      events.push(JSON.parse(trimmed))
    } catch {
      // Ignore truncated or corrupt lines.
    }
  }
  return events
}

/** Find every session log file under the given roots. */
export function findSessionLogs(roots) {
  const found = []
  for (const root of roots) {
    if (!root) continue
    let stack
    try {
      const stat = fs.statSync(root)
      if (stat.isFile()) {
        if (root.endsWith('.jsonl.zstd') || root.endsWith('.jsonl')) found.push(root)
        continue
      }
      stack = [root]
    } catch {
      continue
    }
    while (stack.length > 0) {
      const dir = stack.pop()
      let entries
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch {
        continue
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          stack.push(full)
        } else if (entry.name.startsWith('session.v4.jsonl')) {
          found.push(full)
        }
      }
    }
  }
  return found
}

/** The last usage chunk in a compact assistant stream, scanning backwards. */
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

function usageOf(event) {
  if (event.type === 'assistant/message' && event.data && event.data.usage !== undefined) {
    return event.data.usage
  }
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return undefined
  return lastUsageFromStream(event.data && event.data.stream)
}

/**
 * Extract usage records from a parsed session log.
 *
 * The model is tracked from `request/header` / `model/selection` events, which
 * carry `provider` and `model`; usage events themselves do not.
 */
export function extractUsage(events) {
  const records = []
  let currentModel = ''
  let maxSeq = 0
  const seenAttempts = new Set()
  for (const event of events) {
    if (typeof event.seq === 'number') maxSeq = Math.max(maxSeq, event.seq)
    const data = event.data || {}
    if (event.type === 'request/header' && data.header && data.header.config) {
      const cfg = data.header.config
      currentModel = cfg.model ? `${cfg.provider ? `${cfg.provider}/` : ''}${cfg.model}` : currentModel
    } else if (event.type === 'model/selection' && data.model) {
      currentModel = data.provider ? `${data.provider}/${data.model}` : data.model
    }
    if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') continue
    const usage = usageOf(event)
    if (usage === undefined) continue
    const turn = data.turn
    const step = data.step
    const key = `${turn}:${step}`
    // `assistant/message` settles an attempt; `assistant/attempt` is the same
    // attempt seen earlier, so keep only the last record per (turn, step).
    records.push({ seq: event.seq || 0, turn, step, usage, model: currentModel })
    seenAttempts.add(key)
  }
  // Deduplicate by (turn, step): prefer the record with the highest seq.
  const best = new Map()
  for (const record of records) {
    const key = `${record.turn}:${record.step}`
    const previous = best.get(key)
    if (!previous || record.seq >= previous.seq) best.set(key, record)
  }
  return { records: [...best.values()], maxSeq }
}

/**
 * Scan session logs and return usage records that were not imported before.
 * `alreadyImported` maps sessionId -> highest folded seq.
 */
export function collectHistory(roots, alreadyImported = {}) {
  const logs = findSessionLogs(roots)
  const results = []
  let filesScanned = 0
  let filesSkipped = 0
  for (const file of logs) {
    const sessionId = path.basename(path.dirname(file))
    const lastSeq = Number(alreadyImported[sessionId]) || 0
    let buffer
    try {
      buffer = fs.readFileSync(file)
    } catch {
      filesSkipped += 1
      continue
    }
    const text = decompressFrames(buffer)
    if (!text) {
      filesSkipped += 1
      continue
    }
    filesScanned += 1
    const events = parseSessionLog(text)
    const { records, maxSeq } = extractUsage(events)
    const fresh = records.filter((r) => r.seq > lastSeq)
    results.push({ sessionId, file, maxSeq, records: fresh, skipped: fresh.length === 0 })
  }
  return { results, filesScanned, filesSkipped, filesFound: logs.length }
}

/** Default session-log roots: `$DSH_HOME/sessions` plus any configured extras. */
export function defaultRoots(extraRoots = []) {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const roots = [path.join(home, 'sessions')]
  for (const extra of extraRoots) {
    if (extra) roots.push(extra)
  }
  return roots
}

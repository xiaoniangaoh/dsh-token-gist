/**
 * Backup/sync layer: gist, WebDAV, and S3-compatible targets, with conflict
 * detection, exponential-backoff retry, and a bounded sync history for the UI.
 *
 * All network calls use the global `fetch`. S3 auth is a minimal SigV4
 * implementation over node:crypto (no extra dependency).
 */

import crypto from 'node:crypto'

const PACKAGE = 'dsh-token-gist'

const MAX_HISTORY = 30

/** Every network call is bounded so a hung request can never wedge the sync flag. */
const FETCH_TIMEOUT_MS = 30000

/** A timeout that reports itself as a network error instead of an abort message. */
function fetchSignal() {
  return AbortSignal.timeout(FETCH_TIMEOUT_MS)
}

/** Exponential backoff delays in ms for retries: 2s, 4s, 8s… capped at 5min. */
export function backoffDelayMs(attempt, baseMs = 2000, capMs = 300000) {
  const n = Math.max(0, attempt - 1)
  return Math.min(capMs, baseMs * 2 ** n)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Run `fn` with retries. `shouldRetry` can veto retrying certain errors. */
export async function withRetry(fn, maxRetries, label, shouldRetry = () => true) {
  let lastError
  for (let attempt = 1; attempt <= Math.max(1, maxRetries + 1); attempt += 1) {
    try {
      return await fn(attempt)
    } catch (error) {
      lastError = error
      if (attempt > maxRetries || !shouldRetry(error)) break
      await sleep(backoffDelayMs(attempt))
    }
  }
  const message = lastError && lastError.message ? lastError.message : String(lastError)
  throw new Error(`${label} failed after ${Math.max(1, maxRetries + 1)} attempt(s): ${message}`)
}

// ── conflict resolution ─────────────────────────────────────────────────────

/**
 * Compare local and remote payloads and produce the payload to upload.
 * strategy: 'local-wins' | 'remote-wins' | 'merge'.
 * `merge` takes the union of per-day and per-model buckets, keeping the
 * larger value of every field, so two devices sharing one gist accumulate
 * instead of overwriting each other. Fields are monotonic counters, so the
 * max is idempotent and never double counts.
 */
export function resolveConflict(strategy, local, remote) {
  if (!remote || typeof remote !== 'object') return { payload: local, conflict: false }
  const localTime = Date.parse(local.updatedAt || '') || 0
  const remoteTime = Date.parse(remote.updatedAt || '') || 0
  if (strategy === 'remote-wins' && remoteTime > localTime) {
    return { payload: remote, conflict: true, winner: 'remote' }
  }
  if (strategy === 'merge') {
    const conflict = remoteTime > localTime
    return { payload: mergePayloads(local, remote), conflict }
  }
  // local-wins (default): keep local, but flag when remote is newer.
  return { payload: local, conflict: remoteTime > localTime, winner: 'local' }
}

const BUCKET_KEYS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens']

function mergeBuckets(a, b) {
  const out = {}
  for (const key of BUCKET_KEYS) {
    out[key] = Math.max(Number(a && a[key]) || 0, Number(b && b[key]) || 0)
  }
  return out
}

function mergePerDay(a, b) {
  const out = { ...(a || {}) }
  for (const [day, buckets] of Object.entries(b || {})) {
    if (!out[day]) {
      out[day] = { ...buckets }
    } else {
      out[day] = mergeBuckets(out[day], buckets)
    }
  }
  return out
}

const PER_MODEL_KEYS = [...BUCKET_KEYS, 'attempts', 'costUsd']

function mergePerModel(a, b) {
  const out = {}
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})])
  for (const key of keys) {
    const left = (a && a[key]) || {}
    const right = (b && b[key]) || {}
    const merged = { ...left }
    for (const field of PER_MODEL_KEYS) {
      merged[field] = Math.max(Number(left[field]) || 0, Number(right[field]) || 0)
    }
    out[key] = merged
  }
  return out
}

/**
 * Union two payloads for multi-device sync. Per-day buckets are monotonic
 * counters, so a per-field max keeps every device's usage visible without
 * double counting. Used both for the merged upload and to pull the shared
 * history back into the local state.
 */
export function mergePayloads(local, remote) {
  if (!remote || typeof remote !== 'object') return local
  const localTime = Date.parse(local.updatedAt || '') || 0
  const remoteTime = Date.parse(remote.updatedAt || '') || 0
  const totals = mergeBuckets(local.totals, remote.totals)
  return {
    ...local,
    totals,
    totalTokens: BUCKET_KEYS.reduce((sum, k) => sum + (Number(totals[k]) || 0), 0),
    perDay: mergePerDay(local.perDay, remote.perDay),
    perModel: mergePerModel(local.perModel, remote.perModel),
    costUsd: Math.max(Number(local.costUsd) || 0, Number(remote.costUsd) || 0),
    updatedAt: new Date(Math.max(localTime, remoteTime, Date.now())).toISOString(),
  }
}

// ── payload ─────────────────────────────────────────────────────────────────

export function buildPayload(state, extra = {}) {
  const totals = state.totals
  const totalTokens = BUCKET_KEYS.reduce((sum, k) => sum + (Number(totals[k]) || 0), 0)
  return {
    updatedAt: new Date(state.updatedAt || Date.now()).toISOString(),
    totals,
    totalTokens,
    perDay: state.perDay || {},
    perModel: state.perModel || {},
    costUsd: state.costUsd || 0,
    generatedBy: PACKAGE,
    ...extra,
  }
}

// ── gist target ─────────────────────────────────────────────────────────────

export async function fetchGist(token, gistId, filename) {
  if (!gistId) return null
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': PACKAGE,
    },
    signal: fetchSignal(),
  })
  if (res.status === 404) return null
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`gist fetch ${res.status}: ${text.slice(0, 200)}`)
  }
  const data = await res.json()
  const file = data && data.files && data.files[filename]
  if (!file || typeof file.content !== 'string') return null
  try {
    return JSON.parse(file.content)
  } catch {
    return null
  }
}

export async function pushGist(token, gistId, filename, description, payload) {
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': PACKAGE,
    'Content-Type': 'application/json',
  }
  const method = gistId ? 'PATCH' : 'POST'
  const url = gistId ? `https://api.github.com/gists/${gistId}` : 'https://api.github.com/gists'
  const body = {
    description: description || 'DSH token usage total',
    public: false,
    files: { [filename]: { content: JSON.stringify(payload, null, 2) } },
  }
  const res = await fetch(url, { method, headers, body: JSON.stringify(body), signal: fetchSignal() })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    const err = new Error(`gist API ${res.status}: ${text.slice(0, 300)}`)
    err.status = res.status
    throw err
  }
  const data = await res.json()
  return { gistId: (data && data.id) || gistId, url: (data && data.html_url) || '' }
}

// ── WebDAV target ───────────────────────────────────────────────────────────

export async function pushWebDAV(url, username, password, filename, payload) {
  const base = String(url || '').replace(/\/+$/, '')
  if (!base) throw new Error('webdav: url is empty')
  const target = `${base}/${encodeURIComponent(filename)}`
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': PACKAGE,
  }
  if (username) {
    headers.Authorization = `Basic ${Buffer.from(`${username}:${password || ''}`).toString('base64')}`
  }
  const res = await fetch(target, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload, null, 2),
    signal: fetchSignal(),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    const err = new Error(`webdav PUT ${res.status}: ${text.slice(0, 200)}`)
    err.status = res.status
    throw err
  }
  return { url: target }
}

// ── S3-compatible target (minimal SigV4 PUT) ────────────────────────────────

function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest()
}

function sha256hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

export async function pushS3(cfg, filename, payload) {
  const { endpoint, region, bucket, accessKeyId, secretAccessKey, prefix } = cfg || {}
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error('s3: endpoint, bucket, accessKeyId and secretAccessKey are required')
  }
  const host = new URL(endpoint).host
  const rgn = region || 'us-east-1'
  const key = `${String(prefix || '').replace(/^\/+/, '')}${filename}`
  const body = JSON.stringify(payload, null, 2)
  const now = new Date()
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const dateStamp = amzDate.slice(0, 8)
  const scope = `${dateStamp}/${rgn}/s3/aws4_request`
  const contentHash = sha256hex(body)
  const canonicalUri = `/${bucket}/${key}`
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${contentHash}\nx-amz-date:${amzDate}\n`
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date'
  const canonicalRequest = ['PUT', canonicalUri, '', canonicalHeaders, signedHeaders, contentHash].join('\n')
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonicalRequest)].join('\n')
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp)
  const kRegion = hmac(kDate, rgn)
  const kService = hmac(kRegion, 's3')
  const kSigning = hmac(kService, 'aws4_request')
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex')
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  const res = await fetch(`${endpoint.replace(/\/+$/, '')}${canonicalUri}`, {
    method: 'PUT',
    headers: {
      Host: host,
      'X-Amz-Date': amzDate,
      'X-Amz-Content-Sha256': contentHash,
      Authorization: authorization,
      'Content-Type': 'application/json',
      'User-Agent': PACKAGE,
    },
    body,
    signal: fetchSignal(),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    const err = new Error(`s3 PUT ${res.status}: ${text.slice(0, 200)}`)
    err.status = res.status
    throw err
  }
  return { url: `${endpoint.replace(/\/+$/, '')}${canonicalUri}` }
}

// ── history ─────────────────────────────────────────────────────────────────

export function recordHistory(state, entry) {
  const history = Array.isArray(state.syncHistory) ? state.syncHistory : []
  history.unshift({ at: Date.now(), ...entry })
  state.syncHistory = history.slice(0, MAX_HISTORY)
}

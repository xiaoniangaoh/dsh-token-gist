/**
 * Per-model price estimation.
 *
 * Prices are expressed in USD per 1M tokens. The table is user-configurable
 * (Config `prices`, a JSON string) and falls back to a built-in default row
 * for models the user did not price explicitly.
 */

export const DEFAULT_PRICES = {
  default: {
    inputUsdPerM: 1.5,
    outputUsdPerM: 5,
    cacheReadUsdPerM: 0.25,
    cacheWriteUsdPerM: 0.5,
  },
}

/** Normalize a provider/model pair into the table key. */
export function modelKey(provider, model) {
  const p = String(provider || '').trim()
  const m = String(model || '').trim()
  if (!p && !m) return 'unknown'
  if (!p) return m
  if (!m) return p
  return `${p}/${m}`
}

const num = (value) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Parse the configured price table. Invalid JSON falls back to defaults. */
export function parsePrices(raw) {
  let table = {}
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) table = parsed
    } catch {
      table = {}
    }
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    table = raw
  }
  const normalized = {}
  for (const [key, value] of Object.entries(table)) {
    if (!value || typeof value !== 'object') continue
    normalized[String(key)] = {
      inputUsdPerM: num(value.inputUsdPerM),
      outputUsdPerM: num(value.outputUsdPerM),
      cacheReadUsdPerM: num(value.cacheReadUsdPerM),
      cacheWriteUsdPerM: num(value.cacheWriteUsdPerM),
    }
  }
  if (!normalized.default) normalized.default = { ...DEFAULT_PRICES.default }
  return normalized
}

/**
 * Look up the price row for a model. Exact `provider/model` wins, then a bare
 * `model` row, then `default`.
 */
export function priceFor(table, key) {
  const rows = table || parsePrices('')
  const exact = rows[key]
  if (exact) return exact
  const slash = String(key || '').indexOf('/')
  if (slash !== -1) {
    const bare = rows[String(key).slice(slash + 1)]
    if (bare) return bare
  }
  return rows.default || { ...DEFAULT_PRICES.default }
}

/** Estimate the USD cost of a bucket set at the given price row. */
export function estimateCost(buckets, price) {
  const p = price || { ...DEFAULT_PRICES.default }
  const per = (tokens, usdPerM) => (Number(tokens) || 0) * usdPerM / 1e6
  return per(buckets.inputTokens, p.inputUsdPerM)
    + per(buckets.outputTokens, p.outputUsdPerM)
    + per(buckets.cacheReadTokens, p.cacheReadUsdPerM)
    + per(buckets.cacheWriteTokens, p.cacheWriteUsdPerM)
}

/**
 * USD saved by cache reads versus paying full input price for the same tokens.
 * Negative savings are clamped to zero (a cache read priced above input is not
 * a saving).
 */
export function cacheSavings(buckets, price) {
  const p = price || { ...DEFAULT_PRICES.default }
  const cacheRead = Number(buckets.cacheReadTokens) || 0
  const input = Number(buckets.inputTokens) || 0
  const delta = p.inputUsdPerM - p.cacheReadUsdPerM
  const savedUsd = delta > 0 ? (cacheRead * delta) / 1e6 : 0
  return {
    savedUsd,
    savedTokens: cacheRead,
    hitRate: input + cacheRead > 0 ? cacheRead / (input + cacheRead) : 0,
  }
}

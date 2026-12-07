/**
 * Data export: JSON and CSV. Produces the full per-day + per-model breakdown.
 */

import { estimateCost, cacheSavings, priceFor, parsePrices } from './pricing.js'

const BUCKET_KEYS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens']

const totalOf = (b) => BUCKET_KEYS.reduce((s, k) => s + (Number(b && b[k]) || 0), 0)

export function exportJSON(state, config) {
  const prices = parsePrices(config && config.prices)
  const models = {}
  for (const [key, buckets] of Object.entries(state.perModel || {})) {
    const price = priceFor(prices, key)
    models[key] = {
      ...buckets,
      totalTokens: totalOf(buckets),
      estimatedCostUsd: estimateCost(buckets, price),
      cache: cacheSavings(buckets, price),
    }
  }
  const days = {}
  for (const [day, buckets] of Object.entries(state.perDay || {})) {
    days[day] = { ...buckets, totalTokens: totalOf(buckets) }
  }
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    generatedBy: 'dsh-token-gist',
    totals: { ...state.totals, totalTokens: totalOf(state.totals) },
    costUsd: state.costUsd || 0,
    perDay: days,
    perModel: models,
    lastSync: state.lastSync || null,
  }, null, 2)
}

function csvEscape(value) {
  const s = String(value ?? '')
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function exportCSV(state, config) {
  const prices = parsePrices(config && config.prices)
  const lines = []
  lines.push('# dsh-token-gist export')
  lines.push(`# exportedAt,${new Date().toISOString()}`)
  lines.push('')
  lines.push('section,dayOrModel,inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens,totalTokens,estimatedCostUsd,cacheHitRate,cacheSavedUsd')
  const row = (section, key, b, price) => [
    section,
    key,
    b.inputTokens || 0,
    b.outputTokens || 0,
    b.cacheReadTokens || 0,
    b.cacheWriteTokens || 0,
    totalOf(b),
    estimateCost(b, price).toFixed(6),
    cacheSavings(b, price).hitRate.toFixed(4),
    cacheSavings(b, price).savedUsd.toFixed(6),
  ].map(csvEscape).join(',')
  for (const day of Object.keys(state.perDay || {}).sort()) {
    lines.push(row('perDay', day, state.perDay[day], prices.default))
  }
  for (const [key, buckets] of Object.entries(state.perModel || {}).sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(row('perModel', key, buckets, priceFor(prices, key)))
  }
  lines.push(row('totals', '', state.totals, prices.default))
  return lines.join('\n')
}

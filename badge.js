/**
 * Shareable badge: a shields-style flat SVG with the total token count and
 * estimated cost, plus a markdown snippet for pasting into READMEs.
 */

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Compact number for the badge value (K/M/B/T). */
export function compactNumber(n) {
  const value = Number(n) || 0
  const abs = Math.abs(value)
  if (abs >= 1e12) return `${(value / 1e12).toFixed(1).replace(/\.0$/, '')}T`
  if (abs >= 1e9) return `${(value / 1e9).toFixed(1).replace(/\.0$/, '')}B`
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(Math.trunc(value))
}

const WIDTH_CHAR = 6.4

export function renderBadge({ label = 'tokens', value, color = '#4c1' }) {
  const labelText = String(label)
  const valueText = String(value)
  const labelWidth = Math.round(labelText.length * WIDTH_CHAR) + 20
  const valueWidth = Math.round(valueText.length * WIDTH_CHAR) + 20
  const width = labelWidth + valueWidth
  const valueX = labelWidth + valueWidth / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${escapeXml(`${labelText}: ${valueText}`)}">
  <title>${escapeXml(`${labelText}: ${valueText}`)}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="${width}" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${labelWidth}" height="20" fill="#555"/>
    <rect x="${labelWidth}" width="${valueWidth}" height="20" fill="${escapeXml(color)}"/>
    <rect width="${width}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110">
    <text aria-hidden="true" x="${(labelWidth / 2) * 10}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="${(labelWidth - 20) * 10}">${escapeXml(labelText)}</text>
    <text x="${(labelWidth / 2) * 10}" y="140" transform="scale(.1)" fill="#fff" textLength="${(labelWidth - 20) * 10}">${escapeXml(labelText)}</text>
    <text aria-hidden="true" x="${valueX * 10}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="${(valueWidth - 20) * 10}">${escapeXml(valueText)}</text>
    <text x="${valueX * 10}" y="140" transform="scale(.1)" fill="#fff" textLength="${(valueWidth - 20) * 10}">${escapeXml(valueText)}</text>
  </g>
</svg>`
}

export function badgeMarkdown({ totalTokens, costUsd, gistUrl }) {
  const value = costUsd > 0 ? `${compactNumber(totalTokens)} · $${costUsd.toFixed(2)}` : compactNumber(totalTokens)
  const svg = renderBadge({ label: 'DSH tokens', value })
  const link = gistUrl || ''
  const md = link
    ? `[![DSH token usage](badge.svg)](${link})`
    : '![DSH token usage](badge.svg)'
  return { svg, markdown: md, value }
}

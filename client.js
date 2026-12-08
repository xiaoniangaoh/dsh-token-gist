/**
 * dsh-token-gist — browser half.
 *
 * A small sidebar-footer card (total tokens + gist sync status + a "sync now"
 * button) and a config form on the plugin's own Plugins page. It talks to the
 * Host through the Typert remote registered in index.js. UI copy follows DSH's
 * language through the Client locale service (zh / en).
 */

window.__ModuleLoader__.load({
  id: 'dsh-token-gist',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const PACKAGE = 'dsh-token-gist'
    const REMOTE_SERVICE = 'dshTokenGist'
    const REMOTE_NAMESPACE = 'tokenGist'
    const CARD_ID = 'token-gist-card'
    const NS = 'tokenGist'

    const DICT = {
      en: {
        'card.title': 'Token usage',
        'card.loading': 'loading…',
        'card.notSynced': 'not synced yet',
        'card.synced': 'synced {time}',
        'card.syncFailed': 'sync failed',
        'card.syncing': 'syncing…',
        'card.sync': 'sync',
        'card.inOut': 'in {input} · out {output}',
        'card.totalTokens': 'Total tokens',
        'card.estimatedCost': 'Estimated cost',
        'card.cacheHitRate': 'Cache hit rate',
        'card.cacheSaved': 'Cache saved',
        'card.perModel': 'By model',
        'card.perDay': 'Trend',
        'card.export': 'Export',
        'card.badge': 'Badge',
        'card.syncStatus': 'Sync status',
        'card.lastSync': 'Last sync',
        'card.syncHistory': 'Sync history',
        'card.conflict': 'Conflict resolved',
        'card.conflictHint': 'Remote was newer; resolved with strategy: {strategy}',
        'card.error': 'Error',
        'card.emptyTrend': 'No daily data yet',
        'card.emptyModels': 'No per-model data yet',
        'card.expandDetail': 'Show details',
        'card.collapseDetail': 'Hide details',
        'card.exportCsv': 'CSV',
        'card.exportJson': 'JSON',
        'card.exported': 'Downloaded {file}',
        'card.copied': 'Copied',
        'card.copyFailed': 'Copy failed',
        'card.downloadSvg': 'SVG',
        'card.copyMarkdown': 'Copy',
        'card.tokens': 'tokens',
        'card.attempts': '{n} calls',
        'card.insightPeak': 'Peak on {date}: {n} tokens',
        'card.insightAvg7': 'Last 7 days avg {n} tokens/day',
        'card.insightOnePoint': '{date}: {n} tokens',
        'readFailed': 'read failed',

        'form.title': 'Token usage · gist backup',
        'form.token': 'GitHub token (gist scope)',
        'form.gistId': 'Gist id (optional)',
        'form.gistIdPlaceholder': 'leave empty to create a new gist',
        'form.filename': 'Gist filename',
        'form.description': 'Gist description',
        'form.interval': 'Auto-sync interval (minutes)',
        'form.autoSync': 'Auto-sync to gist',
        'form.save': 'Save',
        'form.syncNow': 'Sync now',
        'form.loading': 'Loading config…',
        'form.loadError': 'Could not load config: {message}',
        'saved': 'saved',
        'saveFailed': 'save failed',
        'syncFailed': 'sync failed',
        'syncedTo': 'synced to gist {id}',
        'form.note': 'The token is stored in your local profile config. Prefer a fine-grained PAT limited to “Gists → read and write”, revocable anytime.',
        'form.cardMode': 'Card mode',
        'form.cardMode.compact': 'Compact',
        'form.cardMode.detailed': 'Detailed',
        'form.showCacheSection': 'Show cache panel',
        'form.showTrendSection': 'Show trend chart',
        'form.prices': 'Prices (JSON)',
        'form.pricesReset': 'Reset to default',
        'form.invalidPrices': 'Prices must be a JSON object, e.g. {"default":{"inputUsdPerM":1.5,"outputUsdPerM":5,"cacheReadUsdPerM":0.25,"cacheWriteUsdPerM":0.5}}',
        'form.conflictStrategy': 'Conflict strategy',
        'form.conflictStrategy.local-wins': 'Local wins',
        'form.conflictStrategy.remote-wins': 'Remote wins',
        'form.conflictStrategy.merge': 'Merge',
        'form.maxRetries': 'Max retries',
        'form.backupTargets': 'Backup targets',
        'form.backupTargets.gist': 'Gist',
        'form.backupTargets.webdav': 'WebDAV',
        'form.backupTargets.s3': 'S3',
        'form.webdavUrl': 'WebDAV URL',
        'form.webdavUsername': 'WebDAV username',
        'form.webdavPassword': 'WebDAV password',
        'form.s3Endpoint': 'S3 endpoint',
        'form.s3Region': 'S3 region',
        'form.s3Bucket': 'S3 bucket',
        'form.s3AccessKeyId': 'S3 access key id',
        'form.s3SecretAccessKey': 'S3 secret access key',
        'form.s3Prefix': 'S3 prefix',
        'form.betaBackfill': 'Beta backfill',
        'form.betaBackfillHint': 'Experimental: may cause double counting.',
        'form.backfillPaths': 'Backfill paths',
        'form.backfillPathsHint': 'Comma-separated session-log root directories. Beta only.',
        'form.backfillNow': 'Backfill historical data now',
        'form.backfillResults': 'Imported {imported}, scanned {scanned}, skipped {skipped}',
        'form.backfillError': 'Backfill failed: {message}',
        'form.exportCsv': 'Export CSV',
        'form.exportJson': 'Export JSON',
        'form.copyClipboard': 'Copy to clipboard',
        'form.copyOk': 'Copied',
        'form.copyFailed': 'Copy failed',
        'form.badgePreview': 'Badge preview',
        'form.copyMarkdown': 'Copy markdown',
        'form.downloadSvg': 'Download SVG',
      },
      zh: {
        'card.title': 'Token 用量',
        'card.loading': '加载中…',
        'card.notSynced': '尚未同步',
        'card.synced': '已于 {time} 同步',
        'card.syncFailed': '同步失败',
        'card.syncing': '同步中…',
        'card.sync': '同步',
        'card.inOut': '输入 {input} · 输出 {output}',
        'card.totalTokens': '总用量',
        'card.estimatedCost': '估算费用',
        'card.cacheHitRate': '缓存命中率',
        'card.cacheSaved': '缓存节约',
        'card.perModel': '按模型',
        'card.perDay': '趋势',
        'card.export': '导出',
        'card.badge': '徽章',
        'card.syncStatus': '同步状态',
        'card.lastSync': '上次同步',
        'card.syncHistory': '同步历史',
        'card.conflict': '冲突已处理',
        'card.conflictHint': '远端更新，已按策略处理：{strategy}',
        'card.error': '错误',
        'card.emptyTrend': '暂无按天数据',
        'card.emptyModels': '暂无按模型数据',
        'card.expandDetail': '展开详情',
        'card.collapseDetail': '收起详情',
        'card.exportCsv': 'CSV',
        'card.exportJson': 'JSON',
        'card.exported': '已下载 {file}',
        'card.copied': '已复制',
        'card.copyFailed': '复制失败',
        'card.downloadSvg': 'SVG',
        'card.copyMarkdown': '复制',
        'card.tokens': 'tokens',
        'card.attempts': '{n} 次调用',
        'card.insightPeak': '峰值在 {date}：{n} tokens',
        'card.insightAvg7': '最近 7 天日均 {n} tokens/天',
        'card.insightOnePoint': '{date}：{n} tokens',
        'readFailed': '读取失败',

        'form.title': 'Token 用量 · gist 云备份',
        'form.token': 'GitHub token（gist 权限）',
        'form.gistId': 'Gist id（可选）',
        'form.gistIdPlaceholder': '留空则首次同步时自动新建 gist',
        'form.filename': 'Gist 文件名',
        'form.description': 'Gist 描述',
        'form.interval': '自动同步间隔（分钟）',
        'form.autoSync': '自动同步到 gist',
        'form.save': '保存',
        'form.syncNow': '立即同步',
        'form.loading': '加载配置中…',
        'form.loadError': '无法加载配置：{message}',
        'saved': '已保存',
        'saveFailed': '保存失败',
        'syncFailed': '同步失败',
        'syncedTo': '已同步到 gist {id}',
        'form.note': 'token 保存在你的本地 profile 配置中。建议使用仅限「Gists → 读写」的细粒度 PAT，可随时撤销。',
        'form.cardMode': '卡片模式',
        'form.cardMode.compact': '紧凑',
        'form.cardMode.detailed': '详细',
        'form.showCacheSection': '显示缓存面板',
        'form.showTrendSection': '显示趋势图',
        'form.prices': '价格表（JSON）',
        'form.pricesReset': '恢复默认',
        'form.invalidPrices': '价格表必须是 JSON 对象，例如 {"default":{"inputUsdPerM":1.5,"outputUsdPerM":5,"cacheReadUsdPerM":0.25,"cacheWriteUsdPerM":0.5}}',
        'form.conflictStrategy': '冲突策略',
        'form.conflictStrategy.local-wins': '本地优先',
        'form.conflictStrategy.remote-wins': '远端优先',
        'form.conflictStrategy.merge': '合并',
        'form.maxRetries': '最大重试次数',
        'form.backupTargets': '备份目标',
        'form.backupTargets.gist': 'Gist',
        'form.backupTargets.webdav': 'WebDAV',
        'form.backupTargets.s3': 'S3',
        'form.webdavUrl': 'WebDAV 地址',
        'form.webdavUsername': 'WebDAV 用户名',
        'form.webdavPassword': 'WebDAV 密码',
        'form.s3Endpoint': 'S3 终端节点',
        'form.s3Region': 'S3 区域',
        'form.s3Bucket': 'S3 存储桶',
        'form.s3AccessKeyId': 'S3 访问密钥 ID',
        'form.s3SecretAccessKey': 'S3 密钥',
        'form.s3Prefix': 'S3 前缀',
        'form.betaBackfill': 'Beta 回填',
        'form.betaBackfillHint': '实验功能：可能导致重复计数。',
        'form.backfillPaths': '回填路径',
        'form.backfillPathsHint': '逗号分隔的会话日志根目录，仅 Beta 使用。',
        'form.backfillNow': '立即回填历史数据',
        'form.backfillResults': '已导入 {imported}，扫描 {scanned}，跳过 {skipped}',
        'form.backfillError': '回填失败：{message}',
        'form.exportCsv': '导出 CSV',
        'form.exportJson': '导出 JSON',
        'form.copyClipboard': '复制到剪贴板',
        'form.copyOk': '已复制',
        'form.copyFailed': '复制失败',
        'form.badgePreview': '徽章预览',
        'form.copyMarkdown': '复制 Markdown',
        'form.downloadSvg': '下载 SVG',
      },
    }

    function interpolate(template, params) {
      if (!params) return template
      return String(template).replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    }

    // Translator: falls back to English until the locale service is available.
    let t = (key, params) => interpolate(DICT.en[key] ?? key, params)
    let localeRevision = 0
    const localeListeners = new Set()
    const notifyLocale = () => {
      localeRevision += 1
      for (const fn of [...localeListeners]) fn()
    }

    function useT() {
      const [, setRev] = React.useState(localeRevision)
      React.useEffect(() => {
        const fn = () => setRev(localeRevision)
        localeListeners.add(fn)
        return () => { localeListeners.delete(fn) }
      }, [])
      return t
    }

    const encodable = (typeSymbol) => ({
      mode: 'strict',
      typeSymbol: `${PACKAGE}#${typeSymbol}`,
      create: () => ({ parse: (value) => value }),
    })

    const remoteDescriptor = (method, parameters, resultType) => ({
      id: `${PACKAGE}#${REMOTE_NAMESPACE}/${method}`,
      service: REMOTE_SERVICE,
      namespace: REMOTE_NAMESPACE,
      method,
      invocation: { kind: 'direct' },
      parameters,
      result: encodable(resultType),
    })

    const jsonParam = (name, typeSymbol, acceptsUndefined) => ({
      name,
      wire: name,
      source: 'json',
      codec: encodable(typeSymbol),
      acceptsUndefined,
    })

    const CONTRIBUTION = {
      package: PACKAGE,
      descriptors: [
        remoteDescriptor('summary', [], 'Summary'),
        remoteDescriptor('syncNow', [], 'SyncResult'),
        remoteDescriptor('config', [], 'ConfigView'),
        remoteDescriptor('setConfig', [jsonParam('patch', 'ConfigPatch', false)], 'ConfigView'),
        remoteDescriptor('exportData', [jsonParam('format', 'ExportFormat', true)], 'ExportResult'),
        remoteDescriptor('badge', [], 'Badge'),
        remoteDescriptor('backfill', [], 'BackfillResult'),
      ],
    }

    /** 完整数字，带千分位（保留给悬停 / 详情用）。 */
    const fmt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '0')

    /**
     * 简化计量：支持全部短尺度单位（千 K / 百万 M / 十亿 B / 万亿 T / … 直到 Googol 10^100）。
     * 100万 → 1M，10亿 → 1B，1万亿 → 1T，小于1000显示原值。
     * 非整数单位保留一位小数（如 1,234,567 → 1.2M）。
     */
    const UNITS = [
      [1e100, 'Googol'],
      [1e99, 'Dtg'],
      [1e96, 'Utg'],
      [1e93, 'Tg'],
      [1e90, 'Ndv'],
      [1e87, 'Odv'],
      [1e84, 'Spdv'],
      [1e81, 'Sxdv'],
      [1e78, 'Qnv'],
      [1e75, 'Qdv'],
      [1e72, 'Tdv'],
      [1e69, 'Ddv'],
      [1e66, 'Udv'],
      [1e63, 'Vg'],
      [1e60, 'Nd'],
      [1e57, 'Od'],
      [1e54, 'Spd'],
      [1e51, 'Sxd'],
      [1e48, 'Qn'],
      [1e45, 'Qd'],
      [1e42, 'Td'],
      [1e39, 'Dd'],
      [1e36, 'Ud'],
      [1e33, 'De'],
      [1e30, 'No'],
      [1e27, 'Oc'],
      [1e24, 'Sp'],
      [1e21, 'Sx'],
      [1e18, 'Qi'],
      [1e15, 'Qa'],
      [1e12, 'T'],
      [1e9, 'B'],
      [1e6, 'M'],
      [1e3, 'K'],
    ]

    const fmtCompact = (n) => {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '0'
      const abs = Math.abs(n)
      const sign = n < 0 ? '-' : ''
      for (const [threshold, unit] of UNITS) {
        if (abs >= threshold) {
          const v = abs / threshold
          return `${sign}${Number.isInteger(v) ? v : v.toFixed(1)}${unit}`
        }
      }
      return `${sign}${Math.trunc(abs)}`
    }

    /** 带悬停提示的简化显示：表面简化，title 给出真实完整数值。 */
    const fmtTooltip = (n) => {
      const full = fmt(n)
      const compact = fmtCompact(n)
      return { compact, full, title: full === compact ? undefined : `真实用量：${full} tokens` }
    }
    const msg = (error) => (error && error.message ? error.message : String(error || ''))

    const DEFAULT_PRICES = '{"default":{"inputUsdPerM":1.5,"outputUsdPerM":5,"cacheReadUsdPerM":0.25,"cacheWriteUsdPerM":0.5}}'

    /**
     * Render a list config value as the comma-separated text the field edits.
     * Stored values are JSON array strings; older saves left them escaped again
     * ('["[\"gist\"]"]'), so unwrap until an array or plain text is reached.
     */
    const toListText = (value, fallback = '') => {
      let current = value
      for (let depth = 0; depth < 8; depth += 1) {
        if (Array.isArray(current)) {
          return current.map((item) => String(item).trim()).filter(Boolean).join(',')
        }
        if (typeof current !== 'string') return fallback
        const text = current.trim()
        if (!text) return fallback
        if (!(text.startsWith('[') || text.startsWith('"'))) {
          return text.split(',').map((part) => part.trim()).filter(Boolean).join(',')
        }
        try {
          current = JSON.parse(text)
        } catch {
          return text
        }
      }
      return Array.isArray(current) ? current.join(',') : fallback
    }

    /** Comma text -> canonical JSON array string (never double-escaped). */
    const listToConfig = (text) => JSON.stringify(
      String(text || '').split(',').map((part) => part.trim()).filter(Boolean),
    )

    /** Sorted per-day entries, most recent `limit` days (default 30). */
    function dayEntries(perDay, limit = 30) {
      const entries = Object.entries(perDay || {})
      entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      return limit > 0 ? entries.slice(-limit) : entries
    }

    const totalOfBuckets = (b) => (Number(b && b.inputTokens) || 0)
      + (Number(b && b.outputTokens) || 0)
      + (Number(b && b.cacheReadTokens) || 0)
      + (Number(b && b.cacheWriteTokens) || 0)

    /** Pure-SVG per-day trend chart. No chart library. */
    function TrendChart({ perDay }) {
      const t = useT()
      const entries = dayEntries(perDay)
      if (entries.length === 0) return h('div', { style: styles.meta }, t('card.emptyTrend'))
      const width = 260
      const height = 64
      const pad = 6
      const values = entries.map(([, b]) => totalOfBuckets(b))
      const max = Math.max(1, ...values)
      const stepX = entries.length > 1 ? (width - pad * 2) / (entries.length - 1) : 0
      const points = entries.map(([date], i) => {
        const x = entries.length > 1 ? pad + i * stepX : width / 2
        const y = height - pad - ((height - pad * 2) * (values[i] / max))
        return { date, value: values[i], x, y }
      })
      const line = points.map((p) => `${p.x},${p.y}`).join(' ')
      const area = points.length > 1
        ? `${pad},${height - pad} ${line} ${points[points.length - 1].x},${height - pad}`
        : ''
      const last7 = values.slice(-7)
      const avg7 = last7.length ? Math.round(last7.reduce((s, v) => s + v, 0) / last7.length) : 0
      const peakIndex = values.indexOf(Math.max(...values))
      const insight = points.length === 1
        ? t('card.insightOnePoint', { date: points[0].date, n: fmt(points[0].value) })
        : `${t('card.insightAvg7', { n: fmt(avg7) })} · ${t('card.insightPeak', { date: points[peakIndex].date, n: fmt(values[peakIndex]) })}`
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
        h('svg', {
          viewBox: `0 0 ${width} ${height}`, width: '100%', height,
          role: 'img', 'aria-label': t('card.perDay'), preserveAspectRatio: 'none',
        },
          h('line', { x1: pad, y1: height - pad, x2: width - pad, y2: height - pad, stroke: 'var(--dsw-alias-border, currentColor)', strokeWidth: 1, opacity: 0.5 }),
          points.length > 1
            ? h('polygon', { points: area, fill: 'currentColor', opacity: 0.08 })
            : null,
          points.length > 1
            ? h('polyline', { points: line, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' })
            : null,
          points.map((p) => h('circle', { key: p.date, cx: p.x, cy: p.y, r: 2.5, fill: 'currentColor' },
            h('title', null, `${p.date}: ${fmt(p.value)} ${t('card.tokens')}`))),
        ),
        h('div', { style: styles.meta }, insight),
      )
    }

    /** Cache hit-rate bar + savings. */
    function CachePanel({ summary }) {
      const t = useT()
      const totals = summary.totals || {}
      const hitRate = Number(summary.cacheHitRate) || 0
      const pct = Math.max(0, Math.min(100, hitRate * 100))
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
        h('div', { style: styles.row },
          h('span', { style: styles.meta }, t('card.cacheHitRate')),
          h('span', { style: styles.meta }, `${pct.toFixed(1)}%`),
        ),
        h('div', {
          role: 'img',
          'aria-label': `${t('card.cacheHitRate')} ${pct.toFixed(1)}%`,
          style: { height: '6px', borderRadius: '3px', background: 'var(--dsw-alias-border, #8883)', overflow: 'hidden' },
        }, h('div', { style: { height: '100%', width: `${pct}%`, background: 'currentColor', opacity: 0.55, transition: 'width 0.3s ease' } })),
        h('div', { style: styles.meta },
          `${t('card.inOut', { input: fmtCompact(totals.inputTokens), output: fmtCompact(totals.outputTokens) })} · cache ${fmtCompact(totals.cacheReadTokens)}`),
        h('div', { style: styles.meta }, `${t('card.cacheSaved')}: $${Number(summary.cacheSavedUsd || 0).toFixed(4)}`),
      )
    }

    /** Per-model cost breakdown, sorted by total tokens desc. */
    function ModelPanel({ perModel }) {
      const t = useT()
      const entries = Object.entries(perModel || {})
        .map(([key, b]) => ({ key, ...b, totalTokens: totalOfBuckets(b) }))
        .sort((a, b) => b.totalTokens - a.totalTokens)
      if (entries.length === 0) return h('div', { style: styles.meta }, t('card.emptyModels'))
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
        h('div', { style: { ...styles.meta, fontWeight: 600 } }, t('card.perModel')),
        entries.map((m) => h('div', { key: m.key, style: styles.meta, title: `${m.key}: ${fmt(m.totalTokens)} ${t('card.tokens')}` },
          `${m.key} · ${fmtCompact(m.totalTokens)} ${t('card.tokens')} · $${Number(m.costUsd || 0).toFixed(4)} · ${t('card.attempts', { n: m.attempts || 0 })}`)),
      )
    }

    /** Last 3 sync history entries. */
    function SyncHistory({ history }) {
      const t = useT()
      const items = (history || []).slice(0, 3)
      if (items.length === 0) return null
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
        h('div', { style: { ...styles.meta, fontWeight: 600 } }, t('card.syncHistory')),
        items.map((item, i) => h('div', {
          key: i,
          style: { ...styles.meta, color: item.ok ? undefined : 'var(--dsw-alias-danger, #d66)' },
        }, `${new Date(item.at).toLocaleString()} · ${item.ok ? 'ok' : (item.error || 'fail')}${item.target ? ` · ${item.target}` : ''}`)),
      )
    }

    /** Download a string as a file in the browser. */
    function downloadText(filename, text, mime) {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    async function copyText(text) {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(text)
    }

    const styles = {
      card: {
        display: 'flex', flexDirection: 'column', gap: '6px', width: '100%',
        padding: '10px 12px', boxSizing: 'border-box', cursor: 'default',
        fontFamily: 'inherit', color: 'var(--dsw-alias-text, inherit)',
      },
      row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' },
      total: { fontSize: '13px', fontWeight: 600 },
      meta: { fontSize: '11px', opacity: 0.75, wordBreak: 'break-word' },
      button: {
        fontSize: '11px', padding: '2px 8px', borderRadius: '5px', border: '1px solid var(--dsw-alias-border, #8884)',
        background: 'transparent', color: 'inherit', cursor: 'pointer',
      },
      field: { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' },
      input: {
        padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--dsw-alias-border, #8884)',
        background: 'transparent', color: 'inherit', fontSize: '12px', boxSizing: 'border-box', width: '100%',
      },
    }

    function useSummary() {
      const [summary, setSummary] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [syncing, setSyncing] = React.useState(false)

      const load = React.useCallback(async () => {
        if (!namespace) return
        try {
          const response = await namespace.summary()
          if (response && response.ok === true) setSummary(response.value)
          else setError((response && response.error && (response.error.message || response.error.code)) || 'read failed')
        } catch (e) {
          setError(msg(e))
        }
      }, [])

      React.useEffect(() => {
        void load()
        const timer = setInterval(() => void load(), 30000)
        return () => clearInterval(timer)
      }, [load])

      const sync = React.useCallback(async () => {
        if (!namespace || syncing) return
        setSyncing(true)
        try {
          const response = await namespace.syncNow()
          if (response && response.ok === true) await load()
          else setError((response && response.error && (response.error.message || response.error.code)) || 'sync failed')
        } catch (e) {
          setError(msg(e))
        } finally {
          setSyncing(false)
        }
      }, [syncing, load])

      return { summary, error, syncing, sync, load }
    }

    function SummaryCard() {
      const t = useT()
      const { summary, error, syncing, sync } = useSummary()
      const [notice, setNotice] = React.useState(null)
      const [badge, setBadge] = React.useState(null)
      const [actionError, setActionError] = React.useState(null)
      const [expanded, setExpanded] = React.useState(false)
      const initialised = React.useRef(false)
      React.useEffect(() => {
        if (!summary || initialised.current) return
        initialised.current = true
        setExpanded(summary.cardMode === 'detailed')
      }, [summary])

      const doExport = async (format) => {
        setActionError(null)
        setNotice(null)
        try {
          if (!namespace) return
          const response = await namespace.exportData(format)
          if (!(response && response.ok === true)) throw new Error(msg((response && response.error) || 'export failed'))
          const value = response.value || {}
          const file = format === 'csv' ? 'dsh-token-usage.csv' : 'dsh-token-usage.json'
          downloadText(file, value.data || '', value.mime)
          setNotice(t('card.exported', { file }))
        } catch (e) {
          setActionError(msg(e))
        }
      }

      const doCopy = async (text) => {
        setActionError(null)
        setNotice(null)
        try {
          await copyText(text)
          setNotice(t('card.copied'))
        } catch (e) {
          setActionError(t('card.copyFailed'))
        }
      }

      const loadBadge = async () => {
        setActionError(null)
        setNotice(null)
        try {
          if (!namespace) return
          const response = await namespace.badge()
          if (!(response && response.ok === true)) throw new Error(msg((response && response.error) || 'badge failed'))
          setBadge(response.value)
        } catch (e) {
          setActionError(msg(e))
        }
      }

      if (!summary) {
        return h('div', { style: styles.card },
          h('div', { style: styles.total }, t('card.title')),
          h('div', { style: styles.meta }, error ? msg(error) : t('card.loading')),
        )
      }

      const lastSync = summary.lastSync
      const syncText = !lastSync
        ? t('card.notSynced')
        : lastSync.ok
          ? t('card.synced', { time: new Date(lastSync.at).toLocaleString() })
          : `${t('card.syncFailed')}: ${lastSync.error || ''}`
      const detailed = summary.cardMode === 'detailed'
      const showCache = summary.showCacheSection !== false
      const showTrend = summary.showTrendSection !== false

      return h('div', { style: styles.card },
        // ── total + sync button ──
        h('div', { style: styles.row },
          h('span', { style: styles.total, title: fmtTooltip(summary.totalTokens).title },
            `${t('card.title')} · ${fmtTooltip(summary.totalTokens).compact}`),
          h('button', { style: styles.button, disabled: syncing, onClick: () => void sync() },
            syncing ? t('card.syncing') : t('card.sync')),
        ),
        // ── estimated cost + in/out ──
        h('div', { style: styles.meta },
          `${t('card.estimatedCost')}: $${Number(summary.estimatedCostUsd || 0).toFixed(4)}`),
        h('div', { style: styles.meta },
          h('span', { title: fmtTooltip(summary.totals && summary.totals.inputTokens).title },
            `输入 ${fmtTooltip(summary.totals && summary.totals.inputTokens).compact}`),
          ' · ',
          h('span', { title: fmtTooltip(summary.totals && summary.totals.outputTokens).title },
            `输出 ${fmtTooltip(summary.totals && summary.totals.outputTokens).compact}`)),
        // ── sync status ──
        h('div', { style: { ...styles.meta, color: lastSync && lastSync.ok === false ? 'var(--dsw-alias-danger, #d66)' : undefined } }, syncText),
        lastSync && lastSync.conflict
          ? h('div', { style: { ...styles.meta, color: '#c90' } }, `⚠ ${t('card.conflictHint', { strategy: lastSync.strategy || 'local-wins' })}`)
          : null,
        // ── expand / collapse toggle ──
        h('button', { style: styles.button, onClick: () => setExpanded(!expanded) },
          expanded ? t('card.collapseDetail') : t('card.expandDetail')),
        // ── details (only when expanded) ──
        expanded ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' } },
          // ── cache panel ──
          showCache ? h(CachePanel, { summary }) : null,
          // ── trend chart ──
          showTrend ? h(TrendChart, { perDay: summary.perDay }) : null,
          // ── per-model breakdown ──
          h(ModelPanel, { perModel: summary.perModel }),
          // ── sync history ──
          h(SyncHistory, { history: summary.syncHistory }),
          // ── export ──
          h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
            h('span', { style: styles.meta }, `${t('card.export')}:`),
            h('button', { style: styles.button, onClick: () => void doExport('csv') }, t('card.exportCsv')),
            h('button', { style: styles.button, onClick: () => void doExport('json') }, t('card.exportJson')),
            h('button', { style: styles.button, onClick: () => void loadBadge() }, t('card.badge')),
          ),
          // ── badge preview ──
          badge ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
            h('div', { style: styles.meta }, `${t('form.badgePreview')}: ${badge.value || ''}`),
            h('div', { style: { lineHeight: 0 }, dangerouslySetInnerHTML: { __html: badge.svg || '' } }),
            h('div', { style: { display: 'flex', gap: '6px' } },
              h('button', { style: styles.button, onClick: () => void doCopy(badge.markdown || '') }, t('card.copyMarkdown')),
              h('button', {
                style: styles.button,
                onClick: () => { downloadText('badge.svg', badge.svg || '', 'image/svg+xml;charset=utf-8'); setNotice(t('card.exported', { file: 'badge.svg' })) },
              }, t('card.downloadSvg')),
            ),
          ) : null,
          // ── inline notices / errors ──
          notice ? h('div', { style: styles.meta }, notice) : null,
          actionError ? h('div', { style: { ...styles.meta, color: 'var(--dsw-alias-danger, #d66)' } }, actionError) : null,
          error ? h('div', { style: { ...styles.meta, color: 'var(--dsw-alias-danger, #d66)' } }, msg(error)) : null,
        ) : null,
      )
    }

    function ConfigForm() {
      const t = useT()
      const [view, setView] = React.useState(null)
      const [form, setForm] = React.useState(null)
      const [status, setStatus] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [badge, setBadge] = React.useState(null)
      const [backfillResult, setBackfillResult] = React.useState(null)

      const load = React.useCallback(async () => {
        if (!namespace) return
        try {
          const response = await namespace.config()
          if (response && response.ok === true) {
            setView(response.value)
            const v = response.value
            const backupTargets = toListText(v.backupTargets, 'gist')
            setForm({
              gistToken: v.gistToken || '',
              gistId: v.gistId || '',
              gistFilename: v.gistFilename || 'dsh-token-usage.json',
              autoSync: v.autoSync !== false,
              syncIntervalMinutes: v.syncIntervalMinutes ?? 30,
              description: v.description || '',
              prices: typeof v.prices === 'string' && v.prices.trim()
                ? v.prices.trim()
                : (v.prices ? JSON.stringify(v.prices) : DEFAULT_PRICES),
              conflictStrategy: v.conflictStrategy || 'local-wins',
              maxRetries: v.maxRetries ?? 3,
              cardMode: v.cardMode || 'compact',
              showCacheSection: v.showCacheSection !== false,
              showTrendSection: v.showTrendSection !== false,
              backupTargets,
              webdavUrl: v.webdavUrl || '',
              webdavUsername: v.webdavUsername || '',
              webdavPassword: v.webdavPassword || '',
              s3Endpoint: v.s3Endpoint || '',
              s3Region: v.s3Region || 'us-east-1',
              s3Bucket: v.s3Bucket || '',
              s3AccessKeyId: v.s3AccessKeyId || '',
              s3SecretAccessKey: v.s3SecretAccessKey || '',
              s3Prefix: v.s3Prefix || '',
              betaBackfill: Boolean(v.betaBackfill),
              backfillPaths: toListText(v.backfillPaths, ''),
            })
          } else setStatus((response && response.error && response.error.message) || t('readFailed'))
        } catch (e) {
          setStatus(msg(e))
        }
      }, [t])

      React.useEffect(() => { void load() }, [load])

      /** The patch sent to the host; list fields stay canonical JSON strings. */
      const buildPatch = () => ({
        gistToken: form.gistToken || '',
        gistId: form.gistId || '',
        gistFilename: form.gistFilename || 'dsh-token-usage.json',
        autoSync: form.autoSync,
        syncIntervalMinutes: Math.max(1, Number(form.syncIntervalMinutes) || 30),
        description: form.description || '',
        prices: form.prices || DEFAULT_PRICES,
        conflictStrategy: form.conflictStrategy || 'local-wins',
        maxRetries: Math.max(0, Math.min(10, Number(form.maxRetries) || 0)),
        cardMode: form.cardMode === 'detailed' ? 'detailed' : 'compact',
        showCacheSection: form.showCacheSection !== false,
        showTrendSection: form.showTrendSection !== false,
        backupTargets: listToConfig(form.backupTargets),
        webdavUrl: form.webdavUrl || '',
        webdavUsername: form.webdavUsername || '',
        webdavPassword: form.webdavPassword || '',
        s3Endpoint: form.s3Endpoint || '',
        s3Region: form.s3Region || 'us-east-1',
        s3Bucket: form.s3Bucket || '',
        s3AccessKeyId: form.s3AccessKeyId || '',
        s3SecretAccessKey: form.s3SecretAccessKey || '',
        s3Prefix: form.s3Prefix || '',
        betaBackfill: Boolean(form.betaBackfill),
        backfillPaths: listToConfig(form.backfillPaths),
      })

      /** Persist the form (when it can be saved) before acting on it. */
      const persistForm = async () => {
        if (!namespace || !form) return true
        const prices = String(form.prices || '').trim()
        if (prices) {
          try {
            const parsed = JSON.parse(prices)
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
          } catch {
            setStatus(t('form.invalidPrices'))
            return false
          }
        }
        const response = await namespace.setConfig(buildPatch())
        if (response && response.ok === true) {
          // Re-read so escaped legacy values settle into their canonical form.
          void load()
          return true
        }
        setStatus((response && response.error && response.error.message) || t('saveFailed'))
        return false
      }

      const save = async () => {
        if (!namespace || !form) return
        setBusy(true)
        setStatus(null)
        try {
          if (await persistForm()) setStatus(t('saved'))
        } catch (e) {
          setStatus(msg(e))
        } finally {
          setBusy(false)
        }
      }

      const syncNow = async () => {
        if (!namespace) return
        setBusy(true)
        setStatus(null)
        try {
          // Unsaved edits (a freshly pasted token, a new target list) apply first.
          if (!(await persistForm())) return
          const response = await namespace.syncNow()
          if (response && response.ok === true) {
            const value = response.value || {}
            const gist = (value.results || []).find((r) => r.target === 'gist')
            if (gist && (gist.url || gist.gistId)) {
              setStatus(`${t('syncedTo', { id: gist.gistId || '' })}${gist.url ? ` · ${gist.url}` : ''}`)
            } else {
              const targets = (value.results || []).map((r) => r.target).filter(Boolean)
              setStatus(targets.length > 0 ? `${targets.join(', ')} · ${t('saved')}` : t('syncFailed'))
            }
          } else setStatus((response && response.error && response.error.message) || t('syncFailed'))
        } catch (e) {
          setStatus(msg(e))
        } finally {
          setBusy(false)
        }
      }

      const runBackfill = async () => {
        if (!namespace) return
        setBusy(true)
        setBackfillResult(null)
        try {
          const response = await namespace.backfill()
          if (response && response.ok === true) {
            const value = response.value || {}
            if (value.ok === false) setBackfillResult({ error: value.error || t('form.backfillError', { message: '' }) })
            else setBackfillResult({
              text: t('form.backfillResults', {
                imported: value.imported || 0,
                scanned: value.filesScanned || 0,
                skipped: value.filesSkipped || 0,
              }),
            })
          } else setBackfillResult({ error: (response && response.error && response.error.message) || t('syncFailed') })
        } catch (e) {
          setBackfillResult({ error: t('form.backfillError', { message: msg(e) }) })
        } finally {
          setBusy(false)
        }
      }

      const doExport = async (format) => {
        setStatus(null)
        try {
          if (!namespace) return
          const response = await namespace.exportData(format)
          if (!(response && response.ok === true)) throw new Error(msg((response && response.error) || 'export failed'))
          const value = response.value || {}
          const file = format === 'csv' ? 'dsh-token-usage.csv' : 'dsh-token-usage.json'
          downloadText(file, value.data || '', value.mime)
          setStatus(t('card.exported', { file }))
        } catch (e) {
          setStatus(msg(e))
        }
      }

      const loadBadge = async () => {
        setStatus(null)
        try {
          if (!namespace) return
          const response = await namespace.badge()
          if (!(response && response.ok === true)) throw new Error(msg((response && response.error) || 'badge failed'))
          const value = response.value || {}
          setBadge(value)
          setStatus(t('form.badgePreview'))
        } catch (e) {
          setStatus(msg(e))
        }
      }

      const doCopy = async (text) => {
        setStatus(null)
        try {
          await copyText(text)
          setStatus(t('form.copyOk'))
        } catch (e) {
          setStatus(t('form.copyFailed'))
        }
      }

      if (!form) {
        return h('div', { style: { padding: '12px 16px', fontSize: '13px' } },
          status ? t('form.loadError', { message: status }) : t('form.loading'))
      }

      const field = (label, control, hint) => h('label', { style: styles.field },
        h('span', null, label),
        control,
        hint ? h('span', { style: { fontSize: '10px', opacity: 0.6 } }, hint) : null,
      )

      const input = (value, onChange, props) => h('input', {
        type: 'text', value, onChange: (e) => onChange(e.target.value), style: styles.input, ...props,
      })

      const select = (value, onChange, options) => h('select', {
        value,
        onChange: (e) => onChange(e.target.value),
        style: { ...styles.input, appearance: 'auto' },
      }, options.map(([val, label]) => h('option', { key: val, value: val }, label)))

      const checkbox = (label, checked, onChange, hint) => h('label', {
        style: { display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px' },
      },
        h('input', { type: 'checkbox', checked, onChange: (e) => onChange(e.target.checked), style: { marginTop: '2px' } }),
        h('span', null, label, hint ? h('span', { style: { display: 'block', fontSize: '10px', opacity: 0.6 } }, hint) : null),
      )

      const section = (title, children) => h('div', {
        style: {
          display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px',
          borderTop: '1px solid var(--dsw-alias-border, #8884)',
        },
      }, h('div', { style: { fontSize: '12px', fontWeight: 600 } }, title), children)

      return h('div', { style: { padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '520px' } },
        h('div', { style: { fontSize: '13px', fontWeight: 600 } }, t('form.title')),

        // ── gist / basic ──
        field(t('form.token'), input(form.gistToken, (v) => setForm({ ...form, gistToken: v }), { type: 'password', placeholder: 'ghp_… / gho_…' })),
        field(t('form.gistId'), input(form.gistId, (v) => setForm({ ...form, gistId: v }), { placeholder: t('form.gistIdPlaceholder') })),
        field(t('form.filename'), input(form.gistFilename, (v) => setForm({ ...form, gistFilename: v }))),
        field(t('form.description'), input(form.description, (v) => setForm({ ...form, description: v }))),
        field(t('form.interval'), input(String(form.syncIntervalMinutes), (v) => setForm({ ...form, syncIntervalMinutes: v }), { inputMode: 'numeric' })),
        checkbox(t('form.autoSync'), form.autoSync, (v) => setForm({ ...form, autoSync: v })),

        // ── card appearance ──
        section(t('form.cardMode'),
          field(t('form.cardMode'), select(form.cardMode, (v) => setForm({ ...form, cardMode: v }), [
            ['compact', t('form.cardMode.compact')],
            ['detailed', t('form.cardMode.detailed')],
          ])),
          checkbox(t('form.showCacheSection'), form.showCacheSection, (v) => setForm({ ...form, showCacheSection: v })),
          checkbox(t('form.showTrendSection'), form.showTrendSection, (v) => setForm({ ...form, showTrendSection: v })),
        ),

        // ── pricing ──
        section(t('form.prices'),
          h('label', { style: styles.field },
            h('span', null, t('form.prices')),
            h('textarea', {
              value: form.prices,
              onChange: (e) => setForm({ ...form, prices: e.target.value }),
              rows: 5,
              spellCheck: false,
              style: { ...styles.input, fontFamily: 'ui-monospace, monospace', resize: 'vertical' },
            }),
          ),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', {
              style: styles.button,
              onClick: () => setForm({ ...form, prices: DEFAULT_PRICES }),
            }, t('form.pricesReset')),
          ),
        ),

        // ── sync reliability ──
        section(t('form.conflictStrategy'),
          field(t('form.conflictStrategy'), select(form.conflictStrategy, (v) => setForm({ ...form, conflictStrategy: v }), [
            ['local-wins', t('form.conflictStrategy.local-wins')],
            ['remote-wins', t('form.conflictStrategy.remote-wins')],
            ['merge', t('form.conflictStrategy.merge')],
          ])),
          field(t('form.maxRetries'), input(String(form.maxRetries), (v) => setForm({ ...form, maxRetries: v }), { inputMode: 'numeric', min: 0, max: 10 })),
          field(t('form.backupTargets'), input(form.backupTargets, (v) => setForm({ ...form, backupTargets: v }), {
            placeholder: 'gist,webdav,s3',
          }), `${t('form.backupTargets.gist')} · ${t('form.backupTargets.webdav')} · ${t('form.backupTargets.s3')}`),
        ),

        // ── webdav ──
        section(t('form.backupTargets.webdav'),
          field(t('form.webdavUrl'), input(form.webdavUrl, (v) => setForm({ ...form, webdavUrl: v }), { placeholder: 'https://dav.example.com/usage.json' })),
          field(t('form.webdavUsername'), input(form.webdavUsername, (v) => setForm({ ...form, webdavUsername: v }))),
          field(t('form.webdavPassword'), input(form.webdavPassword, (v) => setForm({ ...form, webdavPassword: v }), { type: 'password' })),
        ),

        // ── s3 ──
        section(t('form.backupTargets.s3'),
          field(t('form.s3Endpoint'), input(form.s3Endpoint, (v) => setForm({ ...form, s3Endpoint: v }), { placeholder: 'https://s3.amazonaws.com' })),
          field(t('form.s3Region'), input(form.s3Region, (v) => setForm({ ...form, s3Region: v }))),
          field(t('form.s3Bucket'), input(form.s3Bucket, (v) => setForm({ ...form, s3Bucket: v }))),
          field(t('form.s3AccessKeyId'), input(form.s3AccessKeyId, (v) => setForm({ ...form, s3AccessKeyId: v }))),
          field(t('form.s3SecretAccessKey'), input(form.s3SecretAccessKey, (v) => setForm({ ...form, s3SecretAccessKey: v }), { type: 'password' })),
          field(t('form.s3Prefix'), input(form.s3Prefix, (v) => setForm({ ...form, s3Prefix: v }))),
        ),

        // ── beta backfill ──
        section(t('form.betaBackfill'),
          checkbox(t('form.betaBackfill'), form.betaBackfill, (v) => setForm({ ...form, betaBackfill: v }), t('form.betaBackfillHint')),
          field(t('form.backfillPaths'), input(form.backfillPaths, (v) => setForm({ ...form, backfillPaths: v }), { placeholder: 'C:\\Users\\me\\.dsh\\sessions' }), t('form.backfillPathsHint')),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', { style: styles.button, disabled: busy, onClick: () => void runBackfill() }, t('form.backfillNow')),
          ),
          backfillResult && backfillResult.text
            ? h('div', { style: { fontSize: '11px', opacity: 0.8 } }, backfillResult.text)
            : null,
          backfillResult && backfillResult.error
            ? h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-danger, #d66)' } }, backfillResult.error)
            : null,
        ),

        // ── export / badge ──
        section(t('card.export'),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('button', { style: styles.button, disabled: busy, onClick: () => void doExport('csv') }, t('form.exportCsv')),
            h('button', { style: styles.button, disabled: busy, onClick: () => void doExport('json') }, t('form.exportJson')),
            h('button', { style: styles.button, disabled: busy, onClick: () => void loadBadge() }, t('form.badgePreview')),
          ),
          badge ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
            h('div', { style: { lineHeight: 0 }, dangerouslySetInnerHTML: { __html: badge.svg || '' } }),
            h('div', { style: { display: 'flex', gap: '8px' } },
              h('button', { style: styles.button, onClick: () => void doCopy(badge.markdown || '') }, t('form.copyMarkdown')),
              h('button', {
                style: styles.button,
                onClick: () => { downloadText('badge.svg', badge.svg || '', 'image/svg+xml;charset=utf-8'); setStatus(t('card.exported', { file: 'badge.svg' })) },
              }, t('form.downloadSvg')),
            ),
          ) : null,
        ),

        // ── actions ──
        h('div', { style: { display: 'flex', gap: '8px' } },
          h('button', { style: styles.button, disabled: busy, onClick: () => void save() }, busy ? '…' : t('form.save')),
          h('button', { style: styles.button, disabled: busy, onClick: () => void syncNow() }, t('form.syncNow')),
        ),
        status ? h('div', { style: { fontSize: '12px', opacity: 0.8 } }, status) : null,
        h('div', { style: { fontSize: '11px', opacity: 0.6 } }, t('form.note')),
      )
    }

    function apply(ctx) {
      const face = () => ({ refresh: () => { /* card self-refreshes */ } })

      // Localize UI copy through the Client locale service. Registering the
      // dictionary is optional: without the service, `t` keeps the English
      // fallback above.
      ctx.inject(['locale'], (localeCtx) => {
        const locale = localeCtx.locale
        if (!locale || typeof locale.register !== 'function') return
        localeCtx.effect(() => locale.register(NS, { zh: DICT.zh, en: DICT.en }), `${PACKAGE}: dictionary`)
        t = locale.bind(NS)
        localeCtx.effect(() => {
          const unsubscribe = locale.subscribe(notifyLocale)
          return () => unsubscribe()
        }, `${PACKAGE}: locale subscription`)
        notifyLocale()
      })

      ctx.effect(() => {
        let cancelled = false
        let unmount
        ctx.remote
          .$mount(CONTRIBUTION)
          .then((dispose) => {
            if (cancelled) {
              dispose()
              return
            }
            unmount = dispose
            ctx.inject([`remote.${REMOTE_NAMESPACE}`], (namespaceCtx) => {
              namespace = namespaceCtx.remote[REMOTE_NAMESPACE]
              namespaceCtx.effect(() => () => { namespace = undefined }, `${PACKAGE}: namespace`)
            })
          })
          .catch((error) => {
            console.error(`[${PACKAGE}] could not mount remote:`, error)
          })
        return () => {
          cancelled = true
          if (unmount) unmount()
        }
      }, `${PACKAGE}: remote`)

      // Plugin's own config page (Plugins manager).
      ctx.slots.inject('plugins.bundle.config', () =>
        ctx.slots.register({ name: 'plugins.bundle.config', key: PACKAGE }, ConfigForm),
      )

      // Sidebar footer card.
      // Register directly through ctx.slots (same pattern as the built-in
      // cordis-panel): wrapping in ctx.inject(['layout']) never fires when the
      // 'layout' service is absent, which silently dropped the card.
      ctx.slots.inject('sidebar.footer.action', () =>
        ctx.slots.register({ name: 'sidebar.footer.action', id: CARD_ID, order: 5, inject: face }, SummaryCard),
      )
    }

    return {
      inject: ['slots', 'remote'],
      apply,
    }
  },
})

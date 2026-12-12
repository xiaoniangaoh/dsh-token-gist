# Token Usage Statistics

[中文](README.md)

A DeepSeek Harness (DSH) plugin that keeps a **cumulative token usage total** and syncs it to a **GitHub gist**. The total lives in its own file and is folded from newly committed session events, so it is **not** derived from session logs — deleting, archiving, or compacting a conversation never reduces the total.

## What it does

- **Cumulative totals** across every conversation (including subagents), counted from provider-reported usage: input, output, cache-read, and cache-write tokens.
- **Survives conversation deletion** — the running total is independent of the session log. Only *new* model attempts are added, so a restored session is never double-counted.
- **Per-model cost estimation** — configurable prices per model (USD per 1M tokens); an estimated total cost is shown on the card and in `/token-usage`.
- **Cache savings visualization** — cache hit rate and USD saved by cache reads versus paying full input price.
- **Trend chart** — per-day token trend rendered as pure SVG on the sidebar card (no chart library).
- **Gist backup** — the total (plus per-day and per-model breakdowns) is pushed to a private GitHub gist. Auto-sync on an interval and one-click manual sync.
- **Sync reliability** — conflict strategies (`local-wins` / `remote-wins` / `merge`), exponential-backoff retries (`maxRetries`), sync history UI, and optional extra targets: WebDAV (PUT + Basic auth) and S3-compatible storage (minimal SigV4).
- **Multi-device pull** — with `merge` or `remote-wins` the plugin adopts the gist history back into the local state, so several machines sharing one gist all show the union of their usage instead of overwriting each other.
- **Sidebar card** — compact / detailed mode with per-section toggles.
- **Data export** — CSV or JSON via `/token-usage export` and a download button on the card.
- **Badge / card sharing** — shields-style SVG badge plus Markdown snippet for READMEs.
- **Beta backfill (optional)** — import historical usage from local session logs, gated behind a `betaBackfill` switch with per-session `seq` dedup to avoid double counting.
- **Slash command** — `/token-usage` prints the totals; `/token-usage sync` pushes to gist immediately; `/token-usage export csv|json` exports; `/token-usage badge` prints the badge Markdown; `/token-usage backfill` runs the optional backfill.
- **Local persistence** — state is written atomically to `$DSH_HOME/dsh-token-gist/state.json`.

## Install

From a local directory (this checkout):

```
plugin_manager  action: install_bundle  target: <absolute path to this directory>
```

## Configure

Configure in **Settings → Plugins** (the plugin's own page), or edit `cordis.patch.yml`:

| Field | Default | Meaning |
|---|---|---|
| `gistToken` | — | GitHub personal access token with **gist** write scope. A fine-grained PAT limited to "Gists → read and write" is recommended. |
| `gistId` | — | Existing gist id to update. Empty = create a new gist on the first sync. |
| `gistFilename` | `dsh-token-usage.json` | Filename inside the gist. |
| `autoSync` | `true` | Sync to gist automatically on an interval. |
| `syncIntervalMinutes` | `30` | Auto-sync interval (1–1440). |
| `description` | `DSH token usage total` | Gist description. |
| `prices` | `{"default":{...}}` | Per-model prices as JSON, keyed by `"provider/model"` plus a `"default"` key (USD per 1M tokens: `inputUsdPerM`, `outputUsdPerM`, `cacheReadUsdPerM`, `cacheWriteUsdPerM`). |
| `conflictStrategy` | `local-wins` | Sync conflict resolution: `local-wins` (local state overwrites the gist), `remote-wins` (take the newer side; falls back to local when local is newer), or `merge` (union per-day and per-model buckets by max, so devices never overwrite each other; the merged history is also adopted locally). Use `local-wins` if the gist must be a mirror of this machine only. |
| `maxRetries` | `3` | Max auto-sync retry attempts on failure (0 disables retry). |
| `cardMode` | `compact` | Sidebar card mode: `compact` or `detailed`. |
| `showCacheSection` | `true` | Show the cache-savings panel on the card. |
| `showTrendSection` | `true` | Show the trend chart panel on the card. |
| `backupTargets` | `["gist"]` | Backup targets as JSON array: `gist`, `webdav`, `s3`. |
| `betaBackfill` | `false` | **Beta:** enable importing historical usage from local session logs. |
| `backfillPaths` | `[]` | **Beta:** extra session-log root directories to scan, comma separated. |
| `webdavUrl` / `webdavUsername` / `webdavPassword` | — | WebDAV base URL and Basic-auth credentials (when `backupTargets` includes `webdav`). |
| `s3Endpoint` / `s3Region` / `s3Bucket` / `s3AccessKeyId` / `s3SecretAccessKey` / `s3Prefix` | — | S3-compatible target (when `backupTargets` includes `s3`). SigV4 is signed locally with `node:crypto`. |

You can also set the token through the environment variable `DSH_TOKEN_GIST_TOKEN`.

## Slash commands

- `/token-usage` — print totals, estimated cost, cache savings, and last sync status.
- `/token-usage sync` — push to gist immediately (plus any enabled WebDAV/S3 targets).
- `/token-usage export csv\|json` — generate and print a CSV/JSON export (also downloadable from the card).
- `/token-usage badge` — print the shareable badge Markdown.
- `/token-usage backfill` — run the optional beta backfill from session logs (requires `betaBackfill`).

## Notes and limits

- Counting starts when the plugin is installed. Token usage from *before* installation is not back-filled (session history is not replayed into the counter).
- The total uses provider-reported usage. When a provider reports none, that attempt contributes zero (matching DSH's own token-meter).
- The gist stores totals and per-day / per-model breakdowns only — it never uploads conversation content.
- The token is stored in your local profile config. Use a narrowly-scoped, revocable token.
- Backup targets other than gist (WebDAV / S3) require you to supply their credentials in the plugin config.
- Per-model cost is an estimate based on your configured price table; actual billing is determined by the provider.

## License

MIT

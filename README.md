# token用量统计

一个 DeepSeek Harness (DSH) 插件，用于维护**累计 Token 用量总计**，并将其备份到 **GitHub gist**。总计保存在独立文件中，从新提交的会话事件中累加，因此**不是**从会话日志派生的——删除、归档或压缩对话都不会减少总计。

[English](README_en.md)

## 它能做什么

- **累计总计** —— 统计每一场对话（包括子代理）的用量，按提供商报告的用量计算：输入、输出、缓存读取、缓存写入 Token。
- **删除对话后仍保留** —— 运行总计与会话日志独立。只有*新的*模型尝试会被累加，因此恢复的会话不会被重复计算。
- **按模型估算费用** —— 可配置每个模型的单价（每 1M Token 美元），卡片上和 `/token-usage` 中显示估算总费用。
- **缓存节约可视化** —— 显示缓存命中率和缓存读取相较于按输入价付费节省的美元金额。
- **趋势图表** —— 侧边栏卡片上的纯 SVG 按天用量折线图（无需图表库）。
- **Gist 云备份** —— 总计（含按天/按模型明细）推送到私有 GitHub gist。支持按间隔自动同步，也支持一键手动同步。
- **同步可靠性** —— 冲突策略（`local-wins` / `remote-wins` / `merge`）、指数退避重试（`maxRetries`）、同步历史 UI，以及可选的额外备份目标：WebDAV（PUT + 基础认证）和 S3 兼容存储（本地用 `node:crypto` 做最小 SigV4 签名）。
- **更灵活的侧边栏卡片** —— compact / detailed 模式，并可单独开关缓存面板与趋势图面板。
- **数据导出** —— CSV 或 JSON，通过 `/token-usage export` 生成，卡片上也提供下载。
- **徽章/卡片分享** —— shields 风格 SVG 徽章，配附可粘贴到 README 的 Markdown 片段。
- **可选 beta 历史数据回填** —— 从本地会话日志导入历史用量，由 `betaBackfill` 开关控制；按 `sessionId` + `seq` 去重，避免重复计数。
- **斜杠命令** —— `/token-usage` 打印总计；`/token-usage sync` 立即推送到 gist；`/token-usage export csv\|json` 导出；`/token-usage badge` 打印徽章 Markdown；`/token-usage backfill` 执行可选的 beta 回填。
- **本地持久化** —— 状态以原子方式写入 `$DSH_HOME/dsh-token-gist/state.json`。

## 安装

从本地目录（此检出）：

```
plugin_manager  action: install_bundle  target: <此目录的绝对路径>
```

## 配置

在 **Settings → Plugins**（插件的专属页面）中配置，或编辑 `cordis.patch.yml`：

| 字段 | 默认 | 含义 |
|---|---|---|
| `gistToken` | — | 带 **gist** 写入权限的 GitHub 个人访问令牌（PAT）。建议使用仅限 “Gists → 读写” 的细粒度 PAT，可随时撤销。 |
| `gistId` | — | 要更新的现有 gist id。为空则首次同步时自动新建 gist。 |
| `gistFilename` | `dsh-token-usage.json` | gist 内的文件名。 |
| `autoSync` | `true` | 按间隔自动同步到 gist。 |
| `syncIntervalMinutes` | `30` | 自动同步间隔（1–1440 分钟）。 |
| `description` | `DSH token usage total` | gist 描述。 |
| `prices` | `{"default":{...}}` | 每模型单价，JSON 字符串，以 `"provider/model"` 为 key，再加一个 `"default"` key（每 1M Token 美元：`inputUsdPerM`、`outputUsdPerM`、`cacheReadUsdPerM`、`cacheWriteUsdPerM`）。 |
| `conflictStrategy` | `local-wins` | 同步冲突解决策略：`local-wins`、`remote-wins` 或 `merge`（按天求和）。 |
| `maxRetries` | `3` | 自动同步失败时的最大重试次数（0 表示禁用重试）。 |
| `cardMode` | `compact` | 侧边栏卡片模式：`compact` 或 `detailed`。 |
| `showCacheSection` | `true` | 卡片上显示缓存节约面板。 |
| `showTrendSection` | `true` | 卡片上显示趋势图表面板。 |
| `backupTargets` | `["gist"]` | 备份目标，JSON 数组：`gist`、`webdav`、`s3`。 |
| `betaBackfill` | `false` | **Beta：** 是否启用从本地会话日志导入历史用量。 |
| `backfillPaths` | `[]` | **Beta：** 额外要扫描的会话日志根目录，逗号分隔。 |
| `webdavUrl` / `webdavUsername` / `webdavPassword` | — | WebDAV 基础 URL 与基础认证凭据（当 `backupTargets` 包含 `webdav` 时使用）。 |
| `s3Endpoint` / `s3Region` / `s3Bucket` / `s3AccessKeyId` / `s3SecretAccessKey` / `s3Prefix` | — | S3 兼容目标（当 `backupTargets` 包含 `s3` 时使用）。SigV4 签名在本地用 `node:crypto` 完成。 |

也可通过环境变量 `DSH_TOKEN_GIST_TOKEN` 设置令牌。

## 斜杠命令

- `/token-usage` —— 打印总计、估算费用、缓存节约和上次同步状态。
- `/token-usage sync` —— 立即推送到 gist（以及启用的 WebDAV/S3 目标）。
- `/token-usage export csv\|json` —— 生成并打印 CSV/JSON 导出（卡片上也可下载）。
- `/token-usage badge` —— 打印可分享的徽章 Markdown。
- `/token-usage backfill` —— 执行可选的 beta 会话日志回填（需要先开启 `betaBackfill`）。

## 注意和限制

- 计数从插件安装时开始。安装前的用量不会被回填（不会重放会话历史到计数器）。
- 总计使用提供商报告的用量。当提供商不报告用量时，该尝试贡献为零（与 DSH 自身的 token-meter 一致）。
- gist 仅存储总计和按天 / 按模型明细——从不上传对话内容。
- 令牌存储在你的本地 profile 配置中。请使用权限窄且可撤销的令牌。
- 除 gist 之外的备份目标（WebDAV / S3）需要你在插件配置中提供凭据。
- 按模型费用是基于你配置的单价表得出的估算；实际账单以提供商为准。

## 许可证

MIT

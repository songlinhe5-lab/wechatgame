# Unified Cloud Gateway Template (`cloud/gateway`)

Pure TypeScript single-gateway backend sharing one RPC router (`src/router.ts`) across:
- **WeChat CloudBase** (`src/wechat-entry.ts` + `src/stores/wechat-clouddb-store.ts`) — deploy as a single Cloud Function named `game-gateway` (saves cold starts & 200k/month quota)
- **Douyin CloudRun** (`src/adapters/douyin-container.ts`) — expose `/rpc/:action` inside a managed Douyin container reading `X-TT-OPENID`
- **Private Node HTTP** (`src/adapters/node-http.ts`) — self-hosted server issuing Bearer/JWT tokens via `/rpc/session`

## Supported Actions
- `session`: authenticate caller (`wx:OPENID` / `tt:OPENID` / JWT), return `{ uid, channel, token?, serverTimeMs, isGuest }`
- `time`: return `{ serverTimeMs }` for anti-tamper stamina/daily-cap clock calibration
- `doc.load`: load `{ data, updatedAt, revision }` by `{ collection, key }`
- `doc.erase` (`WXG-T-1366` 方案 B, authenticated + env flag gate): 受控擦除单文档 `{ collection, key }`（仅 `player_progress` / `player_meta` 白名单；幂等返回 `{ erased }`）——缺省关闭（返回 `FORBIDDEN`），云函数控制台配置 `GATEWAY_ALLOW_DOC_ERASE=1` 临时开启
- `doc.save`: CAS save by `{ collection, key, data, expectedRevision? }` — UTF-8 payload > 64 KB rejected with `PAYLOAD_TOO_LARGE` (`WXG-T-1267`)；`[WXG-T-1366]` 方案 C 生产默认开进度单调性硬校验：`player_progress` 文档「有进度 → 无进度」覆写返回 `PROGRESS_REGRESSION`（`doc.batchSave` 命中即整批拒绝零半写入）；`GATEWAY_PROGRESS_GUARD=0` 仅限非生产显式关闭
- `boot.sync` (`WXG-T-1267` WCA-04, authenticated): cold-boot five-in-one aggregate — one call returns `session` + `serverTimeMs` + batched `docs` (≤ 8 specs, keyed `` `${collection}::${key}` ``) + `config`/`announcements` via the container warm cache with `stableJsonHash` fingerprints; client-supplied `configHash`/`announcementsHash` matching the server ⇒ `configNotModified`/`announcementsNotModified: true` and the payload field is omitted (zero repeat downlink)
- `doc.batchSave` (`WXG-T-1267` WCA-05, authenticated): batch dual-doc commit `{ items: [{ collection, key, data, expectedRevision? }] }` (1..8 items) — whole-batch 64 KB pre-check (any oversized item ⇒ `PAYLOAD_TOO_LARGE`, zero partial writes), per-item CAS results returned in original order `{ results: [{ collection, key, ok, revision?, conflict?, serverDoc?, error? }] }`
- `config.get` / `announcements.list`: served through `extensions.warmCache` (`GatewayWarmCache`, TTL 120 s, max 64 entries, in-flight dedup) when injected; `wechat-entry.ts::buildRuntimeMain()` creates the container-level singleton reused across warm starts
- `ledger.commit`: idempotent economy mutation `{ idempotencyKey, deltaCoins?, deltaStamina?, unlockSkinId?, unlockBeadStyleId? }`
- `wechat.msgSecCheck` (`WXG-T-1264`, WeChat channel only): content moderation `{ content (1..2500 chars), scene? (1..4, default 2) }` routed through the injected `WechatMsgSecChecker` (`wechat-entry.ts::createWxSdkMsgSecChecker` → `wx-server-sdk` `openapi.security.msgSecCheck` v2, fail-closed); returns `{ pass, suggest?, label? }`

## Client Configuration (`PlatformConfig.backend`)

```ts
// 1. WeChat CloudBase (single gateway cloud function)
detectPlatform({ backend: { mode: 'wechat-cloud', envId: 'prod-xxx', gatewayFunction: 'game-gateway' } });

// 2. Douyin Cloud Container
detectPlatform({ backend: { mode: 'douyin-cloud', envId: 'env-xxx', serviceId: 'svc-xxx' } });

// 3. Private Node HTTP + JWT (works on WeChat / Douyin / Web / Node)
detectPlatform({ backend: { mode: 'http', endpoint: 'https://api.example.com' } });
```

## WeChat Cloud Function packaging (`WXG-T-1202`)

```bash
# 打 CJS 单文件 → dist/cloud-gateway/game-gateway/{index.js,package.json}（dist/ 不入仓）
node tools/scripts/build-cloud-gateway.mjs
# 自检（构建成功 + 产物非空 + 导出 main）
node tools/scripts/build-cloud-gateway.mjs --check
# 构建 + 生成开发者工具部署壳工程 temp/wx-cloud-deploy/（appid 读本机 .env.local，⛔ 不入仓）
node tools/scripts/build-cloud-gateway.mjs --stage
```

部署（待正式云环境 `envId`，⛔ 真机/云端验证前不得宣称已上线）：
0. 本机配置初始化：`cp cloud/gateway/wechat/env.local.example .env.local` 后填入真实值（模板零敏感可入库；⛔ 测试号 AppID 严禁用于发布，真实凭证严禁写回模板或任何入库文件）；
1. 按 `wechat/collections-schema.json` 在云开发控制台建 5 个集合（`saves`/`meta`/`config`/`announcements`/`ledger`）并套用权限规则模板；
2. 上传 `dist/cloud-gateway/game-gateway/` 为云函数 `game-gateway`（运行时 Node 16，`wx-server-sdk` 由云端安装）；
   壳工程一键再生：`node tools/scripts/build-cloud-gateway.mjs --stage`（开发者工具导入 `temp/wx-cloud-deploy/` 即可右键部署）；
   ⚠ **2026-12-13 实测坑（WXG-T-1264）**：`cli cloud functions deploy` 不带 `-r` 只传代码不装依赖，云端调用即
   `Cannot find module 'wx-server-sdk'`（控制台表现为「运行中」不返回）；带 `-r`（`--names`/`--paths` 均试过）报服务端
   `cloudfunction path not found`；本地 `npm i` 后整包上传又超包限（node_modules ≈80MB）。
   **唯一可靠通道 = 微信开发者工具 GUI：右键 `cloudfunctions/game-gateway` →「上传并部署：云端安装依赖（不上传 node_modules）」**。
3. 客户端 `backend.envId` 经构建期注入（`tools/scripts/build-cocos.mjs` 读 `.env.local`，⛔ 仓内零真实值）。

### 云函数控制台环境变量（`[WXG-T-1366]`）

- `GATEWAY_ALLOW_DOC_ERASE=1`：临时开启 `doc.erase`（缺省关；清档 debug 腿优先走它，用完即删变量，多一次云函数配置变更）。
- `GATEWAY_PROGRESS_GUARD=0`：仅非生产环境显式关闭进度单调性硬校验（生产缺省开启，防「有进度 → 无进度」误清覆写）。
- 生产清档链路：先配 `GATEWAY_ALLOW_DOC_ERASE=1` → 真机 `await __resetSave()` 擦除云档 → 删变量，避免残留。

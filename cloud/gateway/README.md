# Unified Cloud Gateway Template (`cloud/gateway`)

Pure TypeScript single-gateway backend sharing one RPC router (`src/router.ts`) across:
- **WeChat CloudBase** (`src/adapters/wechat-cloudfunction.ts`) — deploy as a single Cloud Function named `game-gateway` (saves cold starts & 200k/month quota)
- **Douyin CloudRun** (`src/adapters/douyin-container.ts`) — expose `/rpc/:action` inside a managed Douyin container reading `X-TT-OPENID`
- **Private Node HTTP** (`src/adapters/node-http.ts`) — self-hosted server issuing Bearer/JWT tokens via `/rpc/session`

## Supported Actions
- `session`: authenticate caller (`wx:OPENID` / `tt:OPENID` / JWT), return `{ uid, channel, token?, serverTimeMs, isGuest }`
- `time`: return `{ serverTimeMs }` for anti-tamper stamina/daily-cap clock calibration
- `doc.load`: load `{ data, updatedAt, revision }` by `{ collection, key }`
- `doc.save`: CAS save by `{ collection, key, data, expectedRevision? }`
- `config.get`: return live remote config object
- `announcements.list`: return active announcements array
- `ledger.commit`: idempotent economy mutation `{ idempotencyKey, deltaCoins?, deltaStamina?, unlockSkinId?, unlockBeadStyleId? }`

## Client Configuration (`PlatformConfig.backend`)

```ts
// 1. WeChat CloudBase (single gateway cloud function)
detectPlatform({ backend: { mode: 'wechat-cloud', envId: 'prod-xxx', gatewayFunction: 'game-gateway' } });

// 2. Douyin Cloud Container
detectPlatform({ backend: { mode: 'douyin-cloud', envId: 'env-xxx', serviceId: 'svc-xxx' } });

// 3. Private Node HTTP + JWT (works on WeChat / Douyin / Web / Node)
detectPlatform({ backend: { mode: 'http', endpoint: 'https://api.example.com' } });
```

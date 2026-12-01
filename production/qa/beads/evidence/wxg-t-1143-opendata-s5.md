# WXG-T-1143 · S-5 开放数据域真实现（S-5a 已完成 / S-5b 未开工）

> **证据等级**：`[N]` = Node 单测；`[B]` = 构建产物；`[R]` = 真机。
> 本文件当前只含 **S-5a 的 [N] 证据**；S-5b 与全部 `[R]` 项**未执行**，一律标「未真机验证」（ADR-0035 §5.3）。

## 1. 要回答的问题

1. weapp 宿主能否通过 driver 层拿到真实的 `OpenDataProvider`（`postMessage` + `sharedCanvas`），而不再落到 Noop？
2. 一期总榜成绩是否只写 **1 个数字 KV**（`beads_settle_total`），避开 128 键 / 1KB 限制？
3. 能力集是否在宿主支持时出现 `'open-data-rank'`？
4. 官方单向通信的后果是否被如实建模（主域 `onMessage` 为空实现，不伪造回执）？

## 2. 可复现命令

```bash
PATH=/tmp/node-v22.18.0-darwin-x64/bin:/tmp/pnpm-shim:$PATH \
  pnpm --filter @wxgame/framework exec vitest run tests/platform/minigame-drivers.test.ts
PATH=/tmp/node-v22.18.0-darwin-x64/bin:/tmp/pnpm-shim:$PATH \
  pnpm --filter @wxgame/framework run typecheck
PATH=/tmp/node-v22.18.0-darwin-x64/bin:/tmp/pnpm-shim:$PATH \
  pnpm run check:contracts && pnpm run framework:sync:check
```

## 3. 结果（2026-12-01，commit `363d3486`）

| # | 断言 | 结果 |
|---|---|---|
| 1 | 假 `wx.getOpenDataContext()` ⇒ `social.openData` 为 weapp provider，`sharedCanvas` 原样暴露 | ✅ `[N]` |
| 2 | `send({type:'init'})` 透传到 `postMessage`；`destroy()` 后静默丢弃 | ✅ `[N]` |
| 3 | `onMessage` 不产生任何回调（官方无反向通道） | ✅ `[N]` |
| 4 | `submitRankScore('settle-total','',4200)` ⇒ `KVDataList=[{key:'beads_settle_total',value:'4200'}]` | ✅ `[N]` |
| 5 | 非 `settle-total`（如 `settle`）返回 `false` 且不写 KV | ✅ `[N]` |
| 6 | 宿主支持 `getOpenDataContext` ⇒ 能力集含 `'open-data-rank'` | ✅ `[N]` |
| 7 | framework 全量单测 | ✅ **690 通过** |
| 8 | `check:contracts` / `framework:sync:check` | ✅ 绿 |

## 4. 未执行（S-5b / 真机）

| # | 项 | 状态 |
|---|---|---|
| R1 | `wx.getSetting` / `authorize` 授权流与拒绝后的「去设置开启」 | ⏳ **未真机验证** |
| R2 | 好友行 `sharedCanvas` 纹理方向 / 清晰度 / 定时重贴 5 次 | ⏳ **未真机验证** |
| R3 | 空榜 / 好友未玩 / 版本不匹配子域文案 | ⏳ **未真机验证** |
| R4 | 自己行高亮（昵称 + 头像匹配） | ⏳ **未真机验证** |
| B1 | `build:cocos` 产物含 `opendata/index.js` 且 `game.json.openDataContext='opendata'` | ⏳ **未开工** |

## 5. 基线噪声（非本单引入）

- `check:arch` 存量 1 条 §3 颜色违规：`games/beads/src/view/meta-menu.ts:220`（`#FFE880`，源自 WXG-T-363）。
- `games/beads` 全量 vitest 存在存量失败（UI-02 金样本 / 色数落档 / S6 核算等），与本单文件无关。

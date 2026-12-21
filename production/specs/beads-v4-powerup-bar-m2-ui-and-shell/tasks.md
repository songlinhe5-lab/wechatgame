# Tasks — beads-v4-powerup-bar-m2-ui-and-shell (`WXG-T-1361`)

## 可直接粘贴给执行端的启动 Prompt（`wxgame-handoff-exec`）

```text
请以 wxgame-handoff-exec 模式执行交接包 WXG-T-1361（beads-v4-powerup-bar-m2-ui-and-shell · Wave 3-B）。
Base Commit: ca062ca8274c520a9256b50bc4a1d5b7c64dc246
交接三件套：
- production/specs/beads-v4-powerup-bar-m2-ui-and-shell/spec.md
- production/specs/beads-v4-powerup-bar-m2-ui-and-shell/tasks.md
- production/specs/beads-v4-powerup-bar-m2-ui-and-shell/checklist.md

硬约束：
1. 严格遵守 spec.md §3 硬白名单与 L1–L5 铁律；严禁手造 ui_powerup_hourglass.png.meta 或改动任何 .scene/.prefab/.meta（L1 / K-255）；严禁改动 systems-index.md、view/palette.ts、serve-harness.mjs、golden/seal 夹具及任何存量单测。
2. 严禁暂存或修改并发脏件：games/beads/package.json、production/plans/2026-12-21-beads-architecture-refactor-plan.md（K-045）。
3. 严格落实用户拍板 B1/B2/B3=A：
   - B1=A：ui_powerup_hourglass.png 拷入 cocos/assets/textures/ 并登记 beads-blit-carrier.ts（check:assets 95/95），Harness 经 /play-assets/ 直读正本，drawPowerupGlyph 补沙漏矢量兜底；
   - B2=A：HUD 点击 0 库存沙漏弹统一 100 豆购买确认窗（buyConfirmAdUsable 恒 false），保留 useHourglass() 既有 API 行为不动；
   - B3=A：BeadsShellOptions 新增 hourglassSlotEnabled?: boolean（默认 false），仅 BeadsBootstrap.ts 与 dev/harness/main.ts 显式传 true。
4. 门禁口径（K-243）：跑定向 Vitest、node tools/scripts/check-assets.mjs、pnpm run framework:sync、pnpm run verify、check-tasks 与 check-ide-links；若 check:cocos-mask 因主仓既有陈旧 build/wechatgame 产物 FAIL，严禁掩盖，如实记为 26/27 PASS。
5. 若 kb:sync 遇 0 新增误截断 knowledge/CHANGELOG.md，请 git checkout -- knowledge/CHANGELOG.md 还原。
6. 完成后提交（禁 --no-verify）并推送，回传工具调用清单，供 Antigravity 执行 wxgame-handoff-review 盲审。
```

---

## 原子任务拆解（按序执行）

- [x] **T1 — 色值 token 与 4 槽布局真源**：
  - 修改 `games/beads/src/config/wood-palette.ts`：在 `PLAY_PLAN_D_TOKENS` 新增 `celadonMist` / `celadonRim` / `celadonSand` / `celadonText`（温润青瓷 + 暖金细沙，严禁碰 `view/palette.ts`）；
  - 修改 `games/beads/src/config/tuning/powerup-layout.ts`：保留 3 槽常量不动，新增 `POWERUP_HOURGLASS_TEXTURE`、`ALL_POWERUP_TILE_TEXTURES`、`POWERUP_4_CARD_W = 148`、`POWERUP_4_CARD_GAP = 24`，扩签 `powerupCardRects(fourSlots = false)`。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/bead-render.test.ts tests/play-page.test.ts`

- [x] **T2 — 命中路由、快照库存投影与沙漏 HUD 购买确认（B2=A）**：
  - 修改 `hit-test.ts`（`hitPowerupCard(x, y, fourSlots = false)`）、`hud-router.ts`（`hourglassSlotEnabled` + `requestHourglassFromHud()`）、`control-map.ts`（`hourglassSlotEnabled` + `powerupBarVisible` 同源命中）；
  - 修改 `beads-game-types.ts`（`getPowerupInventory` / `hourglassSlotEnabled`）、`state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`（预分配 `powerupInventory` + `powerupInventoryMode`）；
  - 修改 `beads-game.ts`：读 `hourglassSlotEnabled`（默认 `false`）、**保留 `useHourglass()` 不动**、新增 `requestHourglassFromHud()`、扩签 `_pendingBuy: AllPowerupType | null`、`buyConfirmAdUsable` 与 `watchPowerupAd()` 对 `'hourglass'` 恒 `false`、`confirmPowerupBuy()` 补 `'hourglass'` 100 豆确认激活与埋点分支。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts`

- [x] **T3 — 4 槽道具栏 UI、库存角标、矢量兜底与 M2 暖木青瓷冻结态**：
  - 修改 `games/beads/src/view/play-page.ts`：
    - `drawPowerupBand` 支持禅意隐藏、4 槽 `148/24` 排布与图标等比内缩、库存角标读数、沙漏 0 库存红 `0`（无广告角标）/ 已用压低对比度、`drawPowerupGlyph` 第 4 型暖木沙漏矢量回退；
    - 移除死占位 `RIM_PRIORITY_M2_CELADON = false`，接入 `m2RimOn = snap.hourglassFreezeRemainingSec > 0` 居盘缘唯一优先级栈顶（`M2 > U1 > Lv4 Fever > Lv3 Burst`）；常规 `α 0.28` 不呼吸、解冻前 `≤2s` 轻闪 2 下、放大态绘三边青瓷框；顶栏闹钟叠淡青瓷静光 + 3 粒暖金细沙缓落并停晃；`reduceMotion` 静态退化；非冻结态 0 额外命令。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/play-page.test.ts`

- [x] **T4 — `WXG-T-1354` 图标双端上架与 `BeadsShell` / 入口总装（B1=A / B3=A）**：
  - 拷入 `games/beads/design/art/cocos-ready/ui_powerup_hourglass.png` → `games/beads/cocos/assets/textures/ui_powerup_hourglass.png`（⛔ 禁手造 `.meta`）；
  - 修改 `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（登记 `[ALL_POWERUP_TILE_TEXTURES.hourglass]: { path: 'ui_powerup_hourglass' }`）；
  - 修改 `games/beads/src/game/beads-shell.ts`（`BeadsShellOptions.hourglassSlotEnabled?: boolean` 默认 `false`；`true` 时注库存消费/读数/100 豆购买腿、启动与 `onMetaApplied` 幂等迁移、普通通关 L04/L09/L18/L27 首赠与 A03+ Boss 首通 Soft Cap）；
  - 修改 `games/beads/cocos/assets/scripts/BeadsBootstrap.ts` 与 `dev/harness/main.ts`（显式传 `hourglassSlotEnabled: true`，Harness `MENU_BITMAP_URLS` 注册 `/play-assets/ui_powerup_hourglass.png`）。
  - 验证：`node tools/scripts/check-assets.mjs`

- [x] **T5 — 专项测试 `games/beads/tests/powerup-bar-m2-ui-and-shell.test.ts`**：
  - 覆盖 `spec.md §5` 全部 8 个验收场景（4 槽几何与禅意隐藏、库存角标与矢量兜底、0 库存沙漏 100 豆确认弹窗与余额不足、M2 优先级压制 U1/Fever 与 D1 静态退化、图标双端登记、壳层 B3 开关/迁移/L04-09-18-27 首赠/A03+ Boss 首通不双发、双入口开启）。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-bar-m2-ui-and-shell.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerups.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/play-page.test.ts tests/beads-shell.test.ts tests/progressive-ui-and-shell.test.ts tests/bead-render.test.ts`

- [x] **T6 — 镜像同步与全量门禁收尾**：
  - 运行 `pnpm run framework:sync`、`node tools/scripts/sync-framework-to-cocos.mjs --check`、`node tools/scripts/check-assets.mjs`、`pnpm run verify`、`node tools/scripts/check-tasks.mjs`、`node tools/scripts/check-ide-links.mjs`；
  - 核对 `git status -s` 零越界、零手造 `.meta`、零并发脏件，勾选 `checklist.md` 后提交并推送（禁 `--no-verify`）。

---

## Review Fix Queue

_（待盲审按需追加 `T-Fix-*`；当前无条目。）_

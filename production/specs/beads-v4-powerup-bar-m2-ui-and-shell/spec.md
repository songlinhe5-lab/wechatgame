# Feature Spec — beads-v4-powerup-bar-m2-ui-and-shell

- **Task ID**: `WXG-T-1361`（Wave 3-B；前置 `WXG-T-1356` Wave 3-A 已结案）
- **Target**: `beads`（`games/beads/` + `dev/harness/main.ts`）
- **Orchestration Mode**: Wave 3-B 视图与壳层总装子包（前置 `WXG-T-1356` 三次盲审 PASS 合入 `ca062ca82`；消费 `WXG-T-1354` 已结案图标 `ui_powerup_hourglass.png`；合入后解锁 **`WXG-T-1357`** Wave 4）
- **Base Commit**: `ca062ca8274c520a9256b50bc4a1d5b7c64dc246`
- **Assets / Audio**: 复用 `WXG-T-1354` 既成 1 张 PNG（`160×160` 真 RGBA `14.89 KB`）上架 `games/beads/cocos/assets/textures/ui_powerup_hourglass.png`，**0 新音频**；`[R]` 待 Cocos Creator GUI 签发 `sprite-frame` `.meta`（严禁手造 `.meta`，L1 / K-255）
- **Authoritative Sources**:
  1. 总蓝图：`production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.6 §0 Q6/Q9、§4 M2、§5.2）
  2. 冻结真源：`games/beads/design/gdd/systems-index.md §3.6` v2.37（**本单零改 `§3` 冻结常量**）
  3. 引擎契约：`production/specs/beads-v4-powerup-inventory-and-hourglass/spec.md`（`WXG-T-1356` 已落码）
  4. 图标资产：`games/beads/design/art/cocos-ready/ui_powerup_hourglass.png` + `final/assets/play/ui_powerup_hourglass.png`（`WXG-T-1354` 已结案）
  5. 用户拍板（2026-12-22）：**B1=A**（双端一步接线 + 程序化沙漏矢量兜底）、**B2=A**（HUD 点击 0 库存沙漏走统一购买确认弹窗 100 豆防误触，保留 `useHourglass()` 既有直调 API）、**B3=A**（`BeadsShellOptions.hourglassSlotEnabled?: boolean` 默认 `false`）
  6. 命中教训：`K-038`（真实入口自测）、`K-045`（不动无关脏件）、`K-152`（镜像同步）、`K-174`（热路径零分配）、`K-186`（L5 只读快照）、`K-243`（存量门禁红如实披露）、`K-255`（CLI 默认 `texture` 非 `sprite-frame`，需 GUI 签发）、`K-267`（断言口径一致）

---

## 1. 背景与目标

`WXG-T-1356`（Wave 3-A）已合入道具库存化、定格沙漏引擎（I-3 / I-5）、老三件提质、存档 CRDT 与 207 关仿真，默认 `hourglassSlotEnabled = false` 保持 3 槽金样零漂移。本单 **`WXG-T-1361`（Wave 3-B）** 完成最后的 UI / 图标 / 壳层总装：
1. **4 槽紧凑道具栏 UI**：`4×148 + 3×24 = 664px`（`hourglassSlotEnabled: false` 保 3 槽 `176/60` 与 `ui-golden` 15/15 零漂移，禅意隐全栏）；
2. **M2 暖木青瓷冻结态**：居盘缘唯一优先级栈顶（`M2 > U1 > Lv4 Fever > Lv3 Burst`），顶栏叠淡青瓷静光 + 3 粒暖金细沙缓落，解冻前 2s 轻闪 2 下，D1 静态退化；
3. **`WXG-T-1354` 图标双端接线**：上架 `cocos/assets/textures/ui_powerup_hourglass.png` + `beads-blit-carrier.ts`（`check:assets` 95/95 零孤儿/断链/死登记）+ Harness `/play-assets/` + 程序化暖木沙漏矢量兜底；
4. **`BeadsShell` 库存、迁移与首赠总装**：新增 `hourglassSlotEnabled?: boolean`（默认 `false`），`true` 时接入库存消费/余额投影/100 豆购买腿、启动幂等老档迁移、L04/L09/L18/L27 首赠与 A03+ Boss 首通 Soft Cap；生产 `BeadsBootstrap.ts` 与 `dev/harness/main.ts` 显式传 `true`。

---

## 2. 详细契约

### 2.1 4 槽紧凑排布与图标纹理键（`games/beads/src/config/tuning/powerup-layout.ts`）

- **保留既有 3 槽契约一字不动**：`POWERUP_TILE_TEXTURES`（3 键）、`POWERUP_CARD_W = 176`、`POWERUP_CARD_GAP = 60`；
- **新增导出**：
  - `POWERUP_HOURGLASS_TEXTURE = 'bitmap__powerup_hourglass'`
  - `ALL_POWERUP_TILE_TEXTURES: Readonly<Record<AllPowerupType, string>> = Object.freeze({ ...POWERUP_TILE_TEXTURES, hourglass: POWERUP_HOURGLASS_TEXTURE })`
  - `POWERUP_4_CARD_W = 148`
  - `POWERUP_4_CARD_GAP = 24`（总宽 `4 × 148 + 3 × 24 = 664px ≤ DESIGN_W 750`，左右留白各 `43px`，卡高沿用 `POWERUP_CARD_H = 116 ≥ TOUCH_MIN 88`）
- **扩签** `powerupCardRects(fourSlots = false): PowerupCardRect[]`：
  - `fourSlots === false`（默认）：返回既有 3 槽矩形（逐位一致）；
  - `fourSlots === true`：按 `ALL_POWERUP_TYPES`（4 槽）返回居中 4 矩形（`w = 148, gap = 24`）。

### 2.2 命中路由、快照库存投影与统一购买确认弹窗（B2=A）

1. **`games/beads/src/game/beads-game/hit-test.ts`**：
   - 扩签 `hitPowerupCard(x, y, fourSlots = false): AllPowerupType | null`：默认 `false` 仅查 3 槽（兼容旧调用返回 `PowerupType | null`）；`true` 查 4 槽返回 `AllPowerupType | null`。
2. **`games/beads/src/game/beads-game/hud-router.ts`**：
   - `HudRouterHost` 新增 `readonly hourglassSlotEnabled: boolean` 与 `requestHourglassFromHud(): void`；
   - `route()` 调用 `hitPowerupCard(x, y, h.hourglassSlotEnabled)`：命中 `'hourglass'` 走 `h.requestHourglassFromHud()`，其余 3 型走 `h.usePowerup(card)`；禅意仍由 `if (h.mode === 'zen') return 'pass'` 整段屏蔽。
3. **`games/beads/src/game/beads-game/control-map.ts`**：
   - `ControlMapHost` 新增 `readonly hourglassSlotEnabled: boolean` 与 `readonly powerupBarVisible: boolean`；
   - 按下腿仅在 `mode !== 'zen' && powerupBarVisible` 时调用 `hitPowerupCard(x, y, hourglassSlotEnabled)`，确保按下/抬起几何 100% 同源。
4. **`games/beads/src/game/beads-game-types.ts`**：
   - `BeadsGameOptions` 新增：`readonly getPowerupInventory?: () => Readonly<Record<AllPowerupType, number>>;`、`readonly hourglassSlotEnabled?: boolean;`。
5. **`games/beads/src/game/beads-game.ts`**：
   - 构造读取 `this._hourglassSlotEnabled = options.hourglassSlotEnabled === true`（默认 `false` 保金样）与 `this._getPowerupInventory = options.getPowerupInventory`；
   - **保留 `useHourglass()` 既有直调 API 行为一字不动**（保 `WXG-T-1356` 40 条单测零改动）；
   - 新增 `requestHourglassFromHud(): boolean`：
     - 校验 `playing`、`mode !== 'zen'`、`_freezeRemainingSec <= 0`、`this._powerups.canUseHourglass(this._mode)`；
     - `!this._replaySandbox` 下优先调 `this._onConsumePowerupInventory?.('hourglass')`：返回 `true` 则走与 `useHourglass()` 同源的激活路径（记账、清软选、设冻结时长、发 `hourglass:activated(source:'inventory')` 与 `powerup_inventory_used(source:'inventory')`）；
     - 库存未放行 ⇒ 打开统一购买确认弹窗（`this._pendingBuy = 'hourglass'`、`this._buyConfirmModal.open(...)`，零扣豆、零事件，防 100 豆误触）；
   - 扩签 `private _pendingBuy: AllPowerupType | null = null`（及对应 getter 返回类型）：
     - `buyConfirmAdUsable` 对 `_pendingBuy === 'hourglass'` 恒返回 `false`（沙漏不走免费广告位，弹窗单钮「豆子购买 100 豆」）；
     - `watchPowerupAd()` 对 `'hourglass'` 直接返回 `false`；
     - `confirmPowerupBuy()` 补 `if (type === 'hourglass')` 分支：扣豆前校验 `playing` / `mode !== 'zen'` / `_freezeRemainingSec <= 0` / `canUseHourglass(mode)` / `_onHourglassPurchase`；余额不足返回 `false` 不关窗 + 轻提示；扣豆成功 ⇒ 关窗 + 激活冻结 + 发 `hourglass:activated(source:'purchase')` 与 `powerup_inventory_used(source:'purchase')`。
6. **快照只读投影（`state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`）**：
   - 新增 `powerupInventory: Record<AllPowerupType, number>`（默认全 `0`，预分配对象就地覆写零 GC）；
   - 新增 `powerupInventoryMode: boolean`（默认 `false`；注入 `getPowerupInventory` 时为 `true`）。

### 2.3 视图渲染：4 槽道具栏、库存角标与 M2 暖木青瓷冻结态

1. **色值单源 `games/beads/src/config/wood-palette.ts`**（⛔ **严禁修改 `view/palette.ts`**，受色表锁保护）：
   - 在 `PLAY_PLAN_D_TOKENS` 新增温润青瓷与暖金细沙 token（禁冷冰蓝/科幻高饱和）：`celadonMist: '#9DC6BE'`、`celadonRim: '#7EA89F'`、`celadonSand: '#E8C27A'`、`celadonText: '#EFFAF7'`。
2. **`games/beads/src/view/play-page.ts` — `drawPowerupBand`**：
   - 守卫：`if (snap.mode === 'zen' || !snap.powerupBarVisible) return;`
   - `const fourSlots = snap.hourglassSlotEnabled;`、`const rects = powerupCardRects(fourSlots);`、`const types = fourSlots ? ALL_POWERUP_TYPES : POWERUP_TYPES;`
   - 图标取 `ALL_POWERUP_TILE_TEXTURES[type]`；4 槽模式按卡宽缩放图标尺寸（`fourSlots ? Math.min(POWERUP_ICON_BLIT_SIZE, Math.round(w * 0.56)) : POWERUP_ICON_BLIT_SIZE`，3 槽原值不变保金样）；
   - 缺位图回退 `drawPowerupGlyph(builder, i, cx, cy, dim)`：为 `index === 3` 补程序化暖木沙漏矢量（胡桃木上下框 + 青瓷玻璃腰 + 暖金沙堆，零分配）；
   - 角标读数：`const count = snap.powerupInventoryMode ? (snap.powerupInventory[type] ?? 0) : (type === 'hourglass' ? 0 : snap.powerupFreeUses[type]);`；
     - `count > 0` 显示库存数字（`powerupBadge` 容器）；
     - `count === 0` 时老三件沿用 `powerupAdUsable ? 广告角标 : 朱红 0`，沙漏不显广告角标（只显示朱红 `0`）；本关已用沙漏（`snap.hourglassUsedThisLevel >= HOURGLASS_MAX_USES_PER_LEVEL`）时压低图标 `dim` 提示本关已用；
   - 卡下标签读 `ALL_POWERUP_LABELS[type]`（3 槽与 `POWERUP_LABELS` 逐字一致）。
3. **`games/beads/src/view/play-page.ts` — M2 暖木青瓷冻结态（居盘缘唯一优先级栈顶）**：
   - 移除死占位 `const RIM_PRIORITY_M2_CELADON = false;`，改为 `const m2RimOn = snap.hourglassFreezeRemainingSec > 0;`；
   - **盘缘唯一优先级栈**：`M2 青瓷静边 > U1 告急珊瑚红 > Lv4 Fever 熔金 > Lv3 Burst 灯晕`（低级让位盘缘，保留顶栏胶囊与星芒）：
     - 非放大态（`drawGrid`、`drawBoardOutline` 之前，同 U1 位置）：`boardScale <= 1 && m2RimOn && snap.panoramaMode === 0` 时调用 `drawBoardRimHalo(builder, snap, PLAY_PLAN_D_TOKENS.celadonRim, 4, 8, celadonAlpha)`；
     - `celadonAlpha`：常规恒定 `0.28`（不呼吸）；解冻前最后 `2s`（`0 < remaining <= HOURGLASS_THAW_WARN_S` 且 `!snap.reduceMotion`）轻闪 2 下（1Hz 两周期 `0.16..0.44`，`≤2Hz` 守 §3.8）；`reduceMotion` 恒定静态 `0.28`；
     - 放大态（`drawComboVfx`、`snap.panoramaMode !== 0`）：`m2RimOn` 绘贴 `PUZZLE_BAND` 顶部+左右淡青瓷细框（同 U 型框结构，颜色 `celadonRim`、`α` 同源）；
   - **顶栏闹钟胶囊冻结态**（`drawHud`）：`m2RimOn` 时暂停告急摇晃（`uScale = 1, uAngle = 0`），叠加淡青瓷磨砂静光（`celadonMist α = 0.22`）+ 细青瓷描边（`celadonRim α = 0.55`）；非 `reduceMotion` 下叠加 `3` 粒暖金细沙（`celadonSand`，确定性 `snap.phaseElapsed` 相位缓落，栈上标量零分配）；`reduceMotion` 仅留静态青瓷静光与细边（零细沙、零闪烁）；
   - `snap.hourglassFreezeRemainingSec === 0` 时 **0 额外命令**（保 `ui-golden` 15/15 与 `bead-style-seal` 12/12 逐字节零漂移）。

### 2.4 `WXG-T-1354` 图标双端接线（B1=A）

1. 复制 `games/beads/design/art/cocos-ready/ui_powerup_hourglass.png` → `games/beads/cocos/assets/textures/ui_powerup_hourglass.png`（14.89 KB；⛔ **严禁手造 `.meta`**，L1 / K-255）；
2. `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`：导入 `ALL_POWERUP_TILE_TEXTURES` 并在 `BITMAP_ASSETS` 新增 `[ALL_POWERUP_TILE_TEXTURES.hourglass]: { path: 'ui_powerup_hourglass' }`（守 `check:assets` 95/95 零孤儿/0 断链/0 死登记）；
3. `dev/harness/main.ts`：导入 `ALL_POWERUP_TILE_TEXTURES` 并在 `MENU_BITMAP_URLS` 新增 `[ALL_POWERUP_TILE_TEXTURES.hourglass]: '/play-assets/ui_powerup_hourglass.png'`（复用 `serve-harness.mjs` 既有 `/play-assets/` 白名单，零改服务端）。

### 2.5 `BeadsShell` 库存、迁移、首赠与入口总装（B3=A）

- `BeadsShellOptions` 新增 `readonly hourglassSlotEnabled?: boolean;`（默认 `false` 保全量存量壳层单测零漂移）；
- 当 `options.hourglassSlotEnabled === true` 时：
  1. 构造 `BeadsGame` 传入 `hourglassSlotEnabled: true`、`onConsumePowerupInventory: (type) => this.meta?.consumePowerup(type) ?? false`、`onHourglassPurchase: () => this.meta?.spendCoins(POWERUP_BUY_PRICE_HOURGLASS) ?? false`、`getPowerupInventory: () => this.meta?.powerupInventory ?? defaultPowerupInventory()`；
  2. `MetaState` 载入后立即调 `this.meta.migrateLegacyPowerupFreeOnce()`（幂等迁移未用永久免费额度）；
  3. 普通主线过关回调（`level:cleared`）内落实首赠与 Boss 首通 Soft Cap（幂等防重发）：
     - 里程碑首赠 `claimMilestonePowerupGift(bit, type)`：`1 << 0` 通 L04（`levelNum >= 4` / `clearedCount >= 4`）⇒ `'trayRestore'`；`1 << 1` 通 L09（`levelNum >= 9` / `clearedArc0Boss`）⇒ `'randomRestore'`；`1 << 2` 通 L18（`levelNum >= 18`）⇒ `'windowRestore'`；`1 << 3` 通 L27（`levelNum >= 27`）⇒ `'hourglass'`；
     - A03+ 后续 Boss 首通（`isBoss && prevStars === 0 && levelNum > 27`）：调用 `meta.grantPowerup('hourglass', 1, 'boss_first_clear')`（Soft Cap，不与 L27 `bit 3` 重复双发）；
  4. `cloudSync.onMetaApplied` 回调内（若 `this._hourglassSlotEnabled`）补调 `this.meta?.migrateLegacyPowerupFreeOnce()`；
- 生产入口 `games/beads/cocos/assets/scripts/BeadsBootstrap.ts` 与开发入口 `dev/harness/main.ts` 的 `createBeadsShell({...})` 显式传 `hourglassSlotEnabled: true`。

---

## 3. 硬白名单（Hard Whitelist）

### 允许新增（2 文件）
- `games/beads/cocos/assets/textures/ui_powerup_hourglass.png`（由 `games/beads/design/art/cocos-ready/ui_powerup_hourglass.png` 原样拷入）
- `games/beads/tests/powerup-bar-m2-ui-and-shell.test.ts`

### 允许修改（15 文件 + 自动同步镜像 + `tasks.md`/`checklist.md`）
- `games/beads/src/config/wood-palette.ts`
- `games/beads/src/config/tuning/powerup-layout.ts`
- `games/beads/src/game/beads-game/hit-test.ts`
- `games/beads/src/game/beads-game/hud-router.ts`
- `games/beads/src/game/beads-game/control-map.ts`
- `games/beads/src/game/beads-game-types.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- `dev/harness/main.ts`
- 自动同步的 Cocos 镜像文件（经 `pnpm run framework:sync` 生成）
- `production/specs/beads-v4-powerup-bar-m2-ui-and-shell/tasks.md`
- `production/specs/beads-v4-powerup-bar-m2-ui-and-shell/checklist.md`

### 严禁修改
- 任何 `.scene` / `.prefab` / `.meta`（L1 / K-255，严禁手造 `ui_powerup_hourglass.png.meta`）
- `games/beads/design/gdd/systems-index.md`（零改 `§3` 冻结常量）
- `games/beads/src/view/palette.ts`（色表锁冻结）
- `tools/scripts/serve-harness.mjs`（复用既有 `/play-assets/` 白名单）
- 所有 golden / seal 夹具与存量单测（含 `powerup-inventory-and-hourglass.test.ts` 40 条、`powerups.test.ts` 32 条、`ui-golden.test.ts` 15 条、`bead-style-seal.test.ts` 12 条）
- 并发脏件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`（K-045）

---

## 4. Out of Scope（本单不做）

- **`WXG-T-1357`（Wave 4）**：程序化 `VfxTheme` 光效主题与托盘皮肤；
- **`WXG-T-1358`（Wave 5）**：道具 `Lv1–Lv3` 升级、`SOLVER_MAX_CELLS≥64`、广告锁 `Lv1`、轨道二 A′；
- **`[R]` Cocos GUI 签发 `ui_powerup_hourglass.png.meta`**：待用户打开 Cocos Creator 3.8.8 改 `Type → Sprite Frame` 保存签发（L1 / K-255）。

---

## 5. 验收场景（8 Scenarios）

1. **4 槽排布几何与兼容门**：`hourglassSlotEnabled: false` 返回 3 槽 `176/60` 保 `ui-golden` **15/15**；`true` 返回 4 槽 `148/24`（总宽 `664px`），绘制与 `hitPowerupCard` / `ControlMap` 同源；禅意模式隐藏全栏且零命中。
2. **库存角标与程序化沙漏兜底**：`powerupInventoryMode` 下 4 槽角标读真实库存数；0 库存时老三件沿用广告/红 `0`、沙漏仅显红 `0`（本关已用压低对比度）；缺位图时 `drawPowerupGlyph` 绘沙漏矢量无异常。
3. **B2=A 0 库存定格沙漏购买确认弹窗**：HUD 点击 0 库存沙漏弹出 `100 豆` 确认窗且 `buyConfirmAdUsable === false`（`watchPowerupAd()` 返 `false`），取消零扣豆，余额不足不关窗，确认扣 `100 豆` 激活冻结并发 `source: 'purchase'`；`useHourglass()` 既有 API 行为零回归。
4. **M2 暖木青瓷冻结态与盘缘唯一优先级栈顶**：冻结期 M2 压制 U1 珊瑚红与 Lv4 Fever 熔金，顶栏叠淡青瓷静光 + 3 粒暖金细沙缓落并暂停摇晃；盘缘恒定 `α 0.28`，解冻前 `≤2s` 轻闪 2 下；`reduceMotion` 退化静态零闪烁零细沙；放大态绘三边青瓷框；非冻结态 0 额外命令。
5. **`WXG-T-1354` 图标双端接线与资产门**：`games/beads/cocos/assets/textures/ui_powerup_hourglass.png` 与 `beads-blit-carrier.ts` 双向匹配，`node tools/scripts/check-assets.mjs` **95/95 零孤儿/0 断链/0 死登记**，零手造 `.meta`；Harness `MENU_BITMAP_URLS` 指向 `/play-assets/ui_powerup_hourglass.png`。
6. **`BeadsShell` B3=A 开关、迁移与首赠/Boss 首通**：`hourglassSlotEnabled: false` 零行为变化；`true` 时启动幂等迁移老档免费额度，通 L04/L09/L18/L27 幂等首赠 `trayRestore/randomRestore/windowRestore/hourglass`（Soft Cap），通 A03+ Boss 首通赠 1 沙漏且 L27 不双发，局内消耗扣减 `meta.powerupInventory`。
7. **双入口显式开启**：`BeadsBootstrap.ts` 与 `dev/harness/main.ts` 均显式传 `hourglassSlotEnabled: true`。
8. **全回归零漂移**：`powerup-inventory-and-hourglass` 40/40、`powerups` 32/32、`ui-golden` 15/15、`bead-style-seal` 12/12、`play-page`、`beads-shell`、`progressive-ui-and-shell`、`bead-render` 零改动全绿 + `check:assets` / `framework:sync:check` / `verify`。

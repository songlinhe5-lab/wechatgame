# Wave 2-A · v4.6 学徒成长、渐进开启核心与双核心防线 Spec

- **Feature**: `beads-v4-apprentice-and-unlock-core`
- **Task ID**: `WXG-T-1351`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（Wave 2-A · 1 期核心逻辑/学徒期/梯次豆/渐进开启状态机 + v4.6 核心双防线；零视图改动，与 WXG-T-1353 白名单 100% 互斥可立即并行）`
- **Base Commit**: `510c5c61eed5cdd16b0ed0fd8cfab4d007590788`
- **Authoritative Sources**:
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.6 §0 / §2 / §3 / §5 / §6 / §8）
  - `games/beads/design/gdd/systems-index.md`（§3.11 / §3.14 v2.33–v2.35）
  - `games/beads/design/gdd/craft-stamps.md`（v1.1，S12 合流口径）
  - `games/beads/src/systems/flow-modifiers.ts`（`WXG-T-1349` 已合入基线）
  - `games/beads/src/config/tuning/audio.ts`（`WXG-T-1355` 已结案 `AUDIO_CLIP_APPRENTICE_RANKUP`）
  - `knowledge/lessons/` 命中条目：`K-045` / `K-052` / `K-053` / `K-174` / `K-190`

## 1. Why & Scope

按 v4.6 终审定稿与用户拍板（**Q1=A 拆分并行**），本单交付 1 期全部**无视图核心逻辑、存档、数值、经济与事件状态机**，同时补齐 v4.6 对已合入 Wave 1-A 的 2 条核心防线（错点直给双闸门冷却 + 异形边缘 `void` 取消选中保护带）。

全部视图绘制、主界面 12 钮渐进显隐、展厅双页签 UI、E4–E6 寻珠三拍与 `beads-shell.ts` 壳层总装归 **`WXG-T-1359`（Wave 2-B）**，确保本单与 **`WXG-T-1353`** 文件白名单 100% 互斥、可立即并行施工，且既有 `ui-golden` **15/15 零漂移**。

## 2. §3 接口、数据与数值契约

### 2.1 学徒成长轨（新建 `games/beads/src/systems/apprentice-track.ts`）

纯函数、零引擎/DOM/存档依赖、零 `Math.random()`：

- 导出 `export type ApprenticeRank = 0 | 1 | 2 | 3 | 4;`
- 导出 `ApprenticeFacts`：
  - `clearedCount: number`（普通关已通关数）
  - `firstThreeArcsStars: number`（A00–A02 前 3 章累计最高星，上限 `81`）
  - `bestNormalComboStreak: number`（单局普通关最高连击逐颗计数，`Lv2 = 32`）
  - `clearedArc0Boss: boolean`（通 L09）
  - `clearedArc1Boss: boolean`（通 L18）
  - `clearedArc2Boss: boolean`（通 L27）
  - `storedRank?: ApprenticeRank`（历史已落档阶位，单调不降阶）
- 导出 `ApprenticeRankTransition` / `resolveApprenticeRank(facts)` / `isS12HandedOff(facts)` / `apprenticeFlowModifiers(rank, hasDingXinSeal)`:
  - **`0 阶`**（进场默认）：`idleDelayMs: 10000`, `selectedIdleDelayMs: 10000`, `idleEndgameMaxUnplaced: 4`, `idleEndgameDelayMs: 8000`, `locateEnabled: false`, `locateCooldownMs: 7000`, `openingHintDelayMs: null`, `hintStyleTier: 'A'`。
  - **`1 阶`**（`clearedCount >= 1` 通 L01）：残局提升为 `idleEndgameMaxUnplaced: 6`, `idleEndgameDelayMs: 4500`；其余同 0 阶。
  - **`2 阶`**（`clearedCount >= 5 || firstThreeArcsStars >= 12`，v4.6 对齐首张 `32×32` 大图）：开启主动「寻珠指路」`locateEnabled: true`, `locateCooldownMs: 7000`。
  - **`3 阶`**（`clearedCount >= 13 || firstThreeArcsStars >= 32`）：中盘兜底 `idleDelayMs: 5000`, `selectedIdleDelayMs: 5500`, `locateCooldownMs: 5500`。
  - **`4 阶（毕业满配）`**：
    - `clearedArc2Boss === true`（通 A02 Boss L27）⇒ **保底毕业且 `isS12HandedOff === true`（统一授匾交棒 S12）**；
    - 或 `firstThreeArcsStars >= 58 && bestNormalComboStreak >= 32`（v4.6 门槛）⇒ **提前解锁 4 阶满配手感**，但通 L27 前 `isS12HandedOff` 仍为 `false`（通 L27 才统一授匾交棒）；
    - 满配参数：`idleDelayMs: 4500`, `selectedIdleDelayMs: 5000`, `idleEndgameMaxUnplaced: 9`, `idleEndgameDelayMs: 3500`, `locateEnabled: true`, `locateCooldownMs: 4500`, `hintStyleTier: 'B'`（连击窗增量恒 `0`）。
  - **老档兼容**：`clearedArc2Boss || clearedCount >= 27` ⇒ 自动 4 阶且已交棒 S12；`1..26` 关老档取 `Math.max(computed, storedRank ?? 0)` 单调落位不降阶。
  - **S12 `定心印`**：仅 `isS12HandedOff(facts) && hasDingXinSeal` 时 `openingHintDelayMs = 2000`（首点即撤）；输出直喂 `resolveRunFlowModifiers`，严守 `>= 4500ms` 硬钳位；每日/冲刺模式忽略个人阶与印记。

### 2.2 渐进功能开启、单槽队列与局内互斥闸门（新建 `games/beads/src/systems/progressive-unlock.ts`）

1. **`resolveProgressiveUnlock(facts: ProgressiveUnlockFacts): ProgressiveUnlockState`**（纯函数）：
   - 输入：`clearedCount`、`firstThreeArcsStars`、`coins`、`hasFailedInArc0Opening`、`usedPowerupCount`、`isNextDayLogin`、`clearedArc0Boss`、`clearedArc2Boss`、`legacyFullUnlock?: boolean`。
   - **老档与测试夹具兼容铁律**：`facts.legacyFullUnlock === true || facts.clearedCount >= 9` ⇒ 所有入口默认全解锁、`galleryRightTab: 'stamps'`、`powerupBarVisible: true`、`stampsUnlocked: true`。
   - 新号开启矩阵（对齐 v4.6 §5.2）：
     - `start` / `openSettings`：恒 `true`；
     - `openGallery`：`clearedCount >= 1`；`galleryRightTab`: `clearedCount >= 9 || clearedArc0Boss ? 'stamps' : 'apprentice'`；
     - `openSignin` / `catPet`：`clearedCount >= 2`；
     - `openSkins`：`coins >= 150 || clearedCount >= 4`（v4.6 防空跑）；`clearSkinsBannerEligible`: 严格 `coins >= 150`；
     - `carouselAndLevels`：`clearedCount >= 4`；`botDemo`: `clearedCount >= 4 || hasFailedInArc0Opening`；
     - `powerupBarVisible`：`clearedCount >= 4 || usedPowerupCount > 0`（L01–L03 首败仍保持隐藏，老档已消耗过道具视作已开）；
     - `openRank`：`clearedCount >= 5 || firstThreeArcsStars >= 12`；
     - `dailyPrepTabVisible`：`clearedCount >= 7 || isNextDayLogin`；
     - `openDaily` / `stampsUnlocked`：`clearedCount >= 9 || clearedArc0Boss`；
     - `s12HandedOff`：`clearedCount >= 27 || clearedArc2Boss`。
2. **`MetaNoticeQueue`**：全局单槽队列（供 Wave 2-B `beads-shell.ts` 回厅消费），优先级 **`feature_unlock (3) > s12_stamp_banner (2) > powerup_first_gift (1)`**；同 `id` 幂等去重；`dequeue()` 每次最多弹出 1 条。
3. **`InRunGuideGate`**：局内 6 类首次触发轻气泡状态机，导出 `IN_RUN_GUIDE_IDS`（位索引 `0..5`）：
   - 普通级（`'normal'`）：`tray_batch_pair`（0）、`large_board_zoom`（1）、`flow_combo_lv2`（3）；
   - 急救级（`'emergency'`）：`blocked_zero_empty`（2）、`urgent_with_hourglass`（4）、`tray_near_full`（5）。
   - 互斥规则（v4.6 §5.3）：同屏最多 `1` 条；普通泡间隔 `>= 10000ms` 且单局最多弹 `2` 条；**仅急救泡可打断当前普通泡**；`seenGuideMask` 按位持久化确保全账号每条仅 1 次；纯确定性 `nowMs` 入参（⛔ `Date.now()`）。

### 2.3 前 3 章梯次首通豆与 A00 零插屏原子批

1. **`games/beads/src/config/tuning/menu.ts`**：
   - 保留既有 `CLEAR_COIN_FIRST = [20, 30, 40]` 与 `CLEAR_COIN_FIRST_BOSS = [40, 60, 80]` 逐字不变（A03+ 正篇冻结真源）；
   - 新增 `CLEAR_COIN_FIRST_BY_ARC`（前 3 章 `arcIndex = 0 | 1 | 2`）与 `firstClearCoinTable(arcIndex: number | undefined, isBoss: boolean): readonly number[]`：
     - A00（`arcIndex === 0`）：普通 `[10, 15, 20]` / Boss `[20, 30, 40]`
     - A01（`arcIndex === 1`）：普通 `[15, 20, 25]` / Boss `[30, 40, 50]`
     - A02（`arcIndex === 2`）：普通 `[15, 25, 35]` / Boss `[30, 50, 70]`
     - A03+ 或未传 `arcIndex`：普通 `[20, 30, 40]` / Boss `[40, 60, 80]`
2. **`games/beads/src/game/meta-state.ts::grantClearCoins(stars, isBoss, prevStars, arcIndex?)`**：
   - 按 `firstClearCoinTable(arcIndex, isBoss)` 计算差额；老档已领星档绝不倒扣（`prevStars >= stars` 时首通差额 = `0`）。
3. **A00 零插屏原子批（AGENTS §4 先改真源再改码）**：
   - `games/beads/design/gdd/systems-index.md` 头注升 **v2.36**、`§3.11` `INTERSTITIAL_MIN_CLEARS`: `3` → **`9`**；
   - `games/beads/design/gdd/systems-index-changelog.md` 追加 **v2.36** 行（说明 A00 全 9 关零插屏保护）；
   - `games/beads/src/config/tuning/gameplay.ts`：`INTERSTITIAL_MIN_CLEARS = 9`；
   - `games/beads/tests/positive-iaa.test.ts`：同步断言 `3 → 9`（不削弱其他行为断言）。

### 2.4 新手体力护航、印章门控与备料单解锁过滤

1. **`meta-state.ts` 体力护航**（不改 `STAMINA_MAX = 8`）：
   - `shouldChargeStartStamina(levelIndex: number): boolean`：普通关 `levelIndex < 3`（L01–L03）返回 `false`（免扣体力），其余返回 `true`；
   - `tryGrantApprenticeTeaBreak(inArc0: boolean): boolean`：仅当 `inArc0 && !this._teaBreakGranted && this._cur <= 5` 时一次赠 **`+2` 心**（允许软溢出至 `STAMINA_CUR_CEIL`，不吞恢复锚点），置 `teaBreakGranted = true` 并落盘发出 `stamina:changed`。
2. **`meta-state.ts` L09 印章延迟发豆门控**：
   - 新增可选门控方法 `evaluateStampsWithGate(facts, stampsUnlocked)`（或为现有方法增可选末参 `deferGrant = false`）：L09 前只记事实不发豆、不标已解锁；开启 L09 当刻调用 `flushDeferredStamps(facts)` 一次性追溯解锁发豆并返回新解锁列表供入队通知。缺省参数维持现网行为，确保旧单测零破。
3. **`systems/daily-challenge.ts` 备料单解锁过滤**：
   - 新增 `export interface DailyPrepUnlockFilter { readonly dailyUnlocked?: boolean; readonly threeStarCount?: number; }`；
   - `pickDailyPrepTasks(dateKey, swappedSlot = -1, filter?)` 与 `buildDailyPrepViewData(..., filter?)`：若传入 `filter`，则 `dailyUnlocked === false` 时剔除 `prep_daily_1`、`threeStarCount < 3` 时剔除 `prep_artisan_1`，确定性顺延取前 3 条（第 4 条作换槽备选）；**未传 `filter` 时逐字节等价现网**。

### 2.5 v4.6 Wave 1-A 两条核心防线（补齐 `WXG-T-1349`）

1. **Delta-1 · 错点/盲点直给轻提示双闸门冷却**：
   - `games/beads/src/systems/flow-modifiers.ts` 导出纯函数：
     `canTriggerErrorHint(nowMs: number, lastValidActionMs: number, lastAnyHintMs: number, rank: number, locateCooldownMs: number): boolean`
     须同时满足：`nowMs - lastValidActionMs >= 2500` **且** `nowMs - lastAnyHintMs >= Math.max(4500, rank <= 1 ? 6000 : locateCooldownMs)`；
   - `games/beads/src/game/beads-game.ts`：维护确定性运行钟 `_runClockMs`（随 `update(dt)` 累加，⛔ `Date.now()`）、`_lastValidActionMs`、`_lastAnyHintMs`（初始均 `0`，新局重置）；任意有效选中/落子/取回/主动或兜底弹环分别刷新对应时间戳；`_noteWrongTap` / `_noteBlindTap` 达连击阈值时先过 `canTriggerErrorHint`，未过闸门仅保留常规错位轻抖、不弹 `'idle'` 环。
2. **Delta-2 · 异形边缘 `void` 取消选中防误触保护带**：
   - `games/beads/src/systems/flow-modifiers.ts` 导出纯函数：
     `voidGuardBandPx(cellScreenPx: number): number`（`= Math.min(28, Math.max(14, cellScreenPx * 1.5))`）与
     `isVoidTapBeyondGuardBand(tapX: number, tapY: number, grid: BeadGrid, layout: GridLayout): boolean`（遍历非 `void` 格计算点到格矩形边界的最小欧氏距离，仅 `dist >= voidGuardBandPx(layout.cell)` 返回 `true`）；
   - `games/beads/src/game/beads-game/board-tap-router.ts`：`cancelSelectionOnVoid(tapX?: number, tapY?: number): boolean` 透传点击坐标；
   - `games/beads/src/game/beads-game.ts`：`_cancelSelectionOnVoid(tapX?, tapY?)` 收到坐标时先校验 `isVoidTapBeyondGuardBand`，在保护带内（紧贴异形边缘缝隙）静默返回 `false` 吸收点击、绝不误卸锚珠。

### 2.6 存档可选字段、音频与埋点接线

1. **`meta-save-schema.ts`**（**不升 `META_SAVE_VERSION`**，扁平追加并做 normalize 钳位）：
   - `apprenticeRank?: 0 | 1 | 2 | 3 | 4`（老档缺省按 `undefined`，运行态由 `resolveApprenticeRank` 派生不倒退）
   - `teaBreakGranted?: boolean`（缺省 `false`）
   - `seenGuideMask?: number`（非负整数，缺省 `0`）
   - `seenNoticeMask?: number`（非负整数，缺省 `0`）
   - `firstGiftMask?: number`（非负整数，缺省 `0`）
2. **`cloud-sync.ts`**：对上述可选字段执行 CRDT 单调合并（`Math.max` / `||` / 按位 `|`）。
3. **`effects-dispatch.ts`**：新增 `apprentice:rankup` 事件监听 → 派发 `AUDIO_CLIP_APPRENTICE_RANKUP`（直接消费 `WXG-T-1355` 资产）。
4. **`features/analytics-feature.ts`**：订阅/透传 `apprentice_rank_up` 漏斗事件至 `AnalyticsPort`。
5. **`state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`**：仅追加 Wave 2-B 视图只读字段（`apprenticeRank: number`、`activeInRunGuideId: number`（`-1` = 无）、`powerupBarVisible: boolean` 默认 `true`）。

## 3. §4 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/systems/apprentice-track.ts`
- `games/beads/src/systems/progressive-unlock.ts`
- `games/beads/tests/apprentice-track.test.ts`
- `games/beads/tests/progressive-unlock.test.ts`

### 允许修改
- `games/beads/design/gdd/systems-index.md`（仅头注升 **v2.36** + `§3.11` `INTERSTITIAL_MIN_CLEARS`）
- `games/beads/design/gdd/systems-index-changelog.md`（追加 **v2.36** 行）
- `games/beads/src/config/tuning/gameplay.ts`（仅 `INTERSTITIAL_MIN_CLEARS = 9`）
- `games/beads/src/config/tuning/menu.ts`（新增 `CLEAR_COIN_FIRST_BY_ARC`、`firstClearCoinTable`）
- `games/beads/src/systems/flow-modifiers.ts`（新增双闸门冷却与 `void` 保护带纯函数）
- `games/beads/src/systems/daily-challenge.ts`（`DailyPrepUnlockFilter` 可选参数）
- `games/beads/src/game/meta-save-schema.ts`（5 个可选扁平字段，不升版）
- `games/beads/src/game/meta-state.ts`（梯次首通豆可选 `arcIndex`、L01–L03 免扣、`teaBreak`、L09 印章门控、备料过滤透传）
- `games/beads/src/game/cloud-sync.ts`（5 个可选字段 CRDT 合并）
- `games/beads/src/game/beads-game/board-tap-router.ts`（透传 `(tapX, tapY)`）
- `games/beads/src/game/beads-game/effects-dispatch.ts`（`apprentice:rankup` → `AUDIO_CLIP_APPRENTICE_RANKUP`）
- `games/beads/src/game/beads-game.ts`（双闸门冷却时钟、`void` 保护带调用、学徒修饰器/局内引导门接线）
- `games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`（3 个只读投影字段）
- `games/beads/src/features/analytics-feature.ts`（`apprentice_rank_up` 埋点）
- `games/beads/tests/flow-modifiers.test.ts`、`games/beads/tests/positive-iaa.test.ts`
- 由 `pnpm run framework:sync` 自动写入的 Cocos 镜像
- `production/specs/beads-v4-apprentice-and-unlock-core/tasks.md`、`checklist.md`

### 明确禁止触碰（与 `WXG-T-1353` 100% 互斥）
- ⛔ `games/beads/src/config/tuning/motion.ts`、`games/beads/src/config/bead-material-feedback.ts`
- ⛔ `games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-shell.ts`
- ⛔ `games/beads/src/view/**`、`games/beads/src/ui/**`
- ⛔ `games/beads/tests/iron-finale.test.ts`、`games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`、`wxg-t-298-ui-golden.json`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）、`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`

## 4. §5 Out of Scope

- ❌ 主界面 12 钮渐进显隐、低饱和木桌静物填白、展厅双页签 UI、L09 过渡泡、结算学徒解锁行与明信片分享、`beads-shell.ts` 接入（归 **`WXG-T-1359` Wave 2-B**）
- ❌ E4–E6 寻珠三拍 `120ms` 并发提速与视图渲染（归 **`WXG-T-1359` Wave 2-B**）
- ❌ M4 过关烫豆四拍仪式、E3 `<14px` LOD、M5 进度条移位（归 **`WXG-T-1353`**）
- ❌ 道具库存化、定格沙漏与 `powerup_inventory_used`（归 **`WXG-T-1356`**）

## 5. §6 验收场景（WHEN / THEN）

1. **学徒 0→4 阶与交棒边界**：L01 通关升 1 阶；L05 或 `12★` 升 2 阶（开寻珠 CD 7s）；L13 或 `32★` 升 3 阶；`58★ + bestCombo=32`（未通 L27）升 4 阶满配手感但 `isS12HandedOff === false`；通 L27 后 `isS12HandedOff === true`；老档 `clearedCount=30` 自动 4 阶已交棒；每日/冲刺模式恒固定 0 阶。
2. **错点双闸门防刷**：连续 2 次错色拒填时，若距上次有效操作 `< 2500ms` 或距上次提示 `< (rank<=1 ? 6000 : locateCooldownMs)`，不弹 `'idle'` 环；均满足时弹出并刷新 `_lastAnyHintMs`。
3. **异形边缘 `void` 保护带**：`cell=20` 时保护带 = `28px`（`clamp(30,14,28)`）；距最近可填格 `10px` 的 `void` 点击返回 `false` 不卸锚；距 `35px` 返回 `true` 静默取消选中。
4. **梯次首通豆与不倒扣**：A00 1/2/3★ = `10/15/20`（Boss `20/30/40`），先 1★ 后 3★ 总额恒等；A03+ 仍 `20/30/40`（Boss `40/60/80`）；老档 `prevStars=3` 重打返回 `0` 首通豆。
5. **A00 零插屏保护**：`INTERSTITIAL_MIN_CLEARS === 9`，`systems-index.md §3.11` 与 `tuning/gameplay.ts` 与 `positive-iaa.test.ts` 三方一致。
6. **体力护航与印章门控**：L01–L03 `shouldChargeStartStamina` 为 `false`；A00 内首次 `stamina=5` 触发 `tryGrantApprenticeTeaBreak` 变 `7`（`stamina=6` 时不触发，已触发不再二次发放）；L09 前印章只记事实不发豆，`flushDeferredStamps` 一次性追溯发豆；`pickDailyPrepTasks` 在未通 L09 / 3★`<3` 时准确剔除对应条目。
7. **`InRunGuideGate` 互斥与 `ui-golden` 零漂移**：普通泡间隔 `<10000ms` 被拦截、单局超过 2 条被拦截、急救泡可打断普通泡；既有 `ui-golden` **15/15 零漂移**、`pnpm run verify` **27/27 PASS**。

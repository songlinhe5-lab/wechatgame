# TODO-FLOW-05 · 取回减税 DEC-1 (2A+2C) 与智能续选 DEC-2 Spec

- **Feature**: `beads-flow-05-smart-cadence`
- **Task ID**: `WXG-T-1151`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（蓝本：production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §3.2 / Track A TODO-FLOW-05；前序 FLOW-01~04 已交付 WXG-T-1146~1149）`
- **Base Commit**: `ca3815fa573f072cf46fe3296d006610507aa827`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（DEC-1 / DEC-2 / §3.2 / §3.8）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源）
  - `games/beads/design/gdd/input-control.md`（v2.16 → v2.17：同步修订 §2.1 路由 4b/5a 与 §8-6 同珠幂等裁定）
  - `knowledge/INDEX.md` 同域参考：`K-045`（并发隔离）、`K-052`（时序属玩法常量）、`K-174`（§3 冻结值三方对账）

## 1. Why

消除错位珠取回入槽的“点珠 → 精准点 30px 空槽”双重操作税与清组断奏痛点（`GAP-03`），落地已拍板的 `DEC-1 (2A+2C)` 与 `DEC-2`：
- **DEC-1 (`2A+2C`)**：扩大托盘空白热区触发取回（`2A`）；当选中色在盘面 `0` 空格时二次轻点已抬起错位豆直接飞入托盘，若盘面存在同色空格则闪烁引导直填，满槽再点触发呼吸告警 + `sfx_tray_full` + 高亮 `trayActionableMask`（`2C`）。
- **DEC-2**：落子或取回露洞清空锚后，延迟 `~180ms` 待飞行与光带收尾执行 4 级智能软续选（含「取回露洞秒衔接托盘同色」黄金连招），默认开启且可在设置弹窗关闭，玩家随时零成本互斥换选。

## 2. What Changes

- `games/beads/src/config/tuning/motion.ts`：新增并冻结 `SMART_AUTO_SELECT_DELAY_MS`、`TRAY_FULL_ALERT_MS`、`DIRECT_FILL_FLASH_MS`、`SMART_AUTO_SELECT_DEFAULT`，同步登记 `systems-index.md §3` 与 changelog。
- `games/beads/src/systems/smart-select.ts`（新增）：引擎无关的 Path A（落子后 4 级决策树）与 Path B（取回露洞黄金连招）纯函数决策器。
- `games/beads/src/game/beads-game/hit-test.ts`：新增 `hitTrayPanel()` 与 `drawTray` / `_hitGridCell` 共用 `trayLayout()`。
- `games/beads/src/game/beads-game/board-tap-router.ts`、`feedback-fx.ts`、`beads-game.ts`：实现触摸路由 `2A`/`2C`、满槽告警、直填引导提示及延迟软续选调度与取消护栏（保留低层 `selectBoardBead()` 幂等性）。
- `games/beads/src/game/save-schema.ts`、`game-settings.ts`、`pause-panel.ts`、`beads-shell.ts`、`meta-types.ts`、`settings-content.ts`：新增 `BeadsSettings.smartAutoSelect`（默认 `true`，不 bump `SAVE_VERSION`）与设置开关行。
- `games/beads/src/game/state.ts`、`snapshot-shards.ts`、`snapshot-projection.ts`、`play-page.ts`：投影 `trayFullAlertProgress` 并绘制托盘呼吸告警描边（常态 0 时零新增图元）。
- `games/beads/design/gdd/input-control.md`：升 v2.17，同步 `§2.1` 4b/5a 与 `§8-6` `2C` 裁定。
- `games/beads/tests/smart-cadence.test.ts`（新增）及受影响既有单测同步；`pnpm run framework:sync` 刷新 Cocos 镜像。

## 3. 接口、数据与数值契约

### 3.1 新增冻结常量（`games/beads/src/config/tuning/motion.ts` ↔ `systems-index.md §3`）
- `export const SMART_AUTO_SELECT_DELAY_MS = 180;`（位于 160–200ms 计划窗内，且同时等待 `fx.hasActiveFlights === false`）
- `export const TRAY_FULL_ALERT_MS = 500;`（满槽呼吸告警时长，对齐 `audio-events.md` 500ms 呼吸口径）
- `export const DIRECT_FILL_FLASH_MS = 900;`（`2C` 存在同色空格时闪烁引导直填格时长）
- `export const SMART_AUTO_SELECT_DEFAULT = true;`（`DEC-2` 默认开启）

### 3.2 纯函数决策器（`games/beads/src/systems/smart-select.ts`）
- 导出类型：
  ```ts
  export type SmartSelectProposal =
    | { readonly kind: 'tray'; readonly slot: number; readonly colorIdx: number }
    | { readonly kind: 'board'; readonly row: number; readonly col: number; readonly colorIdx: number }
    | null;
  ```
- `export function decideSmartAutoSelectAfterPlace(grid: BeadGrid, tray: Tray, lastRow: number, lastCol: number, visibleBounds?: { minRow: number; maxRow: number; minCol: number; maxCol: number }): SmartSelectProposal`
  1. 扫描托盘持有色 ∩ 盘面 `empty` 空格色（`trayColorMask & emptyColorMask`）：
     - 恰 `1` 色可直接落位 ⇒ 返回该色在托盘的首槽 `{ kind: 'tray', slot, colorIdx }`；
     - `> 1` 色可直接落位 ⇒ 选拥有距离 `(lastRow, lastCol)` 最近 `empty` 空格（曼哈顿/切比雪夫距最小，并列按行主序）的颜色首槽；
  2. 若托盘全空（`tray.holdingCount === 0`）且全盘只剩最后 `1` 个同色错位珠连通组（`collectMisplacedGroup`），且该组至少有 `1` 颗落在 `visibleBounds`（若传入）内 ⇒ 返回该组头珠 `{ kind: 'board', row, col, colorIdx }`；
  3. 否则返回 `null`。
- `export function decideSmartAutoSelectAfterRetrieve(tray: Tray, exposedColorsMask: number, preferredColorIdx: number): SmartSelectProposal`
  - Path B 黄金连招：若 `(exposedColorsMask & trayColorMask) !== 0`，优先匹配 `preferredColorIdx`（若命中托盘色）否则取命中集合中最低 bit 颜色，返回该色托盘首槽；否则严格返回 `null`。

### 3.3 托盘面板命中与 2A / 2C 路由（`hit-test.ts`、`board-tap-router.ts`、`beads-game.ts`）
- `hit-test.ts` 导出：`export function hitTrayPanel(x: number, y: number, rows: number, width: number): boolean`（复用 `trayLayout(rows, width)` 的 `panelX` / `panelBottom` / `panelW` / `panelH`）。
- 保留 `BeadsGame.selectBoardBead(row, col)` 低层命令的幂等语义（不破坏 bot/replay 及现有 API 单测）。
- 玩家触摸路由 `BoardTapRouter.routeGridCell(row, col)`：
  - 若命中已抬起锚珠（`boardSelected && boardSelected.row === row && boardSelected.col === col`）：
    - 若盘面存在 `colorIdx === boardSelected.color` 的 `empty` 格 ⇒ **不入托盘**，调用 `host.armDirectFillHintForColor(boardSelected.color, row, col)` 闪烁引导最近同色空格；
    - 否则（盘面 `0` 空格）若 `tray.freeCount > 0` ⇒ 调用 `host.retrieveSelectedGroup()`（满槽前部分收纳余珠仍留 `boardSelected`）；
    - 否则（`tray.freeCount === 0`）⇒ 调用 `host.triggerTrayFullAlert()`。
- `BeadsGame._routeTap`（`playing` 相位）：先判 `hitTraySlot`（`4a holding` 换选仍最高优 / `4b` 空槽取回）；若 `slot < 0` 且 `boardSelected !== null` 且 `hitTrayPanel(...) === true`：
  - `tray.freeCount > 0` ⇒ `retrieveSelectedGroup()`；
  - `tray.freeCount === 0` ⇒ `triggerTrayFullAlert()`。

### 3.4 FeedbackFx 与延迟软切入（`feedback-fx.ts`、`beads-game.ts`、`state.ts`、`play-page.ts`）
- `FeedbackFx`：
  - 只读属性：`hasActiveFlights: boolean`（`_hasFlyingFlights()`）、`isColorWaveActive: boolean`（`_colorWaveElapsedMs >= 0 || _colorWavePendingIdx > 0`）；
  - 新增：`armTrayFullAlert()`（计时 `TRAY_FULL_ALERT_MS`）与 `trayFullAlertProgress`（0..1，非告警期恒 `0`）；
  - 新增：`armDirectFillHint(row, col)`（使用 `DIRECT_FILL_FLASH_MS` 在 `_tapHint` / `hintRow/hintCol` 显示空格闪烁提示，超时自动清零，非提示期保持 `-1`）。
- `BeadsGame`：
  - 持热路径零分配挂起槽（标量字段）：在 `placeSelected` / `tryDirectFill` 清空锚后登记 Path A；在 `retrieveSelectedGroup` 清空 `boardSelected` 后登记 Path B（传入本次取回暴露格底色位掩码与首格底色）。
  - `update(dt)` 倒计时 `SMART_AUTO_SELECT_DELAY_MS`：仅当倒计时归零且 `!fx.hasActiveFlights && !fx.isColorWaveActive && phase === 'playing' && !grid.isComplete() && settings.values.smartAutoSelect && assist !== 'bot' && 无当前锚` 时执行软预选（调用内部选槽/选珠并触发 `resetLift()` 与 `tray:selected` / `board:selected` 事件，**不递增 `tapsPlaying`、不上报手动录制命令**）。
  - 手动选槽、手动选珠、道具使用、换关/重置、离开 `playing` 立即清空挂起槽。
- `BeadsSnapshot` 新增 `trayFullAlertProgress: number`（初值 `0`，属 `FX` 分片）；`play-page.ts` 的 `drawTray` 仅在 `trayFullAlertProgress > 0` 时绘制托盘面板呼吸告警描边并强化 `trayActionableMask` 微光点（使用现有 `palette` token，禁新裸 hex；`trayFullAlertProgress === 0` 时零新增图元）。

### 3.5 设置持久化（`save-schema.ts`、`game-settings.ts`、`settings-content.ts` 等）
- `BeadsSettings` 新增 `readonly smartAutoSelect: boolean;`（默认 `SMART_AUTO_SELECT_DEFAULT = true`；`normalizeSettings` 逐字段缺省回落 `true`；⛔ **`SAVE_VERSION` 不 bump**）。
- `PausePanelAction` / `SettingsAction` 新增 `'toggle-smart-auto-select'`，`settings-content.ts` 在 `'toggle-ghost-symbol'` 后增加 `'智能续选'` 行。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/systems/smart-select.ts`
- `games/beads/tests/smart-cadence.test.ts`

### 允许修改
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/game/save-schema.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/game-settings.ts`
- `games/beads/src/game/beads-game/hit-test.ts`
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/systems/pause-panel.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/settings-content.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动镜像产物，禁止手改）
- `games/beads/design/gdd/input-control.md`
- `games/beads/design/gdd/systems-index.md`
- `games/beads/design/gdd/systems-index-changelog.md`
- `games/beads/tests/helpers.ts`
- `games/beads/tests/save-schema.test.ts`
- `games/beads/tests/settings-content.test.ts`
- `games/beads/tests/retrieve-landing.test.ts`
- `games/beads/tests/misplaced-group.test.ts`
- `games/beads/tests/bead-style-settings.test.ts`（首轮盲审追认：仅新增 `smartAutoSelect` 对照臂）
- `games/beads/tests/pause-settings.test.ts`（首轮盲审追认：仅新增 `smartAutoSelect` / `toggle-smart-auto-select` 穷举项）
- `games/beads/tests/selection-anchor.test.ts`（首轮盲审追认：改以 `selectBoardBead` 验证 `§8-6` 低层幂等）
- `games/beads/tests/play-page.test.ts`（`T-Fix-03` 补充满槽强化微光点渲染断言）
- `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（验收后勾选 `TODO-FLOW-05`）
- `production/specs/beads-flow-05-smart-cadence/tasks.md`
- `production/specs/beads-flow-05-smart-cadence/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/**`
- ⛔ `games/breakout/**`
- ⛔ `games/beads/src/view/palette.ts`（复现既有色板 token，不得新增裸 hex 或改动色表锁）
- ⛔ `SAVE_VERSION`（禁止修改存档版本号）
- ⛔ 手改金样本夹具 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`

## 5. Out of Scope（明确不做）

- ❌ `TODO-FLOW-06`（首关 15 秒 3 步软引导与 `ONBOARDING_ENABLED`）
- ❌ `TODO-AV-01`（过关 3 段式烫熨融合成型演出）
- ❌ 修改 `packages/framework` 或 `beads-bot` 策略逻辑
- ❌ 新增音频文件或新增 `palette.ts` 颜色常量

## 6. 验收场景（WHEN / THEN）

### Scenario 1: `2A` 扩大托盘空白热区取回（holding 仍优先换选）
- **WHEN** `boardSelected` 已激活且托盘存在空槽，玩家点击托盘面板内未命中任何具体槽位的空白背景区
- **THEN** 触发 `retrieveSelectedGroup()` 将错位珠归类收进托盘并清空 `boardSelected`（若点在 `holding` 槽则仍走 `4a` 换选）

### Scenario 2: `2C` 盘面 0 空格时二次轻点已抬起错位豆
- **WHEN** `boardSelected` 已选中错位珠组，盘面当前 `0` 个同色 `empty` 空格且托盘有空槽，玩家再次经棋盘触摸路由轻点当前锚珠 `(anchor.row, anchor.col)`
- **THEN** 触发 `retrieveSelectedGroup()` 与 `pushBoardToTray` 微弧飞入（部分收纳后余珠继续留 `boardSelected`）

### Scenario 3: `2C` 盘面存在同色空格时二次轻点已抬起错位豆
- **WHEN** `boardSelected` 已选中错位珠组，盘面存在 ≥1 个同色 `empty` 空格，玩家再次轻点当前锚珠
- **THEN** 珠子**不入托盘**（`tray:stored` 次数为 0），`hintRow / hintCol` 指向可直填空格闪烁引导

### Scenario 4: 满槽再点告警闭环
- **WHEN** 托盘 `freeCount === 0`（含部分收纳满槽后），玩家经 `2A` 点托盘空白或经 `2C` 在 `0` 空格下二次轻点已抬起锚珠
- **THEN** 零 `tray:stored` 事件，`trayFullAlertProgress > 0`，触发 `AUDIO_CLIP_TRAY_FULL` 音效并点亮托盘告警呼吸描边

### Scenario 5: `DEC-2` Path A 落子清空锚后 4 级智能软续选
- **WHEN** 托盘或直填落子清空当前锚且非过关，经过 `SMART_AUTO_SELECT_DELAY_MS`（且在途飞行全部结束、`!isColorWaveActive`）
- **THEN** ① 若恰 1 个托盘色可直填则软选该色；② 多色可直填时选距离刚落子格最近空格对应的托盘色；③ 若托盘全空且全盘仅余 1 组可见错位珠则软选该组头珠；④ 无确定下家则保持 `none`

### Scenario 6: `DEC-2` Path B 取回露洞黄金连招
- **WHEN** `retrieveSelectedGroup()` 清空 `boardSelected`，且新露出的空格底色 `C_hole` 恰好存在于托盘持有色中
- **THEN** 在延迟与入槽飞行结束后自动软预选托盘中的 `C_hole`；若新露底色不在托盘中则严格保持 `none`

### Scenario 7: `DEC-2` 禁用、竞争取消与只读计量护栏
- **WHEN** `settings.smartAutoSelect === false`、`assist === 'bot'`、`colorWave` 播放中、已过关，或玩家在 `180ms` 延迟窗口内手动选槽/选珠
- **THEN** 不执行或立即取消挂起自动续选；且任何成功的自动续选都不递增 `input.tapsPlaying`

### Scenario 8: 静态默认帧零漂移与存档向后兼容
- **WHEN** 未选中默认帧渲染，以及读取不含 `smartAutoSelect` 字段的旧版 `BeadsSave`
- **THEN** `trayFullAlertProgress === 0`、`hintRow === -1`、零新增渲染图元；旧档读档 `smartAutoSelect` 自动回落 `true` 且 `SAVE_VERSION` 保持 `6`

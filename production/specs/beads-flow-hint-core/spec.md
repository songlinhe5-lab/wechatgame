# 拼豆心流提示核心（智能续选连招 + 停顿/残局兜底 + 托盘再点定位）Spec

- **Feature**: `beads-flow-hint-core`
- **Task ID**: `WXG-T-1205`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 1/2：决策、时钟、触摸路由与相机聚焦核心；后续包 2 = WXG-T-1206 beads-flow-hint-ui）`
- **Base Commit**: `b6fd05f5267dbe06946c0793d255fcf0316714fe`
- **Authoritative Sources**:
  - 用户 2026-12-07 拍板（Q1–Q4 全选推荐项）：零摩擦双通道定位 + 连招增强软续选 + 选中态防卡壳/残局加速 + 双包拆分交付
  - `games/beads/design/gdd/systems-index.md §3`（本单**不修改**任何 §3 冻结常量：`SMART_AUTO_SELECT_DELAY_MS = 180`、`SMART_AUTO_SELECT_DEFAULT = true`、`OFFSCREEN_ENDGAME_MAX_MISPLACED = 5` 等均原值保留）
  - `games/beads/design/gdd/input-control.md`（§2.1 路由 4a 托盘再点定位增补；保留 `selectTraySlot` 低层幂等）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配、只读渲染投影）
  - 前序基线包：`production/specs/beads-flow-05-smart-cadence/spec.md`（WXG-T-1151）、`production/specs/beads-idle-hint/spec.md`（WXG-T-1173）
  - 命中教训：`K-045`/`K-046`（并发隔离与领号）、`K-052`（表现层提示时长不进 §3）、`K-053`（文档旧口径划线留档、不改标题行）、`K-055`（连通组代表珠不得直接取数组第 0 颗）、`K-243`（存量未提交改动只报不碰）、`K-244`（禁写互斥死分支）、`K-245`（复用快照缓冲深拷贝对比）

## 1. Why

现阶段玩家在局内主要仅感知到「选中后同色空槽画环」与「清锚后自动选底槽」两种基础逻辑，存在三处高频心流断层：
1. **续选断连**：托盘多色可落时未优先「能清空整组腾空槽」，且托盘无可落色时即便盘面已有视口内可直接瀑布直填的错位组也会 `return null` 断掉连击。
2. **选中态发呆盲区 & 残局拖慢**：`idle-hint` 硬门槛要求完全无选中且等 10s，导致智能续选激活后玩家盯着大盘卡壳 30s 也收不到任何提示；残局仅剩 ≤6 颗错位珠时 10s 等待过长。
3. **缺零按钮主动定位手势**：再点当前已选中的托盘槽目前仅静默返回 `'unchanged'`，未能像同品类标杆（*Pixel Art / Happy Color*）那样一键聚焦最近同色空格或挡路豆。

本包落盘核心决策算法、停顿/残局时钟、托盘二次点击定位、相机通用聚焦原语与 `locatePulse` 特效状态通道，**零视图变更、零 UI 金样本漂移**；视觉绘制与左侧「寻珠指路」按钮留由包 2（`WXG-T-1206`）承接。

## 2. What Changes

- `games/beads/src/config/tuning/motion.ts`：新增 5 个表现层提示/决策常量（不入 `§3`）。
- `games/beads/src/systems/smart-select.ts`：升级 `decideSmartAutoSelectAfterPlace`（托盘腾槽优先 + 盘内视口直填连招 + 末组收尾，零堆分配）。
- `games/beads/src/systems/idle-hint.ts`：新增零分配纯函数 `pickActiveLocateTarget`（选中色最近空格 → 挡路豆）与 `pickBestNextHint`（全局最优下一步推荐，供包 2 寻珠钮复用）。
- `games/beads/src/game/beads-game/board-camera-controller.ts`：抽出公共平滑聚焦原语 `focusCell(row, col)`（`centerOffscreenTarget` 复用它）；扩展 `_refreshOffscreenArrow` 支持「选中色 0 空格时指向屏外最近挡路豆」。
- `games/beads/src/game/beads-game/board-tap-router.ts`：`BoardTapRouterHost` 新增 `locateSelectedTrayTarget(): void`；`routeTraySlot` 在 `traySlot.state === 'selected'` 时走定位手势（保留 `selectTraySlot` 低层幂等）。
- `games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`：新增单次定位脉冲通道 `locatePulseRow / Col / ColorIdx / Progress`（归 `FX_SHARD_FIELDS`，默认 `-1 / -1 / 0 / 0`，到点自清）。
- `games/beads/src/game/beads-game.ts`：
  - 接线 `locateSelectedTrayTarget()`（`pickActiveLocateTarget` → `armLocatePulse` + 放大且带外时 `focusCell` + `AUDIO_CLIP_UI_TAP`）；
  - 智能续选成功切色时顺手为目标格挂 1 次 `armLocatePulse`（防切色失焦）；
  - `_stepIdleHint` 补齐「选中态 4.5s 停顿防卡壳」与「残局 ≤6 颗错位珠 3.5s 加速」。
- `games/beads/design/gdd/input-control.md`：按 `K-053` 补充 §2.1 路由 4a「已选中槽再点 ⇒ 雷达定位」（保留低层 `selectTraySlot` 幂等说明，不改标题行）。
- `games/beads/tests/flow-hint-core.test.ts`（新增）：全面验证 `§6` 全部验收场景。

## 3. 接口、数据与数值契约

### 3.1 新增常量（`games/beads/src/config/tuning/motion.ts`，⛔ 不入 `systems-index.md §3`）

| 常量 | 值 | 含义 |
|---|---|---|
| `SMART_URGENT_FREE_SLOTS` | `2` | 托盘剩余空槽 ≤ 本值时，多色续选优先可腾空槽数最多者 |
| `IDLE_HINT_SELECTED_DELAY_MS` | `4500` | 已选中珠子但连续无有效落子/取回，达本时长触发单点定位脉冲 |
| `IDLE_HINT_ENDGAME_MAX_MISPLACED` | `6` | 残局加速判据：全盘错位珠 `1..6` 颗时无选中首轮等待加速（不动 §3 `OFFSCREEN_ENDGAME_MAX_MISPLACED = 5`） |
| `IDLE_HINT_ENDGAME_DELAY_MS` | `3500` | 残局无选中首轮闲置等待时长（原替代 `IDLE_HINT_DELAY_MS`；该默认档 2026-12-16 已由 10000 改 4000ms；点空罚时仍走 `IDLE_HINT_REPEAT_MS = 20000`） |
| `LOCATE_PULSE_MS` | `700` | 目标瞬时收拢脉冲单次时长（0→1 到点归零，非持续往复） |

### 3.2 `games/beads/src/systems/smart-select.ts`

保持既有导出签名不变：`decideSmartAutoSelectAfterPlace(grid, tray, lastRow, lastCol, visibleBounds?)` 与 `decideSmartAutoSelectAfterRetrieve(tray, exposedColorsMask, preferredColorIdx)`。

升级 `decideSmartAutoSelectAfterPlace`（模块级静态 `Int16Array(32)` 复写，热路径零堆分配；色号只接受 `1..30`）：
1. **档① 托盘可落位优先**：单遍统计 `trayCount[c]` 与 `emptyCount[c]` / `minDist[c]` / `hasVisible[c]`（若未传 `visibleBounds`，`hasVisible` 恒 `true`）：
   - 交集仅 1 色 ⇒ 直接返回该色托盘首槽；
   - 交集 > 1 色 ⇒ 逐色比较优先级：
     1. `hasVisible[c]` 为真优先；
     2. `clearsGroup = emptyCount[c] >= trayCount[c]` 为真优先；
     3. 当 `tray.freeCount <= SMART_URGENT_FREE_SLOTS` 时，`freed = Math.min(emptyCount[c], trayCount[c])` 更大优先；
     4. `minDist[c]`（距 `(lastRow, lastCol)` 切比雪夫距）更小优先；
     5. 平局取**首次命中更早 / 行主序最小空格所属色**（确定性无随机，守 L4）。
2. **档② 盘内瀑布直填连招（新增）**：托盘无色可落位且 `emptyColorMask !== 0` 时：
   - 行主序扫描 `!void && state === 'filled' && beadColorIdx !== colorIdx && beadColorIdx >= 1 && beadColorIdx <= 30 && (emptyColorMask & (1 << beadColorIdx)) !== 0` 的错位珠；
   - 若传入 `visibleBounds`，仅接受落在 `[minRow..maxRow] × [minCol..maxCol]` 内的错位珠；
   - 取距 `(lastRow, lastCol)` 切比雪夫距最小（严格 `<`，并列行主序）的格 ⇒ 返回 `{ kind: 'board', row, col, colorIdx: beadColorIdx }`。
3. **档③ 末组收尾（保留）**：托盘全空且全盘只剩 1 组同色错位连通组（`group.length === grid.misplacedCount`）且组内至少 1 颗在 `visibleBounds` 内 ⇒ 返回组头珠。
4. **档④ 兜底**：返回 `null`。

### 3.3 `games/beads/src/systems/idle-hint.ts`

新增导出类型与两个零分配纯函数（色号只接受 `1..30`，禁止在函数体 `new` 数组/Set/Map）：
```ts
export type LocateTargetKind = 'empty' | 'blocking' | 'board' | 'tray';

export interface LocateTarget {
  kind: LocateTargetKind;
  row: number;
  col: number;
  slot: number;
  colorIdx: number;
}

export function pickActiveLocateTarget(
  grid: BeadGrid,
  tray: Tray,
  activeColorIdx: number,
  bandCx: number,
  bandCy: number,
  layout: GridLayout,
  out: LocateTarget,
): boolean;

export function pickBestNextHint(
  grid: BeadGrid,
  tray: Tray,
  avoidColorMask: number,
  out: LocateTarget,
): boolean;
```
- `pickActiveLocateTarget`：
  - `activeColorIdx < 1 || activeColorIdx > 30` ⇒ 写无效值（`-1/-1/-1/0`）返回 `false`；
  - 优先扫 `empty && !void && colorIdx === activeColorIdx`：若存在带内格（`isPickInBand(layout, row, col)`），在带内格中取距 `(bandCx, bandCy)` 平方距离最小（并列行主序）；若全在带外，在全部匹配空格中取平方距离最小 ⇒ 写 `kind = 'empty'`, `row`, `col`, `slot = -1`, `colorIdx = activeColorIdx`，返 `true`；
  - 否则扫挡路豆（`filled && !void && colorIdx === activeColorIdx && beadColorIdx !== activeColorIdx`）：按同度量选最近一颗 ⇒ 写 `kind = 'blocking'`, `row`, `col`, `slot = -1`, `colorIdx = activeColorIdx`，返 `true`；
  - 均无 ⇒ 返 `false`。
- `pickBestNextHint`：
  - 复用模块级定长 1 槽复用数组调用 `pickIdleHints` 同源三档优先级（档① 托盘可放 → 档② 拿开露洞且优先 `count <= freeCount` → 档③ 盘面可直填；注：若盘面有可直填且托盘无可放时优先于纯挖洞？**本契约明确**：全局指路优先级 = **① 托盘可放 → ② 盘面已有同色洞可直接填 → ③ 拿开能露闭环洞（仅 `freeCount > 0`）**，比单纯闲置更契合主动求救心流！）；
  - 命中托盘槽 ⇒ `kind = 'tray', row = -1, col = -1, slot, colorIdx`，返 `true`；
  - 命中盘面错位珠 ⇒ `kind = 'board', row, col, slot = -1, colorIdx`，返 `true`；
  - 无合法解 ⇒ 返 `false`。

### 3.4 相机聚焦与屏外挡路箭头（`board-camera-controller.ts`）

- 新增公开方法：`focusCell(row: number, col: number): boolean`
  - 若 `!this._host.playing || row < 0 || row >= grid.rows || col < 0 || col >= grid.cols` 返回 `false`；
  - 复用既有预夹取 `_focusFrom / _focusTo` scratch 补间逻辑（居中到 `(DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2)`、`clampCamera`、`_startTween('target', OFFSCREEN_TARGET_MS / 1000)`；`reduceMotion` 时直接 `_snapFocus()`）；
  - `centerOffscreenTarget()` 改为在校验 `_offscreenArrowVisible` 后委托 `focusCell(this._targetRow, this._targetCol)`。
- `_refreshOffscreenArrow(fit)` 扩展：
  - 当 `selected >= 0` 时，先按既有逻辑扫描 `empty && colorIdx === selected`（任一在带内即早退不亮箭头）；
  - 若全盘**不存在任何 `empty && colorIdx === selected` 空格**（0 空洞态），改为扫描挡路豆（`filled && !void && colorIdx === selected && beadColorIdx !== selected`）：若任一挡路豆在带内则早退不亮箭头，若全在带外则指向最近挡路豆（颜色用 `selected`）。

### 3.5 托盘再点定位路由（`board-tap-router.ts` & `beads-game.ts`）

- `BoardTapRouterHost` 新增：`locateSelectedTrayTarget(): void;`
- `BoardTapRouter.routeTraySlot(slot)`：
  - 若 `traySlot.state === 'selected'` ⇒ 调用 `this._host.locateSelectedTrayTarget()` 后 `return`（**不重复调用 `selectTraySlot`，零玩法写入、不增 `tapsPlaying`、不上报录制命令**）；
  - 若 `traySlot.state === 'holding'` ⇒ 保持原 `this._host.selectTraySlot(slot)`；
  - `free` 分支不变。
- `BeadsGame.locateSelectedTrayTarget()`（私有接线，供测试亦可经 `tapDesign` 触发）：
  - 若 `tray.selectedSlot < 0` 或非 `playing` 直接返回；
  - 取 `color = tray.slot(tray.selectedSlot)!.colorIdx`，调 `pickActiveLocateTarget(...)`（复用实例级 `_locateScratch`）；
  - 未命中直接返回；命中后：
    1. `this._fx.armLocatePulse(t.row, t.col, color)`；
    2. 若 `cam.zoom > fitZoom + PANORAMA_SHOW_DELTA && !isPickInBand(this._layout, t.row, t.col)` ⇒ `this._board.focusCell(t.row, t.col)`；
    3. `this._sfx(AUDIO_CLIP_UI_TAP)`；
    4. 重置 `_selectedIdleMs = 0`（玩家已主动定位，重新计时）。

### 3.6 选中态防卡壳 & 残局加速时钟（`beads-game.ts`）

- 在 `BeadsGame` 新增零分配标量字段：
  - `_selectedIdleMs = 0`、`_selectedIdleFired = false`、`_lastSelectedKey = 0`（编码当前选中态：无选中 `0`；托盘选中 `color`；盘面选中 `(1 << 16) | (row << 8) | col`）；
- `_stepIdleHint(dt)` 规则：
  - **有选中态**（`boardSelected !== null || tray.selectedSlot >= 0`）：
    - 先按原规则清空无选中闲置环（`_idleHintCount / _idleMs / _idleAvoidMask`）；
    - 检测当前选中键变化 ⇒ 若变化则 `_selectedIdleMs = 0; _selectedIdleFired = false;`；
    - 飞行 / 扫光 / 烫熨 / 首关引导进行中 ⇒ 冻结不归零；
    - `_selectedIdleFired === true` ⇒ 不重复触发；
    - 否则 `_selectedIdleMs += Math.max(0, dt) * 1000`；达 `IDLE_HINT_SELECTED_DELAY_MS (4500)` 时：
      - 调 `pickActiveLocateTarget(grid, tray, activeColor, bandCx, bandCy, layout, _locateScratch)`；
      - 命中则调 `this._fx.armLocatePulse(t.row, t.col, activeColor)`；置 `_selectedIdleFired = true; _selectedIdleMs = 0;`（不推镜头、不发声、不写存档）。
  - **无选中态**：
    - 保留全部既有逻辑与 `IDLE_HINT_DELAY_MS (10000)` / `IDLE_HINT_REPEAT_MS (20000)`；
    - 仅当 `_idleNeedMs === IDLE_HINT_DELAY_MS`（非点空罚时态）且 `grid.misplacedCount > 0 && grid.misplacedCount <= IDLE_HINT_ENDGAME_MAX_MISPLACED` 时，有效阈值取 `IDLE_HINT_ENDGAME_DELAY_MS (3500)`；
  - 离开 `playing` / 成功落子 / 成功取回 ⇒ 归零 `_selectedIdleMs = 0; _selectedIdleFired = false;`。
- 智能续选防失焦联动：`_runSmartSelect()` 执行 `selectTraySlot(slot, true)` 或 `selectBoardBead(row, col, true)` 后：
  - 若为 `tray` 提案：调 `pickActiveLocateTarget` 若命中 `kind === 'empty'` 则 `this._fx.armLocatePulse(t.row, t.col, proposal.colorIdx)`；
  - 若为 `board` 提案：调 `this._fx.armLocatePulse(proposal.row, proposal.col, proposal.colorIdx)`。

### 3.7 `FeedbackFx` 与快照 FX 分片（`feedback-fx.ts`、`state.ts`、`snapshot-shards.ts`）

- `BeadsSnapshot` 与 `FX_SHARD_FIELDS` 新增 4 字段（初值 `-1 / -1 / 0 / 0`）：
  - `locatePulseRow: number`
  - `locatePulseCol: number`
  - `locatePulseColorIdx: number`
  - `locatePulseProgress: number`（0 = 未激活；0 < p ≤ 1 表示 `elapsedMs / LOCATE_PULSE_MS`，到点重置回 `-1 / -1 / 0 / 0`）
- `FeedbackFx` 新增：
  - `armLocatePulse(row: number, col: number, colorIdx: number): void`
  - `clearLocatePulse(): void`（切关 / 重置 / 离开 `playing` 清空）
  - `writeSnapshot(s: SnapshotFx)` 直接写出以上 4 字段（满足 `snapshot-shards.test.ts` 写出完备性检查）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/flow-hint-core.test.ts`

### 允许修改
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/systems/smart-select.ts`
- `games/beads/src/systems/idle-hint.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/design/gdd/input-control.md`（仅 §2.1 路由 4a 补注，按 K-053 不改任何标题行）
- `games/beads/tests/smart-cadence.test.ts`（仅当既有断言与新增档②直填连招语义冲突时同步说明与补充，禁止削弱原覆盖）
- `games/beads/tests/idle-hint.test.ts`（仅必要兼容，禁止削弱既有 10s/20s 断言）
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动镜像产物，禁止手改）
- `production/specs/beads-flow-hint-core/tasks.md`
- `production/specs/beads-flow-hint-core/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，含工作树存量 `D games/beads/cocos/assets/themes.meta`，只报不碰 K-243）
- ⛔ 工作树存量改动 `games/beads/package.json`（只报不碰 K-243）
- ⛔ `games/beads/src/view/play-page.ts` 及所有视图层渲染文件（留给包 2 `WXG-T-1206`）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（本包零视图改动，金样 13/13 必须逐字节保持恒绿）
- ⛔ `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`（不改 §3 冻结常量）
- ⛔ `games/beads/src/view/palette.ts`、`games/beads/src/game/save-schema.ts`、`packages/framework/**`、`games/breakout/**`

## 5. Out of Scope（明确不做）

- ❌ 在 `play-page.ts` 绘制定位收拢脉冲、托盘常态微标、盘面挡路豆环与左侧「寻珠指路」按钮（全部属包 2 `WXG-T-1206`）
- ❌ 修改 `SAVE_VERSION` 或新增设置弹窗项
- ❌ 修改 `OFFSCREEN_ENDGAME_MAX_MISPLACED = 5` 或任何 `systems-index.md §3` 冻结常量
- ❌ 修改三件付费道具逻辑或让免费提示自动代填/取回珠子
- ❌ 重开 `Focus Dim` 压暗或新增文字气泡

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 智能续选优先腾槽与盘内瀑布直填连招
- **WHEN** ① 托盘含 A（3 颗，盘面 1 空洞）与 B（2 颗，盘面 2 空洞，均可清空整组）；② 托盘为空或托盘所有色均 0 空洞，但盘面视口内存在可直接直填的 C 色错位珠与 C 色空洞，且刚落子清锚经过 180ms
- **THEN** ① 续选命中 B 色托盘首槽并触发 `locatePulse` 指向 B 色空洞；② 续选自动软选距刚落子格最近的视口内 C 色错位珠，触发 `locatePulse` 指向该珠，且不递增 `tapsPlaying`、不进录制命令。

### Scenario 2: 濒满槽腾位择优
- **WHEN** 托盘剩余空槽 `≤ 2`（`SMART_URGENT_FREE_SLOTS`），存在 D（1 颗，1 洞）与 E（4 颗，4 洞）均在视口内且均可清空整组
- **THEN** `decideSmartAutoSelectAfterPlace` 优先选中 E（可腾出 4 槽 > 1 槽）。

### Scenario 3: 托盘已选中槽二次点击雷达定位（低层命令保持幂等）
- **WHEN** 玩家经触摸路由再次点击已选中的托盘槽（分别测「盘面有同色空格」与「盘面 0 空格有挡路豆」两种状态，且包含放大态目标在屏外）；同时对照直接调用低层 `game.selectTraySlot(slot)`
- **THEN** 触摸二次点击触发 `locatePulseRow/Col` 命中最近目标、放大且带外时触发相机平滑聚焦 `focusCell`、播 `AUDIO_CLIP_UI_TAP` 且零网格/托盘写入、不增动作计数；低层 `selectTraySlot(slot)` 仍保持幂等不破坏 bot/replay。

### Scenario 4: 选中态 4.5s 防卡壳兜底（不反复骚扰）
- **WHEN** 玩家（或智能续选）持有任意托盘/盘面选中色，连续 `4500ms` 未落子/取回（无飞行/光带/首关引导）
- **THEN** 在越过 `4500ms` 当帧自动触发 `locatePulse` 指向最近同色空格或挡路豆（不推镜头、不发声）；脉冲结束后保持静止不再重复触发，直至玩家换选或完成新操作。

### Scenario 5: 残局 ≤ 6 颗错位珠加速（非罚时档）
- **WHEN** 全盘无选中且剩余 `≤ 6` 颗错位珠，经过 `3500ms`（远小于 10000ms）；对照点空后进入罚时档
- **THEN** 首轮在 `3500ms` 即亮起闲置蓝环；若玩家点空未选中进入罚时档，下一轮仍严格等待 `IDLE_HINT_REPEAT_MS (20000ms)`；错位珠 `> 6` 颗时仍走默认 `IDLE_HINT_DELAY_MS` 档（2026-12-16 起为 `4000ms`）。

### Scenario 6: 放大态选中色 0 空格时屏外箭头指向挡路豆
- **WHEN** 放大态（`zoom > fitZoom + PANORAMA_SHOW_DELTA`）下选中某色，该色在盘面 `0` 空格，且全部挡路豆都在可视盘面带外
- **THEN** `offscreenArrowVisible === true` 指向最近挡路豆，点击箭头平滑居中该挡路豆；任一挡路豆进入盘面带即隐藏箭头。

### Scenario 7: 边界 / 空状态 / 越界色号与快照分片守卫
- **WHEN** 传入 `0×0` 空盘、全满无错位、色号 `0 / 31 / -1`、`focusCell(-1, 99)`、离开 `playing` 切暂停/换关、以及运行 `snapshot-shards.test.ts` 与 `ui-golden.test.ts`
- **THEN** 全部分支零抛错、无越界写入；离开 `playing` 后 `locatePulseRow === -1` 且 `locatePulseProgress === 0`；`snapshot-shards` 覆盖体检与 `ui-golden` 13 态 100% 绿灯。

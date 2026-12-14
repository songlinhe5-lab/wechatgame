# 阶段 2 第二单：「一气呵成」连击进结算展示与印章事件钩子 Spec

- **Feature**: `beads-phase2-combo-clear-display`
- **Task ID**: `WXG-T-1230`（`TODO-P1-S3` · 阶段 2 路线图 `2.6`）
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（玩法连击峰值追踪 + 结算木牌第 4 行排他展示 + 崩溃快照保值 + 印章/备料单事件钩子 + `clear` 金样本 §12 登记重抓）
- **Base Commit**: `aaf2264bbd8536e6ec44cb19796d14757ec1f8fd`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3.10`（`COMBO_WINDOW_S = 5.0`、`COMBO_STREAK_TIERS = [2, 4, 7]` — **本单零改动 §3 冻结常量**）
  - `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md` §4 S3 & §3 M2（手艺册「一气呵成」「行云流水」印章设计）
  - `production/plans/2026-12-14-beads-phase1-launch-roadmap.md` §2 2.6
  - `docs/architecture/ui-architecture-beads.md` §12（金样变更先登记后重抓）
  - `docs/architecture/control-manifest.md`（L1–L6、热路径零分配、§20 UI 架构守则）
  - `knowledge/lessons/`: `K-038`（真输入链单测）、`K-051`/`K-053`（金样先登记后官采、禁手改夹具）、`K-167`/`K-246`（干净隔离树官采重抓）、`K-186`（`frame*` 整体缩放换算）、`K-243`（存量/环境红只报不修）、`K-245`（复用快照多帧隔离）

---

## 1. Why

当前普通模式的归位连击（`WXG-T-434`）只有局内纯感官渐强（粒子/伪震/音效），过关后玩家无从回顾自己打出的最高连击，后续「手艺印章册（`WXG-T-1236`）」与「每日备料单（`WXG-T-1237`）」也没有局末最高连击事件源可订阅。

按用户 2026-12-14 拍板（4/4 锁定），本单在不破坏 D6（普通局内零分数/零倍率/零连击 HUD）、不改动 `CLEAR_CONTENT_BAND` 几何与 `§3` 冻结常量的前提下：
1. 在普通局追踪当局限内最高归位连击峰值 `_maxPlaceCombo`（经崩溃快照防切后台丢值）；
2. 在普通关结算木牌复用第 4 行 `layout.hintY` 按优先级排他展示「一气呵成 ×N / 行云流水 ×N」；
3. 在 `level:cleared` 事件补齐 `maxCombo` / `maxComboTier` 只读钩子，为阶段 3 印章册与备料单铺好稳定数据契约。

---

## 2. What Changes

- **纯逻辑文案与阈值映射（`games/beads/src/systems/clear-panel.ts`）**：
  - 新增常量 `CLEAR_COMBO_MIN_TIER = 2`、`CLEAR_COMBO_TIER2_PREFIX = '一气呵成'`、`CLEAR_COMBO_TIER3_PREFIX = '行云流水'` 及纯函数 `clearComboLabel(maxCombo: number): string`（复用 `systems/sprint.ts::tierForStreak`，零魔法阈值）。
- **局内峰值追踪与事件钩子（`games/beads/src/game/beads-game.ts`、`beads-game-types.ts`）**：
  - `BeadsGame` 新增 `_maxPlaceCombo` 与只读 getter `maxPlaceCombo`：`_armPlaceCombo` 推进 `_placeStreak` 后刷新峰值；`_breakPlaceCombo` **不清零**峰值；`_resetPlaceCombo` 与 `startSprintRun` 清零峰值；`reviveLevel` 保留同局峰值。
  - `level:cleared` 事件 payload 增量追加 `maxCombo: number` 与 `maxComboTier: number`（只增不改既有键）。
- **崩溃快照保值（`games/beads/src/game/crash-snapshot.ts`、`beads-game/crash-snapshot-io.ts`）**：
  - `CrashSnapshot` 追加可选字段 `readonly maxPlaceCombo?: number;`（不升 `CRASH_VERSION = 1`）；`parseCrashSnapshot` 用 `nonNegInt(...) ?? 0` 安全降级老快照与非法值；`CrashSnapshotHost` / `capture()` / `apply()`（置于 `setupLevel` 之后）完整保值。
- **只读快照投影（`games/beads/src/game/state.ts`、`snapshot-shards.ts`、`beads-game/snapshot-projection.ts`）**：
  - `BeadsSnapshot` 新增 `clearMaxCombo: number`（初值 `0`，登记至 `PANEL_SHARD_FIELDS`，不在 `PLAY_SHARD_FIELDS` 内，结构性杜绝局内 HUD 消费）。
  - `SnapshotSource` 新增 `readonly maxPlaceCombo: number`，`projectPanelShard` 原地写入 `s.clearMaxCombo = src.mode === 'normal' ? src.maxPlaceCombo : 0`（热路径零分配）。
- **结算木牌第 4 行排他渲染（`games/beads/src/view/view-model.ts`）**：
  - `drawClearContent` 普通关分支（`else if (critLevel)`）在 `layout.hintY` 按严格优先级单行排他绘制：
    1. `snap.calmMode` → `CALM_SETTLE_HINT`（「从容一局 · 封顶1★」）；
    2. `!snap.revived && snap.clearStars < 3 && gap > 0` → `再快${formatDurationCn(gap)}可得${nextTier}★`；
    3. 其余（3★ 满星 / 续时通关 / `gap === 0`）→ 若 `clearComboLabel(snap.clearMaxCombo)` 非空则绘制该连击小字（同 `layout.hintY` 锚、`GOLD_ACCENT`、`bodyFont(snap.largeText, 'sub')`、`TEXT_SHADOW_DARK`，全量 `frame*` 换算守 K-186）。
  - `zen` / `daily` / `sprint` 结算与 `play-page` 局内 HUD **逐字节零变化**。
- **Cocos 镜像、金样本 §12 登记重抓与单测**：
  - 运行 `pnpm run framework:sync` 自动同步受影响 `games/beads/cocos/assets/scripts/game/**` 镜像（零新增 `src/*.ts`，零 `.meta` 债）。
  - 在 `docs/architecture/ui-architecture-beads.md §12` 新增日期戳视觉变更登记行，并在干净隔离树经 `tests/ui-golden-capture.ts` 官采重抓 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅 `clear` 1 态 `+1 text`，其余 10 态 sha 逐字节零漂移；两件同笔提交过 `check-golden-registration --staged`）。
  - 新增专项测试 `games/beads/tests/combo-clear-display.test.ts`。

---

## 3. 接口、数据与数值契约

### 3.1 数值与文案契约（零新增 `§3` 冻结常量）

完全复用 `games/beads/src/config/tuning/gameplay.ts` §3.10 既有常量 `COMBO_STREAK_TIERS = [2, 4, 7]` 与 `games/beads/src/systems/sprint.ts::tierForStreak(streak)`：

- `games/beads/src/systems/clear-panel.ts` 新增导出：
  ```ts
  /** `[WXG-T-1230]` 结算木牌展示连击小字的最低档位（tier 2 ⇒ streak ≥ COMBO_STREAK_TIERS[1] = 4）。 */
  export const CLEAR_COMBO_MIN_TIER = 2;
  export const CLEAR_COMBO_TIER2_PREFIX = '一气呵成';
  export const CLEAR_COMBO_TIER3_PREFIX = '行云流水';

  /**
   * `[WXG-T-1230 · TODO-P1-S3]` 普通关结算木牌连击小字（不计分、不乘倍率、守 D6）：
   * - `< 4`（tier < 2）或非有限数 ⇒ `''`（不绘制，零命令）；
   * - `4..6`（tier === 2）⇒ `一气呵成 ×N`；
   * - `≥ 7`（tier >= 3）⇒ `行云流水 ×N`。
   */
  export function clearComboLabel(maxCombo: number): string {
    if (!Number.isFinite(maxCombo)) return '';
    const n = Math.floor(maxCombo);
    const tier = tierForStreak(n);
    if (tier < CLEAR_COMBO_MIN_TIER) return '';
    const prefix = tier >= 3 ? CLEAR_COMBO_TIER3_PREFIX : CLEAR_COMBO_TIER2_PREFIX;
    return `${prefix} ×${n}`;
  }
  ```

### 3.2 `BeadsGame`、`BeadsEvents` 与崩溃快照契约

- `games/beads/src/game/beads-game.ts`:
  - `private _maxPlaceCombo = 0;`
  - `get maxPlaceCombo(): number` → 返回 `this._maxPlaceCombo`。
  - `_armPlaceCombo(row, col)`：在 `this._placeStreak += 1;` 后立即写 `if (this._placeStreak > this._maxPlaceCombo) this._maxPlaceCombo = this._placeStreak;`。
  - `_breakPlaceCombo(reason)`：仅清零 `_placeStreak/_placeWindow/_placeTier/_placePendingTier`，**严禁**改动 `_maxPlaceCombo`。
  - `_resetPlaceCombo()`：额外清零 `this._maxPlaceCombo = 0;`。
  - `startSprintRun()`：确保调用 `this._resetPlaceCombo()`（或显式 `this._maxPlaceCombo = 0`），防跨模式残留。
  - `reviveLevel()`：不得清零 `_maxPlaceCombo`（续时属于同一局延续）。
- `games/beads/src/game/beads-game-types.ts`（`BeadsEvents['level:cleared']`）：
  ```ts
  'level:cleared': {
      levelId: string; remaining: number; ratio: number; stars: number;
      elapsedMs: number; taps: number; actions: number; timeTotal: number; firstClear: boolean;
      maxCombo: number; maxComboTier: number;
  };
  ```
  - 发射点 `beads-game.ts`：`maxCombo: game._maxPlaceCombo`、`maxComboTier: tierForStreak(game._maxPlaceCombo)`。
  - `zen` / `daily` / `sprint` / `replaySandbox` 沿用既有隔离门（不发射普通关 `level:cleared`）。
- `games/beads/src/game/crash-snapshot.ts` & `beads-game/crash-snapshot-io.ts`:
  - `CrashSnapshot`：`readonly maxPlaceCombo?: number;`（`CRASH_VERSION` 保持 `1`）。
  - `parseCrashSnapshot`：`const maxPlaceCombo = nonNegInt(raw['maxPlaceCombo']) ?? 0;`（老快照缺字段、负值、小数、字符串、NaN 均降级 `0` 且**不丢整份快照**）。
  - `CrashSnapshotHost`：新增 `maxPlaceCombo: number;`；`beads-game.ts` 宿主接线 `get maxPlaceCombo() { return self._maxPlaceCombo; }` / `set maxPlaceCombo(v: number) { self._maxPlaceCombo = v; }`。
  - `CrashSnapshotIO.capture()`：写入 `maxPlaceCombo: h.maxPlaceCombo`。
  - `CrashSnapshotIO.apply()`：置于 `setupLevel`/`loadStage` **之后**写回 `h.maxPlaceCombo = snapshot.maxPlaceCombo ?? 0;`（防被 `setupLevel` 内的 `_resetPlaceCombo()` 覆盖）。

### 3.3 快照分片与结算面板渲染契约

- `games/beads/src/game/state.ts` & `snapshot-shards.ts` & `beads-game/snapshot-projection.ts`:
  - `BeadsSnapshot` 新增 `clearMaxCombo: number;`（`createPanelShard()` 初值 `0`）。
  - `PANEL_SHARD_FIELDS` 紧接 `'clearElapsed'` 登记 `'clearMaxCombo'`（⛔ 不放 `PLAY_SHARD_FIELDS`）。
  - `SnapshotSource` 新增 `readonly maxPlaceCombo: number;`；`projectPanelShard` 写入 `s.clearMaxCombo = src.mode === 'normal' ? src.maxPlaceCombo : 0;`。
- `games/beads/src/view/view-model.ts::drawClearContent`:
  - 仅在普通关分支（`else if (critLevel)`）第 4 行 `layout.hintY` 执行严格排他逻辑：
    ```ts
    if (snap.calmMode) {
      // 既有一行：CALM_SETTLE_HINT
    } else if (!snap.revived && snap.clearStars < 3) {
      const nextTier = snap.clearStars + 1;
      const need = tierSecondsFor(critLevel.time, nextTier, critLevel.starTierK);
      const gap = Math.max(0, Math.ceil(elapsedRaw - need));
      if (gap > 0) {
        // 既有一行：`再快${formatDurationCn(gap)}可得${nextTier}★`
      } else {
        const comboText = clearComboLabel(snap.clearMaxCombo);
        if (comboText !== '') { /* 同锚同样式绘制 comboText */ }
      }
    } else {
      const comboText = clearComboLabel(snap.clearMaxCombo);
      if (comboText !== '') { /* 同锚同样式绘制 comboText */ }
    }
    ```
  - 样式硬约束：锚点 `(frameX(geo, DESIGN_W / 2), frameY(geo, layout.hintY))`，`fill: GOLD_ACCENT`，`font: frameFont(geo, bodyFont(snap.largeText, 'sub'))`，`align: 'center'`，`baseline: 'middle'`，`shadow: { color: TEXT_SHADOW_DARK, offsetX: frameLen(geo, 1), offsetY: frameLen(geo, -2), blur: frameLen(geo, 1) }`（与差距提示 / 从容提示完全同源，零新增颜色、零改几何、支持 E2 大字号与 opening 动画缩放 K-186）。

---

## 4. 文件变更白名单（Hard Whitelist）

> 严格执行零新增 `games/beads/src/**/*.ts` 文件，规避无编辑器 `.ts.meta` 债。

### 允许新增
- `games/beads/tests/combo-clear-display.test.ts`

### 允许修改
- **beads 源码**：
  - `games/beads/src/systems/clear-panel.ts`
  - `games/beads/src/game/beads-game-types.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/game/crash-snapshot.ts`
  - `games/beads/src/game/beads-game/crash-snapshot-io.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/beads-game/snapshot-projection.ts`
  - `games/beads/src/view/view-model.ts`
- **Cocos 镜像**（仅限 `pnpm run framework:sync` 自动同步与上述 9 份修改源码一一对应的 `.ts` 镜像件）：
  - `games/beads/cocos/assets/scripts/game/**`（对应已修改 `.ts`）
- **金样本 §12 登记与官采夹具**（须同笔提交以通过 `check-golden-registration --staged`）：
  - `docs/architecture/ui-architecture-beads.md`（仅限 §12 追加 1 条日期戳登记行）
  - `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅限 `tests/ui-golden-capture.ts` 干净树官采生成，仅 `clear` 态变）
- **既有测试随迁**（仅当新增 `clearMaxCombo` / `maxCombo` 字段导致构造或断言需适配时）：
  - `games/beads/tests/clear-panel.test.ts`
  - `games/beads/tests/snapshot-shards.test.ts`
  - `games/beads/tests/snapshot-projection.test.ts`
- **交接跟踪**：
  - `production/specs/beads-phase2-combo-clear-display/tasks.md`
  - `production/specs/beads-phase2-combo-clear-display/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**`（L0 契约与框架零改动）
- ⛔ `games/beads/design/gdd/systems-index.md`（本单零新增/修改 §3 冻结常量）
- ⛔ `games/beads/src/game/save-schema.ts` 与 `meta-save-schema.ts`（不升长期存档版本）
- ⛔ `games/beads/src/view/play-page.ts`（普通模式局内零连击/分数 HUD，守 D6）
- ⛔ `games/beads/src/config/tuning/menu.ts`（不改 `CLEAR_CONTENT_BAND` 间距）
- ⛔ `ctx/savings-baseline.json`（禁止顺手改读入基线）
- ⛔ `games/breakout/**` 与任何白名单外业务文件

---

## 5. Out of Scope（明确不做）

- ❌ 不实现 `WXG-T-1236` 工坊手艺印章册的持久化/UI/红点（本单只提供 `level:cleared` 的 `maxCombo` / `maxComboTier` 钩子）
- ❌ 不实现 `WXG-T-1237` 每日备料单或 `WXG-T-1231` 匠人订单
- ❌ 不在普通局内 HUD 显示连击数、分数或倍率（严守 D6）
- ❌ 不修改 `daily` / `zen` / `sprint` 的结算文案（`daily` 保持 `品质分`、`zen` 保持 `无压烫熨完工`、`sprint` 走 `SprintSettlePanel`）
- ❌ 存量/环境红只如实上报，不越界修复（K-243）

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 纯函数档位映射与非法入参防线
- **WHEN** 以 `-1`、`0`、`1`、`2`、`3`、`4`、`6`、`7`、`30`、`4.9`、`NaN`、`Infinity` 调用 `clearComboLabel`
- **THEN** `< 4` 及非有限数一律返回 `''`；`4`→`'一气呵成 ×4'`、`4.9`→`'一气呵成 ×4'`、`6`→`'一气呵成 ×6'`、`7`→`'行云流水 ×7'`、`30`→`'行云流水 ×30'`；文案绝不含分值或倍率字样。

### Scenario 2: 真输入链峰值追踪、断连保留与跨局/跨模式隔离
- **WHEN** 普通关经真输入链连续归位 5 颗（峰值 5），随后故意错色落子或等待超 `COMBO_WINDOW_S` 断连（当前 `_placeStreak` 归 0），再以单颗慢放通关（3★）
- **THEN** `game.maxPlaceCombo === 5`（断连不抹峰值）；`level:cleared` 事件携带 `maxCombo: 5, maxComboTier: 2`；`snap.clearMaxCombo === 5`；结算渲染流在 `layout.hintY` 含 `'一气呵成 ×5'` 且局内 `play-page` 渲染流零连击字样；进入下一关或重开后 `maxPlaceCombo` 归 `0`。
- **WHEN** 在 `zen` / `daily` / `sprint` 模式下通关或切模式
- **THEN** `snap.clearMaxCombo === 0`；`daily` 结算仍显示 `品质分`，`zen` 结算仍显示 `无压烫熨完工`。

### Scenario 3: 结算木牌第 4 行排他优先级与缩放/大字号保真
- **WHEN** 普通关达到 `clearMaxCombo = 8`（`行云流水 ×8`），分别处于：
  1. `calmMode = true`（1★）
  2. `calmMode = false, revived = false, clearStars = 2, gap > 0`
  3. `calmMode = false, revived = true, clearStars = 1`
  4. `calmMode = false, revived = false, clearStars = 3`
- **THEN** ① 仅印 `从容一局 · 封顶1★`（不印连击）；② 仅印 `再快…可得3★`（不印连击）；③ 印 `行云流水 ×8`；④ 印 `行云流水 ×8`；当 `clearMaxCombo = 3` 时 ③④ 均不印第 4 行。
- **WHEN** 在 `largeText = true` 与 `clearPanelModalState = 'opening', clearPanelProgress = 0.5`（`scale ≠ 1`）下渲染 ④
- **THEN** 连击小字字号随 `bodyFont(true, 'sub')` 放大且坐标经 `frameX/frameY/frameLen/frameFont` 同比缩放（守 K-186）。

### Scenario 4: 崩溃恢复保值与老快照兼容
- **WHEN** 普通关连续归位 6 颗（`maxPlaceCombo === 6`）后触发 `onPause` 写崩溃快照，重启恢复并慢放通关（3★）
- **THEN** 恢复后 `game.maxPlaceCombo === 6` 未被 `setupLevel` 清零，通关仍触发 `maxCombo: 6, maxComboTier: 2` 且结算显示 `'一气呵成 ×6'`。
- **WHEN** 读取不含 `maxPlaceCombo` 字段的旧版 `v1` 崩溃快照，或 `maxPlaceCombo: -3 / 'bad'` 非法值快照
- **THEN** `parseCrashSnapshot` 不丢整份快照，安全降级为 `maxPlaceCombo = 0`。

### Scenario 5: 续时同局保值
- **WHEN** 普通关先打出 7 连击后超时，点「继续本关」续时并慢放通关
- **THEN** 续时不清零 `_maxPlaceCombo`，通关结算（`revived === true`）展示 `'行云流水 ×7'` 且 `level:cleared` 携带 `maxCombo: 7, maxComboTier: 3`。

### Scenario 6: 金样本 §12 登记重抓与全量门禁
- **WHEN** 按 §12 先登记后在干净隔离树经 `ui-golden-capture.ts` 官采重抓并跑 `ui-golden.test.ts`、`framework:sync:check`、`check-golden-registration --staged`、`pnpm run verify`
- **THEN** 11 态中**仅 `clear` 态变**（`total +1`、`kinds.text +1`，新增项恰为 `'行云流水 ×30'`），其余 10 态 sha 逐字节全等；全部门禁 0 FAIL。

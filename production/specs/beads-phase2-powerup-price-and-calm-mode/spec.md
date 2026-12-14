# 阶段 2 首单：道具价格梯度落码（150/80/60）与从容一局 Spec

- **Feature**: `beads-phase2-powerup-price-and-calm-mode`
- **Task ID**: `WXG-T-1270`（收编 `WXG-T-1228` 道具价格梯度工程落码 + `WXG-T-1232` 从容一局）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（阶段 2 核心玩法打磨首单，统筹数值文档 §3 + 玩法系统 + 面板视图 + 测试回归）
- **Base Commit**: `c20f4e25709b013cfaa63f5fda3b3e01f7df98aa`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3.5 / §3.6 / §3.7`（冻结常量唯一真源，本单升至 **v2.23**）
  - `games/beads/design/proposals/sec3-6-powerup-price-gradient-change.md`（WXG-T-1228 变更单，D-3 已拍板）
  - `production/qa/beads/phase1-p0-bot-sim-20261210.md`（WXG-T-1242 207 关全池 Bot 仿真报告 §1 & §3）
  - `production/plans/2026-12-10-beads-phase1-gameplay-gap-and-strategy.md`（D-3 / D-6 已拍板）
  - `docs/architecture/control-manifest.md`（L1–L6、热路径零分配、§20 UI 架构守则）
  - `knowledge/lessons/`: `K-038`（真输入链单测）、`K-046`（领号防撞）、`K-053`（冻结改判划线留档）、`K-174`（禁止双真源，标量进机械门）、`K-186`（整体缩放换算）、`K-190`（§3 + changelog + 落码同批三件套）、`K-243`（存量/环境红只报不修）、`K-245`（复用快照多帧隔离）

---

## 1. Why

将 2026-12-10 已获用户拍板且经 207 关 Bot 仿真通过的两项核心玩法打磨落到生产代码：
1. **道具价格梯度（D-3 / `WXG-T-1228`）**：源码 [gameplay.ts](../../games/beads/src/config/tuning/gameplay.ts) 仍为三件统一 `POWERUP_BUY_PRICE = 100`，导致熨贴片严格支配另两件；落码为 **熨贴片 150 / 抖豆筛 80 / 扫豆刷 60**，使三件豆/颗极值比由 `2.85×` 收敛至 `1.14×` 且全池 207 关零「赚豆」违例。
2. **从容一局（D-6 / `WXG-T-1232`）**：同一普通关连续超时失败 2 次后，在失败弹窗提供可选「从容一局」重开入口（本局 1★ 时钟 `×1.20` 且受 `LEVEL_TIME_MAX = 1200` 钳制，过关星级硬封顶 1★，零额外豆/免费道具），缓解难关流失同时保护 2★/3★ 荣誉。

---

## 2. What Changes

- **文档先行（AGENTS.md §4 + K-190）**：
  - `games/beads/design/gdd/systems-index.md`（头注升 `v2.23`、§3.5/§3.6/§3.7 冻结行）+ `systems-index-changelog.md`
  - `games/beads/design/gdd/powerups-v2.md`（§5.3 追加 §5.3-h 引用本梯度与 207 关结论，§5.3-g 按 K-053 留档）
  - `games/beads/design/proposals/sec3-6-powerup-price-gradient-change.md`（状态更新为已采纳 `v2.23`）
- **Part A · 道具价格梯度**：
  - `games/beads/src/config/tuning/gameplay.ts`：退役 `POWERUP_BUY_PRICE`，新增 3 个原子常量与冻结查表 `POWERUP_BUY_PRICES`，`powerupBuyPrice(type)` 改为查表返回。
  - `games/beads/src/config/copy-tokens.ts`：订正 `:68` 注释旧价 `20/30/45` → `150/80/60`。
- **Part B · 从容一局**：
  - `games/beads/src/config/tuning/gameplay.ts`：新增 3 个原子常量 + 纯函数 `calmSecondsFor(levelTime, starTierK?)`；`computeClearStars(..., calmMode = false)` 支持 1★ 硬封顶。
  - `games/beads/src/game/beads-game.ts`：维护纯内存连败计数（`_failStreakLevelKey` / `_failStreakCount`）与当局限态 `_calmMode`；`retryLevel(calmMode = false)` 支持以从容一局重启（仅当 `calmOfferAvailable` 时放行，否则静默退回普通重开）；普通模式超时递增连败，过关或切关清零；`daily`/`zen`/`sprint`/`replaySandbox` 恒不触发。
  - `games/beads/src/game/crash-snapshot.ts` & `games/beads/src/game/beads-game/crash-snapshot-io.ts`：追加可选字段 `calmMode?: boolean`（缺省 `false`，不升 `CRASH_VERSION`），防止杀进程恢复绕过 1★ 封顶。
  - `games/beads/src/game/state.ts`、`snapshot-shards.ts`、`beads-game/snapshot-projection.ts`：新增 `calmMode`（`play` 片）与 `calmOfferAvailable`（`panel` 片），保持扁平零分配投影。
  - `games/beads/src/systems/fail-panel.ts`、`game/beads-game/panel-router.ts`、`game/beads-game/control-map.ts`、`view/timeout-view-model.ts`、`view/timeout-view.ts`：连败 ≥ 2 次（`calmOfferAvailable === true`）时在失败面板展示「从容一局」可选按钮并同源命中；`calmOfferAvailable === false` 时布局与命令流**逐字节零变化**。
  - `games/beads/src/view/play-page.ts` & `games/beads/src/view/view-model.ts`：仅当 `snap.calmMode === true` 时，对局顶栏关标附加 `· 从容一局`、过关结算页提示行改为 `从容一局 · 封顶1★`（替代「再快 X 秒可得 N★」）；`snap.calmMode === false` 时**逐字节零变化**。
- **Cocos 镜像与测试**：
  - 通过 `pnpm run framework:sync` 自动同步受影响 `games/beads/cocos/assets/scripts/game/**` 镜像（零新增 `src/*.ts`，零 `.meta` 债）。
  - 更新 `games/beads/tests/powerups.test.ts`、`powerup-buy-confirm.test.ts`、`snapshot-shards.test.ts`（如需），并新增 `games/beads/tests/powerup-price-and-calm-mode.test.ts`。

---

## 3. 接口、数据与数值契约

### 3.1 冻结常量（全部标量化，纳入 `check:frozen-values` A/B 面硬守）

均落点于 `games/beads/src/config/tuning/gameplay.ts`（经 `config/tuning.ts` barrel 导出）并与 `systems-index.md` **v2.23** 逐字对齐：

- **§3.6 道具单价（退役 `POWERUP_BUY_PRICE` 按 K-053 划线留档）**：
  - `export const POWERUP_BUY_PRICE_WINDOW = 150;`
  - `export const POWERUP_BUY_PRICE_RANDOM = 80;`
  - `export const POWERUP_BUY_PRICE_TRAY = 60;`
  - `export const POWERUP_BUY_PRICES: Readonly<Record<PowerupType, number>> = Object.freeze({ windowRestore: POWERUP_BUY_PRICE_WINDOW, randomRestore: POWERUP_BUY_PRICE_RANDOM, trayRestore: POWERUP_BUY_PRICE_TRAY });`
  - `export function powerupBuyPrice(type: PowerupType): number` → 返回 `POWERUP_BUY_PRICES[type]`。
- **§3.5 / §3.7 从容一局**：
  - `export const CALM_MODE_FAIL_STREAK = 2;`（同普通关连续超时失败触发阈值）
  - `export const CALM_MODE_TIME_MULTIPLIER = 1.2;`（1★ 时钟放大倍率）
  - `export const CALM_MODE_STAR_CAP = 1;`（从容一局过关星级硬封顶）

### 3.2 纯函数与核心逻辑契约

- `games/beads/src/config/tuning/gameplay.ts`:
  - `export function calmSecondsFor(levelTime: number, starTierK?: readonly number[]): number`
    - 精确公式：`Math.min(Math.round(tierSecondsFor(levelTime, 1, starTierK) * CALM_MODE_TIME_MULTIPLIER), LEVEL_TIME_MAX)`。
    - ⛔ 只作运行时局内时钟缩放，绝不改写关卡 JSON `time` 字段，亦不受未来 LV-04 普通关入关 600s 候选顶拦断。
  - `export function computeClearStars(remaining: number, total: number, levelTime: number, tier: number, revived = false, starTierK?: readonly number[], calmMode = false): { ratio: number; stars: number }`
    - 当 `calmMode === true`：直接返回 `{ ratio, stars: CALM_MODE_STAR_CAP }`（优先级高于 `revived` 与用时三线；`ratio` 计算方式不变）。
- `games/beads/src/game/beads-game.ts`:
  - `get calmMode(): boolean`（只读：当前局是否为从容一局）
  - `get calmOfferAvailable(): boolean`（只读：`this._mode === 'normal' && !this._replaySandbox && this._failStreakLevelKey !== '' && this._failStreakLevelKey === currentKey && this._failStreakCount >= CALM_MODE_FAIL_STREAK`）
  - `retryLevel(calmMode = false): boolean`
    - `const useCalm = calmMode && this.calmOfferAvailable;`（禁止外部未达连败阈值时强开从容一局；仅 `mode === 'normal'` 可用）。
    - 开启从容局时：`this._calmMode = true`、`this._tierThisLevel = 1`、时钟 = `calmSecondsFor(level.time, level.starTierK)`（`_debugPlaytest` 倍率叠在其上）；开启普通局或换关（`goToLevel` / `startNormal` / `nextLevel` / `startDailyRun` / `startZenRun` / `startSprintRun`）一律置 `this._calmMode = false`。
    - 连败记账（纯内存，不入长期存档 `save-schema.ts`）：
      - 仅 `mode === 'normal' && !this._replaySandbox` 进 `game-over` 时更新：若 `currentKey === _failStreakLevelKey` 则 `_failStreakCount += 1`，否则 `_failStreakLevelKey = currentKey; _failStreakCount = 1`。
      - 过关（`level-clear`）清零 `_failStreakCount = 0; _failStreakLevelKey = ''`；装配新关且 `currentKey !== _failStreakLevelKey` 时清零。
      - 从容一局内再次超时失败 ⇒ 保持连败递增（玩家仍可再次选择从容一局，不会卡死）。
- `games/beads/src/game/crash-snapshot.ts` & `crash-snapshot-io.ts`:
  - `CrashSnapshot` 追加可选只读字段 `readonly calmMode?: boolean;`；`CrashSnapshotHost` 增加 `calmMode: boolean;`。
  - `read()` 校验：`calmMode` 缺省视为 `false`，非布尔非法值降级 `false`（不丢整份快照，不升 `CRASH_VERSION`）。
  - `capture()` 写入 `calmMode: this._host.calmMode`；`apply()` 写回 `this._host.calmMode = snapshot.calmMode === true`（置于 `setupLevel` 之后防被重置覆盖）。
- `games/beads/src/game/state.ts` & `snapshot-shards.ts` & `snapshot-projection.ts`:
  - `BeadsSnapshot` 新增：`calmMode: boolean`（登记至 `PLAY_SHARD_FIELDS`）、`calmOfferAvailable: boolean`（登记至 `PANEL_SHARD_FIELDS`），初值均为 `false`。
  - `SnapshotSource` 新增对应只读 getter，投影原地写入零分配。

### 3.3 失败面板与视图契约（同源几何 + 金样零漂移）

- `games/beads/src/systems/fail-panel.ts`:
  - `export type FailPanelAction = 'revive' | 'calm-retry' | 'retry' | 'menu' | 'dismiss';`
  - `export const FAIL_CALM_BTN_LABEL = '从容一局';`
  - `export const FAIL_CALM_BTN_HINT = '时长+20% · 封顶1★';`
  - `export function failPanelLayout(reviveAvailable: boolean, calmOfferAvailable = false): FailPanelLayout`
    - 缓存键扩展为 `reviveAvailable × calmOfferAvailable` 4 槽（按 `liveDesignHeight()` 失效，热路径零分配）。
    - **`calmOfferAvailable === false`**：返回结果与既有实现**逐像素全等**（保证 `ui-golden` `fail` 态与所有既有单测零漂移）。
    - **`calmOfferAvailable === true`**：
      - 当 `reviveAvailable === false`：模版切 `'medium'`（底双钮「重试本关 / 回主菜单」不变），在 `content` 区垂直居中放 `id: 'calm-retry'` 按钮（尺寸复用 `TIMEOUT_GEO.continueBtn` 或 `w = min(426, content.w - 16), h = 136`，热区 ≥ `TOUCH_MIN = 88`），与底双钮零重叠；
      - 当 `reviveAvailable === true`：模版用 `'medium'`，`content` 区（高 292）上放 `revive` 按钮（高 `154`，顶距 `12`），下放 `calm-retry` 按钮（高 `96 ≥ 88`，间隔 `18`，总高 `12+154+18+96 = 280 ≤ 292`），两者互不重叠且全部落在 `content` 内。
  - `export function hitFailPanel(x: number, y: number, reviveAvailable: boolean, calmOfferAvailable = false): FailPanelAction | null`
  - `failPanelLabel('calm-retry')` 返回 `FAIL_CALM_BTN_LABEL`。
- `games/beads/src/game/beads-game/panel-router.ts` & `control-map.ts`:
  - `PanelRouterHost` 新增 `readonly calmOfferAvailable: boolean` 与 `retryLevelCalm(): void`（接线 `self.retryLevel(true)`）；`ControlMapHost` 新增 `readonly calmOfferAvailable: boolean`。
  - `hitFailPanel` 透传 `calmOfferAvailable`；路由新增 `action === 'calm-retry'` 分支（先播 `AUDIO_CLIP_UI_TAP` 再调 `h.retryLevelCalm()`）。
- `games/beads/src/view/timeout-view-model.ts` & `timeout-view.ts`:
  - `createTimeoutViewModel` 的 `buttons` 预分配槽从 `3` 扩为 `4`（覆盖 `revive` + `calm-retry` + `retry` + `menu` 最多 4 钮，热路径零分配）。
  - `TimeoutViewModel` 新增 `readonly calmOfferAvailable: boolean`，模版档位改用 `vm.reviveAvailable || vm.calmOfferAvailable ? 'medium' : 'short'`。
  - `drawTimeoutContentLeg` 中绘制所有非底行的内容钮（`revive` / `calm-retry`）；`calm-retry` 使用暖木/柔和色板令牌（`palette.hintBlue` 或 `WOOD_CONTROL_INK`，⛔ 禁止裸 hex）+ 主行 `从容一局` + 副行 `时长+20% · 封顶1★`，全部经 `frameX/frameY/frameLen/frameFont` 换算（K-186）。
- `games/beads/src/view/play-page.ts` & `games/beads/src/view/view-model.ts`:
  - `play-page.ts`：仅当 `snap.calmMode && snap.mode === 'normal'` 时，在 `levelText` 末尾追加 ` · 从容一局`；`calmMode === false` 时分支零进入、指令流逐字节不变。
  - `view-model.ts::drawClearContent`：当 `snap.calmMode` 为真时，跳过「再快 X 秒可得 N★」，在 `layout.hintY` 绘制 `从容一局 · 封顶1★`（色取 `GOLD_ACCENT`、影取 `TEXT_SHADOW_DARK`，经 `frame*` 换算）。

---

## 4. 文件变更白名单（Hard Whitelist）

> 严格执行零新增 `games/beads/src/**/*.ts` 文件，规避无编辑器 `.ts.meta` 债。

### 允许新增
- `games/beads/tests/powerup-price-and-calm-mode.test.ts`

### 允许修改
- **文档与冻结真源**：
  - `games/beads/design/gdd/systems-index.md`
  - `games/beads/design/gdd/systems-index-changelog.md`
  - `games/beads/design/gdd/powerups-v2.md`
  - `games/beads/design/proposals/sec3-6-powerup-price-gradient-change.md`
- **beads 源码**：
  - `games/beads/src/config/tuning/gameplay.ts`
  - `games/beads/src/config/copy-tokens.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/snapshot-shards.ts`
  - `games/beads/src/game/crash-snapshot.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/game/beads-game/crash-snapshot-io.ts`
  - `games/beads/src/game/beads-game/snapshot-projection.ts`
  - `games/beads/src/game/beads-game/panel-router.ts`
  - `games/beads/src/game/beads-game/control-map.ts`
  - `games/beads/src/systems/fail-panel.ts`
  - `games/beads/src/view/timeout-view-model.ts`
  - `games/beads/src/view/timeout-view.ts`
  - `games/beads/src/view/play-page.ts`
  - `games/beads/src/view/view-model.ts`
- **Cocos 镜像**（仅限 `pnpm run framework:sync` 自动同步与上述修改文件一一对应的 `.ts` 镜像件）：
  - `games/beads/cocos/assets/scripts/game/**`（对应已修改 `.ts`）
- **既有测试随迁**：
  - `games/beads/tests/powerups.test.ts`
  - `games/beads/tests/powerup-buy-confirm.test.ts`
  - `games/beads/tests/snapshot-shards.test.ts`（仅当其精确计数断言需随新增 2 字段更新）
  - `games/beads/tests/snapshot-projection.test.ts`（仅当其枚举断言需随新增 2 字段更新）
  - `games/beads/tests/timeout-view.test.ts` / `games/beads/tests/revive.test.ts`（仅当断言需兼容 4 槽或新 action）
- **交接跟踪**：
  - `production/specs/beads-phase2-powerup-price-and-calm-mode/tasks.md`
  - `production/specs/beads-phase2-powerup-price-and-calm-mode/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**`（L0 契约与框架零改动）
- ⛔ `games/beads/src/game/save-schema.ts` 与 `meta-save-schema.ts`（不升存档版本）
- ⛔ `games/beads/design/levels/**`（从容时钟绝不写回关卡 JSON）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（本单默认态零视觉漂移，禁止手改或重抓金样）
- ⛔ `games/breakout/**` 与任何白名单外业务文件

---

## 5. Out of Scope（明确不做）

- ❌ 不做菜单详情页/主界面入口的从容模式切换开关（仅在同关连败 2 次后的失败弹窗提供，减少菜单复杂度）
- ❌ 不将连败计数持久化进长期存档或云同步（纯会话内存态，避免改 `SAVE_VERSION` 与云合并冲突）
- ❌ 不改道具免费次数（保持账号级永久每型 1 次）、不恢复每关购买次数上限、不改道具作用机制
- ❌ 不做阶段 2 后续项（音频尾单 `1185/1188`、连击结算展示 `1230`、匠人订单 `1231`、倒计时校准 `DEV-03`）
- ❌ 存量/环境红（如本地未构建导致 `check:size` SKIP）只如实上报，不越界修复（K-243）

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 道具价格梯度全链扣款与边界（Part A）
- **WHEN** 玩家账号级永久免费次数已用尽，分别尝试购买 `windowRestore` / `randomRestore` / `trayRestore`
- **THEN** `powerupBuyPrice` 分别返回 `150` / `80` / `60`；确认弹窗价格文案分别展示 `150` / `80` / `60`；钱包扣款精确对应 `150` / `80` / `60`；余额为 `149` 买熨贴片被拒（余额不变、面板不关），余额为 `80` 买抖豆筛成功、余额为 `59` 买扫豆刷被拒。

### Scenario 2: 从容一局触发条件与普通重开隔离（Part B 主路径）
- **WHEN** 同一普通关第 1 次超时失败
- **THEN** `calmOfferAvailable === false`，失败面板布局与按钮数量与改动前逐字节一致。
- **WHEN** 玩家点普通「重试本关」后在同一关第 2 次超时失败
- **THEN** `calmOfferAvailable === true`，失败面板出现「从容一局」按钮（且在 `reviveAvailable=false` 与 `reviveAvailable=true` 两档下均与既有按钮零重叠、热区 ≥ 88px）。
- **WHEN** 玩家经真输入链（`tapDesign` 命中 `calm-retry` 矩形，K-038）点击「从容一局」
- **THEN** 扣 1 心进入本局，`snap.calmMode === true`，倒计时总长 = `calmSecondsFor(level.time, level.starTierK)`（即 `min(round(T₁ × 1.2), 1200)`），顶栏关标含 `从容一局`。

### Scenario 3: 从容一局 1★ 硬封顶与零额外奖励
- **WHEN** 玩家在从容一局中以极快速度（实际用时远小于 3★ 线）通关
- **THEN** `computeClearStars` 返回 `stars === 1`（硬封顶，不可跳 2★/3★）；结算发豆只发 1★ 档对应豆（无额外豆/免费道具）；结算面板显示 `从容一局 · 封顶1★` 而非「再快 X 秒可得 2★」；通关后连败计数归零，下一局 `calmMode === false`。

### Scenario 4: 边界、模式隔离与结构硬顶
- **WHEN** 关卡 `time = 1100`（如超长测试关）开启从容一局
- **THEN** `calmSecondsFor(1100)` 返回 `1200`（严格钳制于 `LEVEL_TIME_MAX`，不越界）；`L00206`（`time = 569`）返回 `683`（正常运行时生效，不触发 600s 截断）。
- **WHEN** 玩家在 `daily` / `zen` / `sprint` 模式下连败 ≥ 2 次，或在普通关连败 1 次后切换至另一关再失败 1 次，或未达连败 2 次时直接调用 `game.retryLevel(true)`
- **THEN** `calmOfferAvailable` 恒为 `false`，不得开启从容一局（`retryLevel(true)` 静默按普通局启动，`calmMode === false`）。

### Scenario 5: 崩溃恢复防绕过与老快照兼容
- **WHEN** 玩家在从容一局中途触发 `onPause` 写崩溃快照并重启恢复，再以极快速度通关
- **THEN** 恢复后 `game.calmMode === true` 保留，通关仍硬封顶 1★；读取不含 `calmMode` 字段的旧版 `v1` 崩溃快照时安全降级 `calmMode = false` 且不丢档。

### Scenario 6: 金样零漂移与机械门全绿
- **WHEN** 运行全量 `ui-golden.test.ts`、`check:frozen-values`、`framework:sync:check` 与 `pnpm run verify`
- **THEN** `ui-golden` 13/13 零漂移（夹具零改动），`check:frozen-values` A/B 面纳入全部 6 个新标量常量且零红，全部门禁通过。

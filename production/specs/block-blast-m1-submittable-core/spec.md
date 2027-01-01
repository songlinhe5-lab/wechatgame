# Block Blast M1（可提审核心闭环）Spec

- **Feature**: `block-blast-m1-submittable-core`
- **Task ID**: `WXG-T-1511`
- **Target**: `block-blast`
- **Orchestration Mode**: `跨域编排子包`（上游 `mvp-prd.md` v1.1、`systems-index.md` v1.2、`art-bible.md` v1.3 已冻结；M2 果冻动效/PCM 音频、M3 框架商业化收口各独立成包）
- **Base Commit**: `7cff18b654612359935f58ad30d4b0ab83aeb19e`
- **Authoritative Sources**:
  - `games/block-blast/design/gdd/mvp-prd.md`（v1.1 定稿）
  - `games/block-blast/design/gdd/systems-index.md`（v1.2，§3 冻结常量唯一真源）
  - `games/block-blast/art/art-bible.md`（v1.3 深海青黛果冻版）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配、色值集中）
  - `knowledge/lessons/`：`K-012`（冻结常量 SSOT）、`K-046`（领号防撞）、`K-089`（守卫可红）、`K-124`（安全区接口优先，禁 `max(常量, 接口值)`）、`K-151`（存档兼容迁移勿静默清历史）
- **上下文读取预算声明**：`mvp-prd.md`（≈2.3k tok）+ `systems-index.md`（≈2.2k tok）+ `art-bible.md`（≈2.3k tok）+ `src/config/tuning.ts`（≈0.9k tok）+ `src/core/{types,GameCore,PieceGenerator,BoardModel,PieceCatalog}.ts`（≈5.5k tok）+ `src/view/{Layout,SkinPainter,palette}.ts`（≈2.5k tok）+ `src/config/skins/{board-mats,block-styles,registry}.ts`（≈2.6k tok）+ `src/game/block-blast-game.ts`（≈7.5k tok）≈ **总 25.8k tok**（远低于 60k，无需分段）

## 1. Why

实现 `mvp-prd.md` v1.1 的 **M1（可提审核心闭环）**，一次性闭合动态发牌 `runStartBestScore` Bug、双层本地持久化、首局 17 格 3 步自然引导、道具/复活边界漏洞、深海青黛玻璃正式视觉、隐藏换肤入口与胶囊安全区自适应，并重跑 1000 局压测刷新基线，使工程可立即截取 4 张正式纯中文画面提交微信备案。

## 2. What Changes

- **Core 规则、引导与零拷贝查询**：
  - 新增 `games/block-blast/src/core/TutorialPreset.ts`：定义经数学验证的 17 格预置盘与固定首轮 3 块引导步表。
  - 修改 `games/block-blast/src/core/types.ts`：`SAVE_SCHEMA_VERSION` 升至 `2`（兼容迁移 `1`），扩展 `MoveResult`、`PowerUpResult`、`GameSaveState`、`ReadonlyRunState`、`IGameCore`。
  - 修改 `games/block-blast/src/core/PieceGenerator.ts`：支持 `runStartBestScore`、`rescueBufferPending` 缓冲与 `flow` 期 `FLOW_DOUBLE_CLEAR_PROB` 双消优先。
  - 修改 `games/block-blast/src/core/GameCore.ts`：落地 `startTutorialGame()`、v1→v2 存档迁移、`ALL_CLEAR_BONUS`、破纪录标记、换一换/复活边界防护、3 位 `trayPlaceableMask` 缓存与零拷贝只读访问器。
- **双层持久化与 K-124 安全区**：
  - 新增 `games/block-blast/src/game/ProfileStore.ts`：管理账号级档案 `PlayerProfile`（与局内残局解耦）。
  - 修改 `games/block-blast/src/view/Layout.ts`：新增 `resolveTopSafeInset()`，严格遵循 K-124（接口有效只信接口，无效才回落 `DEFAULT_TOP_SAFE_INSET`）。
- **深海青黛正式视觉与 4 态 UI**：
  - 修改 `games/block-blast/src/config/skins/board-mats.ts` 与 `block-styles.ts`：同步 `art-bible.md` v1.3 深海青黛玻璃色值与果冻 `radiusRatio = 0.22`。
  - 修改 `games/block-blast/src/game/block-blast-game.ts`：扩为 4 态路由（`title | playing | revive | gameover`），接 `ProfileStore`、隐藏正式包换肤入口、补静音/重开/分享、破纪录临门提示、首局引导呼吸虚线框与零 `exportSave()` 渲染。
  - 修改 `games/block-blast/src/index.ts` 与 `dev/harness/block-blast-harness.ts`（仅透传 `?debugSkins=1`）。
- **测试、压测与镜像同步**：
  - 新增聚焦单测 `tests/m1-core-pacing-tutorial.test.ts` 与 `tests/m1-profile-layout-screen.test.ts`（各 ≤ 400L）；按需适配 `tests/core.test.ts`。
  - 重跑 1000 局压测更新 `systems-index.md §5` 与 `§6` 复验注记，并执行 `pnpm run framework:sync` 同步 `cocos/assets/scripts/game/**`。

## 3. 接口、数据与数值契约

1. **`games/block-blast/src/core/TutorialPreset.ts`（新增）**
   - `export interface TutorialGuideStep { readonly trayIndex: number; readonly pieceId: string; readonly targetRow: number; readonly targetCol: number; }`
   - `export const TUTORIAL_INITIAL_BOARD: readonly (readonly CellValue[])[]`（8×8，17 格：row 2 cols `[0,1,5,6,7]` 填 `4`；row 4 & 5 cols `[0,1,2,5,6,7]` 填 `5`；其余 `0`）
   - `export const TUTORIAL_INITIAL_TRAY: readonly TraySlot[]`（`bar_1x3 (colorId:4)`、`sq_2x2 (colorId:5)`、`bar_1x2 (colorId:2)`）
   - `export const TUTORIAL_GUIDE_STEPS: readonly TutorialGuideStep[]`（Step 0: `trayIndex:0, pieceId:'bar_1x3', targetRow:2, targetCol:2`；Step 1: `trayIndex:1, pieceId:'sq_2x2', targetRow:4, targetCol:3`）

2. **`games/block-blast/src/core/types.ts`（修改）**
   - `export const SAVE_SCHEMA_VERSION = 2;`
   - `export const LEGACY_SAVE_SCHEMA_VERSION = 1;`
   - `MoveResult` 新增 `readonly allClear: boolean; readonly brokeRecord: boolean;`
   - `PowerUpResult.reason` 扩展为 `'revive_limit_reached' | 'not_game_over' | 'game_over' | 'refresh_limit_reached'`
   - `GameSaveState` 新增 `readonly runStartBestScore: number; readonly refreshesUsedInRun: number; readonly rescueBufferPending: number; readonly isTutorialRun: boolean; readonly tutorialStep: number;`
   - 新增 `export interface ReadonlyRunState`：`score, bestScore, runStartBestScore, combo, streakClearRounds, round, revivesUsed, maxRevivesPerRun, refreshesUsedInRun, isGameOver, pacingPhase, isTutorialRun, tutorialStep`
   - `IGameCore` 新增：
     - `startTutorialGame(seed?: string | number): GameSaveState`
     - `getCell(row: number, col: number): CellValue`
     - `getTraySlot(index: number): TraySlot | null`
     - `isSlotPlaceable(index: number): boolean`
     - `getRunState(): ReadonlyRunState`

3. **`games/block-blast/src/core/PieceGenerator.ts`（修改）**
   - `PacingContext` 新增 `readonly runStartBestScore?: number; readonly rescueBufferPending?: number;`（`bestScore` 保留兼容；裁决 `monetize` 优先读 `runStartBestScore`，缺省回落 `bestScore ?? 0`）
   - `determinePacingPhase(ctx)` 优先级：
     1. `(ctx.rescueBufferPending ?? 0) > 0` → `'rescue'`（复活缓冲优先于 `monetize`）
     2. `baseBest >= NEAR_BEST_MIN_SCORE && ctx.score >= baseBest * MONETIZE_BEST_RATIO` 或 `ctx.round >= MONETIZE_ROUND_THRESHOLD` → `'monetize'`
     3. 其余保持 §3.3 顺序（`rescue → flow → opening → flow`）
   - `pickClearHelper(board, rng, phase)`：`phase === 'flow'` 且存在 `bestClearPotential >= 2` 候选项时，以 `FLOW_DOUBLE_CLEAR_PROB`（`0.65`）优先选双消解牌，否则回落任意 `bestClearPotential > 0` 候选项。

4. **`games/block-blast/src/core/GameCore.ts`（修改）**
   - `startNewGame` 锁定 `runStartBestScore = bestScore`；`startTutorialGame` 载入 `TUTORIAL_INITIAL_BOARD`/`TUTORIAL_INITIAL_TRAY` 并置 `isTutorialRun = true, tutorialStep = 0`。
   - `loadSave` 兼容 `version === 1`（安全回填 v2 默认字段，不丢历史）与 `version === 2`；其它版本抛错。
   - `placePiece`：全空追加固定 `ALL_CLEAR_BONUS`（不乘 `combo`）；首次超 `runStartBestScore`（且 `>= NEAR_BEST_MIN_SCORE`）置 `brokeRecord = true`；引导模式命中 `TUTORIAL_GUIDE_STEPS[tutorialStep]` 则步进，偏离则置 `isTutorialRun = false, tutorialStep = TUTORIAL_GUIDE_STEPS.length`；每次落子/补牌刷新 3 位 `trayPlaceableMask`；常规 `dealNextTray(false)` 消耗 `rescueBufferPending`（复活当次 `dealNextTray(true)` 不提前扣减）。
   - `applyPowerUp('refresh_tray')`：死局拒（`'game_over'`）；超 `MAX_REFRESH_PER_RUN` 拒（`'refresh_limit_reached'`）；成功时 `refreshesUsedInRun += 1`、`movesInCurrentTray = 0`、`dealNextTray(true)`。
   - `applyPowerUp('revive_clear_3x3')`：成功时清空中心 3×3、`revivesUsed += 1`、`isGameOver = false`、`movesInCurrentTray = 0`、`rescueBufferPending = REVIVE_RESCUE_BUFFER_ROUNDS`、`dealNextTray(true)`。

5. **`games/block-blast/src/game/ProfileStore.ts`（新增）**
   - `export const PROFILE_STORAGE_KEY = 'block-blast:profile:v1';`
   - `export const RUN_STORAGE_KEY = 'block-blast:run:v1';`
   - `export const LEGACY_RUN_STORAGE_KEY = 'block-blast:save:v1';`
   - `export interface PlayerProfile { readonly version: 1; readonly bestScore: number; readonly tutorialCompleted: boolean; readonly freeRefreshUsed: boolean; readonly muted: boolean; readonly reducedMotion: boolean; readonly completedGames: number; readonly lastInterstitialAtMs: number; }`
   - `export function createDefaultProfile(): PlayerProfile`
   - `export function loadProfile(storage: Storage): PlayerProfile`（损坏 JSON / 缺字段 / 负数安全清洗）
   - `export function saveProfile(storage: Storage, profile: PlayerProfile): void`

6. **`games/block-blast/src/view/Layout.ts`（修改）**
   - `export function resolveTopSafeInset(capsuleBottomDp: number | null | undefined, safeAreaTopDp: number | null | undefined, windowWidthDp: number): number`
   - 严格遵守 `K-124`：若 `capsuleBottomDp > 0 && windowWidthDp > 0` ⇒ `Math.round(capsuleBottomDp * (DESIGN_W / windowWidthDp)) + 12`；否则若 `safeAreaTopDp > 0 && windowWidthDp > 0` ⇒ `Math.round(safeAreaTopDp * (DESIGN_W / windowWidthDp)) + 12`；仅两者均无效时回落 `DEFAULT_TOP_SAFE_INSET`（⛔ 禁 `Math.max(DEFAULT_TOP_SAFE_INSET, ...)`）。

7. **`games/block-blast/src/config/skins/board-mats.ts` & `block-styles.ts`（修改）**
   - `DEEP_SEA_MAT` 对齐 `art-bible.md` v1.3：`label: '深海青黛玻璃'`、`background: '#0B222E'`、`boardFrame: '#102E3D'`、`cellEmpty: '#163B4D'`、`cellGridLine: '#0D2533'`、`trayBackground: '#0F2A38'`、`textPrimary: '#F2FAFF'`、`textMuted: '#92B9CC'` 及配套青黛描边/弹窗/次按钮色。
   - `JELLY_STYLE`：`pieceColors[0] = '#163B4D'`、`radiusRatio = 0.22`。

8. **`games/block-blast/src/game/block-blast-game.ts`（修改）**
   - `export type BlockBlastScreen = 'title' | 'playing' | 'revive' | 'gameover';`
   - `BlockBlastGameOptions` 新增 `readonly showDebugSkinControls?: boolean;`（默认 `false`）；`onRequestRewardedAd` 扩展为 `(placement: RewardedAdPlacement, onGranted: () => void, onCancelled?: () => void) => void`（兼容 2 参调用）。
   - 接入 `ProfileStore`（兼容读取旧键 `block-blast:save:v1` 并写回 `block-blast:run:v1`）；首局引导仅看 `!profile.tutorialCompleted`；首次免费换一换仅看 `!profile.freeRefreshUsed`；死局进 `'revive'`（`REVIVE_COUNTDOWN_S`，点复活进入 `adPending` 暂停倒计时，取消/失败重置为 `REVIVE_RESUME_COUNTDOWN_S` 并给轻提示）；归零/放弃/无次数进 `'gameover'`（得分、最高分、「分享战绩」调 `services.share?.(...)`、「再来一局」）；正式版隐藏首页与 HUD 换肤胶囊（保留 `cycleBoardMat`/`cycleBlockStyle` 公共 API）；HUD 右上提供 `换一换` + `静音` + `重开`，首页提供 `静音`；`renderPlayingScreen` 改用 `core.getCell`/`getTraySlot`/`isSlotPlaceable`/`getRunState` 零 `exportSave()`；破纪录临门提示（`runStartBestScore >= NEAR_BEST_MIN_SCORE` 且 `85%..99%`）与首局引导呼吸虚线框（拖起即隐）。

9. **数值与色板真源**：全部引用 `src/config/tuning.ts`（对齐 `systems-index.md §3` v1.2）；色值仅允许写在 `src/config/skins/**` 与 `src/view/palette.ts`，业务文件零裸 `#rrggbb`。
   - **测试与切片契约**：新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/block-blast/src/core/TutorialPreset.ts`
- `games/block-blast/src/game/ProfileStore.ts`
- `games/block-blast/tests/m1-core-pacing-tutorial.test.ts`
- `games/block-blast/tests/m1-profile-layout-screen.test.ts`

### 允许修改
- `games/block-blast/src/core/types.ts`
- `games/block-blast/src/core/PieceGenerator.ts`
- `games/block-blast/src/core/GameCore.ts`
- `games/block-blast/src/view/Layout.ts`
- `games/block-blast/src/config/skins/board-mats.ts`
- `games/block-blast/src/config/skins/block-styles.ts`
- `games/block-blast/src/game/block-blast-game.ts`
- `games/block-blast/src/index.ts`
- `games/block-blast/tests/core.test.ts`
- `dev/harness/block-blast-harness.ts`（仅透传 `?debugSkins=1`）
- `games/block-blast/design/gdd/systems-index.md`（**仅更新 §5 1000 局压测实测数据与 §6 复验注记，⛔ 禁改 §3 任何冻结常量**）
- `games/block-blast/cocos/assets/scripts/game/**`（仅由 `pnpm run framework:sync` 生成，禁手改）
- `production/specs/block-blast-m1-submittable-core/tasks.md`
- `production/specs/block-blast-m1-submittable-core/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/**`、`games/beads/**`、`games/breakout/**`
- ⛔ `games/block-blast/platform/**`（留待 M3 统一删除收口）
- ⛔ 未经授权修改 `systems-index.md §3` 冻结常量

## 5. Out of Scope（明确不做）

- ❌ M2 果冻欠阻尼弹簧物理、邻格传导、48 粒子对象池、中心飘字、微顿帧/棋盘微震、桌垫连消脉冲、`SkinPainter` 独立 `(w, h)` 改造
- ❌ M2 `audio-voices.ts` 7+1 组离线 PCM 合成音频接入
- ❌ M3 删除 `games/block-blast/platform/`、框架 `BannerAdPort`、真实微信广告 `adUnitId` 对接与真机压测
- ❌ 任何二期功能（闯关/每日挑战/皮肤商城/排行榜/障碍物）

## 6. 验收场景（WHEN / THEN）

### Scenario: 动态发牌、双消优先、清盘奖励与首局 17 格引导主路径
- **WHEN** `bestScore === 0` 新账号通过 `startTutorialGame()` 开局，依次放置槽 0 `bar_1x3` 到 `(2,2)`、槽 1 `sq_2x2` 到 `(4,3)`
- **THEN** 第 1 步单行消 `+13` 分（Combo ×1）；第 2 步双行齐消 + `ALL_CLEAR_BONUS` 共 `+284` 分（累计 `297` 分，Combo ×2，`allClear === true`）并写入 `profile.tutorialCompleted = true`；常规局首轮不因 `bestScore` 局内增长误入 `monetize`。

### Scenario: 首局引导偏离降级
- **WHEN** 引导模式下玩家第 1 步未放到 `(2,2)`
- **THEN** 立即置 `isTutorialRun = false` 并持久化 `profile.tutorialCompleted = true`，无缝转入常规循环，无报错、无弹窗锁死。

### Scenario: 道具与复活边界防护
- **WHEN** 死局调用 `applyPowerUp('refresh_tray')`，或单局调用次数超过 `MAX_REFRESH_PER_RUN`，或复活激励视频中途取消/失败
- **THEN** 死局换一换返回 `applied: false, reason: 'game_over'`；超限返回 `applied: false, reason: 'refresh_limit_reached'`；首局免费换一换消耗后置 `freeRefreshUsed = true`；复活取消重置倒计时为 `REVIVE_RESUME_COUNTDOWN_S` 且不扣次数；复活成功后下一轮自然发牌必走 `rescue` 缓冲。

### Scenario: 存档兼容迁移与损坏兜底
- **WHEN** `GameCore.loadSave()` 读入 v1 存档，或 `loadProfile()` 读入损坏 JSON / 负值字段
- **THEN** v1 无损迁移为 v2（保留棋盘/分数/托盘/`rngState` 并补默认新字段）；损坏档案安全清洗回落默认值，无抛错。

### Scenario: 安全区 K-124 优先级
- **WHEN** `resolveTopSafeInset` 传入灵动岛 `capsuleBottomDp=98, windowWidthDp=393`，以及无接口 `null, null, 375`
- **THEN** 有接口返回 `Math.round(98 * 750 / 393) + 12`（且较小真机值不被 `DEFAULT_TOP_SAFE_INSET` 用 `max` 强抬高）；无接口回落 `DEFAULT_TOP_SAFE_INSET`。

### Scenario: 正式版 UI 合规与热路径零深拷贝
- **WHEN** 默认 `showDebugSkinControls = false` 渲染 `title` / `playing` / `revive` / `gameover` 四态
- **THEN** 正式版不绘制换肤切换胶囊、零英文调试字；`renderPlayingScreen` 零调用 `core.exportSave()`。

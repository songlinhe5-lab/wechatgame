# 《千面拼豆》道具心智重构 2D 收口、棘轮清零与 GPU 退让门 Spec

- **Feature**: `beads-powerup-v2-closeout-and-gpu-gate`
- **Task ID**: `WXG-T-1454`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（道具全特效双轨合流 1/2：2D 收口、棘轮清零与 GPU 退让门）`
- **Base Commit**: `cc57dff71f3ab064ea43f3fa1bf9466b88b2e6d2`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3.6`（v2.38 冻结常量唯一真源，本单零改动）
  - `games/beads/design/gdd/powerups-v2.md`（v2.8 道具心智重构追加契约）
  - `games/beads/design/gdd/input-control.md`（v2.21 两步瞄准路由中间态契约）
  - `games/beads/src/config/vfx-themes.ts`（`VfxTheme` 5 通道色彩真源）
  - `tools/scripts/arch-baseline.json`（`feedback-fx.ts` ≤ 848L / 12,550 tok；`powerup-coordinator.ts` ≤ 693L / 10,452 tok）
  - `knowledge/lessons/`：`K-045`（并发脏件零夹带）、`K-046`（防撞号）、`K-053`（文档只追加）、`K-169`/`K-172`（台账格式）、`K-243`（存量红只报不修）、`K-258`（热路径预分配槽位同形）
- **上下文读取预算声明**：
  - `games/beads/src/game/beads-game/feedback-fx.ts`（836L，按 `writeSnapshot`/`stepPresentation` 分段读，≈ 6.5k tok）
  - `games/beads/src/game/beads-game/feedback-fx/powerup-vfx-state.ts`（116L，≈ 1.4k tok）
  - `games/beads/src/game/beads-game/powerup-coordinator.ts`（685L，按构造与 `applyPowerupUse` 分段读，≈ 5.5k tok）
  - `games/beads/src/game/beads-game/powerup/smart-exec.ts`（292L，≈ 3.8k tok）
  - `games/beads/src/game/beads-game/powerup/aiming-controller.ts`（116L，≈ 1.5k tok）
  - `games/beads/src/view/play-page.ts`（242L，≈ 3.4k tok）
  - `games/beads/src/view/play-page/draw-powerup-band.ts`（496L，仅读 `drawSweep` 段，≈ 2.5k tok）
  - `games/beads/src/view/play-page/powerup/vfx-burst.ts`（260L，≈ 3.2k tok）
  - `games/beads/src/view/play-page/powerup/aim-overlay.ts`（231L，≈ 2.8k tok）
  - `games/beads/tests/powerup-v2-aiming-and-smart-vfx.test.ts`（328L，≈ 3.5k tok）
  - 合计 ≈ **34.1k tok**（低于 60k 上限；`feedback-fx.ts` 与 `powerup-coordinator.ts` 只读目标段）。

> **工作树并发态说明（K-045 / K-243）**：当前工作树存在先序未提交改动（含已落地阶段 2 道具代码与既有并发脏件）。执行端仅修改 `§4` 白名单路径、只报不修既有存量红（如 `ui_menu_backdrop_blur` 孤儿、`AUDIO_CLIP_TOTAL` 35/38 漂移、`ui-golden` 全量 +30 命令存量漂移等）。

## 1. Why

阶段 2 道具心智重构（4 枚中性 3D 图标、两步瞄准、V2 8-邻接零碎豆智能求解、2D 爆发特效与奖励浮牌）已合入工作树，但尚存 3 项架构收口债与 1 个 GPU 合流前置门：① `feedback-fx.ts` 与 `powerup-coordinator.ts` 的 token 数微超 `arch-baseline.json` 棘轮上限；② 新切片 `vfx-burst.ts` / `aim-overlay.ts` 仍引 `config/tuning.js` barrel（违背 `WXG-T-1400`）；③ 2D 爆发特效尚未接入「方案 1 · 语义+主题混合」双主题色板，且缺少 `gpuPowerupVfxActive` 退让门，直接接 `WXG-T-1455` GPU 特效会引发双轨叠画。

## 2. What Changes

- `games/beads/src/game/beads-game/feedback-fx.ts` & `feedback-fx/powerup-vfx-state.ts`：下沉非快照过渡计时辅助逻辑，保留 `writeSnapshot` 内全部 `FX_SHARD_FIELDS` 的 `s.<field> =` 直接写（守 `snapshot-shards.test.ts`），将 `feedback-fx.ts` 压回 `≤ 848L / ≤ 12,550 tok`。
- `games/beads/src/game/beads-game/powerup-coordinator.ts`、`powerup/smart-exec.ts`、`powerup/aiming-controller.ts`：将 `applyPowerupUse` 中的演出锚计算与非核心辅助下沉至 `powerup/smart-exec.ts`，将 `powerup-coordinator.ts` 压回 `≤ 693L / ≤ 10,452 tok`。
- `games/beads/src/view/play-page/powerup/vfx-burst.ts` & `aim-overlay.ts`：全面清除 `config/tuning.js` barrel 导入，改直连 `config/tuning/<subfile>.js`；按「方案 1 · 语义+主题混合」接入 `VfxTheme` 分色（`hourglass` 恒锁 `PLAY_PLAN_D_TOKENS.celadonRim`）。
- `games/beads/src/view/play-page.ts` & `draw-powerup-band.ts`：`PlayPageRenderOptions` 新增 `readonly gpuPowerupVfxActive?: boolean`（默认 `false`），为 `true` 时退让 2D 爆发图元、恒保留 UI 信息层。
- `games/beads/tests/powerup-v2-aiming-and-smart-vfx.test.ts`：在 ≤ 400L 预算内补齐主题分色、沙漏锁色与 `gpuPowerupVfxActive` 双态退让断言。
- 同步 `games/beads/cocos/assets/scripts/game/**` 对应镜像（仅 `pnpm run framework:sync` 生成）。

## 3. 接口、数据与数值契约

### 3.1 R-7 棘轮清零上限（来源：`tools/scripts/arch-baseline.json`）
- `games/beads/src/game/beads-game/feedback-fx.ts`：必须 **`≤ 848` 行 且 `≤ 12,550` tokens**（现 836L / 12,786 tok，须净减 ≥ 236 tok）。
- `games/beads/src/game/beads-game/powerup-coordinator.ts`：必须 **`≤ 693` 行 且 `≤ 10,452` tokens**（现 685L / 10,740 tok，须净减 ≥ 288 tok）。
- 保留 `snapshot-shards.test.ts` 契约：`FX_SHARD_FIELDS` 所有字段仍以 `s.<field> =` / `s.<field>[i] =` 形式留在 `FeedbackFx.writeSnapshot`。

### 3.2 去 barrel 导入（`WXG-T-1400` 固化）
- `view/play-page/powerup/vfx-burst.ts`、`view/play-page/powerup/aim-overlay.ts` 禁止出现 `from '../../../config/tuning.js'`，改为直连对应子片（`layout.js`、`board-tray.js`、`gameplay-powerups.js`、`motion-flight.js`、`powerup-layout.js` 等）。

### 3.3 方案 1 · 语义+主题混合（2D 签名扩展，默认向后兼容）
- `drawIronBurstAccent(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number, accentHex: string, theme: VfxTheme = DEFAULT_VFX_THEME): void`
- `drawSieveBurstAccent(builder: RenderModelBuilder, snap: BeadsSnapshot, p: number, accentHex: string, theme: VfxTheme = DEFAULT_VFX_THEME): void`
- `drawPowerupPlaque(builder: RenderModelBuilder, snap: BeadsSnapshot, theme: VfxTheme = DEFAULT_VFX_THEME): void`
- 配色规则：
  - `windowRestore` / `randomRestore` / `trayRestore`：`theme.isClassic === true` 维持既有暖铜/金/青瓷语义原色；`theme.isClassic === false`（如 `window-sakura`）优先取 `theme.vfxAccent` / `theme.vfxGlow` / `theme.vfxSecondary`。
  - `hourglass`：**任何主题下恒锁 `PLAY_PLAN_D_TOKENS.celadonRim`**（绝不被主题色覆盖）。

### 3.4 GPU 退让门契约（`games/beads/src/view/play-page.ts`）
- `export interface PlayPageRenderOptions { readonly replayMode?: boolean; readonly gpuPowerupVfxActive?: boolean; }`
- `gpuPowerupVfxActive === true` 时：
  - **跳过（退让给 GPU）**：`drawIronBurstAccent`、`drawSieveBurstAccent`、`drawSwapArcs`、`drawHourglassBurstFx`；
  - **恒保留（UI 信息层）**：`drawAimOverlay`、`drawPowerupPlaque`、`drawHourglassFreezeBar`、`drawPowerupCardCrisisGlow`、`drawCeladonScreenRim`。
- `gpuPowerupVfxActive` 为 `false` / `undefined` 时：命令流与改前逐字节一致。

### 3.5 测试与切片契约（`WXG-T-1400` 固化）
- 不新建超过 400L 的测试文件；`powerup-v2-aiming-and-smart-vfx.test.ts` 保持 ≤ 400L；
- 不新增任何 `config/tuning.js` barrel 导入；
- 不修改 `systems-index.md §3` 冻结常量；色值一律走 `WOOD_CONTROL_INK` / `PLAY_PLAN_D_TOKENS` / `theme.*`（零新增裸 `#rrggbb`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无（复用既有切片与测试文件）

### 允许修改
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/feedback-fx/powerup-vfx-state.ts`
- `games/beads/src/game/beads-game/powerup-coordinator.ts`
- `games/beads/src/game/beads-game/powerup/smart-exec.ts`
- `games/beads/src/game/beads-game/powerup/aiming-controller.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/view/play-page/draw-powerup-band.ts`
- `games/beads/src/view/play-page/powerup/vfx-burst.ts`
- `games/beads/src/view/play-page/powerup/aim-overlay.ts`
- `games/beads/tests/powerup-v2-aiming-and-smart-vfx.test.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅通过 `pnpm run framework:sync` 同步上述白名单源码镜像）
- `production/specs/beads-powerup-v2-closeout-and-gpu-gate/tasks.md`
- `production/specs/beads-powerup-v2-closeout-and-gpu-gate/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/core/**` 与 `games/breakout/**`
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量
- ⛔ `games/beads/cocos/assets/scripts/vfx/**`（归 `WXG-T-1455`）
- ⛔ 工作树先序并发脏文件（K-045）

## 5. Out of Scope（明确不做）

- ❌ 不编写 Cocos GPU 粒子 / Shader 导演与 `VfxLab` 接入（归 `WXG-T-1455`）
- ❌ 不重绘或替换 4 张中性 3D 透明 RGBA 图标
- ❌ 不修改 `§3.6` 道具价格、次数、冷却、半径或时长冻结常量
- ❌ 不顺手修复工作树既有存量红（`ui-golden` 基线、`ui_menu_backdrop_blur` 孤儿、`AUDIO_CLIP_TOTAL` 35/38 漂移等，K-243）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: R-7 棘轮清零与去 barrel
- **WHEN** 运行 `pnpm run check:arch` 并 grep 本单全部白名单文件
- **THEN** `feedback-fx.ts`（≤848L / ≤12,550 tok）、`powerup-coordinator.ts`（≤693L / ≤10,452 tok）及全部白名单文件 **0 条违例**；`vfx-burst.ts` 与 `aim-overlay.ts` 中 `config/tuning.js` barrel 导入数为 **0**。

### Scenario 2: 方案 1 · 经典 vs 晴窗樱落分色与沙漏锁色
- **WHEN** 同一道具快照分别以 `classic` 与 `window-sakura` 主题调用 `drawIronBurstAccent` / `drawSieveBurstAccent` / `drawPowerupPlaque`
- **THEN** `windowRestore`/`randomRestore`/`trayRestore` 在 `window-sakura` 下绘制指令采用 `theme.vfxAccent`/`vfxGlow`/`vfxSecondary`（与 `classic` 可区分）；`hourglass` 浮牌边框色在两主题下均恒为 `PLAY_PLAN_D_TOKENS.celadonRim`。

### Scenario 3: GPU 退让门双态隔离
- **WHEN** `drawPlayPage` 传入 `gpuPowerupVfxActive: true` 且快照同时处于 `hourglassFxProgress = 0.5`、`powerupFxKind = 'windowRestore'`、`powerupFxProgress = 0.5`、`swapArcCount = 3`、`powerupPlaqueProgress = 0.5`、`hourglassFreezeRemainingSec = 10`、`aimingPowerup = 'windowRestore'`
- **THEN** 不产出 2D 爆发图元（白热闪光/扩框波/筛圈扩散波/换珠弧线/沙漏跨屏彗星与全屏扩散波），但 `drawAimOverlay`、`drawPowerupPlaque`、`drawHourglassFreezeBar`、`drawCeladonScreenRim` 仍正常产出；`gpuPowerupVfxActive: false`/缺省时爆发与 UI 层均完整产出。

### Scenario 4: 闲置态与空状态零漂移
- **WHEN** `aimingPowerup === ''`、`powerupFxKind === ''`、`hourglassFxProgress === 0`、`powerupPlaqueProgress === 0`、`hourglassFreezeRemainingSec === 0`、`swapArcCount === 0`
- **THEN** 无论 `gpuPowerupVfxActive` 取 `true` 或 `false`，新逻辑均产出 0 条绘制命令，零抛错、零热路径分配。

### Scenario 5: 越界与不兼容输入降级
- **WHEN** `drawPowerupPlaque` 收到空串或未知 `powerupPlaqueKind`，或 `drawSwapArcs` 收到负坐标 / `swapArcCount > POWERUP_SWAP_ARC_MAX`
- **THEN** 确定性早退或钳位跳过非法条目，不抛异常、不越界读取。

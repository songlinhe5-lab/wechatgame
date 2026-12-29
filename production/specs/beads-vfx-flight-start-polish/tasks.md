# Tasks — `beads-vfx-flight-start-polish`（`WXG-T-1465`）

> 执行前请先阅读 `production/specs/beads-vfx-flight-start-polish/spec.md` 全文，严守 §4 文件白名单与 §2 工程红线（尤其是 `vfx-pool-runner.ts ≤ 320 行`、零新增 `.ts` 文件、K-045 不碰仓内无关脏文件）。

## Task 1：纯 TS 事件契约与飞行光效原语（`vfx-events.ts`）
- **目标文件**：`games/beads/src/config/vfx-events.ts`
- **动作**：
  1. 在 `VfxEmitEvent` 增加 `delayMs: number`、`flightOrder: number`、`colorIdx: number`，并在 `createVfxEmitEvent()`、`resetVfxEmitEvent()` 中全量复位为 `0`（K-258）。
  2. 扩展 `fillGameplayVfxEvent` 参数，支持透传 `delayMs`、`flightOrder`、`colorIdx`。
  3. 新增并导出 §3.1 规定的 5 个零分配纯函数：`flightArcLiftPx`、`blendFlightColorHex`、`resolveFlightBatchPlan`、`resolveFlightMaterialProfile`、`flightRibbonTaperWidth`（零 `Math.random()`、零 `cc`/`wx`、零 barrel 导入）。
- **验证**：`pnpm run typecheck`。

## Task 2：逻辑层事件透传与视图层真坐标/真色解析
- **目标文件**：
  - `games/beads/src/game/beads-game/feedback-fx.ts`
  - `games/beads/src/view/vfx-event-coords.ts`
- **动作**：
  1. 在 `feedback-fx.ts` 直连导入 `../../config/tuning/motion-flight.js` 的 `FLIGHT_TRAY_TO_BOARD_MS`、`FLIGHT_BOARD_TO_BOARD_MS`、`placementFlightDelayMs`。
  2. `pushTrayToBoard` 与 `pushBoardToBoard` 发 `flight-start` 时补传 `colorIdx`、`durationMs`、`delayMs: Math.round(placementFlightDelayMs(order))`、`flightOrder: order`、`beadCount: count`；保持 `pushBoardToTray` 不发重拖尾。
  3. 在 `vfx-event-coords.ts` 用 `flightTrayLayoutFor(rows)` + `TRAY_COLS` + `trayPreviewFits` 替换 `stage === 1` 的硬编码起点公式（对越界 `slot` 做安全钳位）。
  4. 在 `vfx-event-coords.ts` 根据 `ev.colorIdx`（`> 0` 且 `ev.colorHex` 为默认 `#FFFFFF` 或空）经 `beadInksFor(level)` / `DEMO_BEAD_INKS` 与 `beadColorOf` 解析真实珠色 `ev.colorHex`。
- **验证**：`pnpm run framework:sync` → `pnpm run framework:sync:check` → `pnpm run typecheck`。

## Task 3：Cocos 飞行丝带、粒子随弧与双主题 `.plist` 调优
- **目标文件**：
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
  - `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`
  - `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`
- **动作**：
  1. `vfx-pool-runner.ts`：
     - `VFX_RIBBON_POOL_CAP` 提升为 `40`。
     - 导入 `../game/config/vfx-events` 新增的 5 个飞行光效原语（无 `.js` 后缀）。
     - `flight-start` 丝带：接 `flightArcLiftPx`、`blendFlightColorHex`、`resolveFlightBatchPlan`、`resolveFlightMaterialProfile`、`flightRibbonTaperWidth`、`ev.delayMs`、`ev.durationMs`；`segDur` 调至 `dur * 0.65`，加色峰值 alpha 收敛至 `0.60 * matProf.alphaMul`；`reduceMotion` 时跳过；`batch.emitLaunchFlash` 生效时在起点发射 `70ms` 起飞微闪（复用 quad 池）。
     - `ParticleSlot` 扩展弧线跟随字段并在 `_tickPsArray` 沿二次贝塞尔移动 `s.node`（带 `delayMs` 延迟触发 + `PositionType.FREE` + 到达后 `stopSystem`）；`flight-start` 按 `batch.emitTrailParticles` 与 `!reduceMotion` 门控粒子发射并使用融合色。
     - **严守行数上限**：通过下沉纯算式到 `vfx-events.ts` 与精简紧凑排版，确保 `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts` **≤ 320 行**。
  2. 按 spec §3.5 更新 `vfx-classic` 与 `vfx-sakura` 的 `flight-trail.plist`（严禁改 `.meta`）。
- **验证**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（≤ 320）与既有 VFX 测试套件。

## Task 4：专项单测、全门禁验证与台账收口
- **目标文件**：
  - `games/beads/tests/vfx-flight-start-polish.test.ts`（新建，≤ 400L）
  - `games/beads/tests/vfx-m3-full-cutover.test.ts`（追认扩单：仅更新 `L188` 旧托盘起点断言）
  - `games/beads/tests/vfx-workshop-classic-lab.test.ts`（追认扩单：仅更新 `L111` 旧槽数断言 `24 → 40`）
  - `production/specs/beads-vfx-flight-start-polish/checklist.md`
  - `production/TASKS.md`、`production/TASKS-DETAIL.md`
- **动作**：
  1. 编写 `games/beads/tests/vfx-flight-start-polish.test.ts`，覆盖 spec §6 全部场景 S1–S5（含 `FeedbackFx → vfx:emit → resolveGameplayVfxDesignCoords` 端到端链路、颜色融合与纯白回落、贝塞尔中点拱高对齐、批飞合流减噪、4 材质区分与回落、`vfx-pool-runner.ts ≤ 320L` + `PositionType.FREE` + `VFX_RIBBON_POOL_CAP = 40` + 双主题 `.plist` 静态断言、越界兜底）。
  2. **追认扩单随迁（2026-12-28 用户拍板）**：
     - `games/beads/tests/vfx-m3-full-cutover.test.ts:188`：将旧硬编码断言 `expect(ev.y).toBeCloseTo(DESIGN_H * 0.78, 3)` 更新为基于 `flightTrayLayoutFor(rows)` 同源计算的期望 `y`（并保持其余断言不动）。
     - `games/beads/tests/vfx-workshop-classic-lab.test.ts:111`：将旧槽数断言 `expect(runnerSrc).toContain('VFX_RIBBON_POOL_CAP = 24')` 更新为 `'VFX_RIBBON_POOL_CAP = 40'`。
  3. 运行同步与门禁：
     - `pnpm run framework:sync`
     - `pnpm run framework:sync:check`
     - `pnpm run typecheck`
     - `pnpm run check:es5spread`
     - `pnpm run check:tasks`
     - 定向 Vitest：
       `pnpm --filter @wxgame/beads test -- tests/vfx-flight-start-polish.test.ts tests/vfx-theme-manifest.test.ts tests/vfx-m3-full-cutover.test.ts tests/vfx-workshop-classic-lab.test.ts tests/vfx-m4-wiring-and-sakura-atlas.test.ts tests/vfx-gpu-foundation-static.test.ts tests/powerup-gpu-vfx-polish.test.ts tests/flight-fx.test.ts`
  4. 仅勾填 `checklist.md` 自动项（保留 `[R]` 人工模拟器/真机视觉项不勾），并更新 `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 状态为 `🔄 待人工验收 [R]`。

## Review Fix Queue（2026-12-28 盲审 Neon 退回）

> 本轮盲审结论：**FAIL（需返工）**。请按以下队列逐项修复，修复后**必须**重跑全量受影响门禁与 8 套定向 Vitest，确认真实退出码全绿再提交复审。

- [x] **T-Fix-01 [P0] 修复 `vfx-flight-start-polish.test.ts` 类型编译错误（`pnpm run typecheck` 4 处 TS2345）**
  - **目标文件**：`games/beads/tests/vfx-flight-start-polish.test.ts`（`L45` `makeSnap` 及 `L107 / L168 / L291 / L298`）
  - **问题**：`makeSnap` 构造的 `traySlots` 使用 `{ state: 'empty' as const, colorIdx: 0 }`，与 `BeadsSnapshot['traySlots']` 的 `SlotState` 类型不兼容，导致 `pnpm run typecheck` 报 4 处 `TS2345` 退出码 `2`；且执行端在 `checklist.md` 中误勾 `[x] pnpm run typecheck 全绿`。
  - **修复要求**：按 `BeadsSnapshot` 真实 `TraySlot` / `SlotState` 契约修正 `makeSnap`（不引入 `as any` 绕过），确保 `pnpm run typecheck` 零错误通过。
  - **验证**：`pnpm run typecheck`（Exit 0）。

- [x] **T-Fix-02 [P0] 补齐已追认扩单的 2 条旧测试断言随迁（定向 Vitest 6/8 → 8/8）**
  - **目标文件**：
    - `games/beads/tests/vfx-m3-full-cutover.test.ts`（`L188`）
    - `games/beads/tests/vfx-workshop-classic-lab.test.ts`（`L111`）
  - **问题**：两项已在 2026-12-28 追认纳入 `spec.md §4` / `tasks.md` / `checklist.md` 的旧断言尚未修改：
    1. `vfx-m3-full-cutover.test.ts:188` 仍断言 `expect(ev.y).toBeCloseTo(DESIGN_H * 0.78, 3)`（期望 `1040.52`，实测 `1022`）。
    2. `vfx-workshop-classic-lab.test.ts:111` 仍断言 `expect(runnerSrc).toContain('VFX_RIBBON_POOL_CAP = 24')`（已升为 `40`）。
  - **修复要求**：分别更新为基于 `flightTrayLayoutFor(rows)` 同源计算的期望 `y` 与 `'VFX_RIBBON_POOL_CAP = 40'`（其余断言不动）。
  - **验证**：8 套定向 Vitest 全绿（68/68 passed）。

- [x] **T-Fix-03 [P0] 清除本单新增的 2 项 `check:arch` 架构违例并同步镜像**
  - **目标文件**：
    - `games/beads/src/view/vfx-event-coords.ts`（`L63`）
    - `games/beads/src/game/beads-game/feedback-fx.ts`
    - 同步镜像：`games/beads/cocos/assets/scripts/game/**`（经 `pnpm run framework:sync` 自动生成）
  - **问题**：
    1. `vfx-event-coords.ts:63` 裸写 `'#FFFFFF'` 触发 `check:arch [§3] hard-coded #rrggbb colour — put colours in view/palette.ts`。
    2. `feedback-fx.ts` 涨至 `834 行 / 12623 tok`，突破 `[R-7-size-ratchet]` 上限 `848 行 / 12550 tok`（超出 `+73 tok`）。
  - **修复要求**：
    1. `vfx-event-coords.ts:63` 改用 `./palette.js` 已导出的白色常量（如 `BEAD_HIGHLIGHT_HEX`）或将默认色判定收敛到 `vfx-events.ts` 导出的无裸 hex 辅助函数，彻底消除 `[§3]` 违例。
    2. 精简 `feedback-fx.ts` 中本次新增的冗余代码/注释（或在保持功能零回归前提下抽薄调用参数，禁止修改 `scripts/check-arch-ratchet` 上限），使 token 数回到 `≤ 12550 tok`。
    3. 执行 `pnpm run framework:sync` 并确认 `pnpm run framework:sync:check` 通过。
  - **验证**：`pnpm run check:arch` 中不再出现 `vfx-event-coords.ts` 与 `feedback-fx.ts` 违例；`pnpm run framework:sync:check` Exit 0。

- [x] **T-Fix-04 [P0] 还原白名单外被误改/污染的 2 份 `.plist.meta` 文件（L1 红线 / spec §5）**
  - **目标文件**：
    - `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist.meta`
    - `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist.meta`
  - **问题**：两份 `.meta` 不在 `spec.md §4` 白名单内且被 `spec.md §5` 明确禁止手工修改；更严重的是 `vfx-classic/particles/flight-trail.plist.meta` 被写入了樱花粉色 `startColor=(255,189,214)`、`endColor=(255,237,245)`，与 `vfx-classic/particles/flight-trail.plist` 的暖金粉参数 `(255,230,166)` 严重冲突，会直接污染 Classic 主题飞行粒子颜色。
  - **修复要求**：`git checkout -- games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist.meta games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist.meta` 还原至 HEAD 基线（后续由 Cocos Creator 打开工程时自动按 `.plist` 同步）。
  - **验证**：`git diff -- games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist.meta games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist.meta` 为空。

- [x] **T-Fix-05 [P1] 修正 `vfx-pool-runner.ts` 飞行粒子停发守卫、弧线方向对齐与过期注释（严守 `≤ 320L`）**
  - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
  - **问题**：
    1. **[P1 视觉贴合]** `spawnRibbonArc`（L70）与 `_tickPsArray`（L206）均采用法向偏移 `(-dy/len, dx/len) * lift`；当珠子从右侧托盘飞向左侧棋盘（`dx < 0`）时，`(dx/len) * lift < 0` 会导致丝带与粒子弧线**向下拱起**，而 `drawFlights`（`draw-combo-vfx.ts:174`）对托盘→棋盘飞行始终沿 `+Y`（屏幕向上）拱起且无水平外偏，造成飞珠与拖尾分离；且 `_tickPsArray` 使用线性 `p` 而非 `drawFlights` 的 `outQuad`（`1 - (1 - p)^2`）。
    2. **[P1 状态守卫]** `_tickPsArray`（L209）在 `ae >= s.durationMs` 至 `ae < s.durationMs + 360` 的 360ms 淡出窗内**每帧重复调用 `s.ps.stopSystem()`**，缺少单次停发守卫（如 `stopped` 标记），且 `clearActiveSlots` 未复位 `s.followArc` / `s.started` / `s.delayMs`（K-258）。
    3. **[P2 注释过期]** 文件头 L2 仍写 `24 槽贝塞尔丝带`，与实际 `VFX_RIBBON_POOL_CAP = 40` 不符。
  - **修复要求**：
    1. `flight-start` 弧线控制点在 Cocos 局部 Y-up 坐标下改用与 `drawFlights` 一致的纯向上拱起 `cx = (sx + ex) * 0.5, cy = (sy + ey) * 0.5 + lift`（或传标志位仅对 `flight-start` 生效，避免影响其他 `spawnRibbonArc` 调用方），`_tickPsArray` 随弧进度改用 `eased = 1 - (1 - p) * (1 - p)` 与珠子同步。
    2. `ParticleSlot` 增加 `stopped: boolean`（`spawnParticlePreset` / `clearActiveSlots` 同步复位 `followArc` / `started` / `stopped` / `delayMs`），确保 `ae >= s.durationMs` 时仅调用一次 `s.ps.stopSystem()`。
    3. 更新 L2 头部注释为 `40 槽贝塞尔丝带`，并保持 `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts ≤ 320`。
  - **验证**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（≤ 320）+ `pnpm run typecheck` + 8 套定向 Vitest 全绿。

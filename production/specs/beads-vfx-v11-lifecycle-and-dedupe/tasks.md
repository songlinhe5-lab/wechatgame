# Tasks — `WXG-T-1470`（`beads-vfx-v11-lifecycle-and-dedupe` · Wave 2）

> **一键复制给执行端 IDE（Trae / Qoder / Cursor / CodeBuddy）的启动指令**：
> ```text
> 请使用 wxgame-handoff-exec 技能执行任务 WXG-T-1470（beads-vfx-v11-lifecycle-and-dedupe，光效 v1.1 重做 Wave 2）。
>
> 请先完整阅读以下规划三件套：
> - production/specs/beads-vfx-v11-lifecycle-and-dedupe/spec.md
> - production/specs/beads-vfx-v11-lifecycle-and-dedupe/tasks.md
> - production/specs/beads-vfx-v11-lifecycle-and-dedupe/checklist.md
>
> 核心纪律（严守）：
> 1. 严格在 spec.md §4 文件白名单内施工，零新增 src/scripts .ts 文件，零手改 .meta/.plist/.effect/.png；严守 K-045/K-243，禁止还原/暂存/触碰仓内既有无关脏文件（尤其 BeadsBootstrap.ts 中的 backLayer 等非 VFX 代码）。
> 2. 严守静态门禁：vfx-pool-runner.ts ≤ 320L、vfx-director.ts ≤ 260L、draw-grid.ts ≤ 241L；view/vfx-event-coords.ts 严禁出现 screen/overlay/phase 的 === / !== 判断（守 check:arch §20-3）；零 Math.random()、零裸 wx./tt.、零 .js 相对后缀（Cocos 脚本）、热路径零分配。
> 3. 完成后执行 pnpm run framework:sync && pnpm run framework:sync:check、pnpm run check:es5spread、pnpm run check:tasks、pnpm run check:arch、pnpm run typecheck（披露既有 table-mat-phase1-closeout.test.ts TS6133）、wc -l 核验三模块行数，以及新单测 + 既有 GPU VFX 与连击单测套件，全部通过后回填 checklist.md（保留 [R] 人工目检未勾）并汇报真实命令退出码与交付清单。
> ```

---

## SubTasks（按依赖顺序执行）

### T-01：实现屏外裁剪与零分配生命周期状态机（`vfx-event-coords.ts`）
- **目标文件**：`games/beads/src/view/vfx-event-coords.ts`
- **具体改法**：
  1. 保留 `resolveGameplayVfxDesignCoords(ev, snap, designH)` 原行为与签名不变；
  2. 导入 `liveVisibleXMaxVal, liveVisibleXMinVal`（自 `../config/tuning/layout.js`），实现并导出 `clipGameplayVfxToViewport(ev, snap, designH): boolean`，按 `spec.md §3.1` 与 `drawFlights` 同源处理 `TRAY_TO_BOARD` 目标离屏跳过、`BOARD_TO_BOARD` 起点离屏钳位/双离屏跳过、`impact`/`flight-end` 离屏跳过；
  3. 实现并导出 `VFX_LC_NONE` / `VFX_LC_RESET_LEVEL` / `VFX_LC_CAMERA_FADE` / `VFX_LC_MODAL_FADE` / `VFX_LC_MODAL_BLOCKED`、`VfxLifecycleState`、`createVfxLifecycleState()`、`isPlayModalOpen(snap, metaOverlayOpen)`、`evaluateVfxLifecycle(state, snap, inPlay, metaOverlayOpen, isTerminal, isPlaying)`；
  4. **红线自查**：全文件零 `screen`/`overlay`/`phase` 的 `===`/`!==` 比较（守 `check:arch §20-3`），热路径零对象分配，不修改 `vfx-events.ts`。
- **验证**：`pnpm run check:arch` 确认 `vfx-event-coords.ts` 0 违例。

### T-02：实现 GPU 池分层快淡出（`vfx-pool-runner.ts` ≤ 320L & `vfx-director.ts` ≤ 260L）
- **目标文件**：
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
  - `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
- **具体改法**：
  1. 在 `vfx-pool-runner.ts` 的 `QuadSlot` 增加 `fadeLeftMs: number; fadeDurMs: number;`，并在 `_createQuadPool`、`_activateQuad`、`clearActiveSlots` 全部归零（守 K-258）；
  2. 新增 `fadeOutActive(fadeMs = 70, includeAllModal = false): void`：
     - `includeAllModal === false`：仅对 `_impactPool` / `_overlayPool` 中 `!slot.isFlight && slot.durationMs >= 300` 的活跃槽挂入 `dur = clamp(round(fadeMs), 40, 80)` 快淡出（未亮延迟槽直接回收；已挂淡出的槽取 `Math.min(slot.fadeLeftMs, dur)` 防连续拖动重置）；
     - `includeAllModal === true`：覆盖 3 个 Quad 池全部活跃槽 + `_ribbonPool` 活跃槽余量压至 `≤ dur`（延迟未亮槽直接关停）+ 3 个粒子池立即 `stopSystem()` 并将回收宽限压至 `≤ dur`；
  3. 在 `_tickQuadArray` 叠加 `fadeLeftMs / fadeDurMs` 线性衰减，归零即停槽并归还 `_activeParticles`；
  4. 精简 `vfx-pool-runner.ts` 中冗余换行（不改可读性与逻辑），确保 `wc -l ≤ 320`；
  5. 在 `vfx-director.ts` 新增 `fadeOutBoardMediumFx(fadeMs = 70)` 与 `fadeOutForModal(fadeMs = 70)` 两个薄转发方法，确保 `wc -l ≤ 260`。
- **验证**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/cocos/assets/scripts/vfx/vfx-director.ts`

### T-03：宿主逐帧生命周期同步与屏外拦截接线（`BeadsBootstrap.ts`）
- **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- **具体改法**：
  1. 从 `./game/view/vfx-event-coords` 补充导入 `clipGameplayVfxToViewport`、`createVfxLifecycleState`、`evaluateVfxLifecycle`、`VFX_LC_CAMERA_FADE`、`VFX_LC_MODAL_FADE`、`VFX_LC_RESET_LEVEL`（保留 `resolveGameplayVfxDesignCoords` 导入与调用，守 `vfx-m3-full-cutover.test.ts`）；
  2. 在 `beads-powerup-gpu-vfx` 插件内新增 `const vfxLifecycle = createVfxLifecycleState();` 与 `onAfterRender(): void` 钩子：
     - 逐帧执行 `evaluateVfxLifecycle(vfxLifecycle, snap, shell?.screen === 'play', (shell?.overlay ?? 'none') !== 'none', isTerminal, isPlaying)`；
     - 按 `RESET_LEVEL > MODAL_FADE > CAMERA_FADE` 优先级调用 `d.resetForNewLevel()` / `d.fadeOutForModal(70)` / `d.fadeOutBoardMediumFx(70)`；
     - 同步 `designH` / `theme` / `reduceMotion` / `beadStyle`；
  3. 在 `VFX_EVENT_BUS_TOPIC` 回调中：
     - 弹窗遮挡期（`vfxLifecycle.modalOpen && ev.kind !== 'victory-finale'`）直接早退；
     - 非 `powerup-sweep` 事件经 `resolveGameplayVfxDesignCoords(ev, snap, designH)` 后，若 `!clipGameplayVfxToViewport(ev, snap, designH)` 则直接早退不发 `d.emit`；
  4. ⛔ 严禁修改 `BeadsBootstrap.ts` 中 `backLayer` 等非 VFX 既有代码。

### T-04：2D `combo` Lv3+ 与 `colorCompleteRing` 双轨去重 + 镜像同步
- **目标文件**：
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`
  - `games/beads/src/view/play-page.ts`
  - `games/beads/src/view/play-page/draw-grid.ts`
  - `games/beads/src/view/play-page/draw-grid/overlays-locate.ts`
- **具体改法**：
  1. `drawComboVfx(builder, snap, theme = DEFAULT_VFX_THEME, gpuVfxActive = false)`：当 `snap.comboVfxKind === 'burst'` 时，仅在 `!gpuVfxActive` 下绘制 3 层 `drawBoardHalo` 爆发盘缘与全盘斜向扫光多边形；木牌、星芒与 5 级常驻状态盘缘栈（`m2Rim`/`urgent`/`fever`/`aura`）保持不变；
  2. `play-page.ts`：向 `drawComboVfx` 透传 `gpuPowerupVfxActive`（`theme.isClassic && !gpuPowerupVfxActive` 时保持原 2 参调用零行为变化，其余传 `(builder, snap, theme, gpuPowerupVfxActive)`）；
  3. `draw-grid.ts` 与 `draw-grid/overlays-locate.ts`：向 `drawGridOverlaysLocate` 透传 `gpuVfxActive = false`，并在 `colorCompleteRing` 门控中增加 `!gpuVfxActive &&`；
  4. 执行 `pnpm run framework:sync && pnpm run framework:sync:check` 同步全部 Cocos 镜像脚本。

### T-05：新增 Wave 2 聚焦回归测试并跑齐门禁
- **目标文件**：`games/beads/tests/vfx-v11-lifecycle-and-dedupe.test.ts`（新建，≤ 400L）
- **具体改法**：
  1. 覆盖 `spec.md §6` 全部 6 个场景（S1 相机分层快淡出 + 重复拖动不重置 `fadeLeftMs`、S2 全 8 类弹窗上升沿淡出与持续阻断、S3 离局回主菜单/切关/同关重开即时 `RESET_LEVEL` 且不误触发相机淡出、S4 屏外 `TRAY_TO_BOARD`/`BOARD_TO_BOARD`/`impact` 裁剪与钳位、S5 `gpuPowerupVfxActive=true` 时 2D `combo` Lv3+ 扫光/盘缘与 `colorCompleteRing` 退让且保留木牌与常驻盘缘栈、S6 静态接线与行数红线 `vfx-pool-runner ≤ 320L` / `vfx-director ≤ 260L` / `draw-grid ≤ 241L`）；
  2. 跑齐以下全部验证命令并回填 `checklist.md`（留 `[R]` 真机目检项未勾）：
     - `pnpm run framework:sync:check`
     - `pnpm run check:es5spread`
     - `pnpm run check:tasks`
     - `pnpm run check:arch`（核验白名单文件 0 新增违例，含 `§20-3` 清零）
     - `pnpm run typecheck`（核验本单文件 0 报错；披露既有 `table-mat-phase1-closeout.test.ts` TS6133）
     - `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/cocos/assets/scripts/vfx/vfx-director.ts games/beads/src/view/play-page/draw-grid.ts games/beads/tests/vfx-v11-lifecycle-and-dedupe.test.ts`
     - `pnpm --filter @wxgame/beads exec vitest run tests/vfx-v11-lifecycle-and-dedupe.test.ts tests/vfx-v11-visual-polish.test.ts tests/vfx-v11-core-remake.test.ts tests/vfx-flight-start-polish.test.ts tests/vfx-theme-manifest.test.ts tests/vfx-m3-full-cutover.test.ts tests/vfx-workshop-classic-lab.test.ts tests/vfx-m4-wiring-and-sakura-atlas.test.ts tests/vfx-gpu-foundation-static.test.ts tests/powerup-gpu-vfx-polish.test.ts tests/combo-audio-sync.test.ts tests/combo-toast-edge-clamp.test.ts tests/flight-fx.test.ts`

---

## Review Fix Queue

### T-Fix-01 [P1 · 一轮盲审规格纠偏：防止 `clearPanelVisible` 在 70ms 内误杀通关彩带 `victory-finale`]
- **目标文件**：
  - `games/beads/src/view/vfx-event-coords.ts`（同步镜像 `games/beads/cocos/assets/scripts/game/view/vfx-event-coords.ts`）
  - `games/beads/tests/vfx-v11-lifecycle-and-dedupe.test.ts`
- **根因**：`panels-rank-ad-coordinator.ts:248-250` 与 `step-hint-coordinator.ts:608-609` 在打开过关结算面板（`clearPanelVisible = true`）的同一帧启动 `fx.startConfetti()` 发射 `victory-finale`（且 2D `drawFinaleFireworks` 已退让给 GPU）；若 `isPlayModalOpen` 包含 `snap.clearPanelVisible`，同帧 `onAfterRender()` 会立即触发 `VFX_LC_MODAL_FADE` → `fadeOutForModal(70)`，把刚起播的 `1280ms` 通关彩带在 70ms 内误杀。
- **具体改法**：
  1. 在 `vfx-event-coords.ts` 的 `isPlayModalOpen` 中移除 `|| snap.clearPanelVisible`，保留其余 7 类阻断性模态弹窗（`metaOverlayOpen` / `panelVisible` / `finishPanelVisible` / `sprintSettleVisible` / `failOverlayActive` / `buyConfirmModalState !== 'closed'` / `rankPanel?.visible === true`）；通关彩带在玩家点击下一关、重玩或退出回主菜单时由 `VFX_LC_RESET_LEVEL` 即时清场；
  2. 更新 `vfx-v11-lifecycle-and-dedupe.test.ts` S2 用例：明确断言 `clearPanelVisible: true` 时 `isPlayModalOpen` 为 `false`、不触发 `VFX_LC_MODAL_FADE`（放行 `victory-finale`），随后切下一关/重玩/离局立即返回 `VFX_LC_RESET_LEVEL`。
- **验证命令**：
  - `pnpm run framework:sync && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/vfx-v11-lifecycle-and-dedupe.test.ts tests/vfx-m3-full-cutover.test.ts`

### T-Fix-02 [P2 · 热路径零分配优化]
- **目标文件**：`games/beads/src/view/vfx-event-coords.ts`（同步镜像）
- **具体改法**：将 `clipGameplayVfxToViewport` 内逐次调用分配的局部箭头闭包 `const inVp = (x, y) => ...` 外提为模块级纯函数 `function isInVfxViewport(x: number, y: number, visMin: number, visMax: number, designH: number, half: number): boolean`，保持 20 颗批飞热路径零分配（同 `WXG-T-1434 T-Fix-02` 判例）。
- **验证命令**：
  - `pnpm run framework:sync && pnpm run framework:sync:check`
  - `pnpm run check:es5spread && pnpm run check:arch`
  - `pnpm --filter @wxgame/beads exec vitest run tests/vfx-v11-lifecycle-and-dedupe.test.ts`

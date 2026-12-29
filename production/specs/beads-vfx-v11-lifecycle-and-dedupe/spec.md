# Spec — 《千面拼豆》光效 v1.1 重做 Wave 2：相机/弹窗/屏外生命周期同步与 2D 双轨去重

- **Feature**: `beads-vfx-v11-lifecycle-and-dedupe`
- **Task ID**: `WXG-T-1470`（原路线图预估号 `1469` 已由上一单 `beads·连击木牌与飘字左右极限列边缘防裁切` 占用，按单号不回收纪律顺延至 `WXG-T-1470`）
- **Target**: `games/beads`（2D 表现层 + 坐标/生命周期纯逻辑 + Cocos GPU 光效壳层）
- **Orchestration Mode**: 跨域编排子包（Wave 2 / 共 3 波，承接已闭环入库的 Wave 1 `WXG-T-1467` + 视觉拔高 `WXG-T-1468`）
- **Base Commit**: `3dbf41b409c46d1a9305f7213d6badca499e3deb`
- **Authoritative Sources**:
  - `games/beads/design/art/specs/vfx-design-principles.md`（v1.1，§3.2 双轨单一职责、§3.5 Z-Order/相机/屏外/生命周期红线、§9 第 6 项）
  - `docs/architecture/control-manifest.md`（L1–L5 工程铁律、`check:arch` §20-3 禁在 `view/**` 直判 `screen`/`overlay`/`phase`）
  - 知识库必读：`K-045`（脏工作树隔离）、`K-243`（存量红只报不修）、`K-249`/`K-256`/`K-258`（定长池与槽位全字段复位）

## 上下文读取预算声明（`WXG-T-1400`）

执行端必读文件总估算约 **19.5k tokens**（远低于 60k 阈值，直接按行区间精准读）：
- `games/beads/src/view/vfx-event-coords.ts`（94L，~1.2k tok）
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（318L，~6.5k tok）
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（252L，~4.2k tok）
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`（仅读 L125–245，~2.0k tok）
- `games/beads/src/view/play-page.ts`（L140–185，~0.8k tok）+ `draw-combo-vfx.ts`（L295–450，~2.2k tok）+ `draw-grid.ts`（L210–227）+ `draw-grid/overlays-locate.ts`（L195–222，~0.6k tok）
- `games/beads/tests/vfx-m3-full-cutover.test.ts`（255L，~2.0k tok）

---

## §1 背景与目标

Wave 1（`WXG-T-1467` + `WXG-T-1468`）已完成 `vfx-design-principles.md` v1.1 的轨迹统一、极端豆色钳位、8 珠面 4 光学材质族、时间/空间解耦丝带、分层余韵与视觉抛光，并经真机双视频实测结单入库（`3dbf41b40`）。

本单（**Wave 2**）集中收口 v1.1 §3.2、§3.5 与 §9 第 6 项的 4 条运行时协同短板：
1. **相机缩放/拖拽分层快淡出（§3.5-2）**：`< 250ms` 瞬态短效不干涉，`≥ 300ms` 棋盘锚定中长效（`sheen` / `rim` / `rimFrost` / `color-wave` / `windowRestore` / `iron-finale` / 空气余韵微尘）遇棋盘缩放或平移变化，在 **`60–80ms`（默认 `70ms`）** 内线性快淡出并释放槽位，消除光框悬空穿帮。
2. **弹窗避让、暂停与切关/离局即时清理（§3.5-1 & §3.5-4）**：利用 `AppPluginContract.onAfterRender()` 逐帧监测对局态、弹窗态与相机态——离开对局回主菜单 / 切关 / 同关重开当帧即刻调用 `d.resetForNewLevel()`；任意模态弹窗（暂停、设置、道具购买确认、结算、终局、冲刺结算、失败、好友榜、Meta 覆层）打开瞬间执行 `70ms` 快淡出并阻止新棋盘光效发射，消除特效穿模压弹窗字与暂停态半空定格。
3. **屏外退化同步（§3.5-3）**：与 `drawFlights` `onScreen` 保持同源——`TRAY_TO_BOARD` 目标格在屏外时不发跨屏长拖尾；`BOARD_TO_BOARD` 起点在屏外时同步钳位到可视区边缘，起终点双离屏则跳过；`impact`/`flight-end` 离屏则跳过。
4. **2D 双轨去重收口（§3.2）**：GPU 通道启用（`gpuPowerupVfxActive === true`）时，`drawComboVfx` 退让 2D Lv3+ `burst` 3 层盘缘晕与全盘斜扫多边形（保留木牌、星芒、5 级常驻盘缘状态栈），`drawGridOverlaysLocate` 退让 2D `colorCompleteRing` 单色齐备圆环；T0 / Canvas2D 完整保留 2D 兜底。

---

## §2 架构红线与既有约束

1. **零新增 `src/` 与 `scripts/` `.ts` 文件**（避免 L1 `.meta` 债）；纯逻辑集中落入 `games/beads/src/view/vfx-event-coords.ts` 并通过 `pnpm run framework:sync` 自动镜像至 Cocos。
2. **严格遵守 `check:arch §20-3`**：`games/beads/src/view/**` 内**禁止**出现 `\b(screen|overlay|phase)\s*[!=]==` 字符串比较！`vfx-event-coords.ts` 仅接收布尔参数（如 `inPlay`、`metaOverlayOpen`、`isTerminal`、`isPlaying`），字符串比对全部留在 Cocos 宿主 `BeadsBootstrap.ts`。
3. **三模块行数红线（由 `vfx-theme-manifest.test.ts` 与 `vfx-v11-core-remake.test.ts` 机械守）**：
   - `vfx-director.ts` **≤ 260 行**（当前 252L）
   - `vfx-pool-runner.ts` **≤ 320 行**（当前 318L，可通过紧凑整理冗余行腾出 8–12 行空间，⛔ 放宽上限）
   - `vfx-events.ts` 不修改（维持 491L ≤ 500L）
   - `draw-grid.ts` **≤ 241 行**（当前 227L）
4. **Cocos 壳层静态规范**：零 `Math.random()`、零裸 `wx.`/`tt.`、零 `.js` 相对导入后缀、热路径零分配（复用模块级/实例级状态对象）。
5. **保持 `resolveGameplayVfxDesignCoords` 与既有单测 100% 向后兼容**（`vfx-m3-full-cutover.test.ts` 断言 `BeadsBootstrap.ts` 包含 `resolveGameplayVfxDesignCoords`、`switchTheme`、`setReduceMotion`、`tier > 0`）。
6. **K-045 / K-243 工作树隔离**：当前仓内存在未提交的 `BeadsBootstrap.ts`（含 `backLayer` 参数）及台面垫/框架等无关脏文件；执行端仅允许在白名单内增量修改，严禁还原、暂存或改动白名单外文件，严禁动 `BeadsBootstrap.ts` 中 `backLayer` 等非 VFX 代码。

---

## §3 接口、数据与数值契约

### 3.1 屏外退化与生命周期纯逻辑（`games/beads/src/view/vfx-event-coords.ts`）

- **保留既有导出**：`resolveGameplayVfxDesignCoords(ev, snap, designH): VfxEmitEvent` 行为不变。
- **新增导出 1 — 屏外裁剪/同步**：
  ```ts
  export function clipGameplayVfxToViewport(
    ev: VfxEmitEvent,
    snap: Readonly<BeadsSnapshot>,
    designH: number,
  ): boolean
  ```
  - 可视区口径与 `drawFlights` 完全同源：`visMin = liveVisibleXMinVal()`、`visMax = liveVisibleXMaxVal()`、`half = Math.max(16, ev.cellSize) * 0.5`，在屏判据 `x >= visMin - half && x <= visMax + half && y >= -half && y <= designH + half`（Y-down 坐标 `y ∈ [0, designH]`）。
  - `ev.kind === 'flight-start'`:
    - `ev.stage === 1`（`TRAY_TO_BOARD`）：若终点 `(ev.toX, ev.toY)` 离屏，返回 `false`（与 `drawFlights` 瞬落同源，不发跨屏长拖尾）；否则返回 `true`。
    - `ev.stage === 2`（`BOARD_TO_BOARD`）：若起终点均离屏，返回 `false`；若仅起点离屏，原地将 `ev.x` 钳位至 `[visMin + half, visMax - half]`、`ev.y` 钳位至 `[half, designH - half]` 后返回 `true`。
  - `ev.kind === 'impact' || ev.kind === 'flight-end'`: 若 `(ev.x, ev.y)` 离屏，返回 `false`；否则返回 `true`。
  - 其余事件（`combo` / `color-wave` / `iron-finale` / `victory-finale` / `powerup-sweep`）：返回 `true`。

- **新增导出 2 — 模态弹窗汇总与生命周期状态机（零分配、零 §20-3 违例）**：
  ```ts
  export const VFX_LC_NONE = 0;
  export const VFX_LC_RESET_LEVEL = 1;    // 离局回主菜单 / 切关 / 同关终态重开 → resetForNewLevel()
  export const VFX_LC_CAMERA_FADE = 2;    // 缩放或平移变化 → fadeOutBoardMediumFx(70)
  export const VFX_LC_MODAL_FADE = 4;     // 模态弹窗刚打开（上升沿）→ fadeOutForModal(70)
  export const VFX_LC_MODAL_BLOCKED = 8;  // 模态弹窗当前覆盖中（持续态）→ 屏蔽新棋盘 VFX 发射

  export interface VfxLifecycleState {
    wasInPlay: boolean;
    hasLevel: boolean;
    mode: string;
    levelIndex: number;
    levelId: string;
    wasTerminal: boolean;
    modalOpen: boolean;
    hasCamera: boolean;
    camZoom: number;
    gridLeft: number;
    gridTop: number;
  }

  export function createVfxLifecycleState(): VfxLifecycleState;

  export function isPlayModalOpen(
    snap: Readonly<BeadsSnapshot>,
    metaOverlayOpen: boolean,
  ): boolean;

  export function evaluateVfxLifecycle(
    state: VfxLifecycleState,
    snap: Readonly<BeadsSnapshot> | null,
    inPlay: boolean,
    metaOverlayOpen: boolean,
    isTerminal: boolean,
    isPlaying: boolean,
  ): number;
  ```
  - `isPlayModalOpen(snap, metaOverlayOpen)` 精确判定（一轮盲审 P1 纠偏：排除 `clearPanelVisible`，因 `panels-rank-ad-coordinator.ts:248-250` 在打开结算面板同帧启动 `victory-finale` 彩带，若纳入将在 70ms 内误杀通关彩带；通关彩带由点击下一关/重玩/回主菜单时的 `VFX_LC_RESET_LEVEL` 即时清场）：
    `metaOverlayOpen || snap.panelVisible || snap.finishPanelVisible || snap.sprintSettleVisible || snap.failOverlayActive || snap.buyConfirmModalState !== 'closed' || snap.rankPanel?.visible === true`。
  - `evaluateVfxLifecycle` 规则：
    1. 若 `!inPlay || !snap`：若 `state.wasInPlay` 为 `true`，置 `VFX_LC_RESET_LEVEL`；复位 `wasInPlay = false`、`hasLevel = false`、`hasCamera = false`、`wasTerminal = false`、`modalOpen = false`，返回 flags。
    2. `levelChanged = state.hasLevel && (snap.mode !== state.mode || snap.levelIndex !== state.levelIndex || snap.levelId !== state.levelId)`；`restarted = state.wasTerminal && isPlaying`；若 `levelChanged || restarted`，置 `VFX_LC_RESET_LEVEL` 并重置 `hasCamera = false`（不误触发相机淡出）。
    3. `modal = isPlayModalOpen(snap, metaOverlayOpen)`：若 `modal` 置 `VFX_LC_MODAL_BLOCKED`；若 `modal && !state.modalOpen && !(flags & VFX_LC_RESET_LEVEL)`，置 `VFX_LC_MODAL_FADE`。
    4. 若 `!(flags & VFX_LC_RESET_LEVEL) && !modal && state.hasCamera`：若 `Math.abs(snap.camZoom - state.camZoom) > 0.002 || Math.abs(snap.gridLeft - state.gridLeft) > 1.5 || Math.abs(snap.gridTop - state.gridTop) > 1.5`，置 `VFX_LC_CAMERA_FADE`。
    5. 原地写回 `state` 全部字段（零分配）。

### 3.2 GPU 池分层快淡出（`vfx-pool-runner.ts` ≤ 320L & `vfx-director.ts` ≤ 260L）

- `vfx-pool-runner.ts`：
  - `QuadSlot` 新增 `fadeLeftMs: number; fadeDurMs: number;`（均在 `_createQuadPool`、`_activateQuad` 与 `clearActiveSlots` 归零，守 K-258）。
  - 新增 `fadeOutActive(fadeMs = 70, includeAllModal = false): void`：
    - `dur = Math.max(40, Math.min(80, Math.round(fadeMs)))`；
    - Quad 槽处理：
      - `includeAllModal === false`（相机缩放/拖拽模式）：**仅作用于 `!slot.isFlight && slot.durationMs >= 300`** 的活跃槽（覆盖 `sheen` / `rim` / `rimFrost` / `color-wave` / `windowRestore` / `iron-finale` / 余韵尘；严格放行 `< 250ms` 的 `flight-start` 丝带与头光核、`impact` 190ms 环与 195–240ms 碎屑、`combo` 260ms 环）；
      - `includeAllModal === true`（模态弹窗避让模式）：作用于 `_impactPool` / `_flightPool` / `_overlayPool` **全部**活跃 Quad 槽；同时将 `_ribbonPool` 活跃槽剩余时长钳位至 `≤ dur`（未开始延迟槽直接取消），并对 `_burstPsPool` / `_trailPsPool` / `_finalePsPool` 活跃槽立即 `stopSystem()` 并将回收宽限压至 `≤ dur`；
      - 对于仍处于 `delayMs > 0` 的未显示目标槽：直接 `active = false`、`node.active = false` 并归还 `_activeParticles`；
      - 对于已显示的目标槽：置 `slot.fadeDurMs = dur`，`slot.fadeLeftMs = slot.fadeLeftMs > 0 ? Math.min(slot.fadeLeftMs, dur) : dur`（防连续拖拽帧每帧把淡出重置回 70ms 导致永不淡出！）。
    - `_tickQuadArray`：若 `slot.fadeDurMs > 0`，先 `slot.fadeLeftMs -= dtMs`；若 `<= 0` 立即关闭并归还 `particleCount`；否则将颜色 alpha 额外乘以 `slot.fadeLeftMs / slot.fadeDurMs`。
- `vfx-director.ts`（≤ 260L）：
  - 新增 `fadeOutBoardMediumFx(fadeMs = 70): void { this._runner.fadeOutActive(fadeMs, false); }`
  - 新增 `fadeOutForModal(fadeMs = 70): void { this._runner.fadeOutActive(fadeMs, true); }`

### 3.3 宿主逐帧生命周期同步与屏外拦截（`BeadsBootstrap.ts`）

- 在 `beads-powerup-gpu-vfx` 插件内新增闭包状态 `const vfxLifecycle = createVfxLifecycleState();`：
  - 新增 `onAfterRender(): void`：
    - 读取 `d = self._vfxDirector`（若 `!d || !d.isReady` 早退）；
    - 读取 `shell = self._shell`、`snap = shell?.play?.snapshot ?? null`、`inPlay = shell?.screen === 'play'`、`metaOpen = (shell?.overlay ?? 'none') !== 'none'`、`isTerminal = snap ? (snap.phase === 'level-clear' || snap.phase === 'game-over' || snap.phase === 'finish') : false`、`isPlaying = snap?.phase === 'playing'`；
    - 调用 `const flags = evaluateVfxLifecycle(vfxLifecycle, snap, inPlay, metaOpen, isTerminal, isPlaying);`
    - 按优先级分发：
      - `(flags & VFX_LC_RESET_LEVEL) !== 0` → `d.resetForNewLevel()`；
      - `else if ((flags & VFX_LC_MODAL_FADE) !== 0)` → `d.fadeOutForModal(70)`；
      - `else if ((flags & VFX_LC_CAMERA_FADE) !== 0)` → `d.fadeOutBoardMediumFx(70)`；
    - 同步 `theme` / `reduceMotion`（仍保留事件回调内的同步以保向后兼容）。
  - 在 `VFX_EVENT_BUS_TOPIC` 监听内：
    - 若 `vfxLifecycle.modalOpen && ev.kind !== 'victory-finale'`，直接 `return`（弹窗遮挡期不发射新盘面光效）；
    - 对非 `powerup-sweep` 事件：先调用 `resolveGameplayVfxDesignCoords(ev, snap, designH)`，再调用 `if (!clipGameplayVfxToViewport(ev, snap, designH)) return;`。

### 3.4 2D 双轨去重收口（`play-page.ts`、`draw-combo-vfx.ts`、`draw-grid.ts`、`draw-grid/overlays-locate.ts`）

- `draw-combo-vfx.ts`：`drawComboVfx(builder, snap, theme = DEFAULT_VFX_THEME, gpuVfxActive = false)`:
  - 当 `snap.comboVfxKind === 'burst'` 且 `gpuVfxActive === true` 时：
    - 退让 3 层 `drawBoardHalo` 爆发盘缘（`if (burstRimAllowed && !gpuVfxActive)`）；
    - 退让全盘斜向多边形扫光（`if (!rm && !gpuVfxActive)`）；
    - **保留**：5 级常驻状态盘缘栈（`m2Rim` / `urgent` / `fever` / `aura`）、2D 菱形星芒、木牌与飘字文案及牌面火星。
- `play-page.ts`：向 `drawComboVfx` 透传 `gpuPowerupVfxActive`（`gpuPowerupVfxActive === false` 时保持零行为变化）。
- `draw-grid.ts` & `draw-grid/overlays-locate.ts`：`drawGridOverlaysLocate(..., gpuVfxActive = false)`，在 `colorCompleteRing` 条件增加 `!gpuVfxActive &&`（与 GPU `color-wave` 去重；T0 / Canvas2D 保留 2D 单色齐备圆环）。

---

## §4 文件变更白名单（Hard Whitelist）

### 允许修改（业务与运行时，共 7 个源文件 + 4 个自动同步 Cocos 镜像 + 1 个宿主）
1. `games/beads/src/view/vfx-event-coords.ts`（+ Cocos 镜像 `games/beads/cocos/assets/scripts/game/view/vfx-event-coords.ts`）
2. `games/beads/src/view/play-page.ts`（+ Cocos 镜像 `games/beads/cocos/assets/scripts/game/view/play-page.ts`）
3. `games/beads/src/view/play-page/draw-combo-vfx.ts`（+ Cocos 镜像 `games/beads/cocos/assets/scripts/game/view/play-page/draw-combo-vfx.ts`）
4. `games/beads/src/view/play-page/draw-grid.ts`（+ Cocos 镜像 `games/beads/cocos/assets/scripts/game/view/play-page/draw-grid.ts`）
5. `games/beads/src/view/play-page/draw-grid/overlays-locate.ts`（+ Cocos 镜像 `games/beads/cocos/assets/scripts/game/view/play-page/draw-grid/overlays-locate.ts`）
6. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（严守 `≤ 320L`）
7. `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（严守 `≤ 260L`）
8. `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`（仅改 `beads-powerup-gpu-vfx` 插件与导入，⛔ 触碰 `backLayer` 等既有脏区）

### 允许新增（仅 1 个聚焦测试文件 ≤ 400L）
9. `games/beads/tests/vfx-v11-lifecycle-and-dedupe.test.ts`

### 允许更新（交接自检与台账）
10. `production/specs/beads-vfx-v11-lifecycle-and-dedupe/checklist.md`
11. `production/specs/beads-vfx-v11-lifecycle-and-dedupe/tasks.md`（仅 `Review Fix Queue` 如有）
12. `production/TASKS.md`、`production/TASKS-DETAIL.md`（仅回填 `WXG-T-1470` 状态行与详情节）

### 严格禁止触碰
- ⛔ 禁止新增任何 `games/beads/src/**.ts` 或 `games/beads/cocos/assets/scripts/**.ts`（防 L1 `.meta` 债）；
- ⛔ 禁止手改任何 `.scene` / `.prefab` / `.meta` / `.plist` / `.effect` / `.png`；
- ⛔ 禁止修改 `vfx-events.ts`、`vfx-theme-manifest.ts`、`systems-index.md §3`；
- ⛔ 禁止触碰、暂存或还原仓内任何既有无关脏文件（K-045 / K-243）。

---

## §5 Out of Scope（本单明确不做）

1. **Wave 3 资源重制与 VfxLab 矩阵**：双主题 8 格全量合图精修、1D LUT / `.plist` 混合重制与 `VfxLab` 3×3×3 验收矩阵留待 Wave 3（下一单）。
2. **修改 `packages/framework`**：本单完全复用既有 `AppPluginContract.onAfterRender`，零框架改动。
3. **2D 连击木牌局部扫光去重**：`plaque-vfx.ts` 仅作用于木牌内部，与 GPU 全盘 `sheen` 不重叠，本单保留。
4. **修复仓内既有存量红**：`table-mat-phase1-closeout.test.ts:36` TS6133 等既有脏文件报错只披露不代修（K-243）。

---

## §6 验收场景（WHEN / THEN）

- **S1（相机缩放/拖拽分层快淡出）**：
  - WHEN 对局中 `snap.camZoom` 变化 `> 0.002` 或 `gridLeft`/`gridTop` 变化 `> 1.5`
  - THEN `evaluateVfxLifecycle` 返回 `VFX_LC_CAMERA_FADE`；`vfx-pool-runner.fadeOutActive(70, false)` 仅对 `!isFlight && durationMs >= 300` 的活跃 Quad 槽挂入 `70ms` 线性淡出（且重复触发不重置已缩小的 `fadeLeftMs`），`< 250ms` 的 `impact` 环与 `flight-start` 槽保持不受影响；延后未亮槽直接释放。
- **S2（弹窗打开避让与阻断）**：
  - WHEN 暂停面板（`panelVisible`）、道具购买确认（`buyConfirmModalState !== 'closed'`）、结算/失败/排行榜或 Meta 覆层任一打开
  - THEN 上升沿返回 `VFX_LC_MODAL_FADE | VFX_LC_MODAL_BLOCKED` 触发 `fadeOutForModal(70)`，持续帧返回 `VFX_LC_MODAL_BLOCKED` 且不重复触发 `MODAL_FADE`；弹窗关闭回到对局后自动解除阻断。
- **S3（离局/切关/同关重开即时清场）**：
  - WHEN 玩家从对局返回主菜单（`inPlay: true → false`）、切换关卡（`levelId` / `levelIndex` / `mode` 变化）或从终态（`level-clear` / `game-over` / `finish`）重开回到 `playing`
  - THEN `evaluateVfxLifecycle` 当帧即返回 `VFX_LC_RESET_LEVEL`（不依赖下一条 VFX 事件触发），宿主调用 `d.resetForNewLevel()` 清零全部槽位，且不误触发 `VFX_LC_CAMERA_FADE`。
- **S4（屏外退化同源）**：
  - WHEN `TRAY_TO_BOARD`（`stage=1`）目标格在可视区外时
  - THEN `clipGameplayVfxToViewport` 返回 `false` 跳过发射；
  - WHEN `BOARD_TO_BOARD`（`stage=2`）仅起点在可视区外时
  - THEN `clipGameplayVfxToViewport` 将起点钳位至可视区边缘并返回 `true`；起终点双离屏或 `impact` 离屏时返回 `false`。
- **S5（2D Lv3+ 连击与单色齐备双轨去重）**：
  - WHEN `drawPlayPage(..., { gpuPowerupVfxActive: true })` 绘制 `comboVfxKind === 'burst'` 与 `colorCompleteRingProgress > 0` 帧
  - THEN 相比 `gpuPowerupVfxActive: false` 严格减少 2D 3 层爆发盘缘 + 全盘斜扫多边形 + 2D 单色齐备圆环，同时 2D 连击木牌文案、星芒与 5 级常驻状态盘缘（沙漏青瓷/告急/Fever/心流光环）完好保留；`gpuPowerupVfxActive: false` 逐指令不变。
- **S6（静态与行数红线）**：
  - `vfx-pool-runner.ts ≤ 320L`、`vfx-director.ts ≤ 260L`、`draw-grid.ts ≤ 241L`；`check:arch` 对白名单全部文件 0 新增违例（含 `§20-3` 0 报错）；`framework:sync:check`、`check:es5spread`、`check:tasks` 全绿；新单测与既有全部 GPU VFX + 连击单测套件全绿。

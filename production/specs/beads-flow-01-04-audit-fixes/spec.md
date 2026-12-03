# Track A（FLOW-01~04）独立回溯盲审统一修复 Spec

- **Feature**: `beads-flow-01-04-audit-fixes`
- **Task ID**: `WXG-T-1154`
- **Target**: `beads + framework`
- **Orchestration Mode**: `跨域编排子包（beads 渲染/音频/相机/飞行池 + framework L0 契约 ADR 与 UiScopeTree 层序）`
- **Base Commit**: `8b0301545afb152076d0c947b87acd5ea586a16b`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §2.4 / §3.1–§3.4 / §3.7–§3.8`
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源，⛔ 本单不修改任何冻结数值）
  - `games/beads/design/gdd/input-control.md`（v2.14–v2.17）
  - `docs/architecture/adr/ADR-0030-beads-cocos-production-blit-carrier.md`、`ADR-0033-ui-container-layer-ordering.md`、`ADR-0040-layered-architecture-and-frozen-contracts.md`、`ADR-0041-core-runtime-contracts-and-renderer-pipeline.md`
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge/lessons/` 命中条目：`K-051` / `K-053` / `K-108` / `K-144` / `K-152`

## 1. Why

Track A 的 `TODO-FLOW-01 ~ TODO-FLOW-04`（`WXG-T-1146 ~ WXG-T-1149`）合入于跨 IDE 盲审工作流建立之前。经 Neon 四路零信任回溯盲审后，确认当前 `HEAD` 存在 **`6` 项 `[P0]` 阻断缺陷 + `11` 项 `[P1]` 严重缺陷**（集中体现在 Cocos 64 格固定图集被 Focus Dim 120ms 连续混色打穿、`check:contracts` L0 契约锁破坏、FLOW-04 接管触底拍后破坏 FLOW-02 五声音阶瀑布与触发取回误音/双震、`shiftTrayFlightTargets` 左移越界为 `-1`、`UiScopeTree` 双臂容器层序反转，以及 FLOW-03 相机手势/屏外箭头/弹窗冲突等）。本交接包统一锁死全部修法与回归单测契约，一次性清零。

## 2. What Changes

- `docs/architecture/adr/ADR-0042-audio-rate-and-backpan-contract-amendments.md`（**新增**）与 `packages/framework/contracts.lock.json`：补立 ADR 追认 `audio.ts`（`rate?`）与 `render.ts`（`backPan`/`setBackPan`）向后兼容扩展并重锁，修复 `check:contracts`。
- `packages/framework/src/platform/audio-synth.ts`：加固 `playbackRate.value` 有限正数校验与 `try/catch` 降级防护。
- `packages/framework/src/adapters/cocos/ui-scope-tree.ts`：补齐帧内顶层容器单调序校验（避免延迟首建容器后恒压先建弹窗），稳态帧零多余引擎调用。
- `games/beads/src/view/bead-render.ts` & `games/beads/src/view/play-page.ts`：Focus Dim 改用 `tintBlitOpts.alpha = 1 - dimMix` 原生透明度退让（零新图集格、消除每帧 ~32,000 次 `mixWith` 分配）；修正托盘可直清微光点 Y 轴为右上角；色位掩码补 `colorIdx <= 30` 防御边界；`drawFlights` 无条件使用 `flights` 容器包裹（修复矢量臂被托盘遮挡）。
- `games/beads/src/game/beads-game/feedback-fx.ts` & `games/beads/src/game/beads-game.ts` & `games/beads/src/game/beads-game/effects-dispatch.ts`：恢复盘内直填与 `N=2..6` 托→盘飞行的错峰五声音阶瀑布与末珠保底；禁用 `BOARD_TO_TRAY` 触发落子音/震动或阻塞落子屏蔽门；抑制第 0 帧批量 `HAPTIC_MAP` 重复震动；修复 `shiftTrayFlightTargets` 消费槽取消（防 `-1`/误藏）；修复冲刺 `_loadStage` 飞行泄漏、`reduceMotion` `delayMs = 0`、`popMs < 0` 精确触底门与过关清 `_colorWavePendingIdx`。
- `games/beads/src/game/beads-game/board-camera-controller.ts` & `games/beads/src/game/beads-game/input-router.ts`：修复捏合进/退单指清理 `_vRing` 与 `resetGesture`；屏外箭头改按可视盘带 `PUZZLE_BAND` 扫描/钳位并居中到 `BAND_MID_Y`；非 PLAYING 隐身 `panoramaMode` 且不扣 TTL；`buyConfirmOpen` 时优先响应弹窗；补间清 `Gliding`；低倍自动聚焦居中点击格。
- `games/beads/design/gdd/systems-index-changelog.md` & `games/beads/design/audio/audio-events.md`：补全 `v2.08`（`WXG-T-1148`）与对齐飞行落地时序描述。
- `games/beads/cocos/assets/scripts/**`、`games/breakout/cocos/assets/scripts/framework/**`：运行 `pnpm run framework:sync` 自动同步镜像。
- 测试：`games/beads/tests/flow-audit-regressions.test.ts`（**新增**）及既有测试补充/修正，全覆盖 `§6` 全部 10 条场景。

## 3. 接口、数据与数值契约

> 所有导出类型、函数签名、枚举值与常量须在此锁定；数值一律引用 `systems-index.md §3` 或配置真源，禁止引入未登记魔法数字。

### 3.1 `[P0-1]` + `[P1-2]` + `[P1-1]`（FLOW-01 Focus Dim 与托盘微光点）
- `games/beads/src/view/bead-render.ts`：
  - `drawTargetTile` 与 `drawFilledBead` 的 tint-blit 分支：始终保持 `tintBlitOpts.fx = tintFx(beadColorOf(inks, colorIdx))`（严禁把混色 hex 写入 `fx.base`，保证 Cocos `BeadsBlitCarrier` 唯一 `(maskId, base)` 键总数严格被锁在「关内色数 × 2」以内、永不击穿 64 格图集）。
  - 通过复用对象上的可选 `alpha` 通道调制退让：`tintBlitOpts.alpha = options.dimMix !== undefined && options.dimMix > 0 ? Math.max(0, 1 - options.dimMix) : undefined;`（每次写入前/后严格覆写或复位 `alpha`，严禁跨格泄漏）。
  - 删除热路径每格每帧调用的 `dimBaseColor → mixWith` 逻辑，实现 48×48 大盘热路径零堆分配；无选中态（`dimMix = 0 / undefined`）时 `alpha === undefined`，逐字节等价旧默认帧。
- `games/beads/src/view/play-page.ts`：
  - `drawTray` 组首槽可直清微光点坐标：因设计坐标系 Y 轴向上，改为 `const dotY = cy + TRAY_SLOT / 2 - TRAY_DOT_RADIUS_PX - 2;`（右上角，对齐 §3.3-2；`dotX` 保持 `cx + TRAY_SLOT / 2 - TRAY_DOT_RADIUS_PX - 2`）。
  - 32-bit 位掩码操作（`emptyColorMask`、`trayColorMask`、组首去重位）增加 `colorIdx > 0 && colorIdx <= 30` 防御边界。

### 3.2 `[P0-2]`（FLOW-02 冻结契约补锁与 `SynthAudioBackend` 加固）
- 新增 `docs/architecture/adr/ADR-0042-audio-rate-and-backpan-contract-amendments.md`，追认两处既有 L0 契约向后兼容可选扩展：
  - `packages/framework/src/contracts/audio.ts`：`AudioPlayOptions.rate?: number`（`WXG-T-1147`）
  - `packages/framework/src/contracts/render.ts`：`RenderModel.backPan` / `RenderModelBuilder.setBackPan`（`WXG-T-1115`）
- 执行 `node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-0042` 刷新 `packages/framework/contracts.lock.json`，确保 `check:contracts` 退出码为 `0`（⛔ 禁止改动 `contracts/*.ts` 正文内容）。
- `packages/framework/src/platform/audio-synth.ts`（`_startOneShot`）：赋值 `playbackRate.value` 前校验 `rate !== 1 && Number.isFinite(rate) && rate > 0 && src.playbackRate`，并用 `try/catch` 包裹赋值以防特定小游戏运行时 `playbackRate` 只读抛出。

### 3.3 `[P0-3]` + `[P0-4]` + `[P1-4]` + `[P1-5]` + `[P1-6]`（FLOW-02 × FLOW-04 飞行/音效/震动/生命周期）
- `games/beads/src/game/beads-game/feedback-fx.ts`：
  - **错峰传播**：
    - `pushTrayToBoard`：`n >= 2` 时 `const spread = n > FLIGHT_TRAY_TO_BOARD_LARGE_N ? FLIGHT_TRAY_TO_BOARD_SPREAD_MS : Math.min(FLIGHT_TRAY_TO_BOARD_SPREAD_MS, (n - 1) * 40);`
    - `pushBoardToBoard`：`n >= 2` 时同样计算 `const spread = Math.min(FLIGHT_TRAY_TO_BOARD_SPREAD_MS, (n - 1) * 40);` 与 `delay = (spread * Math.max(0, order)) / (n - 1);`（保持总时长在 `140–240ms` 预算内且多颗真正错峰触底）。
  - **严格区分落子 vs 取回**：
    - `_stepFlights` 与 `_pushFlight` 池满回退中，仅 `kind === FLIGHT_KIND_TRAY_TO_BOARD || kind === FLIGHT_KIND_BOARD_TO_BOARD` 调用 `_fireFlightBeat*`；`FLIGHT_KIND_BOARD_TO_TRAY` **禁止**触发 `placeBeat` 或修改音阶游标。
    - 新增 `_hasPlacementFlights()`（仅统计 `FLIGHT_KIND_TRAY_TO_BOARD` 与 `FLIGHT_KIND_BOARD_TO_BOARD` 且 `f.active && f.popMs < 0`）；`FeedbackFx.groupLanding` 与 `_stepColorWave` 改读 `_hasPlacementFlights()`（不被取回飞行误阻塞或吞音）。
  - **五声音阶步进与末珠保底**：
    - 恢复按批次步进逻辑：同批连续触发时整批索引 `+1` 爬升 `AUDIO_PLACE_PENTATONIC_RATES`（`[1.0, 1.122, 1.260, 1.498, 1.682, 2.0]`）；新一轮落子距上一轮在 `AUDIO_PLACE_SCALE_WINDOW_MS`（`2500ms`）内起始基准顺延 `+AUDIO_PLACE_SCALE_LEAN`（`0.5`），超时静默复位 `0`。
    - 在 `_fireFlightBeatAt` 内按 `AUDIO_PLACE_BEAT_MIN_INTERVAL * 1000`（`35ms`）对非末珠做节拍抽稀：**被抽稀掉的拍不推进音阶游标、不发 `placeBeat`**；而 `lastInBatch === true` 的末珠拍**强制放行**，确保整批多颗触发 4–6 记且最后一音严格落在末珠触底帧；`BeadsGame` 注入的 `placeBeat`（或 `AudioScheduler.play` 调用）对末珠拍保证不被 `AudioScheduler` 同窗吞掉（透传 `lastInBatch` 使末珠使用 `minInterval: 0`）。
  - **精确触底边界 & `reduceMotion` & 清理**：
    - `FlightSlot.popMs` 在未触底期置为 `-1`（`_pushFlight` 初始化为 `-1`），触底当帧改为 `f.popMs = Math.max(0, localMs - f.durationMs)`，`_hasFlyingFlights()` / `_hasPlacementFlights()` 统一判 `f.active && f.popMs < 0`（修复 `localMs === durationMs` 滞后 1 帧）。
    - `_pushFlight` 在 `this._host.reduceMotion` 为真时同步设置 `target.delayMs = 0; target.durationMs = 1;`。
    - `resetForLevel()` 同步清空 `_trayLandFx = null`、`_flightBeatOrdinal = 0`、`_flightBeatAtMs = -Infinity`（以及 `_placeScaleBase` / 批次状态），并清空 `_colorWavePendingIdx = -1`。
- `games/beads/src/game/beads-game/board-tap-router.ts` & `games/beads/src/game/beads-game.ts`：
  - `_emit` 对 `type === 'bead:placed'` 门控 `HAPTIC_MAP`：当 `this._fx.groupLanding` 为真时跳过第 0 帧重复 `haptic:trigger`（改由触底拍 `placeBeat` 按首/隔二/末拍节奏统一触发）。
  - `_loadStage`（冲刺换 stage）调用 `this._fx.resetForLevel()`，杜绝上一 stage 残余飞行泄漏到新 stage。
  - 进入 `level-clear` 时清零 `_colorWavePendingIdx`（防止 `combo_t3` 音效与 `medium` 震动泄漏到通关面板期）。

### 3.4 `[P0-5]`（FLOW-04 `shiftTrayFlightTargets` 取消消费槽）
- `games/beads/src/game/beads-game/feedback-fx.ts`（`shiftTrayFlightTargets(fromSlot, delta)`）：
  - 当 `delta === -1` 时：
    - 对 `_flights` 中 `f.active && f.kind === FLIGHT_KIND_BOARD_TO_TRAY`：若 `f.slot === fromSlot` 则立即 `f.active = false`（已被取走，禁止 `-1` 移位隐藏邻槽或变成 `-1` 飞出托盘）；若 `f.slot > fromSlot` 则 `f.slot -= 1`。
    - 对 `_trayLandFx.slots`：若 `slots[i] === fromSlot` 则置 `-1`；若 `slots[i] > fromSlot` 则 `-= 1`。
  - 当 `delta === 1` 时保持原有 `>= fromSlot` 后移 `+1`。

### 3.5 `[P0-6]`（FLOW-04 Cocos 双臂容器层序）
- `games/beads/src/view/play-page.ts`（`drawFlights`）：在 `snap.flightCount > 0 && !snap.reduceMotion` 时，移除 `if (socketTintArmActive())` 条件，**无条件**成对调用 `builder.beginContainer('flights')` / `builder.endContainer()`（使 `carrier=off` 矢量臂飞行珠同样置于 `'tray'` 容器之上；静态金样帧 `flightCount === 0` 仍不产生任何容器命令，`CONTAINER_EXPECT` 保持不变）。
- `packages/framework/src/adapters/cocos/ui-scope-tree.ts`（`UiScopeTree`）：
  - 在 `beginFrame()` 初始化一个帧内已进入非置顶顶层容器的最小游标（如 `_frameMaxOrder = -1`），每次 `enterContainer(id)` 且非 `this._hooks.topMost` 时：若该 `frame` 的节点已存在（`frame.own`）且其 `frame.order <= _frameMaxOrder`（说明本容器在早先帧首次创建得更晚/早，当前绘制序被逆转），调用 `this._hooks.raise?.(frame.own)` 将其压到后来者之上，并将本次序更新为最新单调递增序号；正常按序绘制时零 `raise` 调用（零额外引擎开销）。
  - 说明：`UiScopeTree` 的 `raise` 钩子已在 `bindings.ts` / `ui-scope-tree` 接口现成存在，修复后运行 `pnpm run framework:sync` 自动镜像至双端 Cocos。

### 3.6 `[P1-7]` ~ `[P1-11]`（FLOW-03 相机 6 态与导航精修 + 文档回写）
- `games/beads/src/game/beads-game/board-camera-controller.ts`：
  - `boardHeld`：进入 `pinching` 时清零 `_vHead = 0; _vCount = 0; _panDx = 0; _panDy = 0;`，且手动缩放时若 `_memoryActive` 正在生效且放大超出阈值则清除 `_memoryActive`（防止按钮长期卡在 `返回`）。
  - `pinching -> panning`：除更新 `_tapStart` 与 `_panLatched = true` 外，额外调用 `resetGesture(this._gesture)` 并清零 `_vHead = 0; _vCount = 0; _panDx = 0; _panDy = 0;`（禁止再落第二指或松手时继承旧锚点与旧速度）。
  - `_refreshOffscreenArrow`：可见判定与边缘内缩锚框统一使用 **`x ∈ [0, DESIGN_W], y ∈ [PUZZLE_BAND.yMin, PUZZLE_BAND.yMax]`**（内缩 `OFFSCREEN_ARROW_INSET = 28`；若落点与 `PANORAMA_RECT` 重叠则避让上移 `PANORAMA_RECT.h + 12`），发现首个落在可视盘带内的目标立即 `return` 早退；`centerOffscreenTarget` 居中到 `(DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2)`。
  - `panoramaMode` getter 改为 `return this._host.playing ? this._panoramaMode : 0;`；`step(dt)` 中 `_returnTtl` 倒扣移至 `if (!this._host.playing)` 门禁之后。
  - `_startTween`（及 `zoomDown` / `setZoom`）：立即清除在途 `Gliding`（`_state = 'idle'; _glideVx = 0; _glideVy = 0;`）。
  - `_startFocus`（`< 22dp` 低倍自动聚焦）：按目标倍率 `ZOOM_FOCUS_TARGET` 计算使点击设计格 `(x, y)` 居中于 `(DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2)` 的目标相机偏移并经 `clampCamera` 夹取，交由聚焦补间平滑推进（对齐 §3.1「居中点击格」规格）。
- `games/beads/src/game/beads-game/input-router.ts`：`readFrame` 在调用 `navigationHit` 前检查 `!this._host.buyConfirmOpen`，确保购买确认弹窗态绝不被导航热区拦截吞点击。
- 文档同步：`games/beads/design/gdd/systems-index-changelog.md` 补齐 `v2.08`（`WXG-T-1148`），`games/beads/design/audio/audio-events.md` 对齐飞行落地时长描述（注意保持 `ctx/ROUTES.md` 锚点标题完整）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `docs/architecture/adr/ADR-0042-audio-rate-and-backpan-contract-amendments.md`
- `games/beads/tests/flow-audit-regressions.test.ts`

### 允许修改
- `packages/framework/contracts.lock.json`
- `packages/framework/src/adapters/cocos/ui-scope-tree.ts`
- `packages/framework/src/platform/audio-synth.ts`
- `packages/framework/tests/adapters/cocos/ui-scope-tree.test.ts`（或既有 framework 测试目录内测试）
- `packages/framework/tests/platform/audio-synth.test.ts`
- `games/beads/src/view/bead-render.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/src/game/beads-game/input-router.ts`
- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/framework/**`（仅限 `pnpm run framework:sync` 自动镜像产物）
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动镜像产物）
- `games/breakout/cocos/assets/scripts/framework/**`（仅限 `pnpm run framework:sync` 自动镜像产物）
- `games/beads/design/gdd/systems-index-changelog.md`
- `games/beads/design/audio/audio-events.md`
- `games/beads/tests/selection-anchor.test.ts`
- `games/beads/tests/audio-dispatch.test.ts`
- `games/beads/tests/flight-fx.test.ts`
- `games/beads/tests/board-camera.test.ts`
- `games/beads/tests/play-page.test.ts`
- `games/beads/tests/bead-style-settings.test.ts`
- `games/beads/tests/scene-vfx.test.ts`
- `production/specs/beads-flow-01-04-audit-fixes/tasks.md`
- `production/specs/beads-flow-01-04-audit-fixes/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，含工作树既有的 2 个未追踪 `.meta`）
- ⛔ `games/beads/package.json`（保留用户已定 `1.0.163`）
- ⛔ `games/beads/src/view/palette.ts`、`games/beads/design/gdd/systems-index.md`
- ⛔ `games/beads/tests/ui-golden-scenes.ts` 及 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`
- ⛔ `games/beads/design/levels/**`、`games/beads/src/config/levels-data.ts`
- ⛔ `packages/framework/src/contracts/{audio,render}.ts`（正文禁止改写）
- ⛔ `production/specs/beads-flow-06-onboarding/**`（独立在途单，互不越界）

## 5. Out of Scope（明确不做）

- ❌ 修改任何冻结常量数值（`systems-index.md §3`）或色表（`palette.ts`）
- ❌ 修改或重抓 UI 金样本夹具（13/13 必须逐字节通过）
- ❌ 修改 `packages/framework/src/contracts/{audio,render}.ts` 正文内容（仅补 ADR 与刷新锁）
- ❌ 修改普通模式既有的 5.0s `placeCombo` 超时 `combo:break` 行为（保留 `place-combo.test.ts` 契约）
- ❌ 涉足 `TODO-FLOW-06` 新手引导实现

## 6. 验收场景（WHEN / THEN）

### Scenario 1: Focus Dim 零图集扩张与零 `mixWith` 分配
- **WHEN** 启用 `setBeadTintRuntime`，在 6 色与 14 色盘面上选中目标色并完整推进 `0..120ms`（≥ 7 帧）及 `reduceMotion = true`
- **THEN** 所有发出的 `tintFx.base` 均为原始色板 hex（唯一 `(maskId, base)` 键数恒 ≤ `色数 × 2`，远低于 64），非目标格通过 `cmd.alpha = 1 - dimMix` 退让，目标格与无选中态 `cmd.alpha === undefined`，`reduceMotion` 首帧即满档。

### Scenario 2: 托盘可直清微光点右上角 + 挡路豆轻环
- **WHEN** `trayActionableMask` 命中多色同色连续组且存在非选中同色尾槽；以及 `tray` 锚选中某色而盘面该色 `empty` 为 `0`
- **THEN** 仅组首槽绘制微光点且位置严格在右上角（`dotX > cx && dotY > cy`）；占坑异色错位珠绘制挡路轻环。

### Scenario 3: `check:contracts` 门禁转绿 + `SynthAudioBackend` `playbackRate` 单测
- **WHEN** 运行 `node tools/scripts/check-core-contracts.mjs` 与 `packages/framework/tests/platform/audio-synth.test.ts`
- **THEN** `check:contracts` 退出码 `0`（0 违例）；`audio-synth.test.ts` 验证合法 `rate` 生效、缺失 `playbackRate` 及 `rate <= 0 / NaN` 安全降级零抛错。

### Scenario 4: FLOW-02 × FLOW-04 真实端到端五声音阶瀑布 + 末珠保底
- **WHEN** 通过真实 `BeadsGame` + `AudioScheduler` 执行 4 颗 / 8 颗托盘归位与 6 颗盘内直填，并在 2.5s 内/外连击下一批
- **THEN** 每批多颗均向 `NullAudioBackend` 奏出 ≥ 3 记递增五声音阶 `AUDIO_CLIP_PLACE`（率值严格取自 `[1.0, 1.122, 1.260, 1.498, 1.682, 2.0]` 音阶点，非 `+0.5` 微音程），且最后一记精准卡在末珠触底帧；2.5s 内跨批起音顺延半档，超时静默归零。

### Scenario 5: 零取回误音 + 零第 0 帧双重震动
- **WHEN** 执行 `retrieveSelectedGroup`（`BOARD_TO_TRAY`，含池满场景）与批量落子（含 1 颗、4 颗、8 颗）
- **THEN** 取回产生 0 次 `AUDIO_CLIP_PLACE` 与 0 次 `haptic:trigger`；批量落子第 0 帧 `haptic:trigger` 为 0 次，触底期恰按「首拍 / 每间隔 2 / 末拍」触发 `light` 震动。

### Scenario 6: 快取在途托盘槽零错藏 / 零 `-1` 槽位
- **WHEN** 取回入槽 `0` 或槽 `1` 后 `50ms` 立即取出并放置该精确槽位（含同色尾槽 `selectedLastSlot`）
- **THEN** 对应在途飞行立即取消（无 `slot === -1`），已落稳的邻槽珠不被 `flightHidden` 误藏。

### Scenario 7: Cocos `UiScopeTree` 双臂容器层序
- **WHEN** `carrier=off` 下触发飞行，以及在 `UiScopeTree` 中先进入 `panel` 容器再首次进入 `flights` 后重入 `panel`
- **THEN** `drawFlights` 无条件发出 `flights` 容器压过 `tray`；`UiScopeTree` 自动保证重开 `panel` 时容器层级恒在 `flights` 之上，且稳态帧不触发多余 `raise`。

### Scenario 8: Sprint 换关清理 + 精确触底边界 + `reduceMotion` 零延后
- **WHEN** 冲刺模式末落子通关切至下一 stage；以精确 `dt` 命中 `localMs === f.durationMs`；开启 `reduceMotion` 进行多颗放置；或触发单色齐备同帧过关
- **THEN** 新 stage 活动飞行池为 0；精确触底帧 `_hasFlyingFlights() === false` 且同步触发 `colorCueClimax`；`reduceMotion` 飞行 `delayMs === 0`；过关态 `_colorWavePendingIdx` 已清零不误播 `combo_t3`。

### Scenario 9: FLOW-03 相机手势与导航全闭环
- **WHEN** 依次测：① 速拖 → 捏合 → 退单指 → 抬手 / 再落第二指；② 屏外目标分别在顶栏/托盘区外 vs 盘带外；③ 暂停/结算相位切换；④ 购买确认弹窗态点击导航重合区；⑤ `Gliding` 滑行中点全景/箭头；⑥ `pitch < 22dp` 点击 `1` 格 vs `≥ 4` 格同色空洞
- **THEN** ① 零假惯性滑行、零跳变；② 仅以 `PUZZLE_BAND` 判可见并钳位避让胶囊/底部且点击居中 `BAND_MID_Y`；③ 非 PLAYING `panoramaMode === 0` 且暂停不扣 TTL；④ 弹窗优先不吞点击；⑤ 补间即清 `Gliding`；⑥ `1` 格触发 220ms 聚焦并**居中点击格**，`≥ 4` 格直接放行落子。

### Scenario 10: 全仓零回归
- **WHEN** 完成全部修复后运行全仓验证门禁
- **THEN** `framework` + `beads` 全量 `vitest`（含 `ui-golden.test.ts` 13/13 零漂移）、`check:contracts`、`tsc --noEmit`、`check:arch`、`check:frozen-values`、`framework:sync:check`、`cocos:check` 与 `check:tasks` 全绿。

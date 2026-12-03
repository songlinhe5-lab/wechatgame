# Tasks: Track A（FLOW-01~04）独立回溯盲审统一修复

> 关联 Spec：`production/specs/beads-flow-01-04-audit-fixes/spec.md` ｜ Task ID：`WXG-T-1154`

## 执行端启动指令（复制到 Cursor / Trae / Qoder / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-flow-01-04-audit-fixes/`：
1. 完整阅读 `production/specs/beads-flow-01-04-audit-fixes/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 ADR-0030/0033/0040/0041。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续主任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 `palette.ts`、禁止 `Math.random()`）；不得触碰 `§5 Out of Scope`（严禁改 `contracts/*.ts` 正文、`palette.ts`、`systems-index.md`、`ui-golden-scenes.ts`、`wxg-t-298-ui-golden.json`、`games/beads/package.json`、未追踪 `.meta` 及 `production/specs/beads-flow-06-onboarding/`）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，涉及 `packages/framework/src/**` 或 `games/beads/src/**` 改动后务必运行 `pnpm run framework:sync`；收尾依次通过 `node tools/scripts/check-core-contracts.mjs`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run framework:sync:check`、`pnpm run cocos:check`、`framework` + `beads` 全量 `vitest` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 补立 `ADR-0042` 重锁 L0 契约并加固 `AudioSynth` 与 `UiScopeTree`
  - [x] SubTask 1.1: 补立 ADR-0042 并刷新 `contracts.lock.json`
    - **目标文件**：`docs/architecture/adr/ADR-0042-audio-rate-and-backpan-contract-amendments.md`、`packages/framework/contracts.lock.json`
    - **具体改法**：撰写 ADR-0042 追认 `audio.ts::AudioPlayOptions.rate?`（WXG-T-1147）与 `render.ts::backPan/setBackPan`（WXG-T-1115）向后兼容可选扩展；运行 `node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-0042` 更新锁文件。
    - **验证命令**：`node tools/scripts/check-core-contracts.mjs`
  - [x] SubTask 1.2: 加固 `SynthAudioBackend` `playbackRate` 与修复 `UiScopeTree` 容器序
    - **目标文件**：`packages/framework/src/platform/audio-synth.ts`、`packages/framework/src/adapters/cocos/ui-scope-tree.ts`
    - **具体改法**：`audio-synth.ts` 赋值 `playbackRate.value` 前校验 `Number.isFinite(rate) && rate > 0` 并用 `try/catch` 兜底；`ui-scope-tree.ts` 为非 `topMost` 顶层容器增加帧内单调序校验，序落后时调 `_hooks.raise` 纠正，稳态序零额外调用。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run`

- [x] Task 2: 修复 FLOW-01 Focus Dim 图集打穿、热路径分配与微光点坐标
  - [x] SubTask 2.1: Focus Dim 改走 `tintBlitOpts.alpha` 原生调制并修微光点 Y 轴
    - **目标文件**：`games/beads/src/view/bead-render.ts`、`games/beads/src/view/play-page.ts`
    - **具体改法**：`drawTargetTile` / `drawFilledBead` 的 tint 臂始终传原始 `beadColorOf(inks, colorIdx)` 进 `tintFx`，不再混色进 `fx.base`，改用 `tintBlitOpts.alpha = dimMix > 0 ? Math.max(0, 1 - dimMix) : undefined`（每次读写严格复位防跨格串味），删除热路径 `dimBaseColor → mixWith`；`play-page.ts` 修复组首微光点 `dotY = cy + TRAY_SLOT / 2 - TRAY_DOT_RADIUS_PX - 2`，并给 32-bit 位掩码加 `colorIdx <= 30` 防御边界。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/selection-anchor.test.ts tests/bead-render.test.ts tests/bead-style-settings.test.ts tests/scene-vfx.test.ts tests/ui-golden.test.ts`

- [x] Task 3: 修复 FLOW-02 × FLOW-04 音频瀑布、双重震动、槽位取消、容器层序与生命周期
  - [x] SubTask 3.1: 错峰五声音阶、末珠保底、禁用取回误音、`shiftTrayFlightTargets` 与精确触底门
    - 执行备注：批基线单一真源 = `pushGroupLand`（与 `pushTrayToBoard` 恒配对，`_fireFlightBeatAt` order=0 只读基线，⛔ 双计顺延）；`effects-dispatch.test.ts` K-106 断言按 §6 Scenario 5 口径最小修正（§4 白名单遗漏，已随报告披露）。
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-game/effects-dispatch.ts`
    - **具体改法**：`pushTrayToBoard` (`n >= 2`) 与 `pushBoardToBoard` (`n >= 2`) 启用 ≤ 80ms 错峰；`_fireFlightBeat*` 与 `groupLanding` / `_stepColorWave` 仅限落子路径（禁 `BOARD_TO_TRAY`）；恢复批内 `+1.0` / 跨批 `+0.5` 五声音阶步进 + 内部 35ms 抽稀 + `lastInBatch` 末珠强制放行；`shiftTrayFlightTargets(fromSlot, -1)` 对 `=== fromSlot` 立即置 `active = false`（`_trayLandFx` 置 `-1`）；`popMs` 未落地统一 `-1`（判 `popMs < 0`）；`reduceMotion` 时 `delayMs = 0`；`resetForLevel` 清 `_trayLandFx` / 音阶状态 / `_colorWavePendingIdx`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flight-fx.test.ts tests/audio-dispatch.test.ts tests/confetti.test.ts`
  - [x] SubTask 3.2: 抑制第 0 帧双重震动、Sprint 换关清理与 `drawFlights` 双臂容器化
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/src/view/play-page.ts`
    - **具体改法**：`BeadsGame._emit` 对 `bead:placed` 在 `this._fx.groupLanding` 为真时跳过第 0 帧 `HAPTIC_MAP` 衍生震动；`placeBeat` 对 `lastInBatch` 末珠保证不被 `AudioScheduler` 吞音；`_loadStage` 调用 `_fx.resetForLevel()`；进入 `level-clear` 清零 `_colorWavePendingIdx`；`drawFlights` 无条件使用 `beginContainer('flights')` / `endContainer()`（保证矢量臂亦高于 `tray`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flight-fx.test.ts tests/audio-dispatch.test.ts tests/play-page.test.ts tests/ui-golden.test.ts`

- [x] Task 4: 修复 FLOW-03 相机 6 态与导航闭环并回写文档
  - [x] SubTask 4.1: 修复捏合退单指、屏外箭头可视带、非 PLAYING 胶囊、弹窗优先、补间清惯性与点击格居中
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`、`games/beads/src/game/beads-game/input-router.ts`
    - **具体改法**：进出 `pinching` 清零速度环且 `pinching -> panning` 调 `resetGesture(this._gesture)`；`_refreshOffscreenArrow` 改按 `[0, DESIGN_W] × [PUZZLE_BAND.yMin, PUZZLE_BAND.yMax]` 判可见并钳位（避开 `PANORAMA_RECT`）、首可见即早退、`centerOffscreenTarget` 居中到 `BAND_MID_Y`；`panoramaMode` 非 PLAYING 返回 `0`、暂停不扣 `_returnTtl`、手捏放大清 `_memoryActive`；`_startTween`/`zoomDown`/`setZoom` 清 `Gliding`；`_startFocus` 平滑居中点击格；`InputRouter` 检查 `!buyConfirmOpen` 后再判 `navigationHit`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts tests/play-page.test.ts`
  - [x] SubTask 4.2: 同步 GDD 变更日志与音频文档，并刷新双端 Cocos 镜像
    - **目标文件**：`games/beads/design/gdd/systems-index-changelog.md`、`games/beads/design/audio/audio-events.md`、`games/beads/cocos/assets/scripts/**`、`games/breakout/cocos/assets/scripts/framework/**`
    - **具体改法**：在 `systems-index-changelog.md` 补 `v2.08`（`WXG-T-1148`），在 `audio-events.md` 对齐飞行落地时长描述；运行 `pnpm run framework:sync`。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run cocos:check`

- [x] Task 5: 补齐全部回归单测并跑通全仓库门禁
  - [x] SubTask 5.1: 按 `spec.md §6` 补齐 6×P0 + 11×P1 全部端到端/边界单测
    - 执行备注：新增 beads 24 条 + framework 8 条（audio-synth 5 / ui-scope-tree 3）；两包全量 2055 / 699 全绿。
    - **目标文件**：`packages/framework/tests/platform/audio-synth.test.ts`、`packages/framework/tests/adapters/cocos/ui-scope-tree.test.ts`、`games/beads/tests/flow-audit-regressions.test.ts`、`games/beads/tests/flight-fx.test.ts`（修正第 78–85 行取回误音断言为负向断言）及相关既有用例
    - **具体改法**：完整锁定 `spec.md §6` Scenario 1–10 全部正负向断言与边界条件，禁止削弱既有不变量。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run && pnpm --filter @wxgame/beads exec vitest run`
  - [x] SubTask 5.2: 全仓静态检查与综合门禁验收
    - 执行备注：verify-all 23 PASS / 2 FAIL（均既有基线：es5spread 2 处、assets 4 孤儿）/ 1 SKIP（check:size 既有）。
    - **目标文件**：`production/specs/beads-flow-01-04-audit-fixes/checklist.md`
    - **具体改法**：跑通所有门禁后更新 `checklist.md`。
    - **验证命令**：`node tools/scripts/check-core-contracts.mjs && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run framework:sync:check && pnpm run cocos:check && pnpm run verify`

## Task Dependencies

- Task 2, Task 3, Task 4 depend on Task 1 (`ADR-0042` & `ui-scope-tree.ts` landed first)
- Task 4.2 (`framework:sync`) depends on Task 1, Task 2, Task 3, Task 4.1
- Task 5 depends on Task 1, Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

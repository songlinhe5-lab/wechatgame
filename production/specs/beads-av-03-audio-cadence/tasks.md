# Tasks: Beads AV-03 普通关卡音频调参表与红线守卫

> 关联 Spec：`production/specs/beads-av-03-audio-cadence/spec.md` ｜ Task ID：`WXG-T-1166`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-av-03-audio-cadence/`（Task ID：`WXG-T-1166`，Base Commit：`a1fd7c8d8d0caf13dd34d6183b74f971517bdc57`）：
1. 完整阅读 `production/specs/beads-av-03-audio-cadence/spec.md`、`tasks.md`、`checklist.md`，以及 `spec.md` 列明的权威文档与 `knowledge/` 教训（`K-046`、`K-052`、`K-053`、`K-174`、`K-241`、`K-243`）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配；禁止改 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`systems-index.md`、`audioAssets.ts`、`src/view/**`、`__fixtures__/**`、`place-combo.test.ts`）；⛔ 不得触碰或暂存工作区原有的 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）。
4. 按 Task 1 → Task 4 顺序逐项执行并验证，全部门禁通过后再回填 `checklist.md §1–§4` 与 `§6` 实测摘要（保留 `§5` 等待盲审 PASS 后再由复审方结单），commit + push 并做 `git ls-remote` / `git reflog` 取证。
```

## Tasks

- [x] Task 1: 扩展普通关卡音频调参表、红线镜像与纯函数计算器
  - [x] SubTask 1.1: 扩展 `tuning/audio.ts`（8 档五声音阶、`NORMAL_AUDIO_CADENCE`、`AUDIO_HEARABLE_FLASH_HZ`、AV-04 调制类型与两纯函数）
    - **目标文件**：`games/beads/src/config/tuning/audio.ts`
    - **具体改法**：按 `spec.md §3.1` 扩展 `AUDIO_PLACE_PENTATONIC_RATES` 至 8 档 `[1.0, 1.122, 1.26, 1.498, 1.682, 2.0, 2.119, 2.245]`（`Object.freeze`）；新增 `AUDIO_PLACE_SCALE_BASE_MAX = 4`、`AUDIO_PLACE_SCALE_FALLBACK_STEP = 1`、`AUDIO_HEARABLE_FLASH_HZ = 3`、`NormalAudioCadenceTuning`、`NORMAL_AUDIO_CADENCE`、`AudioPlaceModulation`、`AudioPlaceModulator`；新增零分配纯函数 `advancePlaceScaleBase()` 与 `samplePentatonicRate()`。保留所有既有导出常量名称与数值不变。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tuning-modules.test.ts && pnpm run check:frozen-values`

- [x] Task 2: 独立批次音阶状态机、普通模式超时静默派发与规格同步
  - [x] SubTask 2.1: 重构 `feedback-fx.ts` 批次音阶推进与并发双槽游标，并在三处落子批前接入 `beginPlaceBatch()`
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-game/board-tap-router.ts`
    - **具体改法**：按 `spec.md §3.2` 在 `FeedbackFx` 新增 `beginPlaceBatch()`（调用 `advancePlaceScaleBase()`，含单批去重旗防双计，兼容无 `beginPlaceBatch()` 的直接单测调用）；`FlightSlot` 新增预分配 `batchId`、`batchBase` 字段，以双槽静态游标隔离 `< 200ms` 并发两批触底拍步进（热路径零 `new` / 零 `Map`）；`resetForLevel()` 复位全部音阶批状态与游标；在 `beads-game.ts`（`_placeSelected` 确认首颗落子前、`trayRestore` `plan.length > 0` 前）与 `board-tap-router.ts`（`directFill` 确认首颗落子前）调用 `beginPlaceBatch()`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-audit-regressions.test.ts tests/flight-fx.test.ts`
  - [x] SubTask 2.2: 落地普通模式 `combo:break(timeout)` 静默派发并同步 `audio-events.md`
    - **目标文件**：`games/beads/src/game/beads-game/effects-dispatch.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/design/audio/audio-events.md`
    - **具体改法**：按 `spec.md §3.3` 给 `attachAudioCues` 增加可选第四参 `isNormalMode: () => boolean = () => false`，当 `reason === 'timeout' && isNormalMode()` 时不派发 `AUDIO_CLIP_COMBO_BREAK`；`beads-game.ts` 传入 `() => this._mode === 'normal'` 并在 `_emit()` 中对普通模式 `combo:break(timeout)` 跳过 `heavy` 触觉（`combo:break` 总线事件不变）；同步更新 `audio-events.md` `§3.2` `sfx_place` 注与 `§4 A05-10` 行。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/place-combo.test.ts tests/sprint.test.ts && pnpm run typecheck`

- [x] Task 3: 新增 `audio-cadence.test.ts` 守卫套件并同步受影响单测
  - [x] SubTask 3.1: 新增 `games/beads/tests/audio-cadence.test.ts` 覆盖 `spec.md §6` S1–S4
    - **目标文件**：`games/beads/tests/audio-cadence.test.ts`
    - **具体改法**：按 `spec.md §6` S1–S4 编写完整确定性单测（零 `Math.random()`）：① `NORMAL_AUDIO_CADENCE` 冻结/同源/8 档单调与 `≤ 2.245` / 顶部 3 档爬升空间 / `samplePentatonicRate` 与 `advancePlaceScaleBase` 边界及 AV-04 调制透传与非法值防御；② 连续 10 批封顶 `scaleBaseMax = 4` 且批内仍爬升、`< 200ms` 并发两批顺延与双槽游标不串、精确 `2500ms` 边界 vs `2501ms` / `5100ms` 阶梯静默回落、拒绝不误推与 `resetForLevel()` 归零；③ 普通模式 `combo:break(timeout)` 零声零震 + 错色照常 + 冲刺模式两种 reason 照常；④ `AUDIO_HEARABLE_FLASH_HZ = 3` 全周期音频源（告急 1 Hz、拒绝 2 Hz、满槽 1 Hz、BGM 半开 1000ms 窗去重起音数 `≤ 3`）+ 8 颗批量 35ms 抽稀、窗长 `≤ 250ms` 与 `maxPerFrame = 6` 硬断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-cadence.test.ts`
  - [x] SubTask 3.2: 同步更新 `audio-dispatch.test.ts`、`effects-dispatch.test.ts`（及必要注释 `flow-audit-regressions.test.ts`）
    - **目标文件**：`games/beads/tests/audio-dispatch.test.ts`、`games/beads/tests/effects-dispatch.test.ts`、`games/beads/tests/flow-audit-regressions.test.ts`
    - **具体改法**：`audio-dispatch.test.ts`（A05-10 段）补充断言普通模式下 `combo:break(timeout)` 零 `sfx_combo_break` 与零 `heavy` 震动、`wrong` 仍与 `sfx_reject` 同帧并存；`effects-dispatch.test.ts` 补充 `attachAudioCues(..., isNormalMode = () => true)` 下 `timeout` 静默、`wrong` 照常与默认 `isNormalMode = false` 兼容断言；`flow-audit-regressions.test.ts` 确保既有 S4 断言不削弱并全绿。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-cadence.test.ts tests/audio-dispatch.test.ts tests/effects-dispatch.test.ts tests/flow-audit-regressions.test.ts tests/place-combo.test.ts tests/sprint.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

- [x] Task 4: 镜像同步、全量门禁与推送交验
  - [x] SubTask 4.1: 执行 `framework:sync`、全量 `verify` 并回填 `checklist.md`
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`、`production/specs/beads-av-03-audio-cadence/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`；确认 `check:frozen-values`、`check:arch`、`check:es5spread`、`check:links`、`check:tasks`、`ui-golden.test.ts`（13 态）、`bead-style-seal.test.ts`、`place-combo.test.ts` 全绿；回填 `checklist.md §1–§4` 与 `§6` 实测摘要（保留 `§5` 等待盲审 PASS）。
    - **验证命令**：`pnpm run verify`
  - [x] SubTask 4.2: 提交白名单改动并推送远端取证
    - **目标文件**：`production/specs/beads-av-03-audio-cadence/{tasks,checklist}.md`
    - **具体改法**：仅显式 `git add` 本单白名单改动（严禁触碰工作区原有 5 个并发脏文件），执行 `commit`（禁 `--no-verify`）+ `git push origin develop`，并用 `git ls-remote origin refs/heads/develop` 与 `git reflog show origin/develop -n 2` 取证回报。
    - **验证命令**：`git ls-remote origin refs/heads/develop && git reflog show origin/develop -n 2`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

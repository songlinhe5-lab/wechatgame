# Tasks: Beads AV-04 珠面材质差异化微振动与音色微调可扩展表

> 关联 Spec：`production/specs/beads-av-04-material-feedback/spec.md` ｜ Task ID：`WXG-T-1167`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-av-04-material-feedback/`（Task ID：`WXG-T-1167`，Base Commit：`d52acfb6380ec6f5e88a9c2b3f84e4033fd3cbaa`）：
1. 完整阅读 `production/specs/beads-av-04-material-feedback/spec.md`、`tasks.md`、`checklist.md`，以及 `spec.md` 列明的权威文档与 `knowledge/` 教训（`K-046`、`K-052`、`K-053`、`K-106`、`K-174`、`K-241`、`K-243`）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁非数组对象 spread；禁止改 `.scene/.prefab/.meta` 且不得为新镜像手工建 `.meta`；禁止动 `packages/framework/**`、`games/breakout/**`、`systems-index.md`、`audioAssets.ts`、`audio-voices.ts`、`bead-styles/registry.ts`、`skins/**`、`src/view/**`、`__fixtures__/**`、`audio-cadence.test.ts`、`place-combo.test.ts`）；⛔ 不得触碰或暂存工作区原有的 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）。
4. 按 Task 1 → Task 4 顺序逐项执行并验证，全部门禁通过后再回填 `checklist.md §1–§4` 与 `§6` 实测摘要（保留 `§5` 等待盲审 PASS 后再由复审方结单），commit + push 并做 `git ls-remote` / `git reflog` 取证。
```

## Tasks

- [x] Task 1: 创建珠面材质反馈纯数据可扩展表与纯函数计算器
  - [x] SubTask 1.1: 新增 `games/beads/src/config/bead-material-feedback.ts`
    - **目标文件**：`games/beads/src/config/bead-material-feedback.ts`
    - **具体改法**：按 `spec.md §3.1` 导出 `MaterialShortHapticKind`、范围常量（`MATERIAL_PLACE_RATE_MAX = 2.4`、`MATERIAL_RATE_MIN = 0.75`、`MATERIAL_VOLUME_MIN = 0.5`、`MATERIAL_VOLUME_MAX = 1.0`）、`BeadMaterialFeedbackProfile`、深冻结 `BEAD_MATERIAL_FEEDBACK_TABLE`（`facet-4` / `matte` / `jelly` / `pearl`）、`DEFAULT_BEAD_MATERIAL_FEEDBACK`，以及零分配纯函数 `resolveBeadMaterialFeedback`（用 `Object.prototype.hasOwnProperty.call` 防原型键误命中）、`modulatePlaceByMaterial`、`applyMaterialAudioRate`、`applyMaterialVolume`、`shouldVibrateOnPlaceBeat`。确保只依赖 `@wxgame/framework` 类型、`./tuning/bead-style.js` 与 `./tuning/audio.js`，无循环依赖。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch`

- [x] Task 2: 打通 `volume` 透传、材质派发接线与规格同步
  - [x] SubTask 2.1: 扩展 `game-settings.ts`、`effects-dispatch.ts` 与 `feedback-fx.ts`
    - **目标文件**：`games/beads/src/game/beads-game/game-settings.ts`、`games/beads/src/game/beads-game/effects-dispatch.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`
    - **具体改法**：按 `spec.md §3.2–§3.3`：① `GameSettings.sfx` 与 `SfxOpts` 增加可选 `volume?: number` 并透传至 `services.audio.play`；② `effects-dispatch.ts` 新增 `hapticKindForMaterial`，给 `attachAudioCues` 增加可选第五参 `getMaterialId?: () => string`，仅在传入时调制 `bead:placed`（非批量）、`tray:selected`、`board:selected`（叠乘 `AUDIO_BOARD_SELECT_RATE`），其余 clip 与默认未传参场景保持 100% 恒等；③ `FeedbackFxHost.placeBeat` 增加第 4 参 `order?: number`，在 `_fireFlightBeatAt` 与 `stepLandings` 传入 `order`（并收敛 `_placeBeatRate` 复用 `samplePentatonicRate`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/effects-dispatch.test.ts tests/flight-fx.test.ts tests/audio-cadence.test.ts`
  - [x] SubTask 2.2: 接入 `beads-game.ts` 实时 `beadStyle` 材质反馈并同步 `audio-events.md`
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/design/audio/audio-events.md`
    - **具体改法**：按 `spec.md §3.3`：① `_sfx` 透传 `volume?: number`；② `FeedbackFx` 宿主 `placeBeat(rate, vibrate, lastInBatch, order)` 实时读取 `self._settings.values.beadStyle`，用 `applyMaterialAudioRate`、`applyMaterialVolume`（⛔ 禁对象 spread 构造 opts，守 `check:es5spread`）与 `shouldVibrateOnPlaceBeat` 驱动落子音与安全微震；③ `_subscribe()` 传 `() => this._settings.values.beadStyle` 给 `attachAudioCues`；④ `_emit()` 触觉派生改调 `hapticKindForMaterial(type as string, this._settings.values.beadStyle)`；⑤ 更新 `audio-events.md §3.2` `sfx_place / sfx_select` 行补充 `[WXG-T-1167 · TODO-AV-04] 注`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-dispatch.test.ts tests/place-combo.test.ts tests/flow-audit-regressions.test.ts && pnpm run check:es5spread`

- [x] Task 3: 新增 `bead-material-feedback.test.ts` 全量机验并同步 `effects-dispatch.test.ts`
  - [x] SubTask 3.1: 新增 `games/beads/tests/bead-material-feedback.test.ts` 覆盖 `spec.md §6` S1–S4
    - **目标文件**：`games/beads/tests/bead-material-feedback.test.ts`
    - **具体改法**：按 `spec.md §6` 编写确定性单测（零 `Math.random()`）：① 表覆盖 `registeredStyleIds()` 全 4 款且深冻结、`facet-4` 恒等、全表率/音量/WeChat 安全 `light|medium|null` 与整数步幅检查、未知/空串/池外旧 id/原型链键回落默认、自定义扩展表（含 `'wood'`）零改代码命中、边界钳位与 `null` 静默防御、`modulatePlaceByMaterial` 协同；② 真实 `BeadsGame` 同局切换 `beadStyle` 实时生效（批量落子率序 `matte < facet-4 < pearl < jelly`、`volume` 实传 `AudioScheduler` 与后端、`pearl` 末拍 `medium` / `matte` `stride=3` / `jelly` `stride=1` 受 35ms 与 `maxPerFrame=6` 护栏、静音与关震动闸门零漏出）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bead-material-feedback.test.ts`
  - [x] SubTask 3.2: 同步扩充 `games/beads/tests/effects-dispatch.test.ts`
    - **目标文件**：`games/beads/tests/effects-dispatch.test.ts`
    - **具体改法**：保留全部既有断言不变，补充 `hapticKindForMaterial`、`attachAudioCues(..., getMaterialId)` 在 4 款材质下对 `bead:placed` / `tray:selected` / `board:selected` 传 `rate` + `volume`、对其余 9 个 clip 零调制及默认未传 `getMaterialId` 向后兼容断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bead-material-feedback.test.ts tests/effects-dispatch.test.ts tests/audio-cadence.test.ts tests/audio-dispatch.test.ts tests/flow-audit-regressions.test.ts tests/flight-fx.test.ts tests/place-combo.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

- [x] Task 4: 镜像同步、全量门禁与推送交验
  - [x] SubTask 4.1: 执行 `framework:sync`、全量 `verify` 并回填 `checklist.md`
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`、`production/specs/beads-av-04-material-feedback/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`（⛔ 禁止为新镜像 `bead-material-feedback.ts` 手工建 `.meta`）；确认 `typecheck`、`check:es5spread`、`check:arch`、`check:frozen-values`、`check:links`、`check:tasks`、`ui-golden.test.ts`、`bead-style-seal.test.ts` 全绿；回填 `checklist.md §1–§4` 与 `§6` 实测摘要（保留 `§5` 等待盲审 PASS）。
    - **验证命令**：`pnpm run verify`
  - [x] SubTask 4.2: 提交白名单改动并推送远端取证
    - **目标文件**：`production/specs/beads-av-04-material-feedback/{tasks,checklist}.md`
    - **具体改法**：仅显式 `git add` 本单白名单改动（严禁触碰工作区原有 5 个并发脏文件），执行 `commit`（禁 `--no-verify`）+ `git push origin develop`，并用 `git ls-remote origin refs/heads/develop` 与 `git reflog show origin/develop -n 2` 取证回报。
    - **验证命令**：`git ls-remote origin refs/heads/develop && git reflog show origin/develop -n 2`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

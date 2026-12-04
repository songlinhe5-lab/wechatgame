# Checklist: Beads AV-03 普通关卡音频调参表与红线守卫

> 关联：`production/specs/beads-av-03-audio-cadence/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1166`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`systems-index.md`、`audioAssets.ts`、`bgm_porch.mp3`、`src/view/**`、`__fixtures__/**`、`place-combo.test.ts`）
- [x] 未触碰或暂存工作区原有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）
- [x] 导出常量、类型与纯函数（`AUDIO_PLACE_PENTATONIC_RATES` 8 档 `≤2.245`、`AUDIO_PLACE_SCALE_BASE_MAX = 4`、`AUDIO_PLACE_SCALE_FALLBACK_STEP = 1`、`AUDIO_HEARABLE_FLASH_HZ = 3`、`NORMAL_AUDIO_CADENCE`、`advancePlaceScaleBase`、`samplePentatonicRate`、`AudioPlaceModulation`/`AudioPlaceModulator`、`beginPlaceBatch`、`attachAudioCues(..., isNormalMode)`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未实现 AV-04 材质表、未动 `§3.12` 冻结数值、未重产音频资产、未改 UI/视图层）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/beads/src/**` 无 `import 'cc'`，`packages/framework/**` 零修改
- [x] L4/L5：零 `Math.random()`；`FeedbackFx` 并发批游标与纯函数热路径零对象/Map 分配
- [x] 听觉红线：全周期音频源（告急 1 Hz、错误拒绝 2 Hz、满槽 1 Hz、BGM 半开 1000ms 窗去重起音数 `≤ 3`）均经单测机验严格 `<= AUDIO_HEARABLE_FLASH_HZ (3 Hz)`；批量落子 35ms 抽稀与 `maxPerFrame = 6` 合规

## 3. 测试覆盖与自动化门禁
- [x] 新增 `games/beads/tests/audio-cadence.test.ts` 并同步更新受影响单测（未削弱核心契约断言；`place-combo.test.ts` 零改动通过）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`audio-cadence`、`audio-dispatch`、`effects-dispatch`、`flow-audit-regressions`、`flight-fx`、`place-combo`、`sprint`、`tuning-modules`、`ui-golden`、`bead-style-seal`）全绿
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项如存在须核实原因，不当作 `PASS`）

## 4. 框架镜像与视觉零回归
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts`（S3 四腿）无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1166` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1166` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 定向单测与 `pnpm run verify` 实测汇总：
  - `audio-cadence.test.ts` 新增 **15 例**（S1×5 / S2×4 / S3×3 / S4×3）全绿；八件定向套件（`audio-cadence`/`audio-dispatch`/`effects-dispatch`/`flow-audit-regressions`/`place-combo`/`sprint`/`ui-golden`/`bead-style-seal`）**137/137 全绿**；`tuning-modules` 1/1、`flight-fx`+`flow-audit-regressions` 45/45。
  - `pnpm run verify` 26 项逐项执行：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（含 `check:frozen-values` / `check:arch` / `check:es5spread` / `check:links` / `check:tasks` / `framework:sync:check` / `check:size` / `cocos:check` / 全量 `test` 61.4s / `harness:smoke`）。
  - `flow-audit-regressions.test.ts` S8 断言仅做**字段面迁移**（旧单游标 `_flightBeatOrdinal` → 批游标双槽 + 批号 + 批旗全清，判据强度不降），S4 跨批/断窗既有断言零改动全绿；`place-combo.test.ts` 零改动全绿。
- 并发 `< 200ms` 连批、阶梯回落与 BGM 1000ms 滑窗起音密度实测读数：
  - `< 200ms` 并发两批（t=80ms 触发 Batch 2）：Batch 2 基准顺延 `0 → 0.5` 且 `_placeBatchAtMs` 续期；四记触底拍实测 `[1.0, 1.122, 1.061, 1.191]`（Batch 2 首拍 = `interp(0.5)`，⛔ 旧单游标串批读数 `1.26`）。
  - 阶梯回落（`base=2.5` 可达性经 6 次窗内 `beginPlaceBatch` 实证）：精确 `2500ms` ⇒ `3.0`（含边界算窗内）；`2501ms` ⇒ `1.5`；再 `5100ms` ⇒ `0`（向下钳 0）。封顶腿：连续 10 批窗内基准封顶 `4`，第 11 批 4 颗实测爬升 `[1.682, 2.0, 2.119, 2.245]`（不贴顶变平）。
  - BGM 合成回退轨（`audio-voices.ts` 谱表，24 拍 × 833.33ms 循环）：每个起音为左端的半开 `[t, t+1000)` 窗（含循环接缝）去重起音数实测最大 **2** ≤ `AUDIO_HEARABLE_FLASH_HZ (3)`；告急 1 Hz / 拒绝 2 Hz / 满槽 1 Hz 换算断言全过。
  - 真实 `BeadsGame` 8 颗批量落子：抽稀后拍数落 `[3,6]`、相邻非末拍帧距 ≥2 帧（≥33ms）、批窗长 ≤250ms、单帧全 clip 发声数 ≤6（`AUDIO_MAX_PER_FRAME`）全绿。

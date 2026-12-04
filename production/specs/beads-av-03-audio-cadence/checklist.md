# Checklist: Beads AV-03 普通关卡音频调参表与红线守卫

> 关联：`production/specs/beads-av-03-audio-cadence/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1166`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`systems-index.md`、`audioAssets.ts`、`bgm_porch.mp3`、`src/view/**`、`__fixtures__/**`、`place-combo.test.ts`）
- [ ] 未触碰或暂存工作区原有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）
- [ ] 导出常量、类型与纯函数（`AUDIO_PLACE_PENTATONIC_RATES` 8 档 `≤2.245`、`AUDIO_PLACE_SCALE_BASE_MAX = 4`、`AUDIO_PLACE_SCALE_FALLBACK_STEP = 1`、`AUDIO_HEARABLE_FLASH_HZ = 3`、`NORMAL_AUDIO_CADENCE`、`advancePlaceScaleBase`、`samplePentatonicRate`、`AudioPlaceModulation`/`AudioPlaceModulator`、`beginPlaceBatch`、`attachAudioCues(..., isNormalMode)`）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未实现 AV-04 材质表、未动 `§3.12` 冻结数值、未重产音频资产、未改 UI/视图层）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/beads/src/**` 无 `import 'cc'`，`packages/framework/**` 零修改
- [ ] L4/L5：零 `Math.random()`；`FeedbackFx` 并发批游标与纯函数热路径零对象/Map 分配
- [ ] 听觉红线：全周期音频源（告急 1 Hz、错误拒绝 2 Hz、满槽 1 Hz、BGM 半开 1000ms 窗去重起音数 `≤ 3`）均经单测机验严格 `<= AUDIO_HEARABLE_FLASH_HZ (3 Hz)`；批量落子 35ms 抽稀与 `maxPerFrame = 6` 合规

## 3. 测试覆盖与自动化门禁
- [ ] 新增 `games/beads/tests/audio-cadence.test.ts` 并同步更新受影响单测（未削弱核心契约断言；`place-combo.test.ts` 零改动通过）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest`（`audio-cadence`、`audio-dispatch`、`effects-dispatch`、`flow-audit-regressions`、`flight-fx`、`place-combo`、`sprint`、`tuning-modules`、`ui-golden`、`bead-style-seal`）全绿
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项如存在须核实原因，不当作 `PASS`）

## 4. 框架镜像与视觉零回归
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts`（S3 四腿）无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1166` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1166` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 定向单测与 `pnpm run verify` 实测汇总：
- 并发 `< 200ms` 连批、阶梯回落与 BGM 1000ms 滑窗起音密度实测读数：

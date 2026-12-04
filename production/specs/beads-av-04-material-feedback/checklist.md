# Checklist: Beads AV-04 珠面材质差异化微振动与音色微调可扩展表

> 关联：`production/specs/beads-av-04-material-feedback/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1167`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`systems-index.md`、`audioAssets.ts`、`audio-voices.ts`、`bgm_porch.mp3`、`bead-styles/registry.ts`、`skins/**`、`src/view/**`、`__fixtures__/**`、`audio-cadence.test.ts`、`place-combo.test.ts`）
- [ ] 未触碰或暂存工作区原有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）；未为新镜像 `bead-material-feedback.ts` 手工建 `.meta`
- [ ] `BEAD_MATERIAL_FEEDBACK_TABLE` 覆盖 `registeredStyleIds()` 全 4 款珠面并支持纯数据表零代码扩展；未知/池外/原型污染键回落 `DEFAULT_BEAD_MATERIAL_FEEDBACK`
- [ ] 导出常量、类型与纯函数（`MaterialShortHapticKind`、`MATERIAL_PLACE_RATE_MAX = 2.4`、`MATERIAL_RATE_MIN = 0.75`、`MATERIAL_VOLUME_MIN = 0.5`、`MATERIAL_VOLUME_MAX = 1.0`、`resolveBeadMaterialFeedback`、`modulatePlaceByMaterial`、`applyMaterialAudioRate`、`applyMaterialVolume`、`shouldVibrateOnPlaceBeat`、`hapticKindForMaterial`、`attachAudioCues(..., getMaterialId)`）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5、ES5 Spread 与微信短震安全）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/beads/src/**` 无 `import 'cc'`，`packages/framework/**` 零修改
- [ ] L4/L5：零 `Math.random()`；材质解析与热路径零对象/Map 分配，无非数组对象 spread（`check:es5spread` 通过）
- [ ] 微信短震安全：材质微震严格限定在 `'light' | 'medium' | null` 子集，绝不发出 `'selection'`/`'success'`/`'warning'`/`'error'`/`'heavy'` 等退化 `vibrateLong` 的值
- [ ] 倍频安全与降级：所有材质叠乘倍频钳在 `[0.75, 2.40]`、音量钳在 `[0.5, 1.0]`；`vibrateOn = false` 与 `sfxMuted = true` 仍严格零震/零声

## 3. 测试覆盖与自动化门禁
- [ ] 新增 `games/beads/tests/bead-material-feedback.test.ts` 并扩展 `effects-dispatch.test.ts`；`audio-cadence.test.ts` 与 `place-combo.test.ts` 零改动全绿
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest`（`bead-material-feedback`、`effects-dispatch`、`audio-cadence`、`audio-dispatch`、`flow-audit-regressions`、`flight-fx`、`place-combo`、`ui-golden`、`bead-style-seal`）全绿
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项如存在须核实原因，不当作 `PASS`）

## 4. 框架镜像与视觉零回归
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（镜像含 `games/beads/cocos/assets/scripts/game/config/bead-material-feedback.ts`）
- [ ] `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts`（S3 四腿）无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1167` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1167` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 定向单测与 `pnpm run verify` 实测汇总：
- 4 款珠面实测倍频/音量/触觉步幅与同局实时切换表现：

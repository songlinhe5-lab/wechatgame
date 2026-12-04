# Checklist: Beads AV-04 珠面材质差异化微振动与音色微调可扩展表

> 关联：`production/specs/beads-av-04-material-feedback/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1167`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`systems-index.md`、`audioAssets.ts`、`audio-voices.ts`、`bgm_porch.mp3`、`bead-styles/registry.ts`、`skins/**`、`src/view/**`、`__fixtures__/**`、`audio-cadence.test.ts`、`place-combo.test.ts`）
- [x] 未触碰或暂存工作区原有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）；未为新镜像 `bead-material-feedback.ts` 手工建 `.meta`
- [x] `BEAD_MATERIAL_FEEDBACK_TABLE` 覆盖 `registeredStyleIds()` 全 4 款珠面并支持纯数据表零代码扩展；未知/池外/原型污染键回落 `DEFAULT_BEAD_MATERIAL_FEEDBACK`
- [x] 导出常量、类型与纯函数（`MaterialShortHapticKind`、`MATERIAL_PLACE_RATE_MAX = 2.4`、`MATERIAL_RATE_MIN = 0.75`、`MATERIAL_VOLUME_MIN = 0.5`、`MATERIAL_VOLUME_MAX = 1.0`、`resolveBeadMaterialFeedback`、`modulatePlaceByMaterial`、`applyMaterialAudioRate`、`applyMaterialVolume`、`shouldVibrateOnPlaceBeat`、`hapticKindForMaterial`、`attachAudioCues(..., getMaterialId)`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5、ES5 Spread 与微信短震安全）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/beads/src/**` 无 `import 'cc'`，`packages/framework/**` 零修改
- [x] L4/L5：零 `Math.random()`；材质解析与热路径零对象/Map 分配，无非数组对象 spread（`check:es5spread` 通过）
- [x] 微信短震安全：材质微震严格限定在 `'light' | 'medium' | null` 子集，绝不发出 `'selection'`/`'success'`/`'warning'`/`'error'`/`'heavy'` 等退化 `vibrateLong` 的值
- [x] 倍频安全与降级：所有材质叠乘倍频钳在 `[0.75, 2.40]`、音量钳在 `[0.5, 1.0]`；`vibrateOn = false` 与 `sfxMuted = true` 仍严格零震/零声

## 3. 测试覆盖与自动化门禁
- [x] 新增 `games/beads/tests/bead-material-feedback.test.ts` 并扩展 `effects-dispatch.test.ts`；`audio-cadence.test.ts` 与 `place-combo.test.ts` 零改动全绿
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`bead-material-feedback`、`effects-dispatch`、`audio-cadence`、`audio-dispatch`、`flow-audit-regressions`、`flight-fx`、`place-combo`、`ui-golden`、`bead-style-seal`）全绿
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项如存在须核实原因，不当作 `PASS`）

## 4. 框架镜像与视觉零回归
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（镜像含 `games/beads/cocos/assets/scripts/game/config/bead-material-feedback.ts`）
- [x] `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts`（S3 四腿）无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1167` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1167` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 定向单测与 `pnpm run verify` 实测汇总：
  - `bead-material-feedback.test.ts` 14 例全绿（S1 表完整性/深冻结/安全防线/纯数据扩展/S2 调制纯函数/S3 端到端切换/音量实传/触觉步幅/静音零漏出/S4 facet-4 恒等）；
  - `effects-dispatch.test.ts` 21 例全绿（含 [WXG-T-1167] 5 腿：4 款材质 `bead:placed`/`tray:selected`/`board:selected` 透传 rate+volume、其余 9 clip 零调制、`hapticKindForMaterial` 委托、未传 `getMaterialId` 恒等、池外 id 回落）；
  - 定向组合 9 文件 166 例全绿（`audio-cadence` 15 / `audio-dispatch` 41 / `flow-audit-regressions` 24 / `flight-fx` 21 / `place-combo` 5 / `ui-golden` 13 / `bead-style-seal` 12）；
  - `pnpm run verify` 26/26 全绿（PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0；耗时 ~155s）。
- 4 款珠面实测倍频/音量/触觉步幅与同局实时切换表现：
  - `facet-4`（stride=2, light/light）：`rate=1.0, volume=1.0`，触觉判定逐拍等价旧 `vibrate` 公式（`order===0 || order%2===0 || lastInBatch`），默认档零回归；
  - `matte`（stride=3, light/light）：`rate=0.94, volume=0.92`，触觉稀疏（3 拍 1 震），实测批量 6 颗触底拍触觉数 ≤ facet-4；
  - `jelly`（stride=1, light/light）：`rate=1.06, volume=0.96`，顶档 `2.245×1.06=2.3797 ≤ 2.40`（K-241 闭式验算），触觉每拍皆震（受 35ms 抽稀与 `maxPerFrame=6` 护栏）；
  - `pearl`（stride=2, light/medium）：`rate=1.02, volume=0.98`，末拍恰 1 枚 `medium` 收尾，过程拍全 `light`；
  - 同局实时切换：facet-4 批量后切 jelly，下一批 volume 即 0.96（零重开关卡，`resolveBeadMaterialFeedback` 读实时 `beadStyle` 无缓存）。

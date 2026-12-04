# Checklist: Beads AV-02 ASMR 真实采样音色与双新 Clip 升级

> 关联：`production/specs/beads-av-02-asmr-audio/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1165`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`bgm_porch.mp3`、`src/view/**`、`__fixtures__/**`）
- [ ] 未触碰或暂存工作区原有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）
- [ ] 导出常量、函数签名与字段（`AUDIO_CLIP_IRON_STEAM`、`AUDIO_CLIP_COLOR_COMPLETE`、`AUDIO_CLIP_TOTAL = 22`、`AUDIO_SFX_BASE64_BUDGET_KB = 120`、`AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291`、`AUDIO_ASSETS` 21 条、`AUDIO_ASSET_DURATIONS_MS`、`hapticKindFor('level:cleared') === undefined`）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `TODO-AV-03` 调参表与 `TODO-AV-04` 材质微调表，未假造 `[R]` 真机试听 PASS）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/beads/src/**` 无 `import 'cc'`，`packages/framework/**` 零修改
- [ ] L4/L5：`gen-sfx.mjs` 与运行时均未使用 `Math.random()`；`audioAssets.ts` 零动态加载与零副作用
- [ ] 体积与内存：全 21 条 SFX `gen-sfx.mjs` 实测 base64 总量 `<= 120 KB`，估算解码 PCM `<= 1.2 MB`，`check:size` 主包 `<= 3600 KB`（红线 `4096 KB`）；全 21 条时长严格 `<= ux-spec §5` 硬上限；`AUDIO_HEARABLE_FLASH_HZ <= 3 Hz`

## 3. 测试覆盖与自动化门禁
- [ ] 新增 `games/beads/tests/audio-asmr-assets.test.ts` 并同步更新 5 个受影响单测文件（未削弱核心契约断言）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run check:size` 通过并记录主包实测读数
- [ ] 定向 `vitest`（`audio-asmr-assets`、`audio-dispatch`、`effects-dispatch`、`iron-finale`、`confetti`、`flow-audit-regressions`、`ui-golden`、`bead-style-seal`）全绿
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 资产实测表与框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] 已将 `gen-sfx.mjs` 打印的 21 条实测表（ms / 上限 / mp3KB / b64KB / pcmKB / 状态）与 `check:size` 读数完整回填至下方 `§6`
- [ ] `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts` 无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1165` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1165` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 21 条 SFX `gen-sfx.mjs` 实测表：`[待回填]`
- `check:size` 实测读数：`[待回填]`
- 遗留与 `[R]` 真机待验项记录：`[待回填]`

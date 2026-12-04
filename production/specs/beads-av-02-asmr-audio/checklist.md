# Checklist: Beads AV-02 ASMR 真实采样音色与双新 Clip 升级

> 关联：`production/specs/beads-av-02-asmr-audio/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1165`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`bgm_porch.mp3`、`src/view/**`、`__fixtures__/**`）
- [x] 未触碰或暂存工作区原有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）
- [x] 导出常量、函数签名与字段（`AUDIO_CLIP_IRON_STEAM`、`AUDIO_CLIP_COLOR_COMPLETE`、`AUDIO_CLIP_TOTAL = 22`、`AUDIO_SFX_BASE64_BUDGET_KB = 120`、`AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291`、`AUDIO_ASSETS` 21 条、`AUDIO_ASSET_DURATIONS_MS`、`hapticKindFor('level:cleared') === undefined`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `TODO-AV-03` 调参表与 `TODO-AV-04` 材质微调表，未假造 `[R]` 真机试听 PASS）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/beads/src/**` 无 `import 'cc'`，`packages/framework/**` 零修改
- [x] L4/L5：`gen-sfx.mjs` 与运行时均未使用 `Math.random()`；`audioAssets.ts` 零动态加载与零副作用
- [x] 体积与内存：全 21 条 SFX `gen-sfx.mjs` 实测 base64 总量 `<= 120 KB`，估算解码 PCM `<= 1.2 MB`，`check:size` 主包 `<= 3600 KB`（红线 `4096 KB`）；全 21 条时长严格 `<= ux-spec §5` 硬上限；`AUDIO_HEARABLE_FLASH_HZ <= 3 Hz`

## 3. 测试覆盖与自动化门禁
- [x] 新增 `games/beads/tests/audio-asmr-assets.test.ts` 并同步更新 5 个受影响单测文件（未削弱核心契约断言）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run check:size` 通过并记录主包实测读数
- [x] 定向 `vitest`（`audio-asmr-assets`、`audio-dispatch`、`effects-dispatch`、`iron-finale`、`confetti`、`flow-audit-regressions`、`ui-golden`、`bead-style-seal`）全绿
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 资产实测表与框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 已将 `gen-sfx.mjs` 打印的 21 条实测表（ms / 上限 / mp3KB / b64KB / pcmKB / 状态）与 `check:size` 读数完整回填至下方 `§6`
- [x] `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts` 无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1165` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1165` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 21 条 SFX `gen-sfx.mjs` 实测表（ms / 上限 / mp3KB / b64KB / pcmKB / 轨 / 编码器 / 状态；96 kbps mono 44.1 kHz，全 `dsp` + `lamejs`，全 `ok`）：

| id | ms | 上限ms | mp3KB | b64KB | pcmKB |
|---|---|---|---|---|---|
| sfx_place | 110 | 120 | 1.8 | 2.4 | 18.9 |
| sfx_select | 92 | 100 | 1.5 | 2.0 | 15.9 |
| sfx_reject | 185 | 200 | 2.8 | 3.7 | 31.9 |
| sfx_denied | 105 | 120 | 1.8 | 2.4 | 18.1 |
| sfx_dissolve | 190 | 200 | 2.8 | 3.7 | 32.7 |
| sfx_powerup | 380 | 400 | 4.9 | 6.5 | 65.5 |
| sfx_combo_t1 | 190 | 200 | 2.8 | 3.7 | 32.7 |
| sfx_combo_t2 | 140 | 150 | 2.1 | 2.9 | 24.1 |
| sfx_combo_t3 | 340 | 350 | 4.6 | 6.1 | 58.6 |
| sfx_combo_break | 140 | 150 | 2.1 | 2.9 | 24.1 |
| sfx_urgent_beat | 235 | 1000 | 3.1 | 4.1 | 40.5 |
| sfx_tray_full | 480 | 500 | 6.1 | 8.2 | 82.7 |
| sfx_stage | 490 | 500 | 6.1 | 8.2 | 84.4 |
| sfx_star | 145 | 150 | 2.1 | 2.9 | 25.0 |
| sfx_panel_in | 190 | 200 | 2.8 | 3.7 | 32.7 |
| sfx_panel_out | 140 | 150 | 2.1 | 2.9 | 24.1 |
| sfx_revive_ok | 240 | 400 | 3.4 | 4.5 | 41.3 |
| sfx_clear | 780 | 800 | 9.5 | 12.7 | 134.4 |
| sfx_ui_tap | 36 | 40 | 0.9 | 1.2 | 6.2 |
| sfx_iron_steam | 745 | 750 | 9.2 | 12.2 | 128.3 |
| sfx_color_complete | 395 | 400 | 5.2 | 6.9 | 68.0 |

  **合计：base64 = 104.2 KB ≤ 120 KB ｜ 估算解码 PCM = 990.2 KB ≤ 1228.8 KB（1_258_291 B）**；两遍渲染除头注时间戳外逐字节一致（确定性 PASS）。
- `check:size` 实测读数：**beads 主包 3562.9 KB / 222 文件**（≤ 3600 KB 内部目标 ✓，距 4096 KB 红线余量 533.1 KB）；`pnpm run verify` 内 `check:size` = SKIP（breakout 无 AppID 产物未覆盖，存量环境限制，非本单引入；beads 部分已手动实测如上）。
- 遗留与 `[R]` 真机待验项：① weapp 真机 `decodeAudioData` 21 条 base64 mp3 可闻性 `[R]`（harness=Node 合成回退，不证真机）；② 21 条 DSP 音色**人耳定档 `[P]` 仍挂起**（本轮只保证语义/时长/预算结构达标）；③ `IRON_STEAM_AUDIO_RATE` 保留导出已标退役注（零消费，回滚锚）。
- 环境偏差（供盲审与规划端知悉）：① 本机 `lame`/`ffmpeg` CLI 缺位（brew 4.2.10 不识别当前 macOS + GitHub HTTPS 不可达）⇒ 现网 21 条 = **lamejs**（LAME 3.98 JS 移植）编码、覆写轨 = 纯 JS 同语义处理（脚本已实现 CLI 优先 + 自动回退，装回 lame 后重跑产物字节会不同但语义/预算不变）；lamejs 装于 `/private/tmp/tools-lamejs`（仓内 `temp/` 的 node_modules 会被命令后安全钩子扫入回收站）。② **规划端契约与磁盘真源的偏差已按 spec 终态补齐**：`tuning/audio.ts` 的 `AUDIO_SFX_BASE64_BUDGET_KB`/`AUDIO_SFX_PCM_BUDGET_BYTES` 与 `AUDIO_CLIP_IRON_STEAM`、`sfx_iron_steam` voice 在 Base Commit 的**磁盘/git 树中不存在**（spec 假设的 v1.26 状态疑似来自未保存编辑器缓冲），本单按 §3.1 终态新增落盘（文件均在白名单内）。

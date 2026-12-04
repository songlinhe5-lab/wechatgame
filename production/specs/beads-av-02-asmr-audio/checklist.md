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
- [x] 新增 `games/beads/tests/audio-asmr-assets.test.ts` 并同步更新 5 个受影响单测文件（未削弱核心契约断言；T-Fix-02/03 后 S5/S6 为全 21 条帧头 + 非静音 + 全集确定性 + `os.tmpdir()` 实链，15 用例）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run check:size` 通过并记录主包实测读数
- [x] 定向 `vitest`（`audio-asmr-assets`、`audio-dispatch`、`effects-dispatch`、`iron-finale`、`confetti`、`flow-audit-regressions`、`ui-golden`、`bead-style-seal`）全绿（8 文件 156 用例，2026-12-04 T-Fix 批复跑）
- [x] `pnpm run verify` 全量门禁通过（26 PASS / 0 SKIP / 0 FAIL，2026-12-04 T-Fix 批后复跑）

## 4. 资产实测表与框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 已将 `gen-sfx.mjs` 打印的 21 条实测表（ms / 上限 / mp3KB / b64KB / pcmKB / 状态）与 `check:size` 读数完整回填至下方 `§6`
- [x] `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts` 无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1165` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1165` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 21 条 SFX `gen-sfx.mjs` 实测表（ms / 上限 / mp3KB / b64KB / pcmKB / 轨 / 编码器 / 状态；96 kbps mono 44.1 kHz，全 `dsp` + **`lame-cli`（LAME 3.100 源码编译）**，全 `ok`；2026-12-04 lame 装妥后重产，覆盖此前 lamejs 版 104.2 KB；**[T-Fix-01] 修复 `strike()` 对象参错配（9 条全零静音 + 6 条丢模态峰）后再次重产**——CBR 96 kbps 下字节数只由时长决定、各条 ms 不变 ⇒ 下表读数仍有效，且全 21 条 `peak > 0` 经 S6 全集断言机验）：

| id | ms | 上限ms | mp3KB | b64KB | pcmKB |
|---|---|---|---|---|---|
| sfx_place | 110 | 120 | 2.1 | 2.9 | 18.9 |
| sfx_select | 92 | 100 | 1.8 | 2.4 | 15.9 |
| sfx_reject | 185 | 200 | 3.1 | 4.1 | 31.9 |
| sfx_denied | 105 | 120 | 2.1 | 2.9 | 18.1 |
| sfx_dissolve | 190 | 200 | 3.1 | 4.1 | 32.7 |
| sfx_powerup | 380 | 400 | 5.2 | 6.9 | 65.5 |
| sfx_combo_t1 | 190 | 200 | 3.1 | 4.1 | 32.7 |
| sfx_combo_t2 | 140 | 150 | 2.4 | 3.3 | 24.1 |
| sfx_combo_t3 | 340 | 350 | 4.9 | 6.5 | 58.6 |
| sfx_combo_break | 140 | 150 | 2.4 | 3.3 | 24.1 |
| sfx_urgent_beat | 235 | 1000 | 3.4 | 4.5 | 40.5 |
| sfx_tray_full | 480 | 500 | 6.4 | 8.6 | 82.7 |
| sfx_stage | 490 | 500 | 6.4 | 8.6 | 84.4 |
| sfx_star | 145 | 150 | 2.4 | 3.3 | 25.0 |
| sfx_panel_in | 190 | 200 | 3.1 | 4.1 | 32.7 |
| sfx_panel_out | 140 | 150 | 2.4 | 3.3 | 24.1 |
| sfx_revive_ok | 240 | 400 | 3.7 | 4.9 | 41.3 |
| sfx_clear | 780 | 800 | 9.8 | 13.1 | 134.4 |
| sfx_ui_tap | 36 | 40 | 1.2 | 1.6 | 6.2 |
| sfx_iron_steam | 745 | 750 | 9.5 | 12.7 | 128.3 |
| sfx_color_complete | 395 | 400 | 5.5 | 7.3 | 68.0 |

  **合计：base64 = 112.7 KB ≤ 120 KB ｜ 估算解码 PCM = 990.2 KB ≤ 1228.8 KB（1_258_291 B）**；两遍渲染除头注时间戳外逐字节一致（确定性 PASS）；全 21 条 `renderClip` `peak > 0`（非静音，S6 全集）+ 全 21 条 `AUDIO_ASSETS` data URI 帧头合法（sync word / ID3 后 sync）。
- `check:size` 实测读数：**beads 主包 3562.9 KB / 222 文件**（≤ 3600 KB 内部目标 ✓，距 4096 KB 红线余量 533.1 KB；**2026-12-04 lame 重产批 `build:cocos` 后复测同值**，base64 +8.5 KB 未推高主包读数）；`pnpm run verify` 末次全量 **26 PASS / 0 SKIP / 0 FAIL**（含 `check:size`；此前 breakout 无 AppID 产物导致的 SKIP 已随本轮重构建消除）。
- **T-Fix-01..05 返工批（2026-12-04，盲审 `26dc4e01` 后）**：① `strike()` 第 7 参改双形态（`{partials,pGains,pTau}` 对象 / 旧式数组）+ 空分音防御 ⇒ 9 条静音复活、6 条模态峰找回，重产 + `framework:sync`；② `findCli()` 补 `/opt/homebrew/bin`、`/usr/local/bin` 路径回退（lame/ffmpeg，IDE 精简 PATH 漏检兜底）；③ `pinkSource()` 补 Paul Kellet `b6 = w * 0.115926` 状态项；④ `sfx_clear` 琶音改 F 大调（F5/A5/C6/F6，与 `sfx_color_complete` Fmaj9 一致）；⑤ S6 重写为全集机验（21 条帧头 + 非静音 + 全集确定性 + `os.tmpdir()` 实链编码、⛔ 不硬依赖私有目录）、S5 恢复被注释吞掉的 capMs 钳位断言 + 300ms→120ms 截断实证 + `mkdtempSync` 清理；⑥ `iron-finale` 补 DISSOLVE=0 / 快进 success=1 / D1 自动开牌 CLEAR+success 各恰 1 且 STEAM=0 三条真链断言；⑦ `beads-game.ts` 引爆帧注释与 `audio-dispatch` 标题（20→22 id）收口。
- 遗留与 `[R]` 真机待验项：① weapp 真机 `decodeAudioData` 21 条 base64 mp3 可闻性 `[R]`（harness=Node 合成回退，不证真机）；② 21 条 DSP 音色**人耳定档 `[P]` 仍挂起**（本轮只保证语义/时长/预算结构达标）；③ `IRON_STEAM_AUDIO_RATE` 保留导出已标退役注（零消费，回滚锚）。
- 环境偏差（供盲审与规划端知悉）：① ~~本机 `lame`/`ffmpeg` CLI 缺位~~ **[2026-12-04 已解除]**：Homebrew 升级 7.0.19（TUNA 镜像）后 Intel macOS 无 bottle ⇒ 改 SourceForge 源码编译 **LAME 3.100** 装于 `/usr/local/bin/lame`（本地修补 `include/libmp3lame.sym` 剔除 `lame_init_old` 静态化冲突）⇒ **现网 21 条已用真 `lame -m m -b 96 -q 2` 重产**，base64 总量 **112.7 KB ≤ 120 KB**（lamejs 版 104.2 KB 已被覆盖），两遍渲染逐字节一致；② ~~`ffmpeg` 缺位~~ **[2026-12-04 已解除]**：evermeet 410 / osxexperts 429 ⇒ 同路线改 ffmpeg.org 源码编译 **FFmpeg 6.1.2**（最小档：仅 wav/mp3 编解码 + `silenceremove`/`loudnorm` 滤镜，`--disable-x86asm`，LGPL）装于 `/usr/local/bin/ffmpeg` ⇒ 覆写轨规格命令链（`silenceremove=-45dB + loudnorm=-16:tp=-1.5`）冒烟 PASS（`rawTrackToPcm` ffmpeg 分支实测 `capMs` 钳位生效），纯 JS 同语义回退保留为兜底。③ **规划端契约与磁盘真源的偏差已按 spec 终态补齐**：`tuning/audio.ts` 的 `AUDIO_SFX_BASE64_BUDGET_KB`/`AUDIO_SFX_PCM_BUDGET_BYTES` 与 `AUDIO_CLIP_IRON_STEAM`、`sfx_iron_steam` voice 在 Base Commit 的**磁盘/git 树中不存在**（spec 假设的 v1.26 状态疑似来自未保存编辑器缓冲），本单按 §3.1 终态新增落盘（文件均在白名单内）。

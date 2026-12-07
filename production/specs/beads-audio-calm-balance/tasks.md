# Tasks: Beads 音频协调、音量平衡与沉静克制优化

> 关联 Spec：`production/specs/beads-audio-calm-balance/spec.md` ｜ Task ID：`WXG-T-1194`
> 备选二次升级留档（**本期不施工**）：`production/specs/beads-audio-calm-balance/upgrade-options.md`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-audio-calm-balance/`：
1. 完整阅读 `production/specs/beads-audio-calm-balance/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-250`/`K-251`/`K-190`/`K-241` 教训（`upgrade-options.md` 为二期留档，本期禁止施工）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止 Math.random()、禁止改动 `contracts/audio.ts`、禁止在 `src/` 下新增 `.ts` 文件）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run check:frozen-values`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单与声学实测表。
```

---

## Tasks

- [x] Task 1: 框架音频后端纠偏、并发衰减与安全 Ducking（零 L0 契约改动）
  - [x] SubTask 1.1: 修复素材轨漏乘 `voice.gain` 与二次误滤波，新增 180ms 并发密度衰减与 `BD-51` 安全 BGM Ducking
    - **目标文件**：`packages/framework/src/platform/audio-synth.ts`
    - **具体改法**：
      1. 扩展 `SynthHost` 三个可选测试注入项 `nowMs?()` / `setTimer?()` / `clearTimer?()`（完全向后兼容）。
      2. `_startOneShot` 区分 `fromAsset = this._assetBuffers.has(clipId)`：素材轨乘 `(voice.gain ?? 1)` 并直连 `_busNode(bus, ctx)` 绕过旧 `voice.filter`；合成回退轨保持原逻辑（不双乘、保留 `_outputFor`）。
      3. 增加定长 4 槽零分配时间戳环（读 `nowMs ?? Date.now`），近 180ms 非 music 并发数 `0/1/2/≥3` 对应增益 `1.0 / 0.88 / 0.78 / 0.70`。
      4. 当 `bus !== 'music' && voice.durationMs >= 300` 且存在活跃 music loop 时，将 `_musicDuck` 静态压至 `0.70` 并立刻同步刷新 `_inner`/`_loops` 静态音量；延迟 `Math.min(voice.durationMs, 600)` ms 后分 4 步 × 100ms 线性恢复至 `1.0`。`stop` / `stopAll` / `suspend` 清理定时器并复位 `_musicDuck = 1.0`。⛔ 严禁任何 `AudioParam` 时间轴自动化。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/platform/audio-synth.test.ts`
  - [x] SubTask 1.2: 补齐框架层单测（素材轨增益/去滤波、并发衰减、Ducking 压低/重入/恢复/清理）
    - **目标文件**：`packages/framework/tests/platform/audio-synth.test.ts`
    - **具体改法**：保留全部既有断言不削弱，新增用例覆盖 `spec.md §6 S1 / S2`（含素材轨 `voice.gain` 生效 + 不经 `filter`、合成回退不双乘、4 连发衰减与过窗恢复、短音不触发 Ducking、长音 Ducking 压低/连续续期/4 步恢复/`stopAll`/`suspend` 清理）。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/platform/audio-synth.test.ts && pnpm run check:contracts`

- [x] Task 2: 22 条 DSP 音色去刺耳、G 大调统一与资产重生成
  - [x] SubTask 2.1: 按 `spec.md §3.4` 重构 22 条 DSP 配方并重新生成 `audioAssets.ts`
    - **目标文件**：`my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`、`games/beads/src/config/audioAssets.ts`
    - **具体改法**：
      1. 引入 `WARM_WOOD` / `SOFT_MARIMBA` / `SOFT_CELESTA` 柔和模态；`strike()` / `glide()` 起音斜坡升至 `≥ 2.5ms`（可配置）；全 22 条加柔低通（核心互动音 ≤ 3200Hz，仪式音 ≤ 3800Hz）。
      2. 有调性音色全面对齐 `bgm_porch.mp3` 的 **G 大调**：`sfx_color_complete`（Gmaj9: G4/B4/D5/A5）、`sfx_clear`（G4/B4/D5/G5 柔和钢片琴）、`sfx_timeup`（D5→B4→G4 + 末音轻坠 `-3.5%`，移除冲突 E♭）、`sfx_powerup`（B4/D5/G5）、`sfx_star`（G5/D6 柔和）、`sfx_revive_ok`（D5→G5）。
      3. `sfx_place` / `sfx_select` / `sfx_ui_tap` 去除 2.8–3.4kHz 白噪爆破，改为温润木陶共鸣；`sfx_reject` 补入 280–450Hz 木质提醒共鸣（满足 `K-250`）；`sfx_iron_steam` 压低扫频至 `600→1500→850 Hz` + lowpass `2600 Hz`；`sfx_urgent_beat` 保持双层结构并柔化起音（lowpass `1100 Hz`）。
      4. 运行 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` 写入 `audioAssets.ts`（确保 `base64 ≤ 120 KB`、`PCM ≤ 1.2 MB`、逐条 `ms ≤ capMs`、零 `Math.random()`；如 96kbps 余量不足 5 KB 可精简冗余尾音或改 `--kbps 64`）。
    - **验证命令**：`node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --dry && pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts`

- [x] Task 3: 三总线响度定档、频率克制与高音等响度补偿
  - [x] SubTask 3.1: 更新音频调参表、三总线增益、温和五声音阶与等响度纯函数
    - **目标文件**：`games/beads/src/config/tuning/audio.ts`、`games/beads/src/config/audio-voices.ts`、`games/beads/src/config/bead-material-feedback.ts`
    - **具体改法**：
      1. `tuning/audio.ts`：`AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.070`、新增 `AUDIO_PLACE_BATCH_MAX_BEATS = 3`、`AUDIO_UI_TAP_MIN_INTERVAL = 0.08`、`AUDIO_SELECT_MIN_INTERVAL = 0.08`、`AUDIO_BUS_GAIN_BGM = 0.30`、`AUDIO_BUS_GAIN_SFX = 0.42`、`AUDIO_BUS_GAIN_UI = 0.28`；`AUDIO_BOARD_SELECT_RATE = 1.05`；`AUDIO_PLACE_PENTATONIC_RATES` 收窄为 `[1.0, 1.059, 1.122, 1.189, 1.26, 1.335, 1.414, 1.498]`；`NORMAL_AUDIO_CADENCE` 增加 `batchMaxBeats: AUDIO_PLACE_BATCH_MAX_BEATS`；导出零分配纯函数 `placeVolumeForRate(rate)`。
      2. `audio-voices.ts`：23 条 `VOICE_TABLE[*].gain` 全部按 `spec.md §3.4` 派生自 `AUDIO_BUS_GAIN_*`（零魔法数，`K-174`）；同步修正 `sfx_urgent_beat` 合成回退 `filterFreq: 1100`。
      3. `bead-material-feedback.ts`：`MATERIAL_PLACE_RATE_MAX` 从 `2.4` 收窄至 `1.75`（`jelly` 顶档 `1.498 × 1.06 = 1.5879 ≤ 1.75`）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 3.2: 落地单批 3 拍上限、UI/Select 限流与高音等响度透传
    - **目标文件**：`games/beads/src/game/beads-game/game-settings.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-game.ts`
    - **具体改法**：
      1. `game-settings.ts`：`SFX_MIN_INTERVAL` 补 `AUDIO_CLIP_UI_TAP: AUDIO_UI_TAP_MIN_INTERVAL`、更新 `AUDIO_CLIP_SELECT: AUDIO_SELECT_MIN_INTERVAL`（`AUDIO_CLIP_PLACE` 单发保持 `AUDIO_SFX_MIN_INTERVAL = 0.05`）。
      2. `feedback-fx.ts`：在 `_fireFlightBeatAt` 双槽游标增配零分配已发拍计数 `_beatCount0 / _beatCount1`（`resetForLevel` 清零）；非末拍在 `now - this._flightBeatAtMs < AUDIO_PLACE_BEAT_MIN_INTERVAL * 1000` **或** `firedCount >= AUDIO_PLACE_BATCH_MAX_BEATS - 1` 时抽稀跳过，确保留 1 拍给 `lastInBatch` 且整批总拍数恒 `≤ 3`（同理应用于兼容队列 `pushGroupLand` 路径）。
      3. `beads-game.ts`：`placeBeat` 回调将 `finalRate = applyMaterialAudioRate(rate, profile.place.rateMul)` 与 `volume = applyMaterialVolume(profile.place.volumeMul * placeVolumeForRate(finalRate))` 透传给 `_sfx(AUDIO_CLIP_PLACE, ...)`（⛔ 禁对象 spread，守 `check:es5spread`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-cadence.test.ts tests/audio-dispatch.test.ts tests/bead-material-feedback.test.ts tests/flow-audit-regressions.test.ts`

- [x] Task 4: 设计文档三件套同步（`K-190`）与对比试听工具（Q4-A）
  - [x] SubTask 4.1: 同步更新 `§3.12`、changelog、`audio-spec.md`、`audio-events.md`
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`、`games/beads/design/audio/audio-spec.md`、`games/beads/design/audio/audio-events.md`
    - **具体改法**：
      1. `systems-index.md §3.12`：升版 v2.17（`WXG-T-1194`），更新 `AUDIO_PLACE_BEAT_MIN_INTERVAL` `0.035 → 0.070 s`，总线行从 `[TODO]` 回写 `AUDIO_BUS_GAIN_BGM=0.30 / SFX=0.42 / UI=0.28`，补记 G 大调对齐与实测 base64/PCM；同步追加 `systems-index-changelog.md` v2.17 行。
      2. `audio-spec.md` & `audio-events.md`：更新 §2.1/§2.2/§2.5/§3.2/§4.3 中的三总线数值、四阶响度、Ducking 落地口径、70ms 地板 + 3 拍上限 + `sfx_ui_tap`/`sfx_select` 0.08s 限流口径（保留历史修订注不静默删，`K-053`）。
    - **验证命令**：`pnpm run check:frozen-values && pnpm run check:links`
  - [x] SubTask 4.2: 新增声学体检脚本与离线对比试听页（Q4-A）
    - **目标文件**：`tools/scripts/audio-audition-report.mjs`、`dev/harness/audio-audition.html`
    - **具体改法**：
      1. `tools/scripts/audio-audition-report.mjs`：导入 `gen-sfx.mjs` 与 `audio-voices.ts` 增益，打印全 22 条 SFX 的时长、原始 Peak/RMS、**乘 `voice.gain` 后有效 RMS 及与 BGM(`-22.3 dBFS`) 的 dB 差**、`250–2000 Hz` 占比、`>2.5 kHz` / `>4 kHz` 占比，并校验 `spec.md §3.4` 全部硬门槛（越线 `exit 1`）。
      2. `dev/harness/audio-audition.html`：独立零外部依赖 HTML 页（通过本地静态服打开，读 `audio/bgm_porch.mp3` 与 `../temp/sfx-clips/*.mp3` 或内置解码），提供 BGM 开关与三总线实时试听滑块、22 条单点试听（带四阶标签与有效增益）、以及 6 组真实对局连播模拟按钮（单珠选放 / 8 珠批落 / 放错拒绝 / 告急 5 秒叠播 / 单色齐备+Ducking / 过关烫熨三段）。
    - **验证命令**：`node tools/scripts/audio-audition-report.mjs`

- [x] Task 5: 测试补齐、框架镜像同步与全量门禁自验
  - [x] SubTask 5.1: 更新并扩充 5 份音频单测（守频谱/响度/频率/Ducking 新契约，禁止削弱既有红线）
    - **目标文件**：`games/beads/tests/audio-asmr-assets.test.ts`、`audio-cadence.test.ts`、`audio-dispatch.test.ts`、`bead-material-feedback.test.ts`、`flow-audit-regressions.test.ts`
    - **具体改法**：
      1. `audio-asmr-assets.test.ts`：新增声学质量门禁断言（核心/仪式音 `>4kHz ≤ 5%`、`>2.5kHz ≤ 18%`；`sfx_reject`/`sfx_urgent_beat`/`sfx_timeup` 在 `250–2000Hz ≥ 65%`）。
      2. `audio-cadence.test.ts` / `flow-audit-regressions.test.ts` / `bead-material-feedback.test.ts`：对齐 8 档新音阶 `[1.0 … 1.498]`、70ms 地板 + 单批 3 拍上限（飞行 4–8 颗批 `∈ [2, 3]`、130ms+ 批 `=== 3`）、`MATERIAL_PLACE_RATE_MAX = 1.75`、`placeVolumeForRate` 正常/越界/NaN 测试与等响度减益验证。
      3. `audio-dispatch.test.ts`：对齐 `AUDIO_BUS_GAIN_BGM = 0.30`、四阶响度层级不变式（`L1 < L2 < L3 ≤ L4`）、`sfx_ui_tap`/`sfx_select` 0.08s 限流与 `AUDIO_BOARD_SELECT_RATE = 1.05`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts tests/audio-cadence.test.ts tests/audio-dispatch.test.ts tests/bead-material-feedback.test.ts tests/flow-audit-regressions.test.ts`
  - [ ] SubTask 5.2: 同步框架/游戏镜像并跑通全量仓内门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/**`、`games/breakout/cocos/assets/scripts/framework/platform/audio-synth.ts`（均由脚本同步）
    - **具体改法**：运行 `pnpm run framework:sync`，确认所有同步文件落位在白名单内；跑全量 `typecheck` / `check:arch` / `check:es5spread` / `check:contracts` / `check:frozen-values` / `check:links` / `check:tasks` / `framework:sync:check` / `pnpm run verify`，并记录完整声学实测表进 `checklist.md`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:contracts && pnpm run verify`

---

## Task Dependencies

- Task 2 可与 Task 1 并行推进；
- Task 3 depends on Task 1, Task 2；
- Task 4 depends on Task 2, Task 3；
- Task 5 depends on Task 1, Task 2, Task 3, Task 4。

---

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

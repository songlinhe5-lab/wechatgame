# Tasks: 独立音频音效轨 · 定格沙漏与学徒晋升手作真采样批

> 关联 Spec：`production/specs/beads-v4-hourglass-and-ritual-sfx/spec.md` ｜ Task ID：`WXG-T-1355` ｜ **独立并行轨**

## 执行端启动指令（复制到执行端 IDE）

```text
请先读取 `my-skills/wxgame-audio-gen/SKILL.md` 与 `my-skills/wxgame-handoff-exec/SKILL.md`，严格按 `production/specs/beads-v4-hourglass-and-ritual-sfx/` 执行：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 `audio-events.md`、`systems-index.md §3.12`、`K-053/K-250`。
2. 优先走 ElevenLabs Sound Effects 44.1kHz 云端真采样（失败或无密钥回退确定性 DSP 合成并明确标注来源）；精裁首尾静音并归一化至 `-15..-18 dBFS`。
3. 严守 A05-24 六方原子批（缺一不可），全表 base64 <= 120 KB、PCM <= 1228.8 KB；严禁触碰玩法/UI 源码、既有 32 条音效、`games/beads/package.json` 与 `detail-tips.ts.meta`。
4. 收尾跑 `pnpm run framework:sync`、`check:frozen-values`、全量 `tests/audio-*.test.ts` 与 `pnpm run verify`。
```

## Tasks

- [x] Task 1: 生成与精裁 3 条手作音效
  - [x] SubTask 1.1: 在 `tools/scripts/gen-sfx.mjs` 追加 `sfx_powerup_hourglass` / `sfx_hourglass_thaw` / `sfx_apprentice_rankup` 三条预设，生成原始 mp3 并经 `22.05kHz / 24kbps` 烧入 `audioAssets.ts`
    - **目标文件**：`tools/scripts/gen-sfx.mjs`、`games/beads/design/audio/sfx-raw/**`、`games/beads/src/config/audioAssets.ts`、`games/beads/design/audio/asset-audit.json`
    - **验证命令**：核验 base64 `<= 120 KB` 与 PCM `<= 1228.8 KB`

- [x] Task 2: A05-24 六方原子批同步（`32 → 35`）
  - [x] SubTask 2.1: 同步 `audio-events.md §1`、`systems-index.md §3.12`（及 changelog）、`tuning/audio.ts`、`audio-voices.ts`
    - **目标文件**：上述 5 份文件
    - **验证命令**：`pnpm run check:frozen-values`
  - [x] SubTask 2.2: 同步 `tests/audio-*.test.ts` 的 `SPEC_CLIPS` 与数量/预算断言（不削弱既有断言）
    - **目标文件**：`games/beads/tests/audio-*.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-`

- [x] Task 3: 镜像同步与全量验证
  - [x] SubTask 3.1: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] **T-Fix-01 [P1]** 修复 `sfx_hourglass_thaw` 真实音频资产频谱偏高频且响度严重偏低（违背 `spec.md §2` `-18 dBFS`、`§3.5` `K-250` 小喇叭可闻与 `§6` 验收场景）
  - **实测证据（独立解码真实 MP3 做 FFT + 响度审计）**：
    - 原始 `games/beads/audio/sfx-raw/sfx_hourglass_thaw.mp3`：`250–2000 Hz` 占比仅 **`0.1%`**，`2.5–4 kHz` 占 `34.7%`（基频 `2832 Hz`，高于目标 D5/G5 约 2 个八度），`>4 kHz` 占 **`65.0%`**（其中 `>8 kHz` 占 `57.4%`，峰值 `8850 Hz`）。
    - 烧入后 `games/beads/src/config/audioAssets.ts::AUDIO_ASSETS.sfx_hourglass_thaw`（实际播放资产）：经 22.05kHz/24kbps 与低通滤掉 >4kHz 后，`250–2000 Hz` 仅 **`0.4%`**，`>2.5 kHz` 高达 **`99.2%`**（超出 `CORE_RITUAL` `≤18%` 红线 **5.5 倍**；现有 `audio-asmr-assets.test.ts` S8 仅测 DSP 回退轨 `renderClip`，未测烧入 MP3，故漏检）；`asset-audit.json` 实测 `peak = 0.207 (-13.7 dBFS)`、`rms = 0.0461 (-26.7 dBFS)`，解码 MP3 实播 `peak = -16.7 dBFS`、`rms = -28.5 dBFS`，较 `spec.md §2` `-18 dBFS` 目标低 **8.7–10.5 dB**（叠加 `AUDIO_BUS_GAIN_SFX * 0.92` 有效 RMS 约 `-36.8 dBFS`，被 `-22.3 dBFS` BGM 压低 `-14.5 dB`，手机小喇叭难闻解冻 2s 提醒）。
  - **目标文件**：`games/beads/audio/sfx-raw/sfx_hourglass_thaw.mp3`、`games/beads/audio/sfx-raw/asset-audit.json`、`my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs`（若调整提示词）、`games/beads/src/config/audioAssets.ts`（含 `pnpm run framework:sync` 自动镜像），以及同步真实来源与实测数字的 `games/beads/design/audio/audio-events.md`、`games/beads/design/gdd/systems-index.md §3.12`、`games/beads/design/gdd/systems-index-changelog.md`、`production/specs/beads-v4-hourglass-and-ritual-sfx/checklist.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`
  - **具体修改要求**：
    1. 优先改写 `sfx_hourglass_thaw` 云端提示词（明确锚定暖中频 D5→G5 木/钢片琴轻叮、禁用高八度金属尖鸣，参考 `sfx_time_bonus` 99.9% 中频表现）重跑 ElevenLabs 并解码真实 MP3 做频谱+响度核验；若云端输出仍不达 K-250 中频/响度门槛，按 `spec.md` 与 `sfx_powerup_hourglass` 同口径回退确定性 DSP 配方 `RECIPES.sfx_hourglass_thaw`（实测 `250–2000 Hz = 96.4%`、`>2.5 kHz = 0.6%`、`>4 kHz = 0.1%`）落盘并如实注明来源。
    2. 重跑 `gen-sfx.mjs` 烧入后，对真实解码的 `AUDIO_ASSETS.sfx_hourglass_thaw`（22.05kHz mono）硬性达标：`250–2000 Hz >= 65%`、`>2.5 kHz <= 18%`、`>4 kHz <= 5%`、`asset-audit.json` `rms` 在 `-15..-20 dBFS`（贴近 `-18 dBFS`）、`peak >= -10 dBFS` 且 `< 0.98`（零削波）、时长 `220–320 ms`、首尾零爆音；全表 base64 `<= 120 KB`、解码 PCM `<= 1228.8 KB`。
    3. 严禁修改既有 29 条 `sfx-raw/*.mp3`、BGM 及任何玩法/视图源码；不要触碰并发工作树脏文件（`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`）。
  - **验证命令**：真实解码 MP3 频谱/响度核验 + `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run check:frozen-values && pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts tests/audio-cadence.test.ts tests/audio-dispatch.test.ts tests/craft-audio-and-powerup-vfx.test.ts && pnpm run verify`（`develop` 已合入 `1349`/`1350`，要求 `pnpm run verify` 全量 **27/27 PASS**，同时更新 `checklist.md`/`TASKS.md` 中旧的 26/27 说明）。

- [x] **T-Fix-02 [P2]** 同步 2 处遗留的 `32 → 35` 陈旧注释/测试标题（非阻断，随本轮返工顺手收净）
  - **目标文件**：`games/beads/src/config/audio-voices.ts`（L669 `audio-events §1 的 32 个 clip id` → `35 个 clip id`，随 `framework:sync` 同步 Cocos 镜像）、`games/beads/tests/audio-dispatch.test.ts`（L940 `voice 表仍是 32 个 id` → `voice 表仍是 35 个 id`）
  - **具体修改要求**：将上述两处 `32` 修正为与 `SPEC_CLIPS.length`（35 = 32 SFX + 3 BGM）一致的 `35`。
  - **验证命令**：`pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/audio-dispatch.test.ts`

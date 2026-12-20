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

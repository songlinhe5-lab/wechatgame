# 独立音频音效轨 · 定格沙漏与学徒晋升手作真采样批 Spec

- **Feature**: `beads-v4-hourglass-and-ritual-sfx`
- **Task ID**: `WXG-T-1355`
- **Target**: `beads`
- **Orchestration Mode**: `独立音频资产轨（SFX 生成 + A05-24 六方原子批，零玩法逻辑改动，与 1349/1352/1354 并行）`
- **Base Commit**: `4b93577fa6f79da10c937e15992c029f75b9d8c8`
- **Authoritative Sources**:
  - `my-skills/wxgame-audio-gen/SKILL.md`（ElevenLabs Sound Effects + DSP 兜底、`gen-sfx.mjs` 烧入规范）
  - `games/beads/design/audio/audio-events.md`（`§1` 事件总表）
  - `games/beads/design/gdd/systems-index.md §3.12`（`AUDIO_CLIP_TOTAL` 冻结真源）
  - 先例：`WXG-T-1290` / `WXG-T-1293`（六方原子批 + `22.05kHz / 24kbps` 烧入）
  - `knowledge/lessons/` 命中条目：`K-053` / `K-250`（手机小喇叭可闻度）

## 1. Why

按用户要求将所有音频/音效生成任务独立拆出。本单以 **A05-24 六方原子批** 一次性交付 3 条 v4.5 新增手作真采样（`AUDIO_CLIP_TOTAL: 32 → 35`），提前备妥供 `WXG-T-1351`（学徒晋升）与 `WXG-T-1356`（定格沙漏）接线消费，**零改动任何玩法逻辑或视图代码**。

> **明确不在本单**：M5 长局声景微调（BGM `0.85×` 与收官 `≤10` 颗音阶 `+1` 档，已在 `WXG-T-1349` 零资产实现）与 M4 过关烫豆四拍仪式（复用 `sfx_iron_steam` + `sfx_clear`，0 新增音频）。

## 2. 新增 3 条手作音效契约

| clip id | 导出常量名（`tuning/audio.ts`） | 音色与时长目标 | 归一化音量 | 下游消费方 |
|---|---|---|---|---|
| `sfx_powerup_hourglass` | `AUDIO_CLIP_POWERUP_HOURGLASS` | 温润玻璃轻翻 + 细腻落沙 + 静谧空灵短铃（~`450ms`，忌尖锐高频与科幻嗡鸣） | `-16 dBFS` | `WXG-T-1356`（2A 期定格沙漏启动） |
| `sfx_hourglass_thaw` | `AUDIO_CLIP_HOURGLASS_THAW` | 清脆短促双轻叮（解冻前 `2s` 温柔提醒，~`260ms`） | `-18 dBFS` | `WXG-T-1356`（2A 期解冻提醒） |
| `sfx_apprentice_rankup` | `AUDIO_CLIP_APPRENTICE_RANKUP` | 暖木风铃小和弦（学徒晋升 / 毕业出师正向确认，~`550ms`） | `-15 dBFS` | `WXG-T-1351`（1 期学徒晋升结算） |

## 3. A05-24 六方原子批与包体硬预算

**必须同批合入，缺一不可**：
1. `games/beads/design/audio/audio-events.md §1`：新增 3 行事件定义（含触发语境、时长、混音通道）。
2. `games/beads/design/gdd/systems-index.md §3.12`：`AUDIO_CLIP_TOTAL` 由 `32` 原子升至 **`35`**，同步在 `systems-index-changelog.md` 登记变更行（严守 AGENTS §4）。
3. `games/beads/src/config/tuning/audio.ts`：导出 `AUDIO_CLIP_POWERUP_HOURGLASS`、`AUDIO_CLIP_HOURGLASS_THAW`、`AUDIO_CLIP_APPRENTICE_RANKUP` 三常量与 `AUDIO_CLIP_TOTAL = 35`（暂不在 `powerupClipForType` 加未注册类型分支，零耦合）。
4. `games/beads/src/config/audio-voices.ts`：登记 3 条 clip 的 voice 合成/播放配方（兼顾无 mp3 环境回退）。
5. `games/beads/src/config/audioAssets.ts`（含原始 `sfx-raw/sfx_{powerup_hourglass,hourglass_thaw,apprentice_rankup}.mp3`、`asset-audit.json` 与 `gen-sfx.mjs` 清单）：经 `22.05kHz / 24kbps` mono 烧入，**实测硬预算**：
   - 全表 base64 合计 **`<= 120 KB`**（现 `95.6 KB`，+3 条预期 `~104–108 KB`）；
   - 解码后 PCM 合计 **`<= 1228.8 KB`**（现 `936.4 KB`，+3 条预期 `~1010–1060 KB`）；
   - 过 `K-250` 小喇叭可闻检查（中频能量充足、无截幅、首尾零爆音咔哒声）。
6. 音频测试闭包：`games/beads/tests/audio-*.test.ts` 的 `SPEC_CLIPS` / 总数断言同步至 `35`，运行 `pnpm run framework:sync` 同步 Cocos 镜像。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/design/audio/sfx-raw/sfx_powerup_hourglass.mp3`（或仓内既定 `sfx-raw/` 目录）
- `games/beads/design/audio/sfx-raw/sfx_hourglass_thaw.mp3`
- `games/beads/design/audio/sfx-raw/sfx_apprentice_rankup.mp3`

### 允许修改
- `games/beads/design/audio/audio-events.md`
- `games/beads/design/audio/asset-audit.json`（若仓内存在）
- `games/beads/design/gdd/systems-index.md`（**仅限 `§3.12` `AUDIO_CLIP_TOTAL`**）
- `games/beads/design/gdd/systems-index-changelog.md`
- `games/beads/src/config/tuning/audio.ts`
- `games/beads/src/config/audio-voices.ts`
- `games/beads/src/config/audioAssets.ts`
- 音频生成脚本 `tools/scripts/gen-sfx.mjs`（仅追加 3 条 preset/清单，不动现有 32 条）
- `games/beads/tests/audio-*.test.ts`（`SPEC_CLIPS` 闭合集与预算断言）
- 由 `pnpm run framework:sync` 自动写入的 Cocos 镜像文件
- `production/specs/beads-v4-hourglass-and-ritual-sfx/tasks.md`
- `production/specs/beads-v4-hourglass-and-ritual-sfx/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/game/**`、`games/beads/src/systems/**`、`games/beads/src/view/**`、`games/beads/src/features/**`
- ⛔ 既有 32 条音频的 raw 文件或 BGM 文件（零回归）
- ⛔ `games/beads/design/levels/**`、`games/beads/design/art/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）、`games/beads/package.json`、`detail-tips.ts.meta`

## 5. Out of Scope（明确不做）

- ❌ 将 3 条新音效接入 `effects-dispatch.ts` 或道具/学徒业务触发（分别归 `1351` / `1356`）
- ❌ 重制既有 BGM 或调整 M5 BGM 退让音量（M5 归 `1349`）
- ❌ 任何 Figma 生图或 UI 改动

## 6. 验收场景（WHEN / THEN）

### Scenario: A05-24 六方原子批双向闭合
- **WHEN** 运行全套 `tests/audio-*.test.ts` 与 `pnpm run check:frozen-values`
- **THEN** `audio-events.md §1`、`systems-index.md §3.12`、`tuning/audio.ts`、`audio-voices.ts`、`audioAssets.ts`、`SPEC_CLIPS` 全部精确收敛为 `35` 条，双向零孤儿零断链。

### Scenario: 包体硬预算与小喇叭可闻
- **WHEN** 检查 `gen-sfx.mjs` 与 `asset-audit.json` / 音频测试输出
- **THEN** 全表 base64 `<= 120 KB`、解码 PCM `<= 1228.8 KB`，3 条新音效均在实声边界精裁并归一化至 `-15..-18 dBFS`，零削波。

### Scenario: 零玩法改动与零回归
- **WHEN** 执行 `pnpm run verify`
- **THEN** 既有 32 条音频与全部非音频用例全绿，`ui-golden` 13/13 零漂移。

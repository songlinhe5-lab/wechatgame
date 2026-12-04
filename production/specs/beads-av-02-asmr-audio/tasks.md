# Tasks: Beads AV-02 ASMR 真实采样音色与双新 Clip 升级

> 关联 Spec：`production/specs/beads-av-02-asmr-audio/spec.md` ｜ Task ID：`WXG-T-1165`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-av-02-asmr-audio/`（Task ID：`WXG-T-1165`，Base Commit：`82394ca8ad3fe42d982c76a526374fd0d4eec7f4`）：
1. 完整阅读 `production/specs/beads-av-02-asmr-audio/spec.md`、`tasks.md`、`checklist.md`，以及 `spec.md` 列明的权威文档与 `knowledge/` 教训（`K-046`、`K-053`、`K-089`、`K-161`、`K-174`、`K-241`、`K-243`）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、L4 禁 `Math.random()`、禁止改 `.scene/.prefab/.meta`、`packages/framework/**`、`src/view/**`、`__fixtures__/**` 与 `bgm_porch.mp3`）；⛔ 不得触碰或暂存工作区原有的 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）。
4. 按 Task 1 → Task 5 顺序逐项执行并验证，全部门禁通过后再回填 `checklist.md §1–§4` 与 `§6` 实测表（保留 `§5` 等待盲审 PASS 后再由复审方结单），commit + push 并做 `git ls-remote` / `git reflog` 取证。
```

## Tasks

- [x] Task 1: 升级物理建模离线 DSP 管线（含实录 WAV 覆写槽）并重产 21 条 SFX
  - [x] SubTask 1.1: 重构 `gen-sfx.mjs` 为确定性物理建模 DSP + `--raw-dir` WAV 覆写双轨编码器
    - **目标文件**：`my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`
    - **具体改法**：用确定性浮点 Modal Synthesis + 二阶 Biquad LP/BP/HP 滤波 + 微早反射替换旧 `jsfxr` 合成，覆盖全量 **21** 条 SFX（既有 19 条 + `sfx_iron_steam` 750ms + `sfx_color_complete` 400ms）；新增 `--raw-dir`（默认 `games/beads/audio/sfx-raw`）支持 `<id>.wav` via `ffmpeg` 裁剪静音/归一/硬钳位再送 `lame`；输出 `AUDIO_ASSETS`、`AUDIO_ASSET_SIZES`、`AUDIO_ASSET_DURATIONS_MS` 至 `games/beads/src/config/audioAssets.ts`（同时生成 `temp/sfx-clips/*.{wav,mp3}` 试听文件，注意 `temp/` 不入仓）。禁用 `Math.random()`（使用种子 PRNG）。
    - **验证命令**：`node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --dry`
  - [x] SubTask 1.2: 落盘 `audioAssets.ts` 并校核 21 条实测表、时长与 ≤ 120 KB 预算
    - **目标文件**：`games/beads/src/config/audioAssets.ts`
    - **具体改法**：运行 `gen-sfx.mjs`（若 96kbps 下总 base64 接近或超 `120 KB`，调至 `--kbps 64` 重编以稳守预算），确认总 base64 `<= 120 KB`、估算 PCM 内存 `<= 1.2 MB`、全 21 条 `ms <= durMs`，并将实测表完整贴入 `checklist.md §6`。
    - **验证命令**：`node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`

- [x] Task 2: 22-Clip 冻结与规格文档原子批（含历史等式消歧）
  - [x] SubTask 2.1: 更新 GDD 冻结源、变更记录与技能说明
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`、`games/beads/design/gdd/powerups-v2.md`（仅 L2202）、`my-skills/wxgame-audio-gen/SKILL.md`
    - **具体改法**：`systems-index.md` 头注追至 `v2.11`、`§3.12` `AUDIO_CLIP_TOTAL` 改为 `22`（21 SFX + 1 BGM）并回写实测资产口径；`systems-index-changelog.md` 追加 `v2.11`；`powerups-v2.md:2202` 在 `AUDIO_CLIP_TOTAL = 20` 旁加注 `（历史旧值，现已于 v2.11 增补至 22）`；`wxgame-audio-gen/SKILL.md` 更新 21 条 SFX 与 `--raw-dir` 用法。
    - **验证命令**：`node tools/scripts/check-links.mjs`
  - [x] SubTask 2.2: 同步音频事件表、音频规格与 UX 时长表
    - **目标文件**：`games/beads/design/audio/audio-events.md`、`games/beads/design/audio/audio-spec.md`、`games/beads/design/audio/bgm-main-composition.md`（仅 L17）、`games/beads/design/ux/ux-spec.md`（仅 §5 两行音效列）
    - **具体改法**：`audio-events.md` 新增 `sfx_iron_steam`（750ms）与 `sfx_color_complete`（400ms）两行并更新 `sfx_clear` 触发源为 `FeedbackFx.onIronDing`、同步 `§3.1/§3.2/§4`（`A05-16/24/25`）及第 214 行历史注；`audio-spec.md` 更新 §4.1–§4.3 物理建模方案与实测体积；`bgm-main-composition.md:17` 加注「历史旧值」；`ux-spec.md §5` 更新「过关庆祝」与「单色齐备提示」音效列。
    - **验证命令**：`node tools/scripts/check-frozen-values.mjs`

- [x] Task 3: 运行时常量、回退配方与去重接线落码
  - [x] SubTask 3.1: 更新 `tuning/audio.ts`、`tuning/motion.ts` 与 `audio-voices.ts`
    - **目标文件**：`games/beads/src/config/tuning/audio.ts`、`games/beads/src/config/tuning/motion.ts`、`games/beads/src/config/audio-voices.ts`
    - **具体改法**：在 `tuning/audio.ts` 导出 `AUDIO_CLIP_IRON_STEAM`、`AUDIO_CLIP_COLOR_COMPLETE`、升级 `AUDIO_CLIP_TOTAL = 22`、补充 `AUDIO_SFX_BASE64_BUDGET_KB = 120` 与 `AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291`；在 `tuning/motion.ts` 给 `IRON_STEAM_AUDIO_RATE` 加历史保留注；在 `audio-voices.ts` 保留全部 20 条既有 `notes`/参数并补充两条新 clip 的合成回退配方（确保 `BEADS_AUDIO_VOICES` 完整挂载 21 条 `AUDIO_ASSETS`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec tsc --noEmit`
  - [x] SubTask 3.2: 落地 `effects-dispatch.ts` 去重与 `beads-game.ts` 新 clip 切换
    - **目标文件**：`games/beads/src/game/beads-game/effects-dispatch.ts`、`games/beads/src/game/beads-game.ts`
    - **具体改法**：`effects-dispatch.ts` 从 `HAPTIC_MAP` 移除 `['level:cleared', 'success']`、从 `attachAudioCues` 移除 `level:cleared` → `sfx(AUDIO_CLIP_CLEAR)`（`level:cleared` 事件广播零改动）；`beads-game.ts` 将 `colorCueClimax()` 切换为 `AUDIO_CLIP_COLOR_COMPLETE`、将 `onIronSteam()` 切换为 `AUDIO_CLIP_IRON_STEAM`（无 rate 压偏），保留 `onIronDing()` 为 `AUDIO_CLIP_CLEAR` + `haptic('success')` 唯一落点，并清理未使用的旧导入。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 4: 自动化测试同步更新与 ASMR 资产守卫补齐
  - [x] SubTask 4.1: 更新受影响既有单测（反假绿：严禁削弱核心契约断言）
    - **目标文件**：`games/beads/tests/audio-dispatch.test.ts`、`games/beads/tests/effects-dispatch.test.ts`、`games/beads/tests/iron-finale.test.ts`、`games/beads/tests/confetti.test.ts`、`games/beads/tests/flow-audit-regressions.test.ts`
    - **具体改法**：按 `spec.md §3 & §6` 更新：`audio-dispatch.test.ts` `SPEC_CLIPS` 扩至 22、补两条新 clip 的 `DURATION_CAP_MS`、修正 `21` 条 `asset` 断言及 `level:cleared` 不抢跑断言；`effects-dispatch.test.ts` 断言 `hapticKindFor('level:cleared')` 为 `undefined` 且 `attachAudioCues` 收到 `level:cleared` 不发声；`iron-finale.test.ts` 更新段 2 为 `sfx_iron_steam`、段 3 终段 `AUDIO_CLIP_CLEAR` 与 `haptic('success')` **各恰为 1 次**；`confetti.test.ts` 将 `IRON_OK` 中的 `AUDIO_CLIP_DISSOLVE` 替换为 `AUDIO_CLIP_IRON_STEAM`；`flow-audit-regressions.test.ts` 第 549 行断言同帧过关零 `AUDIO_CLIP_COLOR_COMPLETE`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-dispatch.test.ts tests/effects-dispatch.test.ts tests/iron-finale.test.ts tests/confetti.test.ts tests/flow-audit-regressions.test.ts`
  - [x] SubTask 4.2: 新增 ASMR 管线与预算守卫独立单测
    - **目标文件**：`games/beads/tests/audio-asmr-assets.test.ts`
    - **具体改法**：测试覆盖 `spec.md §6` S1–S5：① 21 条 `AUDIO_ASSETS` base64 data URI 合法性与 MP3 头校验、② `AUDIO_ASSET_DURATIONS_MS` 逐条 `> 0 && <= capMs`、③ 总 base64 `<= AUDIO_SFX_BASE64_BUDGET_KB` 与估算 PCM `<= AUDIO_SFX_PCM_BUDGET_BYTES`、④ 源码扫 `gen-sfx.mjs` 禁 `Math.random()`、⑤ 在临时目录构造合成 WAV 验证 `--raw-dir` 覆写分支与 `capMs` 截断生效、⑥ `colorCueClimax()` 真链仅发 `sfx_color_complete`（非 `sfx_combo_t3`）与 `AUDIO_HEARABLE_FLASH_HZ <= 3`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts`

- [x] Task 5: 镜像同步、包体实测、全量门禁与推送交验
  - [x] SubTask 5.1: 执行 `framework:sync`、实测 `check:size` 与全量 `verify`
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`、`production/specs/beads-av-02-asmr-audio/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run check:size && pnpm run verify`；确认 `check:frozen-values`、`check:arch`、`check:es5spread`、`ui-golden.test.ts`（13 态）、`bead-style-seal.test.ts` 全绿；将 `gen-sfx` 21 条实测表与 `check:size` 实测数据写入 `checklist.md §6`，勾选 `tasks.md` 全部 SubTask 与 `checklist.md §1–§4`（保留 `§5`）。
    - **验证命令**：`pnpm run verify`
  - [x] SubTask 5.2: 提交白名单改动并推送远端取证
    - **目标文件**：`production/specs/beads-av-02-asmr-audio/{tasks,checklist}.md`
    - **具体改法**：仅显式 `git add` 本单白名单改动（严禁触碰 `games/beads/package.json` 与 4 个未追踪 `.meta`），运行 `commit`（禁 `--no-verify`）+ `git push origin develop`，并用 `git ls-remote origin refs/heads/develop` 与 `git reflog show origin/develop -n 2` 取证回报。
    - **验证命令**：`git ls-remote origin refs/heads/develop && git reflog show origin/develop -n 2`

## Task Dependencies

- Task 2, Task 3 depend on Task 1
- Task 4 depends on Task 1, Task 2, Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

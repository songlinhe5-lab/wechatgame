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

- [ ] `T-Fix-01` **[P0] 修复 `gen-sfx.mjs` `strike()` 形参错配导致 9 条 MP3 100% 全零静音 / 15 条丢失模态谐振峰，并重产 `audioAssets.ts` 与镜像**
  - **目标文件**：`my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`、`games/beads/src/config/audioAssets.ts`、`games/beads/cocos/assets/scripts/game/config/audioAssets.ts`（经 `pnpm run framework:sync`）、`games/beads/design/audio/{audio-events,audio-spec}.md`、`games/beads/design/gdd/systems-index.md`、`my-skills/wxgame-audio-gen/SKILL.md`、`production/specs/beads-av-02-asmr-audio/checklist.md`
  - **具体修改要求**：
    1. `gen-sfx.mjs:166` 的 `strike(buf, sr, t0Ms, f, tauMs, amp, partials = [...], pGains = [...], pTau = [...])` 期望数组，但 L234–362 所有 15 条配方均把对象 `{ partials, pGains, pTau }`（`ABS`/`MARIMBA`/`GLOCK` 或字面量）作为第 7 参传入，导致 `partials.length === undefined`，循环执行 0 次；实测 `sfx_powerup`、`sfx_combo_t1`、`sfx_combo_t2`、`sfx_combo_t3`、`sfx_urgent_beat`、`sfx_tray_full`、`sfx_star`、`sfx_clear`、`sfx_color_complete` 共 9 条 `peak = 0`（全零静音 MP3），另 `sfx_place`/`sfx_select`/`sfx_reject`/`sfx_denied`/`sfx_revive_ok`/`sfx_ui_tap` 共 6 条丢失全部 Modal 谐振峰。请重构 `strike()` 正确支持对象参 `{ partials, pGains, pTau }`（兼容数组参并对 `partials.length > 0` 防御）。
    2. 在 `gen-sfx.mjs` 中为 `lame`/`ffmpeg` 探测补充 Homebrew 默认路径回退（如 `/opt/homebrew/bin/lame`、`/usr/local/bin/lame` 及对应 `ffmpeg`），避免 IDE 精简 `PATH` 下漏检本机已装 CLI。
    3. 重新运行 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` 生成非静音的 21 条 SFX 到 `games/beads/src/config/audioAssets.ts`（确保全 21 条 `peak > 0`、`ms <= capMs`、base64 总量 `<= 120 KB`、估算 PCM `<= 1.2 MB`），执行 `pnpm run framework:sync` 更新 Cocos 镜像；若实测 KB 读数变动，同步回写 `checklist.md §6` 及文档中引用的实测 KB。
  - **验证命令**：`node -e "import('./my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs').then(m=>{for(const s of m.SFX_TABLE){const r=m.renderClip(s);let p=0;for(const v of r.samples)p=Math.max(p,Math.abs(v));if(p<=0)throw new Error('silent:'+s.id);}})" && node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs && pnpm run framework:sync && pnpm run framework:sync:check`

- [ ] `T-Fix-02` **[P0] 修复 `audio-asmr-assets.test.ts` S6 必挂（导致 `pnpm run verify` FAIL）并补齐 21 条 `AUDIO_ASSETS` MP3 帧头、非静音与全量确定性校验**
  - **目标文件**：`games/beads/tests/audio-asmr-assets.test.ts`
  - **具体修改要求**：
    1. 修复 `S6`（L127–142）：原用例把不存在的 `test.mp3` 传给 `encodeMp3(..., wavPath, wavPath)` 致本机 `lame` CLI 必败，并硬依赖未入仓的 `/private/tmp/tools-lamejs` 且硬编码 `expect(enc).toBe('lamejs')`，在审阅机/CI 下直接报错退出码 1。请改为：
       - 直接校验 `AUDIO_ASSETS` 全部 **21** 条 `data:audio/mpeg;base64,` 前缀 + 解码后二进制为合法 MPEG 帧（首帧满足 `b[0] === 0xff && (b[1] & 0xe0) === 0xe0` 或合法 `ID3` 标签后紧跟 MPEG sync word）；
       - 校验 `renderClip` 全部 **21** 条非静音（`peak > 0`，防止 `strike()` 静默退化再漏网）且全部 **21** 条双遍渲染逐字节一致（覆盖 `S1-①` 全集）；
       - 若保留实时 `encodeMp3` 校验，须先向 `os.tmpdir()` 写入真实 `.wav`（`try/finally` 清理），在存在 `lame` CLI 或 `lamejs` 时断言 `['lame-cli', 'lamejs'].includes(enc)` 且产出合法 MPEG 帧，严禁把私有 `/private/tmp/tools-lamejs` 当作单测硬依赖。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts && pnpm run verify`

- [ ] `T-Fix-03` **[P1] 恢复 `audio-asmr-assets.test.ts` S5 被注释吞掉的 `capMs` 钳位断言并消除工作区临时目录污染**
  - **目标文件**：`games/beads/tests/audio-asmr-assets.test.ts`
  - **具体修改要求**：
    1. L109 将被写进 `//` 行尾注释里的 `expect(proc.length).toBeLessThanOrEqual(Math.ceil((15 / 1000) * SR));` 换行恢复为真实执行的断言。
    2. `S5` 中 `rawTrackToPcm` 用例喂入超长合成 WAV（例如 `300 ms` 对比 `capMs = 120`），显式断言返回 `result.ms <= 120` 且确实触发截断（`result.samples.length <= Math.round(0.12 * SR)`）。
    3. `TMP_DIR` 改用 `os.tmpdir()`（如 `mkdtempSync(join(tmpdir(), 'wxgame-audio-asmr-'))`）并在 `try/finally` 中清理，避免失败时在 `games/beads/temp/` 遗留脏目录。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-asmr-assets.test.ts`

- [ ] `T-Fix-04` **[P1] 补齐 `iron-finale.test.ts` 对 `spec.md §6 S3-③ & S4-②` 三条过关真链的去重与原速断言**
  - **目标文件**：`games/beads/tests/iron-finale.test.ts`
  - **具体修改要求**：
    1. `S1-3`（L370–374）：补充断言 `AUDIO_CLIP_DISSOLVE` 计数为 `0`（验证段 2 不再借道 `sfx_dissolve`）。
    2. `S2`（300ms 后快进点击，L479–497）：挂接 `h.events.on('haptic:trigger', ...)` 并断言 `haptics.filter((k) => k === 'success').length === 1`（与 `AUDIO_CLIP_CLEAR === 1` 成对验证）。
    3. `S3`（`reduceMotion` 400ms 自动开牌退化流程，L531–540）：补齐 `h.services.audio.flush(0)` 后断言 `AUDIO_CLIP_CLEAR` 与 `haptic('success')` 各恰触发 `1` 次（且 `AUDIO_CLIP_IRON_STEAM` 为 `0`）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts`

- [ ] `T-Fix-05` **[P2] DSP 细节与过时注释/测试标题顺手收口**
  - **目标文件**：`my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`、`games/beads/src/game/beads-game.ts`、`games/beads/cocos/assets/scripts/game/game/beads-game.ts`（经 `framework:sync`）、`games/beads/tests/audio-dispatch.test.ts`
  - **具体修改要求**：
    1. `gen-sfx.mjs:114-126` `pinkSource()` 补齐 Paul Kellet 状态项 `b6 = w * 0.115926;` 更新（目前 `b6` 恒为 0）。
    2. `gen-sfx.mjs:331-342` `sfx_clear` 琶音当前频率 `523.25/659.25/783.99/1046.5` 为 C 大调，与 `spec.md §3.2` / `audio-events.md` 及本文件注释写的「F 大调胜利钟琴琶音」不符；调整为 F 大调（如 F5 `698.46` / A5 `880` / C6 `1046.5` / F6 `1396.91`）与 `sfx_color_complete`（Fmaj9）调性一致。
    3. `games/beads/src/game/beads-game.ts:767-768` 更新过时注释（已转正 `AUDIO_CLIP_COLOR_COMPLETE`，不再复用 `combo_t3`）并跑 `pnpm run framework:sync`；`games/beads/tests/audio-dispatch.test.ts:786` 测试标题 `voice 表仍是 20 个 id` 同步更新为 `22 个 id`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/audio-dispatch.test.ts && pnpm run framework:sync:check && pnpm run verify`

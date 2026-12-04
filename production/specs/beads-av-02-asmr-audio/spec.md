# Beads AV-02 ASMR 真实采样音色与双新 Clip 升级 Spec

- **Feature**: `beads-av-02-asmr-audio`
- **Task ID**: `WXG-T-1165`
- **Target**: `beads`（含 `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`）
- **Orchestration Mode**: `跨域编排子包`（音频规格 + GDD `§3.12` 原子批 + 离线 DSP 资产管线 + 玩法派发 + QA 门禁）
- **Base Commit**: `82394ca8ad3fe42d982c76a526374fd0d4eec7f4`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（§3.4、§3.6、§4.2、Track C `TODO-AV-02`）
  - `games/beads/design/gdd/systems-index.md`（§3.9 包体目标 4096 KB、§3.12 音频冻结表）
  - `games/beads/design/gdd/systems-index-changelog.md`（当前末行 `v2.10`，本单追加 `v2.11`）
  - `games/beads/design/audio/audio-events.md` & `games/beads/design/audio/audio-spec.md`
  - `games/beads/design/ux/ux-spec.md §5`（时长与听觉闪烁红线真源）
  - `my-skills/wxgame-audio-gen/SKILL.md` & `docs/architecture/control-manifest.md`（L1–L5、L4 禁 `Math.random()`）
  - `knowledge/` 同域教训：`K-046`、`K-053`、`K-089`、`K-161`、`K-174`、`K-241`、`K-243`

## 1. Why & 用户拍板（Q1–Q4 = A）

现网 19 条短 SFX 由 `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` 通过旧版 `jsfxr` 单振荡器离线生成，整体偏 8-bit 电子感，缺少拼豆的 **ABS 塑料珠质感（1.8–3.8 kHz 硬瞬态与温润木托盘共振）**、单色齐备温暖和弦以及熨烫热蒸汽质感；且 `WXG-T-1164`（AV-01）落码后仍遗留两项待本单解决的音频缺口：
1. 段 2 助烫纸扫光长 `750 ms`（`300–1050 ms`），暂借 `sfx_dissolve`（上限 `200 ms`，`0.65×` 倍率下仅 ≈`308 ms`）会提前断尾；
2. `effects-dispatch.ts` 在 `level:cleared`（0ms）即触发一次 `AUDIO_CLIP_CLEAR` + `haptic('success')`，而 `beads-game.ts` 的 `onIronDing` 在 `1050 ms` 再次触发，导致过关双响双震。

用户已拍板 Q1–Q4 全选推荐案 **A**：
1. **Q1 样本来源与管线**：建设确定性**物理建模离线 DSP 合成引擎**（Modal Synthesis + Biquad 滤波 + 微早反射，替代 `jsfxr`）+ **实录 WAV 覆写槽**（若 `games/beads/audio/sfx-raw/<id>.wav` 存在，自动走 `ffmpeg` 降噪截停/归一/时长硬钳位再由 `lame` 编码），同步输出 `temp/sfx-clips/` 供人工试听。
2. **Q2 Clip 闭合集扩展**：走原子批将 `AUDIO_CLIP_TOTAL` 由 **20 → 22**，新增 **`sfx_iron_steam`**（750ms 助烫纸热烫「嘶——」）与 **`sfx_color_complete`**（400ms 单色齐备 Fmaj9 温暖和弦，不再复用 `sfx_combo_t3`）。
3. **Q3 过关双响双震去重**：由 AV-01 烫熨终段 `FeedbackFx.onIronDing`（1050ms / D1 400ms / 快进命中）**独占** `AUDIO_CLIP_CLEAR` + `haptic('success')`，移除 `effects-dispatch.ts` 对 `level:cleared` 的 0ms 抢跑声音与震动映射。
4. **Q4 编码档位与守卫红线**：44.1 kHz / 64–96 kbps mono MP3，全套 21 条 SFX base64 硬上限 **≤ 120 KB**（当前 62 KB，`3535.9 KB` 主包距 `4096 KB` 余量 `560.1 KB`，升级后主包稳守 **≤ 3600 KB**）；全量解码 PCM 估算 **≤ 1.2 MB**；守 `AUDIO_HEARABLE_FLASH_HZ ≤ 3 Hz` 与每条 `ux-spec §5` 时长硬上限。

## 2. What Changes

- **离线资产工具**：升级 `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` 与 `SKILL.md`，重产 `games/beads/src/config/audioAssets.ts`（覆盖全部 21 条 SFX 并导出精确 PCM 时长表 `AUDIO_ASSET_DURATIONS_MS`）。
- **设计真源与 `check:frozen-values` 对齐**：更新 `systems-index.md`（`v2.11` / `§3.12`）、`systems-index-changelog.md`、`audio-events.md`、`audio-spec.md`、`ux-spec.md §5`，并按 `K-053` 给 3 处历史 `AUDIO_CLIP_TOTAL = 20` 句加注「旧值/历史」。
- **运行时配置与派发接线**：更新 `tuning/audio.ts`（`AUDIO_CLIP_IRON_STEAM` / `AUDIO_CLIP_COLOR_COMPLETE` / `AUDIO_CLIP_TOTAL = 22` / 预算常量）、`tuning/motion.ts`（保留 `IRON_STEAM_AUDIO_RATE` 并标退役注）、`audio-voices.ts`（补齐两新 clip 的合成回退配方）、`effects-dispatch.ts` 与 `beads-game.ts`。
- **自动化测试与守卫**：更新 `audio-dispatch.test.ts`、`effects-dispatch.test.ts`、`iron-finale.test.ts`、`confetti.test.ts`、`flow-audit-regressions.test.ts`，新增 `games/beads/tests/audio-asmr-assets.test.ts`。

## 3. 接口、数据与数值契约

### 3.1 `systems-index.md §3.12` & `games/beads/src/config/tuning/audio.ts`（经 `tuning.ts` 导出）
- **新增导出 Clip 常量**：
  - `export const AUDIO_CLIP_IRON_STEAM = 'sfx_iron_steam';`（bus = `sfx`，时长上限 `750 ms` = `IRON_STAGE2_END_MS - IRON_STAGE2_START_MS`，限流 `0`）
  - `export const AUDIO_CLIP_COLOR_COMPLETE = 'sfx_color_complete';`（bus = `sfx`，时长上限 `400 ms`，≤ `ux-spec §5` 反馈红线且同 `COLOR_WAVE_MS`，限流 `0`）
- **升级冻结总量**：
  - `export const AUDIO_CLIP_TOTAL = 22;`（21 SFX + 1 BGM，同步 `systems-index.md §3.12` 与 `audio-events.md §1`）
- **新增预算守卫常量**（工程门禁阈值，归 `tuning/audio.ts`，不进 `§3`）：
  - `export const AUDIO_SFX_BASE64_BUDGET_KB = 120;`
  - `export const AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291;`（`1.2 MB`）
- **历史导出保留**：`tuning/motion.ts` 的 `export const IRON_STEAM_AUDIO_RATE = 0.65;` 保持导出不删（注释标明 `[WXG-T-1165]` 已改为专用 `AUDIO_CLIP_IRON_STEAM` 原速播放，本常量仅作兼容保留）。

### 3.2 `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` & `games/beads/src/config/audioAssets.ts`
- **CLI 参数契约**：保留 `--dry`、`--sr`（默认 `44100`）、`--kbps`（默认 `96`，超预算时自动/手动切换至 `64`）、`--out`（默认 `games/beads/src/config/audioAssets.ts`）、`--clips-dir`（默认 `temp/sfx-clips`）；新增 `--raw-dir`（默认 `games/beads/audio/sfx-raw`）。
- **双轨生成流程**：
  1. **实录覆写轨**：若 `<raw-dir>/<id>.wav` 存在，调用 `ffmpeg -y -i <wav> -ac 1 -ar <SR> -af "silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=-16:tp=-1.5"` 裁剪前导静音并归一，截断到 `<= capMs`（末 12 ms 线性淡出防 click），送入 `lame -m m -b <KBPS> -q 2`。
  2. **物理建模离线 DSP 轨（缺省）**：纯 Node 确定性浮点渲染（⛔ 禁止 `Math.random()`；所有随机噪声必须走确定性种子 PRNG，如 FNV-1a + Mulberry32(`wxg-asmr:${id}`)），组合 Modal 谐振峰、二阶 Biquad LP/BP/HP 滤波、包络塑形与极短木质/空气早反射：
     - `sfx_place`（`≤120 ms`）：ABS 塑料珠落座双瞬态“咔-嗒”（1.8–3.8 kHz 模态共振 + 260 Hz 木托盘微振），适配 `1.0–2.0×` 五声音阶 `playbackRate` 不炸耳；
     - `sfx_select`（`≤100 ms`）：轻拨塑料珠清脆“啵”（高频塑料轻触 + 柔顺短上滑），适配 `board:selected` `1.12×` 变调；
     - `sfx_reject`（`≤200 ms`）/ `sfx_denied`（`≤120 ms`）：柔和低木闷“咚” / 极轻空气感“哒”；
     - `sfx_color_complete`（`≤400 ms`）：Fmaj9（F5 698.46 / A5 880 / C6 1046.5 / G6 1567.98 Hz）温暖马林巴分解和弦（错峰 ~38 ms）；
     - `sfx_iron_steam`（`≤750 ms`）：45 ms 软起音 + 带通粉噪（900→2600→1400 Hz 缓慢扫频）+ 120 ms 丝绒淡出热烫“嘶——”；
     - `sfx_clear`（`≤800 ms`）：揭纸瞬间明亮“叮！”泛音叠 + F 大调胜利钟琴琶音；
     - 其余 15 条既有 SFX 均以物理建模替换 `jsfxr` 8-bit 电子感，严格满足 `durationMs <= capMs`。
- **生成的 `games/beads/src/config/audioAssets.ts` 导出契约**：
  - `export const AUDIO_ASSETS: Readonly<Record<string, string>>`（21 个 `sfx_*` id，全部为 `'data:audio/mpeg;base64,...'`）
  - `export const AUDIO_ASSET_SIZES: Readonly<Record<string, number>>`（每条 `base64` 长度，单位 KB，精确到 0.1）
  - `export const AUDIO_ASSET_DURATIONS_MS: Readonly<Record<string, number>>`（送入 MP3 编码器前的精确 PCM 时长 ms，必须 `> 0` 且 `<= DURATION_CAP_MS[id]`）

### 3.3 `games/beads/src/config/audio-voices.ts`
- 保留原有 20 条 clip 的合成 `notes`/单音/噪声回退参数不删（满足解码失败/无 `decodeAudioData` 时仍不静音契约）；
- 新增 `AUDIO_CLIP_IRON_STEAM`（`bus: 'sfx', durationMs: 750, noise: true, gain: 0.30, attackMs: 45, releaseMs: 120, filter: 'bandpass', filterFreq: 1800`）与 `AUDIO_CLIP_COLOR_COMPLETE`（`bus: 'sfx', durationMs: 400, wave: 'triangle', gain: 0.38, attackMs: 4, filter: 'lowpass', filterFreq: 3800, notes: [...]`）；
- `withAssets(VOICE_TABLE)` 自动挂载全部 21 条 `AUDIO_ASSETS`。

### 3.4 `effects-dispatch.ts` & `beads-game.ts`（接线与双响去重）
- **`games/beads/src/game/beads-game/effects-dispatch.ts`**：
  - 从 `HAPTIC_MAP` 移除 `['level:cleared', 'success']`（`hapticKindFor('level:cleared') === undefined`）；
  - 从 `attachAudioCues` 移除 `bus.on('level:cleared', () => sfx(AUDIO_CLIP_CLEAR))`（`level:cleared` 事件广播本身与 payload 保持零改动）。
- **`games/beads/src/game/beads-game.ts`**：
  - `colorCueClimax()` 改为 `self._sfx(AUDIO_CLIP_COLOR_COMPLETE);` + `self._emit('haptic:trigger', { kind: 'medium' });`；
  - `onIronSteam()` 改为 `self._sfx(AUDIO_CLIP_IRON_STEAM);`（原速 1.0，不传 `rate`）；
  - `onIronDing()` 保持唯一：`self._sfx(AUDIO_CLIP_CLEAR);` + `self._emit('haptic:trigger', { kind: 'success' });`；
  - 清理未再被 `beads-game.ts` 引用的 `IRON_STEAM_AUDIO_RATE` 等失效导入（经 `typecheck` 零告警）。

### 3.5 文档与 `check:frozen-values` 同步契约
- `games/beads/design/gdd/systems-index.md`：更新版本头注 `v2.11` + `§3.12` `AUDIO_CLIP_TOTAL` `20 → 22` + 选型说明（21 条离线物理建模 SFX `data:` 内联 + 可选实录 WAV 覆写槽，实测体积回写）。
- `games/beads/design/gdd/systems-index-changelog.md`：在 `v2.10` 后追加 `v2.11` 原子批登记。
- `games/beads/design/audio/audio-events.md`：
  - `§1` 事件表增加 `sfx_iron_steam`（触发源：`FeedbackFx.onIronSteam` 段 2 热烫起帧，750ms）与 `sfx_color_complete`（触发源：`FeedbackFx.colorCueClimax` 末珠触底单色齐备引爆帧，400ms）；`sfx_clear` 行触发源更新为「`FeedbackFx.onIronDing`（烫熨段 2 终 / D1 终 / 快进独占，原 `level:cleared` 0ms 抢跑撤除）」；计数更新为 **22**（21 SFX + 1 BGM）；
  - `§3.1`、`§3.2` 补充两新 clip（P1/P2 分档与 `minInterval = 0`）；
  - `§4` 更新 `A05-16`（过关去重）、`A05-24`（22-clip 闭合）、`A05-25`（实测 base64 KB / PCM MB / ≤ 120 KB 红线）；
  - 第 214 行历史文本补充「（历史旧值，已于 v2.11 升至 22）」防误触发 `check:frozen-values`。
- `games/beads/design/audio/audio-spec.md` & `games/beads/design/ux/ux-spec.md §5`（`单色齐备提示` 与 `过关庆祝` 两行音效列）同步对齐；`powerups-v2.md:2202` 与 `bgm-main-composition.md:17` 按 `K-053` 补注「（历史旧值）」。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/tests/audio-asmr-assets.test.ts`

### 允许修改
- `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`
- `my-skills/wxgame-audio-gen/SKILL.md`
- `games/beads/design/gdd/systems-index.md`
- `games/beads/design/gdd/systems-index-changelog.md`
- `games/beads/design/gdd/powerups-v2.md`（仅第 2202 行历史注）
- `games/beads/design/audio/audio-events.md`
- `games/beads/design/audio/audio-spec.md`
- `games/beads/design/audio/bgm-main-composition.md`（仅第 17 行历史注）
- `games/beads/design/ux/ux-spec.md`（仅 `§5`「单色齐备提示」与「过关庆祝」两行音效列）
- `games/beads/src/config/tuning/audio.ts`
- `games/beads/src/config/tuning/motion.ts`（仅 `IRON_STEAM_AUDIO_RATE` 注释）
- `games/beads/src/config/audioAssets.ts`（仅由 `gen-sfx.mjs` 生成）
- `games/beads/src/config/audio-voices.ts`
- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/tests/audio-dispatch.test.ts`
- `games/beads/tests/effects-dispatch.test.ts`
- `games/beads/tests/iron-finale.test.ts`
- `games/beads/tests/confetti.test.ts`
- `games/beads/tests/flow-audit-regressions.test.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅经 `pnpm run framework:sync` 生成）
- `ctx/{index.json,BUDGET.md,hot-files.md}`、`memory/INDEX.md`（仅经 `pnpm run ctx:build` 生成）
- `production/specs/beads-av-02-asmr-audio/tasks.md`
- `production/specs/beads-av-02-asmr-audio/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/**` 与 `games/breakout/**`
- ⛔ `games/beads/audio/bgm_porch.mp3`
- ⛔ `games/beads/src/view/**` 与 `games/beads/tests/__fixtures__/**`（UI 金样本与封箱夹具零改动）
- ⛔ 工作区既有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）

## 5. Out of Scope（明确不做）

- ❌ `TODO-AV-03`（扩展五声音阶倍频表、`2.5s` 窗口动态抬升与 `~35ms` 抽稀阈值调参）
- ❌ `TODO-AV-04`（按珠面材质木质/水晶/磨砂差异化震动强度与音色微调表）
- ❌ 重制或替换 `bgm_porch.mp3`
- ❌ 修改 `packages/framework/src/platform/audio-synth.ts` 或新增微信小游戏真机 API
- ❌ 伪造 `[R]` 真机试听结论（真机预览试听仍标记为 `[待真机]`）

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 资产管线确定性、合法性与预算守卫
- **WHEN** 运行 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`，并校验 `games/beads/src/config/audioAssets.ts` 与 `check:size`
- **THEN** ① 脚本无 `Math.random()`、连续运行两次（除头注时间戳外）全部 `AUDIO_ASSETS` base64 逐字节一致；② 当存在 `--raw-dir` 测试 WAV 时自动优先编码覆写且受 `capMs` 硬钳位；③ 21 条 MP3 均为合法 `data:audio/mpeg;base64,...`，每条 `AUDIO_ASSET_DURATIONS_MS[id] > 0 && <= DURATION_CAP_MS[id]`；④ `Object.values(AUDIO_ASSET_SIZES)` 求和 `<= AUDIO_SFX_BASE64_BUDGET_KB (120)`，总估算 decoded PCM（`Σ ceil(durMs/1000 * 44100 * 4)`）`<= AUDIO_SFX_PCM_BUDGET_BYTES (1.2 MB)`，`check:size` 中 `beads` 主包 `<= 3600 KB` 且远低于 `4096 KB` 红线。

### Scenario S2: 22-Clip 原子批四方闭合
- **WHEN** 校验 `systems-index.md §3.12`、`audio-events.md §1`、`tuning/audio.ts`、`audio-voices.ts` 与 `check:frozen-values`
- **THEN** `AUDIO_CLIP_TOTAL === 22`；`SPEC_CLIPS`、`BEADS_AUDIO_VOICES` 键集、`audio-events §1` 形成双向零孤儿闭合；21 条 SFX 全部挂有 `asset` 且保留回退 `notes/freq/noise`；`pnpm run check:frozen-values` 零报错、零误判历史等式。

### Scenario S3: 单色齐备专属和弦与烫熨专属热烫音
- **WHEN** 非过关步触发单色齐备且末珠触底、或同帧达成全盘过关、或烫熨演出进入段 2（300ms）
- **THEN** ① 单色齐备引爆帧精确派发 `sfx_color_complete`（`AUDIO_CLIP_COLOR_COMPLETE`）+ `haptic('medium')` 而非 `sfx_combo_t3`；② 同帧全盘过关时 `_colorWavePendingIdx` 归零不误播 `sfx_color_complete`；③ 烫熨段 2 起点精确派发原速 `sfx_iron_steam`（`rate` 未压偏、`sfx_dissolve` 计数为 0）。

### Scenario S4: 过关双响双震彻底去重
- **WHEN** 完成整关（分别测正常 1400ms 全流程、`reduceMotion` 400ms 退化流程、300ms 后快进点击流程）
- **THEN** ① `hapticKindFor('level:cleared') === undefined` 且单独注入 `level:cleared` 事件不再派发 `sfx_clear` 或 `haptic('success')`；② 三条真链全流程中 `AUDIO_CLIP_CLEAR` 与 `haptic('success')` **各恰触发 1 次**（均在烫熨终段 `onIronDing` / 快进点落点）。

### Scenario S5: 频闪红线、静音双通道与零视觉回归
- **WHEN** 运行全部音效与画面回归套件
- **THEN** ① 告急心跳（`1 Hz <= AUDIO_HEARABLE_FLASH_HZ = 3 Hz`）与吞吐上限 `AUDIO_MAX_PER_FRAME = 6` 无回归；② `sfxMuted=true` 时全部 21 SFX 入队数为 0、静音全关可通关；③ `ui-golden.test.ts`（13 态）与 `bead-style-seal.test.ts`（S3 四腿）无需改夹具即全绿。

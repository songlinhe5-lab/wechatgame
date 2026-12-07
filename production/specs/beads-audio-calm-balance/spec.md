# Beads 音频协调、音量平衡与沉静克制优化 Spec

- **Feature**: `beads-audio-calm-balance`
- **Task ID**: `WXG-T-1194`
- **Target**: `framework | beads | tools`
- **Orchestration Mode**: `跨域编排子包`（阶段 0 诊断：跨框架平台音频后端 `audio-synth.ts` + 音频资产与规格真源 `gen-sfx.mjs` / `audio-spec` / `audio-events` / `§3.12` + 游戏音频配置/节拍调度 `games/beads/src` + 试听页 `dev/harness`；统一收口为单一顺序依赖交接包，不拆散）
- **Base Commit**: `6c16a1b0c438876dd31a832836852fb1428ad356`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3.12`（音频冻结常量唯一真源；本次按用户拍板 Q2-A 同步变更 `AUDIO_PLACE_BEAT_MIN_INTERVAL`）
  - `games/beads/design/audio/audio-spec.md` & `audio-events.md`（音频方向、四重防糊、23-clip 闭合集与判据 A05-01..28）
  - `docs/architecture/adr/ADR-0013-audio-backend-ownership.md`（框架零玩法 id，voice 表归游戏侧）
  - `docs/architecture/adr/ADR-0042-audio-rate-and-backpan-contract-amendments.md`（L0 契约冻结守则；**本期零改动 `contracts/audio.ts`**）
  - `docs/architecture/control-manifest.md §0/§2/§3`（L1–L5、热路径零分配、数据驱动）
  - `knowledge/lessons/criteria-measure-evidence.md`（`K-250` 真机小喇叭下限 ~250Hz、`K-251` 真机扫码人耳验收必列人工门）
  - `knowledge/lessons/process.md` & `process-ledger.md`（`K-190` 冻结表三件套同批、`K-241` 闭式不等式验可达性、`K-046` 领号防撞、`K-174` 派生不二次登记）

---

## 1. Why

真机与全局听感暴露 6 项结构性根因（源码审计 + 声学频谱/LUFS 实测确认），导致整体音频“不够克制、音量倒挂、刺耳、与音乐割裂、达不到沉静与清晰提醒目的”：

1. **素材轨漏乘 `voice.gain`**：`SynthAudioBackend._startOneShot()` 播 MP3 素材轨（`_assetBuffers`）时仅乘 `opts.volume`（默认 `1.0`），丢弃 `voice.gain`（0.18–0.60）；`gen-sfx.mjs` 又把全 22 条硬归一化到 `-1.1 dBFS`，导致 BGM 实际 RMS `-22.9 dBFS`（`gain 0.28`），而全量 SFX 实际 RMS 高达 **`-6.2 ~ -13.6 dBFS`**（比 BGM 响 `+10 ~ +17 dB`，且 `sfx_denied` `-6.2` / `sfx_ui_tap` `-7.6` 反成全游最响）。
2. **二次误滤波**：`_startOneShot()` 把已离线滤波的 MP3 素材再次串入旧合成轨 `VOICE_TABLE.filter`（如 `sfx_urgent_beat` 仍套 `lowpass 360Hz` 闷杀敲击层；`sfx_place` 套 `lowpass 900Hz` 致 Web 与弱 Biquad 真机听感分裂）。
3. **调性打架**：实测现役 `bgm_porch.mp3` 主调为 **G 大调**（G/C/D/B/A/E/F#），而现役有调性 SFX（`sfx_color_complete` / `sfx_clear` 用 F 大调、`sfx_timeup` 含 E♭）与 BGM 的 F# / D / E 产生小二度碰撞。
4. **频谱刺耳 + 高倍变调放大**：BGM 98.2% 能量在 `< 1 kHz`（`> 2.5 kHz` 仅 0.2%），而 SFX `> 2.5 kHz` 占比高达 22%–34%，起音 `0.3ms` 过硬、`GLOCK` 分音推至 8–16 kHz 且缺低通；叠加 `AUDIO_PLACE_PENTATONIC_RATES` 飙至 `2.245×`（果冻 `2.38×`）把塑料瞬态推上 4.7–8.1 kHz 刮耳区。
5. **触发过密缺乏克制**：批量落子 `AUDIO_PLACE_BEAT_MIN_INTERVAL = 0.035s`（28.5Hz）0.2s 连轰 4–6 拍；`sfx_ui_tap` 无 `minInterval`（`0`）；`sfx_select` 仅 `0.05s` 且 `board:selected` 抬至 `1.12×`。
6. **提醒表达不清**：`sfx_reject` 150Hz 低于手机小喇叭下限（`K-250`）在手机上发闷、耳机上过重；重要仪式/提醒音缺 BGM 动态让位。

用户于 2026-12-07 拍板 **`Q1-A / Q2-A / Q3-A / Q4-A`**（方案 1：沉静融乐 + 总线纠偏 + 温和节制 + tick/timer 安全 Ducking + 离线对比试听页与真机听检门），并要求留档真机体验后的备选二次升级方案（见同目录 [`upgrade-options.md`](./upgrade-options.md)）。

---

## 2. What Changes

- `packages/framework/src/platform/audio-synth.ts`（+ `framework:sync` 同步双端镜像）：
  1. 修复 `_startOneShot` 素材轨漏乘 `voice.gain` 并跳过旧合成轨 `voice.filter`（合成回退轨保持原逻辑不变）；
  2. 新增零分配并发密度衰减（180ms 窗连发自动微降增益防削波）；
  3. 新增 `BD-51` 安全轻量 BGM Ducking（纯声学触发 `bus !== 'music' && voice.durationMs >= 300`，静态更新 `inner.volume` / `active.env.gain.value` 压低至 `0.70×` 并分 4 步恢复，零 `AudioParam` 自动化、零玩法 id）。
- `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs` & `games/beads/src/config/audioAssets.ts`：
  - 重写 22 条 DSP 配方：软起音 `≥ 2.5ms`、全员柔低通 `≤ 3800 Hz`、去除刺耳高频爆噪与 `GLOCK` 高次金属分音、全部有调性 SFX 对齐 **G 大调**、提醒音主能量锚定 **250–2000 Hz**（`K-250`），严守 `base64 ≤ 120 KB` / `PCM ≤ 1.2 MB` 预算。
- `games/beads/src/config/tuning/audio.ts`、`audio-voices.ts`、`bead-material-feedback.ts`、`game-settings.ts`、`feedback-fx.ts`、`beads-game.ts`：
  - 定档三总线基准常量 `AUDIO_BUS_GAIN_BGM/SFX/UI` 与四阶响度；
  - `AUDIO_PLACE_BEAT_MIN_INTERVAL` `0.035 → 0.070` s + `AUDIO_PLACE_BATCH_MAX_BEATS = 3`；
  - 收窄 `AUDIO_PLACE_PENTATONIC_RATES` 至 `[1.0 … 1.498]`（8 档）+ 新增高音等响度微减益 `placeVolumeForRate(rate)`；
  - 补齐 `AUDIO_UI_TAP_MIN_INTERVAL = 0.08`、`AUDIO_SELECT_MIN_INTERVAL = 0.08`、`AUDIO_BOARD_SELECT_RATE = 1.05`。
- `games/beads/design/gdd/systems-index.md` & `systems-index-changelog.md` & `design/audio/{audio-spec,audio-events}.md`：
  - 按 `K-190` 三件套同步回写 `§3.12`（v2.17）与音频规格/事件表。
- `dev/harness/audio-audition.html` & `tools/scripts/audio-audition-report.mjs`：
  - 离线声学指标报告脚本 + 浏览器一键对比试听页（BGM 叠播、全场景组合连播、三总线滑块实时试听）。
- 测试同步与补强：
  - `packages/framework/tests/platform/audio-synth.test.ts`
  - `games/beads/tests/{audio-asmr-assets,audio-cadence,audio-dispatch,bead-material-feedback,flow-audit-regressions}.test.ts`

---

## 3. 接口、数据与数值契约

> ⛔ **L0 契约零改动**：`packages/framework/src/contracts/audio.ts` 禁止修改，`contracts.lock.json` 不得漂移。

### 3.1 框架层 `packages/framework/src/platform/audio-synth.ts`

- **`SynthHost` 可选注入（向后兼容，不破调用方）**：
  ```ts
  export interface SynthHost {
    warn?(message: string): void;
    /** 可选单调时钟（ms，默认 Date.now），供并发密度衰减单测注入。 */
    nowMs?(): number;
    /** 可选定时器注入（默认 globalThis.setTimeout/clearTimeout），供 Ducking 确定性单测。 */
    setTimer?(fn: () => void, ms: number): unknown;
    clearTimer?(handle: unknown): void;
  }
  ```
- **素材轨增益与滤波分流**：
  - `const asset = this._assetBuffers.get(clipId);`
  - 命中 `asset`（素材轨）：`env.gain.value = Math.max(EPS, volume * (voice.gain ?? 1) * densityFactor)`，输出直连 `this._busNode(voice.bus ?? 'sfx', ctx)`（绕过 `voice.filter`）。
  - 未命中 `asset`（合成回退轨）：`env.gain.value = Math.max(EPS, volume * densityFactor)`（`_shotBuffer` 已烘入 `voice.gain`），输出仍连 `this._outputFor(voice, ctx)`。
- **并发密度衰减（零分配 4 槽环）**：
  - 统计近 `180 ms` 内已起播的非 `music` 一次性音数 `recent`（不含当前声）：`0 → 1.0`、`1 → 0.88`、`2 → 0.78`、`≥3 → 0.70`。
- **`BD-51` 安全轻量 BGM Ducking**：
  - 仅当 `bus !== 'music' && voice.durationMs >= 300` 且存在活跃 music 循环（`_inner.size > 0 || _loops.size > 0`）时触发。
  - `_musicDuck` 静态压低至 **`0.70`**（≈ `-3.1 dB`），刷新全部活跃 `_inner`/`_loops` 静态音量；延迟 `holdMs = Math.min(voice.durationMs, 600)` 后分 **4 步 × 100ms（400ms）** 线性恢复至 `1.0`（`0.775 → 0.85 → 0.925 → 1.0`）。
  - 连续触发自动取消旧恢复定时器并重置 `holdMs`（绝不提前抬升）；`stop(bgm)` / `stopAll()` / `suspend()` 必须清理全部定时器并将 `_musicDuck` 复位 `1.0`。

### 3.2 冻结与调参常量（`systems-index.md §3.12` v2.17 ↔ `games/beads/src/config/tuning/audio.ts`）

| 常量 | 旧值 | 新值 | 归属与说明 |
|---|---|---|---|
| `AUDIO_PLACE_BEAT_MIN_INTERVAL` | `0.035` | **`0.070`** | **§3.12 冻结变更（v2.17，用户拍板 Q2-A）**；单批触底拍抽稀地板（70ms） |
| `AUDIO_PLACE_BATCH_MAX_BEATS` | — | **`3`** | `tuning/audio.ts` + `NORMAL_AUDIO_CADENCE.batchMaxBeats`；单批最多发声 3 拍（首 + 中 + 末，末拍保底） |
| `AUDIO_PLACE_PENTATONIC_RATES` | `[1.0,1.122,1.26,1.498,1.682,2.0,2.119,2.245]` | **`[1.0, 1.059, 1.122, 1.189, 1.26, 1.335, 1.414, 1.498]`** | 8 档温和音域（纯五度封顶 `≤ 1.498`），`AUDIO_PLACE_SCALE_BASE_MAX = 4` 不变（顶部仍留 3 档爬升） |
| `AUDIO_BOARD_SELECT_RATE` | `1.12` | **`1.05`** | 温和区分盘面与托盘选珠 |
| `AUDIO_UI_TAP_MIN_INTERVAL` | `0`（未登记） | **`0.08`** | 写入 `SFX_MIN_INTERVAL[AUDIO_CLIP_UI_TAP]` |
| `AUDIO_SELECT_MIN_INTERVAL` | `0.05`（共用） | **`0.08`** | 写入 `SFX_MIN_INTERVAL[AUDIO_CLIP_SELECT]`（`AUDIO_SFX_MIN_INTERVAL = 0.05` 冻结值保留给单发 `sfx_place` 不动） |
| `AUDIO_BUS_GAIN_BGM` | `[TODO]` | **`0.30`** | 三总线基准（`audio-spec §2.1` + `§3.12` 从 `[TODO]` 定档） |
| `AUDIO_BUS_GAIN_SFX` | `[TODO]` | **`0.42`** | 同上 |
| `AUDIO_BUS_GAIN_UI` | `[TODO]` | **`0.28`** | 同上 |
| `MATERIAL_PLACE_RATE_MAX` | `2.4` | **`1.75`** | `bead-material-feedback.ts`；`jelly` 顶档 `1.498 × 1.06 = 1.5879 ≤ 1.75`（K-241 闭式验算） |

- **新增导出纯函数**（`games/beads/src/config/tuning/audio.ts`，零分配）：
  - `export function placeVolumeForRate(rate: number): number`
  - 规则：非有限或 `rate ≤ 1` 返回 `1.0`；`rate ∈ (1, 1.5]` 线性衰减至 `0.82`（公式 `1 - 0.18 * Math.min(1, (rate - 1) / 0.5)`）；`rate > 1.5` 钳位 `0.82`。
  - 接入点：`beads-game.ts` `placeBeat` 回调将 `profile.place.volumeMul * placeVolumeForRate(finalRate)` 经 `applyMaterialVolume(...)` 透传给 `_sfx(AUDIO_CLIP_PLACE, ...)`。

### 3.3 闭式可达性边界（`K-241` 强制验算）

- `FLIGHT_TRAY_TO_BOARD_SPREAD_MS = 80ms`，地板 `70ms`，上限 `batchMaxBeats = 3`：
  - `1` 颗批 ⇒ 恰 **1** 拍；
  - `4–8` 颗飞行批（总跨度 80ms，帧量化 16.67ms）⇒ 首拍 @0ms + 末拍 @80ms（`lastInBatch=true` 强制放行）= 恰 **2** 拍（间隔 ≥ 66.7ms）；
  - 跨度 `≥ 130ms` 的大批（如 `pushGroupLand` 或慢速错时推入 4+ 颗）⇒ 首拍 + 中段拍（≥70ms）+ 末拍 = 恰 **3** 拍，超出 3 拍的非末拍被 `batchMaxBeats` 抑制，且**若第 2 拍已占满 `batchMaxBeats - 1`（=2）则后续非末拍全部抑制，留末拍槽给 `lastInBatch`**！
  - ⚠️ **关键不变量**：任意 `count ≥ 2` 批，**首拍与末拍必响且音阶严格递增**，总拍数恒 `∈ [2, 3]`，末拍 `minInterval === 0` 精确落在末珠触底帧！

### 3.4 四阶响度与 22 条 DSP 声学硬门槛

- **四阶响度**（`audio-voices.ts`，全部派生自 `AUDIO_BUS_GAIN_*`）：
  - **BGM**：`bgm_main = AUDIO_BUS_GAIN_BGM`（`0.30`，实际 RMS ≈ `-22.3 dBFS`）
  - **L1 耳语微反馈**：`sfx_ui_tap = UI * 0.72`（`0.202`）、`sfx_denied = SFX * 0.48`（`0.202`）、`sfx_select = SFX * 0.62`（`0.260`）、`sfx_panel_in/out = UI * 0.65`（`0.182`）
  - **L2 温润核心手感**：`sfx_place = SFX * 0.80`（`0.336`，高于 BGM 约 +3 dB，且随高音再微降）
  - **L3 清晰温和提醒**：`sfx_reject = SFX * 0.92`（`0.386`）、`sfx_urgent_beat = SFX * 0.86`（`0.361`）、`sfx_timeup = SFX * 0.95`（`0.399`）、`sfx_tray_full` / `sfx_combo_break = SFX * 0.78`（`0.328`）
  - **L4 仪式感释放**：`sfx_color_complete` / `sfx_powerup` / `sfx_clear` / `sfx_revive_ok = SFX * 1.00`（`0.420`）、`sfx_iron_steam = SFX * 0.72`（`0.302`）、`sfx_star = UI * 1.00`（`0.280`）、`sfx_combo_t1/t2/t3` / `sfx_stage` / `sfx_dissolve = SFX * 0.80`（`0.336`）
- **G 大调对齐与去刺耳声学硬指标**（由 `audio-asmr-assets.test.ts` 机验）：
  - 有调性音高统一 G 大调（G4 392 / A4 440 / B4 493.88 / D5 587.33 / E5 659.25 / G5 783.99 / A5 880 / B5 987.77 / D6 1174.66）；
  - 全 22 条 SFX 的 `> 4 kHz` 能量占比 **`≤ 8%`**（其中高频核心与仪式音 `sfx_place` / `sfx_select` / `sfx_ui_tap` / `sfx_powerup` / `sfx_star` / `sfx_clear` / `sfx_color_complete` / `sfx_timeup` 严格 **`≤ 5%`**，`> 2.5 kHz` 严格 **`≤ 18%`**）；
  - 关键提醒音 `sfx_reject` / `sfx_urgent_beat` / `sfx_timeup` 的 **`250–2000 Hz` 能量占比 ≥ 65%**（守 `K-250` 真机小喇叭可闻）；
  - 严守 `AUDIO_CLIP_TOTAL = 23`（零增删 clip）、`AUDIO_SFX_BASE64_BUDGET_KB = 120` KB、`AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291` B、逐条 `ms ≤ capMs`、确定性零 `Math.random()`。

---

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。**⛔ 禁止在 `games/beads/src/` 或 `packages/framework/src/` 新增 `.ts` 文件（防缺 `.ts.meta` 违 L1）。**

### 允许新增
- `dev/harness/audio-audition.html`（离线对比试听页，零构建依赖）
- `tools/scripts/audio-audition-report.mjs`（22 条 SFX + BGM 声学指标与有效响度差体检脚本）

### 允许修改
- `packages/framework/src/platform/audio-synth.ts`
- `packages/framework/tests/platform/audio-synth.test.ts`
- `games/beads/cocos/assets/scripts/framework/platform/audio-synth.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/breakout/cocos/assets/scripts/framework/platform/audio-synth.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`
- `games/beads/src/config/audioAssets.ts`（仅限 `gen-sfx.mjs` 自动产出）
- `games/beads/src/config/tuning/audio.ts`
- `games/beads/src/config/audio-voices.ts`
- `games/beads/src/config/bead-material-feedback.ts`
- `games/beads/src/game/beads-game/game-settings.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/game/config/audioAssets.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/config/tuning/audio.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/config/audio-voices.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/config/bead-material-feedback.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/game/beads-game/game-settings.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/tests/audio-asmr-assets.test.ts`
- `games/beads/tests/audio-cadence.test.ts`
- `games/beads/tests/audio-dispatch.test.ts`
- `games/beads/tests/bead-material-feedback.test.ts`
- `games/beads/tests/flow-audit-regressions.test.ts`
- `games/beads/design/gdd/systems-index.md`
- `games/beads/design/gdd/systems-index-changelog.md`
- `games/beads/design/audio/audio-spec.md`
- `games/beads/design/audio/audio-events.md`
- `production/specs/beads-audio-calm-balance/tasks.md`
- `production/specs/beads-audio-calm-balance/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/contracts/audio.ts` 与 `packages/framework/contracts.lock.json`（L0 冻结契约零改动）
- ⛔ `packages/framework/src/core/**`（零修改核心调度器）
- ⛔ `games/beads/audio/bgm_porch.mp3`（BGM 音频文件本身不动，只调播放增益与 Ducking）
- ⛔ `games/beads/src/view/**`、`games/beads/tests/ui-golden*`（本单零视觉改动、零金样重抓）
- ⛔ `games/breakout/src/**`（除 `framework:sync` 同步的 `audio-synth.ts` 镜像外禁止触碰）

---

## 5. Out of Scope（明确不做）

- ❌ 新增或删除任何 clip id（严守 `AUDIO_CLIP_TOTAL = 23` 闭合集）
- ❌ 替换或重新生成 `bgm_porch.mp3`、接入多 BGM 随机切歌或分包迁移
- ❌ 新增玩家可调音量滑杆或修改存档 Schema（S8 零升版）
- ❌ 修改 `sfx_urgent_beat` 1 Hz 周期或修改任何视觉动效/金样本
- ❌ 实施二期备选升级方案（Foley 实录覆写轨 U1、多变体轮转 U2、极致减法档 U3、滑杆/多 BGM U4）——以上均留档于 [`upgrade-options.md`](./upgrade-options.md)，**仅在真机听检后由用户二次拍板才可另立单启动**
- ❌ 顺手修复本单范围外的存量/环境红（`K-243`：只报不修）

---

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 框架素材轨纠偏、并发衰减与安全 Ducking（正常主路径）
- **WHEN** `SynthAudioBackend` 播放已解码素材轨 `sfx_asset`（`voice.gain = 0.25`, `filter = 'lowpass'`）
- **THEN** `env.gain.value === 0.25 * opts.volume`（不再丢弃 `voice.gain`），且节点直连对应 `busNode`（不经 `voice.filter`）；而无素材的合成回退轨仍只乘 `opts.volume` 并走 `voice.filter`（不双乘 `voice.gain`）。
- **WHEN** 180ms 内连续起播 4 次非 `music` 一次性音
- **THEN** 增益衰减因子依次为 `1.0 → 0.88 → 0.78 → 0.70`；越过 180ms 静默窗后自动恢复 `1.0`。
- **WHEN** `bgm_file` 正在播放且触发 `durationMs = 400` 的 `sfx` 音
- **THEN** `inner.volume`（及合成 loop 的 `env.gain.value`）静态降至 `0.70×` 基准且不重启播放位置；经 `holdMs` + 4 步恢复定时器后回到 `1.0×`；而 `durationMs = 120` 的短音不触发 Ducking。

### Scenario S2: Ducking 边界与异常清理（边界 / 异常态）
- **WHEN** Ducking 进行中连续再触发一次长 SFX，或在恢复前调用 `stop(bgm)` / `suspend()` / `stopAll()`
- **THEN** 连续触发刷新保持期不提前抬升音量；停止/挂起立即清空全部定时器并将 `_musicDuck` 复位 `1.0`，后续无悬空回调、零抛错。

### Scenario S3: 频率克制、单批 3 拍上限与等响度微减益（正常 + 边界）
- **WHEN** 真实 `BeadsGame` 执行 4 颗与 8 颗托→盘批量落子（跨度 80ms）以及跨度 ≥ 130ms 的 6 颗落子批
- **THEN** 4–8 颗飞行批均发声恰 `2` 拍（首 + 末），130ms+ 大批发声恰 `3` 拍（首 + 中 + 末，恒 `≤ AUDIO_PLACE_BATCH_MAX_BEATS = 3`）；首拍与末拍必响、音阶严格递增且值 `≤ 1.498`（叠果冻材质 `≤ 1.588 ≤ 1.75`）；末拍 `minInterval === 0` 卡在末珠触底帧；随 `rate` 升高传入 scheduler 的 `volume` 单调不增（`placeVolumeForRate`）。
- **WHEN** 越界/非法输入传给 `placeVolumeForRate(NaN | -1 | 0 | 99)`，或 0.05s 内连点 `sfx_ui_tap` / `sfx_select`
- **THEN** `placeVolumeForRate` 确定性回退 `1.0` 或钳位 `0.82` 无抛错；0.08s 窗内连点 `sfx_ui_tap` / `sfx_select` 被限流去重只发 1 声。

### Scenario S4: 22 条 DSP 音色去刺耳、K-250 小喇叭可闻与预算闭合
- **WHEN** 运行 `gen-sfx.mjs` 与 `audio-asmr-assets.test.ts`
- **THEN** 22 条全集确定性两遍逐字节一致、零 `Math.random()`、全员 `ms ≤ capMs`、`base64 ≤ 120 KB`、`PCM ≤ 1.2 MB`；核心与仪式音 `> 4 kHz ≤ 5%` 且 `> 2.5 kHz ≤ 18%`；提醒音 `sfx_reject` / `sfx_urgent_beat` / `sfx_timeup` 在 `250–2000 Hz` 能量占比 `≥ 65%`；所有音色增益派生自 `AUDIO_BUS_GAIN_*` 且满足 `L1 < L2 < L3 ≤ L4`。

### Scenario S5: 离线对比试听与真机小喇叭人工听检（Q4-A / `K-251`）
- **WHEN** 运行 `node tools/scripts/audio-audition-report.mjs` 并在浏览器打开 `dev/harness/audio-audition.html`
- **THEN** 控制台输出 22 条 SFX 频谱/响度/与 BGM dB 差完整实测表；试听页可叠播 `bgm_porch.mp3` 并一键回放 6 类游戏情景连播（无 console 报错）；`checklist.md` 单列真机扫码听检人工门（`K-251` 禁止用 harness 全绿冒充真机验收）。

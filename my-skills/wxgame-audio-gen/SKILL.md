---
name: wxgame-audio-gen
description: 生成可入库的 BGM / 音效并接进工程时使用（ElevenLabs Sound Effects + Stable Audio 2.5 API，失败回退提示词+本地 DSP）。触发：生成 BGM、做音效、audioAssets。规格走 wxgame-audio-spec，口播走 game-ui-voice-pack。
---

# wxgame 音频资产生成（BGM / SFX 云端 API + 本地兜底）

本 skill 属 wxgame 家族（管线顺序与冲突裁决见 `my-skills/INDEX.md`）。
**它是执行层**：先有 `wxgame-audio-spec` 的事件表与时长上限，本 skill 才照语义产资产。

## 0. 何时用 / 何时不用

| 用 | 不用 |
|---|---|
| 运行时合成音色达不到要求，需要真素材（本仓 beads 即此例：v1.51/v1.52 改判） | 只想要事件表、bus、循环要求、响度关系 → `wxgame-audio-spec` |
| 要一把生成整套 SFX 并出 base64 资产表 | 要 UI 口播语音 → §1.3 云端口播（零外部 pack）；或 `game-ui-voice-pack`（需 Beatra 授权） |
| 要把资产算进包体预算并出实测表 | 要改玩法/时序数值 → 那是 `systems-index §3` 变更单 |

## 1. 三条产出路径 + 回退口径

### 1.1 音效 —— 云端生成（默认）+ 本地 DSP 兜底

```bash
# 零计费先看：凭证 / 计划 / 全部提示词
node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --check
node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --print-prompts
node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --dry --all

# 生成（默认 ElevenLabs Sound Effects；计费，先报明再跑）
node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --all
node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --id sfx_place,sfx_star

# 收尾：裁剪 / 归一 / 编码进 base64 资产表（raw 存在即优先）
node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs
```

- **链路**：云端只产素材 → `games/<game>/audio/sfx-raw/<id>.mp3` → `gen-sfx.mjs` 按 `capMs` 裁剪
  （-45dB 静音裁剪 + RMS≈−16 dBFS + 峰值 −1.5 dBTP + 末 12 ms 淡出）+ `lame` 96 kbps mono
  → `games/<game>/src/config/audioAssets.ts`（三导出，进主包 JS）。
- **默认 ElevenLabs** `POST /v1/sound-generation`（`xi-api-key`，`model_id=eleven_text_to_sound_v2`，
  `duration_seconds` 允许 0.5–30 s，短句按 `capMs+0.2 s` 申请、随后裁到上限）。
  备选 `--provider stableaudio`：`POST v2beta/audio/stable-audio-2/text-to-audio`，`duration` 1–190 s，8 credits/次。
- **提示词是资产**：22 条英文 prompt 在 `scripts/gen-sfx-cloud.mjs` 的 `PROMPTS`（与 `SFX_TABLE` id 一一对应）。
  接口失败时脚本**逐条打印 prompt + 目标路径 + 格式**，可直接贴网页版。
- **本地兜底（API 全挂时）**：`gen-sfx.mjs` 无 raw 素材即走 `SFX_TABLE` 的物理建模 DSP 轨
  （Modal Synthesis + RBJ Biquad，确定性 PRNG，⛔ `Math.random()`），产物与云端链路同一编码/预算口径。
- 预算：全套 base64 ≤ `AUDIO_SFX_BASE64_BUDGET_KB`（120 KB，超则自动降 96→64 kbps 重编）；
  估算解码 PCM ≤ `AUDIO_SFX_PCM_BUDGET_BYTES`（1.2 MB）。实测值必须贴进会话结论与 QA 台账。
- 配方表 `SFX_TABLE` 22 条（beads 闭合集），`capMs` = `ux-spec §5` 硬上限；**id 必须与 `tuning.ts` 的
  `AUDIO_CLIP_*` 一致**；旧 jsfxr 路线（8-bit 电子感）已退役。

### 1.2 背景音乐 —— Stable Audio 2.5（默认）/ ElevenLabs Music

```bash
# Stable Audio（默认）
node my-skills/wxgame-audio-gen/scripts/gen-music.mjs \
  --prompt "Gentle handmade bead-craft game background music, music box and soft electric piano, warm, calm, no drums, no vocals, seamless loop" \
  --duration 60 --kbps 64 --out games/beads/audio/bgm_porch.mp3

# ElevenLabs Music（备选）
node my-skills/wxgame-audio-gen/scripts/gen-music.mjs --provider eleven \
  --prompt "..." --duration 60 --kbps 64 --out games/beads/audio/bgm_porch.mp3

node my-skills/wxgame-audio-gen/scripts/gen-music.mjs --check      # 零计费验证凭证
```

- **Stable Audio**：`POST https://api.stability.ai/v2beta/audio/stable-audio-2/text-to-audio`
  （`authorization: Bearer $STABILITY_API_KEY`，`accept: audio/*`，multipart：`prompt` / `duration` 1–190 / `model=stable-audio-2.5` / `output_format=mp3|wav`），
  同步返回音频字节，响应头带 `seed` / `finish-reason`。**8 credits/次**。
- **ElevenLabs Music**：`POST https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128`
  （`xi-api-key: $ELEVENLABS_API_KEY`，JSON：`prompt` / `music_length_ms` 3000–600000 / `model_id=music_v2_5` / `force_instrumental`），
  同步返回音频字节，响应头带 `song-id`。
- **凭证**：仓库根 `.env.local`（已 gitignore）或环境变量 —— `STABILITY_API_KEY` / `ELEVENLABS_API_KEY`。
  脚本不打印 key；`--check` 只报「读到/未读到」。
- **落盘与口径**：`games/<game>/audio/<name>.mp3`（⛔ 不放 `cocos/assets/`），运行时用
  `AudioVoice.assetFile: 'audio/<name>.mp3'`；`--kbps 64` 由 ffmpeg 转码并加首尾 12 ms 淡化，
  守 `audio-spec §4.2` BGM ≤1536 KB。
- **计费**：云端付费 ⇒ 首次真实调用前报明并得到同意；一次一首，不默认批量。
- ⚠ 两个模型都**不承诺无缝循环**：接缝必须真听复验，验过前规格里（`audio-spec §3.2`）不得写"无缝"。

### 1.3 UI 口播 —— 云端口播 TTS（零 Beatra 依赖，需 Token Plan key）

```bash
# 单条
python3 my-skills/wxgame-audio-gen/scripts/gen-tts.py --text "开始游戏" --id start \
  --out games/beads/audio/voice/
# 批量：每行 `id<TAB>文本`
python3 my-skills/wxgame-audio-gen/scripts/gen-tts.py --list lines.tsv --out games/beads/audio/voice/
```

- 模型 `qwen-audio-3.0-tts-plus`（2026-10-31 实测可用）；key 读 `TOKEN_PLAN_API_KEY`，
  端点从 `TOKEN_PLAN_BASE_URL` 剥出。**⚠ 这是订阅通道**，与 §1.2 按量付费的
  `DASHSCOPE_API_KEY` **不互通**（混用 401 或走错计费通道），细则见
  `games/beads/design/ai-workflows/backend-token-plan.md`。
- 实测：「开始游戏」1248 ms / 24.5 KB；「这一关过了，去下一关」2304 ms / 45.1 KB（mp3）。
- ⚠ **音色清单 `[TODO]`**：只验过 `longanhuan_v3.6`；非法音色回 `Engine error [411]` 且**不吐枚举**，
  其余音色名需查官方页再填，**不得猜**。
- 与 §1.2 同病：`output.audio.url` **24h 过期** ⇒ 脚本设当场下载，不只存 url。
- 本脚本**不截断、不改 id、不发明规格**：时长上限与是否进 `AUDIO_CLIP_*` 闭合集，仍看
  `wxgame-audio-spec`；接进 `audio-voices.ts` 时按 §2 末两行判「走 `asset` 还是 `assetFile`」。

### 1.4 两条 API 都失败时（回退口径，直接照此交付）

| 产出 | 提示词 | 落盘路径 | 格式 |
|---|---|---|---|
| BGM | `Gentle handmade bead-craft game background music, music box and soft electric piano, warm, calm, no drums, no vocals, seamless loop` | `games/<game>/audio/bgm_porch.mp3` | mp3 · 44.1 kHz · 60 s · 64 kbps · 首尾 12 ms 淡化 · ≤1536 KB |
| SFX ×22 | 跑 `gen-sfx-cloud.mjs --print-prompts` 导出（脚本也在每条失败时把 prompt 打在错误里） | `games/<game>/audio/sfx-raw/<id>.mp3` | mp3 · 44.1 kHz · mono · 生成 0.5–2 s，由 `gen-sfx.mjs` 裁到 `capMs` |
| SFX 成品 | — | `games/<game>/src/config/audioAssets.ts` | base64 mp3 · 96 kbps mono · 合计 ≤120 KB |
| 口播 | 见 §1.3 | `games/<game>/audio/voice/<id>.mp3` | mp3 · 44.1 kHz |

- 网页版入口：Stable Audio `https://stableaudio.com/workspace-next/apps/generate?mode=music`；
  ElevenLabs `https://elevenlabs.io/app/music`（Music）/ `https://elevenlabs.io/app/sound-effects`（SFX）。
- 下载后**文件名与上表路径必须一致**，再跑 `gen-sfx.mjs`；⛔ 不要把文件放 `cocos/assets/`（Cocos 不打包字符串引用的文件）。
- 本仓未安装两平台的 MCP（`my-mcp/servers.json` 只有微信/Cocos/headroom）⇒ 走 HTTP API，不额外装 MCP。

## 2. 接线状态（诚实清单，别把"有文件"当"有声音"）

| 环节 | 状态 |
|---|---|
PCM/MP3/base64 产出 | ✅ 可用（SFX 侧已实测：21 条、base64 合计 **112.7 KB**，WXG-T-1165 DSP 重制） |
资产文件（base64 路线） | ✅ `games/beads/src/config/audioAssets.ts` —— **必须是 `.ts`**：harness 的 tsconfig 与 `framework:sync` 只收 TS 源文件，放 `assets/` 下的 `.js` 永远不会被编译/镜像进 Cocos 产物（= 又一个"有文件但放不出"） |
| 资产文件（文件路线） | ✅ 落 **`games/<game>/audio/`**，不要放 `cocos/assets/` 下（下一行是坑）；harness 靠 `dev/harness/audio` 符号链接读同一份真源，构建靠 `build-cocos.mjs::stageExtraAssets()` 入包
**运行时消费者** | ✅ **已接（方案 A）**：`audio-voices.ts::withAssets()` 把 asset 挂到 `AudioVoice.asset` ⇒ `SynthAudioBackend` 在 `unlock()` 解码一次进 `_assetBuffers`，命中即**优先于** notes 合成 |
播放通路 | ✅ WebAudio `decodeAudioData`，同时兼容 Promise 式与旧回调式签名；自带 base64 解码（不依赖 `atob` / `Buffer` —— weapp 两者都不保证有） |
解码不可用时 | ✅ **自动回退 notes 合成，绝不静音**（这条是刻意的：素材路线不能制造"有文件却放不出"的新缺陷） |
weapp 真机 | ⚠ `[R]` **未取证**：`wx.createWebAudioContext` 是否提供 `decodeAudioData` 未验 ⇒ 最坏是仍播合成音（不是静音）。真机过一遍前不得宣布"素材已可闻" |
包体口径 | ✅ 进**主包 JS** 112.7 KB（`§3.9` 内部目标已抬至 4096 KB）；数字取 `AUDIO_ASSET_SIZES` 实测，不预估 |
**长音频分流** | ✅ **BGM 走 `AudioVoice.assetFile` + 平台原生播放器**（weapp `InnerAudioContext` / web `Audio`）：40 s 走 `decodeAudioData` 会让 **≈7 MB PCM 常驻 JS 堆**；`assetFile` 优先于 `asset`，原生不可用 ⇒ 回退合成。⚠ 短音效**不要**用这条（并发多条撞原生实例池，且 45 KB 不值得起文件） |
| BGM 启用状态 | ✅ **已启用**（beads）：`games/beads/audio/bgm_porch.mp3` 469.2 KB / 60.03 s，voice 表 `assetFile: 'audio/bgm_porch.mp3'` |
| **⚠ Cocos 不打包"字符串引用的文件"** | 真机确诊的坑：文件放 `cocos/assets/<任意目录>/` ⇒ 构建产物里 **0 个 mp3**、真机整首没声。Cocos 只打包被场景/预制静态引用的资源与 `resources/`／bundle 目录；运行时用路径字符串交给原生播放器的文件**不在依赖图里**。解法：真源放工程外（`games/<game>/audio/`），由 `build-cocos.mjs::stageExtraAssets()` 在构建后拷进 `build/<platform>/audio/`，运行时相对串 `audio/xxx.mp3` 三端一致 |
| 播放失败可见性 | ✅ `SynthInnerAudio.onError` 必备：把 `errCode`/原因打进 `[audio]` 日志并永久回退合成。交付时若日志出现该行 ⇒ 是路径/格式问题，别当成"素材音色不好" |

⇒ 每次交付都要把这张表原样回给用户。**判据家底**：框架侧 6 条（`packages/framework/tests/platform/audio-synth.test.ts`「素材路线 v1.52」）+ 游戏侧 3 条（`audio-dispatch.test.ts`「v1.52 素材接线」）。


## 3. 交付与验证判据

1. 生成后必跑 `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs`，把**实测表**（每条 ms / mp3 KB / base64 KB / 是否越 `§5` 上限）贴进会话结论，不报估算值。
2. 体积必须回写 `audio-spec §4.2` 与 `systems-index §3.9` 相关行（图元/包体类数值一律**落码后差分复算**，本仓既有纪律）。
3. 进仓前确认：格式白名单与体积上限以 `audio-spec §4.2` + 判据 A05-25 为**唯一真源**（本 skill 不复述具体格式清单，避免两处漂移）；`check:size` 绿；A05-25 与 `audio-dispatch.test.ts` 的 clip 断言随改判同步（**改，不是删**）。
4. 静音可玩红线（A05-23）不因换素材而放松：每条音频信息都必须有独立视觉通道。

## 4. 与其他音频件的关系

- `wxgame-audio-spec` = 规格（要什么音、多长、多响、什么红线）；**本 skill 不发明规格**，只照它产资产。
- `indie-game-ost-pack` / `game-ui-voice-pack` = 依赖 Beatra 授权与 credits 的外部 pack；本 skill **不依赖它们**，
  目的是不装外部 pack 也能交付音频资产（BGM 走 Stable Audio / ElevenLabs API；音效同；API 全挂时回退本地 DSP）。
  ⚠ 口播已有第二条零 Beatra 的路（§1.3 云端 TTS），**开了 Token Plan 就优先走它**，不必装外部 pack。
- 与玩法数值无关：不改 `§3` 时长/时序冻结值；`AUDIO_CLIP_TOTAL` 之类是**闭合集**，加/减 clip 必须走变更单并六方原子批。

## 5. 上线前全量再生 Runbook（WXG-T-1198 固化，2026-12-07）

> 用户要求：正式上线前用**同一规格完整重新生成一次** SFX。生成规格已固化为单源
> `scripts/gen-sfx-cloud.mjs` 的 `PROMPTS`（22 条实际生成用的提示词 + `duration_seconds`）与
> `GEN_PARAMS`（`eleven_text_to_sound_v2` / `prompt_influence=0.3` / `mp3_44100_128`）。

**历史生成过程留痕（当时 = 2026-12-07 ElevenLabs MCP `text_to_sound_effects` 免费额度）**：
- 分两批生成（第一批 8 条 place/combo_t1/clear/star/powerup/denied/dissolve/iron_steam @1–2s；
  第二批 14 条 select/reject/combo_t2/t3/break/urgent_beat/tray_full/stage/panel_in/out/revive_ok/
  color_complete/timeup/ui_tap @0.5–1.5s）；**当时为把返回文件按名映射回 clip id 而将部分提示词
  首词错开**——该批措辞已原样固化进 `PROMPTS`（⛔ 不要「规范化」改写：已验收音色与措辞绑定）。
- 两次重生成：`sfx_denied` 首版「very light airy tap, soft and quiet」生成近静音（peak 0.0003）
  ⇒ 现行版 `a single soft airy fabric tap, gentle quiet puff sound, clearly audible, dry close
  recording, no music` @0.8s（**教训：提示词禁纯 quiet 描述**）；`sfx_urgent_beat` 首版 2s 太长
  ⇒ 现行 0.6s。
- 源 mp3 留档：`temp/sfx-cloud/sfx_<id>.mp3`（未入库）；入库素材 = `games/beads/audio/sfx-raw/*.mp3`。

**再生步骤（计费操作，逐条可单跑）**：
1. `node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --check` —— 确认 key/额度（零计费）；
2. `node my-skills/wxgame-audio-gen/scripts/gen-sfx-cloud.mjs --all --force` —— 22 条全量重生成，
   直接覆盖 `games/beads/audio/sfx-raw/sfx_<id>.mp3`（失败条目打印 manual 网页版操作指引，逐条补跑
   用 `--id sfx_xxx --force`）；
3. **逐条听检**（网页版重生成的新随机性与 API 不同，凡听感不佳的条目改该条 `PROMPTS` 措辞后单条
   重跑；禁纯 quiet 描述）；
4. `node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --raw-lowpass` —— 重烧 `audioAssets.ts`
   （素材全长 + 22.05kHz + 32kbps 降级链 + S9 audit sidecar 全自动；base64/PCM 预算越门会自动降级）。
   可选 `--raw-trim "sfx_place=0.7"`（逗号分隔多条）＝ 归一后按 clip 追加增益（≈−3.1dB）——
   单条听感偏强时只削该条，档位表/机验/材质 profile 全不动（[WXG-T-1201] 落珠音 −3.1dB 即此法）。
5. 验收门：`games/beads/tests/audio-asmr-assets.test.ts`（21 用例含 S9 截伤门）+ `pnpm run verify`
   （26 项）+ 试听页「E1 入库烧入版」档（`http://127.0.0.1:3210/dev/harness/audio-audition.html`，
   `node tools/scripts/serve-harness.mjs --port 3210`）人耳过一遍 22 条；
6. 提交 + `systems-index` 版本行 / changelog 登记实测数字（base64/PCM KB）。

⚠ 再生后 `sfx-raw/asset-audit.json` 会随烧入刷新——它是 S9 门的真源，**必须随素材同批提交**。

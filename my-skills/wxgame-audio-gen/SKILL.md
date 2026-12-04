---
name: wxgame-audio-gen
description: 生成可入库的 BGM（百炼 fun-music）或音效（本地 jsfxr）并接进工程时使用。触发：生成 BGM、做音效、audioAssets。规格走 wxgame-audio-spec，口播走 game-ui-voice-pack。
---

# wxgame 音频资产生成（BGM 云端 + 音效本地）

本 skill 属 wxgame 家族（管线顺序与冲突裁决见 `my-skills/INDEX.md`）。
**它是执行层**：先有 `wxgame-audio-spec` 的事件表与时长上限，本 skill 才照语义产资产。

## 0. 何时用 / 何时不用

| 用 | 不用 |
|---|---|
| 运行时合成音色达不到要求，需要真素材（本仓 beads 即此例：v1.51/v1.52 改判） | 只想要事件表、bus、循环要求、响度关系 → `wxgame-audio-spec` |
| 要一把生成整套 SFX 并出 base64 资产表 | 要 UI 口播语音 → §1.3 云端口播（零外部 pack）；或 `game-ui-voice-pack`（需 Beatra 授权） |
| 要把资产算进包体预算并出实测表 | 要改玩法/时序数值 → 那是 `systems-index §3` 变更单 |

## 1. 三条产出路径

### 1.1 音效 —— 本地确定性物理建模 DSP（WXG-T-1165 换代，替代旧 jsfxr）

```bash
node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs            # 写 audioAssets.ts + 打印 21 条实测表
node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --dry --sr 22050 --kbps 64
node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --raw-dir games/beads/audio/sfx-raw   # 实录覆写轨
```

- **双轨**：① `sfx-raw/<id>.wav` 存在 ⇒ 覆写轨优先（ffmpeg `silenceremove=-45dB + loudnorm=-16:tp=-1.5`
  裁剪归一，无 ffmpeg 时纯 JS 同语义回退；截断 ≤ `capMs` + 末 12ms 淡出）；② 缺省 = 脚本内
  `RECIPES` 物理建模 DSP 轨（Modal Synthesis 非谐波分音 + RBJ 二阶 Biquad LP/BP/HP + 微早反射 +
  包络塑形），目标质感 = ABS 塑料珠 1.8–3.8 kHz 硬瞬态 + 260 Hz 木托盘共振。
- **确定性**：⛔ `Math.random()`；噪声源 = FNV-1a(`wxg-asmr:${id}`) + Mulberry32。同机两遍产物
  除头注时间戳外逐字节一致（S1-① 判据）。
- **编码器**：优先 `lame -m m -b <KBPS> -q 2`；本机无 lame 时自动回退 **lamejs**（LAME 3.98 JS 移植，
  装载自 `$LAMEJS_DIR/node_modules/lamejs` 或仓根 `temp/tools-lamejs/`，⛔ 不入仓）。
- 配方表 `SFX_TABLE` 21 条（beads 闭合集），每条 `capMs`（= `ux-spec §5` 硬上限，转录进
  `audio-dispatch DURATION_CAP_MS`）+ `targetMs`（设计时长 ≤ 上限）；**id 必须与 `tuning.ts` 的
  `AUDIO_CLIP_*` 一致**；产物三导出 = `AUDIO_ASSETS` / `AUDIO_ASSET_SIZES` / `AUDIO_ASSET_DURATIONS_MS`。
- 预算：全套 base64 ≤ `AUDIO_SFX_BASE64_BUDGET_KB`（120 KB，超则自动降 96→64 kbps 重编）；
  估算解码 PCM ≤ `AUDIO_SFX_PCM_BUDGET_BYTES`（1.2 MB）。实测值必须贴进会话结论与 QA 台账。
- ⚠ 旧 jsfxr 路线（8-bit 电子感）已退役；`audio-spec §1` 负面清单①「不做 8-bit 方波爆裂音」
  由 DSP 轨结构性满足（无方波振荡器，全 modal/噪声 + 低通）。

### 1.2 背景音乐 —— 阿里云百炼 fun-music

```bash
export DASHSCOPE_API_KEY="sk-xxx"        # 脚本不落盘、不打印 key
node my-skills/wxgame-audio-gen/scripts/gen-music.mjs \
  --prompt "手作拼豆治愈系，音乐盒与软电钢，舒缓、不抢注意力、无鼓，游戏背景音乐" \
  --instrumental --out games/beads/assets/audio/bgm_main.mp3 --loop 40
```

- 端点与语义（官方文档 2026-09-23 抓取）：`POST https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/api/v1/services/audio/music/generation`，
  `Authorization: Bearer $DASHSCOPE_API_KEY`，body `{model, input:{prompt|lyrics, is_instrumental, gender}}`，
  **同步**返回 `output.audio.url`（要再 GET 一次下载）；`format` = `mp3|wav`；
  `v1` 支持纯音乐 `is_instrumental`（此时 `lyrics`/`gender` 被忽略）与 `gender`（仅 v1）。
- 需要 **业务空间 ID**（`--workspace`，或环境变量 / 仓库根 `.env.local` 里的 `DASHSCOPE_WORKSPACE_ID`）。
- **计费**：属云端付费服务 ⇒ 首次调用前必须向用户报明并得到同意；一次一首，别默认批量。
- 已探路部分（2026-09-23 用假 key）：**端点可达、请求确实发出、失败体为平铺
  `{request_id, code, message}`**（网关回 401 `InvalidApiKey`）⇒ URL 形状与网络已验。
- ⚠ **成功路径仍未实测**（需真 key）：`output.audio.url` 的确切层级、`format` 挂在
  `parameters` 还是 `input`、url 有效期。脚本在取不到 url 时会**打印真实响应结构**要求改，
  而不是猜；首次真实调用请保留输出以便校准。
- ⚠ 该模型**不承诺无缝循环**：`--loop N` 只是裁到 N 秒并淡出；接缝质量必须真听复验，
  规格里（`audio-spec §3.2`）在验过之前不得写"无缝"。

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
| BGM 启用状态 | ✅ **已启用**（beads）：`games/beads/audio/bgm_porch.mp3` 703.8 KB / 60.03 s，voice 表 `assetFile: 'audio/bgm_porch.mp3'` |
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
  目的是在"无服务器、未开云账号"时也能交付音频资产（音效全本地；音乐可选百炼，需 key）。
  ⚠ 口播已有第二条零 Beatra 的路（§1.3 云端 TTS），**开了 Token Plan 就优先走它**，不必装外部 pack。
- 与玩法数值无关：不改 `§3` 时长/时序冻结值；`AUDIO_CLIP_TOTAL` 之类是**闭合集**，加/减 clip 必须走变更单并六方原子批。

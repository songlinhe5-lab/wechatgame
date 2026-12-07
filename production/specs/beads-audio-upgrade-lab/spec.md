# Beads 音频升级实验室：5 方案可切换对比（WXG-T-1195）

- **Feature**: `beads-audio-upgrade-lab`
- **Task ID**: `WXG-T-1195`（前置单 `WXG-T-1194`，`production/specs/beads-audio-calm-balance/`）
- **触发**: 用户真机听检反馈（2026-12-07）——「音效不是那么好听，很多像 midi 时代的产物」= `upgrade-options.md` 记分卡 **D1 材质真实感 ≤3 分**命中，按其路由打开二期对比。
- **用户拍板**: 2026-12-07「升级方案的 4 种选择都制作出来给我挑选，后期可以在这 5 种方案中切换，并且要落档具体方案文档」⇒ 本单 = 4 条升级路线**全部落地为可切换对比档** + 现版基线，合计 **5 种方案**。
- **范围纪律**: ⛔ 本单**零 `games/beads/src/` 改动、零镜像同步、零 L0 契约改动**——只落「实验室层」（生成器方案位 + 试听页切换器 + 方案文档）；游戏侧接入待用户听完拍板后**另立执行批**（防冻结常量/事件判据被实验性改动污染）。

---

## 1. 根因诊断（为什么像 midi）

现役 22 条 SFX = `gen-sfx.mjs` 的**纯加法合成**：`strike()` 正弦分音叠 + 线性/指数衰减包络 + Biquad 滤波。这正是 MIDI 时代音源的范式——**没有任何真实材质的非周期成分**：

1. **缺瞬态噪声**：真实木珠落盘的「嗒」前 3ms 是宽频摩擦/碰撞噪声，正弦分音永远合成不出；
2. **缺共振腔纹理**：真实物体有密集且不规则的模式簇（modal cluster），合成式只有 3–5 个规整分音；
3. **缺微随机性**：真实演奏每次力度/音高/时长都不同，固定配方 = 「机关枪」重复感（同 D2 根因）；
4. **削波归一化**：全员硬归一至同一峰值 −1.1dBFS，响度一致反而突出「机器味」。

**结论**：DSP 参数精修（1194 已做）只能改善「克制/和谐」维度；「真实感」必须走 **U1 实录**或在其之前用 **DSP+**（饱和/厚度/材质噪声）逼近上限。

---

## 2. 五方案定义（切换矩阵）

| # | 方案 | 实现层 | 试听页切换 | 游戏侧接入成本 | 包体影响 | 状态 |
|---|---|---|---|---|---|---|
| **V0** | 现版基线（1194 产物） | `audioAssets.ts`（base 配方） | `temp/sfx-clips/` | 已上线 | 119.7 KB | ✅ 现役 |
| **DSP+** | 合成管线改良：软饱和 `tanh(2.6x)` + 1.0ms 假双轨厚度 + 暖噪纹理 + **拟音层叠**（11 条旋律类 clip 混入 Kenney 真采样起音瞬态） | `gen-sfx.mjs --scheme=dspplus`（不覆写资产） | `temp/sfx-clips-dspplus/` | 重跑一次 `gen-sfx.mjs --scheme=dspplus` 即换装，零代码 | 同预算（同时长 96kbps） | ✅ 本单产出可对比 |
| **U1** | Foley 实录覆写轨（5 条高频 clip 原位替换，质感天花板） | `games/beads/audio/sfx-raw/<id>.wav`（机制已就绪，存在即优先） | `temp/sfx-clips-u1/`（缺素材置灰） | 录入 WAV 后重跑 `gen-sfx.mjs`，零代码 | ≈0（同时长原位替换） | ⏳ 机制就绪、素材待录入 |
| **U2-a** | 确定性微扰轮转（防机关枪重复感） | 运行时（`placeBeat`/`_sfx` 处叠确定性表） | 试听页行为模拟（表见 §4） | ~20 行 + 机验，零新资产 | 0 | ✅ 页面可模拟；接入待拍板 |
| **U3** | 强减法沉静档 | 调参（`BATCH_MAX_BEATS 3→1`、告急前段 −4dB、取消 `board:selected` 选音） | 试听页行为模拟 | 参数批 + `audio-events` 判据修订（A05-04/11） | 0 | ✅ 页面可模拟；接入待拍板 |

> **叠加规则**：U2-a / U3 是**行为层**，可与任一**音色层**（V0 / DSP+ / U1）正交叠加（试听页当前单选互斥切换，组合对比在拍板批内做）。U4（三档音量 + 分包 BGM）与「音色 midi 味」无关，仍留档 `upgrade-options.md` 不在本实验室。

---

## 3. DSP+ 改良配方（`--scheme=dspplus`，确定性零随机）

在 base 配方渲染完成后追加三段后处理（`applyDspPlus`，mulberry32 种子 PRNG，L4 合规）：

1. **软饱和**：`y = tanh(2.6·x)/tanh(2.6)`——引入偶次谐波暖感，削掉加法合成的「玻璃感」硬边（用户反馈「五档听起来一样」后 DRIVE 1.8→2.6 拉开可闻差距）；
2. **假双轨厚度**：混入 1.0ms 延迟 × 0.18 电平的同信号——模拟双话筒拾音的空间厚度；
3. **材质噪声纹理**：包络跟随（4ms 平滑）× 低电平暖噪（一阶低通 0.6ms，−18dB 级）——补真实表面的摩擦底噪，是「去 midi 味」的关键一段。

**[WXG-T-1195 追加] ④ 拟音层叠（旋律类 clip）**：9 条旋律类（combo_t1/t2/t3、color_complete、timeup、clear、powerup、star、revive_ok、combo_break）+ tray_full 无法纯替换（须守 G 大调音高结构）⇒ 在 RECIPES 之后、全局 3800Hz 软低通之前，混入真采样打击瞬态（Kenney CC0：`tex_wood_light.ogg`←impactWood_light_000 作马林巴类起音、`tex_glass_light.ogg`←impactGlass_light_000 作钢片琴类起音，均已入库 `games/beads/audio/sfx-raw/`），层增益按 buf 峰值比例缩放（0.18–0.30，表正本 = `gen-sfx.mjs` `FOLEY_LAYERS`，onset 对齐各配方 strike 时刻）。S8 反刺耳门仍覆盖层样本（混入点在低通前）。`--scheme=dspplus` 启用；测试直调 `renderClip` 不传层 ⇒ base 零漂移；运行统计行「拟音层叠 = x/2 纹理」防缺料再犯。

**[WXG-T-1195b] ⑤ 采样乐器（真采样单音 → 音高移位，取代旋律类加法合成）**：加法合成已到上限（用户听检「实录之外都不行」）⇒ 10 条旋律类 clip 改走真采样乐器：`games/beads/audio/sfx-raw/inst/<inst>/<音符>.<ogg|wav|mp3|m4a>`（如 `inst/marimba/B4.ogg`），渲染时对最近音高样本做变速移位（`step = f_target / f_sample`）+ 指数衰减包络，**旋律结构/onset/增益与配方表一一对应**（正本 = `gen-sfx.mjs` `INST_LAYERS`）。样本缺失 ⇒ 静默回落 DSP+ 拟音层叠（管线零副作用），运行统计行「采样乐器 = x/10」防误判。

产物：`node gen-sfx.mjs --scheme=dspplus --clips-dir=temp/sfx-clips-dspplus --no-assets`（⛔ `--no-assets` 不覆写现役 `audioAssets.ts`；时长与预算与 base 完全同构）。

### 3.1 采样乐器接入规格（用户可执行，零代码）

| 项 | 规格 |
|---|---|
| 目录 | `games/beads/audio/sfx-raw/inst/marimba/`（马林巴/木琴类）与 `inst/celesta/`（钢片琴/铃类） |
| 文件名 | 必须含音名子串：`B4.ogg`、`marimba_D5.wav`、`F#5.mp3` 均可（正则 `[A-G]#?\d`） |
| 覆盖音符 | marimba：G4/B4/D5/G5/E5/A5；celesta：G4/B4/D5/G5/D6/B5。**不必每个都有**——缺的音自动用最近样本移位（建议跨度 ≤5 半音，超了音色损失明显） |
| 样本要求 | 干声、无混响、200–800ms、单音清晰、峰值不削波；手机近场录或 CC0 采样皆可 |
| 推荐来源 | **University of Iowa MIS**（`theremin.music.uiowa.edu/MIS.html`，作者 Lawrence Fritts，原文授权「may be downloaded and used for any projects, without restrictions」）——逐音色阶录音，用 `slice-inst.mjs` 切片即可；freesound.org 搜 `kalimba single note` / `marimba note` 筛 CC0；⚠ Kenney Impact Sounds **无音高乐器**（仅打击/脚步，已用于实录轨与拟音层） |
| 许可 | CC0 可直接入库；其他许可须在 `sfx-raw/` 留许可文件并确认可嵌入包体 |
| 验证 | 重跑后看统计行「采样乐器 = 10/10」，试听页 DSP+ 档 A/B |

> 生成路径实测：百炼 fun-music 用现有 key 请求返回 **HTTP 403 AccessDenied**（文本模型同 key 200 ⇒ key 有效、该账号/空间无 fun-music 授权；且控制台模型广场已无此模型，属下线）⇒ 自动生成单音不可用，素材走上述两条人工路径。

**色阶包切片（自动化，零手工）**：
```bash
# ① 下载色阶包（例：Iowa 马林巴 mf C4–B4，AIFF）→ afconvert 转 mono WAV
# ② 切单音（只留目标音，音名由自相关基频判定，偏差 >60 音分直接丢弃）
node my-skills/wxgame-audio-gen/scripts/slice-inst.mjs \
  --in temp/iowa/marimba_C4B4.wav --inst marimba --notes G4,B4,D5,E5,G5,A5
# ③ 重跑 gen-sfx --scheme=dspplus，统计行应显示「采样乐器 = x/10」
```
切片输出 22050 Hz mono WAV（`<音名>.wav`），`gen-sfx` 加载时自动重采样到 44100。

### 3.2 E1 云端对照（ElevenLabs MCP，2026-12-07 实测）

- **生成**：`mcp elevenlabs text_to_sound_effects`（`mp3_44100_128`，0.5–2s/条）×22，提示词正本 = `gen-sfx-cloud.mjs PROMPTS`；免费档（4013/10000 字符，SFX 不占该计数）。首条 `denied` 生成近静音（peak 0.0003）⇒ 换提示词重生成后 peak 0.09。
- **打包**：`node gen-sfx.mjs --raw-dir temp/sfx-cloud --clips-dir temp/sfx-clips-eleven --no-assets`（22/22 走 raw 轨；试听页 E1 档）。
- **客观对比**（`compare-schemes.mjs`，Goertzel 100–8000Hz）：
  - 旋律类（clear/color_complete/combo_*/timeup/tray_full）：E1 质心 588–1010Hz、>4k 0.9–4.2% —— 与 DSP+（质心 596–642Hz、>4k 0.3–0.4%）同量级，听感待 A/B；
  - **超刺耳门**：star（>4k 61%、质心 4326Hz）、iron_steam（66%/4844Hz）、dissolve（49%/4162Hz）、revive_ok（29%）、panel_out（36%）、place（20%）——**raw 轨不过 3800Hz 柔低通**（实录不改良原则），若采用 E1 需给 raw 轨加可选低通开关；
  - denied：E1 质心 1241Hz vs DSP+ 182Hz（极轻空气感），语义差异大；
  - urgent_beat：E1 全长 1000ms（cap 上限）vs DSP+ 248ms，250–2kHz 仅 6%（低频心跳）。
- **结论候选**：旋律类 E1 有竞争力（真采样质感 + 音高由提示词约束，G 大调符合度待听检）；高频扫频/叮类（star/steam/dissolve/panel）E1 明显超门，不建议直接采用。

## 4. U2-a 确定性微扰表（游戏侧接入正本）

```text
rate 轮转表   [0.97, 1.0, 1.03, 0.985, 1.015]   // 按落子/选珠计数取模（⛔ Math.random）
volume 轮转表 [0.96, 1.0, 1.04, 0.98, 1.02]     // ±4% ≈ ±0.35 dB
作用面        单发 sfx_place / sfx_select（批量触底拍不加——音阶爬升已是变化量）
```

## 5. U3 强减法参数清单（试听页模拟口径）

1. 批量落子：`AUDIO_PLACE_BATCH_MAX_BEATS` 3 → **1**（只保留末珠触底一记）；
2. 告急心跳：前 5 拍 −4dB（×0.63），末段恢复标准档；
3. `board:selected` 盘面选珠：静默（取消选音，落座音承担反馈）。

## 6. U1 素材录入规格（用户可执行）

**⛔ 用户无真拼豆道具 ⇒ 用家用替代品拟音（行业惯例：要材质手感不要语义还原）或直接走 CC0 采样库**：

| 文件（放 `games/beads/audio/sfx-raw/`） | 家用替代方案（无道具时） | 目标时长 | 要点 |
|---|---|---|---|
| `sfx_place`（.wav/.m4a/.mp3 均可） | 象棋子/骰子/麻将牌 轻放**木桌面或木碗** | 80–110ms | 5cm 高轻放，要「嗒 + 木腔余响」 |
| `sfx_select` | 指腹轻点陶瓷杯沿 / 轻拨梳子齿 | 60–90ms | 忌指甲声，要「肉垫感」 |
| `sfx_reject` | 指关节敲**实木门/厚木桌**两次（隔 60ms） | 160–185ms | 闷而清晰，300–800Hz（K-250） |
| `sfx_ui_tap` | 笔帽轻按桌面 / 薄卡纸一角轻翻 | 30–36ms | 极短极轻 |
| `sfx_iron_steam` | 烧水壶蒸汽远距收 / 打气筒气孔 / 喷雾瓶远喷 | ≤750ms | 柔包络，忌喷气爆点 |

**CC0 采样库替代（不录也行）**：Kenney「Impact Sounds」（kenney.nl/assets/impact-sounds，CC0 零署名）选 woodHit/drop 类；freesound.org 搜 "wood bead drop" 筛 CC0；Sonniss GDC 包（sonniss.com/gameaudiogdc）。许可文件随档录入 `sfx-raw/LICENSE.md`。录制：安静房间、手机离声源 10–15cm、每条 5 次取 1。

管线自动处理：−45dB 去前导静音 → loudnorm −16 LUFS → `capMs` 硬钳 → 12ms 淡出 → 编码入库。**格式宽容（WXG-T-1195）**：`<id>.wav` 优先，缺则自动探 `<id>.m4a` / `<id>.mp3` / `<id>.aac` 并经 macOS 自带 `afconvert` 转 WAV mono@44.1kHz——手机语音备忘录直接导出 m4a 拖入即可，无需额外安装工具。也可用 CC0 采样库（Kenney Impact Sounds / Sonniss GDC 包，注意许可文件随档录入 `sfx-raw/LICENSE.md`）。录入后跑：
`node my-skills/wxgame-audio-gen/scripts/gen-sfx.mjs --clips-dir temp/sfx-clips-u1 --no-assets` → 试听页 U1 档自动点亮。

---

## 7. 验收（WHEN / THEN）

- **WHEN** 试听页打开并切换 5 档方案 **THEN** 每档可独立播放 22 条单点 + 6 组情景连播，切换即时生效，U1 缺素材时置灰并提示录入路径；
- **WHEN** `gen-sfx.mjs --scheme=dspplus --no-assets` **THEN** 产 `temp/sfx-clips-dspplus/` 22 条 MP3，时长与 base 逐条一致，`audioAssets.ts` 不被触碰；
- **WHEN** 同一 `sfx_place` 在 U2-a 档连播 5 次 **THEN** rate/volume 按轮转表确定性变化、第 6 次回到首档；
- **WHEN** U3 档播「8 珠批落」 **THEN** 仅末珠 1 记发声（V0 档为 2 记）；
- **WHEN** 重跑 `pnpm run verify` **THEN** 26/26 PASS（base 配方与现役资产零漂移）。

## 8. 拍板后接入路径（另立执行批）

> **拍板记录（2026-12-07）**：用户试听 6 档（V0/DSP+/U1/U2-a/U3/**E1 云端生成**）后拍板 **E1 云端生成**为体验最佳 ⇒ 接入执行批 **WXG-T-1197** 当日落地：22 条云端素材入库 + `gen-sfx.mjs --raw-lowpass` + `audioAssets.ts` 烧入 89.5 KB（机验 17/17）+ systems-index v2.18 冻结登记。U2-a/U3 行为档未选用；DSP+/Iowa 采样乐器保留为对照档。
>
> **截伤修复拍板（2026-12-07 · WXG-T-1198）**：1197 接入后用户实测「部分音效消失」⇒ 排查实锤烧入硬截 §5 capMs（`sfx_dissolve` 烧入后 rms −35.6dB ≈ 无声；试听完整源与入库版落差即根因，本 spec 试听档均为完整源故拍板时未暴露）。给出 A（全长 + 22.05kHz 降采样 ≈940KB）/ B（保 44.1kHz 只放宽 7 条重伤 ≈1091KB）/ C（预算 1.2→2MB 全保真）三案，用户拍板 **A**：素材全长（`ASSET_CAP_MS=3000`）+ 降采样 `AUDIO_SFX_ASSET_SR=22050` + 码率降级链至 32kbps + 尾部 −45dB 裁剪 + 机验新 S9 截伤门（`asset-audit.json`）。实测 base64 ≈85KB / PCM ≈755KB / 机验 21/21 绿。试听页新增「E1 入库烧入版」档 = 运行时真实播放形态，与 E1 完整源同键对比。

用户听完在 5 方案中拍板（可组合：音色档 × U2-a/U3）→ 领新执行批：改 `audioAssets.ts` 生成档（音色层）+ `beads-game.ts` 微扰表（U2-a）+ `tuning/audio.ts`/`audio-events.md` 判据（U3）+ `systems-index §3.12` 冻结登记 + `audio-asmr` 机验扩展。

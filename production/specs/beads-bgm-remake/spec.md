# beads BGM 重制规划（两版起）· spec v0.1

- 项目：`games/beads` · 任务号 WXG-T-1199（规划批）· 2026-12-07
- 触发：用户令「重新制作 BGM，至少做两个版本」（现役 `bgm_porch.mp3` = 外部曲 Patterns_on_the_Porch 裁 60s，非为本游戏定制）
- 上位文档：`audio-spec.md §1`（基调）/ `§3`（结构：三首随机同长设计未兑现）/ `§4.2`（BGM ≤1536 KB）/ `§3.2`（循环点落乐句边界 = 硬要求，判据 A05-21/22）

## 1. 现状与机会

| 项 | 现状 | 机会 |
|---|---|---|
| 现役 | `bgm_porch.mp3` 60.03s / 64kbps mono / 469.2KB，外部曲裁剪，接缝实测 0.3×（软） | 非定制：风格与「手作拼豆治愈声场」贴合度靠运气；版权/溯源依赖外部曲 |
| 场景 | 单曲通吃（§3.1 的三首随机、PAUSED 停曲语义已落调度，但文件路线只有一首） | 第二首起可兑现 §3.1b 随机换曲（rng 排除上一首） |
| 生成链 | `gen-music.mjs` 就绪：ElevenLabs Music（music_v2_5，3–600s，force_instrumental）+ Stable Audio 2.5（1–190s，seed 可复现）；ElevenLabs key 已配 | SFX E1 同款「提示词单源 + 可复现再生」模式可直接复制 |
| 音色协调 | SFX 现役 = 马林巴/celesta/木陶，G 大调（对齐实测 porch） | 新 BGM 主奏**避开马林巴**（与 combo/color_complete 打架），调性锁 G 大调 |

## 2. 硬约束（不可违反）

1. 循环点落乐句边界 + 循环点必听检（A05-21/22）＋波形跳变比量化 ≤1.0×（先例：porch 64k 0.3×）；
2. 两首**时长逐字相等**（随机换曲不破缝的前提，§3.2）——按 BPM 换算整数小节：60.000s @♩=72 = 18 小节 4/4；
3. 负面清单（§1）：无鼓组驱动、无史诗管弦、无人声、无 >3Hz 听觉脉冲；BGM 低位垫底，SFX ≥ Music（现差 ≈7dB）；
4. 调性 G 大调（与 SFX/E1 家族一致）；小喇叭友好：主能量 250–2000Hz（K-250 同源）；
5. 体积：每首 64kbps mono ≈470KB。**两首 ≈940KB 主包可容**（现 2719KB → ≈3.66MB，红线 4MB 内但余量收紧）；**三首 ≈1.41MB 会破红线** ⇒ 三首须走分包（`loadSubpackage` 方案已就位、默认不启用）或 48kbps 换档——故本批**最多两首进主包**。

## 3. 版本设计（三个方向，至少做两个、由用户点选）

| 版本 | 定位 | 编制 / 形态 | BPM / 调 / 循环 | 情绪 |
|---|---|---|---|---|
| **A 手作工坊** | 对局主 BGM（porch 的定制升级替身） | 音乐盒 + 软钢片琴点缀 + 柔木吉他指弹垫底；主奏**非马林巴** | ♩=72 / G / 60.000s（18 小节） | 治愈、手作感、温和行进 |
| **B 纸艺晨光** | 第二首（换曲池/菜单备选） | 竖琴琶音 + 柔钢琴单音 + 空气 pad；**无打击**，留白多 | ♩=64 / G / 60.000s（16 小节） | 解压、更空更软 |
| **C 糖果节拍**（可选第三） | 冲刺/活动档备选 | 拨弦 pizzicato + soft shaker/brush 弱律动（**非鼓组**，贴负面清单边缘须试听裁决） | ♩=88 / G / 60.000s（22 小节） | 轻快、微推进 |

⚠ B 与 C 的「两首都留 vs 盲听选一」是拍板项（§6）。

## 4. 生成与循环技术方案

1. **提示词草案**（正文入 `gen-music.mjs` PROMPTS 单源，同 SFX E1 模式）：
   - A：`Gentle handmade bead-craft workshop ambience, music box and soft celesta over warm fingerpicked acoustic guitar, G major, 72 BPM, mellow, low-key background, no drums, no vocals, seamless loop, steady tempo`
   - B：`Calm morning paper-craft room, harp arpeggios and sparse soft piano notes with airy pad, G major, 64 BPM, spacious, relaxing, no percussion, no vocals, seamless loop, steady tempo`
   - C：`Light playful candy-shop pizzicato strings with soft brush shaker groove, G major, 88 BPM, gentle bounce, no drum kit, no vocals, seamless loop, steady tempo`
2. **路线**：主 = ElevenLabs Music（key 就绪）；对照 = Stable Audio 2.5（`STABILITY_API_KEY` 待 `--check` 确认；有 seed 可复现优势）。每版两路线各生成一次，共 4–6 条候选。
3. **循环定裁**：生成 62–65s → 乐句边界检测（能量/自相关周期，audio-spec 有先例）→ 裁整数小节到 **60.000s 整** → 首尾 12ms 淡化 → 循环点跳变比量化报告（目标 ≤1.0×，对照 porch 0.3×）。
4. **转码**：44.1kHz mono 64kbps（先例档），`gen-music.mjs --kbps 64`。

## 5. 试听与验收

- 试听页 `audio-audition.html` BGM 区加**版本切换**（A/B/C × 路线），与现役 porch 同页对比；循环点各听 ≥2 圈（换曲接缝 = 接缝处连听）。
- 机验新增（生成批内）：BGM 文件时长恒等（两首差 = 0.000s）、循环点跳变比阈值、码率/体积门（≤1536KB/首）、mono/44.1k 口径。
- 客观对比表（同 lab spec §3.2 模式）：响度 RMS / 质心 / 循环接缝比 / 体积。

## 6. 待用户拍板（本批只规划不生成）

1. **两版定位**：① 盲听选一（单 BGM 保持）；② **两首都留进随机换曲池**（§3.1 三首设计部分兑现，调度小改）；③ 菜单曲 + 对局曲分工（需新事件映射）。
2. **方向组合**：A+B（推荐：对局 + 换曲互补）/ A+C（律动差分）/ B+C / 三首全做（须先裁分包或 48kbps，见 §2.5）。
3. **循环长度**：60s（推荐，两首主包可容）/ 40s（§3.2 原设计值，更省 ~150KB/首，但需真机内存取证口径复核）。
4. **路线**：ElevenLabs 单路线（key 就绪、最快）/ 双路线对照（多花 credits 换多样性）。

## 7. 任务拆分（拍板后领号）

- **T-1200 生成批**：PROMPTS 单源落 `gen-music.mjs` + 生成候选 + 循环定裁工具（乐句边界检测 + 60.000s 整裁 + 跳变比量化）+ 试听页版本切换 + 客观对比表 → 用户听检拍板。
- **T-1201 接入批**：`audio-events §1` 表行 + `AUDIO_CLIP_TOTAL` 23→24/25 + `tuning/audio.ts` + `audio-voices.ts` assetFile + （若换曲池）rng 选曲调度（§3.1b 规则）+ 机验 + 文档原子批（A05-24 六方同批，勿拆）。

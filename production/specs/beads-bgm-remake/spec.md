# beads BGM 重制规划（三首全做）· spec v0.3

- 项目：`games/beads` · 任务号 WXG-T-1199（规划批）· 2026-12-07 · **v0.3 = 对局两首改为按关卡难度映射**（用户 2026-12-07：简单/中等关一首、难/超难关一首——替代 rng 随机轮播，Candy Crush「按关卡类型分曲」先例）；v0.3.1 = 提示词结构化优化（六段式：用途/配器分层/调速拍/动态/循环友好/否定项）；v0.2 = 三首全做 / ElevenLabs 单路线 / 分配与时长按调研定
- 触发：用户令「重新制作 BGM，至少做两个版本」→ 拍板三首全做
- 上位文档：`audio-spec.md §1`（基调）/ `§3`（结构）/ `§4.2`（BGM ≤1536 KB）/ `§3.2`（循环点落乐句边界 = 硬要求，判据 A05-21/22）

## 1. 最佳实践调研结论（2026-12-07，来源见 §7）

1. **分场景按「状态」不分「界面」**：最小可用集 = 菜单主题曲（可记忆 hook，建立 sonic brand）+ 对局轻 loop（少 hook、垫底、可接受更短循环）；结算用 stinger 不做循环（本项目已有 `sfx_clear`/`sfx_star`，无需加）。
2. **时长**：对局 loop 60–120s（休闲最实用 60–90s）；判定标准 = **一次典型会话内不明显重复 >1–2 次**，不是绝对秒数。beads 单局 2–5min ⇒ 60s 低-hook loop 每局重复 2–5 次，可接受（Candy Crush 对局曲 14.7–21.3s 循环是业界验证过的极简解）。
3. **疲劳解法性价比序**：轮播多首同调短曲 > 加长单曲；循环间留白（文件尾内嵌静音段，码率成本极低）；分层（本批不做，§3.3 已裁）。
4. **BPM**：消除类 80–110、活泼不密集（Toon Blast 菜单 120；Candy Crush 对局多为 3/4 华尔兹或 2/4 半速）；菜单可放可记忆旋律、对局「给大脑留空间」。
5. **循环格式**：业界默认 OGG Vorbis（无编码器填充间隙）——**微信双平台完全支持的只有 mp3/aac/wav（官方文档）** ⇒ 如实登记平台差异：沿用 porch 已验证的 mp3 接缝构造（首尾 12ms 淡化 + 循环点跳变比量化，porch 实测 0.3×）。
6. **包体**：首包敏感（Google 口径 APK +6MB ≈ 安装率 −1%）⇒ 首包只带必需音频、其余按需/分包（Candy Crush 季节主题 = 槽位替换不常驻）。

## 2. 三首场景分配（拍板：三首全做）

| 曲 | 场景角色（**v0.3 = 按关卡难度映射**，替代 §3.1b rng 轮播） | 方向 | BPM / 调 / 时长 | 形态要点 |
|---|---|---|---|---|
| **1 菜单主题曲** | 主菜单/关卡地图（EP12-S8 起有菜单页；audio-spec §3.1「无主菜单不需标题曲」前提已过时，本轮改判） | **C 糖果节拍**（改造：轻快欢迎感） | ♩=96 / G / **60.000s**（24 小节） | 可记忆 hook、轻盈弹跳；pizzicato + soft shaker 弱律动 |
| **2 简单/中等关** | PLAYING tier 0–1（关卡难度四档的轻两档） | **A 手作工坊** | ♩=84 / G / **60.000s**（21 小节） | 音乐盒 + 钢片琴点缀 + 柔木吉他；**少 hook** 垫底；主奏避开马林巴 |
| **3 难/超难关** | PLAYING tier 2–3 + boss 关 | **凝神推进**（原 B 纸艺晨光改判） | ♩=84 / G / **60.000s**（21 小节） | 竖琴/钢琴底子 + **低音拨弦 ostinato** 推进感 + 半音色彩点缀张力——守「无鼓组驱动」负面清单（张力靠密度与色彩，非鼓点非音量） |

**v0.3 改判要点**：① 对局换曲时机 = **关卡开始（`level:start`）按难度选曲**，非循环边界随机换——关卡切换天然有过渡窗，接缝零风险；② 对局两首**不再要求同长**（同长是 rng 换曲的前提，难度映射下消失；60s 维持 = 整小节口径 + 素材量支撑旋律发展，用户 2026-12-07 裁「30s 显得太短，60s 可接受」）；③ audio-spec §3.1b rng 规则（2026-09-23 裁定）随之改判，T-1201 接入批回写；④ tier→曲 映射表 = tuning 冻结常量（T-1201 落），BOOT 首屏暂用曲 2（温和垫底），菜单进游戏按场景切曲 1。

## 3. 生成与循环技术方案

1. **路线（拍板）**：ElevenLabs Music 单路线（key 就绪，`music_v2_5`，`force_instrumental`，`music_length_ms`）；Stable Audio 备用（seed 可复现，本批不用）。
   ⚠ **阻塞（2026-12-07 实测）**：ElevenLabs Music API 返回 **HTTP 402 `paid_plan_required`**——Music API 付费档专属（免费档仅 SFX `sound_generation` 可用，与 T-1197 的 SFX 生成不冲突）。解除条件三选一：① ElevenLabs 升级付费档；② 用户提供 `STABILITY_API_KEY`（`.env.local` 追加后 `--all-bgms --provider stableaudio`，Stable Audio 2.5 计 8 credits/次）；③ **网页版手动生成**（elevenlabs.io/app/music，若免费额度可用）——提示词正本 = `gen-music.mjs BGM_PRESETS`，时长 60s，产物放 `temp/bgm-remake/bgm_{menu,easy,hard}.mp3`（清单 = `temp/bgm-remake/MANUAL-GEN.md`）。任一路拿到文件后链路全就绪：`audit-bgm-loop.mjs` 量化 + 试听页三首切换即用。
2. **提示词草案**（正文入 `gen-music.mjs` BGM_PRESETS 单源，同 SFX E1 固化模式；**v0.3.1 结构化优化**——每条按「用途场景 → 配器分层 → 调/速/拍 → 动态与循环约束 → 否定项」六段式，要点：① 首句点名用途（menu theme / background music for gameplay）让模型按功能配曲；② 配器写**分层**（主旋律 + 和声 + 律动）而非堆砌乐器名；③ 曲 2 落 **3/4 华尔兹**（Candy Crush 对局 3/4 先例）；④ 动态约束显式写 narrow dynamics / consistent energy / no build-ups（循环音乐大忌 = 强起强收）；⑤ 加 `loop-ready ending that matches the opening`（降低裁缝循环接缝风险）与 `no fade out`（网页版生成常自动淡出破循环）；⑥ 否定项保留无鼓组/无人声，补 no solo break：
   - 曲 1：`Cheerful cozy welcome theme for a casual bead-craft puzzle game menu. Memorable playful melody led by glockenspiel, pizzicato strings bouncing underneath, soft brushed shaker keeping a light steady groove, gentle plucked bass. G major, 96 BPM, 4/4. Bright, bouncy and inviting like a candy shop doorbell, consistent energy from start to end, loop-ready ending that matches the opening. No drum kit, no vocals, no solo break, no fade out.`
   - 曲 2：`Soft unhurried background music for easy levels of a relaxing bead-craft puzzle game, stays gently behind the gameplay so the player can focus. Sparse delicate notes from a music box and celesta floating over warm fingerpicked acoustic guitar and a light string pad. G major, 84 BPM, 3/4 gentle waltz feel. Narrow dynamics, minimal melody, calm consistent energy, loop-ready ending that matches the opening. No drum kit, no vocals, no sudden changes, no fade out.`
   - 曲 3：`Quietly-driving background music for difficult puzzle levels of a bead-craft game, focused calm concentration under pressure. Warm harp arpeggios and soft piano chords flowing over a gentle repeating low pizzicato bass ostinato, subtle chromatic chord colors adding quiet tension, steady creeping forward momentum. G major with occasional borrowed minor colors, 84 BPM, 4/4. Narrow dynamics, stays softly in the background, no dramatic build-ups, loop-ready ending that matches the opening. No drum kit, no vocals, no fade out.`
3. **循环定裁**：生成 62–65s → 乐句边界检测（能量/自相关周期，porch 先例）→ 整小节裁 **60.000s 整** → 首尾 12ms 淡化 → 循环点跳变比量化（目标 ≤1.0×，对照 porch 0.3×）。
4. **转码**：44.1kHz mono 64kbps（porch 先例档），`gen-music.mjs --kbps 64`。

## 4. 包体方案（三首全做的前提）

| 方案 | 体积 | 风险 |
|---|---|---|
| **分包（推荐）** | 三首 64kbps ≈**1.41MB 全进 `subpackages/audio`**（微信单分包 ≤2MB ✓）；主包 **−469KB**（现役 porch 移入分包或退役）⇒ 主包 2719 → ≈2250KB | `loadSubpackage` 行为 `[R]` 真机未验（audio-voices.ts 在案）⇒ T-1201 接入批**必须带真机验证**；失败回退链 = 分包加载失败 → 主包保留一首兜底 → 合成（最后手段） |
| 主包 48kbps（备选） | 三首 ≈960KB ⇒ 主包 ≈3.68MB | 逼红线 4MB 且牺牲听感；不推荐 |

## 5. 试听与验收

- 试听页 BGM 区加**三首版本切换**（+ 现役 porch 对照），每首连听 ≥2 圈验循环点；
- 机验新增：三首时长差 = 0.000s、跳变比阈值、码率/体积门（≤1536KB/首 §4.2）、mono/44.1k 口径；
- 客观对比表：响度 RMS / 质心 / 跳变比 / 体积（同 lab spec §3.2 模式）。

## 6. 任务拆分

- **T-1200 生成批**：PROMPTS 单源落 `gen-music.mjs` + 三首生成 + 循环定裁工具 + 试听页版本切换 + 客观对比表 → 用户听检拍板（每首可单条重生成迭代）。
- **T-1201 接入批（拍板后）**：`audio-events §1` 表行 +2（`AUDIO_CLIP_TOTAL` 23→25，六方原子批 A05-24）+ `tuning/audio.ts` + `audio-voices.ts`（assetFile 分包路径）+ `build-cocos.mjs` 分包装配 + rng 换曲调度（§3.1b）+ audio-spec §3.1「无主菜单」前提改判回写 + 机验 + **真机分包验证**。

## 7. 调研来源（2026-12-07）

Candy Crush Saga 音乐结构（fandom：19 段、对局曲 14.7/20/21.3s 循环）；Toon Blast 菜单 loop 案例（Nicola Campo）；Juice Jam 多 loop 轮播（同上）；Monument Valley 每章一区（艺术型解，不适合高频消除）；Cotorano Audio 循环长度表（菜单 30s–2min / 普通战斗 1–2min / 解谜 2–4min）；King GDC 2024（休闲 ~50% 静音）与 Azur Games（音频专业度 LTV +10%）；Unity OGG 分层压缩实战（-71%）；微信官方音频文档（双平台完全支持 mp3/aac/wav）。

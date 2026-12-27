# 《千面拼豆》全量生成音频归档总表（含需求出处）

- **归档日期**：2026-12-27
- **现役入库基线**：**38 clips**（35 SFX + 3 BGM，提交 `37e78196c`；主包 base64 `108.5 KB / 120 KB`，估算 PCM `1054.1 KB / 1228.8 KB`，音频分包 `1407.7 KB`）→ 详情见 [audio-events.md](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/design/audio/audio-events.md)
- **储备库全量文件数**：**83 个 `.mp3`**（全量位于 `games/beads/audio/reserve/`，**不打入当前微信小游戏包体**）
  - BGM / Stem / 演示样带：**35 个**（合计 `10.34 MB`）
  - 预留 SFX 候选：**48 个**（16 条 ID × 3 版风格，合计 `456.3 KB`）
- **机读真源**：[MANIFEST.json](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/audio/reserve/MANIFEST.json)
- **规划与口径**：[audio-roadmap-phase2-4.md](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/design/audio/audio-roadmap-phase2-4.md)

> **生成通道**：所有储备 BGM（除确定性合成的 `bgm_fever_rhythm_84bpm.mp3` 外）均由 ElevenLabs Music（`music_v2_5`，60s / 48kbps / 首尾 12ms 淡化）生成；所有储备 SFX 均由 ElevenLabs Sound Effects（`eleven_text_to_sound_v2`，`prompt_influence=0.3`，`mp3_44100_128`）生成。
> **循环接缝提示**：BGM 文件均已做头尾 12ms 防爆音淡化，但**尚未完成人工循环接缝试听**；正式上线前须复验。

---

## 1. 现役基线（已入库 · 38 条）

| 类别 | 数量 | 位置 | 需求出处 |
|---|---:|---|---|
| 现役 SFX | 35 | `games/beads/audio/sfx-raw/` → 烧入 `src/config/audioAssets.ts` | [audio-events.md](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/design/audio/audio-events.md)（最新新增 `sfx_reward_claim` / `sfx_stamp_seal` / `sfx_cat_chirp` 提交 `37e78196c`，来源：2026-12-27 音效 review 补齐项） |
| 现役 BGM | 3 | `games/beads/audio/bgm_menu.mp3` / `bgm_easy.mp3` / `bgm_hard.mp3` | [audio-spec.md](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/design/audio/audio-spec.md)（`WXG-T-1200` 三曲按关卡难度映射） |

---

## 2. 二 / 三 / 四期储备与限定 BGM（27 首独立曲目）

| 期数 / 主题 | 文件 | 版本与风格 | 调式 / BPM | 体积 | Request ID | 需求出处 | 提交 |
|---|---|---|---|---:|---|---|---|
| 二期·禅意模式 | [bgm_zen_rain_v1.mp3](../../audio/reserve/bgm/bgm_zen_rain_v1.mp3) | `v1` 雨窗电钢 | F major / 68 | 352.1 KB | `BtMDaB9vQ3PCq2JeDfM1` | 用户 2026-12-27（二期禅意沉浸）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `1d0de30cd` |
| 二期·禅意模式 | [bgm_zen_rain_v2.mp3](../../audio/reserve/bgm/bgm_zen_rain_v2.mp3) | `v2` 竹林钵音木吉他 | F major / 68 | 352.1 KB | `HwfpVyvtsoFfI7hlXeaw` | 用户 2026-12-27（二期禅意沉浸）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `1d0de30cd` |
| 二期·禅意模式 | [bgm_zen_rain_v3.mp3](../../audio/reserve/bgm/bgm_zen_rain_v3.mp3) | `v3` 午后八音盒水波 | F major / 68 | 352.1 KB | `aYeS86j0qKUtfGOFyqT2` | 用户 2026-12-27（二期禅意沉浸）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `1d0de30cd` |
| 二期·冲刺/限时 | [bgm_fever_glow_v1.mp3](../../audio/reserve/bgm/bgm_fever_glow_v1.mp3) | `v1` 木琴钢片琴轻跳 | G major / 108 | 352.1 KB | `pGFPuz3hOCA80xUVHBOd` | 用户 2026-12-27（方向 C→整局冲刺/限时挑战）；[roadmap §3.1/§3.3](./audio-roadmap-phase2-4.md) | `1d0de30cd`/`29ea8ecbf` |
| 二期·冲刺/限时 | [bgm_fever_glow_v2.mp3](../../audio/reserve/bgm/bgm_fever_glow_v2.mp3) | `v2` 拨弦尤克里里手拍 | G major / 108 | 352.1 KB | `FZeHN9LVDB4Gn15JtcEP` | 用户 2026-12-27（方向 C→整局冲刺/限时挑战）；[roadmap §3.1/§3.3](./audio-roadmap-phase2-4.md) | `1d0de30cd`/`29ea8ecbf` |
| 二期·冲刺/限时 | [bgm_fever_glow_v3.mp3](../../audio/reserve/bgm/bgm_fever_glow_v3.mp3) | `v3` 暖金竖琴八音盒流光 | G major / 108 | 352.1 KB | `PWNDTeXyKrAhl1D9sZMk` | 用户 2026-12-27（方向 C→整局冲刺/限时挑战）；[roadmap §3.1/§3.3](./audio-roadmap-phase2-4.md) | `1d0de30cd`/`29ea8ecbf` |
| 二期·冲刺/限时 | [bgm_fever_glow_v4.mp3](../../audio/reserve/bgm/bgm_fever_glow_v4.mp3) | `v4` 午后咖啡馆轻爵士 | G major / 108 | 352.1 KB | `bLKm05uTXGiZvE5Mix8P` | 用户 2026-12-27（方向 C→整局冲刺/限时挑战）；[roadmap §3.1/§3.3](./audio-roadmap-phase2-4.md) | `1d0de30cd`/`29ea8ecbf` |
| 二期·冲刺/限时 | [bgm_fever_glow_v5.mp3](../../audio/reserve/bgm/bgm_fever_glow_v5.mp3) | `v5` 清透拨奏弦乐八音盒 | G major / 108 | 352.1 KB | `c4GwI1WpOSb0O2H3qWrn` | 用户 2026-12-27（方向 C→整局冲刺/限时挑战）；[roadmap §3.1/§3.3](./audio-roadmap-phase2-4.md) | `1d0de30cd`/`29ea8ecbf` |
| ⚠已弃用(反例) | [bgm_fever_stem_84bpm.mp3](../../audio/reserve/bgm/bgm_fever_stem_84bpm.mp3) | `v1` 单版归档 | G major / 84 | 176.4 KB | `ezh644iCWOhNyDOMRjyD` | 用户 2026-12-27（方向 B v1 叠层探索）；[roadmap §3.3](./audio-roadmap-phase2-4.md) | `d20301d6d` |
| 三期·展厅常驻 | [bgm_gallery_lounge.mp3](../../audio/reserve/bgm/bgm_gallery_lounge.mp3) | `v1` 八音盒与尼龙吉他 | D major / 74 | 352.1 KB | `kjne9wiwq7ThvFcd5lCr` | 用户 2026-12-27（三期展厅常驻+3版备选）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 三期·展厅常驻 | [bgm_gallery_lounge_v2.mp3](../../audio/reserve/bgm/bgm_gallery_lounge_v2.mp3) | `v2` 毛毡钢琴与大提琴 | D major / 72 | 352.1 KB | `SYHjzr31GpIDvNiTOive` | 用户 2026-12-27（三期展厅常驻+3版备选）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 三期·展厅常驻 | [bgm_gallery_lounge_v3.mp3](../../audio/reserve/bgm/bgm_gallery_lounge_v3.mp3) | `v3` 木长笛与竖琴午茶 | D major / 76 | 352.1 KB | `ZLso6sqn3zhayKk5lSrZ` | 用户 2026-12-27（三期展厅常驻+3版备选）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 三期·夜间护耳 | [bgm_night_lamp.mp3](../../audio/reserve/bgm/bgm_night_lamp.mp3) | `v1` 低音马林巴与暖垫 | C major / 66 | 352.1 KB | `0pZalrS7zWtO5Ek8S4bQ` | 用户 2026-12-27（三期夜间氛围+3版备选）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 三期·夜间护耳 | [bgm_night_lamp_v2.mp3](../../audio/reserve/bgm/bgm_night_lamp_v2.mp3) | `v2` 弱音钢琴与萤火钢片琴 | C major / 64 | 352.1 KB | `VVmhz1bN6q1a2hJ4OukM` | 用户 2026-12-27（三期夜间氛围+3版备选）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 三期·夜间护耳 | [bgm_night_lamp_v3.mp3](../../audio/reserve/bgm/bgm_night_lamp_v3.mp3) | `v3` 尼龙吉他与暖风卡林巴 | C major / 68 | 352.1 KB | `OymLjkE2Y6QvotCot5ay` | 用户 2026-12-27（三期夜间氛围+3版备选）；[roadmap §3.1](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·春日限定 | [bgm_limited_spring.mp3](../../audio/reserve/bgm/bgm_limited_spring.mp3) | `v1` 长笛泛音吉他八音盒 | G major / 86 | 352.1 KB | `EZLviEcn7wI0fYVam2YT` | 用户 2026-12-27（四期春日限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·春日限定 | [bgm_limited_spring_v2.mp3](../../audio/reserve/bgm/bgm_limited_spring_v2.mp3) | `v2` 春日钢琴与弦乐拨奏 | G major / 88 | 352.1 KB | `sQMSqY9dLdFGmao3KTOw` | 用户 2026-12-27（四期春日限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·春日限定 | [bgm_limited_spring_v3.mp3](../../audio/reserve/bgm/bgm_limited_spring_v3.mp3) | `v3` 樱风卡林巴与竖琴 | G major / 84 | 352.1 KB | `8Ate9lvsT0f4WVjs0hI2` | 用户 2026-12-27（四期春日限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·盛夏限定 | [bgm_limited_summer.mp3](../../audio/reserve/bgm/bgm_limited_summer.mp3) | `v1` 尤克里里风铃与海浪 | C major / 92 | 352.1 KB | `f6qhCK0RZaFauz10k9MI` | 用户 2026-12-27（四期盛夏限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·盛夏限定 | [bgm_limited_summer_v2.mp3](../../audio/reserve/bgm/bgm_limited_summer_v2.mp3) | `v2` 海风木琴与钟琴轻跳 | C major / 96 | 352.1 KB | `uY5URoCYucVcmdu5NZnD` | 用户 2026-12-27（四期盛夏限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·盛夏限定 | [bgm_limited_summer_v3.mp3](../../audio/reserve/bgm/bgm_limited_summer_v3.mp3) | `v3` 午后电钢与玻璃风铃 | C major / 90 | 352.1 KB | `89dUqQqVm2MLN9f6tdA3` | 用户 2026-12-27（四期盛夏限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·秋日限定 | [bgm_limited_autumn.mp3](../../audio/reserve/bgm/bgm_limited_autumn.mp3) | `v1` 手风琴垫马林巴拨弦 | A major / 78 | 352.1 KB | `6qzOdjOPaoCZSuE0zd5J` | 用户 2026-12-27（四期秋日限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·秋日限定 | [bgm_limited_autumn_v2.mp3](../../audio/reserve/bgm/bgm_limited_autumn_v2.mp3) | `v2` 枫林木吉他与大提琴 | A major / 76 | 352.1 KB | `Utet7YrAQ2qL12wMMCil` | 用户 2026-12-27（四期秋日限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·秋日限定 | [bgm_limited_autumn_v3.mp3](../../audio/reserve/bgm/bgm_limited_autumn_v3.mp3) | `v3` 暖炉电钢轻爵士 | A major / 80 | 352.1 KB | `YFfWI7ND2WNrVjQ3DSOQ` | 用户 2026-12-27（四期秋日限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·冬雪限定 | [bgm_limited_winter.mp3](../../audio/reserve/bgm/bgm_limited_winter.mp3) | `v1` 钢片琴马林巴与雪铃 | D major / 80 | 352.1 KB | `yDoeJ4nn9VtHxcCoXlZb` | 用户 2026-12-27（四期冬雪限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·冬雪限定 | [bgm_limited_winter_v2.mp3](../../audio/reserve/bgm/bgm_limited_winter_v2.mp3) | `v2` 雪夜壁炉竖琴与弦乐 | D major / 78 | 352.1 KB | `bPBOdnteQcBZDppn2141` | 用户 2026-12-27（四期冬雪限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |
| 四期·冬雪限定 | [bgm_limited_winter_v3.mp3](../../audio/reserve/bgm/bgm_limited_winter_v3.mp3) | `v3` 新年暖调钢琴八音盒 | D major / 82 | 352.1 KB | `zuI6nUlhyGAZuYEz4z3z` | 用户 2026-12-27（四期冬雪限定+3版备选）；[roadmap §3.2](./audio-roadmap-phase2-4.md) | `13d2b88a3`/`f0f2d1e40` |

---

## 3. Fever / Combo 局内奖励时段演示样带与纯节奏轨（8 文件）

| 文件 | 方案编号 | 内容说明 | 归档结论 | 需求出处 | 提交 |
|---|---|---|---|---|---|
| [demo_fever_pitchup_easy.mp3](../../audio/reserve/bgm/demo_fever_pitchup_easy.mp3) | 方向 A v1 | 同曲 `bgm_easy` 1.10× 阶跃升速测试 | 暂行/备选（结束切换略突兀） | 用户 2026-12-27 要求验证三方向 Fever 效果 | `d20301d6d` |
| [demo_fever_pitchup_smooth.mp3](../../audio/reserve/bgm/demo_fever_pitchup_smooth.mp3) | 方向 A v2 | 同曲 `bgm_easy` 1.07× 平滑渐变升降 | 暂行/备选（同旋律变调仍偏明显） | 用户 2026-12-27 反馈方向 A 切换突兀后迭代 | `29ea8ecbf` |
| [demo_fever_pause_transition.mp3](../../audio/reserve/bgm/demo_fever_pause_transition.mp3) | 方向 A v3 | 淡出 → 0.45s 停顿 + 起止提示音 → `1.08×` | 已由无提示音版 v4/v5 替代 | 用户 2026-12-27 提出“变音时停顿过渡” | `6908f9fd3` |
| [demo_fever_pause_fade.mp3](../../audio/reserve/bgm/demo_fever_pause_fade.mp3) | 方向 A v4 | 纯 BGM 无提示音：0.45s 渐弱 → 0.45s 停顿 → 0.45s 渐强 | ✅ 归档保留（二期 Combo 实测候选之一） | 用户 2026-12-27 要求去掉中间音效做渐弱渐强版 | `0ec8b3470` |
| [demo_fever_pause_hardcut.mp3](../../audio/reserve/bgm/demo_fever_pause_hardcut.mp3) | 方向 A v5 | 纯 BGM 无提示音：硬切 → 0.45s 停顿 → 硬切（仅 15ms 防爆音） | ✅ 归档保留（二期 Combo 实测候选之二） | 用户 2026-12-27 要求去掉中间音效做突然弱/强版 | `0ec8b3470` |
| [demo_fever_stem_easy.mp3](../../audio/reserve/bgm/demo_fever_stem_easy.mp3) | 方向 B v1 | `bgm_easy` + 84 BPM 独立 AI Stem 叠播 | ⛔ 弃用（反例留档：和声/拍点打架） | 用户 2026-12-27 验证方向 B 叠层方案 | `d20301d6d` |
| [bgm_fever_rhythm_84bpm.mp3](../../audio/reserve/bgm/bgm_fever_rhythm_84bpm.mp3) | 方向 B v2（纯节奏轨） | 确定性合成零音高 84 BPM 3/4 轻木摇沙 + 木响板 | 备用留档（零和声冲突） | 用户 2026-12-27 追问更好的无冲突叠加方案 | `a41594a98` |
| [demo_fever_rhythm_easy.mp3](../../audio/reserve/bgm/demo_fever_rhythm_easy.mp3) | 方向 B v2（混音样带） | `bgm_easy` + 零音高纯节奏叠层 + 起手音 | 备用留档（待实机评估） | 用户 2026-12-27 试听方向 B v2 效果 | `a41594a98` |

---

## 4. 二 / 三 / 四期预留 SFX 候选（16 ID × 3 版 = 48 文件）

> 注：ElevenLabs 接口最短申请时长为 `0.50s`，因此规格上限 `capMs < 500` 的音效均按 `0.50s` 生成，正式入库时由 `gen-sfx.mjs` 按 `capMs` 裁剪归一。所有条目均源自用户 2026-12-27 拍板的《二/三/四期音频规划》及后续“再补 2 个不同风格版本”指令。

| 音效 ID | 触发场景 | 文件 | 版本与风格 | 申请时长 | 体积 | Cost | 需求出处 | 提交 |
|---|---|---|---|---:|---:|---:|---|---|
| `sfx_fever_enter` | 二期·Fever开启 | [sfx_fever_enter.mp3](../../audio/reserve/sfx/sfx_fever_enter.mp3) | `v1` 木风铃与颂钵上行 | 0.65s | 11.1 KB | 6 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_fever_enter` | 二期·Fever开启 | [sfx_fever_enter_v2.mp3](../../audio/reserve/sfx/sfx_fever_enter_v2.mp3) | `v2` 钢片琴与小铜铃 | 0.65s | 11.1 KB | 6 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_fever_enter` | 二期·Fever开启 | [sfx_fever_enter_v3.mp3](../../audio/reserve/sfx/sfx_fever_enter_v3.mp3) | `v3` 马林巴上行与轻摇铃 | 0.65s | 11.1 KB | 6 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_fever_exit` | 二期·Fever结束 | [sfx_fever_exit.mp3](../../audio/reserve/sfx/sfx_fever_exit.mp3) | `v1` 马林巴双音下行 | 0.50s | 8.6 KB | 5 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_fever_exit` | 二期·Fever结束 | [sfx_fever_exit_v2.mp3](../../audio/reserve/sfx/sfx_fever_exit_v2.mp3) | `v2` 温柔八音盒下行 | 0.50s | 8.6 KB | 5 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_fever_exit` | 二期·Fever结束 | [sfx_fever_exit_v3.mp3](../../audio/reserve/sfx/sfx_fever_exit_v3.mp3) | `v3` 柔和木风铃收尾 | 0.50s | 8.6 KB | 5 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_fever_chain` | 二期·Fever连击 | [sfx_fever_chain.mp3](../../audio/reserve/sfx/sfx_fever_chain.mp3) | `v1` 木珠双响轻弹 | 0.50s | 8.6 KB | 5 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_fever_chain` | 二期·Fever连击 | [sfx_fever_chain_v2.mp3](../../audio/reserve/sfx/sfx_fever_chain_v2.mp3) | `v2` 陶瓷珠清脆轻碰 | 0.50s | 8.6 KB | 5 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_fever_chain` | 二期·Fever连击 | [sfx_fever_chain_v3.mp3](../../audio/reserve/sfx/sfx_fever_chain_v3.mp3) | `v3` 小木琴双音节拍 | 0.50s | 8.6 KB | 5 | [Fever提案](../proposals/2026-12-26-phase2-fever-smart-autoselect.md) / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_zen_bead_drop` | 二期·禅意落珠 | [sfx_zen_bead_drop.mp3](../../audio/reserve/sfx/sfx_zen_bead_drop.mp3) | `v1` 胡桃木盘落木珠 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_zen_bead_drop` | 二期·禅意落珠 | [sfx_zen_bead_drop_v2.mp3](../../audio/reserve/sfx/sfx_zen_bead_drop_v2.mp3) | `v2` 亚麻衬盘落陶瓷珠 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_zen_bead_drop` | 二期·禅意落珠 | [sfx_zen_bead_drop_v3.mp3](../../audio/reserve/sfx/sfx_zen_bead_drop_v3.mp3) | `v3` 浅竹盘轻柔落子 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_hint_soft_ping` | 二期·提示环微音 | [sfx_hint_soft_ping.mp3](../../audio/reserve/sfx/sfx_hint_soft_ping.mp3) | `v1` 柔和木铃轻敲 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_hint_soft_ping` | 二期·提示环微音 | [sfx_hint_soft_ping_v2.mp3](../../audio/reserve/sfx/sfx_hint_soft_ping_v2.mp3) | `v2` 温暖竖琴单拨 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_hint_soft_ping` | 二期·提示环微音 | [sfx_hint_soft_ping_v3.mp3](../../audio/reserve/sfx/sfx_hint_soft_ping_v3.mp3) | `v3` 玻璃风铃柔亮轻叮 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_skin_equip` | 二期·装扮穿戴 | [sfx_skin_equip.mp3](../../audio/reserve/sfx/sfx_skin_equip.mp3) | `v1` 亚麻轻刷与木扣 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_skin_equip` | 二期·装扮穿戴 | [sfx_skin_equip_v2.mp3](../../audio/reserve/sfx/sfx_skin_equip_v2.mp3) | `v2` 毛毡轻拍与铜按扣 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_skin_equip` | 二期·装扮穿戴 | [sfx_skin_equip_v3.mp3](../../audio/reserve/sfx/sfx_skin_equip_v3.mp3) | `v3` 木质配件滑入卡扣 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.1](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_poster_snap` | 三期·海报快门 | [sfx_poster_snap.mp3](../../audio/reserve/sfx/sfx_poster_snap.mp3) | `v1` 复古快门与厚卡纸 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_poster_snap` | 三期·海报快门 | [sfx_poster_snap_v2.mp3](../../audio/reserve/sfx/sfx_poster_snap_v2.mp3) | `v2` 拍立得咔嚓吐纸 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_poster_snap` | 三期·海报快门 | [sfx_poster_snap_v3.mp3](../../audio/reserve/sfx/sfx_poster_snap_v3.mp3) | `v3` 轻快快门与木铃 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_share_sent` | 三期·分享发送 | [sfx_share_sent.mp3](../../audio/reserve/sfx/sfx_share_sent.mp3) | `v1` 纸风呼啸与钢片琴 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_share_sent` | 三期·分享发送 | [sfx_share_sent_v2.mp3](../../audio/reserve/sfx/sfx_share_sent_v2.mp3) | `v2` 信封封口与钟琴 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_share_sent` | 三期·分享发送 | [sfx_share_sent_v3.mp3](../../audio/reserve/sfx/sfx_share_sent_v3.mp3) | `v3` 折纸轻风飘送 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_rank_up` | 三期·榜单提升 | [sfx_rank_up.mp3](../../audio/reserve/sfx/sfx_rank_up.mp3) | `v1` 马林巴上行与铃音 | 0.62s | 10.2 KB | 6 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_rank_up` | 三期·榜单提升 | [sfx_rank_up_v2.mp3](../../audio/reserve/sfx/sfx_rank_up_v2.mp3) | `v2` 钟琴竖琴三音号角 | 0.62s | 10.2 KB | 6 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_rank_up` | 三期·榜单提升 | [sfx_rank_up_v3.mp3](../../audio/reserve/sfx/sfx_rank_up_v3.mp3) | `v3` 八音盒欢快登阶 | 0.62s | 10.2 KB | 6 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_streak_milestone` | 三期·连胜里程碑 | [sfx_streak_milestone.mp3](../../audio/reserve/sfx/sfx_streak_milestone.mp3) | `v1` 木匣开扣与八音盒 | 0.52s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_streak_milestone` | 三期·连胜里程碑 | [sfx_streak_milestone_v2.mp3](../../audio/reserve/sfx/sfx_streak_milestone_v2.mp3) | `v2` 丝带拉开与马林巴 | 0.52s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_streak_milestone` | 三期·连胜里程碑 | [sfx_streak_milestone_v3.mp3](../../audio/reserve/sfx/sfx_streak_milestone_v3.mp3) | `v3` 陶瓷罐轻启与钢片琴 | 0.52s | 8.6 KB | 5 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_chest_open` | 三期·开启宝箱 | [sfx_chest_open.mp3](../../audio/reserve/sfx/sfx_chest_open.mp3) | `v1` 木箱锁扣与串珠铃 | 0.70s | 11.9 KB | 7 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_chest_open` | 三期·开启宝箱 | [sfx_chest_open_v2.mp3](../../audio/reserve/sfx/sfx_chest_open_v2.mp3) | `v2` 黄铜锁扣与竖琴 | 0.70s | 11.9 KB | 7 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_chest_open` | 三期·开启宝箱 | [sfx_chest_open_v3.mp3](../../audio/reserve/sfx/sfx_chest_open_v3.mp3) | `v3` 礼盒掀起与木珠滚落 | 0.70s | 11.9 KB | 7 | 用户2026-12-27 / [§2.2](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_season_unlock` | 四期·赛季解锁 | [sfx_season_unlock.mp3](../../audio/reserve/sfx/sfx_season_unlock.mp3) | `v1` 竖琴滑奏与木钟和弦 | 0.75s | 12.3 KB | 8 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_season_unlock` | 四期·赛季解锁 | [sfx_season_unlock_v2.mp3](../../audio/reserve/sfx/sfx_season_unlock_v2.mp3) | `v2` 八音盒序曲与风铃 | 0.75s | 12.3 KB | 8 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_season_unlock` | 四期·赛季解锁 | [sfx_season_unlock_v3.mp3](../../audio/reserve/sfx/sfx_season_unlock_v3.mp3) | `v3` 弦乐拨奏开场和弦 | 0.75s | 12.3 KB | 8 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_event_coin` | 四期·活动代币 | [sfx_event_coin.mp3](../../audio/reserve/sfx/sfx_event_coin.mp3) | `v1` 陶瓷代币清脆轻碰 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_event_coin` | 四期·活动代币 | [sfx_event_coin_v2.mp3](../../audio/reserve/sfx/sfx_event_coin_v2.mp3) | `v2` 光滑木筹码轻叮 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_event_coin` | 四期·活动代币 | [sfx_event_coin_v3.mp3](../../audio/reserve/sfx/sfx_event_coin_v3.mp3) | `v3` 迷你黄铜币双碰 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_gallery_flip` | 四期·展厅翻页 | [sfx_gallery_flip.mp3](../../audio/reserve/sfx/sfx_gallery_flip.mp3) | `v1` 厚手作纸轻翻 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_gallery_flip` | 四期·展厅翻页 | [sfx_gallery_flip_v2.mp3](../../audio/reserve/sfx/sfx_gallery_flip_v2.mp3) | `v2` 棉纸素描本翻页 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_gallery_flip` | 四期·展厅翻页 | [sfx_gallery_flip_v3.mp3](../../audio/reserve/sfx/sfx_gallery_flip_v3.mp3) | `v3` 木质画卡轻滑毛毡 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_frame_shine` | 四期·金框闪光 | [sfx_frame_shine.mp3](../../audio/reserve/sfx/sfx_frame_shine.mp3) | `v1` 暖金风铃扫过 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_frame_shine` | 四期·金框闪光 | [sfx_frame_shine_v2.mp3](../../audio/reserve/sfx/sfx_frame_shine_v2.mp3) | `v2` 钢片琴流光扫音 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_frame_shine` | 四期·金框闪光 | [sfx_frame_shine_v3.mp3](../../audio/reserve/sfx/sfx_frame_shine_v3.mp3) | `v3` 钟琴泛音细腻闪烁 | 0.50s | 8.6 KB | 5 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_firework_soft` | 四期·庆典轻烟花 | [sfx_firework_soft.mp3](../../audio/reserve/sfx/sfx_firework_soft.mp3) | `v1` 柔闷绽放与飘铃 | 0.68s | 11.9 KB | 7 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `24bb98b06` |
| `sfx_firework_soft` | 四期·庆典轻烟花 | [sfx_firework_soft_v2.mp3](../../audio/reserve/sfx/sfx_firework_soft_v2.mp3) | `v2` 彩纸礼花与星光铃 | 0.68s | 11.9 KB | 7 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |
| `sfx_firework_soft` | 四期·庆典轻烟花 | [sfx_firework_soft_v3.mp3](../../audio/reserve/sfx/sfx_firework_soft_v3.mp3) | `v3` 轻柔彩带礼炮与竖琴 | 0.68s | 11.9 KB | 7 | 用户2026-12-27 / [§2.3](./audio-roadmap-phase2-4.md) | `94faa3305` |

---

## 5. 归档完整性与后续入库指引

- **磁盘核对**：
  - `games/beads/audio/reserve/bgm/` 实存 **35** 个 `.mp3`（27 首独立/候选曲目 + 8 个 Fever 演示/纯节奏轨 = 35 文件）。
  - `games/beads/audio/reserve/sfx/` 实存 **48** 个 `.mp3`（16 条 ID × 3 版 = 48 文件）。
- **后续正式入库流程**：
  1. 从每组 `v1/v2/v3` 中人工试听选出定版；
  2. BGM 定版迁入 `games/beads/audio/`（上线前建议按 48kbps 进音频分包）；
  3. SFX 定版迁入 `games/beads/audio/sfx-raw/`，执行 `gen-sfx.mjs --raw-lowpass` 烧入 `audioAssets.ts`（注意主包剩余 `11.5 KB` 预算，必要时清理死音或迁分包）；
  4. 同步更新 `tuning/audio.ts`、`audio-voices.ts`、`audio-events.md` 及闭合集单测（`audio-dispatch.test.ts`、`audio-asmr-assets.test.ts`）。

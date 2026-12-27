# 《千面拼豆》2 / 3 / 4 期音频规划与预留总表

- **日期**：2026-12-27
- **当前基线**：**38 clips**（**35 SFX + 3 BGM**，提交 `37e78196c`）
  - 主包 `audioAssets.ts` base64 实测：**`108.5 KB / 120 KB`**（余量 **`11.5 KB`**）
  - 估算解码 PCM：**`1054.1 KB / 1228.8 KB`**（余量 **`174.7 KB`**）
  - 音频分包 `subpackages/audio/`：**`1407.7 KB`**（3 首 × 469 KB @ 64kbps mono）
- **关联文档**：
  - [audio-events.md](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/design/audio/audio-events.md)（现役 38 条事件真源）
  - [2026-12-26-phase2-fever-smart-autoselect.md](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/design/proposals/2026-12-26-phase2-fever-smart-autoselect.md)（二期 Fever 大招储备）
  - [MANIFEST.json](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/audio/reserve/MANIFEST.json)（预留音频文件清单）
  - [audio-archive-catalog.md](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/design/audio/audio-archive-catalog.md)（83 个储备音频全量归档与需求出处总表）

---

## 1. 预算红线与架构策略

1. **主包 SFX 零溢出策略**：
   - 一期主包 `audioAssets.ts` 只剩 **`11.5 KB`** base64 余量（最多再塞 ~4–5 条短 SFX）。
   - **二期起执行**：
     - 先清理 3–4 条无触发源死音（`sfx_dissolve` / `sfx_panel_in` / `sfx_panel_out`，可腾出 **~9 KB**）；
     - 其余二/三/四期新增 SFX 优先按 **`24kbps mono`** 编码；超过 120KB 预算线时，将低频外围 SFX（展厅/活动/节日/限定）迁移至 `subpackages/audio/sfx/` 分包加载。
2. **BGM 分包策略**：
   - 所有新增储备款/限定款 BGM 一律放 `games/beads/audio/reserve/bgm/` → 上线时迁入 `subpackages/audio/`（**严禁进主包**）。
   - **推荐重压标准**：现有 3 首（64kbps ≈ 469 KB/首）后续统一降为 **48kbps mono ≈ 352 KB/首**（60s），**8 首储备/限定款总增量仅 ~2.8 MB**（微信总包上限 20 MB，当前仅 ~6.5 MB，非常充裕）。
3. **风格锚点（全期统一）**：
   - 治愈、温暖、手作木陶与玻璃/风铃质感，主能量落在 **250–3600 Hz**（兼容手机小喇叭 K-250）；
   - 严禁 8-bit 爆裂、重鼓组、史诗弦乐、悲情小调、尖锐高频与人声。

---

## 2. 二期 / 三期 / 四期 SFX 预留清单（16 条）

> 所有 ID 均为**预留命名**，尚未计入 `AUDIO_CLIP_TOTAL`（避免空占位破坏 A05-24 闭合门）；待对应玩法施工时按「六方原子批」正式入表。

### 2.1 二期（核心体验扩展：Fever 大招 + 禅意沉浸 + 装扮深化）

| 预留 ID | 时长上限 | 触发场景 | 音色描述 / 风格 | 预留文件 |
|---|---:|---|---|---|
| `sfx_fever_enter` | `650ms` | 进入 Fever 奖励时段（自动续豆开启） | 温暖上扬风铃扫弦 + 柔和铜钵共鸣（G 大调） | `reserve/sfx/sfx_fever_enter.mp3` |
| `sfx_fever_exit` | `420ms` | Fever 奖励时段结束回落常规态 | 轻柔下行双音木铃（温柔收束，无失落感） | `reserve/sfx/sfx_fever_exit.mp3` |
| `sfx_fever_chain` | `260ms` | Fever 期间自动续豆快速连击反馈 | 轻脆高弹性木珠连响（可叠 `rate` 升调） | `reserve/sfx/sfx_fever_chain.mp3` |
| `sfx_zen_bead_drop` | `300ms` | 禅意模式专属柔化落珠（替换硬点击） | 极柔和鹅卵石/暖木轻落 + 微小空间混响 | `reserve/sfx/sfx_zen_bead_drop.mp3` |
| `sfx_hint_soft_ping` | `280ms` | 闲置提示环 `#9/#11` 首次浮现时的可选微音 | 轻若耳语的木质单音轻敲（默认极低音量） | `reserve/sfx/sfx_hint_soft_ping.mp3` |
| `sfx_skin_equip` | `240ms` | 装扮馆穿戴/切换珠面或桌垫材质 | 干脆布料摩挲 + 轻木卡扣「咔嗒」 | `reserve/sfx/sfx_skin_equip.mp3` |

### 2.2 三期（社交 / 分享 / 活动留存）

| 预留 ID | 时长上限 | 触发场景 | 音色描述 / 风格 | 预留文件 |
|---|---:|---|---|---|
| `sfx_poster_snap` | `320ms` | G04 分享海报生成/保存瞬间 | 温柔复古快门「咔擦」+ 纸张轻落 | `reserve/sfx/sfx_poster_snap.mp3` |
| `sfx_share_sent` | `380ms` | 分享海报/好友挑战发送成功 | 轻快纸飞机破风 + 暖木单音确认 | `reserve/sfx/sfx_share_sent.mp3` |
| `sfx_rank_up` | `620ms` | 好友榜 / 周榜名次提升 | 清亮三连上行马林巴 + 轻微金铃泛音 | `reserve/sfx/sfx_rank_up.mp3` |
| `sfx_streak_milestone` | `520ms` | 连续签到 7 天 / 连胜里程碑达成 | 温暖木盒打开 + 柔和八音盒短琶音 | `reserve/sfx/sfx_streak_milestone.mp3` |
| `sfx_chest_open` | `700ms` | 开启周宝箱 / 稀有礼盒 | 轻木扣弹开 + 撒落珠玉叮铃渐强 | `reserve/sfx/sfx_chest_open.mp3` |

### 2.3 四期（赛季 / 节日限定皮肤与收藏）

| 预留 ID | 时长上限 | 触发场景 | 音色描述 / 风格 | 预留文件 |
|---|---:|---|---|---|
| `sfx_season_unlock` | `750ms` | 赛季主题关包 / 限定章解锁 | 柔美竖琴上滑 + 温暖木钟长尾 | `reserve/sfx/sfx_season_unlock.mp3` |
| `sfx_event_coin` | `320ms` | 节日限定活动代币拾取 | 清透陶瓷/玉佩轻碰叮当 | `reserve/sfx/sfx_event_coin.mp3` |
| `sfx_gallery_flip` | `200ms` | 展厅翻页 / 切换作品画框 | 细腻厚卡纸翻页沙沙声 | `reserve/sfx/sfx_gallery_flip.mp3` |
| `sfx_frame_shine` | `480ms` | 典藏金框 / 限定作品揭幕闪光 | 温暖晶莹风铃轻扫（无尖锐高频） | `reserve/sfx/sfx_frame_shine.mp3` |
| `sfx_firework_soft` | `680ms` | 新春/周年庆典轻烟花（去爆裂感） | 极柔和闷响升空 + 散落星铃轻响 | `reserve/sfx/sfx_firework_soft.mp3` |

---

## 3. BGM 储备款与限定款规划（8 首，全部分包预留）

### 3.1 常规储备款（4 首 · 补足长线防听腻与模式差异）

| 预留 ID | 定位 / 适用期 | 调式 / BPM / 时长 | 乐器编配与情绪 | 预留文件 |
|---|---|---|---|---|
| `bgm_zen_rain` | **二期 · 禅意模式专属** | F 大调 / ♩=68 / 60s | 柔暖电钢琴 + 极轻微窗外雨声白噪底床，零打击乐 | `reserve/bgm/bgm_zen_rain.mp3` |
| `bgm_fever_glow` | **二期 · 整局「冲刺 / 限时挑战」模式专属**（不用于局内 5–8s 临时切歌） | G 大调 / ♩=104–112 / 60s | 轻快木琴切分 + 钢片琴跳动 + 极轻摇沙节奏（开局即紧凑明快） | `reserve/bgm/bgm_fever_glow_v{1,2,3}.mp3` |
| `bgm_fever_stem_84bpm` | **二期高阶 · 局内 Fever 叠层（Stem）** | G 大调 / ♩=84 / 30s | 与 `bgm_easy`/`bgm_hard` 同速同调的轻摇沙 + 拨弦脉冲叠层（仅 Fever 时淡入） | `reserve/bgm/bgm_fever_stem_84bpm.mp3` |
| `bgm_gallery_lounge` | **三期 · 展厅/装扮馆常驻** | D 大调 / ♩=74 / 60s | 温暖八音盒 + 柔和尼龙吉他分解和弦（午后画廊感） | `reserve/bgm/bgm_gallery_lounge.mp3` |
| `bgm_night_lamp` | **三期 · 夜间/低亮度氛围曲** | C 大调 / ♩=66 / 60s | 暖黄台灯感：低音域马林巴 + 软垫长音（护耳助眠） | `reserve/bgm/bgm_night_lamp.mp3` |

### 3.2 节日 / 季节限定款（4 首 · 活动期热切换与典藏收藏）

| 预留 ID | 限定主题 / 适用期 | 调式 / BPM / 时长 | 乐器编配与情绪 | 预留文件 |
|---|---|---|---|---|
| `bgm_limited_spring` | **四期 · 春日樱花限定** | G 大调 / ♩=86 / 60s | 清新长笛泛音 + 轻盈木吉他 + 八音盒（花瓣微风） | `reserve/bgm/bgm_limited_spring.mp3` |
| `bgm_limited_summer` | **四期 · 盛夏海风限定** | C 大调 / ♩=92 / 60s | 尤克里里轻拨 + 玻璃风铃 + 轻微海浪呼吸底床 | `reserve/bgm/bgm_limited_summer.mp3` |
| `bgm_limited_autumn` | **四期 · 秋日工坊限定** | A 大调 / ♩=78 / 60s | 温暖手风琴柔垫 + 醇厚木马林巴 + 落叶沙沙质感 | `reserve/bgm/bgm_limited_autumn.mp3` |
| `bgm_limited_winter` | **四期 · 冬雪/新春暖炉限定** | D 大调 / ♩=80 / 60s | 晶莹钢片琴 + 暖炉轻木琴 + 轻柔铃铛点缀（喜庆不喧闹） | `reserve/bgm/bgm_limited_winter.mp3` |

### 3.3 局内 5–8s Fever / Combo 奖励时段音频归档结论（2026-12-27 拍板）

1. **方向 A（归档备选 · 待 Combo 实机体验拍板）**：
   - 连续滑音版（`demo_fever_pitchup_easy` / `demo_fever_pitchup_smooth`）因同旋律变调偏明显，不作首选；
   - **暂停分章版双候选均保留**：
     - **渐弱渐强**：`reserve/bgm/demo_fever_pause_fade.mp3`（0.45s 渐弱 → 0.45s 停顿 → 0.45s 渐强切入 `1.08×` / 回落 `1.00×`）；
     - **利落硬切**：`reserve/bgm/demo_fever_pause_hardcut.mp3`（硬切 → 0.45s 停顿 → 硬切，仅 15ms 防爆音）；
     - 到二期开发 Combo / Fever 奖励时段时上机实测定夺，届时可叠加 `sfx_combo_fever` 或五声音阶连击音效。
2. **方向 B（独立 AI Stem 弃用）**：跨曲盲叠易和声/拍点冲突（`demo_fever_stem_easy` 仅作反例留档）；确定性零音高纯节奏叠层 `bgm_fever_rhythm_84bpm.mp3` 留档备用。
3. **方向 C（整局独立模式储备）**：`bgm_fever_glow_v{1,2,3,4,5}.mp3`（5 款不同风格，各 60s / 48kbps / 352.1 KB）全部归档为「**冲刺 / 限时挑战**」等整局模式专属 BGM，不用于局内临时切歌。

> **命名与落位纪律**：
> - 所有预留文件统一放在 `games/beads/audio/reserve/` 下（不进入微信构建包，零体积污染）；
> - 正式上线某期时，按需将对应文件移入 `games/beads/audio/`（BGM）或 `games/beads/audio/sfx-raw/`（SFX），并更新 `tuning/audio.ts`、`audio-voices.ts`、`audio-events.md` 与单测闭合集。

---

## 4. 生成与验收标准（全期通用）

1. **SFX**：优先使用 ElevenLabs Sound Effects API（`eleven_text_to_sound_v2`），经 `gen-sfx.mjs --raw-lowpass --kbps 24` 归一烧入，失败项回退确定性 DSP 配方；必须全过 `S1–S9`（确定性、体积预算、MPEG 帧、K-250 小喇叭、截伤审计）。
2. **BGM**：使用 Stable Audio 2.5（`gen-music.mjs --duration 60 --kbps 48`）或 ElevenLabs Music，生成后必须过 **首尾接缝实听复验**（未验过前不宣称“无缝循环”）；每首控制在 **≤ 480 KB**（48kbps mono 60s ≈ 352 KB）。
3. **计费纪律**：云端 API 批量生成前必须向用户报明条数与估算开销，经确认后执行。

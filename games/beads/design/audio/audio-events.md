# 音频事件表（Audio Event Table）· beads

- 项目：`games/beads`（拼豆填色消除）· 版本 v1.1 · 任务号 WXG-T-083（GAP-05）；§4 判据主体归位（冲突 C1）/ §1 时长列分流（冲突 C3，新增 §1.1）：WXG-T-103（2026-09-15）；WXG-T-1165（2026-12-04）：§1 +`sfx_iron_steam`/`sfx_color_complete` 两行、`sfx_clear` 触发源改 `onIronDing` 独占、计数 20→22、§3.1/§3.2 两新 clip 分档、§4 A05-16/24/25 同步；WXG-T-1171（2026-12-04 · AV-05）：§1 `sfx_dissolve` 随解环器退出播放（行保留）、`sfx_combo_t1/t2/t3` 触发源加「仅 sprint」、`sfx_combo_break` 触发源改「仅冲刺 timeout」、`sfx_panel_in/out` 退出播放（行全保留，K-053），§3.1 `powerup:used` 帧核算随迁；**计数 22 不变**；收口把 §2 行 6–9/15、§3.1 过关帧、§4 A05-07/08/10/18 与 Q-A05-1/3 的旧播放句划线，改与现网一致；**WXG-T-1185**（2026-12-06 · 结束边界音）：§1 +`sfx_timeup` 行（用户拍板 Q1=A 中性下行双音 / Q2=A ≤400ms / Q3=A `level:failed` 全覆盖）、**计数 22→23**、§3.1 P1 档 + 归零帧同帧注、§3.2 限流 0、§4 +A05-28、§5「失败悲情音」否决行**划线留注**（中性边界音 ≠ 悲情音）；ux-spec §5「时间到边界」行（v1.63）同批回写；**WXG-T-1194**（2026-12-07 · 沉静克制定档）：§3.2 `sfx_select` 0.05→**0.08**、`sfx_ui_tap` 新增 **0.08** 限流档（原 0）、触底拍地板 **0.035→0.070** + 单批 **3 拍上限**、五声音阶收窄 8 档温和音域（尾值 `≤1.498`）、`board:selected` 变调 1.12→**1.05**、材质钳位 `[0.75,2.40]`→**1.75**（K-241）、§3.1 补 **BD-51 安全 BGM Ducking** 口径注（audio-spec §2.5 v1.2）；§1/§2 clip 计数 23 零改动；**WXG-T-1201**（2026-12-07 · BGM 三首难度映射）：§1 `bgm_main` 行改场景触发源 + **+`bgm_easy`/`bgm_hard` 两行**、**计数 23→25**（22 SFX + 3 BGM）、BGM 改判注（audio-spec §3.1 rng 轮播→难度映射同批回写）
- 方法论：`my-skills/wxgame-audio-spec/SKILL.md` §2（**框架版**：未定数值一律 `[TODO]`，不产伪数值）
- 配套：`audio-spec.md`（方向/混音/BGM/实现/验证矩阵）；本篇 = 事件表 + 逐事件验收判据
- **权威来源纪律**：每一行都必须追溯到 `ux/ux-spec.md` **§5 动效毫秒表**的一行或 `gdd/systems-index.md` **§4 事件总线**的一个事件。**§5 未列的音效一律不发明**（见 §5 未纳入清单）。
- 时长口径：本篇所有 ms 值**引自 ux-spec §5**（唯一真源），本表不重定义、不改值；冲突以 §5 为准并回写本篇（经主理人）。
- **时长列写法三形式（WXG-T-103 / C3 统一）**：`N` = 规格时长（`[B]` 以 N 为**期望值**比对，容差由探针自定并写进报告）；`≤N` = **上限/窗口**（`[B]` 只断言实测 ≤ N，**不得**把 N 当期望值等值比对）；`[TODO]` = **规格未定**（`[B]` 无期望值可比 ⇒ 该子句记 ⛔，**不判 FAIL**）。7 处非纯数字的逐条分流见 §1.1。
- **`[TODO]` 与工程占位不得互引（WXG-T-103 总口径）**：时长列的 `[TODO]` = 规格未定；`src/config/audio-voices.ts` 的 `durationMs` = **工程占位**（让后端能响），**不构成规格、不得被任何判据回引为期望值**；反向也不得拿占位值把规格「转正」（同 `systems-index §3.12`「音色实现参数不属于 §3」令）。

---

## 0. 前置约定

| 项 | 约定 | 依据 |
|---|---|---|
| clip id 命名 | `sfx_*`（音效）/ `bgm_*`（音乐）；**代码只引用 id，不引用文件名** | `src/config/tuning.ts` L351-357 现状；SKILL §2 规则 |
| 已存在 id（不得改名） | `bgm_main` / `sfx_ui_tap` / `sfx_star` | `tuning.ts` L353/355/357；184 测试绿，改名即破坏 |
| Bus 归属 | 由 id 前缀派生（`bgm_*`=Music；`sfx_ui_*`/`sfx_panel_*`/`sfx_star`/`sfx_ui_tap`=UI；其余 `sfx_*`=SFX） | `audio-spec.md` §2.1；core 无 bus 概念，故以命名空间承载 |
| **「同帧」的可断言定义** | 同一次 `App.tick(frameDt)` 内：玩法事件广播 → 音频请求入 `AudioScheduler._pending` → 帧末 `flush()` 派发到 backend；视觉态在**同 tick** 的 `buildRenderModel()` 中出现 | `compose/app.ts` L143-148（`loop.advance()` 后才 `audio.flush()`）；`fixedDt = 1/60`（`core/loop/game-loop.ts` L51）⇒ 1 帧 = 16.67 ms |
| 状态列语义 | `待做` / `已做` / `已验收`（SKILL §6：判据挂状态列，不另立体系；本篇 §4 的判据逐条以事件 ID 为键，即该列的展开） | SKILL §6 |
| 判据道次标记 | `[N]` Node vitest 今天可断言 / `[B]` 待 Web Audio 后端（harness 可听） / `[C]` Cocos 构建产物可验 / `[R]` 待真机（开发者工具+AppID） / `[P]` 阶段 6 Playtest 人耳 | `audio-spec.md` §5 |

---

## 1. 事件表（覆盖 ux-spec §5 全部 17 行）

> **✅ §5 行数变更（WXG-T-128，2026-09-16 裁定；2026-09-17 WXG-T-152 已原子落码）**：ux-spec §5 新增两行——「**结算彩带**」（音效列 = **无**，纯装饰 ⇒ 不产 clip，归本篇 §5 未纳入清单）与「**不可填格轻压**」（音效 = 极轻闷「哒」，用户裁定新增第 20 个 clip `sfx_denied`，**已入 §1 表行并计数**）。当时登记的原子批六项（本表行 + `systems-index §3.12` 19→20 + changelog v1.26 + `tuning.ts` + `audio-voices.ts` + `SPEC_CLIPS` + §3.2 限流）已同批落地（判据 A05-24 为活测试，拆开单独提交会当场红），闭环详见 §5「WXG-T-128 预约项」Q-A05-5。

> §5 实为 **17 行**（任务单口径「13 类」为归并计数：连击三档合一、面板入/出合一、续时两态合一）。本篇按**逐行**对齐，不做归并，避免漏项。

| ID | 触发源事件（systems-index §4） | §5 行 | 时长 (ms) | 音效描述（§5 原文，不自创） | 对齐的视觉通道（同帧） | 状态 |
|---|---|---|---|---|---|---|
| `sfx_place` | `bead:placed` | 珠子落座 | 120 | 落座"嗒"（软） | `vfx_fill_pop` scale 1.06→1.0 | 待做 |
| `sfx_select` | `tray:selected` / `board:selected` | 托盘选中 | 100 | 轻"啵"（**[WXG-T-1188] board 侧已抬起组内换锚不重播**：`board:selected.reanchor=true` ⇒ 零发声，整组只发一次） | 上移 4px + 投影加深 + 圆点 | 待做 |
| `sfx_tray_land` | `FeedbackFx.trayLandBeat`（`FLIGHT_KIND_BOARD_TO_TRAY` 触底；1–2 颗末珠 1 拍 / ≥3 颗首+末最多 2 拍 · **[WXG-T-1290 · v2.25 · Q4=A]**，与落子五声音阶游标 / 触底声画同拍 / `groupLanding` 硬隔离） | 取回入槽（v2.25 新增） | 140 | 温润木豆落进胡桃木分格盒「咔嗒-哒」（L2 轻木档随珠面材质微调制） | 盘→托直线飞行落槽（「取回入槽」行） | **已做**（WXG-T-1290） |
| `sfx_reject` | `bead:rejected` | 放错拒绝 | 200 | 低"咚"（≤2 次/秒） | `vfx_wrong_shake` ±3px ×2 + danger 描边闪 2 次 | 待做 |
| `sfx_dissolve` | ~~`powerup:used`~~ **零现役触发源**（[WXG-T-1171 · AV-05] 解环器退出播放，clip 保留不删，K-053；历史：随 v1.22 道具反转零玩法路径，烫熨段 `sfx_dissolve@0.65` 借道已随 WXG-T-1165 撤除） | 消除（道具） | 200 | 溶解"沙" | `vfx_clear_dissolve` scale→0.6 淡出 | 待做 |
| `sfx_powerup` | `powerup:used`（**[WXG-T-1290 · v2.25 · Q3=A] 通用兜底/未知类型位保留**，K-053：三道具现按 `powerupClipForType` 分流到专属音，本 clip 退为兜底工具位不删） | 道具生效 | 400 | 魔法"叮" | 无类型退回全屏轻扫光 | 待做 |
| `sfx_powerup_iron` | `powerup:used`（`type='windowRestore'` · **[WXG-T-1290 · v2.25 · Q3=A]**） | 道具生效（熨贴片） | 480 | 暖铜轻压理顺「嚓—嗡」+ 末音轻「叮」（G 大调） | 6×6 暖铜压框热波 + 蒸汽微粒 | **已做**（WXG-T-1290） |
| `sfx_powerup_sieve` | `powerup:used`（`type='randomRestore'` · **[WXG-T-1290 · v2.25 · Q3=A]**） | 道具生效（抖豆筛） | 450 | 竹圆筛轻摇撒豆灵动「沙沙-嗒嗒」 | 点名珠微晃 + 高拱跳落 + 微星屑 | **已做**（WXG-T-1290） |
| `sfx_powerup_brush` | `powerup:used`（`type='trayRestore'` · **[WXG-T-1290 · v2.25 · Q3=A]**） | 道具生效（扫豆刷） | 420 | 细密麦茬毛刷顺滑拂过木盘「唰—叮」 | 托盘→盘面暖金流线弧 + 随行微粒 | **已做**（WXG-T-1290） |
| `sfx_combo_t1` | `combo:up`（`tier=1`，×2；~~仅 sprint~~ **[WXG-T-1286 · v2.24]** 全模式派发：普通关柔和增益 ×0.65（`AUDIO_NORMAL_COMBO_VOL_T1`），冲刺零改动；[WXG-T-1171] 硬静音口径退役为历史） | 连击 ×2（Lv1） | 200 | 上行双音 | 珠面星光粒子 3–5 枚 | 待做 |
| `sfx_combo_t2` | `combo:up`（`tier=2`，×3；~~仅 sprint~~ **[WXG-T-1286 · v2.24]** 全模式派发：普通关柔和增益 ×0.72（`AUDIO_NORMAL_COMBO_VOL_T2`），冲刺零改动） | 连击 ×3（Lv2） | 150 | 三连上行音 | 全屏 scale 1.00→1.015→1.00 伪震屏 | 待做 |
| `sfx_combo_t3` | `combo:up`（`tier=3`，×5；~~仅 sprint~~ **[WXG-T-1286 · v2.24]** 全模式派发：普通关柔和增益 ×0.78（`AUDIO_NORMAL_COMBO_VOL_T3`），`+3` 里程碑（`streak > COMBO_STREAK_TIERS[2]` = 7）叠 `rate = 1.06`（`AUDIO_NORMAL_COMBO_MILESTONE_RATE`），冲刺零改动） | 连击 ×5（Lv3） | 350 | 和弦爆发 | 边缘径向光 + 珠面波浪 | 待做 |
| `sfx_combo_fever` | `combo:up`（`tier=4` 匠心入微 Fever 首达及后续 +5 拍里程碑，普通关，包 D1 `WXG-T-1291` 接线） | 心流巅峰 Fever（v2.26 新增） | 750 | 暖木马林巴急速上行 + 亮金钢片琴/风铃绽放（G 大调，v3 实声 725ms） | 熔金宽匾 + 3 层光晕 + 盘缘流光 | **资产就绪**（WXG-T-1293 v3） |
| `sfx_time_bonus` | `timer:bonus`（清色奖秒 & 高连击加秒通用飞钟命中闹钟帧，包 D1 `WXG-T-1291` 接线） | 飞钟加时到账（v2.26 新增） | 420 | 清亮上行双音钢片琴「叮-叮」（D5→G5，v3 实声 365ms） | `+Xs` 弧飞至闹钟触发胶囊弹跳 | **资产就绪**（WXG-T-1293 v3） |
| `sfx_new_best` | 结算面板揭晓刷新本关最高分瞬间（`clearIsNewBest=true`，包 D1 `WXG-T-1291` 接线） | 结算新纪录盖印（v2.26 新增） | 1100 | 扎实木印章盖定 + 四音铝板琴/马林巴凯旋和弦（G 大调，v3 实声 1050ms） | 结算朱砂金星「新纪录」徽章落印 | **资产就绪**（WXG-T-1293 v3） |
| `sfx_powerup_hourglass` | 2A 期「定格沙漏」道具启动帧（`WXG-T-1356` 接线） | 定格沙漏启动（v2.35 新增） | 450 | 温润玻璃轻翻 + 细腻落沙 + 静谧空灵短铃（忌尖锐高频与科幻嗡鸣；实声 440ms） | 沙漏翻转 + 细沙流光 | **资产就绪**（WXG-T-1355） |
| `sfx_hourglass_thaw` | 2A 期定格沙漏解冻前 2s 温柔提醒帧（`WXG-T-1356` 接线） | 定格沙漏解冻提醒（v2.35 新增） | 260 | 清脆短促双轻叮（G5→D6 错峰 90ms；确定性 DSP 配方回退，烧入 299ms；解码 250–2000Hz 97.1% / >2.5kHz 0.4% / rms −17.6 dBFS） | 沙漏解冻倒计时提示 | **资产就绪**（WXG-T-1355） |
| `sfx_apprentice_rankup` | 学徒晋升 / 毕业出师结算确认帧（`WXG-T-1351` 接线） | 学徒晋升确认（v2.35 新增） | 550 | 暖木风铃小和弦（G 大调；实声 451ms） | 晋升徽章 / 出师确认演出 | **资产就绪**（WXG-T-1355） |
| `sfx_reward_claim` | 7 日签到领奖 / 备料单领奖与周宝箱 / 商店买肤与解锁珠面（`meta-action-coordinator.ts` · `WXG-T-1446`） | 外围领奖/解锁（v2.38 新增） | 420 | 温暖清脆木铃金币叮铃（G 大调；实声 640ms / 2.8KB b64） | 领奖/解锁按钮反馈与徽章刷新 | **已做**（WXG-T-1446） |
| `sfx_stamp_seal` | 展厅手艺印章页签揭示未读印章 / L09 首次开启（`meta-action-coordinator.ts` · `WXG-T-1446`） | 展厅火漆盖章（v2.38 新增） | 360 | 沉稳暖木火漆盖章「咚-咔」（实声 520ms / 2.4KB b64） | 手艺印章揭示与 L09 过渡泡 | **已做**（WXG-T-1446） |
| `sfx_cat_chirp` | 主菜单摸小猫「咪豆」（`cat-pet` · `WXG-T-1446`） | 小猫气泡提示（v2.38 新增） | 260 | 软萌轻巧短气声「喵-呼噜」（实声 383ms / 1.8KB b64） | 咪豆互动反馈与提示气泡 | **已做**（WXG-T-1446） |
| `sfx_combo_break` | `combo:break`（~~`reason` 两值同一音~~ [WXG-T-1171] **仅冲刺 `timeout`**；`wrong` 任意模式静默，普通关 `timeout` 静默维持 WXG-T-1166） | 连击断连 | 150 | 下行单音 | 倍率角标灰缩消失 | 待做 |
| `sfx_urgent_beat` | `timer:urgent`（**首拍**）+ `timer:tick` 且 `remaining ≤ TIMER_URGENT_T`（**后续每拍**） | 倒计时告急 | ≤1000 | 心跳节拍（同周期）；[WXG-T-1183] 双层 = 低频 lub-dub + 高频敲击层（330/300Hz，小喇叭可闻） | danger 色 + 1000ms α 脉冲循环 | 待做 |
| `sfx_timeup` | `level:failed`（game-over onEnter = `tick.expired` 归零边沿；冲刺终局同边沿 `levelId='sprint'`，**Q3=A 全覆盖零分支**，用户 2026-12-06 拍板） | 时间到边界（v1.63 新增） | 400 | 中性「时间到」下行三音（马林巴三击 C6 1046.5→E♭5 622.25→C5 523.25 错峰 ~95ms + 末音下坠弯 −4% = 12-06 听检二轮返修；K-250 主能量 ≥250Hz 保小喇叭可闻；**中性边界音 ≠ 悲情音**，见 §5 划线注） | 失败面板入场既有态（`timeout-panel-spec.md`，不新造动效） | **已做**（WXG-T-1185） |
| `sfx_tray_full` | `tray:full` | 满槽告警 | ≤500 | 轻提示音 1 次 | 托盘描边呼吸 500ms 循环 | 待做 |
| `sfx_stage` | `sprint:stage` | stage 切换（冲刺） | 500 | 换场"唰" | 旧图波浪淡出 → 新图波浪淡入 | 待做 |
| `sfx_clear` | `FeedbackFx.onIronDing`（烫熨段 2 终 1050ms / D1 400ms / 快进落点**独占**；原 `level:cleared` 0ms 抢跑映射已随 WXG-T-1165 撤除，事件广播零改动） | 过关庆祝 | 800 | 胜利琶音（揭纸「叮！」泛音叠 + F 大调钟琴琶音） | 烫熨段 3 轻抬定型 + 星屑（`IRON_STAGE3_*`，WXG-T-1164 3 段式） | 待做 |
| `sfx_iron_steam` | `FeedbackFx.onIronSteam`（烫熨段 2 热烫起帧 300ms，**原速独占**；原借 `sfx_dissolve@0.65` 已随 WXG-T-1165 撤除） | 过关庆祝（段 2） | 750 | 助烫纸热烫「嘶——」（45ms 软起音 + 带通粉噪 900→2600→1400Hz 扫频 + 120ms 丝绒淡出） | 助烫纸扫光锋线 45° 推进（`IRON_STAGE2_*`） | **已做**（WXG-T-1165） |
| `sfx_color_complete` | `FeedbackFx.colorCueClimax`（单色齐备引爆帧 = 末珠触底同帧；原复用 `sfx_combo_t3` 已随 WXG-T-1165 撤除） | 单色齐备提示 | 400 | Fmaj9 温暖和弦（F5/A5/C6/G6 马林巴分解 ~38ms 错峰） | 同色波扫光 + 齐备珠簇闪光（`COLOR_WAVE_*`） | **已做**（WXG-T-1165） |
| `sfx_star` | 结算面板逐星入场（`clear-panel.starsShown` 递增帧）；通关画面逐关入场（`finish-panel.rowsShown`） | 结算星入场 | 150 | 每星"叮"上行 | 逐颗 scale 0→1.2→1 弹跳 | **已做**（接线在 `beads-game.ts` L1236/L1248） |
| `sfx_panel_in` | ~~面板入（PAUSED / LEVEL_CLEAR / GAME_OVER / FINISH 入场的动效首帧）~~ **退出播放**（[WXG-T-1171 · AV-05] 含结算面板自然开门与快进开门；clip 保留不删，K-053） | 面板入 | 200 | 抽屉音 | scale 0.9→1.0 | 待做 |
| `sfx_panel_out` | ~~面板出（恢复 / 下一关 / 重试 的出场动效首帧）~~ **退出播放**（[WXG-T-1171 · AV-05]；clip 保留不删） | 面板出 | 150 | 抽屉音 | 淡出 | 待做 |
| `sfx_revive_ok` | 续时成功回 PLAYING（`onRewarded` → `remaining += REVIVE_BONUS_SEC` 帧） | 续时成功 | ≤400 | 轻「叮」 | 面板出 + 胶囊数字跳到 N | 待做 |
| `sfx_reject`（**复用**） | 续时未看完（中途关 / 失败 / 未看完，零加时） | 续时未看完 | 200 | 低「咚」（≤2 次/秒） | 面板不动；主钮轻抖 1 次 | 待做 |
| `sfx_denied` | 裁决旁路：落子 `verdict = ignored` 且 `reason ∈ {occupied, locked}` 帧（**零总线事件**，判例 = `sfx_star` 以面板入场帧为触发源；void/越界不触发） | 不可填格轻压（WXG-T-128 新增） | 120 | 极轻闷「哒」 | 格 scale 1.00→0.96@40ms→1.00@120ms（D1 退化 1px 静态环） | **已做**（WXG-T-152 原子批） |
| `sfx_ui_tap` | 面板按钮点击（现状 7 处调用） | —（**§5 无独立行**） | `[TODO]` | 轻点音（现状注释自称「抽屉音」） | 按钮态视觉 | **已做**（但 §5 归位待裁，见 §5 未纳入 Q-A05-1） |
| `bgm_main` | **主菜单/关卡地图**（shell init 首屏落菜单 / `showMenu` / 0 心落菜单）/ `settings.bgmMuted` 解除静音（`loop: true`）——[WXG-T-1201] 起 BOOT 默认曲为 `bgm_easy`（首屏落菜单即切本曲） | —（BGM 不属 §5） | 60.000 | 曲1 菜单主题曲（C 糖果节拍 ♩=96；文件 `subpackages/audio/bgm_menu.mp3`，porch 退役） | — | **已做**（[WXG-T-1201] `game-settings.switchBgm` 场景调度；幂等不跳针 A05-22） |
| `bgm_easy` | **PLAYING tier 0–1**（普通/每日装配 `_setupLevel` 按 `bgmClipForTier`）/ 禅意局 / BOOT 默认垫底 | —（BGM 不属 §5） | 60.000 | 曲2 简单/中等关（A 手作工坊 ♩=84 3/4；文件 `subpackages/audio/bgm_easy.mp3`） | — | **已做**（[WXG-T-1201] 同批） |
| `bgm_hard` | **PLAYING tier 2–3 + boss 关**（`_setupLevel` `isBossLevelId` 强制）/ 冲刺（`_setupSprintRun`） | —（BGM 不属 §5） | 60.000 | 曲3 难/超难关（凝神推进 ♩=84；文件 `subpackages/audio/bgm_hard.mp3`） | — | **已做**（[WXG-T-1201] 同批） |

**计数**：**38** 个 clip id（**35 SFX** + **3 BGM**）＝ 已存在 3（`bgm_main`/`sfx_ui_tap`/`sfx_star`）+ 新增 16 + `sfx_denied`（v1.26 / WXG-T-152）+ `sfx_iron_steam` + `sfx_color_complete`（v2.11 / WXG-T-1165）+ `sfx_timeup`（v2.14 / WXG-T-1185）+ `bgm_easy` + `bgm_hard`（v2.20 / WXG-T-1201）+ `sfx_tray_land` + `sfx_powerup_iron` + `sfx_powerup_sieve` + `sfx_powerup_brush`（v2.25 / WXG-T-1290）+ `sfx_combo_fever` + `sfx_time_bonus` + `sfx_new_best`（v2.26 / WXG-T-1293 · 2.8d-0B 六方原子批 29→32）+ `sfx_powerup_hourglass` + `sfx_hourglass_thaw` + `sfx_apprentice_rankup`（**v2.35 / WXG-T-1355 · 六方原子批 32→35**）+ `sfx_reward_claim` + `sfx_stamp_seal` + `sfx_cat_chirp`（**v2.38 / WXG-T-1446 · 35→38**）。
> **[WXG-T-1201 · BGM 改判注]** 三首 BGM 的**触发源从「BOOT 一键长驻」改为场景调度**：`game-settings.switchBgm` = 唯一写入口（停旧+放新，同 clip 幂等零作用），场景 → 曲映射真源 = `tuning/audio.ts::bgmClipForTier`（冻结）+ shell 菜单三切点；audio-spec §3.1「三首随机 40.000s」已同批改判为「难度映射 60.000s」（K-053：原文划线保留不删）。
`powerup:used` 一行~~触发**两条** clip（`sfx_powerup` + `sfx_dissolve`，同帧分层）~~ [WXG-T-1171 · AV-05] 起只触发 `sfx_powerup`（`sfx_dissolve` 退出播放）；「续时未看完」复用 `sfx_reject`（§5 两行音效描述逐字相同：低「咚」、≤2 次/秒）⇒ 事件行数 17 ↔ clip 数 18（SFX）非 1:1，对账见 §2。

### 1.1 时长列分流表（WXG-T-103 / 冲突 C3：原 7 处非纯数字逐条裁定）

> **分流规则**：**甲** = 可凭既有真源定值，真源**只认三处**（`systems-index §3.12` 的 `AUDIO_*`、`ux-spec §5` 对应行、`audio-spec §4.3` 已有的明确建议值）；**乙** = 必须等真人/真机道次 ⇒ 保持 `[TODO]` 但写明解除条件与工程占位值。**本轮零新增数值**：甲类 5 项是把 §5 原值换成本表三形式写法（含把「周期/窗口/红线」从「发声时长」里剥出来），乙类 2 项维持挂起。

| clip | 甲/乙 | 时长列 | §5 原文写法 | 依据锚点 / 口径 / 解除条件 / 占位值 |
|---|---|---|---|---|
| `sfx_urgent_beat` | **甲** | `≤1000` | `1000/循环` | 1000 = **心跳周期**（§3.12 `AUDIO_URGENT_BEAT_PERIOD` = 1.0 s = `TIMER_TICK`；§5 行 10 同值）。⚠️ 形式 = 上限窗口：单拍发声短于 1000 ms 是**正确形态**，周期由 A05-11 `[N]` 断言；不得按「实测 = 1000」判 FAIL。包络数值仍属 §4.3 / `audio-spec §8` T3 `[TODO]`。**[WXG-T-1183] 实测注**：真机小喇叭辐射下限 ~180–250Hz（K-250）⇒ 原纯低频配方小喇叭不可闻，已改双层混音（低频 lub-dub 98/82Hz 降增益 0.35/0.28 + 高频敲击层 330/300Hz partials [1,2] 增益 0.22/0.18，lowpass 380→1200），235ms 时长不变 |
| `sfx_tray_full` | **甲** | `≤500` | `500/循环（音只 1 次，视觉循环）` | 500 = §5 行 11 的**描边呼吸周期**，本表按 §4.3 原列口径「500 ms 视觉周期内 1 次」引用为**发声窗口上限**（未造新数）。「音只 1 次」= **派发次数**，判据 A05-14 `[N]`，不写在时长列。占位 500 ms（`audio-voices.ts`，仅工程）。⚠️ **若主理人裁「提示音应有独立发声时长」⇒ 本行降乙**（§5 与 §3 均无该值，我不造） |
| `sfx_stage` | **甲** | `500` | `250+250` | = §5 行 12 两段原值的**算术和**（非发明）。出/入各 250 ms 的**分段对齐**判据 = A05-15 `[B]` |
| `sfx_star` | **甲** | `150` | `150×3` | 150 = §5 行 14 单颗时长；`×3` 是**派发次数**（3★ 局恰 3 次），判据 A05-17 `[N]`，不并入时长列 |
| `sfx_revive_ok` | **甲** | `≤400` | `150 出 + ≤400 反馈红线` | 400 = §5 表头统一红线「反馈 ≤400ms（庆祝/结算除外）」在该行的显式复述，A05-19 同值。原文「150」指**视觉面板出场**时长（= §5「面板入/出 200 / 150」行 ⇒ 归 `sfx_panel_out`），不是本 clip 时长 ⇒ 已剥离，避免两 clip 抢同一数值。占位 250 ms（仅工程，与 ≤400 相容） |
| `sfx_ui_tap` | **乙** | `[TODO]` | —（§5 无行） | **解除条件** = §5 Q-A05-1 经主理人裁决 + `ux-spec §5` 增「面板按钮点击」行（UX 域，**我不改**）⇒ 取该行值。**不依赖 `[B]/[R]` 实测**（缺口在规格不在听感）。占位 **40 ms**（`audio-voices.ts`，工程占位不得回引）。同步项 `audio-spec.md` §8 T4 |
| `bgm_main` | **乙** | `[TODO]` | —（BGM 不属 §5） | **解除条件** = 唯一的循环类挂起项：A05-21 `[B]`（无缝循环）+ A05-22 `[B]+[R]`（幂等、回前台不跳针）跑完，并按 `audio-spec.md` §3.2 硬要求**试听循环点**后定档。§4.3/§3.2 的「30–60 s」是**设计约束区间不是期望值**，探针不得拿它比对。占位 **8000 ms**（`audio-voices.ts` `BGM_LOOP_MS`，其注释自陈 `[TODO]`）。同步项 T2 |

**未分流项对账**：其余 13 行时长列本就是纯数字（120/100/200/200/400/200/150/350/150/800/200/150/200，含 `sfx_reject` 复用行），逐条与 §5 对过无差异 ⇒ 不动；形式全部为 `N`（期望值）。

---

## 2. 覆盖对账（双向闭合，零发明 / 零遗漏）

### 2.1 §5 → clip（正向：无遗漏）

| §5 行号 | 行名 | clip | 备注 |
|---|---|---|---|
| 1 | 珠子落座 | `sfx_place` | 1:1 |
| 2 | 托盘选中 | `sfx_select` | 1:1 |
| 3 | 放错拒绝 | `sfx_reject` | 1:1；限流 ≥0.5s（§3.2） |
| 4 | 消除（道具） | `sfx_dissolve` | 与行 5 同源同帧分层（[WXG-T-1171] 起 `powerup:used` 只播行 5，本 clip 零现役触发源） |
| 5 | 道具生效 | `sfx_powerup` | 与行 4 同源同帧分层 |
| 6/7/8 | 连击 ×2/×3/×5 | `sfx_combo_t1/t2/t3` | ~~按 `combo:up.tier` 三档分流~~ **[WXG-T-1286 · v2.24]** 全模式按 tier 分流：普通关柔和增益 0.65/0.72/0.78（Lv3 `+3` 里程碑 `@1.06×`）、冲刺原样；`tier=0` 仍零发声（[WXG-T-1171] 普通关零 clip 口径退役为历史） |
| 9 | 连击断连 | `sfx_combo_break` | ~~`reason` 两值不区分音色（§5 只一行）~~ [WXG-T-1171] `wrong` 任意模式静默；普通关 `timeout` 静默；仅冲刺 `timeout` 播下行单音 |
| 10 | 倒计时告急 | `sfx_urgent_beat` | 心跳周期 = `TIMER_TICK`(1.0s) = §5 脉冲 1000ms，**同周期同相** |
| 11 | 满槽告警 | `sfx_tray_full` | 音 1 次 / 视觉 500ms 循环（§5 原文即如此，非我拆分） |
| 12 | stage 切换 | `sfx_stage` | 250+250 双段（出+入） |
| 13 | 过关庆祝 | `sfx_clear` | 1:1 |
| 14 | 结算星入场 | `sfx_star` | 已实现，逐颗 150ms |
| 15 | 面板入 / 出 | `sfx_panel_in` + `sfx_panel_out` | ~~一行两态 ⇒ 两 clip（200 / 150 时长不同，单 clip 无法承载）~~ [WXG-T-1171] 两 clip 保留不删，**退出播放** |
| 16 | 续时成功 | `sfx_revive_ok` | 1:1 |
| 17 | 续时未看完 | `sfx_reject`（复用） | §5 描述与行 3 逐字相同 |
| — | **结算彩带**（WXG-T-128 新增） | **无 clip** | §5 音效列即写「无」（纯装饰、不属关键反馈 ⇒ 双通道红线不适用；判例 = BD-16 无效落点轻提示）⇒ **有意不做**，归 §5 未纳入清单 |
| — | **不可填格轻压**（WXG-T-128 新增） | `sfx_denied` | 用户裁定第 20 个 clip；**已原子落码（WXG-T-152，2026-09-17）**：§1 表行 + §3.12 19→20 + `tuning.ts` + `audio-voices.ts` + `SPEC_CLIPS` 同批（A05-24 活测试）⇒ §5 预约项 Q-A05-5 闭环 |
| — | **时间到边界**（ux-spec v1.63 新增，WXG-T-1185） | `sfx_timeup` | 用户 2026-12-06 拍板（Q1=A/Q2=A/Q3=A）；§5 行已同批回写 ⇒ 不违「§5 未列不发明」；五方原子批（判例 = Q-A05-5） |

> **状态列更正（2026-09-23 夜，浏览器实测后）**：本条先前写「19 条 SFX **素材版**已经用户于浏览器 harness 逐条试听判为效果可以 ⇒ 推进为 `已验收`」——**该表述不成立，现予更正**。
> 实测证据：harness console 出现 `[audio] decodeAudioData promise 失败 ⇒ 回退合成`，后端 `_assetBuffers.size = 0`
> ⇒ 游戏内当时播放的仍是 **notes 合成音**，素材版从未在游戏内响过。用户原话「`temp/sfx-clips/` 那 19 条效果可以」
> 判的是**离线样带文件**（`[B]` 道次成立，但对象是文件不是游戏内通路）。
> 根因与修复：`base64Bytes()` 用 `subarray` 返回**超额分配 buffer 的视图**，而 `decodeAudioData` 按 spec 收 **ArrayBuffer**
> （尾部垃圾 ⇒ "Unable to decode"）；已改 `slice` 精确拷贝 + 递 `.buffer`，并把失败原因打进入口日志。
> 修复后实测：`_assetBuffers` = **Map(19)**、零 `[audio]` 告警。
> ⇒ 因此本表状态列口径修正为：**样带文件 `已验收`（离线试听，音色可用）；游戏内素材版 = `已做`，重听待用户确认**（音色与相对响度两格均未取证）。

**结论：17/17 行全覆盖，零遗漏。** `[WXG-T-128]` §5 新增两行已逐条归位（一行有意不做、一行已随 WXG-T-152 原子落码）；`[WXG-T-1165]` 两新 clip 挂 §5「过关庆祝（段 2）」与「单色齐备提示」行 ⇒ **仍零遗漏、零发明**；本表 clip 计数 = **27**（`sfx_iron_steam`/`sfx_color_complete` 已随 §3.12 TOTAL / `tuning.ts` / voice 表 / `audioAssets.ts` / A05-24 同批转正，五方一致闭合；`sfx_timeup` 随 WXG-T-1185 同批转正，ux-spec §5「时间到边界」行 v1.63 = 权威源；**[WXG-T-1290 · v2.25] 新增 4 条手作采样 `sfx_tray_land`/`sfx_powerup_iron`/`sfx_powerup_sieve`/`sfx_powerup_brush` 已随 §3.12 六方原子批 25→29 同批转正，挂 ux-spec §5「取回入槽」与「道具生效」行（零发明）**）。

### 2.2 clip → §5（反向：无发明）

27 个 clip 中，26 个可指向 §5 的某一行（`sfx_iron_steam`/`sfx_color_complete` 挂「过关庆祝（段 2）」与「单色齐备提示」行，WXG-T-1165；`sfx_timeup` 挂「时间到边界」行，WXG-T-1185；**[WXG-T-1290 · v2.25] `sfx_tray_land` 挂「取回入槽」行、`sfx_powerup_iron`/`sieve`/`brush` 挂「道具生效」行**）；**例外 = `sfx_ui_tap`**（已落码、§5 无对应行）与 `bgm_main`（BGM 不属 §5 管辖，归 `audio-spec.md` §3）。
⇒ `sfx_ui_tap` 登记为**实现先行、规格待归位**（不是我发明的新音效，是既有代码事实），处置见 §5 Q-A05-1。
**本表未新增任何 §5 之外的玩法音效**：明确否决了「告急进入独立 sting」「失败悲情音」「供料入槽音（`tray:spawned`）」「过关逐列分层音」「UI 口播/人声」「冲刺 BGM 换曲」**六条候选**——§5 无行（或超出 §5 单条描述），一律不做（逐条理由见 §5）。

---

## 3. 混音属性表（优先级 / 抢占 / 限流）

### 3.1 优先级与可抢占性

> 事实前提：`AudioScheduler.flush()` 按 `_pending` **入队序**取前 `maxPerFrame`（默认 **6**）个**不同** clip id 派发，同帧同 id 去重（`core/audio/audio.ts` L105-117）。core **无 priority 字段** ⇒ 现阶段「优先级」= **入队序 + 限流**，真正的抢占需框架扩展（`audio-spec.md` §6.2 需求单第 5 项）。

| 档 | clip | 可被抢占 | 理由 |
|---|---|---|---|
| **P0**（缺了体验崩 / 双通道红线） | `sfx_reject`、`sfx_urgent_beat`、`sfx_clear`、`bgm_main` | **否** | 拒绝=唯一否定反馈通道；告急=时间压力唯一听觉通道；过关=「修复完成爽感」支柱顶点；BGM 长驻非瞬时占用 |
| **P1**（核心手感） | `sfx_place`、`sfx_combo_t1/t2/t3`、`sfx_powerup`、`sfx_dissolve`、`sfx_revive_ok`、`sfx_iron_steam`、`sfx_color_complete`（WXG-T-1165）、`sfx_timeup`（WXG-T-1185） | 仅被 P0 挤占 | 落座=「解压」支柱主载体；连击三档=冲刺节奏骨架；热烫「嘶——」=过关仪式感听觉主轴（同帧有扫光视觉，双通道成立）；单色齐备和弦=归位正反馈顶点；**时间到边界音 = 归零时刻唯一听觉标记**（视觉通道 = 失败面板入场既有态，双通道成立；非 P0——缺一帧不损可玩性，面板与触觉 `warning` 仍在） |
| **P2**（打磨，可让步） | `sfx_select`、`sfx_star`、`sfx_panel_in/out`、`sfx_ui_tap`、`sfx_tray_full`、`sfx_stage`、`sfx_combo_break` | **是** | 均有独立视觉通道，缺一帧不损可玩性 |

**同帧最坏情形核算**（据 §1 触发源穷举）：`powerup:used` 帧 = `sfx_ui_tap`+`sfx_powerup` = 2（[WXG-T-1171 · AV-05] `sfx_dissolve` 退出播放，原三条并存口径作废）；冲刺 stage 完成帧 = `sfx_stage`+`sfx_clear`+`sfx_place`+`sfx_combo_t*` = 4；过关帧 = ~~`sfx_clear`+`sfx_panel_in`+`sfx_star` = 3~~ `sfx_clear`+`sfx_star` = 2（[WXG-T-1171] `sfx_panel_in` 退出播放）；告急期落座帧 = `sfx_urgent_beat`+`sfx_place`+`sfx_select`+`sfx_combo_t1` = 4；**归零帧（[WXG-T-1185] 注）** = `sfx_urgent_beat`（心跳末拍，若恰在归零 tick）+ `sfx_timeup` = **2 ≤6**（不同 id 不去重；听检若判糊走 spec §8 回退案 = 归零帧抑制末拍，另裁不预设）。**均 ≤6** ⇒ MVP 不依赖抢占即可无损；`maxPerFrame=6` 作为**回归护栏**冻结（拟增常量，见 `audio-spec.md` §7.2）。

> **[WXG-T-1194 · v2.17] BD-51 安全 BGM Ducking**（正本 `audio-spec.md` §2.5 v1.2）：`bus ≠ music` 且 `voice.durationMs ≥ 300ms` 的派发声（reject/urgent_beat/timeup/clear/color_complete/iron_steam 等提醒与仪式音）会把活跃 music 循环**静态压低至 0.70×**（hold ≤600ms、4 步 ×100ms 恢复至 1.0，零 AudioParam 自动化；`stop(bgm)`/`stopAll()`/`suspend()` 即复位）。纯后端声学压低：不占本节帧派发预算、不改上方核算与 `maxPerFrame=6` 护栏。

### 3.2 限流（`AudioPlayOptions.minInterval`，单位 s）

> ⚠️ **现状缺陷（必须修）**：`beads-game.ts` L1484 的 `_sfx()` 对**所有** clip 统一传 `minInterval: 0.05`。0.05s ⇒ 理论 20 次/秒，**违反** `systems-index §3.8`「错误反馈 ≤2 次/秒」与 §5「低咚 ≤2 次/秒」。限流必须**按 clip 分档**，不能一刀切。

| clip | `minInterval` | 依据 |
|---|---|---|
| `sfx_reject` | **0.5** | §3.8 + §5「≤2 次/秒」硬性红线（换算 1/2 Hz） |
| `sfx_denied` | **0.25** | = 视觉侧同格重启门 `DENIED_PRESS_RESTART_GATE_MS`（250 ms）/1000 换算，**不新造数值**（Q-A05-5 ⑥ / assets-spec §1.6.7） |
| `sfx_urgent_beat` | **0.9** | 周期 = `TIMER_TICK` 1.0s，留 0.1s 余量吸收 fixedStep 累加抖动，防偶发双拍 |
| `sfx_tray_full` | **1.0** | 事件本身间隔 ≥ `SPAWN_INTERVAL` 下界 2.0s（§3.4），1.0s 仅作防御 |
| `sfx_place` | **0.05**（单发/解环路径沿用） | 高频短音需保留连打手感；防糊靠**音色短促 + 同帧去重**而非拉长限流（`audio-spec.md` §2.4）。**[WXG-T-1147 · TODO-FLOW-02] 注**：组批量落子改走**触底拍**专用地板 `AUDIO_PLACE_BEAT_MIN_INTERVAL=0.035`（§3.12 同批新增；声绑每颗珠真实触底时刻 = `groupLandOffsetMs+perBead`，playbackRate 映射五声音阶，计划 §3.4）；单发/解环路径仍走本行 0.05 档。`board:selected` 取盘珠选 = 同 clip 的 **1.12x 变调**（不新造 clip，零新增资源）。**[WXG-T-1166 · TODO-AV-03] 注**：批内五声音阶扩至 **8 档**（尾值 `≤ 2.245`）并收口为只读调参表 `NORMAL_AUDIO_CADENCE`（`tuning/audio.ts`，字段全部派生自冻结镜像，K-174）；批起始基准封顶 `AUDIO_PLACE_SCALE_BASE_MAX=4`（留顶部 3 档给批内爬升）、断窗改**阶梯静默回落**（每越 1 个 2.5s 窗降 1 档）；`< 200ms` 并发连批经 `beginPlaceBatch()` + 批游标双槽独立顺延互不串批。听觉闪烁红线常量 `AUDIO_HEARABLE_FLASH_HZ=3`（镜像 §3.12）已由 `tests/audio-cadence.test.ts` **全周期机验**（告急/拒绝/满槽/BGM 起音密度 + 35ms 抽稀 + `maxPerFrame=6`，补 review-2026-10-27 L70/L113「未机验」缺口）。**[WXG-T-1167 · TODO-AV-04] 注**：本行两 clip 增加**珠面材质微调制**（真源 `config/bead-material-feedback.ts` 纯数据表，键 = 现役 `beadStyle`，池外回落 `facet-4` 恒等）——`place.rateMul`/`select.rateMul` 叠乘 playbackRate 并硬钳 `[0.75, 2.40]`（jelly 顶档 2.245×1.06=2.3797 不越界），`volumeMul` 经 `GameSettings.sfx` 透传框架 `AudioPlayOptions.volume` 并钳 `[0.5, 1.0]`；批量触底拍触觉改按材质 `hapticBeatStride` + `lastBeatHaptic` 驱动（`facet-4` stride=2 逐字等价现网；`pearl` 末拍 `medium`；WeChat 短震安全子集 `light|medium|null`，⛔ 禁入会退化 `vibrateLong` 的 kind）。限流数值本身零改动；其余 clip 零调制。机验 = `tests/bead-material-feedback.test.ts` + `tests/effects-dispatch.test.ts`。**[WXG-T-1194 · v2.17 追平注（历史注保留，K-053）]**：① 触底拍地板 **0.035 → 0.070 s**（用户拍板 Q2-A）+ 新增单批上限 `AUDIO_PLACE_BATCH_MAX_BEATS=3`（非末拍 70ms 地板 ∨ 已发 ≥2 抽稀跳过、末拍强制放行；整批总拍数恒 ∈ [2,3]、首末拍必响且音阶严格递增、末拍 `minInterval=0` 卡末珠触底帧；被抽稀拍不推进音阶游标）；② 五声音阶收窄 8 档温和音域 `[1.0…1.498]`（`AUDIO_PLACE_SCALE_BASE_MAX=4` 不变）+ 高音等响度微减益 `placeVolumeForRate(rate)`（`(1,1.5]` 线性降至 0.82、越界钳位、非法回 1.0）经 `placeBeat` 音量透传；③ `board:selected` 变调 **1.12 → 1.05**（`AUDIO_BOARD_SELECT_RATE`）；④ 材质钳位 `[0.75, 2.40]` → **`MATERIAL_PLACE_RATE_MAX = 1.75`**（jelly 顶档 1.498×1.06=1.58788 ≤ 1.75，K-241）。机验 = `tests/audio-cadence.test.ts` + `tests/flow-audit-regressions.test.ts` + `tests/bead-material-feedback.test.ts` 同批对齐。**[WXG-T-1286 · v2.24 追平注（用户拍板 Q2=A；上行 v2.17 数值按旧值/历史标注保留，K-053）]**：① 触底拍地板 **0.070 → 0.060 s** 且改**自适应**（小批 `<4` = 3 拍/60ms、中批 `4..8` = 4 拍/48ms、大批 `≥9` = 5 拍/42ms，总上限 `AUDIO_PLACE_BATCH_MAX_BEATS = 5`；`placeCadenceForBatch(batchSize)` 预分配深冻结对象零分配，落地面 `feedback-fx.ts::_fireFlightBeatAt`/`stepLandings`；大批末拍叠 `AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL = 1.12` 经 `applyMaterialVolume` 钳 `[0.5, 1.0]`）；② 五声音阶拓宽 8 档至 **`[1.0 … 1.682]`**（`AUDIO_PLACE_SCALE_BASE_MAX=4` 不变）+ 减益改 `placeVolumeForRate(rate)`（`(1,1.682]` 线性降至 **0.94**、越界钳位、非法回 1.0，-18%/-0.82 口径退役为历史）；③ 材质钳位上限 **`MATERIAL_PLACE_RATE_MAX = 1.85`**（jelly 顶档 1.682×1.06=1.78292 ≤ 1.85，K-241）；④ `sfx_place` 基准 gain **SFX×0.80 → ×0.92**（0.386，仍 < L4 0.420）。机验 = `tests/audio-cadence.test.ts`（v2.24 口径）+ `tests/combo-audio-sync.test.ts`（新增，Scenario 4） |
| `sfx_tray_land` | **0.04** | **[WXG-T-1290 · v2.25 · Q4=A]** 盘→托触槽 1–2 拍抽稀地板（= `AUDIO_TRAY_LAND_MIN_INTERVAL`，正本 `tuning/audio.ts` 写入 `SFX_MIN_INTERVAL[AUDIO_CLIP_TRAY_LAND]`）；与 `_fireTrayLandBeat` 首末双响逻辑双保险（≥3 颗首珠后仅当距首拍 ≥40ms 才放末拍；`reduceMotion` 同帧齐落自动去重为恰 1 声）。三道具专属音（`sfx_powerup_iron/sieve/brush`）为 `powerup:used` 一次性事件 ⇒ 限流 **0**（由状态机天然单次触发，判例 = iron_steam 行） |
| `sfx_select` | **0.08**（[WXG-T-1194] v1.2：0.05 → 0.08） | 温和克制：连选去重窗放宽（0.08s 窗内连选只发 1 声），正本 `AUDIO_SELECT_MIN_INTERVAL`（`tuning/audio.ts` 写入 `SFX_MIN_INTERVAL[AUDIO_CLIP_SELECT]`）；`AUDIO_SFX_MIN_INTERVAL = 0.05` 冻结值保留给单发 `sfx_place` 不动 |
| `sfx_ui_tap` | **0.08**（[WXG-T-1194] 新增档，原 0 无限流） | 原状 `sfx_ui_tap` 无 `minInterval`（0）⇒ 界面连点机关枪风险；0.08s 窗内连点去重只发 1 声。正本 `AUDIO_UI_TAP_MIN_INTERVAL`（`tuning/audio.ts` 写入 `SFX_MIN_INTERVAL[AUDIO_CLIP_UI_TAP]`）。机验 = `tests/audio-dispatch.test.ts`（0.08s 限流腿） |
| `sfx_iron_steam` / `sfx_color_complete` | **0**（不限流） | WXG-T-1165 一次性事件音：分别由烫熨段 2 起帧 / 单色齐备引爆帧的状态机单次触发天然防连打（`FeedbackFx` 段界旗 / 齐备门） |
| `sfx_timeup` | **0**（不限流） | WXG-T-1185 一次性事件音：`level:failed` = game-over onEnter 状态机单次触发天然防连打（判例 = iron_steam 行）；续时后再归零 = 第二次 `level:failed` ⇒ **应再发一次**（天然单次语义，A05-28 覆盖两局两发） |
| 其余（一次性事件音） | **0**（不限流） | 由状态机天然单次触发（过关/结算/面板/续时/stage） |

---

## 4. 逐事件可执行验收判据（供 WXG-T-084 引用）

> 判据以事件 ID 为键（SKILL §6：不另立体系）。道次标记见 §0。**所有 `[N]` 判据今天即可写进 vitest**（用 `NullAudioBackend.played` + `helpers.advance(1/60)`）；`[B]/[R]/[P]` 判据在后端/工具落地前**不得记为已验收**（防假绿，AGENTS §7）。
> **时长子句解释口径（WXG-T-103 / C3）**：判据中的时长数值一律取 §1 该 clip 的时长列**并按其形式判定**——`N` = 期望值（等值比对含容差）、`≤N` = 上限（只断言 ≤）、`[TODO]` = 无期望值 ⇒ 记 ⛔ 不判 FAIL；**禁止**用 `audio-voices.ts` 的占位 `durationMs` 充当期望值。
> **A05-09 拆分（WXG-T-103 / C1）**：原 A05-09 把「伪震屏 scale 1.015」挂在 `sfx_combo_t3` 名下，而 §1 行 7、`ux-spec §5`「连击 ×3（Lv2）」行与 `systems-index §3.10`「伪震屏……连击 Lv2（×3）特效」三处一致表明**伪震屏属 Lv2（tier=2）**（`view/combo-vfx.ts` SPECS：tier=2→`pseudoShake`，tier=3→`burst`）⇒ 该子句按现文不可判定。现把**主体改到 tier=2**（A05-09），t3 的时长·同帧半边**另立 A05-09b**（编号不重排，QA 台账追加一行即可，覆盖不缩水）。

| # | 事件 ID | 判据（可执行） | 道次 |
|---|---|---|---|
| A05-01 | `sfx_place` | **[WXG-T-1147 改判 → WXG-T-1149/1154 对齐飞行时序]** 广播 `bead:placed` 的落子帧**零发声**（落子飞行/组落座队列在臂 ⇒ 批量抑制门；取回 `BOARD_TO_TRAY` 飞行**不参与**本门，取回全程零 `sfx_place`）；推进到该颗**飞行真实触底时刻**（`FLIGHT_TRAY_TO_BOARD_MS` 140–170ms + 批内错峰 ≤`FLIGHT_TRAY_TO_BOARD_SPREAD_MS` 80ms ⇒ ≤250ms 窗）后 `flush()` 新增且**仅新增** `sfx_place`；同批非末珠间隔 <35ms 的拍抽稀不发声、末珠拍强制放行；解环器/单发路径（无队列）仍保持原「同帧入队帧末派发」口径不变 | `[N]` |
| A05-02 | `sfx_place` | 端到端延迟 ≤1 帧（16.67 ms）：从事件广播到 `backend.play()` 之间不跨越第二次 `flush()` | `[N]` |
| A05-03 | `sfx_place` | 实际发声时长 ≤120 ms（§5）；软起音、无 click 爆音 | `[B]`+`[P]` |
| A05-04 | `sfx_select` | `tray:selected` 帧内入队 `sfx_select`，时长 ≤100 ms；同帧托盘珠呈上移 4px 态 | `[N]`（入队/同帧）·`[B]`（时长） |
| A05-05 | `sfx_reject` | `bead:rejected` 帧内入队；**连续 10 次拒绝注入（间隔 0.1s）后 `played` 中 `sfx_reject` 计数 ≤ 该窗口秒数 ×2**（≤2 次/秒红线） | `[N]` |
| A05-06 | `sfx_reject` | `minInterval === 0.5`（限流表 §3.2），非全局 0.05 | `[N]` |
| A05-07 | `sfx_dissolve` + `sfx_powerup` | ~~一次 `powerup:used` ⇒ 同帧**两条**均入队且均派发（同帧分层不被去重吞掉：两者 id 不同）；`affectedSlots` 为空时**零发声**（powerups §4「无效果反馈＝零噪声」）~~ **[WXG-T-1171 · AV-05 改判]** `affectedCells` 非空 ⇒ 只入队并派发 `sfx_powerup`（`sfx_dissolve` 退出播放，clip 保留不删）；`affectedCells` 缺失或空 ⇒ **零发声** | `[N]` |
| A05-08 | `sfx_combo_t1/t2/t3` | ~~`combo:up.tier` = 1/2/3 分别且仅派发 `t1/t2/t3`（三档不串音）；`tier=0`/未升档帧**零发声**~~ **[WXG-T-1171 · AV-05 改判]**（**[WXG-T-1286 · v2.24 再反转，Q2=A 拍板，[WXG-T-1171] 口径退役为历史**）普通关 tier 1/2/3 恢复派发 `t1/t2/t3` 但带柔和增益 `{ volume: 0.65/0.72/0.78 }`（Lv3 `+3` 里程碑叠 `rate: 1.06`）；冲刺模式 tier 1/2/3 仍分别且仅派发 `t1/t2/t3` 零改动；任意模式 `tier=0` **零发声** | `[N]` |
| A05-09 | `sfx_combo_t2`（`combo:up.tier=2`，×3） | 时长 = 150 ms（§1 形式 `N`）；且与**伪震屏**同帧起始——同一 `tick(1/60)` 内派发 `sfx_combo_t2`，且该 tick 的 render model `comboVfxKind === 'pseudoShake'` 且 `comboVfxProgress` 处起始侧（`tier=1`/`tier=3` 帧必须为 `particles`/`burst`，不得串档）。**主体归属真源**：§3.10「伪震屏：连击 Lv2（×3）特效，150ms」+ §5 行 7。**诚实边界**：`game/state.ts:172` 自陈「Lv2 整屏 scale 需全局变换通道，当前渲染管线没有」⇒ 本判据只断言 **kind 与同帧**，`scale 1.00→1.015→1.00` 的**画面呈现**另归 `[C]`/`[B]` 视觉取证（属 GAP-04 渲染缺口，不在本条判 FAIL） | `[N]`（同帧·kind）·`[B]`（时长） |
| A05-09b | `sfx_combo_t3`（`combo:up.tier=3`，×5） | 时长 = 350 ms（§1 形式 `N`）；且与**同档视觉**（边缘径向光 + 珠面波浪，§5 行 8 ⇒ `comboVfxKind === 'burst'`）同帧起始。**本条 = 拆分前 A05-09 的 t3 时长半边换了正确视觉主体**，伪震屏不再挂本条 | `[N]`（同帧·kind）·`[B]`（时长） |
| A05-10 | `sfx_combo_break` | **[WXG-T-1166 · TODO-AV-03]** 普通模式 `reason='timeout'` 在派发层**静默**（零 `sfx_combo_break`、零 `heavy` 震动；总线 `combo:break` 事件照常广播，`place-combo.test.ts` 契约零改动）。~~普通模式 `reason='wrong'` 与冲刺模式两种 `reason` 均照常派发同一 clip 各 1 次；`reason='wrong'` 时**同帧另有** `sfx_reject`（两者并存不互斥，红线优先）~~ **[WXG-T-1171 · AV-05 改判]** `reason='wrong'` 任意模式零 `sfx_combo_break`，同帧仍有 `sfx_reject`，`heavy` 震动照常（含普通关 wrong）；冲刺 `reason='timeout'` 仍派发 `sfx_combo_break` | `[N]` |
| A05-11 | `sfx_urgent_beat` | `remaining` 下穿 `TIMER_URGENT_T` 的那一帧派发**首拍**（由 `timer:urgent` 边沿驱动）；其后**每个** `timer:tick`（`remaining ≤ TIMER_URGENT_T`）各派发 1 拍，相邻两拍间隔 = 1.0 ±0.05 s ⇒ 与 1000ms α 脉冲同周期同相 | `[N]` |
| A05-12 | `sfx_urgent_beat` | 解除条件：`remaining` 回到阈值以上（stage 加时 / 续时）后**停止**心跳；PAUSED 期间零拍（计时冻结 ⇒ 无 tick） | `[N]` |
| A05-13 | `sfx_urgent_beat` | 听觉闪烁红线：拍频 ≤3 Hz（实为 1 Hz），与 §3.8 视觉闪烁红线同源同界 | `[N]`（周期断言）·`[P]`（主观不致疲劳） |
| A05-14 | `sfx_tray_full` | 每次 `tray:full` 派发 1 次（**不循环**）；托盘描边呼吸视觉独立按 500ms 循环，两者互不驱动 | `[N]` |
| A05-15 | `sfx_stage` | `sprint:stage` 帧内派发；250+250 双段结构（出段+入段）与旧图淡出/新图淡入分段对齐 | `[N]`（派发）·`[B]`（双段） |
| A05-16 | `sfx_clear` | **[WXG-T-1165 去重改判]** `level:cleared` 帧**零发声零震动**（`hapticKindFor('level:cleared') === undefined`，0ms 抢跑映射已撤）；`sfx_clear` + `haptic('success')` 由 `FeedbackFx.onIronDing`（烫熨段 2 终 1050ms / D1 400ms / 快进落点）**独占各恰 1 次**；时长 ≤800 ms；与段 3 轻抬定型同段起始（逐列弹跳旧契约已随 WXG-T-1164 退役） | `[N]`+`[B]` |
| A05-17 | `sfx_star` | 结算面板每颗新入场星各派发 1 次（3★ 局恰 3 次，不重播）；通关画面每关行入场各 1 次 | `[N]`（现状已可测） |
| A05-18 | `sfx_panel_in`/`sfx_panel_out` | ~~面板入场动效首帧派发 `in`（≤200 ms）、出场首帧派发 `out`（≤150 ms）；四个面板态（PAUSED/LEVEL_CLEAR/GAME_OVER/FINISH）均覆盖；遮罩拦截点击（面板外）**零发声**~~ **[WXG-T-1171 · AV-05 改判]** 暂停 / 失败 / 通关画面 / 结算面板（自然开门与快进开门）以及从这些面板回到 playing，均**零** `sfx_panel_in` / `sfx_panel_out`（clip 保留不删）；遮罩拦截点击仍零发声 | `[N]` |
| A05-19 | `sfx_revive_ok` | `onRewarded` 使 `remaining += REVIVE_BONUS_SEC` 的帧内派发；反馈总时长 ≤400 ms 红线；**未看完/中途关 ⇒ 零 `sfx_revive_ok`**（零加时零奖励音） | `[N]` |
| A05-20 | `sfx_reject`（续时未看完） | 未看完路径派发 `sfx_reject` 且受同一 0.5s 限流（连点主钮不产生 >2 次/秒） | `[N]` |
| A05-21 | `bgm_main` | BOOT 完成即入队 `{loop:true}` 恰 1 次；`bgmMuted=true` ⇒ `stop('bgm_main')` 且此后零重入队；`false` ⇒ 重新入队（现状已断言，`pause-settings.test.ts` L286-318） | `[N]`（已绿）·`[B]`（无缝循环） |
| A05-22 | `bgm_main` | **幂等**：重复 `play('bgm_main',{loop:true})` 不得重启播放位置（backend 契约，需后端实现） | `[B]`+`[R]` |
| A05-23 | 全表·静音可玩 | `sfxMuted=true` ⇒ 任意玩法事件注入后 `pendingCount === 0`（`_sfx()` 门控）；`bgmMuted=true` 且 `sfxMuted=false` ⇒ SFX 照常、BGM 静默（双通道独立，S9 §8-4 已绿）；**两开关全关时游戏全流程可通关**（8 关 + 冲刺 + 续时路径零阻塞） | `[N]` |
| A05-24 | 全表·清单闭合 | `tuning.ts` 导出的音频 clip 常量集合 **==** 本表 §1 的 35 个 id（双向：无孤儿常量、无未登记 id 被代码引用；**[WXG-T-1293 · v2.26] 起含 `sfx_combo_fever`/`sfx_time_bonus`/`sfx_new_best`**，**[WXG-T-1355 · v2.35] 起含 `sfx_powerup_hourglass`/`sfx_hourglass_thaw`/`sfx_apprentice_rankup`**，并由 `audio-asmr-assets.test.ts` 加验 `audioAssets.ts` 32 个 `sfx_*` 键 ≡ 表内 SFX 集）⇒ 新增音效应先改本表 | `[N]` |
| A05-25 | 全表·包体（v1.52 二改） | **v1.51 反转**（原断言「音频文件数 = 0 / 0 KB」随采样改判作废）：新断言 = ① **SFX 侧仍零文件**（合成路线不变）② BGM 文件数 ≤ **3**、总大小 ≤ **1536 KB**（3 × 40 s × 96 kbps mono ≈ 1.44 MB）③ 产物总主包 ≤ `systems-index §3.9` 内部目标（现 4096 KB）④ 格式限 **mp3 / m4a / wav**（iOS 微信不支持 ogg）。<br>**v1.52 二改**：目标态改为「**SFX 亦素材文件**」——SFX 侧实测 base64 合计 **60.5 KB**（19 条，进主包 JS 源码）；⚠ **消费者未接入前运行时仍是合成**，现**已接线**（方案 A：`AudioVoice.asset` + `SynthAudioBackend` 在 unlock 期 `decodeAudioData`，失败回退合成）⇒ 本条改为：主包 JS 内含 base64 资产（路径 `games/beads/src/config/audioAssets.ts`；历史口径 60.5 KB / 19 条 = jsfxr 旧管线旧值，已于 WXG-T-1165 换代）——**现值 = 119.7 KB / 22 条**（确定性物理建模 DSP，96 kbps mono 44.1 kHz，估算解码 PCM 1055.7 KB ≤ 1.2 MB，守卫 `AUDIO_SFX_BASE64_BUDGET_KB = 120` / `AUDIO_SFX_PCM_BUDGET_BYTES = 1_258_291` 住 `tuning/audio.ts`；WXG-T-1185 +`sfx_timeup` 6.9 KB，**余量仅 0.3 KB ⇒ 后续音频批先查此数**，越线走 spec §8 回退案 = 降 targetMs 或 64kbps 单条重渲，⛔ 抬预算常量），`cocos/build/*` 内**独立音频文件数仍为 0**（数据在 JS 里，不是文件）；weapp 真机解码能力 `[R]` 待验，验收前不得声称"素材已可闻"| `[C]` |
| A05-26 | 全表·听感 | 连打 8 颗珠（间隔 200 ms）不糊、不炸、无机关枪感；`sfx_place` 被主观评为「软/治愈」而非「硬/街机」（「解压」支柱人耳判据） | `[P]` |
| A05-27 | 全表·真机 | 微信 iOS 首次手势后出声、退后台→回前台 BGM 恢复、`InnerAudioContext`/`WebAudioContext` 无泄漏（长玩 10 分钟内存平稳） | `[R]` |
| A05-28 | `sfx_timeup` | **[WXG-T-1185]** `level:failed` 注入帧 `played` **恰含 1 次** `sfx_timeup`（普通关归零 + 冲刺终局 `levelId='sprint'` 同边沿均覆盖，Q3=A）；`level:cleared` / 续时成功（`onRewarded`）/ 暂停帧**零误发**；续时后再归零 = 第二次 `level:failed` ⇒ **再发 1 次**（两局两发，天然单次语义非限流）；`sfxMuted=true` ⇒ 该帧零入队（A05-23 门控照常）；心跳 A05-11/12 原例逐字绿（零回归） | `[N]` |

---

## 5. 未纳入清单（有意不做 + 待裁项）

**有意不做（§5 无行 ⇒ 不发明；如需必须先回写 ux-spec §5，经文策渊/主理人）**

| 候选 | 否决理由 |
|---|---|
| 告急「进入」独立 sting | §5 只有心跳一行；进入时刻已由首拍承担（A05-11） |
| ~~失败（时间到）悲情音~~ | ~~§5 无行；且 concept 支柱 1「反馈即时但不激烈」+ D7 无惩罚 ⇒ 失败面板**不加**否定性音乐~~ **[WXG-T-1185 划线注，K-053]** 本条否决的是**否定性/悲情音乐化**（哀伤长尾、低频阴郁、惩罚感）——**该否决逐字仍成立**；用户 2026-12-06 拍板另立的是**中性边界音**（`sfx_timeup` = 短促「时间到」下行双音、无悲情长尾、不违支柱 1/D7），ux-spec §5 已增「时间到边界」行（v1.63）⇒ 权威来源已具备，判据 A05-28。**⛔ 后续批次不得把本注误读为推翻本否决** |
| 供料入槽音（`tray:spawned`） | §5 无行；且 2–6s 一次的自动事件加音会制造噪声底（powerups §4「零噪声原则」同源） |
| 过关庆祝逐列分层音（跟随 20ms/列） | §5 只给「胜利琶音 800ms」单条；逐列 13 音同帧会撞 `maxPerFrame=6` 并糊（防糊纪律 `audio-spec.md` §2.4） |
| UI 口播 / 人声 | 0 文字教学不等于要口播；本作**永不触发** `game-ui-voice-pack`（`audio-spec.md` §6.3） |
| 冲刺 BGM 换曲 / tempo 提升 | §3 BGM 单曲裁决（`audio-spec.md` §3.1）；换曲需第二首 = 破包体预算 |

**待裁项（回传主理人，本篇不擅自定）**

| # | 问题 | 我的推荐 |
|---|---|---|
| Q-A05-1 | `sfx_ui_tap`（已落码，7 处按钮调用）在 §5 **无对应行**；~~而 §5「面板入/出＝抽屉音」现状**无接线**（代码注释自称 `sfx_ui_tap` 即抽屉音，属语义错位）~~ | **推荐**：~~`sfx_panel_in/out` 按 §5 新增挂面板入/出；~~ [WXG-T-1171] 面板抽屉音已退出播放，**不得**按本旧推荐把 `sfx_panel_in/out` 接回去。`sfx_ui_tap` 保留为「面板按钮通用轻点音」（§5 增行仍待裁） |
| Q-A05-2 | 「续时未看完」复用 `sfx_reject` 是否可接受（两行 §5 描述逐字相同，但语义场景不同） | **推荐复用**：省 1 个 clip、省预算、听觉语义一致（温和否定）；若 Playtest 反馈「续时失败像放错珠」造成误解，再拆独立 clip（走 §6 变更） |
| Q-A05-3 | `reason='wrong'` 断连时 `sfx_reject` + `sfx_combo_break` 同帧并存是否糊 | ~~**推荐先并存**（双通道红线优先，不擅自抑制 §5 明列的音效）；`[B]`/`[P]` 听感验证若判定糊，回退方案 = 抑制 `sfx_combo_break`（需回写本篇 + 经主理人）~~ **[WXG-T-1171 已采回退]** `wrong` 任意模式不再播 `sfx_combo_break`，同帧只留 `sfx_reject`；冲刺 `timeout` 的下行单音保留。不得按划线句把断连音加回去 |
| Q-A05-4 | 满槽告警「轻提示音 1 次」的「1 次」口径：每次 `tray:full` 各 1 次（本篇采纳） vs 整个满槽持续期只 1 次 | **推荐每次各 1 次**（事件天然 ≥2s 间隔，不构成噪声）；若 UX 本意是「持续期 1 次」，需 ux-spec §5 补注（不是我改） |

**WXG-T-128 预约项（用户已裁定 2026-09-16；Q-A05-5 已随 WXG-T-152 原子批闭环 2026-09-17）**

| # | 项 | 裁定与解除条件 |
|---|---|---|
| Q-A05-5 | **`sfx_denied`（不可填格轻压）= 第 20 个 clip** | **✅ 已解除（WXG-T-152，2026-09-17）**：下列六项解除条件已照单同批落地（①表行 ②§3.12 19→20 + changelog v1.26 ③tuning ④voices 音色配方 ⑤SPEC_CLIPS ⑥§3.2 限流 0.25s）。以下为当初裁定与解除条件原文：用户裁定「新增第 20 个音频剪辑」（而非零音效、也非复用 `sfx_place` 降 volume）。**权威来源已具备**：ux-spec §5「不可填格轻压」行（音效列：极轻闷「哒」）+ §4 矩阵行 ⇒ 不违「§5 未列的音效一律不发明」纪律。**解除条件（原子批，缺一不可）**：① 本表 §1 增行（触发源写「`verdict = ignored` 且 `reason ∈ {occupied, locked}`——表现层零总线事件，判例 = `sfx_star` 行以面板入场帧为触发源」）② `systems-index §3.12` `AUDIO_CLIP_TOTAL` **19→20** + `systems-index-changelog` 新行（主理人串行落笔）③ `tuning.ts` `AUDIO_CLIP_DENIED = 'sfx_denied'` + `AUDIO_CLIP_TOTAL = 20`（历史旧值，已于 systems-index v2.11 / WXG-T-1165 升至 22） ④ `audio-voices.ts` 音色配方（**非冻结**，§3.12 已划界「音色合成参数不入 §3」；程序化合成 ⇒ **0 KB、不占包体、无需生成音频文件**）⑤ `audio-dispatch.test.ts` 的 `SPEC_CLIPS` 加 id ⑥ §3.2 限流：建议沿用 `AUDIO_SFX_MIN_INTERVAL`？——**不**，视觉侧重启门已定 250ms ⇒ 音频侧 `minInterval` 取 **0.25s** 与视觉同门（不新造数值，= `DENIED_PRESS_RESTART_GATE_MS` 换算）；听感验收走 A05-26 `[P]` |
| Q-A05-6 | **结算彩带无音效是否需补** | 本篇判定：**不补**。§5 该行音效列已明写「无」（纯装饰、零信息量、`accessibility` A6 已论证关停合法）⇒ 属「有意不做」而非遗漏。若 Playtest 反馈「彩带无声显得空」，再走 §6 变更（需先回写 ux-spec §5 该行音效列） |

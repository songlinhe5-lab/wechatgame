# 《巧拼方块消除》MVP v1.0 完整策划需求文档（PRD）

- **项目**：`巧拼方块消除`（`games/block-blast/` · 个人主体 · 休闲游戏 · 纯 IAA）
- **版本与日期**：v1.0（2027-01-01 定稿，对齐 `systems-index.md` v1.1 与 `art-bible.md` v1.2）
- **唯一真源约束**：本文档所有数值引用 `games/block-blast/design/gdd/systems-index.md §3`，不另立第二套常量；所有视觉色值与果冻材质引用 `games/block-blast/art/art-bible.md`。

## 1. 产品定位与 MVP 边界

- **核心体验目标**：将「抓起 → 预判 → 落块 duangduang → 连消升调 → 破纪录」这 **30 秒单局心流** 打磨到解压上头，靠**深海青黛玻璃 × 清透软弹果冻**的器物触感与情绪起伏，与市面硬塑料感复刻品拉开一眼可辨的品质差。
- **平台与工程硬约束**：微信小游戏个人主体、纯 IAA、零自建后端、本地 JSON 实时存档、主包 ≤ 4 MB（内部目标 ≤ 2000 KB）、主包内音频资产 = 0 KB（全离线 PCM 合成）、低端安卓稳 60fps、严守仓库 `AGENTS.md` 红线（`src/` 零 `cc/DOM/wx`、零 `Math.random()`、色值集中管理）。
- **范围清单**：
  - **MVP v1.0 必做**：单一经典无尽模式、首局 15 秒无弹窗 3 步自然引导、4 阶段动态发牌与安全网（修复 `runStartBestScore` 截断 Bug + `flow` 期双消优先）、完美清盘固定 `+200` 分、果冻 Duangduang 欠阻尼弹簧物理与 7 阶段程序化视听震动链、2 个道具（`换一换` + `死局 3×3 复活`）、微信 IAA 广告闭环、结算战绩分享。
  - **MVP 坚决不做（二期备选）**：第二模式（闯关/每日残局月历）、皮肤商店/成就解锁/试用体系（双维换肤仅保留为内部快速切美术风格的架构底座，正式版隐藏 HUD 切换胶囊）、第 3 道具（单格锤/旋转）、冰块/锁链障碍、微信开放数据域排行榜、外部 MP3 音效与重美术贴图。

## 2. 用户旅程与页面状态机

```text
冷启动（读取本地 JSON 存档）
  ├─ 存在未结束残局（score > 0）→ 极简中文首页（主按钮「继续游戏」）
  └─ 无残局 / 新玩家             → 极简中文首页（主按钮「开始游戏」）
        │
        ▼
  对局界面（playing）
  ├─ 历史首局（bestScore === 0 且 round === 1）→ 15 秒无弹窗 3 步自然引导（拖起即隐）
  ├─ 常规循环：抓起 → 磁吸预判/满行微颤 → 落块 duangduang + 邻格传导 → 消除高潮 → 实时存档
  ├─ 破纪录临门（runStartBestScore ≥ 300 且进度 85%~99%）→ 顶部动态提示 + 棋盘金边呼吸
  ├─ 破纪录瞬间（首次超过 runStartBestScore）→ 顶栏金光扫过 + 彩屑 + 钟声庆祝
  └─ 死局判定（托盘剩余块均无合法落点）
        ├─ 尚有复活次数（revivesUsed < 2）→ 5 秒倒计时复活弹窗（临近破纪录动态强化文案）
        │     ├─ 激励视频完整观看 → 清空中心 3×3 + 保底发 3 块 → 回到对局
        │     └─ 倒计时归零 / 放弃 → 结算页
        └─ 复活次数用尽 → 结算页（本局得分 / 历史最高 / 「分享战绩」 / 「再来一局」，按频控弹插屏）
```

- **极简首页**：深海青黛玻璃背景 + 居中 4×4 清透果冻徽标 + 《巧拼方块消除》大号中文标题 + 历史最高分 + 单一主按钮 + 静音图标。正式包隐藏桌垫/方块调试切换按钮（仅通过调试开关可见）。
- **对局 HUD**：左上历史最高分、大号当前分与连消倍率标签（Combo ≥ 2 显示）；右上仅留 `换一换` 胶囊 + 静音/重开图标；底部保留 ≥ `DEFAULT_BANNER_SAFE_GAP` 纯净留白区，零英文调试字与占位灰条。

## 3. 核心玩法、发牌与数值规则

### 3.1 棋盘与计分
- 8×8 网格、每轮 3 块托盘、19 种经典方块，拖拽上移 `DEFAULT_DRAG_OFFSET_CELLS` 格、磁吸容错半径 `MAGNET_SNAP_RADIUS_CELLS` 格。
- **计分公式**：`单次得分 = 落子格数 + 消除行数 × BASE_LINE_CLEAR_SCORE × 消除行数 × max(1, combo) + (全盘清空 ? ALL_CLEAR_BONUS : 0)`。
- **完美清盘（All Clear）**：消除后棋盘 64 格全空时，追加固定奖励 `ALL_CLEAR_BONUS`（不乘 `combo`，防后期数值通胀并保持 `MONETIZE_BEST_RATIO` 节奏稳定）。
- **Combo 延续规则**：同一轮 3 块内只要产生过至少 1 次消除即延续 `combo` 与 `streakClearRounds`；整轮 3 块均未消除则在发下一轮新牌时归零。

### 3.2 动态发牌修复与首局 15 秒钩子
- **修复 `monetize` 误锁 Bug**：`GameCore` 在 `startNewGame` 锁定开局前的历史最高分 `runStartBestScore`（局内不再覆写），`determinePacingPhase` 仅在 `runStartBestScore >= NEAR_BEST_MIN_SCORE && score >= runStartBestScore * MONETIZE_BEST_RATIO` 或 `round >= MONETIZE_ROUND_THRESHOLD` 时触发 `monetize`，确保第一局完整经历 `opening → flow → rescue → monetize`。
- **`flow` 期双消优先**：`pickClearHelper()` 优先筛选 `bestClearPotential >= 2` 的方块，在 `flow` 阶段以 `65%` 概率发双消解牌，拉高一放消两行的心流密度。
- **首局 15 秒无弹窗 3 步自然引导**：仅在 `bestScore === 0` 且首次开局时，预置 12 格轻残局（第 4 行与第 4 列各缺 2 格、交叉点留空）并固定首轮 3 块，在唯一最佳落点绘制 `1.4Hz` 呼吸虚线框与 `1100ms` 循环半透明虚影手势；玩家放第 1 块触发单行消、放第 2 块在 10 秒内触发「双行齐消 + Combo ×2」，拖起即自动隐去引导。

### 3.3 道具规则（上限 2 个）
- **换一换（`refresh_tray`）**：全账号历史首局赠送 `FREE_REFRESH_FIRST_RUN_COUNT` 次免费体验（按钮标注 `换一换 (首局免费)`），用完后永久切为**激励视频激活**；触发后走安全网保底重发 3 块可放新牌。
- **死局 3×3 复活（`revive_clear_3x3`）**：每局最多 `DEFAULT_MAX_REVIVES` 次，5 秒倒计时弹窗（点击看广告时暂停倒计时），观看完成后清空中心 3×3 区域并保底重发 3 块。

## 4. 果冻 Duangduang 物理与 7 阶段视听震动规范

### 4.1 欠阻尼弹簧果冻形变模型（零 GC、60fps）
- 统一公式：`wobble(t) = A · exp(-d · t) · sin(ω · t)`，令 `scaleX = 1 + wobble(t)`、`scaleY = 1 / (1 + wobble(t))` 实现面积守恒的「压扁变宽 → 竖弹拉长 → 余震归位」。
- 5 处触发点：
  1. **落块砸盘 + 邻格传导**：落块触发 `A = JELLY_PLACE_WOBBLE_AMP`、`d = 7.5`、`ω = 30 rad/s`、`JELLY_PLACE_WOBBLE_MS` 余震；上下左右紧邻已落块延迟 `JELLY_NEIGHBOR_DELAY_MS` 触发衰减版同频抖动（`A = JELLY_NEIGHBOR_AMP`，`240ms`）。
  2. **抓起与拖拽惯性**：拎起瞬间 `A = 0.14 / 220ms` 弹动；拖拽移动按指针速度叠加 `±8%` 限幅惯性拉扯，停手 `180ms` 阻尼回弹。
  3. **新牌入场错峰弹跳**：补发 3 块每块错峰 `45ms`，从 `0.72×` 弹入并带 `280ms` 余震。
  4. **满行预判微颤**：悬停即将触发满行时，待消整行/列叠加 `A = 0.035 / 18 rad/s` 高频微颤。
  5. **消除前鼓胀炸裂**：消除瞬间先 `55ms` 鼓胀至 `1.16×`，再炸散为圆润高光果冻滴粒子。

### 4.2 7 阶段程序化视听震动表（离线 PCM 零音频文件）
音效全部由 `@wxgame/framework` `SynthAudioBackend` 离线预渲染 PCM（严守微信 iOS BD-51 存活配方：零 `AudioParam` 自动化、静态 `playbackRate` 变调），并乘以材质 `audioRateMul / audioVolumeMul`。

| 阶段 | 视觉与动效 | 合成音效（离线 PCM） | 微信短震 |
| :--- | :--- | :--- | :--- |
| **1. 抓取悬停** | `90ms` 放大 `1.04×` + 投影 `offsetY +10px / alpha 0.22` + 拎起弹动 | `sfx_pick`：`triangle 320→440Hz`（`45ms`） | `light` |
| **2. 磁吸预判** | 吸附影 `60ms` 弹出；预判满行 `7.5 rad/s` 强调色呼吸 + 果冻微颤 | `sfx_snap`：`sine 520Hz`（`22ms`，节流 ≥ `55ms`） | 无 |
| **3. 取消弹回** | 非法松手 `CANCEL_RETURN_MS` `easeOutCubic` 滑回原槽 | `sfx_cancel`：`triangle 260→180Hz`（`60ms`） | 无 |
| **4. 落块挤压** | 独立 `w/h` 果冻弹簧挤压 + 邻格传导抖动 | `sfx_place`：低频敲击 `150→95Hz` + 泛音 `480Hz` | `placeHaptic` |
| **5. 消除高潮** | ≥2 行先 `HIT_STOP_MS` 微顿帧 + `110ms` 棋盘衰减微震（`4~6px`）；`55ms` 鼓胀后 `CLEAR_FLASH_MS` 亮闪缩散 + 对象池果冻滴粒子（≤ `MAX_ACTIVE_PARTICLES` 枚，重力 `460px/s²`，寿命 `320ms`）；中心飘字（`620ms` 上浮 `56px`）；桌垫四角光晕注入 `+0.45` 脉冲（`MAT_PULSE_HALF_LIFE_S` 半衰期） | `sfx_clear`：基音 `C5 (523.25Hz)` 按 Combo 查五声音阶静态 `rate` `[1.0, 1.122, 1.26, 1.498, 1.682, 2.0]`，多消叠八度泛音 | `clearHaptic`（≥2 行隔 `70ms` 补 `light`） |
| **6. 破纪录临门** | 分数达 `runStartBestScore` 的 `85%~99%` 时 HUD 显示 `距破纪录仅差 XX 分` + 棋盘 `0.6Hz` 金边呼吸 | 无（保持克制） | 无 |
| **7. 清盘 / 破纪录** | 清盘：全盘 `360ms` 柔光波纹 + `完美清盘 +200`；破纪录：顶栏 `450ms` 金光扫过 + `24` 枚彩屑 + `刷新纪录！` | 清盘 `C5-E5-G5-C6` 琶音（`420ms`）；破纪录 `G5-B5-D6` 钟声（`380ms`） | `medium`（清盘补 `90ms light`） |

- **减弱动效与静音**：静音状态持久化本地；减弱动效关闭微震、果冻余震、粒子与桌垫脉冲，仅保留淡出与飘字。

## 5. 纯 IAA 商业化与微信合规要求

- **激励视频**：仅挂接「死局 3×3 复活」与「换一换（首局免费用完后）」，严格校验 `isEnded === true` 才发奖；拉取失败轻提示「广告加载中，请稍后再试」，不扣次数、不卡死倒计时。
- **插屏广告**：结算页 / 重开触发，严守 `INTERSTITIAL_MIN_GAMES` 与 `INTERSTITIAL_COOLDOWN_MS` 频控，异常静默跳过。
- **Banner 广告**：对局底部常驻，与托盘间距 ≥ `MIN_BANNER_SAFE_GAP`（默认 `DEFAULT_BANNER_SAFE_GAP`），弹窗出现时隐藏。
- **微信分享与备案红线**：结算页提供「分享战绩」（`wx.shareAppMessage`，无强制诱导文案）；全界面纯简体中文、无英文调试字、无占位广告灰条。

## 6. 研发排期与上线验收标准（DoD）

| 冲刺 | 核心交付 | 验收要点 |
| :--- | :--- | :--- |
| **Day 1** | 修复 `runStartBestScore`、`flow` 双消优先、`ALL_CLEAR_BONUS`、首局 3 步引导、换一换首局免费逻辑 | Vitest 全绿；1000 局压测 0 死循环且单步峰值 < 10ms |
| **Day 2–3** | `audio-voices.ts` 7 组离线 PCM 合成 + `SkinPainter` 独立 `w/h` 与桌垫脉冲 + `JuiceSystem.ts` 果冻弹簧与 7 阶段动效 | iOS 真机首个点击即出声；60fps 稳帧；单帧粒子 ≤ 48 |
| **Day 4** | 更新深海青黛主视觉并隐藏正式版换肤按钮 + 接入真实微信广告与分享 + Cocos 同步构建 | `check-architecture` 0 违规；`check-frozen-values` 全绿；主包 ≤ 2000 KB |
| **Day 5–6** | iOS / 低端安卓真机冒烟、杀后台续玩验收、截取 4 张正式备案截图提审 | 无调试字与占位条，正式提交【小游戏备案】与体验版审核 |

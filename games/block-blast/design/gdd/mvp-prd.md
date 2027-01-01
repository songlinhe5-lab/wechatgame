# 《巧拼方块消除》MVP v1.0 完整策划需求文档（PRD）

- **项目**：`巧拼方块消除`（`games/block-blast/` · 个人主体 · 休闲游戏 · 纯 IAA）
- **版本与日期**：v1.1（2027-01-01 评审修订定稿，对齐 `systems-index.md` v1.2 与 `art-bible.md` v1.3）
- **唯一真源约束**：本文档所有玩法/商业化/安全区常量引用 `games/block-blast/design/gdd/systems-index.md §3`，不另立第二套常量；所有视觉色值与果冻材质引用 `games/block-blast/art/art-bible.md`。

## 1. 产品定位与 MVP 边界

- **核心体验目标**：将「抓起 → 预判 → 落块 duangduang → 连消升调 → 破纪录」这 **30 秒单局心流** 打磨到解压上头，靠**深海青黛玻璃 × 清透软弹果冻**的器物触感与情绪起伏，与市面硬塑料感复刻品拉开一眼可辨的品质差。
- **平台与工程硬约束**：微信小游戏个人主体、纯 IAA、零自建后端、双层本地 JSON 实时存档、主包 ≤ 4 MB（内部目标 ≤ 2000 KB）、主包内音频资产 = 0 KB（全离线 PCM 合成）、低端安卓稳 60fps、严守仓库 `AGENTS.md` 红线（`src/` 零 `cc/DOM/wx`、零 `Math.random()`、色值集中管理）。

### 范围控制三栏冻结表（MoSCoW 硬闸门）

| 分级 | 范围项 | 管控纪律 |
| :--- | :--- | :--- |
| **红线必做（不做不上线）** | 单一经典无尽模式、4 阶段动态发牌修复（`runStartBestScore` + `FLOW_DOUBLE_CLEAR_PROB`）、完美清盘固定 `+ALL_CLEAR_BONUS`、双层本地持久化（`PlayerProfile` + `GameSaveState`）、首局 17 格 3 步无弹窗自然引导、深海青黛正式皮（隐藏换肤入口）、胶囊/Banner 安全区自适应、7+1 组离线 PCM 音效与短震、2 个道具（`换一换` + `死局 3×3 复活`）、微信 IAA + 冷启动降级、结算战绩分享 | M1–M3 必须闭环，达标即封板 |
| **体验加分（Timebox 2 天）** | 果冻独立 `w/h` 欠阻尼弹簧挤压、邻格传导、满行预判微颤、2+ 行微顿帧与微震、48 粒子对象池、中心飘字、连消桌垫脉冲（衰减 `< 0.005` 归零停帧） | 超时即降级；**明确砍掉**拖拽指针速度 `±8%` 斜切惯性拉扯（`RenderModelBuilder` 无局部 skew/rotate 原语）与桌垫静息常驻呼吸 |
| **严禁进入 v1.0（二期备选）** | 第二模式（闯关/每日残局月历）、皮肤商店/成就解锁/试用体系（双维换肤仅保留为内部底座，正式版隐藏切换胶囊）、第 3 道具（单格锤/旋转）、冰块/锁链障碍、微信开放数据域排行榜、外部 MP3 音效与重美术贴图 | 统一记入二期 Backlog，v1.0 上线拿真实 7 日留存与 eCPM 数据后再决策 |

## 2. 用户旅程、页面状态机与双层持久化契约

### 2.1 双层本地持久化（解耦账号态与局内态）
- **账号档案 `block-blast:profile:v1`（`PlayerProfile`）**：永不随重开/死局清空，持久化 `bestScore`、`tutorialCompleted`、`freeRefreshUsed`、`muted`、`reducedMotion`、`completedGames`、`lastInterstitialAtMs`。
- **局内残局 `block-blast:run:v1`（`GameSaveState` v2，兼容迁移 v1）**：持久化 `board`、`tray`、`score`、`runStartBestScore`、`combo`、`streakClearRounds`、`round`、`movesInCurrentTray`、`clearedInCurrentTray`、`revivesUsed`、`refreshesUsedInRun`、`rescueBufferPending`、`isTutorialRun`、`isGameOver`、`pacingPhase`、`rngState`。

### 2.2 页面状态机

```text
冷启动（读取 PlayerProfile + GameSaveState）
  ├─ 存在未结束残局（!isGameOver && score > 0）→ 极简中文首页（主按钮「继续游戏」）
  └─ 无残局 / 新玩家                           → 极简中文首页（主按钮「开始游戏」）
        │
        ▼
  对局界面（playing）
  ├─ 账号首次开局（!profile.tutorialCompleted）→ 17 格首局引导（拖起或偏离即退出并落盘）
  ├─ 常规循环：抓起 → 磁吸预判/满行微颤 → 落块 duangduang + 邻格传导 → 消除高潮 → 实时存档
  ├─ 破纪录临门（runStartBestScore ≥ NEAR_BEST_MIN_SCORE 且进度 85%~99%）→ 顶部动态提示 + 金边呼吸
  ├─ 破纪录瞬间（首次超过 runStartBestScore）→ 顶栏金光扫过 + 彩屑 + 钟声庆祝
  └─ 死局判定（托盘剩余块均无合法落点）
        ├─ 尚有复活次数（revivesUsed < DEFAULT_MAX_REVIVES）→ 复活弹窗（初始 REVIVE_COUNTDOWN_S 秒）
        │     ├─ 点击复活 → adPending 锁输入并暂停倒计时
        │     │     ├─ 激励视频完整观看（isEnded === true）→ 清空中心 3×3 + 保底发 3 块 + rescueBufferPending → 回到对局
        │     │     └─ 中途取消 / 拉取失败 → 解锁 + 轻提示 + 不扣次数 + 倒计时重置为 REVIVE_RESUME_COUNTDOWN_S 秒
        │     └─ 倒计时归零 / 放弃 → 结算页
        └─ 复活次数用尽 → 结算页（本局得分 / 历史最高 / 「分享战绩」 / 「再来一局」，按频控弹插屏）
```

- **极简首页**：深海青黛玻璃背景 + 居中 4×4 清透果冻徽标 + 《巧拼方块消除》大号中文标题 + 历史最高分 + 单一主按钮 + 静音图标。正式包隐藏桌垫/方块调试切换按钮（仅通过调试开关可见）。
- **对局 HUD 与安全区**：顶部动态消费 `services.platform.capsuleBottomDp` / `safeAreaTop` 避让微信胶囊（优先真机值，不硬编码 `88px` 或用 `max` 强行抬高，规避 K-124）；左上历史最高分、大号当前分与连消倍率标签（Combo ≥ 2 显示）；右上仅留 `换一换` 胶囊 + 静音/重开图标；底部保留 ≥ `DEFAULT_BANNER_SAFE_GAP` 纯净留白区，零英文调试字与占位灰条。

## 3. 核心玩法、发牌、首局引导与道具规则

### 3.1 棋盘与计分
- 8×8 网格、每轮 3 块托盘、19 种经典方块，拖拽上移 `DEFAULT_DRAG_OFFSET_CELLS` 格、磁吸容错半径 `MAGNET_SNAP_RADIUS_CELLS` 格。
- **计分公式**：`单次得分 = 落子格数 + 消除行数 × BASE_LINE_CLEAR_SCORE × 消除行数 × max(1, combo) + (全盘清空 ? ALL_CLEAR_BONUS : 0)`。
- **完美清盘（All Clear）**：消除后棋盘 64 格全空时，追加固定奖励 `ALL_CLEAR_BONUS`（不乘 `combo`，防后期数值通胀并保持 `MONETIZE_BEST_RATIO` 节奏稳定）。
- **Combo 延续规则**：同一轮 3 块内只要产生过至少 1 次消除即延续 `combo` 与 `streakClearRounds`；整轮 3 块均未消除则在发下一轮新牌时归零。

### 3.2 动态发牌修复与首局 15 秒自然引导
- **修复 `monetize` 误锁 Bug**：`GameCore` 在 `startNewGame` 锁定开局前的历史最高分 `runStartBestScore`（局内不再覆写），`determinePacingPhase` 仅在 `runStartBestScore >= NEAR_BEST_MIN_SCORE && score >= runStartBestScore * MONETIZE_BEST_RATIO` 或 `round >= MONETIZE_ROUND_THRESHOLD` 时触发 `monetize`，确保第一局完整经历 `opening → flow → rescue → monetize`。
- **`flow` 期双消优先**：`pickClearHelper()` 优先筛选 `bestClearPotential >= 2` 的方块，在 `flow` 阶段以 `FLOW_DOUBLE_CLEAR_PROB` 概率发双消解牌（其余回落单消解牌），拉高一放消两行的心流密度。落码后须重跑 1000 局压测并更新 `systems-index.md §5` 基线。
- **首局 15 秒无弹窗 3 步自然引导（唯一几何盘面，经数学验证）**：
  - 触发条件：`profile.tutorialCompleted === false` 时通过 `startTutorialGame()` 开局（不再依赖 `bestScore === 0`）。
  - 预置 **17 格轻残局**（0-indexed，空位率 `73.4%`）：
    - 第 2 行填列 `0, 1, 5, 6, 7`（`colorId: 4`），留精确 1×3 缺口 `(2,2)..(2,4)`；
    - 第 4 行与第 5 行各填列 `0, 1, 2, 5, 6, 7`（`colorId: 5`），留精确 2×2 缺口 `(4,3)..(5,4)`。
  - 固定首轮 3 块（均取自 `PieceCatalog.ts`）：
    - 槽 0：`bar_1x3`（宽 3 格，物理上无法塞进下方 2×2 缺口，防误放）→ 引导落点 `(row: 2, col: 2)` → **触发单行消 + Combo ×1（+13 分）**；
    - 槽 1：`sq_2x2` → 引导落点 `(row: 4, col: 3)` → **触发双行齐消 + Combo ×2 + 完美清盘（+284 分，累计 297 分）**；
    - 槽 2：`bar_1x2` → 在纯净空盘自由放置（+2 分，累计 299 分），完成首轮并无缝进入第 2 轮常规循环。
  - 交互与降级兜底：当前引导步的目标格绘制 `1.4Hz` 呼吸虚线框与 `1100ms` 循环半透明虚影手势，拖起即隐；若玩家未按引导锚点落子，或完成第 2 步消除，立即持久化 `profile.tutorialCompleted = true` 并平滑退出引导，绝不弹窗锁死。

### 3.3 道具规则（上限 2 个）
- **换一换（`refresh_tray`）**：仅 `playing` 且 `!isGameOver` 时可用（**死局禁用**，严禁绕过复活上限）；单局硬上限 `MAX_REFRESH_PER_RUN` 次；触发后整盘保底重发 3 块可放新牌并清零 `movesInCurrentTray`。账号首次免费资格由 `!profile.freeRefreshUsed` 判定（按钮标注 `换一换 (首局免费)`，消费后永久置 `true` 并切为激励视频激活）。
- **死局 3×3 复活（`revive_clear_3x3`）**：每局最多 `DEFAULT_MAX_REVIVES` 次，初始倒计时 `REVIVE_COUNTDOWN_S` 秒。点击看广告后进入 `adPending` 锁输入并暂停倒计时；若中途退出广告（`isEnded !== true`）或拉取失败，解锁输入、轻提示「广告未完成/加载中，请稍后再试」、不扣次数，并将倒计时重置为 `REVIVE_RESUME_COUNTDOWN_S` 秒给予二次决策机会；观看完成后清空中心 3×3 区域、保底重发 3 块，并标记 `rescueBufferPending = REVIVE_RESCUE_BUFFER_ROUNDS`（下一轮强制走 `rescue` 缓冲，避免刚看广即撞 `monetize` 恶牌）。

## 4. 果冻 Duangduang 物理、性能约束与 7 阶段视听震动规范

### 4.1 欠阻尼弹簧果冻形变模型与热路径性能纪律
- 统一公式：`wobble(t) = A · exp(-d · t) · sin(ω · t)`，令 `scaleX = 1 + wobble(t)`、`scaleY = 1 / (1 + wobble(t))` 实现面积守恒的「压扁变宽 → 竖弹拉长 → 余震归位」。`SkinPainter` 扩展为独立 `(w, h)` 参数（移除旧 `Math.min(drawW, drawH)`）。
- 5 处触发点（纯表现曲线参数置于 `src/config/juice-tuning.ts`）：
  1. **落块砸盘 + 邻格传导**：落块触发 `A = JELLY_PLACE_WOBBLE_AMP`、`d = 7.5`、`ω = 30 rad/s`、`JELLY_PLACE_WOBBLE_MS` 余震；上下左右紧邻已落块延迟 `JELLY_NEIGHBOR_DELAY_MS` 触发衰减版同频抖动（`A = JELLY_NEIGHBOR_AMP`，`240ms`）。
  2. **抓起与悬停反馈**：拎起瞬间 `A = 0.14 / 220ms` 弹动 + `1.04×` 放大 + 投影 `offsetY +10px`（不实现斜切拉扯，契合框架渲染原语边界）。
  3. **新牌入场错峰弹跳**：补发 3 块每块错峰 `45ms`，从 `0.72×` 弹入并带 `280ms` 余震。
  4. **满行预判微颤**：悬停即将触发满行时，待消整行/列叠加 `A = 0.035 / 18 rad/s` 高频微颤。
  5. **消除前鼓胀炸裂**：消除瞬间先 `55ms` 鼓胀至 `1.16×`，再炸散为圆润高光果冻滴粒子。
- **热路径零分配与脏帧门控纪律**：`buildRenderModel` 零 `exportSave()` 深拷贝（走 `IGameCore` 只读访问器）；托盘可放标志 `trayPlaceable[3]` 事件化缓存；果冻弹簧/粒子/飘字/彩屑全用定长预分配对象池；桌垫四角光晕仅在连消时注入脉冲，衰减至 `< 0.005` 即归零停帧，保框架 `signature()` 脏帧门控与低功耗。

### 4.2 7 阶段程序化视听震动表（离线 PCM 零音频文件）
`Game` 实例通过 `readonly audioVoices` 挂接 `@wxgame/framework` `SynthAudioBackend` 离线预渲染 PCM（严守微信 iOS BD-51 存活配方：零 `AudioParam` 自动化、静态 `playbackRate` 变调），并乘以材质 `audioRateMul / audioVolumeMul`。多消八度泛音通过独立 clip `sfx_clear_overtone` 同帧双播实现，避开 `AudioScheduler.flush()` 对同 `clipId` 的去重机制。

| 阶段 | 视觉与动效 | 合成音效（离线 PCM） | 微信短震 |
| :--- | :--- | :--- | :--- |
| **1. 抓取悬停** | `90ms` 放大 `1.04×` + 投影 `offsetY +10px / alpha 0.22` + 拎起弹动 | `sfx_pick`：`triangle 320→440Hz`（`45ms`） | `light` |
| **2. 磁吸预判** | 吸附影 `60ms` 弹出；预判满行 `7.5 rad/s` 强调色呼吸 + 果冻微颤 | `sfx_snap`：`sine 520Hz`（`22ms`，节流 ≥ `55ms`） | 无 |
| **3. 取消弹回** | 非法松手 `CANCEL_RETURN_MS` `easeOutCubic` 滑回原槽 | `sfx_cancel`：`triangle 260→180Hz`（`60ms`） | 无 |
| **4. 落块挤压** | 独立 `w/h` 果冻弹簧挤压 + 邻格传导抖动 | `sfx_place`：低频敲击 `150→95Hz` + 泛音 `480Hz` | `placeHaptic` |
| **5. 消除高潮** | ≥2 行先 `HIT_STOP_MS` 微顿帧 + `110ms` 棋盘衰减微震（`4~6px`）；`55ms` 鼓胀后 `CLEAR_FLASH_MS` 亮闪缩散 + 对象池果冻滴粒子（≤ `MAX_ACTIVE_PARTICLES` 枚，重力 `460px/s²`，寿命 `320ms`）；中心飘字（`620ms` 上浮 `56px`）；桌垫四角光晕注入 `+0.45` 脉冲（`MAT_PULSE_HALF_LIFE_S` 半衰期） | `sfx_clear`：基音 `C5 (523.25Hz)` 按 Combo 查五声音阶静态 `rate` `[1.0, 1.122, 1.26, 1.498, 1.682, 2.0]`；≥2 行同帧叠加独立 clip `sfx_clear_overtone` 八度泛音 | `clearHaptic`（≥2 行隔 `70ms` 补 `light`） |
| **6. 破纪录临门** | 分数达 `runStartBestScore` 的 `85%~99%` 时 HUD 显示 `距破纪录仅差 XX 分` + 棋盘 `0.6Hz` 金边呼吸 | 无（保持克制） | 无 |
| **7. 清盘 / 破纪录** | 清盘：全盘 `360ms` 柔光波纹 + `完美清盘 +200`；破纪录：顶栏 `450ms` 金光扫过 + `24` 枚彩屑 + `刷新纪录！` | 清盘 `C5-E5-G5-C6` 琶音（`420ms`）；破纪录 `G5-B5-D6` 钟声（`380ms`） | `medium`（清盘补 `90ms light`） |

- **减弱动效与静音**：状态持久化于 `PlayerProfile`；减弱动效关闭微震、果冻余震、粒子与桌垫脉冲，仅保留淡出与飘字。

## 5. 纯 IAA 商业化、平台统一收口与微信合规

- **框架统一收口**：广告、存档、分享、短震全部复用 `@wxgame/framework`（`services.capabilities.ad / storage / share / haptic`），删除重复未接线的 `games/block-blast/platform/AdAdapter.ts` 与 `StorageAdapter.ts`。在框架 `MiniGameDriver` / `WechatDriver` 补充薄 `BannerAdPort`（监听 `onResize` 真实高度反推 `Layout` 防遮挡）。
- **双态广告策略（应对微信流量主 500 UV 门槛）**：
  - **冷启动无 `adUnitId` 模式（过审与冲 500 UV 期）**：隐藏底部 Banner；插屏静默跳过；`换一换` 与 `复活` 降级为每局免费 1 次（或分享解锁），严禁弹出「广告加载失败」阻塞审核。
  - **正式 IAA 模式（填入 `adUnitId` 后纯配置切换）**：按框架 `DefaultAdService` 单飞锁运行完整激励视频/插屏/Banner 闭环；激励严格校验 `isEnded === true` 才发奖；插屏频控（`INTERSTITIAL_MIN_GAMES`、`INTERSTITIAL_COOLDOWN_MS`）状态持久化于 `PlayerProfile`；Banner 对局底部常驻且与托盘间距 ≥ `MIN_BANNER_SAFE_GAP`（默认 `DEFAULT_BANNER_SAFE_GAP`），弹窗出现时自动隐藏。
- **微信分享与隐私合规**：结算页支持主动「分享战绩」与右上角被动转发（无强制诱导文案）；上线前在微信公众平台补齐隐私保护指引声明；全界面纯简体中文、无英文调试字、无占位广告灰条。

## 6. 垂直切片排期与量化验收标准（DoD）

| 里程碑 | 核心交付 | 量化停止线（DoD） |
| :--- | :--- | :--- |
| **M1（Day 1–2）**<br>可提审核心闭环 | 修复 `runStartBestScore`、`FLOW_DOUBLE_CLEAR_PROB`、`ALL_CLEAR_BONUS` + 重跑 1000 局压测；拆分 `PlayerProfile` 双层存档；落地 17 格首局引导；完善状态机；锁深海青黛正式视觉、隐藏换肤入口并适配胶囊安全区 | 1000 局压测 0 死循环、单步峰值 `< 10ms`、中位轮数 `20–26`、`monetize` 触达率 `70%–85%`；产出 4 张纯中文无占位截图并**提前提交微信备案排队** |
| **M2（Day 3–4）**<br>果冻爽感与 PCM 音频（Timebox 2 天） | 热路径零分配重构（只读访问器 + `trayPlaceable[3]` 缓存 + 对象池）；`SkinPainter` 独立 `w/h` 与桌垫脉冲；`JuiceSystem` 弹簧/邻格传导/粒子/飘字/顿帧/微震；`audio-voices.ts` 7+1 组 BD-51 离线 PCM | iOS 真机首个点击即出声；同帧粒子 ≤ `MAX_ACTIVE_PARTICLES`；`buildRenderModel` 稳态 GC 分配趋近 0；音频资产文件数 = 0 |
| **M3（Day 5–6）**<br>框架收口商业化 + 真机冒烟 | 删除冗余 `platform/`、补框架 `BannerAdPort`、接入 `AdCoordinator` 双态模式与分享；iOS / 低端安卓真机冒烟、杀后台续玩验收、核验冷启动无 `adUnitId` 降级 | 低端安卓连续 5 分钟 ≥ 55fps；主包 ≤ 2000 KB；灵动岛/小屏安卓无遮挡；`check-architecture` 0 违规；`check-frozen-values` 全绿；无报错弹窗 |

- **变更冻结纪律**：PRD 定稿后实行 **One-In-One-Out**（新增需求须同步明确砍掉的既有项或延期天数）；任何规则/数值变更须先改 `systems-index.md` / 本文档再改代码。

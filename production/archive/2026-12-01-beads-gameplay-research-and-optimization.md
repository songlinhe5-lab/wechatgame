# 「千面拼豆」玩法调研、现状诊断与体验优化规划（v3 实施蓝图终稿）

- **创建日期**：2026-12-01（v3 定稿：2026-12-01）
- **适用产品**：`games/beads`（千面拼豆，当前共 **23 章 / 207 关**，`ARC_OPEN_MAX` 为 23、`DEMO_LEVEL_COUNT` 为 207）
- **状态**：v3 实施蓝图定稿（已完成三轮代码级交互与性能复审，可直接按批编码落地）。**归档（2026-12-13，用户令）**：TODO 21/23 已勾（Phase 1–3 代码面全落，WXG-T-1146..1191 批链）；**余真机腿 2 项已移交** `production/plans/2026-12-01-minigame-platform-capabilities-plan.md` Track 5（TODO-UX-04 真机触控采样/帧间隔压测、TODO-LV-04 真机首通样本倒计时二次校准），阻塞前置 = 该单 Track 0。
- **关联文档**：
  - [系统清单与冻结常量 · systems-index.md](../../games/beads/design/gdd/systems-index.md)
  - [核心循环规格 · core-loop.md](../../games/beads/design/gdd/core-loop.md)
  - [关卡心流难度校准报告 · level-flow-calibration-report-20261130.md](../../games/beads/design/proposals/level-flow-calibration-report-20261130.md)
  - [微信开放数据域好友榜 · ADR-0035](../../docs/architecture/adr/ADR-0035-minigame-open-data-domain-friend-leaderboard.md)
  - [多平台云服务与平台能力接入规划](../plans/2026-12-01-minigame-platform-capabilities-plan.md)

> **数值与规格纪律声明**：凡涉及修改 `systems-index.md §3` 冻结常量的改造项，均标注 `[需先开 §3 变更单 / 用户拍板]`；凡涉及改写 `input-control` / `ux-spec` 既有裁定（如 `DEC-1` 所涉 `§8-6` 同珠再点幂等）的改造项，已在编码阶段明确同步更新对应规格与单测。

### 已拍板核心交互决策（DEC-1 / DEC-2 / DEC-3）

| 编号 | 决策主题 | 定稿方案 | 影响面与工程约束 |
|---|---|---|---|
| **DEC-1** `[已拍板]` | **取回入托盘减税手势** | 采纳 **`2A + 2C`**：扩大托盘空白热区（2A）+ 当选中色此刻盘面 **`0` 空格**时，二次轻点已抬起错位豆直接飞入托盘；若盘面**已有同色空格**，二次轻点闪烁引导直填格（2C）。满槽部分收纳后再点触发满槽呼吸告警 + `sfx_tray_full` + 高亮 `trayActionableMask`。 | 同步更新 `input-control` / `beads-game.ts` `§8-6` 同珠幂等裁定与对应单测 |
| **DEC-2** `[已拍板]` | **智能续选强度** | 采纳 **默认开启（设置可关）**：一批落子或**取回露洞**清空当前锚后，按 4 级决策树软预选下一可控色块；必须延迟 `~160–200ms` 待飞行/落座收尾后再软切入（过关/单色齐备光带期间禁用），并包含**「取回露洞秒衔接托盘同色」**黄金连招。 | `BeadsGame` 锚点收尾路由与 `GameSettings`（玩家可随时 0 成本互斥换选） |
| **DEC-3** `[纳入 v3]` | **非阻塞轻抛微弧飞入** | 采纳 **3 路径差异化微弧飞入**（`140–220ms`）：解决 `2C` 盲收“像点丢”与 `DEC-2` 视觉断层；数据第 0 帧即提交、定长零分配飞行池（`FLIGHT_POOL_MAX = 32`）、顶层 blit 绘制、屏外自动退化，绝不阻塞输入。 | `FeedbackFx` 飞行队列 + `play-page.ts` 顶层 blit 通道 + 复用 `glHidden` |

---

## 一、行业拼豆与排序消除品类最佳实践对标

| 维度 | 行业头部标杆（Perler / Screw Jam / Wool Sort / 爆款 IAA 拼豆） | 本仓当前实现（`games/beads`） | 关键差距定位 |
|---|---|---|---|
| **核心循环与心流压力** | 用“有限暂存槽位溢出风险”制造轻量策略博弈，或提供无倒计时解压填色；让玩家感到失败源于失误而非时间催促 | **满盘错位归位**（取回入 12/24/48 槽 + 组批量直填）机制极具差异化，但唯一失败条件仍是**硬倒计时归零** | 大盘后期计时压倒治愈感；12→24→48 槽容量很宽松，压力完全压在时钟上 |
| **3 秒上手门槛** | 进首关零文字动态手势引导（点击错位珠 → 落槽/直填），3 步内完成首次“归位成型”强反馈 | `BeadsGame.ONBOARDING_ENABLED` 为 `false`，旧版引导按旧供料模型编写已与满盘 0 空格开局脱节 | 缺零文字首关引导，“满盘错位”反直觉规则容易导致前 30 秒流失 |
| **大盘相机与寻珠 UX** | 惯性阻尼平移、双指按指纹中心缩放、单手全景切换、选中同色时非目标色自动弱化（Focus Dim） | 已实现墨界 fit 适配、4 格防丢盘夹取；但 `applyPinch` 仍锚盘心、`applyPan` 无惯性、`ZOOM_CONTROLS_VISIBLE = false` 且 `< 0.7` 自动放大后单手缩不回 | 32×32–48×48 大盘放大后回不去全景、无双向高亮桥，出现“找 1 颗豆卡住 15 秒”的纯视觉搜索惩罚 |
| **感官 ASMR 与结算高潮** | 真实塑料珠碰触脆响、连续落珠按音阶升调、通关必有标志性**「熨斗烫粘融合成型」仪式动画** | 已配备 `FeedbackFx`、`HapticKind`、`colorCueMode` 与 `groupLandStep`；但批量落子同帧去重成第 1 声、`board:selected` 与单色齐备静音、原地出现缺飞行弧线、通关仅波浪跳动 | 视觉与音震脱节（批量瀑布仅响首拍），缺微弧飞行过渡与拼豆灵魂“烫熨成型”高潮仪式 |
| **长线留存与社交裂变** | 通关作品进“拼豆展厅/博物馆”、一键分享成品海报、每日同图挑战、开局前难度标识与好友比拼 | 主菜单有 23 章走马灯橱窗与七日签到；但冲刺入口隐藏、每日挑战未落码、展厅复看/海报分享未建、好友榜待 S-4/S-5 | 玩家“拼完即走”，缺少炫耀、收藏与每日回流理由 |
| **IAA 变现结构** | 救急型（复活/扩槽/救急提示）与**正向放大类**（结算双倍豆、稀有材质试用、轻量收集激励）双轮驱动 | 已有 `fail-continue`、2 次 `tray-expand`、加心与道具购买（100 豆，永久每型免费 1 次） | 偏“卡关救急”单腿，缺“主动看激励放大收益”的正向商业化钩子 |

---

## 二、「千面拼豆」既有优势、十大问题与三轮代码级复审勘误

### 2.1 既有优势（值得保留并放大）

1. **差异化核心规则**：对比纯填色，“全满错位 → 剥皮取回/8 向组直填（`planGroupFill` + `planConsumeOrder`）”天然兼具“解谜顺序感”与“画面秩序恢复感”，珠色守恒闭环严谨。
2. **厚实的内容与心流质检底座**：已积累 **23 章 / 207 关**，并建成四档心流目标、CIE76 `ΔE` 近色检查与双分量倒计时拟合框架（`gameplay.ts`、`level-flow-calibration-report-20261130.md`）。
3. **跨端与演出资产底座**：L0–L5 六层架构与 Cocos / Canvas2D 双端镜像完备，`FeedbackFx` 与 `AudioScheduler` 热路径零分配；且**单色全部齐备视觉通道（`colorCueMode: 'jump' | 'pulse' | 'lock'` + `_maybeColorCue` + Boss 单色加时）、`groupLandStep` 蛇形错峰机制，以及主包 `holed / holeless` 双套 tint mask** 已在现网落码，可直接复用零增量升级。

### 2.2 核心问题清单（附仓内证据）

- **`GAP-01 [P0]` 首关新手引导长期关闭且口径过时**：`beads-game.ts:398` 的 `ONBOARDING_ENABLED` 为 `false`，且 `snapshot-projection.ts:308` 旧引导按“供料进托盘 → 点空格”设计，`beads-game.ts:3172` 首次落子即置位 `onboarded: true` 过早退场，无法教懂满盘 0 空格下的“取回挖洞 → 整片直填”核心机制。
- **`GAP-02 [P0]` 大盘倒计时焦虑且拟合偏差大**：唯一失败条件为计时归零（`core-loop.md`），A01 九关心流校验最大偏差达 `+57.8%` / `+42.8%`，T3 Boss 盘计时达 7–12 分钟。高压计时破坏拼豆应有的“解压心流”，同时暂无无计时休闲模式。
- **`GAP-03 [P0]` 缺少轻量化“残豆边缘方向指引 / 取回减税 / 飞入衔接”**：目前三件解环道具统一定价 100 豆且免费试用仅账号级永久 1 次（`powerups.ts`）。32×32 以上大盘剩 1–3 颗错位珠时容易丢失空间位置；“选盘面错位豆 → 精准点底部空槽”存在双重操作税，清完一组后锚硬回 `none` 也会打断连击节奏；原地瞬变下落缺少跨区域视线引导。
- **`GAP-04 [P1]` 关卡近色区分与章内难度锯齿**：`level-flow-calibration-report-20261130.md` 对 63 关新口径扫描显示：**24 关**存在 `ΔE < 28` 近色对、**33 关**有效色数 `C_eff` 偏低、**19 处**章内耗时跃迁超 `1.70×` 锯齿断点；且辅助符号模式 `ghostSymbol` 默认关闭并深藏于设置弹窗（`game-settings.ts:78`）。
- **`GAP-05 [P1]` 大盘相机单手失衡与缺少焦距控制闭环**：`board-camera.ts:153` `applyPinch` 仍锚盘面中心、`applyPan` 无惯性；更隐蔽的是 `board-camera-controller.ts:257-264` 在 `zoom < ZOOM_TAP_MIN` (0.7) 时点击棋盘劫持放大到 `1.0`，而 `tuning/board.ts:458` 将 `ZOOM_CONTROLS_VISIBLE` 设为 `false`，导致大盘**单手放得大、缩不回**。
- **`GAP-06 [P1]` 托盘 ↔ 盘面缺少双向视觉桥**：`play-page.ts:613-675` 中，`empty` 空格分支仅画 `hintRow/Col` 与 `wrongRow/Col`，选中颜色后盘面匹配空格既无呼吸高亮、其余干扰色也无轻压暗（Focus Dim）；托盘色块上也没有“当前盘面存在可填空格”的即时徽标。
- **`GAP-07 [P1]` 现网感官通道存在 3 处“哑巴”缺口且音色偏合成占位**：`audioAssets.ts` 为 `jsfxr` 合成占位；更关键的是 `beads-game.ts:3142-3210` 同帧循环连发 `bead:placed` 被 `effects-dispatch.ts:91` 同帧去重吞成只响第 1 声、`board:selected` 完全未接音效、`_maybeColorCue` 单色齐备视觉光带横穿时零音震。
- **`GAP-08 [P1]` 缺少拼豆标志性「烫熨成型」通关仪式与海报裂变**：`core-loop.md` 过关仅有 `WAVE_MS` 珠子波浪动画即弹结算木牌，未还原线下拼豆“隔纸熨烫 → 豆粒热熔融合 → 成品揭膜定型”的核心情绪高潮，也缺少成品分享海报。
- **`GAP-09 [P1]` 长线留存元循环与社交反馈未闭环**：`sprint` 冲刺入口三处隐藏（`systems-index.md §1 S7`）、每日挑战停留在提案（`daily-challenge.md`）、已通关卡没有“我的拼豆展厅”收集回看与重赏入口、好友榜尚缺开放数据域 S-4/S-5 实装、选关与开局前缺乏难度角标预期。
- **`GAP-10 [P2]` 商业化偏单一“救急付费/广告”，缺正向奖励放大**：缺少过关“看广告双倍领豆”、稀有珠面材质（水晶/夜光/磨砂）“单局免费试用”及自然断点的温和插屏频控。

### 2.3 v1 → v2 代码级复审勘误（撤回 4 项坑点 + 登记 3 项隐患）

1. **撤回棋盘格双击缩放（修正原 `TODO-UX-03`）**：`input-router.ts` 与 `board-tap-router.ts` 靠 `releaseTap` 零延迟提交，引入双击检测会强制每击等待 200–300ms 破坏连击手感且冲突 `§8-6`；改单手「全景 / 返回」记忆胶囊。
2. **撤回通用单步撤销栈（撤回原 `TODO-GP-04`）**：落子严格单调正确（错色必拒），唯一“手滑”仅误取入槽占空位，建通用 Undo 栈与守恒哨兵/连击/存档耦合过高，改用托盘可直清实时徽标 + `2A+2C` 减税解决。
3. **补全惯性平移刹停吞 tap 护栏（`BrakeSwallow`）**：防止滑行中按住刹停抬手触发 `releaseTap` 误选或 `wrong`。
4. **拆解残豆雷达防打断**：去掉 8s 弹广告按钮打断心流，改为免费无弹窗的「屏外目标微方向箭头」。
5. **登记 3 项代码级隐患**：`zoom < 0.7` 单向放大陷阱、选中态无空格/干扰色对比、`effects-dispatch.ts` / `beads-game.ts` 三处“哑巴”缺口。

### 2.4 v2 → v3 第三轮复审 6 项工程修补摘要

1. **`DEC-2` 延迟软切入与“取回露洞”黄金连招**：自动预选必须延迟 `~160–200ms` 等当批飞行/落座收尾后再切（防 Focus Dim 第 0 帧闪切），且在过关/单色齐备光带期间禁用；额外补齐**「取回清空 `boardSelected` 且刚露出的空格底色已在托盘中 ⇒ 秒预选该托盘色」**的黄金连招，以及 `2C` 满槽部分收纳后的告警闭环。
2. **音频错峰时长与 `200ms` 视觉预算对齐**：修正 v2 中 38ms×8=304ms 超出现网 `GROUP_LAND_TOTAL_MS = 200ms` 的时序错位；改为**严格绑定每颗珠真实落地时刻**（`flightMs + landOffsetMs`）经 `~35ms` 最小间隔抽稀，在 `150–220ms` 内稳定奏出 4–6 记五声音阶，末音卡住末珠触底帧。
3. **Focus Dim 禁用 2000 矩形叠加，改走 Blit 原生颜色调制**：`ADR-0030` 下 `Graphics` 叠罩会给 48×48 大盘每帧新增 ~2000 个矢量矩形拖垮真机；非目标格退让改为直接在 `drawTargetTile` / `drawFilledBead` 的 **tint-blit 调制参数**中向底板暖色混入 `26%`（0 新增图元、0 新增 drawcall、60fps 无损）。
4. **`colorCue` 与烫熨严格等末珠飞落触底再点火**：将现网让位门 `_colorWavePendingIdx` 扩展至 `pulse` 档与单色和弦音效，确保最后一颗飞珠触底瞬间再扫光+响和弦（`level-clear` 烫熨段 1 同理）。
5. **烫熨融合零新贴图/零 Shader 复用 `holeless` mask**：直接复用主包已打好的 `holed` / `holeless` 双套 tint mask——45° 光带扫过前沿后切换 `maskGauge: 'holeless'`，并在 `120ms` 内将绘制尺寸由 `BEAD_CELL (30px)` 膨胀至 `BEAD_PITCH + TILE_BLEED * 2 (33px)`，双端逐像素一致、零包体增量。
6. **屏幕格径 `< 22dp` 智能阈值与零回归兼容红线**：低倍自动放大由写死 `zoom < 0.7` 改为**屏幕实际格径** `gridPitch * zoom < 22dp`，且已选中颜色点击 `≥ 4` 格相连同色空洞时直接放行落子；严守静态默认帧零额外图元（封箱 0 漂移）与 `save = null` 单测默认不拦断红线。

---

## 三、心流（Flow State）七大核心交互规格与零回归红线

心流在拼豆品类中的核心公式：**极低视觉搜索成本（Zero Visual Search） × 极低手指往返摩擦（Zero Friction Cadence） × 视觉/飞行/音震严格同拍的正反馈节拍（ASMR Rhythm）**。

### 3.1 手势与相机 6 态状态机（零双击延迟、单手可控）

```text
Idle ──(down on board)──▶ PendingTap ──(move ≥ 8px)──▶ Panning ──(up, speed ≥ vMin)──▶ Gliding
  ▲                           │                           │                              │
  │                     (up < 8px)                  (up < vMin)                   (decay < vStop)
  │                           ▼                           ▼                              │
  └───────────────────── CommitTap ───────────────────── Idle ◀──────────────────────────┘
                              ▲                                                          │
                              │              (down while speed > vBrake)                 │
                              └── ⛔ 禁止到达 ◀─── BrakeSwallow ◀────────────────────────┘
                                                       │
                                      (move ≥ 8px) ────┴──▶ Panning (无缝接力拖动)
                                      (up < 8px)  ────────▶ Idle (吞掉 tap，零误选 / 零 wrong)
```

- **单点零延迟铁律**：`PendingTap → CommitTap` 不得等待任何双击超时，抬手立即路由。
- **速度采样窗**：`Panning` 仅对最近 `60–80ms`（约 4 帧）做加权均值计算抬手初速度 `(vx, vy)`，热路径复用环形标量缓存，零对象分配；边界弹性阻尼与 `clampCamera`（4 格可见护栏）复用。
- **刹停吞 tap 阈值**：当 `Gliding` 速度模长 `> 120 designPx/s` 时，`pointerDown` 立即把相机速度清零并进入 `BrakeSwallow`；若未拖出 `BOARD_TAP_MOVE_THRESHOLD` (`8px`) 即抬手，静默回 `Idle` 且**不派发 tap**；若按住续拖 `≥ 8px`，无缝切入 `Panning`。
- **双指退单指防抖**：`Pinching`（双指缩放严格按两指设计中点做焦点补偿）任意一指先抬起退回单指时，**强制切入 `Panning` 并重设单指锚点**，绝不退回 `PendingTap`，杜绝双指离屏瞬间的视角跳跃与抬手误点。
- **屏幕格径自适应聚焦 + 单手「全景 / 返回」记忆胶囊**：
  - 将低倍放大判定由写死 `ZOOM_TAP_MIN = 0.7` 升级为**屏幕实际格径** `snap.gridPitch * zoom < 22dp`（适配不同尺寸棋盘与分辨率）；
  - **智能放行规则**：若玩家当前已有选中颜色，且点击的是一整片 `≥ 4` 格相连的同色匹配空洞（不存在误触风险），直接响应落子，不强行中断并放大；
  - 触发自动放大时，由硬切 `1.0` 改为 `220ms ease-out` 平滑缩放至目标格径（约 `1.15x`）并居中点击格；
  - 只要 `cam.zoom > fitZoom + 0.1`，盘面右下角（托盘带上方、距右缘 `20dp`）轻浮现单手小胶囊`全景`（触控热区 `72×48dp`）；点击记忆 `(focusX, focusY, zoom)` 并 `220ms` 平滑缩回 `fitZoom`，胶囊切为`返回`（保留 `4s` 或直到点击远区），再点一键飞回局部作业点。

### 3.2 锚点流转、智能续选与取回减税（`DEC-1 / DEC-2` 定稿版）

#### 1. `DEC-2` 4 级智能续选决策树（默认开启，设置可关）

**铁律：绝不代玩家执行任何不可逆写入（落子 / 取回永远由玩家点击触发）；自动预选必须延迟 `~160–200ms` 待本批飞行与落座队列排空后再软切入（过关 `level-clear` 或单色齐备光带期间禁止预选）；玩家可随时 0 成本互斥换选。**

- **路径 A · 有效落子（`tray` 落子或 `board` 直填）清空当前锚后**：
  1. **同色残余保持**：原组还有未填尽珠子 → 保持原锚不变；
  2. **托盘可落位顺延**：扫描托盘现有颜色集合，筛出**此刻盘面存在至少 1 个同色 `empty` 空格**的颜色集合 `actionableColors`：
     - 仅有 `1` 色可直接落位 → 飞行收尾后软抬起该托盘色块；
     - 有 `> 1` 色可直接落位 → 优先软抬起**拥有距离刚刚落子坐标最近空格**的托盘色块（视线与拇指留在同一局部区域）；
  3. **收尾单组软提示**：若托盘全空且全盘只剩最后 `1` 组错位珠（且至少部分在可视窗内），轻量高亮或预选该组；
  4. **无确定下家回 `none`**：托盘内所有颜色此刻在盘面均 `0` 空格 → 锚回 `none`。
- **路径 B · 取回入槽清空 `boardSelected` 后（黄金连招补充）**：
  - 仅当**刚因取回而新露出的盘面空格底色 `C_hole`，恰好存在于托盘当前持有的颜色中**时，在入槽飞行结束瞬间自动软预选托盘里的 `C_hole`（玩家原地再点刚露出的空洞即可完成“搬开 → 秒填”连招）；否则一律回 `none`，绝不乱选无关颜色。

#### 2. `DEC-1` 取回入托盘减税（已拍板 `2A + 2C`）

- **`2A` 扩大托盘入槽热区**：`boardSelected` 激活时，点击**托盘面板内任意空白背景区域**（不再强求点中 `30px` 空槽本身）即可触发取回入槽；点击 `holding` 珠仍按既有互斥规则换选。
- **`2C` 直填优先 + 二次轻点智能入槽**（同步修订 `§8-6` 同珠幂等裁定与单测）：
  - **若盘面当前存在该色 `empty` 空格（可直填）**：二次轻点已抬起的错位豆不入托盘，而是闪烁提示盘面那个可直填空格提醒直填（防误把可直填珠收进托盘）；
  - **若盘面当前 `0` 空格（必须借托盘中转）**：二次轻点已抬起的错位豆直接触发微弧飞入托盘，手指全程不离开棋盘；
  - **满槽部分收纳闭环**：若托盘只剩部分空位，按既有消费序前缀收纳后剩余珠保留 `boardSelected`；若此时托盘已满（`0` 空槽）且玩家再次轻点，触发**满槽呼吸告警 + `sfx_tray_full` + 高亮 `trayActionableMask`** 引导先清槽。

### 3.3 大盘 Focus Dim 与双向视觉桥（Blit 原生零 Graphics 增量版）

1. **只读比特掩码投影（Zero-Allocation）**：
   - 在 `BeadsSnapshot` / `snapshot-projection.ts` 新增两个 `32-bit` 整型掩码（基于现有 `colorIdx <= 16`）：
     - `emptyColorMask`：当前盘面上至少存在 1 个 `empty` 格的颜色 bit 集；
     - `trayActionableMask`：`trayColorMask & emptyColorMask`（托盘中“此刻点击即可直接落位清槽”的颜色 bit 集）；
   - 运行时仅做整数位与，每帧零新数组、零 `Set`。
2. **托盘侧“可直清”微呼吸徽标**：
   - 对命中 `trayActionableMask` 的托盘色块组首槽，右上角绘制 `4px` 暖白/目标亮色微光点（`pulse` 周期 `1200ms`，`α 0.55~0.95`；`reduceMotion` 静态 `0.85`）。
3. **盘面 Focus 双向视觉参数（Blit 原生调制，0 新增矢量遮罩矩形）**：
   - **非目标格柔和退让（零 `Graphics` 开销）**：禁止在 48×48 大盘逐格画 `builder.rect` 遮罩；直接在 `drawTargetTile` / `drawFilledBead` 的 **tint-blit 颜色调制参数**中，对非目标珠与非目标底格向暖白底色混入 `26%` 退让（约 `120ms` 平滑过渡，与 `DEC-2` 软切换齐步），**0 新增图元、0 新增 drawcall、真机稳守 60fps**；
   - **目标 `empty` 空格呼吸环**：仅对 `cell.state === 'empty' && cell.colorIdx === activeColor` 的空格，走 `drawStateRing` 叠绘同色 `endpointOf(inks, activeColor).lit` 细呼吸环（线宽 `2.0dp`，`α 0.45~0.90` 周期 `1100ms`；`reduceMotion` 固定 `0.75`）；
   - **0 空格“挡路豆”轻提示**：若选中的是 `tray` 锚，且 `(emptyColorMask & (1 << activeColor)) === 0`，对底色为 `activeColor` 但被异色错位珠占据的格给出极轻外沿脉冲提示“搬开即露洞”。
4. **屏外目标微方向箭头**：
   - 放大状态下若 `activeColor > 0` 的全部目标空格，或终局剩余 `≤ 5` 颗错位珠**全部位于可视视口之外**，在视口四边内缩 `28dp` 处指向最近目标方位显示同色微箭头（点击后 `240ms` 平滑平移相机居中到最近目标）。

### 3.4 拼豆 ASMR 感官节拍器与现网 3 处“哑巴”修复

调度完全位于表现/派发层（`effects-dispatch` / `AudioScheduler`），不污染玩法核心状态，单测断言的 `bead:placed` 事件序逐字节保持不变：

1. **批量落子瀑布声 + 五声音阶（严格对齐落地时刻与 `200ms` 预算）**：
   - 取消脱离视觉的固定 38ms×8=304ms 序列；音效触发时刻严格绑定每颗珠的**真实触底时刻**（`flightMs + landOffsetMs`）；
   - 通过 `AudioScheduler` 最小发声间隔地板 `~35ms` 自动做节拍抽稀，在整批 `150–220ms` 窗内稳定奏出 **4–6 记** 清脆 `AUDIO_CLIP_PLACE`，且**最后一音精准卡在末珠触底压下那一帧**；
   - `playbackRate` 映射五声音阶（`[1.0, 1.122, 1.260, 1.498, 1.682, 2.0]`），零新增音频资源；`2.5s` 连续操作窗内起始音阶顺延半档，停顿超时 `> 2.5s` **静默平滑回落**（普通模式不播负向 `combo_break`）；
   - 触觉配节拍：单批首拍、每间隔 `2` 颗及末珠触底拍触发 `light` 轻震，兼顾爽感与微信真机性能。
2. **补齐 `board:selected` 轻吸起音**：
   - 在 `attachAudioCues` 补接 `board:selected` 监听，播轻快“吸起/咔哒”音（可复用 `AUDIO_CLIP_SELECT` `1.12x` 变体）。
3. **补齐 `_maybeColorCue` 单色齐备和弦高潮（等末珠触底再触发）**：
   - 将现网让位门 `_colorWavePendingIdx` 扩展至 `pulse` 档与和弦音效——不再在 `bead:placed` 第 0ms 抢跑，而是**等本色最后一颗飞珠触底瞬间**同步引爆单色光带扫过 + 清脆和弦音 + `medium` 触觉震动。

### 3.5 首关 15 秒零文字 3 步软引导脚本

**现网根因**：旧引导（`ONBOARDING_ENABLED = false`）基于退役供料模型编写，且 `beads-game.ts:3172` 首颗落子即置位 `onboarded: true`，无法教会“满盘 0 空格 → 挖第 1 个洞 → 盘内整片直填”。

**新版 3 步无锁死软引导（`onboardingStep: 0 → 1 → 2 → done`，零霸道弹窗）**：
- **Step 0（建洞认知 · 约 4s）**：高亮第 1 关预设起步点——盘面 **1 组由 2~3 颗 `A` 色错位珠（底色为 `B`）组成的簇**（微跳脉冲 + 手指点击示意环）；*其它合法操作全程不锁死*。
- **Step 1（取回露洞 · 约 4s）**：点起该组 `A` 色豆后，托盘空槽泛起呼吸边框并配轻量弧线（同时兼容 `2C` 二次轻点飞入），珠子飞入托盘瞬间，**盘面立即露出第 1 块清晰 `B` 色空洞**。
- **Step 2（体验盘内整片直填 · 约 5s）**：立即脉冲圈住盘面上盖在别处的 **`B` 色错位豆簇** → 点起后与 `B` 色空洞同步呼吸 → 点空洞触发 **微弧飞跃 + 蛇形错峰落座 + 五声音阶连响**。
- **完成与单测兼容护栏**：完成首次瀑布直填（或自主完成 ≥ 3 组且 ≥ 6 颗归位）后落盘 `onboarded: true`，并在设置留“重看演示”；无存档构造（`save = null` 的单测默认路径）下保持不阻塞既有单测。

### 3.6 「烫熨融合成型」3 段式 1400ms 收尾仪式（零新贴图/零 Shader 版）

**架构约定**：复用现有 `level-clear` 与 `waveProgress` 延迟门（`state.ts:427`），**严格等待最后一颗飞珠触底后点火段 1**，不新增 `BeadsPhase` 状态位；且**零新增贴图、零自定义 Shader**。

| 阶段 | 时间轴 | 画面与资产复用方案 | 音震与 `reduceMotion` 退化 |
|---|---|---|---|
| **段 1 · 全景就位** | `0–300ms` | 若终局处于局部放大态，先平滑拉回 `fitZoom` 居中展示完整图案；清零全部状态环与 Focus 退让。 | 轻准备质感；`reduceMotion` 仅做 `0ms` 瞬时复位到全景。 |
| **段 2 · 助烫纸扫光与无缝融合** | `300–1050ms` | 45° 半透明磨砂“助烫纸”暖光带（底罩 `α 0.22` + 暖白扫光锋线）斜扫全盘；光带扫过前沿后的格直接切换主包已有 **`maskGauge: 'holeless'`**（消除珠孔），并在 `120ms` 内将绘制尺寸由 **`BEAD_CELL (30px)`** 平滑微胀至 **`BEAD_PITCH + TILE_BLEED * 2 (33px)`**（消除 2px 缝隙，融成一体像素画）。 | 轻柔“嘶——”热烫音，扫完落一声清脆“叮！” + `success` 震动；`reduceMotion` 改为 `400ms` 静态暖光晕与平滑去缝。 |
| **段 3 · 定型共赏** | `1050–1400ms` | 整幅融合画作轻抬一次（`1.00 → 1.04 → 1.00`）伴轻星屑；结算木牌自底部缓升，**上方完整留白展示定型作品**直通展厅/海报分享。 | **快进**：`300ms` 后任意点击立即跳至定型展示态。 |

### 3.7 非阻塞分路径「轻抛微弧飞入」规格（`DEC-3` 新增）

**4 条架构铁律**：① 数据第 0 帧即提交（复用 `glHidden` 机制，落位到达前目标格暂隐，玩家第 50ms 即可继续操作绝不卡手）；② `FeedbackFx` 预分配定长飞行池 **`FLIGHT_POOL_MAX = 32`**（热路径零 GC，超额直走原地落座，多批飞行并发重叠不互截）；③ 飞行层在 `drawGrid` 和 `drawTray` **之后**调用 `drawFilledBead` 绘制（走现网 tint blit 通道防托盘遮挡，零新增纹理）；④ `reduceMotion` 开关下直接跳过抛物线弧线退化为轻量原地出现。

| 飞行路径 | 动效形态与尺寸插值 | 时长与错峰节奏 | 屏外边界退化策略 |
|---|---|---|---|
| **① 盘面 → 托盘**（配合 `2C` 取回） | 从盘面抬起坐标顺势轻抛入托盘目标槽，绘制尺寸由 `gridCell` 平滑插值到 `TRAY_SLOT`，到达瞬间接轻压回弹 | 单颗 `160–190ms`；多颗总错峰 `≤ 60ms`（整批 `≤ 220ms` 封顶） | 托盘常驻屏内，起点若在大盘边缘屏外则从视口内近缘平滑切入或直接落槽 |
| **② 托盘 → 盘面**（归位与 `DEC-2` 衔接） | 从托盘块尾出发拉出短弧飞入目标空洞，尺寸由 `TRAY_SLOT` 插值到 `gridCell`，触底瞬接 `fillPopEnvelope` | 单颗 `140–170ms`；`N > 6` 时整串错峰压在 `70–90ms` 呈丝滑珠流 | 若目标格在大盘可视窗外，屏外格瞬落、只飞屏内目标格 |
| **③ 盘面 → 盘面**（盘内整片直填） | 起点终点同在屏内时，按 `planConsumeOrder` ↔ `planGroupFill` 一一配对沿低拱弧线（`arcHeight = clamp(dist * 0.18, 18, 64)`）磁吸跃迁 | 单颗 `140–180ms`；落点同时刻联动触发 §3.4 五声音阶 | **起点已被拖出屏外时**：严禁远距离屏外硬飞，自动无缝退化回现网 `22px` 竖直下落 |

### 3.8 封箱金样与单测零回归红线

1. **封箱快照逐字节零漂移**：在**静态未选中 + `fitZoom` 默认帧 + 无飞行动画**状态下，Focus Dim 调制参数、托盘可落位呼吸点（仅在存在动作或按开关启用时投影，或由封箱门控制默认兼容口径）、全景记忆胶囊及飞行池**不得产生任何额外渲染图元**，确保已有封箱金样基线测试 100% 通过。
2. **核心单测零误伤**：`save = null` 构造默认关闭引导拦断门；`bead:placed` 等玩法总线事件发包时序与载荷契约逐字节不变；`2C` 对 `§8-6` 的修改通过单独显式单测与文档变更单同步迁移，不静默破坏旧测试语义。

---

## 四、分阶段体验与玩法优化路线

### 4.1 Phase 1 · 心流交互闭环与手感三件套（第 1–2 周）

1. **Blit 原生双向视觉桥与 Focus Dim（`TODO-FLOW-01`）**：实现 `emptyColorMask` / `trayActionableMask` 位掩码投影、托盘可直清呼吸点、匹配空格呼吸环与 tint-blit `26%` 暖化退让（零新增 `Graphics` 矩形）。
2. **落地同钟 ASMR 五声音阶与 3 处静音修复（`TODO-FLOW-02`）**：按 `flightMs + landOffsetMs` 与 `~35ms` 抽稀触发五声音阶、`board:selected` 轻吸起音、让位门扩展至 `pulse` 单色齐备光带 + 和弦音震。
3. **单手大盘相机 6 态升级（`TODO-FLOW-03`）**：`applyPinch` 双指中点缩放 + 退单指防抖、惯性平移与 `BrakeSwallow` 刹停吞 tap、`gridPitch * zoom < 22dp` 智能阈值与右下角单手「全景 / 返回」记忆胶囊、屏外目标微方向箭头。
4. **非阻塞分路径「轻抛微弧飞入」（`TODO-FLOW-04`）**：落地 `FLIGHT_POOL_MAX = 32` 定长飞行池与 3 路径差异化微弧，串联 `colorCue` 与 `level-clear` 触底点火门。
5. **`DEC-1 (2A+2C)` 取回减税 + `DEC-2` 智能续选（`TODO-FLOW-05`）**：扩大托盘空白热区、`0` 空格二次轻点直飞托盘、160–200ms 延迟软切与“取回露洞秒衔接托盘同色”黄金连招。
6. **首关 15 秒零文字 3 步软引导（`TODO-FLOW-06`）**：按“建洞 → 取回露洞 → 瀑布直填”重构 3 步无锁死软引导并开启 `ONBOARDING_ENABLED`。

### 4.2 Phase 2 · 拼豆仪式感、真采样音色与心流校准（第 2–4 周）

1. **「烫熨融合成型」3 段式高潮演出（`TODO-AV-01`）**：落地 `0–300–1050–1400ms` 助烫纸扫光 + 复用 `holeless` mask 与 `30→33px` 无缝融合（支持 `300ms` 后快进）。
2. **ASMR 真实采样音色升级（`TODO-AV-02`）**：替换 `audioAssets.ts` 占位音效为高质感塑料珠拨动、嵌入咔哒声、单色和弦与熨烫“嘶——叮”短采样，严控包体红线与 `≤ 3 Hz` 可听频闪规则。
3. **近色智能辅助与曲线抹平（`TODO-LV-01~04`）**：处理 **24 关 `ΔE < 28`** 近色风险与 **19 处 `> 1.70×` 锯齿断点**，把 `ghostSymbol` 升级为近色关轻量快捷辅助，并解耦普通关倒计时焦虑。

### 4.3 Phase 3 · 长线收藏、轻社交互动与商业化放大（第 4–6 周）

1. **「我的拼豆展厅」与一键成品海报（`TODO-MT-01/02`）**：主菜单按章节陈列已烫熨完成的像素画作（支持切换已解锁珠面材质预览、查看首次通关用时/星级），一键导出成图分享微信好友/朋友圈。
2. **「禅意解压模式（无倒计时）」副模式（`TODO-MT-03`）**：作为已通关卡重玩或独立轻量休闲开关，去除倒计时压力专注拼豆与 ASMR（不冲击主线星级门票平衡）。
3. **每日同图挑战 + 好友榜闭环（`TODO-MT-04`）**：落地每日精选同图挑战 + 7 日内连胜激励，并对接 `ADR-0035` 开放数据域好友榜。
4. **正向 IAA 闭环补强（`TODO-MT-05`）**：过关 **2× 领豆** 激励视频（协同 `CLEAR_COIN_REPLAY_DAILY_CAP`）、高阶材质 **单局体验卡** 及自然断点温和插屏频控。

---

## 五、可执行 TODO List（v3 实施蓝图 Track 分组跟进）

### Track A · 心流交互闭环、飞行池与新手止血（P0 最高优）

- [x] **TODO-FLOW-01**：实现「Blit 原生双向视觉桥与 Focus Dim」：`snapshot-projection.ts` 增设零分配 `emptyColorMask` / `trayActionableMask`；托盘可直清色块微光点；匹配 `empty` 空格呼吸环 + 0 空格挡路豆提示 + **tint-blit `26%` 暖化退让（`120ms` 过渡、零新增 `Graphics` 矩形、静态默认帧 0 漂移）** `[遵循 L5 / 零分配]`（已落地 WXG-T-1146 / `84d49190`）。
- [x] **TODO-FLOW-02**：重构「落地同钟五声音阶节拍器」并修复 3 处静音缺口：音效绑定 `flightMs + landOffsetMs` 真实落地时刻经 `AudioScheduler` `~35ms` 抽稀在 `150–220ms` 奏出 4–6 记五声音阶 + 间隔 `light` 震动；补接 `board:selected` 轻吸起音；将 `_colorWavePendingIdx` 让位门扩展至 `pulse` 档与单色和弦 + `medium` 触觉，等末珠触底再触发；普通模式断窗静默回落（已落地 WXG-T-1147 / `f7506fb8`）。
- [x] **TODO-FLOW-03**：上线「单手大盘相机 6 态状态机与全景胶囊」：双指中点焦点缩放与退单指防抖；带 `60–80ms` 采样与 `BrakeSwallow` 刹停吞 tap 的惯性平移；屏幕格径 `gridPitch * zoom < 22dp` 聚焦阈值 + `≥ 4` 格同色空洞智能放行 + 右下角单手「全景 / 返回」记忆胶囊 + 屏外目标边缘微方向箭头（点击居中）（已落地 WXG-T-1148 / `4d9dbd01` + `3c65ad04` + `abd52270`）。
- [x] **TODO-FLOW-04**：实现「非阻塞分路径轻抛微弧飞入飞行池」：`FeedbackFx` 增设 `FLIGHT_POOL_MAX = 32` 定长零分配飞行槽，支持盘→托（`160–190ms`）、托→盘（`140–170ms`）、盘内直填低拱弧线（`140–180ms`）与屏外退化；`play-page.ts` 顶层 blit 渲染并复用 `glHidden`；串联 `colorCue` 与烫熨触底点火门。
- [x] **TODO-FLOW-05**：落地已拍板 `DEC-1 (2A+2C)` 与 `DEC-2`（默认开启可关）：扩大托盘空白入槽热区 + 盘面 `0` 空格时二次轻点已抬起错位豆直飞托盘 / 有空格时闪烁提示直填 + 满槽部分收纳告警；落子及**取回露洞**清空锚后延迟 `~160–200ms` 执行 4 级智能软续选 `[同步更新 §8-6 裁定与对应单测]`。**落地记录（WXG-T-1151，2026-12-03，Trae 会话；已按交接包 spec 契约对齐）**：2A = `_routeTap` 面板空白带（`hitTrayPanel(x,y,rows,width)` 同读 `trayLayout` §3.4 真源）；2C = **触摸路由层** `BoardTapRouter.routeGridCell` 三分支（`armDirectFillHintForColor` 闪烁 / `triggerTrayFullAlert` 告警 / 直收入槽复用 FLOW-04 飞行池），`selectBoardBead` 低层保持幂等；DEC-2 = 新建纯函数决策器 `systems/smart-select.ts`（`decideSmartAutoSelectAfterPlace` 四级树 + `decideSmartAutoSelectAfterRetrieve` 黄金连招）+ `_armSmartSelect`/`_runSmartSelect` 延迟 `SMART_AUTO_SELECT_DELAY_MS = 180ms`（§3 已登记，含 `TRAY_FULL_ALERT_MS = 500` / `DIRECT_FILL_FLASH_MS = 900` / `SMART_AUTO_SELECT_DEFAULT = true`）+ 光带/飞行延后门 + 设置 `smartAutoSelect` 默认开可关（save-schema 逐字段降级不 bump）；§8-6/§2.1/§2.4 修订 = `input-control v2.17`；判据 = 新增 `smart-cadence.test.ts` 21 例覆盖 spec §6 八场景 + `selection-anchor.test.ts` 幂等例恢复（beads 全量 2001/2001 绿）。
- [x] **TODO-FLOW-06**：重做「首关 15 秒零文字 3 步软引导」（建洞 → 取回露洞 → 瀑布直填），修订 `onboarded` 退场门条件并恢复 `ONBOARDING_ENABLED`，保证 `save = null` 单测路径零拦断`[需先确认 ux-spec §1 验收口径]`。（已落地 WXG-T-1153 / `7003627f`，Neon 一轮盲审 PASS 收口：动态算法起点不改 `L00001.json` + 仅首关 `id===1` & `save!==null` 触发 + 首次直填/自主 `≥3 组且 ≥6 颗`/过关兜底退场 + 引擎 API `resetOnboarding()` + `ux-spec §1/§6.1/§6.3` K-053 回写）。

### Track B · 相机稳定性、飞行池验证与真机压测（P1）

- [x] **TODO-UX-01**：补充 `board-camera.ts` 双指中点焦点缩放（`applyPinch` 反向 offset 补偿 + 4 格 `clampCamera`）与退单指状态切换全覆盖单测。（已落地 WXG-T-1155 / `f07c2a61`，盲审 PASS 收口：`board-camera.test.ts` 追加 19 例 A1–A6 / B1–B5 / C1–C6 / D1–D2；侦察出的跨相位相机 bug 另由 WXG-T-1156 / `4ea779a7` 修复并盲审 PASS。）
- [x] **TODO-UX-02**：补充 `BoardCameraController` 惯性衰减、`BrakeSwallow` 刹停吞 tap、`< 22dp` 阈放行与「全景 ↔ 返回」记忆栈边界用例测试。
  - 落地：WXG-T-1157（2026-12-03），新增 `games/beads/tests/camera-feel.test.ts` 22 例（G1–G5 / B1–B5 / Z1–Z6 / M1–M6），两轮盲审后 PASS。
  - 遗留闭环：侦察裁定的 Q1（滑行贴边仍吞点击）与 Q2（聚焦补间中途点全景记下中间视角）已由 **WXG-T-1159**（2026-12-03，`655e1bea`，盲审 PASS）修复；`games/beads/tests/camera-glide-panorama-fixes.test.ts` 8 例覆盖，`input-control.md` 升 v2.19。
- [x] **TODO-UX-03**：完成 32×32~48×48 大盘下 Focus Dim（Blit 调制）、`FLIGHT_POOL_MAX = 32` 与 `trayActionableMask` 渲染通道的逐帧耗时基线对照，确认零 GC 分配与封箱金样快照零漂移。
  - 落地：WXG-T-1162（2026-12-04，两轮独立盲审 PASS 收口，`92bc8e78`+`e5eaec2a`+`41a6cfd8`+`2ffa05aa`）。收口 `play-page.ts` H1（`beadDraft` 复用）/ H2（落盘飞行包围盒短路）/ H3（托盘 3 草稿槽 + `flightPopScratch`）并同步 Cocos 镜像；新增 `tools/scripts/beads-ux03-bench.mjs`、`games/beads/tests/ux03-render-baseline.test.ts`（21 例覆盖 S1–S6）与 `production/qa/beads/ux03-large-board-perf-baseline.md`；20 组大盘×通道命令分项优化前后逐字节恒等，SYN-48² Focus Dim GC 总耗时 −36%~−43%，`ui-golden` 13 态与 `bead-style-seal` S3 四腿零修改夹具全绿。
- [ ] **TODO-UX-04**：补齐真机（iOS / Android 微信小游戏）大倍率下触控采样率与 `ShellPerfProbe` 帧间隔压测取证，验证惯性、飞行池叠加与高频短震不掉帧。
  - 仪表与规程已落地：**`WXG-T-1163`**（`5ac6e1dd`，2026-12-04 第 1 轮盲审 **PASS**）：补齐 `InputManager.moveEventCount`（零分配不动 L0 契约）、`ShellPerfProbe` 正交压测会话、`globalThis.__ux04` 免日志抄录柄、单测及真机压测规程 `production/qa/beads/ux04-device-stress-protocol.md`；真机实测读数 `[待真机回填]`（物理 iOS / Android 预览回填后再闭环勾选并按 K-225 评估是否另立短震降级单）。

### Track C · 「烫熨」高潮仪式与 ASMR 音色资产（P1）

- [x] **TODO-AV-01**：实现过关 3 段式 1400ms「烫熨融合成型」收尾演出（复用 `waveProgress` 门且等末珠触底点火：全景复位 → 45° 助烫纸扫光并切换主包已有 **`holeless` mask + `30→33px` 无缝融合** → 轻抬定型与底部木牌共赏，支持 `300ms` 后快进与 `reduceMotion` 退化，**零新增贴图/Shader**）`[需先对齐 ux-spec & art-bible]`。
  - 落地：WXG-T-1164（2026-12-04，两轮独立盲审 PASS 收口，`b0188b43`+`919865b8`+`6b0ee766`+`82394ca8`）。3 段式 1400ms 烫熨融合成型（双臂 `holeless` + `30→33px` 闭缝 + `1.04×` 轻抬星屑 + 300ms 快进防穿透 + D1=400ms、`clear:scrim` 演出期抑制、保留居中木牌）与 Cocos 镜像同步落地；新增 `games/beads/tests/iron-finale.test.ts`（22 例），金样锚定 `919865b8`（仅 `clear` 更新，其余 10 帧零漂移）；定向 9 文件 179/179、`verify` 26/26 PASS；遗留 `effects-dispatch` 与 `onIronDing` 双响已转入 `TODO-AV-02`（`WXG-T-1165`）一并去重。
- [x] **TODO-AV-02**：升级 `games/beads` 音频资产管线，引入高质感拼豆塑料碰触、落座咔哒、单色和弦与熨烫“嘶——叮”ASMR 短样本，严控单条时长、解码内存与主包体积红线。
  - 落地：WXG-T-1165（2026-12-04，两轮独立盲审 PASS 收口，`d08db16a`+`03f6d169`）。确定性物理建模离线 DSP（Modal+Biquad+早反射+`sfx-raw` WAV 覆写轨）+ 真 `lame` 3.100 96 kbps 重产 21 条非静音 SFX（base64 112.7 KB ≤ 120 KB、PCM 990.2 KB ≤ 1.2 MB），原子批 `AUDIO_CLIP_TOTAL` 20→22（+`sfx_iron_steam` 750ms / +`sfx_color_complete` 400ms），`onIronDing` 独占去重；新增 `games/beads/tests/audio-asmr-assets.test.ts`（15 例），定向 8 文件 156/156、`verify` 26/26 PASS；真机 `[R]` 与人耳 `[P]` 仍留挂起。
- [x] **TODO-AV-03**：扩展普通关卡音频调参表（五声音阶倍频表、`2.5s` 连续窗口基准音抬升策略、断窗静默回落与 `~35ms` 抽稀阈值）并守住 `AUDIO_HEARABLE_FLASH_HZ` 红线。
  - 落地：WXG-T-1166（2026-12-04，一轮独立盲审 PASS 收口，`8aa0d658`）。只读调参表 `NORMAL_AUDIO_CADENCE`（8 档五声音阶尾值 `≤2.245` + `AUDIO_PLACE_SCALE_BASE_MAX=4` 留顶 3 档批内爬升 + AV-04 预留纯函数调制签名）、独立批次状态机与并发双槽游标（修 `<200ms` 连批漏计与 2.5s 超窗阶梯静默回落）、普通模式 `combo:break(timeout)` 派发层零声零震（总线不变，错色与冲刺照旧）、`AUDIO_HEARABLE_FLASH_HZ=3` 全周期机验（告急/拒绝/满槽/BGM 1000ms 窗 + 8 颗 35ms 抽稀与 `maxPerFrame=6`）；新增 `games/beads/tests/audio-cadence.test.ts`（15 例），定向 10 文件 159/159、`verify` 26/26 PASS。
- [x] **TODO-AV-04**：打通按珠面材质主题（木质/水晶/磨砂）差异化微振动强度与音色微调的可扩展表设计。
  - 落地：WXG-T-1167（2026-12-04，一轮独立盲审 PASS 收口，`213a748c`）。4 款现役珠面（`facet-4` / `matte` / `jelly` / `pearl`）深冻结纯数据可扩展表 `BEAD_MATERIAL_FEEDBACK_TABLE`（未知/池外/原型污染键安全回落 `facet-4` 恒等，自定义表扩展零改代码），打通 `GameSettings.sfx` / `SfxOpts` / `_sfx` 的 `volume` + `rate` 透传（物理接触双音 `sfx_place` / `sfx_select` 含盘选 `1.12×` 叠乘，倍频硬钳 `[0.75, 2.40]`、音量钳 `[0.5, 1.0]`，其余 clip 零调制），接入 WeChat `vibrateShort` 安全双维微震（`light`/`medium`/`null` + `hapticBeatStride`）与实时 `beadStyle` 下一拍生效并同步 `audio-events.md §3.2`；新增 `games/beads/tests/bead-material-feedback.test.ts`（14 例）并扩展 `effects-dispatch.test.ts`（21 例），定向 9 文件 166/166、`verify` 26/26 PASS。

### Track D · 关卡心流与近色质量收敛（P1）

- [x] **TODO-LV-01**：清理 `level-flow-calibration-report-20261130.md` 标出的高风险关：优先处理 **24 个 `ΔE < 28` 近色风险关**与 **19 处章内耗时跃迁超 `1.70×` 锯齿断点**。
  - 落地：WXG-T-1168（2026-12-04，一轮独立盲审 PASS 收口，`6aec14c3`+`7f8b215d`）。基于 2026-12-04 全库 207 关实测基线完成四维收敛：10 关 `ΔE < 22` 高危近色清零（8 关补单关 `artkal-s` 色码 + 2 关换近色码，全库 198 新口径关 `closePairs22=0` 且 `minDeltaE ≥ 22.1`，T0/T1 132 关 `closePairs28=0`，不动 `palette.json`/`mandala`/`A01`/金样）；4 关孤立碎点按 K-239 合并清零（`islandRatio ≤ 0.51%`，`N`/`C`/`tier` 严格守恒、`misplaced` 甲重建+多重集守恒 K-222、`beads-bot` 重算定价）；14 章（`A02–A11/A15/A19/A21/A22`）前 8 关按 `(tier, t2)` 升序重排并同步 `manifest.json` `order`（`contentVersion` 207→208）与 `singles/L*.json` `id`（跨两档断崖 2→0、普通 `>2.00×` 8→0、A02–A22 普通最大 1.89×、BOSS 最大 2.49×、`ARCS.levelRefs` 单段连续零破坏、v5 存档零损）；门禁⑪⑫分层硬闸上线并剥离 `peakTrayUsed12` 噪音，新增 `production/qa/level-flow-calibration-report-20261204.md`（导出 47 关非 A01 + 2 关 A01 的 `TODO-LV-02` 近色触发集）与 `games/beads/tests/level-flow-quality.test.ts`（9 例），定向 8 文件 146/146、`verify` 26/26 PASS。
- [x] **TODO-LV-02**：评估完成（2026-12-05 真关预览量化 + 用户拍板）：**不采纳**自动浅显示／对局快捷钮——现有符号通道真机尺度收益≈0（符号 8.3/4.8 设计像素、对坑底 WCAG 1.29:1、仅单侧空槽），且常驻符号影响版面显示；维持设置手动开关现状。备选提示方案见下条留档。
  - **备选提示方案（2026-12-05 分析留档，未立项）**：A 按需放大镜提示（长按珠/空槽弹放大气泡：放大色块+色名+符号，零常驻噪声、成本小）；B 色觉辅助调色板（复用换肤管线加一套 CVD 安全配色，零符号、对多数色觉障碍有效）；C 双侧符号模式（opt-in，托盘+盘珠双侧高对比符号 ≥50% 珠面，Two Dots/UNO 式真双编码，成本最高）；D 门禁提档治源（门禁⑪ ΔE<22→<28、49 关重配色，对色觉障碍无效仅利普通低视力）。未来若立项推荐 A+B 组合，C 留作完整无障碍里程碑；依据见会话预览量化与 GMTK/Two Dots/UNO 最佳实践对照。
- [x] **TODO-LV-03**：在选关九宫格与关卡详情木牌暴露**难度角标**（简单/标准/挑战/BOSS）与颜色数/总珠数预期，并降低普通关前半程倒计时视觉焦虑 `[需确认 level-detail-spec]`。
  - 落地（2026-12-05/06，**WXG-T-1179**，`de1ce7b3` + `40d2842c` + `d83ff307`，Qoder 盲审 **PASS** `0c874256..44c79386` + 4 条 P2 全闭）：选关九宫格图案槽右上角内挂难/超难角标（`DIFFICULTY_TIERS.LABELS`）、详情木牌橱窗补颜色数/总珠数预期行、普通关前半程倒计时切换低饱和哑色（对比度 4.63:1 达 WCAG AA）；2026-12-06 真机扫码三项目检（角标/详情说明行/前半哑色）全过，真机新发现的告急混音另立 `WXG-T-1183` 已收口；本次 review 补勾。
- [ ] **TODO-LV-04**：基于真机/外部玩家首通 `t_act` 样本完成全池倒计时二次校准（重点排查 `LEVEL_TIME_MAX` 2500s 开发暂放宽值收敛为上线产品阈值）`[需先开 §3 变更单 / 用户拍板]`。
  - 进度（2026-12-06，WXG-T-1180）：**开闸批已落、定案待样本**——采集通道（事件五字段 + `TimingSampleRing` + `__lv04` 抄录柄 + analytics 透传，`b78f91a5`）、样本台账与真机规程（`timing-samples.jsonl` 45 条内部读数迁入 + BLOCKED 回填表，`c48715f8`）、分析器升级（阈值/斜率提案/越界计数 + `--apply` 机械闸 + selftest 11 例，首版基线报告，`3c8be4fc`）、§3 变更单草案（候选顶普通 600s / BOSS 1200s，`5b47042b`）均入库（收尾取证 `2aabdc68`，`verify` 26 PASS / 0 FAIL）；真机样本解除条件 = AppID + 开发成员权限 + iOS/Android 各 ≥1 台（规程 §0），过 §3 门槛后才进定案批（另领号）。
  - 进度（2026-12-06，WXG-T-1184）：**先行收敛批已 PASS 收口（`810e724c` + `8961cda2`，二轮独立盲审零缺陷）**——结构硬顶 `LEVEL_TIME_MAX` 由 2500→1200s、派生 `REPLAY_SEEK_MAX_MS` 由 2500000→1200000 收敛，追平 2026-12-02 既有 §3.5/§3.7 三处现役定价参数进 `check:frozen-values` A 面硬守（A 面 64 项全绿），并消除 `calibrate-level-timing.mjs` 2500 硬编码与边界钳位缺陷（selftest 15/15、定向 vitest 130 passed、`verify` 26/26 PASS）；普通关 600s 分档顶与 207 关重标定定案批仍待真机样本解锁。

### Track E · 长线留存、展厅与商业化放大（P2）

- [x] **TODO-MT-01**：设计并实现「我的拼豆展厅（Gallery）」主菜单子页：展示已烫熨定型图鉴、材质预览切换、收藏进度与首次完成纪念卡。
  - 落地（2026-12-06，**WXG-T-1186**，`58c14c05` + `e6bc3034` + `7b378792`，二轮独立盲审 **PASS 零缺陷**）：主菜单 CTA 右侧对称纸钮「展厅」（`x=586, 140×88`，5 态金样按用户裁定官采重抓并登记 §12）+ 双层纯观赏弹窗栈（`gallery` 3×3 开放章图鉴含总进度与章内收藏比 → `gallery-card` 首次完成纪念卡）+ `SAVE_VERSION` 6→7 `firstClearByUid` 首通纪念账与云同步 CRDT 合并（首通一次性写入不覆写、老档优雅降级「早期版本通关」）+ `drawBeadFace(..., ironed)` 无孔闭缝烫熨成品渲染 + 4 款正式珠面仅已拥有材质局部预览（不改全局 `settings.beadStyle`、未拥有锁态提示）；定向 12 文件 264 passed / 1 skipped、`verify` 26/26 PASS。
- [x] **TODO-MT-02**：新增成品海报一键生成与微信分享（复用离屏渲染导出成图 + `SocialPort.share`，附炫耀文案）。
  - 落地（2026-12-06，**WXG-T-1187**，`94ec3ea4`+`d8a2471e`，二轮盲审 **PASS**）：纪念卡双钮 + FinishPanel「炫耀」5:4 纯矢量离屏导出、`SocialPort` 分享同步、零框架改动/零金样漂移；定向 101/101、`verify` 26/26。
- [x] **TODO-MT-03**：落地「禅意无倒计时」休闲模式或通关画作无压重拼开关（与主线星级门票解耦）（WXG-T-1189 ✅，2026-12-06）。
- [x] **TODO-MT-04**：按 `daily-challenge.md` 落地轻量每日同图挑战 + 7 日内连胜奖励，并联通 `ADR-0035` 好友榜显示（WXG-T-1190 ✅，2026-12-06，二轮盲审 PASS）。
- [x] **TODO-MT-05**：增加正向激励广告位（过关结算 **2× 领豆**、高级珠面材质**单局免费试用**）与自然断点插屏频控，接入 `AnalyticsPort` 统计各点位转化漏斗 `[需先新增 §3 广告位常量]`（WXG-T-1191 ✅，2026-12-07，二轮盲审 PASS）。

---

## 六、核心验证指标（Playtest / 上线阶段对齐）

| 指标 | 当前状态 | 优化后阶段目标（验证依据） |
|---|---|---|
| **首关完成率** | 未开启引导 `[待真机]` | 上线 `TODO-FLOW-01` + `FLOW-06` 后 ≥ **92%** |
| **大盘（T2/T3）中途放弃率** | 大盘时长偏差最大 +57.8% `[待真机]` | 双向视觉桥 + 单手相机闭环 + 时长校准后下降 **35%+** |
| **大盘卡手与误触抱怨率** | 缩不回全景 / 批量静音 `[待真机]` | 6 态状态机 + 微弧飞入 + 智能续选 + ASMR 音阶落地后显著归零 |
| **次日留存率（D1）** | 待首发上线测量 | 展厅 + 海报分享 + 每日挑战上线后对标行业 IAA 益智类 **35%–40%+** |
| **激励视频人均日次（Ad View/DAU）** | 仅急救/扩容 4 场景 | 增加结算 2× 豆 + 材质试用后提升至 **3–5 次/日**（非强制打断前提下） |

---

## 七、变更与跟进记录

| 日期 | 变更摘要 |
|---|---|
| **2026-12-01（v1）** | 初版建档：完成拼豆/排序消除品类行业对标、诊断「千面拼豆」现状 10 项体验与机制问题，输出 3 阶段优化路线及 Track A–E 共 22 项可执行 TODO。 |
| **2026-12-01（v2）** | 基于代码逐行交互复审升级为心流修订版：撤回棋盘双击与通用 Undo 栈，修正惯性刹停吞 tap 与无打断边缘指引；新增现网 3 处“哑巴”缺口与 `zoom < 0.7` 单向陷阱诊断；补全第三章六大心流交互逻辑规格，重构 Track A 为 `TODO-FLOW-01~05`。 |
| **2026-12-01（v3）** | 吸收用户对 `DEC-1 (2A+2C)` 与 `DEC-2`（智能续选默认开启可关）拍板，纳入 `DEC-3` 非阻塞分路径「轻抛微弧飞入」（`FLIGHT_POOL_MAX = 32`），并落盘第三轮复审 6 项工程修补（延迟软切 + 取回露洞黄金连招、触底同钟五声音阶与 200ms 预算对齐、Blit 原生 Focus Dim 零新增矩形、`colorCue`/烫熨等末珠触底再点火、烫熨零新贴图复用 `holeless` mask、`< 22dp` 格径阈值与封箱/单测兼容红线），定稿为 `TODO-FLOW-01~06` 实施蓝图终稿。 |
| **2026-12-03（执行 · WXG-T-1152/1151）** | **TODO-FLOW-05 落地**（Trae 会话）：前置批 WXG-T-1152 清 HEAD 既有 18 红（debug 行泄漏 8 例迁移 + `STAR_TIER_K` 星级判据 2 例迁移 + 金样按 `66b0a714` 锚重抓 6 帧 + arc 名牌断言/powerups ΔM 夹具重跑回填 2 例）；本体 WXG-T-1151 = DEC-1 2A（`hitTrayPanel` 面板空白带等价 4b）+ 2C 三分支（闪烁 / `tray:full` 告警 / 直收入槽复用 FLOW-04 飞行池）+ DEC-2 智能续选（`SMART_AUTO_SELECT_DELAY_MS = 180ms` 入 §3、4 级决策树 + 黄金连招 + 光带延后重试门 + `smartAutoSelect` 设置默认开可关）+ `input-control v2.17` §2.1/§2.4/§8-6 修订 + `selection-anchor.test.ts` 旧幂等例重写 + 新增 6 例；beads 全量 1986/1986 绿、Cocos 镜像同批同步。**（2026-12-03 对齐重构批）** 按交接包 `production/specs/beads-flow-05-smart-cadence/spec.md` 契约严格对齐：常量全名 `SMART_AUTO_SELECT_DELAY_MS`/`TRAY_FULL_ALERT_MS`/`DIRECT_FILL_FLASH_MS`/`SMART_AUTO_SELECT_DEFAULT` 入 §3、新建纯函数决策器 `systems/smart-select.ts`、2C 三分支迁至触摸路由层 `BoardTapRouter.routeGridCell` 并恢复 `selectBoardBead` 低层幂等、`hitTrayPanel` 签名对齐、补 `FeedbackFx` 告警/直填引导 API + `BeadsSnapshot.trayFullAlertProgress` FX 分片投影 + `play-page` 常态零图元告警描边、新增 `smart-cadence.test.ts` 21 例覆盖 spec §6 八场景；beads 全量 **2001/2001 绿**、typecheck/`check:arch`/`check:frozen-values`/`framework:sync:check`/`cocos:check` 全绿、金样默认帧零漂移。FLOW-01~04 勾选状态由各自落库会话回填（本批仅动 FLOW-05 行）。 |

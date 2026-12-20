# 《千面拼豆》心流提示时间控制、道具升级与效果换皮体系规划（0–4 期总蓝图）

- **创建日期**：2026-12-20
- **关联任务号**：**`WXG-T-1319`**（规划延续；后续 0–4 期正式施工拆包时另领独立单号）
- **基线提交**：`a7b89f422e1f9220ae02647423724eed7550d443`（双档 A/B 闲置与落子提示已落码，默认启用 `'A'`）
- **状态**：用户已拍板定案 — **仅落方案文档，未修改任何业务代码或测试**
- **关联源码与文档**：
  - [games/beads/src/config/tuning/motion.ts](../../games/beads/src/config/tuning/motion.ts)（`HINT_STYLE_TIER` / `IDLE_HINT_STYLES` / `FOCUS_RING_STYLES` / `LOCATE_HINT_COOLDOWN_MS`）
  - [games/beads/src/config/tuning/gameplay.ts](../../games/beads/src/config/tuning/gameplay.ts)（`TIMER_URGENT_T` / `FLOW_COMBO_*` / `POWERUP_*` / `computeNormalLevelScore`）
  - [games/beads/src/config/tuning/daily-challenge.ts](../../games/beads/src/config/tuning/daily-challenge.ts)（16 枚 `CRAFT_STAMPS` 与每日备料）
  - [games/beads/src/config/arcs.ts](../../games/beads/src/config/arcs.ts)（大关章节与关卡节奏）
  - [games/beads/src/systems/idle-hint.ts](../../games/beads/src/systems/idle-hint.ts) · [smart-select.ts](../../games/beads/src/systems/smart-select.ts) · [powerups.ts](../../games/beads/src/systems/powerups.ts) · [combo-vfx.ts](../../games/beads/src/systems/combo-vfx.ts) · [daily-challenge.ts](../../games/beads/src/systems/daily-challenge.ts)
  - [games/beads/src/config/bead-material-feedback.ts](../../games/beads/src/config/bead-material-feedback.ts) · [skins/registry.ts](../../games/beads/src/config/skins/registry.ts)
  - [games/beads/src/game/beads-game.ts](../../games/beads/src/game/beads-game.ts) · [snapshot-projection.ts](../../games/beads/src/game/beads-game/snapshot-projection.ts) · [meta-save-schema.ts](../../games/beads/src/game/meta-save-schema.ts) · [meta-state.ts](../../games/beads/src/game/meta-state.ts) · [beads-shell.ts](../../games/beads/src/game/beads-shell.ts)
  - [games/beads/src/view/play-page.ts](../../games/beads/src/view/play-page.ts) · [bead-outline.ts](../../games/beads/src/view/bead-outline.ts) · [scene-vfx.ts](../../games/beads/src/view/scene-vfx.ts) · [gallery-view.ts](../../games/beads/src/view/gallery-view.ts) · [meta-menu.ts](../../games/beads/src/view/meta-menu.ts)

---

## §0 已拍板核心口径汇总（Q1–Q9）

| # | 决策项 | 拍板结果 | 对架构与后续分期的约束 |
|---|---|---|---|
| **Q1** | **核心提示时间控制骨架** | **混合双轨 + 全局安全钳位 + 模式隔离** | 轨道一（印章）给严格封顶的永久手感底盘；轨道二（奖励）给可控时间的限时强态；底层统一走 `FlowModifier` 纯数据修饰器管线，后续增删玩法/印章只配表不膨胀逻辑 |
| **Q2** | **印章升级映射结构** | **统一「匠艺阶」封顶制（`2 / 5 / 9 / 12 / 15+`）** | 前 4 阶分维度给满永久手感底盘并永久封顶；5 阶+ 与未来新增印章册全部转投外观/徽章/礼盒，永不数值膨胀 |
| **Q3** | **轨道二时间控制形态** | **局内有效计时为主 + 手动激活 + 兼容 `runs` / `wall_sec`** | 仅在 `playing` 对局中倒数，切微信/回主菜单/暂停自动冻结；玩家可存包留给难关/Boss 手动开启；数据结构预留按局数与现实倒计时字段 |
| **Q4** | **分数提升与榜单公平** | **路径 B（顺畅度传导 + 轨道二顺手动作 `+12%`）** | 轨道一零直接加分；普通/Boss 关开启轨道二享带操作条件的 `+12%` 顺手落子奖；每日挑战与冲刺榜由模式规则表自动隔离轨道二 |
| **Q5** | **效果升级与换皮挂载** | **独立 `VfxTheme` 光效槽 + 托盘皮肤 + 轻量荣誉挂件** | 装扮馆扩展为「台面垫 × 珠面材质 × 光效主题 × 托盘皮肤」四件套（程序化矢量 0 贴图包体增量）；明确否决盘面外轮廓装饰、格底花纹与闹钟花哨换肤 |
| **Q6** | **倒计时告急警示升级** | **`clamp(10%, 10s, 20s)` + 盘面剪影外轮廓 1Hz 红光呼吸 + 闹钟单拍轻摆** | 复用 `drawBoardOutline` 缓存几何（`back: true`），放大态叠屏幕左右极轻软红微光兜底；闹钟每秒心跳拍单峰 `1.0→1.14→1.0` + `±10°`（300ms 停稳）；修订 `TIMER_URGENT_T` 须按 `AGENTS §4` 先同步修订 `systems-index.md §3` |
| **Q7** | **主界面与局内属性展示** | **主界面「匠艺/行囊」名牌胶囊 + 「工坊行囊」双页签 + 局内合并弱展示微胶囊** | 不把主界面堆成杂乱大厅；主界面只新增 1 个聚合入口，局内顶栏只挂 1 枚合并弱展示徽章（可点/暂停看明细），开局轻飘 1.5s 匠艺提示 |
| **Q8** | **道具体系升级方向** | **库存化 + 老三件提质升级（`Lv1–Lv3`）+ 用道具续连击窗 + 新道具 + 危机轻引** | `powerupFreeUsed*` 布尔值升级为账号级可累加 `powerupStock`；新增「定格沙漏」（2 期）与「同色磁铁」（4 期可选），使用道具不中断连击并续满一次当前窗口 |
| **Q9** | **分期落地节奏** | **方案 I 扩展版：0 期基建 → 1–4 期渐进演进** | 每期均可独立玩到、独立验收；0 期零回归、1 期零存档迁移风险 |

---

## §1 现役系统 Review 诊断与 4 项必须修正的关键发现

### 1.1 智能续选下 80% 实战命中 `_selectedIdleMs`（4.5s），而非无选中闲置（4.0s）
- 复核 [beads-game.ts](../../games/beads/src/game/beads-game.ts) `_stepIdleHint`（行 4429–4466）：游戏默认开启「智能续选」，落完一拍后手里几乎总是持有一颗锚珠，此时 `_idleMs` 根本不累加，真正起作用的是 **`_selectedIdleMs`（`IDLE_HINT_SELECTED_DELAY_MS = 4500ms`）**。
- **修正**：1 期永久手感底盘必须同步纳管 **`_selectedIdleMs`（4.5s → 3.5s → 3.0s）**，且 0 期须为 `locatePulse` 收拢脉冲圆环（`play-page.ts`）补暖白外衬，否则玩家几乎感知不到提速。

### 1.2 印章阶梯门槛必须对齐真实 Day 1 → Day 14 成长曲线
- 现役 `CRAFT_STAMPS`（4 册 × 4 枚 = 16 枚）：
  - **Day 1（前 10 分钟）**：`first_clear` + `cat_first_pet` → 即可拿 2 枚；
  - **Day 1–2（初始集 Boss L9 前后）**：累计约 4–6 枚；
  - **Day 3–5（A01/A02 多色大盘面）**：累计约 8–10 枚；
  - **Day 7（首周留存闭环）**：累计约 12–14 枚；
  - **16 枚满收集**：需 100★ + 4 珠面。
- **修正**：将初稿偏晚的 `3 / 6 / 10 / 14 / 16` 调整为 **`2 / 5 / 9 / 12 / 15+`**，让 Day 1 立刻产生「集印章真有用」的 AHA Moment，且 4 阶在首周毕业。

### 1.3 查实两处隐藏代码耦合陷阱（0 期必拆）
1. **残局加速判定脆弱**：[beads-game.ts](../../games/beads/src/game/beads-game.ts) 行 4484 用 `this._idleNeedMs === IDLE_HINT_DELAY_MS` 精确相等来判断是否处于非 20s 罚时档。一旦延迟被修饰器动态改成 `3400ms` 或 `2800ms`，残局加速会静默失效 → **0 期改为显式布尔标志 `_idlePenalized: boolean`**。
2. **寻珠冷却进度条分母写死**：[snapshot-projection.ts](../../games/beads/src/game/beads-game/snapshot-projection.ts) 行 136 固定用 `LOCATE_HINT_COOLDOWN_MS (4000)` 归一化冷却条。当 CD 缩至 `3000ms` 或 `2500ms` 时，进度条会从半圈起跳 → **0 期统一改以局内生效的 `modifiers.locateCooldownMs` 作分母**。

### 1.4 道具与主界面资产现状痛点
- [meta-save-schema.ts](../../games/beads/src/game/meta-save-schema.ts) 行 104–106 目前仅存 3 个一次性免费布尔值（`powerupFreeUsedWindow / Random / Tray`），**无道具库存**，奖励系统无法发放道具，玩家心理门槛高。
- 老三件道具同质化（都是静态替归位），尤其**抖豆筛**在大盘面随机撒 12 颗存在感极弱；缺少「冻结/加时救援」与「整色聚清爆发」能力。
- 现网使用道具不续连击窗，反而容易在演出期间断连亏分，叠加 `LEVEL_SCORE_NO_POWERUP_BONUS = 500` 无瑕奖，玩家容易主动忽略道具。
- 主界面顶栏仅展示 `心 + 豆子`，缺少工坊成长身份与行囊资产入口，玩家拿到的奖励无处查看。

---

## §2 总体解耦架构与工程红线

### 2.1 数据流与单向注入边界

```mermaid
flowchart LR
    subgraph Meta["局外成长与奖励（MetaState / 配置表）"]
        S["印章系统 CRAFT_STAMPS（可无限扩册）"] --> R["统一匠艺阶 CraftRank（0–5+阶）"]
        W["奖励系统（签到 / 备料 / 宝箱 / 活动）"] --> B["限时心流态 FlowBuff（默认局内有效计时）"]
        INV["工坊行囊（道具库存 / 等级 / 心流券）"]
        U["装扮馆四轴：台面 × 珠面 × 光效 × 托盘"]
    end

    subgraph Pipeline["开局解析管线（单局一次，热路径零分配）"]
        R --> M["resolveRunFlowModifiers()"]
        B --> M
        P["模式规则表 FLOW_MODE_POLICY"] --> M
        M --> C["全局安全钳位 FLOW_MODIFIER_CLAMPS"]
    end

    subgraph Runtime["局内运行（BeadsShell → BeadsGame → View）"]
        C --> H["BeadsGame.setFlowModifiers(mods)\n（只读标量消费）"]
        H --> HINT["提示与心流子系统\n闲置 / 选中脉冲 / 寻珠CD / 洞察 / 顺手分"]
        INV --> PU["道具系统（S6 无状态指令 → S5/Grid 执行）"]
        U --> V["渲染与感官管线\nPalette × MaterialFeedback × VfxTheme"]
    end
```

- **单向注入纪律**：`BeadsGame` **不持有** `MetaState`；由 `BeadsShell` 在开局/重开/切模式/手动激活强态时调用纯函数 `resolveRunFlowModifiers()`，把只读定长对象注入 `BeadsGame.setFlowModifiers(mods)`。未注入或单测环境默认回落 `DEFAULT_RUN_FLOW_MODIFIERS`（与现网逐字节等价）。

### 2.2 玩法模式隔离矩阵

| 玩法模式 | 外观（光效/托盘皮肤） | 轨道一（匠艺阶永久底盘） | 轨道二（限时心流强态 & `+12%` 顺手分） | 道具强化（2 期起） |
|---|---|---|---|---|
| **普通主线关** | 生效 | 全生效 | 开放手动激活 | 全生效 |
| **Boss 关** | 生效 | 全生效 | 开放手动激活（强需求场景） | 全生效 |
| **禅意重拼** | 生效 | 全生效 | 可选开放（无倒计时） | 全生效（定格沙漏自动禁用） |
| **每日挑战** | 生效 | 生效（可配仅保留视野类） | **强制隔离关闭** | 可按规则锁死 `Lv1` 或限次 |
| **冲刺模式** | 生效 | 生效（可配仅保留视野类） | **强制隔离关闭** | 可按规则锁死 `Lv1` 或限次 |

### 2.3 工程铁律与红线
- **L1–L5**：不手工编辑 `.scene`/`.prefab`/`.meta`；`core` 与 `games/*/src` 禁止 `cc`；禁止 `Math.random()`；UI/渲染只读快照 `buildRenderModel()`。
- **热路径零分配**：修饰器解析仅在开局/状态切换帧执行；局内 `update` / `buildRenderModel` 仅读预分配标量/枚举字段。
- **`§3.8` 感官红线**：无真位移震屏（闹钟摇晃仅作用于 HUD 图标局部旋转/缩放）；一切呼吸与闪烁频率 `≤ 3Hz`（告急与提示均控制在 `0.8–1.2Hz`）。
- **`D1 reduceMotion`**：所有 A/B 档环、定位脉冲、盘面红边、闹钟摇晃、光效粒子在减弱动效下均退化为高对比静态呈现，零往复、零缩放震荡。
- **包体红线**：`VfxTheme` 全部走程序化矢量绘制，**0 新增 PNG 贴图**；主包 ≤ 4MB、总包 ≤ 20MB。
- **真源纪律（`AGENTS §4`）**：若音画统一将 `TIMER_URGENT_T` 改为动态 `clamp(10%, 10s, 20s)`，施工前须先同步修订 `games/beads/design/gdd/systems-index.md §3`；既有 `FLOW_COMBO_WINDOWS_S`、`LEVEL_SCORE_*` 基础真源不动。

---

## §3 0 期详细落地方案（基建解耦 + 视觉清晰度补齐 + 倒计时告急升级）

### 3.1 0 期定位
对老玩家默认数值 **零变动、零经济改动、零存档迁移**；集中拆除两处代码陷阱、建牢修饰器骨架、补齐 4 类局内提示与倒计时周边视野警示的清晰度，并提供 Harness 一键对比探针。

### 3.2 改动文件与契约清单

| 模块 / 文件 | 改动内容 |
|---|---|
| 新建 `games/beads/src/systems/flow-modifiers.ts` | 纯函数 engine-free 模块：① 定义 `RunFlowModifiers` 只读接口（`craftRank`、`idleDelayMs`、`idleEndgameDelayMs`、`idleEndgameMaxMisplaced`、`selectedIdleDelayMs`、`locateCooldownMs`、`hintStyleTier: 'A' \| 'B'`、`dynamicStrongHintOnUrgent`、`lowMidComboGraceSec`、`flowActionScoreBonus`、`buffActive`）；② 定义 `FLOW_MODIFIER_CLAMPS` 全局硬钳位：`idleDelayMs >= 2000`、`selectedIdleDelayMs >= 2200`、`locateCooldownMs >= 1500`、`lowMidComboGraceSec <= 0.3`、且 **`Lv3/Lv4` 连击窗增量恒为 0**；③ 定义 `FLOW_MODE_POLICY` 隔离表；④ 导出 `DEFAULT_RUN_FLOW_MODIFIERS` 与 `resolveRunFlowModifiers(input)`。 |
| `games/beads/src/game/beads-game.ts` | ① 持有 `_flowMods`（默认 `DEFAULT_RUN_FLOW_MODIFIERS`）与 `setFlowModifiers(mods)`；② `_stepIdleHint` 新增显式 `_idlePenalized: boolean` 替代 `_idleNeedMs === IDLE_HINT_DELAY_MS`，并消费 `_flowMods` 五项提示时间/残局参数；③ `triggerLocateHint` 冷却赋值消费 `_flowMods.locateCooldownMs`；④ `flowComboWindowForTier` 调用处仅在 `tier <= 2` 叠加 `_flowMods.lowMidComboGraceSec`（`tier >= 3` 硬短路为 0）；⑤ 倒计时告急阈值按 `clamp(round(timeTotal * 0.10), 10, 20)` 判定（禅意模式恒 `false`；连击加时/复活拉回阈值以上立刻清除，再跌破重新触发）。 |
| `games/beads/src/game/beads-game/snapshot-projection.ts` & `state.ts` & `snapshot-shards.ts` | ① 寻珠冷却归一化分母改为 `_flowMods.locateCooldownMs`；② 快照新增只读 `hintStyleTier: 'A' \| 'B'` 与 `urgentPulsePhase` / `urgentThresholdSec`（若视图需复用）；③ 3 阶动态切档逻辑预置在此（`dynamicStrongHintOnUrgent && (misplaced <= endgameMax \|\| tray.freeCount <= SMART_URGENT_FREE_SLOTS)` ⇒ `'B'`，否则 `'A'`）。 |
| `games/beads/src/view/play-page.ts` | ① 闲置环/落子环优先读取 `snap.hintStyleTier`（回落 `HINT_STYLE_TIER`）；② `locatePulse` 收拢圆环补一层 `palette.panel` 暖白外衬（消除彩色珠面上太细易忽略的问题）；③ 挡路豆四角折线由 `2px` 加粗至 `3px` 并补暖白底衬；④ 告急态顶栏闹钟图标增加每秒心跳拍单峰 `scale 1.0→1.14→1.0` + `±10°` 钟摆轻晃（300ms 停稳，D1 静退）；⑤ 告急态放大模式下叠加屏幕左右极轻软红边缘微光（`α 0.10↔0.24`，D1 静态）。 |
| `games/beads/src/view/bead-outline.ts` | 复用既有缓存的贴边剪影多边形（`back: true` 底图通道，零重建零分配），新增可选告急外轮廓描边/红晕叠加：底色由 `shadowInk` 过渡为珊瑚红 `palette.danger` + 外扩软红晕，与 1 秒心跳音同频 `1000ms`（1Hz）柔和正弦呼吸（`α 0.25↔0.72`；D1 常亮静态红边）。 |
| `dev/harness` / `beads-shell.ts`（dev-only） | 增加 URL 参数 `?flowRank=0..4&hintTier=A\|B&forceUrgent=1`（Cocos 生产构建永不读取），便于上线前零成本目测与 A/B 试玩对比。 |

> **同步纪律**：涉及 `TIMER_URGENT_T` 改为动态 `clamp(10%, 10s, 20s)` 音画统一时，施工前先按 `AGENTS §4` 更新 `systems-index.md §3`；若暂时只改视觉不改音频触发线，则保持 `TIMER_URGENT_T = 10` 不动、视觉单独读取 `visualUrgentThreshold`。推荐**音画统一**。

### 3.3 0 期预期效果
- 玩家不再漏看倒计时告急（余光可感知的盘面红边 + 闹钟每秒钟摆轻摆），且短关不晚、Boss 关不吵。
- 选中防卡壳脉冲、寻珠定位脉冲、挡路豆提示与现有双档闲置/落子环视觉语言全面统一（暖白衬 + 高对比主色）。
- 彻底清除动态延迟与动态冷却的两个隐蔽耦合坑，全量既有单测零回归。

---

## §4 1 期详细落地方案（印章统一匠艺阶 + 主界面名牌/工坊行囊 + 局内合并弱展示）

### 4.1 统一「匠艺阶（CraftRank）」阶梯表（零存档迁移）

匠艺阶直接由既有 `unlockedStampIds.length` 实时派生（不改 `META_SAVE_VERSION`；仅可扁平追加轻量 `lastSeenCraftRank` 用于控制晋升提示）：

| 阶位 | 称号 | 门槛（累计印章） | 对应真实进度 | 本阶新增永久手感（相对 0 阶基线） | 安全边界 |
|---|---|---|---|---|---|
| **0 阶** | 初入工坊 | 0–1 枚 | L1 新手引导期 | 基线：`闲置 4.0s / 残局(≤6颗) 3.5s / 选中防卡壳 4.5s / 寻珠CD 4.0s / 样式 A / 连击窗 +0s` | 新手引导完全不受干扰 |
| **1 阶** | 入门匠徒 | **2 枚** | Day 1（通 L1 + 摸猫） | **起手顺滑**：闲置 `4.0s → 3.4s`，残局加速 `3.5s → 3.0s` | Day 1 10 分钟内 AHA Moment |
| **2 阶** | 熟练工坊 | **5 枚** | Day 1–2（Boss L9 前后） | **快手寻珠**：寻珠指路 CD `4.0s → 3.0s`，选中防卡壳脉冲 `4.5s → 3.5s` | 针对智能续选 80% 主场景提速 |
| **3 阶** | 灵手画师 | **9 枚** | Day 3–5（A01/A02 大盘面） | **局势洞察**：残局加速阈值 `6颗 → 9颗`；且**残局（≤9颗）或濒满槽（空槽≤2）时自动切 B 档强视觉** | 平时 A 档清爽，危急/收尾期自动切 B 档抓眼球 |
| **4 阶** | 工坊名匠 | **12 枚** | Day 7（首周留存闭环） | **心流从容（数值永久封顶）**：闲置 `2.8s`、选中防卡壳 `3.0s`、寻珠 CD `2.5s`；仅 **`Lv0–Lv2` 连击窗 `+0.2s`**（`3.2→3.4 / 3.0→3.2 / 2.4→2.6`） | **`Lv3 (1.9s) / Lv4 (1.5s)` 绝不动**；永久手感至此封顶 |
| **5 阶+** | 大匠典藏 | **15 枚**（后续每 +4 枚一阶） | Day 10+ 长线追求 | **0 新增永久数值**；1 期先解锁「大匠徽章」展示与纪念豆，预留 2 期心流礼盒 / 3 期光效皮肤挂点 | 印章扩到 40/60 枚也永不通胀 |

### 4.2 改动文件与 UI 落位清单

| 模块 / 文件 | 具体落地内容 |
|---|---|
| `games/beads/src/systems/daily-challenge.ts` & `flow-modifiers.ts` | 新增纯函数 `resolveCraftRank(unlockedCount)`，返回 `{ rank, title, nextThreshold, currentSummary, nextSummary }`。 |
| `games/beads/src/game/beads-shell.ts` | ① 进关/重开/切模式时读取 `meta.unlockedStampIds.length` → `resolveRunFlowModifiers({ craftRank, mode })` → `game.setFlowModifiers(mods)`；② 解锁印章导致 `craftRank` 提升时，复用现有 Toast 弹提示：`匠艺晋升 {rank}阶 · {title}：{新能力短句}`。 |
| `games/beads/src/view/gallery-view.ts` & `meta-types.ts` | 升级 `drawStampsLeg` 顶部胡桃木汇总条为双行：<br>主行：`匠艺 {rank}阶 · {title}（印章 {unlocked}/{totalCount}）`<br>副行：`当前：{摘要}｜下阶({next}枚)：{预告}`（满 4 阶提示继续收集解锁典藏奖励）。 |
| `games/beads/src/view/meta-menu.ts` & `meta-layout.ts` | **主界面克制新增 1 个聚合入口**：在顶栏 `心 / 豆子` 旁或左上身份区增加紧凑 **「匠艺 / 行囊」名牌胶囊**（弱展示 `匠艺 X阶` + 物品/新解锁角标红点），点击打开复用既有 `tall` 双页签弹窗的 **「工坊行囊」**（页签① 工具与心流：1 期占位/预留库存位；页签② 匠艺与加成：集中列出所有生效手感参数与前往印章册短链）。 |
| `games/beads/src/view/play-page.ts` | ① **局内合并弱展示微胶囊**：挂在顶栏闹钟旁极窄区域，显示 `🏅X阶`（材质随阶位演进：原木→温铜→暖金；2 期开启轨道二时并列紧凑倒计时），点击胶囊或打开暂停页展开轻量明细浮卡；② **开局轻浮标**：非 L1 教学关开局轻飘 1.5s 自动淡出的暖木小标（如 `匠艺 2阶 · 快手寻珠`），不阻塞点击；③ **寻珠胶囊轻引导**：单局内连续触发 2 次无选中闲置或 1 次选中防卡壳脉冲仍未操作时，给左侧「寻珠指路」胶囊加一次温和白衬呼吸脉冲。 |

### 4.3 1 期预期效果
- **顺畅度**：Day 1 即建立成长正反馈；中期大盘面（2–3 阶）自动定位脉冲提前 `1.0–1.5s`、寻珠 CD 缩至 `2.5–3.0s`，残局收尾与濒满槽危急期自动切 B 档强视觉，明显减少卡壳挫败感。
- **分数传导（零白送倍率）**：仅 `Lv0–Lv2` 连击窗温和 `+0.2s` + 提示更快兜底，减少边缘断连，预计普通关中位分自然抬升 **10%–20%**；`Lv3/Lv4` 与基础计分公式零变动，高玩上限与榜单含金量不变。
- **身份感**：主界面看得到自己的匠艺阶与行囊入口，局内看得到弱展示徽章与生效加成，收集行为与游玩体验形成清晰因果。

---

## §5 2–4 期演进蓝图

### 5.1 2 期：道具库存化 & 升级 + 「定格沙漏」+ 奖励轨道二【灵光心流】
- **道具库存化**：`meta-save-schema.ts` 将 `powerupFreeUsed*` 布尔值迁移为账号级可累加 `powerupStock: Record<PowerupType, number>`（老档未用过的免费次数无损迁为 `1`）；签到、备料单、周宝箱、印章晋升开始投放道具库存；库存 > 0 直接扣库存，库存 = 0 再走豆子/广告双通道。
- **消除道具负反馈**：使用任何道具**不中断当前连击，并自动续满一次当前连击窗口**。
- **老三件提质与 `Lv1–Lv3` 升级**（消耗豆子 + 匠艺阶解锁等级上限，为中后期豆子提供健康回收口）：
  - **聚色抖豆筛（`randomRestore`）**：由随机散落改优先聚拢归位最少/最零散的 1–2 种颜色（或当前选中色），数量 `12 → 15 → 18` 颗，易引爆单色齐备扫光；
  - **扫豆刷（`trayRestore`）**：Lv2/Lv3 换出的珠优先直接配对归位，降低二次错位；
  - **熨贴片（`windowRestore`）**：`6×6 → 7×7 → 7×7` 且顺带吸附窗边 2–4 颗同色连通珠。
- **新道具①「定格沙漏（Time Freeze）」**：冻结倒计时 **`12s / 15s / 18s`**，盘面红边告急立刻退去转为清凉冰蓝微光；严守 S5/S6 边界（`powerups.ts` 仅输出 `{ freezeSec }` 指令，由 `BeadsGame` 调 `Timer` 执行冻结）。
- **底部栏位与场景化轻引导（Smart Nudge）**：4 卡紧凑排布（`148×108`，仍远大于 `88px` 热区）；玩家有库存且遇到对应危机时给底部道具卡 1 次柔和白金呼吸微光（满槽无直填亮扫豆刷；跌破告急线亮定格沙漏）。
- **奖励轨道二【灵光心流】**：建立 `FlowBuffDef` 注册表，支持 `mode: 'active_sec' | 'runs' | 'wall_sec'`，默认 `active_sec`（局内有效计时，切后台/主菜单/暂停自动冻结），在关卡详情页「本局整备行」支持手动勾选开启。激活期：闲置响应压至安全下限 `2.2s`（叠加 B 档强视觉）、寻珠 CD `1.8s`，普通/Boss 关命中精准直填或提示后 `1.5s` 内落点获 **顺手动作 `+12%` 落珠分**并轻飘微标；**每日挑战/冲刺榜自动隔离禁用**。

### 5.2 3 期：效果系统升级 + 独立「光效主题」与「托盘皮肤」换皮
- **5 项程序化矢量升级（0 PNG 包体增量、≤3Hz、零 GC、D1 静退）**：① 飞珠轻尾迹（2–3 枚淡出残影）；② 落座冲击与微粒形态（圆环/樱瓣/水纹双圈/菱星金箔）；③ 连击星芒/Fever 边缘光/工艺飘字主题配色；④ 单色齐备扫光色系与过关彩带形态（矩形/花瓣/菱晶/金叶）；⑤ 轨道二激活期盘框专属光韵。
- **装扮馆四件套**：在既有「台面垫 × 珠面材质（物理弹性+音触）」基础上扩展 **「光效主题（`VfxTheme`）」** 与 **「托盘皮肤」**（原胡桃木/樱花漆盘/青瓷玉盘/竹编托盘/咪豆爪印木盘，全程可见且远离盘面中心不抢珠焦点）。
- **局内轻量荣誉挂件（≤36px）**：承载印章 5 阶+、Boss 首通、咪豆陪伴等收集成果（高连击/过关时轻微呼应），让零数值奖励同样具备局内炫耀感。

### 5.3 4 期（按需拓展）
- 新道具②「**同色磁铁（Color Magnet）**」（批量吸回当前选中/最多错位色，`18 / 22 / 26` 颗上限防秒 Boss）；
- 5+ 件道具时在局前整备行支持自选 3–4 件装入工具带；
- 持续扩充新印章册与季节活动限定光效/心流流派（纯配置表新增，零改底层）。

---

## §6 上线前「体验」与「目测」对比检查清单（0 期 & 1 期验收 Gate）

### A. 目测视觉检查点（Browser Harness + 真机）

| # | 检查场景 | 基线（改造前 / 0 阶） | 目标预期 | 通过判据 |
|---|---|---|---|---|
| **V1** | 选中防卡壳 / 寻珠定位脉冲（蓝/紫/暖红密集珠区） | 单层 2.5px 蓝圆易被淹没 | 暖白外衬 + 蓝主环收拢 | 余光即可一眼捕捉落点 |
| **V2** | 挡路豆四角折线提示（0 空格态） | 2px 细线弱提示 | 3px 加粗 + 暖白底衬 | 能清晰区分“先移开这颗腾洞” |
| **V3** | 倒计时告急（`?forceUrgent=1` 或压线倒数） | 仅顶栏红木牌，极易漏看 | 盘面剪影外轮廓 1Hz 珊瑚红呼吸 + 放大态左右屏幕极轻红晕 + 闹钟每秒单拍 `1.14×` 轻摆 `±10°`；加时拉回阈值后立刻平滑退出 | 不抬头即感知危急；短关不晚、Boss 关不吵；红边绝不盖住珠面 |
| **V4** | 3 阶动态切档（`?flowRank=3`） | 全程统一 A 档 | 常规期清爽 A 档；错位珠 ≤9 颗或托盘空槽 ≤2 自动切 B 档 | 切换无闪烁/跳帧，平时不吵、危急抓眼 |
| **V5** | 寻珠胶囊 CD 进度条（0/2/4 阶） | 分母写死 4s | 0 阶 4s / 2 阶 3s / 4 阶 2.5s 均从 100% 完整走回 0% | 绝不从 62% 半圈起跳，与可再点时机一致 |
| **V6** | 印章页汇总、主界面名牌、工坊行囊、局内弱展示 | 仅 `已收集 X/16`，主界面仅心+豆 | 展示阶位、生效加成、下阶预告；开局轻飘 1.5s；点击徽章展开明细 | 含 `largeText` 大字模式与 375px 小屏均无截断/重叠 |
| **V7** | D1 减弱动效（设置开启） | 静态环 | A/B 环、定位脉冲、盘面红边、闹钟摇晃全部退化为高对比静态呈现 | 零往复、零闪烁、零缩放抖动，且轮廓依然清晰 |
| **V8** | 48×48 满盘缩放与平移 | — | 缩放/平移时 B 档环与告急外轮廓紧贴图案不溢出、帧率稳定 | 无脏边缘与明显掉帧 |

### B. 实玩手感与体验 A/B 对比点（Harness `?flowRank=0` vs `2` vs `4`）

1. **L1 新手首关**：0 阶引导三步完全纯净，无匠艺浮标/告急红边抢戏；通 L1 + 撸猫稳定触发 1 阶晋升 Toast。
2. **L9 初始集 Boss（0 阶 vs 2 阶）**：刻意在智能续选后停顿 3–4s，感受 4.5s→3.5s 定位脉冲与 4.0s→3.0s 寻珠 CD 的连贯度差异；判据 = 救场更快但不觉得被催促。
3. **A01/A02 中期多色大盘面（0 阶 vs 4 阶）**：完整实玩并对比记录 **① 断连次数、② 最高连击档、③ 剩余秒数、④ 最终得分**；判据 = `Lv1→Lv2` 更顺滑、残局收尾爽快，但 `Lv3/Lv4` 仍需自身手速。
4. **倒计时压线翻盘局**：在短关（40–60s）与 Boss 关（300s+）验证 `clamp(10%, 10s, 20s)` 触发时机及连击加时退出/再跌破重触发逻辑。
5. **每日挑战 & 冲刺隔离检查**：带 `?flowRank=4` 进局验证模式规则表按预期生效，为 2 期隔离轨道二提前确认通道。

### C. 自动化工程门禁（CI / 单测必过项）
- 新建 `tests/flow-modifiers.test.ts`：覆盖 `FLOW_MODIFIER_CLAMPS` 极值钳位（`Lv3/Lv4` 增量恒 0、`idleDelayMs >= 2000`、`locateCooldownMs >= 1500`）、`FLOW_MODE_POLICY` 模式隔离、以及模拟印章扩充到 50 枚时 4 阶后数值零变化。
- 回归 `tests/idle-hint.test.ts`、`tests/flow-hint-core.test.ts`、`tests/scene-vfx.test.ts`：覆盖 `_idlePenalized` 显式状态机、动态冷却分母、3 阶残局/濒满槽切 `'B'` 档与恢复、D1 静退。
- 执行全仓 `pnpm run verify`（含 `typecheck`、`framework:sync --check`、`levels:check`、48×48 压测 `ux04-stress-probe.test.ts`、全量 vitest）及 `check:size`。

---

## §7 系统边界与风险防线总表

| 风险 / 边界 | 防线规则 |
|---|---|
| **提示过强抢走道具生态** | 提示严守“只指路、不代落珠”，冷却下限 `≥1.5s`；道具独占“破死局、冻时间、清大片”，二者正交互补 |
| **L1 新手信息过载** | `onboarding` 激活期间强制屏蔽匠艺开局浮标、B 档外扩脉冲与告急干扰 |
| **告急红与残局蓝视觉打架** | 语义色彩硬分层：**红在外围（盘面剪影外轮廓 + 顶栏闹钟）催节奏，蓝/珠色在内圈（格位环 + 白衬）指落点** |
| **主界面入口杂乱膨胀** | 主界面仅新增 **1 枚聚合入口胶囊**，资产与属性全收进同一「工坊行囊」双页签弹窗；局内仅挂 **1 枚合并弱展示微胶囊** |
| **老玩家存档兼容与数据安全** | 1 期匠艺阶实时派生零升版；2 期 `powerupStock` 严格走迁移，老档未用免费布尔值无损转为库存 `1` |

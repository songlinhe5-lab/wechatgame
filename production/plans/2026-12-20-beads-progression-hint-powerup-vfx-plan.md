# 《千面拼豆》心流提示时间控制、道具升级与效果换皮体系规划（v2 总蓝图）

- **创建日期**：2026-12-20
- **修订版本**：**v2（2026-12-20 玩法与数值深度 Review 修订版）** — 基于两轮奖励漏洞审计与「不以现网代码为 0 阶标准、前 3 大关梯次升级、基本规则恒生效、默认留防退坑保底」原则全面重构
- **关联任务号**：**`WXG-T-1319`**（规划延续；后续各期正式施工拆包时另领独立单号）
- **基线提交**：`a7b89f422e1f9220ae02647423724eed7550d443`（双档 A/B 闲置与落子提示已落码，默认启用 `'A'`）
- **状态**：v2 修订已定稿 — **仅修订方案文档，未修改任何业务代码或测试**
- **⚠️ 交接单同步警示**：已提交的 0 期交接单 0A/0B（**`WXG-T-1346`**，提交 `532113b61`：`production/specs/beads-phase0-flow-modifiers-core/` 与 `production/specs/beads-phase0-hint-urgent-ui/`）仍按 v1 旧下限（`2000ms` / `1500ms` / `lowMidComboGraceSec`）与旧口径编写，**开工施工前必须先按本版 §4 同步修订这两份 spec**，详见 §8-④。
- **关联源码与文档**：
  - [games/beads/src/config/tuning/motion.ts](../../games/beads/src/config/tuning/motion.ts)（`HINT_STYLE_TIER` / `IDLE_HINT_STYLES` / `FOCUS_RING_STYLES` / `LOCATE_HINT_COOLDOWN_MS` / `SOLVER_MAX_CELLS`）
  - [games/beads/src/config/tuning/gameplay.ts](../../games/beads/src/config/tuning/gameplay.ts)（`TIMER_URGENT_T` / `FLOW_COMBO_*` / `POWERUP_*` / `computeNormalLevelScore` / `computeClearStars`）
  - [games/beads/src/config/tuning/daily-challenge.ts](../../games/beads/src/config/tuning/daily-challenge.ts)（16 枚 `CRAFT_STAMPS` 与每日备料）
  - [games/beads/src/config/tuning/rank-panel.ts](../../games/beads/src/config/tuning/rank-panel.ts)（好友榜规则说明文案）
  - [games/beads/src/config/arcs.ts](../../games/beads/src/config/arcs.ts) · [games/beads/design/levels/manifest.json](../../games/beads/design/levels/manifest.json)（大关章节与关卡表）
  - [games/beads/src/systems/idle-hint.ts](../../games/beads/src/systems/idle-hint.ts) · [smart-select.ts](../../games/beads/src/systems/smart-select.ts) · [powerups.ts](../../games/beads/src/systems/powerups.ts) · [combo-vfx.ts](../../games/beads/src/systems/combo-vfx.ts) · [daily-challenge.ts](../../games/beads/src/systems/daily-challenge.ts) · [clear-panel.ts](../../games/beads/src/systems/clear-panel.ts)
  - [games/beads/src/config/bead-material-feedback.ts](../../games/beads/src/config/bead-material-feedback.ts) · [skins/registry.ts](../../games/beads/src/config/skins/registry.ts)
  - [games/beads/src/game/beads-game.ts](../../games/beads/src/game/beads-game.ts) · [snapshot-projection.ts](../../games/beads/src/game/beads-game/snapshot-projection.ts) · [meta-save-schema.ts](../../games/beads/src/game/meta-save-schema.ts) · [meta-state.ts](../../games/beads/src/game/meta-state.ts) · [beads-shell.ts](../../games/beads/src/game/beads-shell.ts)
  - [games/beads/src/view/play-page.ts](../../games/beads/src/view/play-page.ts) · [bead-outline.ts](../../games/beads/src/view/bead-outline.ts) · [scene-vfx.ts](../../games/beads/src/view/scene-vfx.ts) · [gallery-view.ts](../../games/beads/src/view/gallery-view.ts) · [meta-menu.ts](../../games/beads/src/view/meta-menu.ts)

---

## §0 已拍板核心口径汇总（Q1–Q10）

| # | 决策项 | v2 拍板结果 | 对架构与后续分期的约束 |
|---|---|---|---|
| **Q1** | **核心提示标准体系** | **推翻「现网即 0 阶」假设**；改为「**基本规则恒生效 + 0 阶防退坑保底提示 + 1–4 阶纯游玩勋章质变解锁 + 全项中盘 ≥4.5s 安全封顶 + 竞技模式全员同规**」 | 现网（4.0s 闲置 / 4.5s 选中 / 3.5s 残局 / 4.0s 寻珠）实为高阶能力；0 阶仅保留超长停顿克制保底，4 阶封顶全项中盘 `≥ 4.5s`（严格大于 Lv0 满窗 × 取回续窗 `3.2 × 1.4 = 4.48s`），彻底杜绝「提示挂机续连击」 |
| **Q2** | **印章解锁与外观解耦** | **1–4 阶仅认纯游玩进度与技艺勋章**（剥离 4 枚买皮肤外观印章）；5 阶+ 与外观/陪伴册全转投外观、徽章与荣誉 | 杜绝「花豆子/未来 IAP 买皮肤 → 换手感」Pay-to-Win 路径；同时规避全员 Day 1–2 买满皮肤速通 4 阶；`FLOW_COMBO_WINDOWS_S` 零改动（零 §3 漂移） |
| **Q3** | **前 3 大关新手梯次难度规则（新增）** | **初始集（L1–L9）/ A01（L10–L18）/ A02（L19–L27）豁免常规 `3简单+3中等+2难+1超难Boss` 模板**，梯次升级难度并拿齐 4 阶封顶勋章；**A03（L28+）起回归正常难度大关** | 避免新手在只有 0 阶保底提示时撞上现网 L06（9 色 418s）与 L09 Boss（13 色 773s）直接退坑；优先通过现有 207 关库内换位调序（保持 `uid` 不变），详见 §3 |
| **Q4** | **轨道二【灵光心流】形态** | **收敛为 A′ 版：彻底取消局内 `+12%` 分数与突破 4 阶的速度加速** | 未满 4 阶玩家可消耗体验券「限时提前体验高 1 阶手感」；满 4 阶后体验券转为「**专属盘框光韵 + 少量局外豆子/备料进度加速（设日上限）**」；**零双账、零污染好友总榜与匠人订单** |
| **Q5** | **效果升级与换皮挂载** | 独立 `VfxTheme` 光效槽 + 托盘皮肤 + 轻量荣誉挂件（程序化矢量 0 PNG 贴图增量） | 装扮馆扩展为「台面垫 × 珠面材质 × 光效主题 × 托盘皮肤」四件套；**3 期零数值风险，可提前至 2A 后先上**，承接前 3 章降难释放的早期豆子出口 |
| **Q6** | **倒计时告急警示升级** | **游戏基本规则，0 阶即全量生效，永不受任何勋章/模式削弱**；`clamp(10%, 10s, 20s)` + **`+2s` 迟滞防抖** + 盘面剪影外轮廓 1Hz 红光呼吸 + 闹钟单拍轻摆 + 放大态左右微光 | 复用 `drawBoardOutline` 缓存几何（`back: true`）；跌破 `T_urgent` 进入告急，须拉回 `T_urgent + 2s` 以上才退出（防压线连击加时反复亮灭）；修订 `TIMER_URGENT_T` 须按 `AGENTS §4` 先同步修订 `systems-index.md §3` |
| **Q7** | **主界面与局内属性展示** | 主界面「匠艺/行囊」名牌胶囊 + 「工坊行囊」双页签 + 局内合并弱展示微胶囊 | 主界面仅新增 1 个聚合入口，局内顶栏只挂 1 枚合并弱展示徽章（可点/暂停看明细），开局轻飘 1.5s 匠艺提示（L1 新手引导期屏蔽） |
| **Q8** | **道具体系升级与防刷规则** | **库存化**（日投放折豆 ≤ 15% ≈ 30 豆/日、单型上限 3 / 总上限 8 / 超限 50% 折豆）+ 老三件提质 + 新道具「**定格沙漏**」（比例时长 + 判星/速度分双补偿 + 每关限 1 次 + 仅 Boss 首通投放）+ **演出短冻结（上限 `1.0s`、手动操作即止、每关限 2 次）** + **看广告领用锁定 `Lv1`** + 明示「**使用道具不影响 3★ 评价**」 | 取代原「用道具续满连击窗」与「沙漏固定 12–18s」漏洞；消除无限广告白嫖 `Lv3` 与沙漏买星/买榜风险 |
| **Q9** | **分期落地拆细节奏** | **`0 期 → 1 期（含前 3 章梯次协调） → 2A 期（库存/提质/沙漏/短冻结） → 3 期（程序化光效+托盘，提前上线） → 2B 期（道具 Lv1–Lv3 升级 + 轨道二 A′） → 4 期（按数据决策，取消必做同色磁铁预设）`** | 把原过重的 2 期拆开，每期单一变量可控归因；3 期纯外观提前承接豆子回收 |
| **Q10** | **竞技模式与回放公平** | **每日挑战 / 冲刺模式采用全员统一固定基准规则**（与个人匠艺阶脱钩）；禅意禁用沙漏与轨道二；**录像头记录修饰器快照，托管/演示强制默认基准** | 彻底杜绝老号碾压新号；保证录像重演确定性与榜单唯一口径 |

---

## §1 现役系统诊断与 v2 重构依据

### 1.1 智能续选下 80% 实战命中 `_selectedIdleMs`（4.5s），而非无选中闲置（4.0s）
- 复核 [beads-game.ts](../../games/beads/src/game/beads-game.ts) `_stepIdleHint`（行 4428–4489）：默认开启「智能续选」，落完一拍后手里几乎总持有一颗锚珠，真正起作用的是 **`_selectedIdleMs`（`IDLE_HINT_SELECTED_DELAY_MS = 4500ms`）**。
- **要求**：修饰器必须同步纳管 `selectedIdleDelayMs`，且 0 期须为 `locatePulse` 收拢脉冲圆环（`play-page.ts`）补暖白外衬，否则玩家难以察觉定位脉冲。

### 1.2 查实两处隐藏代码耦合陷阱（0 期必拆）
1. **残局加速判定脆弱**：[beads-game.ts](../../games/beads/src/game/beads-game.ts) 行 4484 用 `this._idleNeedMs === IDLE_HINT_DELAY_MS` 精确相等来判断是否处于非 20s 罚时档。一旦延迟被修饰器动态修改，残局加速会静默失效 → **0 期改为显式布尔标志 `_idlePenalized: boolean`**。
2. **寻珠冷却进度条分母写死**：[snapshot-projection.ts](../../games/beads/src/game/beads-game/snapshot-projection.ts) 行 136 固定用 `LOCATE_HINT_COOLDOWN_MS (4000)` 归一化冷却条。当 CD 被改为 `7000ms / 5500ms / 4500ms` 时，进度条会出现错位或满条截断 → **0 期统一改以局内生效的 `modifiers.locateCooldownMs` 作分母**。

### 1.3 现网道具与主界面资产痛点
- [meta-save-schema.ts](../../games/beads/src/game/meta-save-schema.ts) 行 104–106 仅存 3 个一次性免费布尔值（`powerupFreeUsedWindow / Random / Tray`），**无道具库存**，奖励系统无法投放道具。
- 老三件同质化（抖豆筛大盘面随机撒 12 颗存在感极弱），缺少「冻结/救急」能力；玩家易误解「用道具会掉星」（实际仅影响 C7 无瑕奖 `500` 分，不影响 3★ 判星）。
- 主界面顶栏仅展示 `心 + 豆子`，缺少工坊成长身份与行囊资产入口。

### 1.4 现网其实已是「满配提示」，原方案压缩必撞「挂机不等式」
- 普通关连击每次落子将窗口重置为 `FLOW_COMBO_WINDOWS_S`（`Lv0..Lv4 = 3.2 / 3.0 / 2.4 / 1.9 / 1.5s`）。
- 盘→托取回 1 颗珠（[beads-game.ts](../../games/beads/src/game/beads-game.ts) 行 2243–2256）可续当前档窗口 `+40%`，即 **Lv0 实际可撑 `3.2 × 1.4 = 4.48s`**。
- **挂机不等式**：`triggerLocateHint` 会顺手软选珠子，玩家只需点击落子 ⇒ **只要 `CD ≤ W`（或叠加取回 `≤ 4.48s`），跟着寻珠按就能无限维持连击、跳过「肉眼找珠」核心玩法**。
  - 原 v1 方案 4 阶 CD `2.5s` 可挂机维持 `Lv0–Lv2（×2.5）`；
  - 原 v1 轨道二 CD `1.8s` + 「提示后 1.5s 内 `+12%`」可直接挂机维持 `Lv0–Lv3（×4.0）` 且激励放弃思考；
  - **v2 根本解法**：把「无自动提示（仅克制保底）」作为 0 阶，将现网满配抬为 4 阶封顶并**保证全阶中盘提示/CD 恒 `≥ 4.5s > 4.48s`**，在不改连击窗、不写复杂中性化逻辑的前提下数学免疫挂机。

### 1.5 实测前 4 大关现状：难度断层客观存在（印证梯次重构必要性）
基于 [design/levels/manifest.json](../../games/beads/design/levels/manifest.json) 与各单关 JSON 实测前 36 关（初始集 / A01 花间 / A02 林中 / A03 深海）：

| 大关 | 关序 | 尺寸范围 | 色数分布 | 时长范围 | 突出断层问题 |
|---|---|---|---|---|---|
| **初始集（mandala）** | L01–L09 | `24×24` → `39×39` | `4 → 6 → 9 → 13(Boss)` | `135s → 418s → 773s(Boss)` | **L06 已 9 色 418s，L09 Boss 已 13 色 773s（近 13 分钟）**，远超新手期承受力 |
| **A01 花间集** | L10–L18 | `22×22` → `43×43` | `5 → 6 → 9 → 13(Boss)` | `119s → 414s → 746s(Boss)` | 每章重新从低难拉到 13 色超难 Boss，重复陡升 |
| **A02 林中友** | L19–L27 | `24×24` → `51×51` | `4 → 6 → 9 → 13(Boss)` | `124s → 438s → 735s(Boss)` | Boss 盘面陡增至 `51×51` |
| **A03 深海湾** | L28–L36 | `24×24` → `42×42` | `4 → 6 → 9 → 13(Boss)` | `116s → 429s → 750s(Boss)` | 标准 `3简单+3中等+2难+1超难Boss` 模板（应自此章正式开启） |

> 注：L1–L9 前 9 关即包含 9 色与 13 色超难 Boss，若在「0 阶无满配提示」下原样保留，新手留存必崩；因此必须按 §3 将前 3 章重构为渐进梯次。

### 1.6 本次审计另行查实的 4 处代码隐患（须纳入对应期修补）
1. **残局判定漏算托盘珠（骗残局漏洞）**：[beads-game.ts](../../games/beads/src/game/beads-game.ts) 行 4484 仅查 `this._grid.misplacedCount <= max`，未计入已抓进托盘的 `tray.occupiedCount`。玩家剩 20 颗时抓 12 颗进托盘，即可提前白嫖残局快提示与 B 档视觉 → **0 期改为 `grid.misplacedCount + tray.occupiedCount <= endgameMax`**。
2. **匠人订单硬编码只数老三件**：[beads-game.ts](../../games/beads/src/game/beads-game.ts) 行 3759 写死 `used.windowRestore + used.randomRestore + used.trayRestore` → **2A 期接入沙漏前必须改为 `game._powerups.usedCount`**，否则用沙漏白拿 `no-powerup` 订单。
3. **`SOLVER_MAX_CELLS = 36` 会截断 7×7 熨贴片**：[motion.ts](../../games/beads/src/config/tuning/motion.ts) 行 277 与 [beads-game.ts](../../games/beads/src/game/beads-game.ts) 行 5803 在 `n > 36` 时会静默截断 → **2B 期升级熨贴片至 7×7（49 格）及吸附珠前必须同步扩容**。
4. **好友榜规则文案与实算口径失步**：[rank-panel.ts](../../games/beads/src/config/tuning/rank-panel.ts) 行 43–47 仍写「品质分 = 星级×1000 + ...（满分 4200）」，而普通关最佳分已切为新版 C7「关卡工坊分」（`settleBestByUid` → `settleTotalOf` 好友总榜）→ **建议随 0 期/1 期顺手订正，防玩家误解计分**。

---

## §2 总体解耦架构、模式隔离与奖励不变式（I-1 至 I-6）

### 2.1 数据流与单向注入边界

```mermaid
flowchart LR
    subgraph Meta["局外成长与资产（MetaState / 配置表）"]
        S["纯游玩勋章（进度+技艺）"] --> R["匠艺阶 CraftRank（0–4 封顶）"]
        SC["外观/陪伴/后续全部勋章"] --> H5["5 阶+ 大匠典藏（0 数值）"]
        W["奖励系统 / 体验券"] --> B["轨道二 FlowBuff（A′ 版）\n未满阶限时+1阶 / 满阶光韵+局外加速"]
        INV["工坊行囊（道具库存 / 等级 / 体验券）"]
        U["装扮馆四轴：台面 × 珠面 × 光效 × 托盘"]
    end

    subgraph Pipeline["开局解析管线（单局一次，热路径零分配）"]
        R --> M["resolveRunFlowModifiers()"]
        B --> M
        P["模式规则表 FLOW_MODE_POLICY\n（每日/冲刺统一固定基准）"] --> M
        M --> C["全局安全钳位 FLOW_MODIFIER_CLAMPS\n（中盘 ≥4500ms · 连击窗增量 = 0）"]
    end

    subgraph Runtime["局内运行（BeadsShell → BeadsGame → View）"]
        C --> G["BeadsGame.setFlowModifiers(mods)\n（只读标量消费）"]
        BASE["游戏基本规则（恒生效）\n告急警示+2s迟滞 / L1教学 / 挡路豆 / 智能续选"] --> G
        G --> HINT["提示子系统\n0阶保底 / 残局总未归位 / 主动寻珠 / B档洞察"]
        INV --> PU["道具系统（S6 无状态指令 → S5/Grid 执行）\n演出短冻结 ≤1.0s"]
        U --> V["渲染与感官管线\nPalette × MaterialFeedback × VfxTheme"]
    end
```

- **单向注入纪律**：`BeadsGame` **不持有** `MetaState`；由 `BeadsShell` 在开局/重开/切模式/激活体验券时调用纯函数 `resolveRunFlowModifiers()`，把只读定长对象注入 `BeadsGame.setFlowModifiers(mods)`。未注入或单测环境默认回落 `DEFAULT_RUN_FLOW_MODIFIERS`（托管与演示强制使用默认基准）。
- **录像确定性**：录像文件头须记录修饰器快照（`craftRank`、`locateEnabled`、`idleDelayMs`、`selectedIdleDelayMs`、`locateCooldownMs`、`endgameMax`、`endgameDelayMs`），避免回放与实局提示/状态偏差。

### 2.2 玩法模式隔离矩阵

| 玩法模式 | 基本规则（告急/教学/挡路豆） | 外观（光效/托盘） | 匠艺阶提示体系 | 轨道二【灵光心流 A′】 | 道具 / 定格沙漏 |
|---|---|---|---|---|---|
| **普通主线关** | 恒生效 | 生效 | 按玩家 `craftRank`（0–4） | 开放（未满阶+1阶体验 / 满阶光韵+局外加速） | 开放（沙漏每关限 1 次） |
| **Boss 关** | 恒生效 | 生效 | 按玩家 `craftRank`（0–4） | 开放（同上） | 开放（沙漏每关限 1 次） |
| **禅意重拼** | 恒生效（无倒计时） | 生效 | 按玩家 `craftRank`（0–4） | **禁用**（无倒计时无结算，防浪费券） | 沿用现网禁用（定格沙漏禁） |
| **每日挑战** | 恒生效 | 生效 | **全员统一固定基准**（与个人阶位脱钩，如统一开放残局 ≤6 颗 4.5s + 寻珠 CD 6.0s，或全员统一保底） | **强制隔离关闭** | 锁死 `Lv1` 或限次（禁用沙漏） |
| **冲刺模式** | 恒生效 | 生效 | **全员统一固定基准**（同上） | **强制隔离关闭** | 锁死 `Lv1` 或限次（**禁用沙漏**） |

### 2.3 工程铁律与红线
- **L1–L5**：不手工编辑 `.scene`/`.prefab`/`.meta`；`core` 与 `games/*/src` 禁止 `cc`；禁止 `Math.random()`；UI/渲染只读快照 `buildRenderModel()`。
- **热路径零分配**：修饰器解析仅在开局/状态切换帧执行；局内 `update` / `buildRenderModel` 仅读预分配标量/枚举字段。
- **`§3.8` 感官红线**：无真位移震屏（闹钟摇晃仅作用于 HUD 图标局部旋转/缩放）；呼吸与闪烁频率 `≤ 3Hz`（告急与提示均控制在 `0.8–1.2Hz`）。
- **`D1 reduceMotion`**：所有 A/B 档环、定位脉冲、盘面红边、闹钟摇晃、光效粒子在减弱动效下均退化为高对比静态呈现，零往复、零缩放震荡。
- **包体红线**：`VfxTheme` 全部走程序化矢量绘制，**0 新增 PNG 贴图**；主包 ≤ 4MB、总包 ≤ 20MB。
- **真源纪律（`AGENTS §4`）**：`TIMER_URGENT_T` 改动态 `clamp(10%, 10s, 20s)` + `+2s` 迟滞、前 3 章难度梯次白名单、沙漏比例常量等，施工前均须先同步修订 `games/beads/design/gdd/systems-index.md §3`。`FLOW_COMBO_WINDOWS_S` **不动**。

### 2.4 六条奖励与公平不变式（I-1 至 I-6，须转为自动化断言）

| ID | 不变式内容 | 检验手段 |
|---|---|---|
| **I-1** | **防提示挂机**：所有阶位（含体验券）的中盘 `idleDelayMs / selectedIdleDelayMs / locateCooldownMs` 均 `≥ 4500ms > 3200ms × 1.4 = 4480ms`；残局判定必按**总未归位珠数** `grid.misplacedCount + tray.occupiedCount` | 单测遍历全阶位 × 全模式；「只跟提示 Bot」仿真 ≥Lv2 时间占比 `< 5%` |
| **I-2** | **零倒错激励**：任何局内加分、连击加成、匠人订单均不得以「使用了提示/道具」为触发前提；轨道二不改动局内分数、不污染好友总榜 | 单测断言 `flowActionScoreBonus === 0` 且结算写榜源与无 buff 局完全一致 |
| **I-3** | **加时/冻时双补偿**：任何冻结或加时效果（定格沙漏、连击加时）必须同时补偿判星 `total` 与速度奖分子 `effectiveRemaining = max(0, remaining - freezeSec)` | 单测对比「同有效用时下沙漏局 vs 非沙漏局」⇒ 星级与速度分完全相等 |
| **I-4** | **零付费换手感**：影响 1–4 阶提示能力的勋章必须 100% 源自纯游玩（进度/技艺），**剥离全部外观购买与付费项**；竞技模式与个人阶位彻底脱钩 | 单测断言修改拥有皮肤/桌垫数量时 `resolveCraftRank()` 零变化 |
| **I-5** | **道具不代打高连击**：道具归位的珠子不计 streak、不计心流分；道具演出仅做封顶短冻结 `min(演出时长, 1.0s)`（扫豆刷 `0.8s`），手动操作即终止、每关限 2 次；`no-powerup` 订单读取 `usedCount` | 单测覆盖：用道具后 streak 不增、冻结超 `1.0s` 自动恢复、提前落子即解冻、用沙漏 `no-powerup` 判定为 `false` |
| **I-6** | **经济紧平衡**：日常道具库存投放折豆 `≤ 日产出 15%`（约 30 豆/日），库存上限单型 `≤ 3` / 总 `≤ 8` / 超限 50% 折豆；看广告领用锁定 `Lv1`；**2A/2B 上线前必重跑 207 关「首通不赚豆」bot 仿真** | 经济审计表 + `phase1-p0-bot-sim` 复跑 0 违例 |

---

## §3 前 3 大关新手梯次难度规则与保底边界（新增）

### 3.1 「基本规则恒生效」vs「0 阶防退坑保底」vs「勋章解锁」三分界

为防止“把一切提示归零”造成新手以为卡死或找瞎眼退游，严格划定三条边界：

| 类别 | 包含内容 | 生效范围 | 设计理由 |
|---|---|---|---|
| **A. 游戏基本规则** | ① **倒计时告急全套警示**（`clamp(10%,10s,20s)` + `+2s` 迟滞 + 盘缘红呼吸 + 闹钟单拍轻摆 + 放大态左右微光）<br>② **L1 新手引导三步**<br>③ **0 空格「挡路豆」防假死提示**（加粗 3px + 暖白衬）<br>④ **智能续选**（交互 QoL，默认开、设置可关） | **0 阶自带，恒生效，永不受勋章或模式削弱** | 闹钟是核心规则底线；挡路豆防满槽无空格误判 Bug；智能续选减少机械点击，非解题提示 |
| **B. 0 阶防退坑保底** | ① **超长无操作保底**：无选中停顿 `≥ 10.0s` 弹克制 A 档兜底蓝环<br>② **极末残局保底**：总未归位珠 **`≤ 4` 颗**且停顿 **`≥ 8.0s`** 标出漏网珠（A 档） | **0 阶默认保留**（高阶更快更好的规则覆盖之） | 杜绝新手对着最后 1–2 颗同色豆发呆超时卸载；`8s/10s` 远超连击窗，绝无挂机收益 |
| **C. 勋章质变解锁** | 残局提速与扩容（`≤6→≤9` 颗、`4.5s→3.5s`）、主动「寻珠指路」按钮（`7.0s→5.5s→4.5s`）、中盘闲置与选中防卡壳（`5.0/5.5s→4.5/5.0s`）、危急/残局自动切 **B 档**强视觉 | **1–4 阶逐项解锁，4 阶封顶** | 每一阶都是「从无到有 / 明显变好用」的真实质变，且全部留在 `≥ 4.5s` 安全区 |

### 3.2 前 3 大关梯次难度配比表（A03 起回归标准大关）

前 3 章（共 27 关）**豁免**现网常规 `3简单 + 3中等 + 2难 + 1超难Boss` 模板，确保玩家在拿齐 4 阶封顶能力后再进入标准难度：

| 章节 | 关序 | 建议难度配比（色数 / 规模 / 时长带） | 目标解锁匠艺阶 | 核心教学与体验目标 |
|---|---|---|---|---|
| **初始集（mandala）** | L01–L09 | **6 简单 + 3 中等（末关轻量过渡 Boss）**<br>• L01–L06：`4–5 色` / `20–28²` / `90–160s`<br>• L07–L08：`5–6 色` / `26–30²` / `150–210s`<br>• L09 过渡 Boss：`6–7 色` / `≤32²` / `220–280s`（**移除现网 13 色 773s 断层**） | • 通 L01 → **1 阶**<br>• 通 L05 → **2 阶**<br>• 通 L09 Boss → **3 阶** | 第 1 关认识基本规则；L05 前拿主动寻珠，平滑跨过 `6 色`；L09 打完拿到中盘兜底与 `5.5s` 寻珠，建立首日爽感 |
| **A01 花间集** | L10–L18 | **3 简单 + 4 中等 + 2 轻难（Boss 控 8–9 色）**<br>• 前段：`5–6 色` / `24–30²`<br>• 中后段：`6–8 色` / `30–34²`<br>• L18 过渡 Boss：`8–9 色` / `≤36²` / `300–400s` | 稳固 **3 阶**，逐步冲击 **Lv3 连击**与累计星数 | 让玩家充分体验中盘闲置兜底与 `5.5s` 寻珠配合多色盘面的连击节奏 |
| **A02 林中友** | L19–L27 | **1 简单 + 3 中等 + 4 难 + 1 准超难 Boss**<br>• 覆盖 `6–11 色` / `30–40²`<br>• L27 Boss：`10–11 色` / `≤42²` / `420–540s` | **通 L20 / 满 60★ + Lv3 连击 → 4 阶封顶**（含危急 B 档） | 在正式进正常难度大关前，验证并拿齐全部永久封顶能力，完成新手→熟练工坊的完整过渡 |
| **A03 深海湾及以后** | L28–L207 | **回归标准大关规则**：`3 简单 + 3 中等 + 2 难 + 1 超难 Boss（12–14 色）` | 已持 **4 阶封顶**（后续收集走 5 阶+ 外观） | 公平、饱满的正篇体验，4 阶封顶能力完整护航，无二次数值膨胀 |

### 3.3 关卡调序落地边界（最小破坏原则）
1. **稳定身份 `uid` 零变动**：调整章节编排只重排关卡槽位序（`manifest.entries` 归属），**绝不修改已有 `uid` 与单关历史星账键**。
2. **优先库内换位调序**：从现有 207 关库中抽取匹配色数/豆数的关卡填补初始集/A01/A02 过渡位，仅在过渡 Boss 不足时微调或替换 `≤ 2` 只 Boss。
3. **显式豁免白名单**：先在 `systems-index.md` 登记「前 3 章梯次规则」，再在 `levels:check` 校验器里为 `mandala / A01 / A02` 配置梯次难度带白名单，避免误拦。
4. **首通豆释放节奏控制**：详见 §8-②（前 3 章降难会让固定 `990 豆/章` 提前释放，须靠提前 3 期外观回收豆子）。

---

## §4 0 期详细落地方案（基建解耦 + 清晰度补齐 + 告急基本规则升级）

> **⚠️ 前置动作**：开工前须先同步修订已提交的 **`WXG-T-1346`** 两份交接单（0A `beads-phase0-flow-modifiers-core` / 0B `beads-phase0-hint-urgent-ui`），对齐下表的新字段与安全钳位下限。

### 4.1 0 期定位
建牢支持「0 阶保底 → 1–4 阶质变解锁 → 模式统一基准」的 `FlowModifier` 纯数据管线，拆除两处代码耦合陷阱与残局漏算托盘漏洞，补齐 4 类局内提示与倒计时基本规则（含 `+2s` 迟滞防抖）的清晰度，并提供 Harness 一键对比探针。

### 4.2 改动文件与契约清单

| 模块 / 文件 | v2 改动内容 |
|---|---|
| 新建 `games/beads/src/systems/flow-modifiers.ts` | 纯函数 engine-free 模块：① 定义只读 `RunFlowModifiers`（`craftRank`、`locateEnabled: boolean`、`idleDelayMs`、`idleEndgameDelayMs`、`idleEndgameMaxUnplaced`、`selectedIdleDelayMs`、`locateCooldownMs`、`fallbackIdleMs`、`fallbackEndgameMax`、`fallbackEndgameMs`、`hintStyleTier: 'A' \| 'B'`、`dynamicStrongHintOnUrgent`）；**移除 `lowMidComboGraceSec` 与 `flowActionScoreBonus`（均恒为 0）**；② 定义 `FLOW_MODIFIER_CLAMPS` 全局硬钳位：中盘 `idleDelayMs >= 4500`、`selectedIdleDelayMs >= 4500`、`locateCooldownMs >= 4500`；③ 定义 `FLOW_MODE_POLICY`（每日/冲刺统一固定基准，禅意禁用轨道二）；④ 导出 `DEFAULT_RUN_FLOW_MODIFIERS`（托管/演示/单测默认值）与 `resolveRunFlowModifiers(input)`。 |
| `games/beads/src/game/beads-game.ts` | ① 持有 `_flowMods` 与 `setFlowModifiers(mods)`；② `_stepIdleHint` 新增显式 `_idlePenalized: boolean` 替代 `_idleNeedMs === IDLE_HINT_DELAY_MS`；③ **残局判定口径改为 `this._grid.misplacedCount + this._tray.occupiedCount <= _flowMods.idleEndgameMaxUnplaced`**（堵死抓珠进托盘骗残局）；④ `triggerLocateHint` 守卫 `_flowMods.locateEnabled` 且冷却消费 `_flowMods.locateCooldownMs`；⑤ 倒计时告急阈值改为 `clamp(round(timeTotal * 0.10), 10, 20)`，**叠加 `+2s` 迟滞防抖**（跌破 `T_urgent` 进入告急，拉回 `T_urgent + 2` 以上才退出；禅意恒 `false`）；⑥ `settleBestByUid` 口径零改动（因无局内 buff 加分）。 |
| `games/beads/src/game/beads-game/snapshot-projection.ts` & `state.ts` & `snapshot-shards.ts` | ① 寻珠冷却归一化分母改为 `_flowMods.locateCooldownMs`，并透出 `locateEnabled: boolean`；② 快照新增只读 `hintStyleTier: 'A' \| 'B'` 与告急状态字段；③ 4 阶动态切档逻辑：`dynamicStrongHintOnUrgent && (unplacedTotal <= endgameMax \|\| tray.freeCount <= SMART_URGENT_FREE_SLOTS)` ⇒ `'B'`，否则 `'A'`。 |
| `games/beads/src/view/play-page.ts` | ① 闲置环/落子环优先读 `snap.hintStyleTier`（回落 `HINT_STYLE_TIER`）；② `!snap.locateEnabled` 时隐藏或弱化显示锁态寻珠位（附简短解锁条件气泡）；③ `locatePulse` 收拢圆环补 `palette.panel` 暖白外衬；④ 挡路豆四角折线由 `2px` 加粗至 `3px` 并补暖白底衬；⑤ 告急态顶栏闹钟图标每秒心跳拍单峰 `scale 1.0→1.14→1.0` + `±10°` 钟摆轻晃（300ms 停稳，D1 静退）；⑥ 告急态放大模式下叠加屏幕左右极轻软红边缘微光（`α 0.10↔0.24`，D1 静态）。 |
| `games/beads/src/view/bead-outline.ts` | 复用缓存的贴边剪影多边形（`back: true` 底图通道，零重建零分配），新增告急外轮廓描边/红晕叠加：过渡为珊瑚红 `palette.danger` + 外扩软红晕，1Hz 正弦呼吸（`α 0.25↔0.72`；D1 常亮静态红边）。 |
| `games/beads/src/config/tuning/rank-panel.ts` | 顺手订正旧文案「品质分…（满分 4200）」为当前实际规则说明（新版 C7 工坊分总榜），消除规则说明与实现脱节。 |
| `dev/harness` / `beads-shell.ts`（dev-only） | URL 参数 `?flowRank=0..4&hintTier=A\|B&forceUrgent=1`（Cocos 生产构建永不读取），便于零成本目测与 A/B 对比。 |

> **同步纪律**：音画统一将 `TIMER_URGENT_T` 改为动态 `clamp(10%, 10s, 20s)` + `+2s` 迟滞前，先按 `AGENTS §4` 更新 `games/beads/design/gdd/systems-index.md §3`。

---

## §5 1 期详细落地方案（纯游玩匠艺阶 + 存量迁移 + 行囊入口 + 弱展示）

### 5.1 新版「匠艺阶（CraftRank）」阶梯表（纯游玩解锁，4 阶封顶，连击窗 `+0s`）

| 阶位 | 称号 | 纯游玩解锁门槛（零外观购买） | 解锁/提升的核心能力（含 0 阶保底覆盖） | 挂机安全校核 |
|---|---|---|---|---|
| **0 阶** | 初入工坊 | 初始（L1） | **无主动寻珠按钮、无中盘常规提示**；仅留基本规则 + **保底防退坑**（无选中 `≥10.0s` 兜底环；总未归位 `≤4` 颗且停顿 `≥8.0s` 标漏珠，A 档） | `8s/10s >> 4.48s` ✅ |
| **1 阶** | 入门匠徒 | **通 L1**（第 1–2 分钟） | 解锁 **「残局收尾提示」**：总未归位珠 **`≤6` 颗**、停顿 **`4.5s`** 自动标漏珠（A 档） | 仅残局生效，中盘仍为保底 ✅ |
| **2 阶** | 熟练工坊 | **通 L5 或累计 10★**（进 6 色前） | 解锁 **主动「寻珠指路」按钮（CD `7.0s`）** | `7.0s > 4.48s` ✅ |
| **3 阶** | 灵手画师 | **通初始集 Boss L9 或累计 25★** | 解锁 **「中盘闲置兜底」**（无选中 `5.0s` / 选中防卡壳 `5.5s`）；寻珠 CD 缩至 **`5.5s`** | `5.0/5.5s > 4.48s` ✅ |
| **4 阶** | 工坊名匠（**数值永久封顶**） | **累计 60★ 或通 20 关 + 单局达 Lv3 连击** | 解锁 **「局势洞察」**：残局阈值放宽 **`≤9` 颗（`3.5s`）**；**残局（`≤9`）或空槽 `≤2` 自动切 B 档强视觉**；中盘闲置 **`4.5s`** / 选中 **`5.0s`** / 寻珠 CD **`4.5s`**；**连击窗 `+0s` 不动** | 中盘全项 **`≥4.5s > 4.48s`** ✅ |
| **5 阶+** | 大匠典藏 | 后续全部勋章（含外观/陪伴册） | **0 新增永久数值**：大匠徽章 / 纪念豆 / 3 期光效与托盘皮肤 / 荣誉挂件 | 零通胀 ✅ |

> **关键配套 ①（补齐勋章锚点）**：现役 `CRAFT_STAMPS`（16 枚）的进度册只有 `first_clear(1) / arc_master_1(10) / star_collector_30 / star_collector_100`，缺少对齐前 3 章的 `L5 / L9 Boss / L20` 锚点。1 期实施时须在 `daily-challenge.ts` 进度册补齐锚点勋章（或直接让 `resolveCraftRank` 读取既有 `clearCount / totalStars / bossMandalaCleared / maxComboTierReached` 事实字段并同步展示为对应勋章条目），详见 §8-③。
>
> **关键配套 ②（存量老档保护）**：对于已经通关/拿星的老玩家档案，上线时必须按历史 `starsByLevel / totalStars / maxComboTier` **自动追溯解锁对应阶位与勋章**，严禁让老玩家登录后出现提示能力倒退的负体验。

### 5.2 改动文件与 UI 落位清单

| 模块 / 文件 | 具体落地内容 |
|---|---|
| `games/beads/src/systems/daily-challenge.ts` & `flow-modifiers.ts` | 新增纯函数 `resolveCraftRank(progressFacts)`（**严格不传入外观/皮肤拥有数**），返回 `{ rank, title, nextHint, currentSummary, nextSummary }`。 |
| `games/beads/src/game/beads-shell.ts` | ① 进关/重开/切模式时解析 `resolveRunFlowModifiers({ craftRank, mode })` → `game.setFlowModifiers(mods)`；② 晋升时复用 Toast 弹 `匠艺晋升 {rank}阶 · {title}：{新能力短句}`；③ 录像头写入修饰器快照。 |
| `games/beads/src/view/gallery-view.ts` & `meta-types.ts` | 印章页顶部汇总条升级为双行（明示「进度/技艺勋章驱动匠艺阶，外观/陪伴册解锁典藏荣誉」），避免玩家误以为买皮肤能涨手感。 |
| `games/beads/src/view/meta-menu.ts` & `meta-layout.ts` | 主界面克制新增 **1 枚「匠艺 / 行囊」名牌胶囊**，点击打开双页签「**工坊行囊**」（① 工具与体验券 ② 匠艺与生效能力）。 |
| `games/beads/src/view/play-page.ts` | ① 顶栏闹钟旁极窄合并弱展示微胶囊 `🏅X阶`（点开/暂停看明细）；② 非 L1 教学关开局轻飘 1.5s 暖木小标；③ 已解锁寻珠钮且单局连续 2 次无选中闲置或 1 次选中脉冲未操作时，给左侧寻珠胶囊一次白衬呼吸轻引。 |

---

## §6 2A / 3 / 2B / 4 期演进蓝图（拆细解耦，可控归因）

### 6.1 2A 期：道具库存化 + 老三件提质 + 「定格沙漏」+ 演出短冻结
- **道具库存化与预算护栏（满足 I-6）**：
  - `meta-save-schema.ts` 将 `powerupFreeUsed*` 迁移为账号级 `powerupStock: Record<PowerupType, number>`（老档未用过的免费布尔值无损迁为 `1`）。
  - 现网无广告稳态日产出约 **`~210 豆/日`**（签到 46 + 复刷上限 45 + 备料/周箱 74 + 每日/连胜 46）。**库存投放折豆严控 `≤ 15%`（约 `30 豆/日`）**：签到第 3/6 天各 1 个扫豆刷（60）、周宝箱 1 个熨贴片（150）、印章晋升抖豆筛（80）；**定格沙漏不进日常投放，仅放在 Boss 首通奖励中**。
  - **库存上限**：单型 `≤ 3`、总数 `≤ 8`，超出部分按 **50% 折豆**发放（防囤货冲关）。
- **老三件提质（保持单价与无上限购买结构，先看数据再谈升级）**：
  - **聚色抖豆筛（`randomRestore`）**：优先聚拢归位最少/最零散的 1–2 种颜色（或选中色），更易引爆单色齐备扫光；
  - **扫豆刷（`trayRestore`）**：换出的珠优先直接配对归位，降低二次错位；
  - **熨贴片（`windowRestore`）**：保持 `6×6` 基础效果（为后续 2B 预留，先验体验）。
- **新道具「定格沙漏（Time Freeze）」（满足 I-3 / I-5）**：
  - **比例时长**：`clamp(round(levelTime × 0.06), 8, 30)` 秒（Lv2/Lv3 预留 `8% / 10%`），解决固定秒数对短关（20–30%）过强、对长 Boss（2–3%）过弱问题。
  - **双补偿防买星/买榜**：冻结秒数累计进 `freezeSec`，判星 `total + freezeSec` 与速度奖分子 `effectiveRemaining = max(0, remaining - freezeSec)` 同步补偿，同有效用时下星级与速度分完全不变。
  - **使用限制**：每关最多 **1 次**（不可叠加）；**冲刺与禅意模式禁用**；冻结期盘面告急红边暂退为冰蓝微光，解冻后若仍低于阈值平滑恢复。
  - **必修复代码坑**：[beads-game.ts](../../games/beads/src/game/beads-game.ts) 行 3759 匠人订单 `no-powerup` 判定改为 `game._powerups.usedCount`。
- **演出封顶短冻结（取代原「续满连击窗」，满足 I-5）**：
  - 道具飞珠演出期间仅冻结连击窗 **`min(演出时长, 1.0s)`**（同帧瞬发的扫豆刷统一给 `0.8s` 手感切换保护），**玩家提前手动落子/取回即刻解除冻结**，每关最多触发 **2 次**；道具归位珠不计 streak 与心流分。
  - **购买确认弹窗护栏**：现网 `_pendingBuy` 弹窗期间不暂停游戏；若后续改为弹窗暂停，须同步压暗/模糊盘面防白嫖暂停看盘。
- **心理门槛优化（零成本）**：在行囊与道具确认窗明确文案 **「使用道具不影响 3★ 评价」**。
- **上线前必检**：重跑 207 关「首通不赚豆」bot 仿真（v2.23 判据）。

### 6.2 3 期（建议提前至 2A 后先上）：程序化光效升级 + 独立「光效主题」与「托盘皮肤」
- **为何提前**：零数值风险、0 PNG 包体增量、体感收益高，且能**及时承接前 3 章梯次降难提前释放的首通豆（每章 990 豆）**。
- **5 项程序化矢量升级（≤3Hz、零 GC、D1 静退）**：① 飞珠轻尾迹（2–3 枚残影）；② 落座冲击微粒形态（圆环/樱瓣/水纹双圈/菱星金箔）；③ 连击星芒/Fever 边缘光/工艺飘字配色；④ 单色齐备扫光与过关彩带形态；⑤ 体验券激活期盘框专属光韵。
- **装扮馆四件套**：台面垫 × 珠面材质 × **光效主题（`VfxTheme`）** × **托盘皮肤**（胡桃木/樱花漆盘/青瓷玉盘/竹编托盘/咪豆爪印木盘）。
- **局内轻量荣誉挂件（≤36px）**：承载 5 阶+、Boss 首通、咪豆陪伴等收集成果（高连击/过关轻呼应）。

### 6.3 2B 期：道具 `Lv1–Lv3` 升级 + 轨道二【灵光心流 A′】
- **道具 `Lv1–Lv3` 升级（豆子回收口）**：
  - 升级定价建议：`Lv1→Lv2` **250–350 豆**，`Lv2→Lv3` **500–700 豆**（结合 2A 后实际豆子存量微调）；
  - **广告公平防贬值**：**看广告临时领用固定按 `Lv1` 生效**，仅账号库存 / 豆子购买享受 `Lv2 / Lv3` 强化效果；
  - **前置修复**：将 `SOLVER_MAX_CELLS`（[motion.ts](../../games/beads/src/config/tuning/motion.ts) 行 277）由 `36` 扩容至至少 `64`，避免 7×7 熨贴片（49 格）及吸附珠被静默截断；
  - **上线门禁**：必须用 `Lv3` 道具重跑 207 关「首通不赚豆」bot 仿真，确认 0 违例。
- **轨道二【灵光心流 A′ 版】**：
  - 参数规范：`mode: 'active_sec'`（默认局内有效计时，切后台/菜单/暂停冻结），单券 **`120s`**，**不叠加只顺延**，持券上限 **`3`**，每日获取上限 **`1`**；
  - 效果分层：**未满 4 阶**玩家开启后限时**提前体验高 1 阶手感**（仍受 `≥4.5s` 安全钳位）；**已满 4 阶**玩家开启后获得 **「专属盘框光韵 + 少量局外豆子（设日上限如 +30 豆/日）或备料单落豆进度 ×1.5」**；
  - **绝不触碰局内分数公式、不突破 4 阶速度上限、不进每日/冲刺/禅意**。

### 6.4 4 期（按数据决策，取消预设）
- 原拟「同色磁铁」与升级后的「聚色抖豆筛」能力高度重叠，且易令休闲游戏工具带膨胀。**v2 取消 4 期必做同色磁铁预设**，待 2A/2B 上线数据回传后再决定是否需要机制正交的新道具。
- 持续扩充纯配置表印章册与季节光效主题（零改底层）。

---

## §7 上线前验收检查清单与量化数值门禁

### A. 目测视觉检查点（Browser Harness + 真机）

| # | 检查场景 | 基线 / 0 阶 | 目标预期 | 通过判据 |
|---|---|---|---|---|
| **V1** | 选中防卡壳 / 寻珠定位脉冲 | 单层 2.5px 蓝圆易淹没 | 暖白外衬 + 蓝主环收拢 | 密集彩珠区余光一眼捕捉 |
| **V2** | 挡路豆四角折线提示（0 空格态） | 2px 细线弱提示 | 3px 加粗 + 暖白底衬 | 0 阶亦恒生效，清晰提示先移开腾洞 |
| **V3** | 倒计时告急 + `+2s` 迟滞防抖（`?forceUrgent=1`） | 仅顶栏红木牌易漏看 | 0 阶即全量生效：盘缘 1Hz 珊瑚红呼吸 + 放大态左右软红微光 + 闹钟每秒 `1.14×` / `±10°` 单拍轻摆；加时须拉回 `T_urgent+2s` 才退出 | 短关不晚、Boss 不吵；压线连击加时不反复闪烁；红边不盖珠面 |
| **V4** | 0 阶保底 vs 4 阶动态切档（`?flowRank=0` vs `4`） | 0 阶无主动寻珠、无中盘快提示 | 0 阶仅超长停顿保底（10s/残局≤4 颗 8s）；4 阶常规 A 档、总未归位 ≤9 或空槽 ≤2 自动切 B 档 | 抓珠进托盘无法提前骗开 B 档；切换无闪烁 |
| **V5** | 寻珠胶囊锁态与动态 CD 进度条 | 分母写死 4s | 0–1 阶显示锁态提示；2/3/4 阶 `7.0s / 5.5s / 4.5s` 均从 100% 完整走回 0% | 进度条与可再点时机严格一致 |
| **V6** | 印章汇总、主界面名牌、工坊行囊、局内弱展示 | 仅 `已收集 X/16` | 明示纯游玩勋章驱动阶位、外观册走典藏；375px 与大字模式无截断/重叠 | 信息分层清晰，不堆砌大厅 |
| **V7** | D1 减弱动效 | 静态环 | A/B 环、定位脉冲、盘面红边、闹钟摇晃全退为高对比静态 | 零往复、零闪烁、轮廓清晰 |
| **V8** | 48×48 满盘缩放平移 | — | B 档环与告急外轮廓紧贴图案不溢出、帧率稳定 | 无脏边缘与掉帧 |

### B. 量化数值验收门槛（替换原经验估算）

1. **4 阶相对 0 阶分数涨幅**：普通关工坊分 **中位数涨幅 ≤ 8%、P90 涨幅 ≤ 5%**（确保高手上限不被提示膨胀）。
2. **挂机 Bot 仿真**：「只跟提示 + 寻珠（含尝试盘→托取回）」的 bot 在 4 阶下，**连击档位 `≥ Lv2` 的时间占比 `< 5%`**。
3. **沙漏零白赚校验**：构造相同有效用时（排除冻结时长）的沙漏局与非沙漏局，**星级与速度分误差严格为 0**。
4. **前 3 章梯次体验指标**：初始集 / A01 / A02 首通率、单关平均耗时呈平滑递增，无 L06/L09 陡断层；L1 通关后 100% 触发 1 阶晋升。
5. **每日/冲刺公平性**：用 0 阶号与 4 阶号进入每日挑战/冲刺，验证生效提示参数与寻珠 CD **逐字节完全一致**。

### C. 自动化工程门禁（CI / 单测必过项）
- `tests/flow-modifiers.test.ts`：覆盖 I-1 至 I-5 全部断言（全阶位全模式 `≥ 4500ms`、外观数量变动零影响阶位、每日/冲刺脱钩、残局总未归位口径、广告锁 Lv1）。
- 回归 `tests/idle-hint.test.ts`、`tests/flow-hint-core.test.ts`、`tests/scene-vfx.test.ts`：覆盖 `_idlePenalized`、动态冷却分母、告急 `+2s` 迟滞防抖、D1 静退。
- 执行全仓 `pnpm run verify`（含 `typecheck`、`framework:sync --check`、`levels:check`、48×48 压测、全量 vitest）及 `check:size`。
- 2A / 2B 上线前必跑 `phase1-p0-bot-sim` 复验 207 关「首通不赚豆」0 违例。

---

## §8 调整后二次深度 Review：剩余 4 项重大缺陷与前置阻塞

> 按用户要求，在完成上述全部原则与数值修补后，再次从工程落地与全局经济视角做了一轮逆向审视，**仍有 4 项必须提前拍板或专单解决的重大缺陷/前置阻塞**：

| # | 级别 | 剩余重大缺陷 / 阻塞 | 具体影响与风险 | 解除/应对建议 |
|---|---|---|---|---|
| **①** | **P0 前置阻塞** | **前 3 章梯次重排冲击 `levels:check` 门禁、过渡 Boss 资产与星账展示** | 现网 207 关按标准模板生成并受 `levels:check` 校验；初始集 L09（13 色 773s）等关须从 207 关库换位调序或重做过渡 Boss（≤2 只），虽保 `uid` 不动，但会改变玩家看到的第 N 关序与章节封面缩略图，且必须先改 `systems-index.md` 才能改校验器 | **单开独立关卡调序策划/工具单**，先跑库内换位预览清单给用户拍板，再与 1 期协同上线；切忌和 0 期代码重构绑在同一批提交 |
| **②** | **P1 经济风险** | **前 3 章降难 + 2A 库存投放会导致早期豆子过快溢出** | 现网固定首通豆 **`990 豆/章`**（初始集+A01+A02 合计 `2,970 豆`）。梯次降难后玩家拿满 3★ 的时间会提前 2–3 天，若 2A 库存投放同期上线、而 3 期外观/2B 升级还没就位，早期会出现“豆子花不掉、道具白送到溢库” | **严格执行新分期**：3 期（程序化光效 + 托盘皮肤，零数值风险）**提前到 2A 紧接上线**作为主要早期豆子回收口，且 2A 初期收紧日常库存投放频率 |
| **③** | **P1 配置缺口** | **现役 16 枚 `CRAFT_STAMPS` 进度册缺少 `L5 / L9 Boss / L20` 精准锚点** | 现役进度册仅含 `first_clear(1) / arc_master_1(10) / star_collector_30 / star_collector_100`，且其余 12 枚里有 4 枚属外观购买（已剥离）、4 枚属陪伴册；若不补齐勋章条目，1 期阶位条件（§5.1）与印章册展示页会出现“条件对不上具体勋章”的割裂感 | 在 1 期实施时扩充进度册（新增 `clear_5 / boss_mandala_clear / clear_20` 等纯游玩勋章，可同步评估微调旧单枚奖励豆保持总发豆不变），并在老档上线时自动追溯补发 |
| **④** | **P0 工程阻塞** | **已提交的 0A/0B 交接单（`WXG-T-1346`）与 v2 方案严重冲突** | 提交 `532113b61` 中的 `production/specs/beads-phase0-flow-modifiers-core/` 与 `beads-phase0-hint-urgent-ui/` 仍写着旧安全下限（`idleDelayMs >= 2000`、`locateCooldownMs >= 1500`、`lowMidComboGraceSec <= 0.3`）、旧残局口径（仅 `grid.misplacedCount`）且缺少 `locateEnabled`、0 阶保底与告急 `+2s` 迟滞防抖。若直接按旧交接单施工，会立刻把已被否决的挂机漏洞写进代码 | **立即暂停按 `WXG-T-1346` 施工**，优先发一笔修订单把 0A/0B 交接单对齐本版 §4 后再放行实现端开工 |

### 推荐执行优先级
1. **第 1 步**：同步修订 `WXG-T-1346`（0A/0B 交接单）并先更新 `systems-index.md §3` 告急动态阈值与 `+2s` 迟滞 → 放行 **0 期**施工。
2. **第 2 步**：并行起草「前 3 章库内换位调序清单 + `CRAFT_STAMPS` 进度册补齐锚点」提案供拍板 → 落地 **1 期**。
3. **第 3 步**：**2A 期**（库存/老三件提质/沙漏/短冻结 + 207 关仿真）→ 紧接 **3 期**（光效+托盘提前回收早期豆子）→ **2B 期**（道具升级 + 轨道二 A′）→ **4 期**（数据驱动）。

---

## §9 系统边界防线速查表

| 风险 / 边界 | 硬防线 |
|---|---|
| **提示过强替代找珠** | 0 阶仅保底；1–4 阶全项中盘 `≥4.5s > 3.2×1.4`；连击窗 `+0s` 不动 |
| **抓珠进托盘骗残局** | 统一按 `grid.misplacedCount + tray.occupiedCount` 计算总未归位珠数 |
| **L1 新手信息过载** | `onboarding` 激活期屏蔽匠艺浮标与非引导脉冲；告急、挡路豆恒生效 |
| **花钱买皮肤/广告白嫖换强度** | 匠艺阶剥离外观印章；看广告领道具固定 `Lv1`；轨道二 A′ 零局内加分 |
| **沙漏买星买榜 / 道具白保 Lv4** | 沙漏双补偿 + 每关限 1 次 + 冲刺禁用；演出短冻结 `≤1.0s` + 手动即止 + 每关限 2 次 |
| **告急红与提示蓝打架** | 红在外围（剪影外轮廓 + 闹钟 + 放大态左右屏缘），蓝/珠色在内圈（格位环 + 白衬） |
| **老玩家存档倒退** | 1 期按历史通关/星数自动追溯补发勋章与阶位；2A 期 `powerupFreeUsed*` 无损迁库存 `1` |

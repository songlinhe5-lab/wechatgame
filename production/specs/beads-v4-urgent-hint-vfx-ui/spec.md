# Wave 1-B · 告急宽光晕两段递进、E1–E3 增强与 M5 进度条 Spec

- **Feature**: `beads-v4-urgent-hint-vfx-ui`
- **Task ID**: `WXG-T-1350`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（Wave 1-B · 纯视图表现，强依赖 WXG-T-1349 合并后开工，0 Figma / 0 新音效）`
- **Base Commit**: `f79681f5de6daaeed1d4e376899dc413d182218a`（已锚定 `WXG-T-1349` 二轮盲审 PASS 节点）
- **Authoritative Sources**:
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.5 §4 E1–E3 / U1 / M1 / M5）
  - `production/specs/beads-v4-flow-modifiers-and-hint-core/spec.md`（`WXG-T-1349` 上游只读快照字段契约）
  - `games/beads/design/art/art-bible.md §3.5/§4.3`（禁金色靠近珠面红线）
  - `docs/architecture/ui-architecture-beads.md §12`（金样先登后采纪律）
  - `knowledge/lessons/` 命中条目：`K-052` / `K-077` / `K-082` / `K-186` / `K-243`

## 1. Why

替代已取消的旧单 `WXG-T-1347`，**只消费 `WXG-T-1349` 已落盘的只读快照字段**（零触碰 `game/**` 与 `systems/**`，0 Figma / 0 新音效），完成 U1 倒计时告急双层宽光晕+U 型框+盘缘唯一优先级栈、E1–E3 三层双钳位夹心环+挡路豆底衬+色盲联动、复建左下寻珠胶囊绘制、托盘微光点描边与满槽微抬、清色末珠扩环、M5 3px 完成度进度条、`rank-panel.ts` 总榜规则更新（保留每日榜 4200）及 M1 `settleGlint` 落座瞬时微光。

## 2. What Changes

- `games/beads/src/view/bead-outline.ts`：复用 `_boardCache` 新增 `drawBoardRimHalo`（`back: true` 双层宽光晕：内层实体 `>= 6px` + 外层羽化 `>= 14–18px`，保底屏幕最小像素）。
- `games/beads/src/view/scene-vfx.ts`：新增零分配纯函数 `urgentClockEnvelope`、`sandwichRingWidths`、`locatePulseScreenRadius`。
- `games/beads/src/view/play-page.ts`：落地盘缘唯一优先级栈、放大态 U 型红晕框、E1–E3 全部视觉、复建 `drawLocateHintButton`、托盘组首微光点 `1.2px shadowInk` 描边与满槽可直清微抬 `2px`、清色末珠 `1.4×` 柔光扩环、闹钟底缘 M5 `3px` 完成度进度条与 M1 落座瞬时微光。
- `games/beads/src/config/tuning/rank-panel.ts`：更新 `RANK_RULE_LINES`（供 `total`/`level` Tab 使用）为新版 C7 关卡工坊分规则（`view/rank-view.ts:121` 已有 `view.board === 'daily' ? RANK_DAILY_RULE_LINES : RANK_RULE_LINES` 分流，**严禁触碰每日榜 4200 文案**）。
- `games/beads/src/config/bead-material-feedback.ts`：新增可选字段 `settleGlint?: 'hole-seal' | 'surface-sheen'` 与零分配查表函数 `resolveBeadSettleGlint(materialId)`。
- `docs/architecture/ui-architecture-beads.md`：在 `§12` 登记对局帧预期变更归因（M5 3px 进度条 + 托盘微光点描边），并用官方脚本 `ui-golden-capture.ts` 重抓金样（严禁手改夹具）。
- `games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`（新增）及受影响 UI 断言同步。

## 3. 接口、数据与数值契约

### 3.1 `view/bead-outline.ts`
- `export function drawBoardRimHalo(builder: RenderModelBuilder, snap: BeadsSnapshot, color: string, innerMinPx: number, outerMinPx: number, alpha: number): void`
  - 必走 `back: true`（珠面之下、零遮挡，守真机 Blit 层序）；复用 `_boardCache` 零重建、零字符串拼接；内层实体宽度 `max(boardOutlineWidth(pitch) * 1.5, innerMinPx)`，外层羽化宽度 `max(boardOutlineWidth(pitch) * 3.5, outerMinPx)`。

### 3.2 `view/scene-vfx.ts`（零分配纯函数）
- `export function sandwichRingWidths(gridCell: number): { readonly haloW: number; readonly inkW: number; readonly mainW: number }`（或复用模块级出参防热路径分配）：
  - `haloW = clamp(gridCell * 0.22, 2.8, 6.5)`
  - `inkW = clamp(gridCell * 0.06, 1.0, 1.5)`
  - `mainW = clamp(gridCell * 0.14, 1.8, 3.5)`
- `export function locatePulseScreenRadius(gridCell: number, progress: number): number`：屏幕最小可见像素保底 `>= 26px → >= 12px`（单调收拢，零往复）。
- `export function urgentClockEnvelope(remaining: number, urgentVisual: boolean, urgentSprint: boolean, pulseClock: number, reduceMotion: boolean): { readonly scale: number; readonly angleRad: number; readonly tintSprint: boolean }`（可用复用出参）：
  - `!urgentVisual` ⇒ `scale = 1, angleRad = 0, tintSprint = false`
  - `reduceMotion` ⇒ 静态 `scale = 1, angleRad = 0, tintSprint = urgentSprint`
  - 预警段（`urgentVisual && !urgentSprint`）：每秒单拍 `1.10× / ±6°`（300ms 停稳）
  - 冲刺段（`urgentSprint`, `<= 5s`）：每秒单拍 `1.14× / ±10°` + `tintSprint = true`（数字暖红微跳）

### 3.3 `view/play-page.ts` 渲染契约
- **盘缘唯一优先级栈（单通道互斥，低级让位盘缘、保留顶栏胶囊与星芒）**：
  1. `M2 沙漏青瓷静边`（预留布尔槽位，默认 `false`，待 2A 期 `WXG-T-1356` 接入）
  2. `U1 告急珊瑚红`（`snap.urgentVisual === true`；放大态改画顶部 + 左右 U 型红晕边缘框 `α 0.16↔0.34`，D1 静态常亮 `α 0.25`）
  3. `Lv4 Fever 熔金`（既有 `FLOW_FEVER_RIM_PERIOD_MS`）
  4. `Lv3 Burst 灯晕`（既有连击边缘光）
- **E1 三源 / 类别分级与驻留锁框**：消费 `snap.locatePulseSource/Kind/HoldProgress`（上游 `WXG-T-1349`）：
  - `source = 3`（smart）：仅 320ms 轻细环闪过（无驻留无字）；
  - `source = 1 | 2`（active / idle）：三层夹心收拢环 + `locateHoldProgress > 0` 期间绘制 1.2s 驻留锁框；
  - `kind = 2`（blocking）：~~叠虚线折角脉冲 + 深胡桃木胶囊「先移开露洞」（`WOOD_TOAST_INK` 同族）~~ → **`[WXG-T-1423 · D1=B 改写]` 纯动效表达（撤除深胡桃木胶囊与文字）**：5 帧 600ms 轻抬预演 / 上浮拒绝感 / 弧形光迹 / 顶缘双折光符 `⌃⌃`（`α 0.45→0.90`）；`reduceMotion=true` 退静态虚线折角 + 静态双折符；色值仅引既有 `hintBlue / cueInkOf / shadowInk / palette.panel`（详 `hint-feedback-art-spec.md §2`）。
- **E2 三层高反差夹心环**：`palette.panel`（暖纸厚白衬）+ `palette.shadowInk`（可可深墨分界）+ `palette.hintBlue`（主环），严禁金色靠近珠面（`art-bible §3.5/§4.3`）。
- **E3 手作三态形状双编码 + 色盲联动**：
  - 空落点：实线圆角框 + 中心钉板空心圆珠孔呼吸虚影（`α 0.24↔0.42`，D1 静态 `0.33`）；
  - 挡路豆：`+2px shadowInk` 深可可底衬 + `3px` 目标色虚线四角折线 + 格心轻移出上折符（`α 0.45`）；
  - 若 `snap.ghostSymbol === true`，在 E3 空落点调用既有 `drawGhostSymbol` 绘微型色盲符号。
- **复建左下寻珠胶囊**：`drawLocateHintButton(builder, snap)`，仅 `snap.showLocateHint === true` 绘制，`LOCATE_HINT_HIT_RECT` 同源，带冷却弧（读 `snap.locateHintCooldown`）。
- **托盘与清色细节**：托盘组首可直清微光点补 `1.2px shadowInk` 描边；满槽告警期可直清色组整块微抬 `2px` 轻呼吸（D1 静态）；消费 `snap.colorCompleteRing*` 于末珠格绘 1 圈 `1.4×` 珠色柔光扩环（与过关烫熨互斥）。
- **M5 3px 完成度进度条**：于顶部闹钟胶囊底缘内嵌 `3px` 极细暖木嵌金完成度条，只读派生 `Math.min(1, Math.max(0, 1 - snap.remainingUnplaced / Math.max(1, snap.fillableTotal)))`，不增顶栏行高，D1 静态。

### 3.4 `config/tuning/rank-panel.ts` 与 `config/bead-material-feedback.ts`
- `RANK_RULE_LINES`（3 行，行数不变零几何漂移）改为新版 C7 关卡工坊分规则口径；**不动** `systems/rank-panel.ts::RANK_DAILY_RULE_LINES`（保留每日榜 `4200` 品质分规则）。
- `BeadMaterialFeedbackProfile` 新增可选 `readonly settleGlint?: 'hole-seal' | 'surface-sheen'`：`facet-4` / `matte` / `jelly` → `'hole-seal'`；`pearl` / `ceramic-glaze` / `celadon-crackle` / `amber-beeswax` / `wood-lacquer` → `'surface-sheen'`。新增 `export function resolveBeadSettleGlint(materialId?: string): 'hole-seal' | 'surface-sheen'`（未知回落 `'hole-seal'`）。`play-page.ts` 落座 `120ms` 轻接 1–2 图元瞬时微光（D1 跳过）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`

### 允许修改
- `games/beads/src/view/bead-outline.ts`
- `games/beads/src/view/scene-vfx.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/config/tuning/rank-panel.ts`
- `games/beads/src/config/bead-material-feedback.ts`
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 变更归因）
- 受影响的既有视图/榜单测试及 `ui-golden-capture.ts` 官方重抓夹具（如 `wxg-t-298-ui-golden.json`、`wxg-t-211-s3-seal.json`）
- 由 `pnpm run framework:sync` 自动写入的 Cocos 镜像文件
- `production/specs/beads-v4-urgent-hint-vfx-ui/tasks.md`
- `production/specs/beads-v4-urgent-hint-vfx-ui/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/src/game/**`、`games/beads/src/systems/**`、`games/beads/src/config/tuning/motion.ts`（全归 `WXG-T-1349`）
- ⛔ `games/beads/src/systems/rank-panel.ts`（保留每日榜 `4200` 文案）
- ⛔ `games/beads/design/**`、`packages/framework/src/core/**`、`games/beads/package.json`

## 5. Out of Scope（明确不做）

- ❌ 任何玩法状态、迟滞计时、残局口径或音频退让逻辑（全归 `WXG-T-1349`）
- ❌ 寻珠三拍电影感接力（拍 1 飞萤 / 拍 2 4 矩形抠窗暗罩 / 屏外圆徽章，归 `WXG-T-1351`）
- ❌ M4 过关烫豆四拍手作仪式（归 `WXG-T-1353`）
- ❌ Figma 生图、新 PNG 切图、新音频采样

## 6. 验收场景（WHEN / THEN）

### Scenario: 盘缘唯一优先级栈与告急两段递进
- **WHEN** `urgentVisual = true` 且 `flowComboTier = 4`；以及从 `remaining = 8s`（`urgentSprint = false`）进入 `remaining = 4s`（`urgentSprint = true`）
- **THEN** 盘缘只绘 U1 珊瑚红（Fever 让位盘缘）；预警段 `1.10×/±6°`、冲刺段 `1.14×/±10°` + `tintSprint = true`；放大态绘顶部+左右 U 型红晕框（`α 0.16..0.34`）。

### Scenario: E1–E3 三层夹心环双钳位与色盲联动
- **WHEN** `gridCell = 10`（48×48 密盘）与 `gridCell = 36`（常规盘）；`locatePulseSource = 3` vs `1`；`locatePulseKind = 2`；`ghostSymbol = true`
- **THEN** 线宽严格钳在 `[2.8, 6.5]` / `[1.0, 1.5]` / `[1.8, 3.5]`，零金色近珠面；`source=3` 仅轻环、`source=1` 含驻留锁框；`kind=2` ~~含 `shadowInk` 底衬 + 虚线折角 + 深胡桃木胶囊「先移开露洞」~~ → **`[WXG-T-1423 · D1=B]` 含 `shadowInk` 底衬 + 虚线折角 + 轻抬/光迹/双折光符纯动效（零文字、无胶囊）**；`ghostSymbol=true` 叠出微型符号。

### Scenario: D1 减弱动效全静退与 M1 材质分流
- **WHEN** `reduceMotion = true`；以及分别调用 `resolveBeadSettleGlint('facet-4')` 与 `resolveBeadSettleGlint('ceramic-glaze')`
- **THEN** 告急 `scale === 1, angleRad === 0`，红晕/进度条/虚影均为静态，M1 微光跳过；`facet-4` 返回 `'hole-seal'`，`ceramic-glaze` 返回 `'surface-sheen'`。

### Scenario: 榜单 Tab 分流与 M5 进度条
- **WHEN** 打开好友榜总榜 Tab vs 每日榜 Tab；以及对局中 `fillableTotal = 100`、`remainingUnplaced = 25`
- **THEN** 总榜显示新版 C7 工坊分规则，每日榜仍完整保留 `4200` 品质分规则；顶栏闹钟底缘 3px 进度条填满 `75%` 且零增行高。

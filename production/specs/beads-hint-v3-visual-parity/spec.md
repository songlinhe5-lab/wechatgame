# 《拼豆》提示动效 v3 视觉与引导细节对齐 Spec

- **Feature**: `beads-hint-v3-visual-parity`
- **Task ID**: `WXG-T-1434`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域（纯代码表现层与强引导细节对齐，零新美术资产、零改 §3 冻结常量）`
- **Base Commit**: `3fd93fcbc5f07d69de0f09dc183f8b3fe15b9ba9`
- **Authoritative Sources**:
  - 用户 2026-12-25 交互预览定稿基准（`beads-hint-review.html` / `beads-hint-review-v3.html`）与本单拍板（**方案 A + `CONFETTI_MS` 800→1600ms + `blockCueOn` 同步改圆形虚线框**）
  - 上游已落基线：`production/specs/beads-hint-v3-tutorial-and-vfx/spec.md`（`WXG-T-1428`）、`production/specs/beads-hint-v3-art-assets/spec.md`（`WXG-T-1427`）
  - 既有演进保护：`WXG-T-1433`（双容器遮罩 + 气泡粗箭头）、`d5744f3dc`（引导复用猫爪泡 `catPawBubble9s`）、`1ab884bee`（方案 A 触发间隔）、`34ebf93b0` / `270bfc32c`（顶栏时钟与进度条重设计）——⛔ 不回退
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源，尤其 `§3.8` 动效 ≤3Hz）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）、`docs/architecture/ui-architecture-beads.md §12`
  - `knowledge/lessons/`：`K-012` / `K-046` / `K-052` / `K-082` / `K-186` / `K-243` / `K-253` / `K-258`
- **上下文读取预算声明**：本包三件套（spec≈3.2k / tasks≈2.6k / checklist≈1.0k，合计≈6.8k）+ `view/play-page/draw-combo-vfx.ts`（L210–778，≈6.5k）+ `view/play-page/draw-hud.ts`（L340–589，≈3.5k）+ `view/play-page/shared.ts`（L45–110 & L360–499，≈2.5k）+ `view/locate-vfx.ts`（≈3.6k）+ `view/play-page/draw-grid/{cell-filled-render,cell-empty-locked,overlays-locate}.ts`（≈7.5k）+ `view/scene-vfx/{ui-motion-and-hints,finale-and-confetti}.ts`（≈8.3k）+ `view/tutorial-spotlight.ts`（≈3.0k）+ `systems/{onboarding,tutorial-director}.ts`（分段读，≈8.5k）≈ **总 50.2k tok**（<60k，大文件按行区间局部读）。

## 1. Why

经对照 `beads-hint-review.html` 对现行 `HEAD` 逐项审计，`WXG-T-1427/1428` 已完成主体框架与 5 枚 9-slice 切图接线，但仍存在 7 项视觉/交互落差：连击有图态跳过 Lv3 斜扫光与 Lv4 冲击波且钳死弹出过冲、粒子缺星芒与火星拖尾；告急闹钟摇摆节奏/左右暖金声波弧/双层红晕/本体闪烁偏离同频设计，且新顶栏进度条与心流胶囊纵坐标叠压；结算烟花缺 3 枚拖尾升空火箭段/4 角星屑/彩带 3D 翻滚且总窗长 800ms 偏短；闲置蓝环/可落空格聚焦环/托盘挡路态/错填红环仍混用圆角方框；Scene 1 强引导缺步 1 进度条、整片连通簇挖洞、步 2→3 飞萤过渡与暗区暖金脉冲。本单一次收齐以上 7 项，确保真机呈现与定稿预览一致。

## 2. What Changes

- **新增视图子切片**（隔离体量、守 `R-7-size-ratchet` 与 `R-1-slice-isolation`）：
  - `games/beads/src/view/play-page/combo/plaque-vfx.ts`：承接 `drawComboPlaque` / `drawComboSparks` / `drawCombo4Star`，为 `draw-combo-vfx.ts`（当前 778L/785L）腾出 ~165L 棘轮余量。
- **表现层视觉对齐**：升级 `draw-combo-vfx.ts`、`finale-and-confetti.ts`、`motion-hint.ts`、`ui-motion-and-hints.ts`、`draw-hud.ts`、`shared.ts`、`locate-vfx.ts`、`cell-empty-locked.ts`、`cell-filled-render.ts`、`overlays-locate.ts`。
- **强引导细节收尾**：升级 `systems/onboarding.ts`、`systems/tutorial-director.ts`、`game/state/play.ts`、`game/snapshot-shards.ts`、`game/beads-game/snapshot-projection.ts`、`view/tutorial-spotlight.ts`。
- **测试与视觉基线**：新增聚焦测试 `games/beads/tests/hint-v3-visual-parity.test.ts`（≤400L），随迁受影响既有单测并按官方脚本重抓金样登记 `§12`。

## 3. 接口、数据与数值契约（Hard Locked）

### 3.1 连击 4 档与火星粒子池（`view/play-page/combo/plaque-vfx.ts` + `draw-combo-vfx.ts`）
- **子切片边界**：`view/play-page/combo/plaque-vfx.ts` 仅被 `view/play-page/draw-combo-vfx.ts` 导入；⛔ 反向导入 `draw-combo-vfx.ts`、⛔ 导入 `config/tuning.js` barrel（直连 `config/tuning/<subfile>.js`）、文件 ≤500L / ≤7500 tok。
- **有图态叠加动效**（修复位图分支跳过缺陷）：无论 `menuBitmapReady(tex)` 为真或假，只要 `!rm`：
  - Lv3（`idx === 2`）：在 `p ∈ (0.10, 0.65)` 内于牌面之上叠加斜扫光带（暖白半透平行四边形，水平钳在牌面边界 `[plateX, plateX + plateW]` 内）；
  - Lv4（`idx === 3`）：在 `p ∈ (0, 0.55)` 内叠绘暖橙扩散椭圆/圆环冲击波（线宽随 `1 - sp` 衰减，α 随 `1 - sp` 衰减）。
- **弹出过冲放行**：`draw-combo-vfx.ts` 将 `sc` 上限由 `1` 放宽为 **`1.22`**（`const sc = Math.min(1.22, Math.max(0, comboToastSample.scale))`），保持文字与牌面同步弹性缩放；`reduceMotion` 下 `comboToastEnvelopeInto` 已恒返 `scale = 1`。
- **物理质感粒子池（36 槽 `Float32Array` 零分配，零 `Math.random()`）**：
  - 档位枚数沿用 `COMBO_SPARK_COUNTS`（`[6, 10, 18, 36]`）；
  - 阻尼外扩 + 轻重力下垂（y-up 减 `gravity * p * p`）；
  - 每 `i % 3 === 0` 绘制旋转 4 角星芒（复用模块级 16-float scratch `Float32Array`，`builder.polygon(..., 16)`）；
  - Lv4 额外绘制火星发光尾迹短线段（`builder.line` 沿运动反方向拖尾）。

### 3.2 结算烟花礼花与 `CONFETTI_MS`（`config/tuning/motion-hint.ts` + `view/scene-vfx/finale-and-confetti.ts`）
- **时长调整（用户 2026-12-25 拍板）**：`CONFETTI_MS` 由 `800` 调整为 **`1600`**（纯表现层常量，住 `config/tuning/motion-hint.ts`，⛔ 不改 `systems-index.md §3`）。
- **3 枚礼花弹两段式**：沿用 `FINALE_ROCKET_DELAYS = [0, 0.14, 0.28]`、池上限 `FINALE_POOL_MAX = 180`（零堆分配、零 `Math.random()`）：
  - **升空段**（`u ∈ [0, 0.28)`）：自屏底 `y = 120` 沿轻斜弧升至爆点 `(cx, cy)`，绘金色拖尾线段（`builder.line`）+ 暖白弹头圆点；
  - **炸裂段**（`u ∈ [0.28, 1]`，归一 `b = (u - 0.28) / 0.72`）：中央瞬时闪光球（`b < 0.28`）+ 扩散光环 + 外层 `FINALE_FIREWORK_TRAIL = 24` 枚长拖尾菊花星芒（叠加重力下垂 `-g * b * b` 与末段 `b > 0.45` 闪烁）+ 内层 `FINALE_FIREWORK_SPARKS = 14` 枚**旋转 4 角星屑**（模块级 16-float scratch，零分配）。
- **双侧 54 枚彩带炮**：保留 `T-Fix-04` 左右内射角（左 `0.32π`、右 `0.68π`），纵轴半高乘 `Math.max(0.22, Math.abs(Math.cos(flip)))` 形成 3D 翻滚质感；`reduceMotion` 全静退。

### 3.3 告急闹钟同频锁相 & 顶栏下方防叠压（`ui-motion-and-hints.ts` + `draw-hud.ts` + `shared.ts`）
- **同频包络（`urgentClockEnvelope`）**：
  - 背板 `scale` 恒 `1`（静止不晃）；
  - 预警（`!sprint`）：`period = 1000ms`、`activeMs = 340ms`、`maxAng = 0.20 rad`；
  - 冲刺（`sprint`）：`period = 600ms`、`activeMs = 320ms`、`maxAng = 0.34 rad`；
  - 活跃窗内（`phase < activeMs`）：`bt = phase / activeMs`、`beatEnv = Math.sin(bt * Math.PI)`、`pulse = beatEnv`、`angleRad = Math.sin(bt * Math.PI * 5) * maxAng * beatEnv`；休止窗内 `pulse = 0, angleRad = 0`；
  - `reduceMotion`：`angleRad = 0`、`pulse = sprint ? 0.9 : 0.6`、`tintSprint = sprint`。
- **`drawHud` 告急视觉**：
  - 图标中心 `icx = capLeft + 46 * ts`（移除误加的 `+ uAngle * 36` 水平位移，仅绕心旋转）；
  - 闹钟图标本体与倒计时文字保持 `alpha = 1`（⛔ 随 `uPulse` 降透闪烁）；
  - 告急红晕改**内外双层同频脉冲描边**（`back: true`，均由 `uPulse` 驱动线宽与 α：内层实体珊瑚红描边 + 外层宽柔光描边）；
  - 声波弧改**闹钟左右两侧对称**绘制暖金 `WOOD_CONTROL_INK.goldAccent`（仅 `snap.urgent && !m2Frozen && !snap.reduceMotion && uPulse > 0.15` 绘制，`alpha = uPulse`）。
- **顶栏下方堆叠防重叠（`shared.ts`）**：
  - 基准自顶向下：时钟底 `timerBottom = timerCy - TIMER_CAPSULE.h / 2` → 关名行 `infoY = timerBottom - 22` → 新版完成度进度条 `barY = infoY - 28`（底缘 `timerBottom - 50`，高 12）；
  - `drawFlowComboCapsule` 锚于进度条下方（顶缘 = `barY - 10`，即 `y0 = barY - 10 - FLOW_CAPSULE_H`），零压关名与进度条；
  - `drawTimerBonusLabel`：心流胶囊活跃时锚于心流胶囊下方（中心 = `barY - 10 - FLOW_CAPSULE_H - 22`），非活跃时锚于进度条下方（中心 = `barY - 24`），两者零叠压。

### 3.4 全圆形提示环统一 + 托盘挡路圆虚线框 + 错填/抠窗（`locate-vfx.ts` + `shared.ts` + `draw-grid/*`）
- **共享搬迁（防 `shared.ts` 超 500L 且守 `R-1` 零同级互引）**：
  - `view/locate-vfx.ts` 新增导出 `ringFitRadius`、`drawDashedRing`、`drawIdleHintRing`；
  - `view/play-page/shared.ts` 保留 `export { ringFitRadius, drawIdleHintRing } from '../locate-vfx.js'` 兼容既有调用与测试，并移除旧实现体（使 `shared.ts` 从 499L 回落至 ~465L）；
  - `overlays-locate.ts` 与 `cell-filled-render.ts` 均从 `../../locate-vfx.js` 导入 `drawDashedRing`。
- **全圆形统一（外缘一律受 `ringFitRadius` 钳位，保证相邻格 ≥2px 槽隙）**：
  - `drawIdleHintRing`（闲置蓝环）：白衬 + `hintBlue` 主环 + `pulseEnabled` 外扩脉冲全部改为 `builder.circle`；
  - `cell-empty-locked.ts::drawFocusTargetRing`（选中可落空格呼吸环）：内衬底圆 + 白衬圆环 + `focusInk` 主圆环全部改为 `builder.circle`；
  - `cell-filled-render.ts` 托盘持色挡路态 `blockCueOn`（用户 2026-12-25 拍板）：由四角方折角改为调用 `drawDashedRing`（圆半径 `Math.min(snap.gridCell * 0.47, snap.gridPitch / 2 - 4)`，单色 `withAlpha(focusInk, blockRingA)`，线宽 `FOCUS_RING_LINEWIDTH`）；
  - `cell-filled-render.ts` 错填反馈 `deniedP`：外环由 `drawStateRing` 改为圆形 `builder.circle`（经 `ringFitRadius` 钳位），交叉 `×` 改高对比奶油白 `withAlpha(palette.panel, da * 0.92)`；`reduceMotion` 静态珊瑚红圆环；
  - `locate-vfx.ts::drawLocateCutoutOverlay`：在 1.30× 抠窗洞口叠加 `2px` 暖金圆角细框（`withAlpha(WOOD_CONTROL_INK.goldAccent, Math.min(1, a * 4))`，`radius = 8`）。

### 3.5 Scene 1 强引导细节收尾（`onboarding.ts` + `tutorial-director.ts` + `tutorial-spotlight.ts`）
- **连通簇包围盒（零分配）**：
  - `systems/onboarding.ts::Scene1TargetResult` 扩展 4 整型字段：`minRow: number; maxRow: number; minCol: number; maxCol: number;`（无命中时置 `-1`，命中时由既有 BFS 同步写全簇包围盒；`findScene1EmptyOfColor` 对首个匹配空洞做同色 4-邻接 BFS 写空洞簇包围盒，零堆分配）；
  - `systems/tutorial-director.ts`：`_cellHole` 改为 `_clusterHole(h, minRow, maxRow, minCol, maxCol)`，步 3 / 步 5 / 步 6 挖洞框覆盖整片连通簇（含 `+16px` 边距，单格簇自然退化为既有尺寸）。
- **步 1 进度条 & 步 2→3 飞萤**：
  - `config/tuning/motion-hint.ts` 新增 `export const TUTORIAL_FIREFLY_MS = 380;`；
  - `systems/tutorial-director.ts` 新增只读 getter `stepAutoProgress`（`scene === 'scene1_opening' && step === 1` 返回 `Math.min(1, _elapsedMs / TUTORIAL_STEP1_AUTO_MS)`，余为 `0`）与 `fireflyElapsedMs`（步 2→3 切换置 `0`，`tick` 推进至 `TUTORIAL_FIREFLY_MS` 归 `-1`，完成/跳过/重置清零）；
  - `game/state/play.ts`、`game/snapshot-shards.ts`、`game/beads-game/snapshot-projection.ts` 新增 2 枚只读标量：`tutorialAutoProgress: number`、`tutorialFireflyElapsedMs: number`（默认值 `0`）；
  - `view/tutorial-spotlight.ts`：① 步 1 且 `snap.tutorialAutoProgress > 0` 时，在气泡底部内沿绘 4px 暖金进度条（`WOOD_CONTROL_INK.goldAccent`，`reduceMotion` 跳过）；② `tutorialHud` 容器内（遮罩之上）当 `snap.tutorialFireflyElapsedMs > 0` 时调用 `drawLocateFirefly` 自 `LOCATE_HINT_RECT` 中心飞向当前挖洞框中心；③ 暗区连点脉冲高亮（`snap.tutorialPulse > 0`）描边色由 `palette.hintBlue` 切换为**暖金 `WOOD_CONTROL_INK.goldAccent`**。
- **测试与切片契约（`WXG-T-1400`）**：新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」（`tests/hint-v3-visual-parity.test.ts`）；新增切片直连 `config/tuning/<subfile>.js`，⛔ barrel 导入；严守 `arch-baseline.json` 全部 `R-7` 棘轮（不放宽基线）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/play-page/combo/plaque-vfx.ts`
- `games/beads/tests/hint-v3-visual-parity.test.ts`

### 允许修改
- `games/beads/src/config/tuning/motion-hint.ts`
- `games/beads/src/systems/onboarding.ts`、`games/beads/src/systems/tutorial-director.ts`
- `games/beads/src/game/state/play.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/view/locate-vfx.ts`、`games/beads/src/view/tutorial-spotlight.ts`
- `games/beads/src/view/scene-vfx/ui-motion-and-hints.ts`、`games/beads/src/view/scene-vfx/finale-and-confetti.ts`
- `games/beads/src/view/play-page/shared.ts`、`games/beads/src/view/play-page/draw-hud.ts`、`games/beads/src/view/play-page/draw-combo-vfx.ts`
- `games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts`、`games/beads/src/view/play-page/draw-grid/cell-filled-render.ts`、`games/beads/src/view/play-page/draw-grid/overlays-locate.ts`
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅经官方 `tests/ui-golden-capture.ts` 重抓，⛔ 手改）
- `docs/architecture/ui-architecture-beads.md`（§12 视觉变更登记）
- 既有受影响单测随迁（`confetti.test.ts`、`hint-v3-vfx.test.ts`、`tutorial-director.test.ts`、`v4-urgent-hint-vfx-ui.test.ts`、`flow-hint-ui.test.ts`、`idle-hint.test.ts`、`denied-press.test.ts`、`flow-combo-score-and-tray-fix.test.ts`、`e4-e6-locate-and-guide-ui.test.ts`、`scene-vfx.test.ts`、`play-page.test.ts`；**一审追认扩展 5 件**：`feedback-vfx.test.ts`、`flow-audit-regressions.test.ts`、`selection-anchor.test.ts`、`combo-audio-sync.test.ts`、`bead-style-settings.test.ts`）
- `production/specs/beads-hint-v3-visual-parity/tasks.md`、`checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1；新建 `plaque-vfx.ts` 经 `framework:sync` 同步后由编辑器另行签发 `.meta`，执行端严禁手写 `.meta`）
- ⛔ `tools/scripts/arch-baseline.json`（禁止放宽 `R-7` 棘轮）
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量、`packages/framework/src/core/**`、`games/breakout/**`
- ⛔ 回退 `WXG-T-1433`（双容器/胶囊留空/粗箭头）、`d5744f3dc`（猫爪引导泡复用）、`1ab884bee`（方案 A 触发间隔）、`34ebf93b0` / `270bfc32c`（顶栏进度条与复古闹钟）

## 5. Out of Scope（明确不做）

- ❌ 不重新生图或修改已有 5 枚 9-slice 美术切图
- ❌ 不改连击文案前缀（维持 `一气呵成 / 行云流水 / 匠心入微` 既有 GDD 同文真源）
- ❌ 不改 Scene 3 扩槽按钮文字宽度布局（「限免」按钮文案保持既有居中规格）
- ❌ 不改 Wave 4 过关烫豆仪式与结算页五层信息架构

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（7 项对齐全部生效）
- **WHEN** 在有图态渲染 Lv3/Lv4 连击、`CONFETTI_MS=1600` 结算烟花（升空 `p=0.1` 与炸裂 `p=0.55`）、冲刺告急闹钟（活跃峰）、闲置蓝环/可落空格环/托盘挡路态/错填反馈，以及新档 Scene 1 步 1→2→3 引导
- **THEN** Lv3 有图态输出斜扫光 `polygon`、Lv4 有图态输出冲击波 `circle` 且弹出 `sc > 1`、火星含 4 角星 `polygon` 与 Lv4 拖尾 `line`；烟花 `p=0.1` 含火箭升空尾迹、`p=0.55` 含 4 角星屑 `polygon`；告急闹钟 `icx` 零水平偏移、左右两侧各现暖金声波弧、文字 `alpha === 1`；闲置环/聚焦环/挡路虚线环/错填环均为圆形且错填 `×` 为奶油白；Scene 1 步 1 绘底部进度条、步 2→3 播飞萤、步 3 挖洞宽/高覆盖多格连片簇、暗区连点脉冲为暖金边框。

### Scenario: 边界 / 空状态 / 越界输入
- **WHEN** 开启 `reduceMotion=true`、相邻两格同时绘闲置环/聚焦环/挡路虚线环、心流胶囊与 Scene 5 加时轻标同时活跃、或单格簇/无连片簇触发 Scene 1
- **THEN** `reduceMotion` 下扫光/冲击波/烟花/飞萤/进度条/声波弧静退、告急闹钟与错填退化静态可辨帧；相邻格圆环外缘间距 ≥2px 零重叠；关名/进度条/心流胶囊/加时轻标四层纵向零重叠；单格簇安全退化单格洞且无越界抛错。

### Scenario: 异常 / 不兼容状态
- **WHEN** 5 枚 9-slice 纹理未就绪（纯 Node 降级腿）、或 `snapshot` 处于默认静息态（无连击/无烟花/无告急/无引导）
- **THEN** 缺图态走程序化降级腿零报错且仍保留扫光/冲击波/星芒；静息默认帧零新增意外图元，`check:arch` 全部 `R-7`/`R-1` 门禁全绿。

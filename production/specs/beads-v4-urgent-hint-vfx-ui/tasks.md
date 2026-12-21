# Tasks: Wave 1-B · 告急宽光晕两段递进、E1–E3 增强与 M5 进度条

> 关联 Spec：`production/specs/beads-v4-urgent-hint-vfx-ui/spec.md` ｜ Task ID：`WXG-T-1350` ｜ 前置：**`WXG-T-1349` 已于 `f79681f5d` 盲审 PASS 合并，现已解锁可立即开工**

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先确认 `WXG-T-1349` 已合并至当前 HEAD，再读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行 `production/specs/beads-v4-urgent-hint-vfx-ui/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 `art-bible.md §3.5/§4.3`、`ui-architecture-beads.md §12`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*`，先完成修复项再继续。
3. 严守 `spec.md §4` 硬白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁金近珠面、禁手改金样夹具）；严禁触碰 `game/**`、`systems/**`、`config/tuning/motion.ts`、`games/beads/package.json` 与 `detail-tips.ts.meta`。
4. 若对局帧因 M5 3px 进度条与托盘微光点描边发生预期漂移，先登 `ui-architecture-beads.md §12` 再用官方 `ui-golden-capture.ts` 重抓；收尾跑 `framework:sync`、`typecheck`、`check:arch`、`check:es5spread`、定向 vitest 与 `pnpm run verify`。
```

## Tasks

- [x] Task 1: 纯函数包络与配置扩展（`bead-outline` / `scene-vfx` / `rank-panel` / `bead-material-feedback`）
  - [x] SubTask 1.1: `bead-outline.ts` 新增 `drawBoardRimHalo`（`back: true` 双层宽光晕，复用 `_boardCache` 零分配）
    - **目标文件**：`games/beads/src/view/bead-outline.ts`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: `scene-vfx.ts` 新增 `sandwichRingWidths`、`locatePulseScreenRadius`、`urgentClockEnvelope`
    - **目标文件**：`games/beads/src/view/scene-vfx.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`
  - [x] SubTask 1.3: `config/tuning/rank-panel.ts` 更新 `RANK_RULE_LINES` 为新版 C7 工坊分规则（不动每日榜 4200）
    - **目标文件**：`games/beads/src/config/tuning/rank-panel.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/rank-panel.test.ts`
  - [x] SubTask 1.4: `config/bead-material-feedback.ts` 新增可选 `settleGlint` 与 `resolveBeadSettleGlint`
    - **目标文件**：`games/beads/src/config/bead-material-feedback.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`

- [x] Task 2: `play-page.ts` 视觉集成（U1 / E1–E3 / 寻珠胶囊 / 托盘 / 清色环 / M1 / M5）
  - [x] SubTask 2.1: 接入盘缘唯一优先级栈（`M2 预留 > U1 告急珊瑚红 > Lv4 Fever > Lv3 Burst`）、放大态顶部+左右 U 型红晕框、闹钟两段递进摇晃与 D1 静退
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 接入 E1 三源/类别分级与 1.2s 驻留锁框、E2 三层夹心环双钳位、E3 钉板虚影/挡路豆底衬+上折符+`ghostSymbol` 联动
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`
  - [x] SubTask 2.3: 复建左下 `drawLocateHintButton`（`snap.showLocateHint` 门控）、托盘组首微光点 `1.2px shadowInk` 描边、满槽可直清微抬 `2px`、清色末珠 `1.4×` 扩环、M5 3px 完成度进度条与 M1 落座微光
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/v4-urgent-hint-vfx-ui.test.ts`

- [x] Task 3: 测试、§12 先登后采金样与全量校验
  - [x] SubTask 3.1: 编写 `tests/v4-urgent-hint-vfx-ui.test.ts` 覆盖 `spec.md §6` 全部场景，同步既有 UI/榜单测试
    - **目标文件**：`games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts tests/play-page.test.ts`
  - [x] SubTask 3.2: 若金样因 M5/托盘微光点产生预期变化，先登 `ui-architecture-beads.md §12`，再用官方脚本重抓（菜单族态零漂移）
    - **目标文件**：`docs/architecture/ui-architecture-beads.md` 及官采夹具
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`
  - [x] SubTask 3.3: 同步 Cocos 镜像并跑全量校验
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- 本包全部任务前置依赖：`WXG-T-1349` 已合并至当前 HEAD
- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] **T-Fix-01 [P0] 修复 `drawBoardRimHalo` 在 Canvas2D 下后发并带 `fill` 覆盖全盘珠子 + Cocos 密盘缩放缩瘪 `lineWidth`**
  - **位置**：`games/beads/src/view/play-page.ts`（`drawGrid` L1623、`drawComboVfx` L3377–L3390）、`games/beads/src/view/bead-outline.ts`（`drawBoardRimHalo` L178–L197）
  - **问题**：① **P0（Canvas2D 遮挡全部珠面）**：`Canvas2DRenderer.draw` 按 `model.commands` 线性顺序绘制（不按 `cmd.back` 重排）。当前 `drawBoardRimHalo` 放在 `drawComboVfx`（`drawGrid` / `drawFlights` / `drawTray` 之后）且多边形带 `fill: color`，导致浏览器 harness 进入告急态时两层珊瑚红填充直接盖在全部珠子与托盘之上；Cocos 端后于 `drawBoardOutline` 发出亦会覆写暗色描边。② **P1（密盘屏幕最小像素失守）**：Cocos `outline.node.setScale(zoom, zoom, 1)` 会把 `lineWidth` 乘以 `zoom = snap.gridPitch / BEAD_PITCH`，48×48 密盘（`zoom ≈ 0.27`）下 `innerW=6 / outerW=18` 缩至约 `1.6px / 4.9px`，违背 `spec.md §2 & §3.1` 屏幕最小像素保底。
  - **修复**：① 在 `drawBoardRimHalo` 中去掉 `fill: color`（改纯 `stroke: color, lineWidth, alpha, back: true`，绝不填充盘内），并按 `const zoom = Math.max(0.05, snap.gridPitch / BEAD_PITCH); const invZoom = zoom < 1 ? 1 / zoom : 1; const innerW = Math.max(baseW * 1.5, innerMinPx * invZoom); const outerW = Math.max(baseW * 3.5, outerMinPx * invZoom);` 补偿缩盘（恒等/放大态 `invZoom = 1` 保持原值；密盘确保 Cocos 屏幕宽度仍 `>= innerMinPx / outerMinPx`）。② 将非放大态 `drawBoardRimHalo` 调用从 `drawComboVfx` 移入 `drawGrid` 的 **`drawBoardOutline` 之前**（门控 `!hideBoard && boardScale <= 1 && !RIM_PRIORITY_M2_CELADON && snap.urgentVisual && snap.panoramaMode === 0`，与 `drawComboVfx` 共用盘缘优先级与呼吸 α 公式；非告急帧零命令、金样零漂移）。③ 在 `tests/v4-urgent-hint-vfx-ui.test.ts` 断言：`drawBoardRimHalo` 无 `fill`、在 `drawPlayPage` 命令流中严格先于 `drawBoardOutline` 与所有珠体命令、且密盘（`gridPitch = BEAD_PITCH * 0.3`）下 `lineWidth * zoom >= innerMinPx / outerMinPx`。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts tests/ui-golden.test.ts`

- [ ] **T-Fix-02 [P1] 修复 `locatePulseScreenRadius` 密盘保底口径（`>= 26px → >= 12px` 单调收拢，spec §3.2）**
  - **位置**：`games/beads/src/view/scene-vfx.ts`（L271–L284）、`games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`（L172–L189）
  - **问题**：当前 `Math.max(12, cell * (1.15 - 0.59 * eased))` 在 48×48 密盘（`gridCell = 10`）下 `p=0..1` 全程恒返 `12px`，退化为静态死圆，违反 `spec.md §3.2`「屏幕最小可见像素保底 `>= 26px → >= 12px`（单调收拢，零往复）」。
  - **修复**：导出 `LOCATE_PULSE_MIN_START_RADIUS_PX = 26` 与 `LOCATE_PULSE_MIN_RADIUS_PX = 12`；改算 `rStart = Math.max(cell * 1.15, 26)`、`rEnd = Math.max(cell * 0.56, 12)`，返回 `rStart + (rEnd - rStart) * eased`（常规盘 `cell=36` 仍为 `41.4 → 20.16` 零变化；密盘 `cell=10` 严格由 `26 → 12` 单调收拢）。同步更新 `v4-urgent-hint-vfx-ui.test.ts` 断言 `locatePulseScreenRadius(10, 0) === 26`、`locatePulseScreenRadius(10, 1) === 12` 且严格单调递减。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`

- [ ] **T-Fix-03 [P1] 修复放大态 `drawUrgentUTopRim` 坐标锚定可视 `PUZZLE_BAND` 三边（防滚出屏外不可见）**
  - **位置**：`games/beads/src/view/play-page.ts`（`drawUrgentUTopRim` L3335–L3354）、`games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`（L349–L404）
  - **问题**：放大态（`snap.panoramaMode !== 0`）下棋盘边界 `comboBoardRect` 已越出 `[0, DESIGN_W] × [PUZZLE_BAND.yMin, PUZZLE_BAND.yMax]` 视口外；当前按 `comboBoardRect` 外沿绘制的 6 条 U 型红晕框在放大态会整框落出屏幕之外，玩家完全不可见。
  - **修复**：`drawUrgentUTopRim` 改贴屏幕可视盘面带 `PUZZLE_BAND` 内沿三边绘制（`x ∈ [0, DESIGN_W]`、`y ∈ [PUZZLE_BAND.yMin, PUZZLE_BAND.yMax]`，不含底边避让托盘）：顶部外羽化 `rect(0, yT - outer, DESIGN_W, outer)` + 内实体 `rect(0, yT - inner, DESIGN_W, inner)`；左侧 `rect(0, yB, outer/inner, yT - yB)`；右侧 `rect(DESIGN_W - outer/inner, yB, outer/inner, yT - yB)`。同步在 `v4-urgent-hint-vfx-ui.test.ts` 用真实放大越界快照（`gridLeft < 0`、`gridTop > PUZZLE_BAND.yMax`、`panoramaMode = 1`）验证 6 条 U 型红晕全部落在屏幕可视带内。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`

- [ ] **T-Fix-04 [P1] 补全盘缘唯一优先级栈四级单通道互斥（`M2 > U1 > Lv4 Fever > Lv3 Burst`）**
  - **位置**：`games/beads/src/view/play-page.ts`（`drawComboVfx` L3377–L3393、L3452、L3524）
  - **问题**：① 若 `RIM_PRIORITY_M2_CELADON = true`，`urgentRimOn` 变 `false` 会反令 `!urgentRimOn` 为真而放行 Fever 与 Burst；② `Lv4 Fever` 激活（非告急）时未屏蔽 `Lv3 Burst` / `comboPulseTier >= 3` 盘缘灯晕，违背 `spec.md §3.3` 单通道互斥。
  - **修复**：显式计算四级互斥标量：`const m2RimOn = RIM_PRIORITY_M2_CELADON; const urgentRimOn = !m2RimOn && snap.urgentVisual; const feverRimOn = !m2RimOn && !urgentRimOn && snap.flowComboTier >= 4 && snap.flowComboWindowRatio > 0; const burstRimAllowed = !m2RimOn && !urgentRimOn && !feverRimOn;`；Fever 门用 `feverRimOn`，Lv3 Burst 与 `comboPulseTier >= 3` 的 `drawBoardHalo` 用 `burstRimAllowed`（保留星芒与顶栏胶囊）。在 `v4-urgent-hint-vfx-ui.test.ts` 补测「`urgentVisual + burst`」与「`Lv4 Fever + burst`」均让位盘缘并保留星芒。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`

- [ ] **T-Fix-05 [P1] 接通上游 `snap.hintStyleTier` 到 `play-page.ts` 四处提示环绘制（消除死字段）**
  - **位置**：`games/beads/src/view/play-page.ts`（L1766、L1770、L2197、L3023）
  - **问题**：上游 `WXG-T-1349` 导出并动态升档的 `snap.hintStyleTier`（`'A' | 'B'`）在视图层零消费，4 处 `drawFocusTargetRing` / `drawIdleHintRing` 调用仍硬编码缺省静态常量 `HINT_STYLE_TIER`（`'A'`），导致残局/濒满槽/告急动态升 `'B'` 档在画面上永不生效。
  - **修复**：在 `play-page.ts` 上述 4 处显式传入 `snap.hintStyleTier`（稳态默认金样无闲置/落子环 ⇒ `ui-golden` 与 `s3-seal` 零漂移）；若既有测试 `tests/idle-hint.test.ts:268` 或 `tests/scene-vfx.test.ts:654` 在残局夹具（未归位 `<= 6` ⇒ `snap.hintStyleTier === 'B'`）下仍读静态 `HINT_STYLE_TIER`，同步为按 `snap.hintStyleTier` 读取（不削弱断言）；并在 `tests/v4-urgent-hint-vfx-ui.test.ts` 补用例验证 `snap.hintStyleTier = 'B'` 绘出 B 档脉冲外环而 `'A'` 不绘。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts tests/idle-hint.test.ts tests/scene-vfx.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

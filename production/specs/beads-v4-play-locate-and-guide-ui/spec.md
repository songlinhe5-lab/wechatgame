# Wave 2-B1 · v4.6 对局侧 E4–E6 寻珠三拍并发提速、局内 6 引导泡与道具栏显隐 Spec

- **Feature**: `beads-v4-play-locate-and-guide-ui`
- **Task ID**: `WXG-T-1359`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（Wave 2-B1 · 对局侧 E4–E6 寻珠三拍并发提速、圆形屏外徽章、局内 6 引导泡、道具栏显隐与暂停能力明细；零菜单/壳层改动，合入后解锁 WXG-T-1360）`
- **Base Commit**: `6191b15c1c8cb8c780bc7a7ae62878a7c95deeda`
- **Authoritative Sources**:
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.6 §0 Q5/Q7/Q8、§4 E4–E6、§5.3–§5.4）
  - `production/specs/beads-v4-apprentice-and-unlock-core/spec.md`（`WXG-T-1351` 已结案核心接口）
  - `games/beads/design/gdd/systems-index.md`（§3.8 动效红线 ≤3Hz/无位移震屏/零分配；本单不改 §3 冻结常量）
  - `games/beads/src/view/palette.ts`（零新增色，禁金近珠面）
  - `knowledge/lessons/` 命中条目：`K-045` / `K-052` / `K-186` / `K-243` / `K-258` / `K-267`

## 1. Why & Scope

承接 `WXG-T-1351`（Wave 2-A）与 `WXG-T-1353`（M4 烫豆美化轨）双轨 PASS，按用户 2026-12-21 拍板（**Q1=A** 拆分、**Q3=A** 独立主动寻珠三拍时间轴），本单专攻对局侧：
- E4–E6 寻珠三拍并发提速、微聚光抠窗、多点残局 `back:true` 亮晕、暖白飞萤与圆形屏外方向徽章；
- 局内 6 类首次引导泡触发接线与暖木柔光气泡渲染（默认关闭保老档与金样）；
- `powerupBarVisible` 双端门控（视图零容器 + 路由零命中）；
- 开局 `1.5s` 学徒轻飘暖木小标与暂停木牌底缘 1 行生效能力明细。

零新增 PNG、零新增音效、不改 `systems-index.md §3`、不触碰主界面与 `beads-shell.ts`（全部归 **`WXG-T-1360`**），既有 `ui-golden` **15/15 零漂移**与 `bead-style-seal` **12/12 零漂移**。

## 2. §3 接口、数据与数值契约

### 2.1 E4 主动寻珠三拍 `120ms` 并发提速与零吞输入（Q3=A）

1. **`games/beads/src/config/tuning/motion.ts`**（新增纯表现层常量，K-052；严禁修改既有 `LOCATE_PULSE_MS = 700` 与 `LOCATE_HOLD_MS = 1200`）：
   - `LOCATE_ACTIVE_TOTAL_MS = 1500`
   - `LOCATE_ACTIVE_FIREFLY_MIN_MS = 220` / `LOCATE_ACTIVE_FIREFLY_MAX_MS = 320`（默认基准 `280ms`，按 `clamp(dist / 2.0, 220, 320)`）
   - `LOCATE_ACTIVE_CUTOUT_START_MS = 120` / `LOCATE_ACTIVE_CUTOUT_END_MS = 780`（拍 2 `120→780ms` 并发起帧）
   - `LOCATE_CUTOUT_SCALE = 1.35` / `LOCATE_CUTOUT_MAX_ALPHA = 0.15`
   - `LOCATE_ACTIVE_HOLD_START_MS = 780`（拍 3 `780→1500ms` 暗罩散尽仅留夹心锁框）
   - `OPENING_TAG_MS = 1500`（开局学徒轻飘暖木小标时长）
   - 兜底（`source === 2`）与智能续选（`source === 3`）严格沿用 `LOCATE_PULSE_MS = 700` / `LOCATE_HOLD_MS = 1200`。

2. **`games/beads/src/game/beads-game/feedback-fx.ts`**：
   - `armLocatePulse(row, col, colorIdx, source = 1, kind = 1, originX = 0, originY = 0)`：追加可选起飞坐标（旧调用点零改动）。
   - 当 `_locatePulseSource === 1` 时总寿 = `LOCATE_ACTIVE_TOTAL_MS`（`1500ms`）：
     - `locatePulseProgress`：`elapsed < 120` 写 `0`；`120..780` 归一 `(elapsed - 120) / (780 - 120)`；`>= 780` 钳 `1`。
     - `locateHoldProgress`：`elapsed < 780` 写 `0`；`>= 780` 归一 `(elapsed - 780) / (1500 - 780)`。
     - 新只读投影 `locateActiveElapsedMs`（非主动期恒 `0`）、`locateFireflyOriginX/Y`（非主动期恒 `0`）。
   - 新增 `dismissLocateSpotlight()`：若当前 `_locatePulseSource === 1` 且处于激活/抠窗期，即刻调用 `clearLocatePulse()` 清零定位脉冲与暗罩；在 `beads-game.ts` 中于玩家点击有效珠格/托盘、拖动或缩放起步时调用，**零吞输入**（本次操作照常响应）。
   - 新增开局 1.5s 轻飘小标：`armOpeningTag(text: string)` / `clearOpeningTag()`（`OPENING_TAG_MS = 1500` 到点自清；新局/切关/非 `playing` 清空；默认 `openingTagProgress = 0`、`openingTagText = ''`）。

3. **`games/beads/src/game/state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`**：
   - 在 FX 片新增只读投影字段（中性默认值保 `ui-golden` 零漂移）：
     - `locateActiveElapsedMs: number`（默认 `0`）
     - `locateFireflyOriginX: number` / `locateFireflyOriginY: number`（默认 `0`）
     - `openingTagProgress: number`（默认 `0`）
     - `openingTagText: string`（默认 `''`）

### 2.2 新建纯视图辅助模块 `games/beads/src/view/locate-vfx.ts`（零状态、热路径零分配）

- `drawLocateCutoutOverlay(builder, targetX, targetY, cellPx, alpha, palette)`：仅用 4 块 `builder.rect` 在 `PUZZLE_BAND` 内围出以 `(targetX, targetY)` 为中心、`1.35 * cellPx` 为边长的透明抠窗（暗罩色 `withAlpha(palette.shadowInk, alpha)`，峰值 `alpha <= 0.15`，紧跟相机实算 `lx/ly`；D1 `reduceMotion` 取静态 `0.10`）。
- `drawLocateFirefly(builder, fromX, fromY, toX, toY, elapsedMs, palette, reduceMotion)`：`5` 颗等距渐小暖白尾点（`palette.panel` + `palette.hintBlue` 外晕）沿二次贝塞尔短弧掠过，时长 `clamp(dist / 2.0, 220, 320)ms`，零数组/对象分配；D1 `reduceMotion` 直接早退。
- `drawOffscreenDirectionBadge(builder, x, y, angle, colorIdx, ghostSymbol, palette, inks, reduceMotion)`：替换 `play-page.ts::drawCameraNavigation` 裸三角形，绘暖纸白圆形方向徽章（半径 `22px`）+ 可可投影（`palette.shadowInk`）+ 目标珠色圆点（`ghostSymbol === true` 时叠 `drawGhostSymbol` 色盲微符）+ 外缘方向指针（复用静态 `Float32Array(6)`）。
- `drawEndgameMultiGlow(builder, cx, cy, cellPx, palette, pulseClock, reduceMotion)`：多点残局提示（`idleHintCount > 1`）在 `back: true` 图层（珠面之下，严守 Blit 层序）绘柔和暖纸亮晕，绝不画全盘暗罩。
- `drawInRunGuideBubble(builder, guideId, palette, reduceMotion)`：映射 `IN_RUN_GUIDE_IDS`（`0..5`）到 v4.6 §5.3 6 条文案（≤16 字、温润无店猫元素，0 PNG），仅 `guideId >= 0` 时在盘面/托盘安全区绘暖木柔光气泡，常态 `-1` 零绘制。
- `apprenticePauseAbilitySummary(rank: number): string`：映射 `1..4` 阶到 1 行精简生效能力文案（`rank <= 0` 返回 `''` 零绘制）。

### 2.3 `play-page.ts`、`hud-router.ts`、`view-model.ts` 接入

- **`play-page.ts`**：
  - `drawPowerupBand` 增加 `snap.powerupBarVisible` 门控（`false` 时跳过整段与全部 `powerupBadge` 容器；默认 `true` 保金样）；
  - `drawCameraNavigation` 改调 `drawOffscreenDirectionBadge`（`offscreenArrowVisible === false` 零图元保金样）；
  - 主动寻珠（`source === 1`）绘制拍 1 飞萤（`0..320ms`）+ 拍 2 抠窗暗罩（`120..780ms`）+ 既有 E1–E3 夹心环/锁框（`120..1500ms`）；
  - `idleHintCount > 1` 时在棋盘珠面之前（`back: true`）对每个盘面提示格调 `drawEndgameMultiGlow`；
  - E6 `apprenticeRank === 1` 残局单/多点提示格加绘四角微发光角标；
  - `snap.openingTagProgress > 0 && snap.openingTagText !== ''` 时于顶栏下方绘 1.5s 轻飘暖木小标（不占顶栏常驻位）；
  - `snap.activeInRunGuideId >= 0` 时在顶层安全区调 `drawInRunGuideBubble`。
- **`hud-router.ts`**：`HudRouterHost` 增 `readonly powerupBarVisible: boolean;`，`!h.powerupBarVisible` 时跳过 `hitPowerupCard`（L01–L03 隐藏期点击零误触）。
- **`view-model.ts`**：`drawPauseContentLeg` 当 `snap.apprenticeRank > 0` 时在暂停木牌底缘净空区绘 `apprenticePauseAbilitySummary(snap.apprenticeRank)`；`rank === 0` 零绘制（金样 `pause` / `replay-pause` 零漂移）。

### 2.4 局内 6 类首次引导触发接线（`beads-game.ts`）

- 新增开关 `setInRunGuidesEnabled(enabled: boolean)`（默认 `false`，保既有单测与 `ui-golden` 零漂移；`WXG-T-1360` 在 `progressiveUnlock: true` 时开启）与 `setHourglassInventoryCount(count: number)`（默认 `0`，供 `WXG-T-1356` 接库存）；
- 当 `_inRunGuidesEnabled === true && mode === 'normal'` 时，在 6 处真实玩法事件调用 `tryShowInRunGuide(...)`：
  1. `tray_batch_pair`（0，普通）：托盘入珠后存在任一同色 ≥2 颗；
  2. `large_board_zoom`（1，普通）：新局开局棋盘 `rows >= 30 || cols >= 30`；
  3. `blocked_zero_empty`（2，急救）：选中珠且盘面同色 0 空格命中挡路豆提示；
  4. `flow_combo_lv2`（3，普通）：单局连击首次达到 Lv2（`>= 32` 颗）；
  5. `urgent_with_hourglass`（4，急救）：倒计时切入告急态且 `_hourglassInventoryCount > 0`；
  6. `tray_near_full`（5，急救）：托盘入珠后首次 `tray.freeCount <= 2`。
- 玩家任意有效操作（选槽/选珠/落子/取回/点击空白）或拖动/缩放起步时，调用 `dismissLocateSpotlight()` 与 `dismissInRunGuide()`（零阻塞、零吞输入）；
- `applyApprenticeFlowModifiers(rank, hasDingXinSeal, s12HandedOff)` 当 `rank >= 1` 且处于普通关新局时武装 1.5s 开局轻飘小标（`armOpeningTag`）。

## 3. §4 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/view/locate-vfx.ts`
- `games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`

### 允许修改
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/hud-router.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/view/view-model.ts`
- 由 `pnpm run framework:sync` 自动写入的 Cocos 镜像
- `production/specs/beads-v4-play-locate-and-guide-ui/tasks.md`、`checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/game/beads-shell.ts`、`games/beads/src/view/meta-*.ts`、`games/beads/src/view/gallery-view.ts`、`games/beads/src/view/signin-content.ts`、`games/beads/src/systems/clear-panel.ts`（归 **`WXG-T-1360`**）
- ⛔ `games/beads/design/gdd/systems-index.md`、`games/beads/src/view/palette.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）、`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`

## 4. §5 Out of Scope

- ❌ 主界面 12 钮渐进显隐、L01–L03 木桌静物填白、猫爪印章轻气泡、展厅/签到双页签、结算学徒解锁行/下关预告/明信片轻分享、`beads-shell.ts` 总装与 `progressiveUnlock` 开关（归 **`WXG-T-1360`**）
- ❌ 道具库存化与定格沙漏逻辑（归 **`WXG-T-1356`**）
- ❌ 新增 PNG 或音频资产（0 PNG / 0 SFX）

## 5. §6 验收场景（WHEN / THEN）

1. **E4 主动寻珠三拍 `120ms` 并发与零吞输入**：主动寻珠（`source === 1`）`t=60ms` 有飞萤无暗罩、`t=150ms` 飞萤与 4 矩形 `1.35×` 抠窗暗罩（`α <= 0.15`）及夹心环并发、`t=900ms` 暗罩散尽仅留夹心锁框、`t=1500ms` 清零；抠窗期点击有效格或拖动/缩放即刻清除暗罩且操作正常生效。
2. **非主动源时长守恒**：`source === 2`（兜底/错点）与 `source === 3`（智能续选）严格维持 `LOCATE_PULSE_MS = 700` 与 `LOCATE_HOLD_MS = 1200`，零破既有单测。
3. **多点残局 `back:true` 亮晕无暗罩**：`idleHintCount > 1` 时在珠面之下（`back: true`）绘柔和亮晕，绝不画全盘暗罩。
4. **E5 飞萤与圆形屏外方向徽章**：飞萤绘制 5 颗渐小暖白尾点且零分配；`offscreenArrowVisible === true` 时绘暖纸白圆形徽章 + 可可投影 + 珠色圆点 + 外缘指针，`ghostSymbol === true` 时叠色盲微型符号。
5. **E6 1 阶角标 / 开局 1.5s 小标 / 暂停能力明细 / D1 退化**：`apprenticeRank === 1` 残局提示格绘四角微发光角标；`rank >= 1` 开局武装 `1500ms` 轻飘小标到点自清；暂停页 `rank > 0` 显示 1 行能力明细、`rank === 0` 零绘制；`reduceMotion === true` 时飞萤跳过、抠窗静态 `0.10`、亮晕静态。
6. **`powerupBarVisible` 双端门控**：`false` 时 `play-page.ts` 跳过整段道具栏与全部 `powerupBadge` 容器，`HudRouter` 跳过 `hitPowerupCard`。
7. **局内 6 类引导触发与金样零漂移**：开启 `setInRunGuidesEnabled(true)` 后 6 类事件均按 `InRunGuideGate` 互斥触发并渲染对应暖木气泡、点击有效操作即消；默认关闭态 `ui-golden` **15/15**、`bead-style-seal` **12/12**、`v4-urgent-hint-vfx-ui` 全绿零漂移。

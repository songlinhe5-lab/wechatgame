# 独立美化轨 · v4.6 过关烫豆四拍仪式与视图防线 Spec

- **Feature**: `beads-v4-iron-ritual-and-view-lod`
- **Task ID**: `WXG-T-1353`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（独立表现美化轨 · M4 过关烫豆四拍手作仪式 + v4.6 Wave 1-B 两条视图防线；纯表现层 0 PNG / 0 新音效，与 WXG-T-1351 白名单 100% 互斥可立即并行）`
- **Base Commit**: `510c5c61eed5cdd16b0ed0fd8cfab4d007590788`
- **Authoritative Sources**:
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.6 §0 Q5/Q6、§4 E3/M4/M5、§7）
  - `docs/architecture/ui-architecture-beads.md`（`§12` 金样变更先登后采规范）
  - `games/beads/src/config/bead-material-feedback.ts`（材质档案真源）
  - `knowledge/lessons/` 命中条目：`K-045` / `K-051` / `K-052` / `K-053` / `K-167`

## 1. Why & Scope

按 v4.6 终审定稿与用户拍板（**Q1=A 拆分并行**），本单交付：
1. **M4 过关烫豆「四拍手作烫熨仪式」**（彻底治掉旧版 3 段式助烫纸 `0→0.42` 白屏跳闪、熔融糊纯色死方块、18 粒白圆点机械溢出、拍 4 轻抬外描边闪烁脱节）；
2. **v4.6 Wave 1-B 两条视图小防线**：E3 密盘 `<14px` 简化 LOD 与 M5 `3px` 完成度进度条脱离闹钟胶囊（移至顶栏底缘独立通栏线，避免随 U1 告急摇晃）。

**零改动玩法逻辑、存档、`systems-index.md §3` 冻结常量，零新增 PNG 或音效**，与 **`WXG-T-1351`** 文件白名单 100% 互斥可立即并行。

## 2. §3 表现、时序与接口契约

### 2.1 M4 四拍手作烫熨时序（`config/tuning/motion.ts` · 非 §3 冻结常量，K-052）

| 常量 | 目标值 | 说明 |
|---|---|---|
| `IRON_FINALE_MS` | **`1650`** | 四拍总长（原 `1400`） |
| `IRON_STAGE1_MS` | **`280`** | 拍 1 落纸就位终点（`0→280ms`） |
| `IRON_STAGE2_START_MS` | `IRON_STAGE1_MS`（`280`） | 拍 2 热压半熔起点 |
| `IRON_STAGE2_END_MS` | **`1020`** | 拍 2 终点（`ironFused = true` 置位帧） |
| `IRON_STAGE3_START_MS` | `IRON_STAGE2_END_MS`（`1020`） | 拍 3 揭纸亮面起点 |
| `IRON_STAGE3_END_MS` | **`1380`** | 拍 3 终点 |
| `IRON_STAGE4_START_MS` | `IRON_STAGE3_END_MS`（`1380`） | 拍 4 定格亮相起点 |
| `IRON_STAGE4_END_MS` | `IRON_FINALE_MS`（`1650`） | 拍 4 终点（开结算面板） |
| `IRON_DING_MS` | **`1280`** | `onIronDing`（`sfx_clear` 叮 + `success` 震动）触发帧 |
| `IRON_SKIP_UNLOCK_MS` | `IRON_STAGE1_MS`（`280`） | 拍 1 结束后即可点击快进 |
| `IRON_REDUCE_MOTION_MS` | **`400`** | D1 `reduceMotion` 静态定型窗（维持不变） |
| `IRON_LIFT_PEAK_SCALE` | **`1.045`** | 拍 4 轻抬单峰 `1.00→1.045→1.00` |
| `IRON_PAPER_BASE_ALPHA` | **`0.32`** | 拍 1 终 / 拍 2 稳态 / 拍 3 起无缝一致 |
| `IRON_STEAM_COUNT` | **`9`** | 柔雾热汽 `8–10` 朵，严限盘面内容包围盒内 |
| `IRON_PEEL_DRIFT_PX` | **`76`** | 拍 3 向右上卷角滑出位移 |
| `IRON_BULGE_RATIO` | **`0.10`** | 鼓胀改按格径等比 `gridCell × 0.10`（保留 `IRON_BULGE_PX` 导出兼容旧注） |
| `CLEAR_PANEL_DELAY_MS` | `IRON_FINALE_MS`（`1650`） | 派生自 `IRON_FINALE_MS` |

### 2.2 材质分流融釉罩（`config/bead-material-feedback.ts`）

- 在 `BeadMaterialFeedbackProfile` 新增可选字段 `readonly ironGlazeAlpha?: number;`（零破坏现有测试自建 profile）；
- `facet-4` / `matte` = **`0.22`**（原坯/磨砂）；`jelly` / `pearl` / `wood-lacquer` / `ceramic-glaze` / `celadon-crackle` / `amber-beeswax` = **`0.10`**（亮面/通透/器物釉面）；
- 导出零分配查表函数 `resolveBeadIronGlazeAlpha(materialId?: string, table?): number`（`hasOwnProperty` 防原型链键，未知/缺省回落 `0.22`）。

### 2.3 四拍包络与音效节点（`feedback-fx.ts` / `scene-vfx.ts` / `bead-outline.ts`）

1. **`games/beads/src/game/beads-game/feedback-fx.ts`**：
   - `ironFused = true` 在 `this._waveElapsedMs >= IRON_STAGE2_END_MS`（`1020ms`）置位；
   - `onIronDing` 改在 `this._waveElapsedMs >= IRON_DING_MS`（`1280ms`）触发（快进与 D1 结束仍保底恰触发 1 次）。
2. **`games/beads/src/view/scene-vfx.ts`**：
   - `IronFinaleState` 升级：`stage: 0 | 1 | 2 | 3 | 4`，新增 `paperDropProgress: number`、`peelProgress: number`（每帧无条件覆写全部字段，零分配）；
   - **拍 1（`0→280ms`）**：前半复位、后半（`140→280ms`）`paperDropProgress: 0→1`，`paperAlpha = 0.32 * paperDropProgress`（**终点精确等于 `0.32`**）；
   - **拍 2（`280→1020ms`）**：`sweepProgress = easeInOutSine((t - 280) / 740)`，**`paperAlpha` 稳态 `0.32`**（消除旧版 `sin(π·sweep)` 跳闪）；
   - **拍 3（`1020→1380ms`）**：`peelProgress: 0→1`，**`paperAlpha = 0.32 * (1 - peelProgress)`**（起点精确等于 `0.32`，无缝连续揭纸）；
   - **拍 4（`1380→1650ms`）**：`liftScale = 1 + (IRON_LIFT_PEAK_SCALE - 1) * Math.sin(Math.PI * p4)`，`sparkleProgress: 0→1`；
   - **D1 `reduceMotion`（`400ms`）**：静态温和定型，`paperAlpha = 0.32 * Math.sin(Math.PI * p)`、`liftScale === 1`、`peelProgress === 0`、`sparkleProgress === 0`。
3. **`games/beads/src/view/bead-outline.ts`**：
   - `drawBoardOutline(builder, snap, palette, boardScale = 1)` 支持绕盘心同缩放 `setBackPan`（`boardScale === 1` 逐字节等价现网，零破坏既有调用）。

### 2.4 视图渲染（`games/beads/src/view/play-page.ts`）

1. **M4 四拍渲染**：
   - 保留 `holeless` 珠面材质（**严禁画纯色死方块覆盖**），`drawInset → 0`、扩至 `gridPitch + TILE_BLEED * 2` + 等比鼓胀 `snap.gridCell * IRON_BULGE_RATIO * Math.sin(Math.PI * fuseP)`，叠轻量融釉罩 `withAlpha(palette.panel, resolveBeadIronGlazeAlpha(snap.beadStyle) * fuseP)`；
   - 拍 1：助烫纸由左上轻落贴合（位移随 `1 - paperDropProgress` 收敛）+ 浅胡桃纸边折线；
   - 拍 2：三层柔边暖琥珀热浪锋线 + **盘面内容包围盒内 `9` 朵双圆柔雾热汽**（坐标钳在内容包围盒内，不溢出盘外）；
   - 拍 3：助烫纸自 `α=0.32` 向右上卷角滑出（`drift: 0→76px`）+ 纸背投影/卷角折光 + `woodSheen` 釉面斜掠高光；
   - 拍 4：`drawBoardOutline(builder, snap, palette, boardScale)` 随轻抬同缩放 + 暖棕投影（`shadowInk α 0.14`）+ 8 枚错峰四角星屑（黄金角确定性，⛔ `Math.random()`）。
2. **Delta-3 · E3 密盘像素 LOD（`E3_DENSE_LOD_CELL_PX = 14`）**：
   - 在 `play-page.ts` E3 绘制段：`snap.gridCell < 14` 时，挡路豆**跳过格内上折符**、空落点**跳过格内 `ghostSymbol` 微符号**，仅绘外扩虚线四角折线 + 外圈夹心环；`snap.gridCell >= 14` 保持全量细节。
3. **Delta-4 · M5 `3px` 完成度进度条脱离闹钟胶囊**：
   - 将 M5 `3px` 暖木嵌金进度条从闹钟胶囊内部（随 U1 告急摇晃/缩放）移出，改绘在**关标下方 / 顶栏最底缘独立通栏线**（固定坐标、**不吃 U1 摇晃/缩放变换**，不增顶栏行高、不破黄金构图），保持只读派生 `clamp(1 - snap.remainingUnplaced / Math.max(1, snap.fillableTotal), 0, 1)`。

### 2.5 金样先登后采（K-051 / K-053 / K-167）

- 因 M5 进度条位置移出闹钟胶囊影响对局态（play 6 态）金样命令流，**必须先在 `docs/architecture/ui-architecture-beads.md §12` 登记变更归因**，再用官方脚本重抓 `wxg-t-298-ui-golden.json`（确认菜单 5 态与珠体族 96/96 零漂移）。

## 3. §4 文件变更白名单（Hard Whitelist）

### 允许修改
- `games/beads/src/config/tuning/motion.ts`（仅 M4 四拍 `IRON_*` 常量）
- `games/beads/src/config/bead-material-feedback.ts`（新增可选 `ironGlazeAlpha` 与 `resolveBeadIronGlazeAlpha`）
- `games/beads/src/game/beads-game/feedback-fx.ts`（仅 `ironFused@1020ms` 与 `onIronDing@1280ms`）
- `games/beads/src/view/scene-vfx.ts`（仅 `IronFinaleState` 与 `ironFinaleEnvelope`）
- `games/beads/src/view/bead-outline.ts`（`drawBoardOutline` 增可选 `boardScale = 1`）
- `games/beads/src/view/play-page.ts`（M4 四拍渲染、E3 `<14px` LOD、M5 3px 进度条移至顶栏底缘）
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 金样重抓登记）
- `games/beads/tests/fixtures/wxg-t-298-ui-golden.json`（仅官方脚本重抓，严禁手改）
- `games/beads/tests/iron-finale.test.ts`、`games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`
- `games/beads/tests/confetti.test.ts`（仅若因 `IRON_FINALE_MS` 1400→1650 时序边界需同步）
- 由 `pnpm run framework:sync` 自动写入的 Cocos 镜像
- `production/specs/beads-v4-iron-ritual-and-view-lod/tasks.md`、`checklist.md`

### 明确禁止触碰（与 `WXG-T-1351` 100% 互斥）
- ⛔ `games/beads/design/gdd/systems-index.md`、`systems-index-changelog.md`
- ⛔ `games/beads/src/config/tuning/gameplay.ts`、`menu.ts`
- ⛔ `games/beads/src/systems/**`、`games/beads/src/game/meta-*.ts`、`cloud-sync.ts`
- ⛔ `games/beads/src/game/beads-game.ts`、`board-tap-router.ts`、`effects-dispatch.ts`、`beads-shell.ts`、`state.ts`、`snapshot-*.ts`、`features/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）、`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`

## 4. §5 Out of Scope

- ❌ 学徒成长轨、渐进开启、梯次首通豆、双闸门错点冷却、`void` 保护带（归 **`WXG-T-1351`**）
- ❌ 主界面 12 钮渐进显隐、展厅双页签 UI、E4–E6 寻珠三拍（归 **`WXG-T-1359` Wave 2-B**）
- ❌ 任何新增 PNG 切图、音频文件或裸 hex 颜色（全部复用 `palette.ts` / `WOOD_CONTROL_INK`）

## 5. §6 验收场景（WHEN / THEN）

1. **四拍时序与零跳闪**：`t=0..280` 为 `stage=1` 且 `paperAlpha` 平滑 `0→0.32`；`t=280..1020` 为 `stage=2` 且 `paperAlpha≡0.32`；`t=1020..1380` 为 `stage=3` 且 `paperAlpha` 平滑 `0.32→0`（无跳跃）；`t=1380..1650` 为 `stage=4` 且 `liftScale` 单峰 `1.00→1.045→1.00`；`ironFused` 在 `1020ms` 置位、`onIronDing` 在 `1280ms` 恰触发 1 次。
2. **材质分流融釉罩与等比鼓胀**：`resolveBeadIronGlazeAlpha('facet-4'|'matte') === 0.22`，其余 6 款光泽/器物珠面 `=== 0.10`，未知/原型链键回落 `0.22`；鼓胀使用 `gridCell * 0.10` 且定型 `fuseP=1` 为 0。
3. **热汽包围盒与描边随缩放**：9 朵双圆柔雾热汽全落在盘面内容包围盒内；`stage=4` 时 `drawBoardOutline(..., boardScale)` 传出缩放态 `boardScale`（默认 `1` 与现网一致）。
4. **D1 `reduceMotion`**：总窗 `400ms`，无滑纸、无热汽、`liftScale===1`、零星屑。
5. **E3 `<14px` LOD**：`gridCell=10` 时 E3 挡路豆不绘格内上折符、空落点不绘格内 `ghostSymbol`，仅留外框；`gridCell=20` 恢复全量细节。
6. **M5 3px 进度条脱离闹钟胶囊**：U1 告急摇晃/缩放态下，进度条坐标与长度不受闹钟胶囊 `shakeX / scale` 变换影响；`ui-golden` **15/15**（仅对局 6 态随 §12 登记更新，菜单 5 态零漂移）、`bead-style-seal` **12/12**、`pnpm run verify` **27/27 PASS**。

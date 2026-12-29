# Spec — `beads-vfx-flight-start-polish`（飞豆拖尾 `flight-start` 行业最佳实践对齐与质感升级）

- **Task ID**：`WXG-T-1465`
- **Status**：规划就绪（待执行端施工）
- **Orchestration Mode**：`轻量单域`（单域：拼豆 GPU VFX `flight-start` 链路，覆盖 `games/beads/src/` + `games/beads/cocos/assets/scripts/vfx/` + 双主题 `flight-trail.plist`）
- **Base Commit**：`68378b26eb4f53b79f185b25e0862d146c4d1e98`
- **Owner**：规划端（签发） → 执行端 IDE（施工）
- **Created**：2026-12-28
- **Authoritative Sources**：
  - `games/beads/src/config/tuning/motion-flight.ts`（真实飞豆时长 `FLIGHT_TRAY_TO_BOARD_MS=155`、`FLIGHT_BOARD_TO_BOARD_MS=160`、错峰函数 `placementFlightDelayMs(order)` 与抛物线弧高公式 `clamp(dist * 0.18, 18, 42)`；K-052 玩法时序只读不改）
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`（`drawFlights` 真实托盘槽起点 `flightTrayLayoutFor(rows)` 与珠体轨迹正本）
  - `games/beads/src/view/powerup-vfx-coords.ts`（托盘行数与 `flightTrayLayoutFor` 在坐标层复用的既有范式）
  - `games/beads/tests/vfx-theme-manifest.test.ts` & `games/beads/tests/vfx-m4-wiring-and-sakura-atlas.test.ts`（`vfx-pool-runner.ts` 硬行数门禁 **≤ 320 行**、零硬编码主题 ID、零 `Math.random()`、零 `.js` 导入后缀）
  - `knowledge/INDEX.md`：`K-045` / `K-243`（脏工作树隔离与存量红披露）、`K-052`（玩法时序不改）、`K-110`（双宿主/镜像同步）、`K-249`（定长池复用）、`K-251`（Harness 绿 ≠ 真机）、`K-258`（热路径复用槽全字段复位）、`K-271`（R-1 同级隔离）
- **Context Read Budget（施工端必读上限 ≤ 20k tok）**：
  - `games/beads/src/config/vfx-events.ts`（280L）
  - `games/beads/src/game/beads-game/feedback-fx.ts`（仅读 L355–410，`pushTrayToBoard` / `pushBoardToBoard` / `_emitGameplayVfx`）
  - `games/beads/src/view/vfx-event-coords.ts`（83L）
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（319L）
  - `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`（36L）
  - `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`（36L）
- **既有脏工作树披露（K-045 / K-243）**：
  - 当前工作树存在前序 VFX/Harness 对比实验留下的未提交改动（含 `dev/harness/*`、`tools/scripts/record-vfx-compare.mjs`、`BeadsBootstrap.ts`、`vfx-director.ts`、`vfx-theme-loader.ts`、`vfx-pool-runner.ts`、`powerup-gpu-fx.ts`、`vfx-theme-manifest.ts` 等）。
  - 执行端施工时**仅修改 §4 白名单文件**，不得暂存、提交或还原白名单之外的任何既有脏文件；对白名单内的 `vfx-pool-runner.ts` 仅在当前工作树版本上增量施工。

---

## §1 背景与目标

基于当前真机/Cocos 端 `flight-start` 特效评审，现有实现存在 4 类核心体验断点：
1. **起点、颜色与时序失真（P0）**：`vfx-event-coords.ts` 对托盘→盘面硬编码 `110 + colIdx * 106` / `designH * 0.78`（与真实托盘 `flightTrayLayoutFor` 错位）；`feedback-fx.ts` 未传 `colorIdx`、`durationMs` 与批量错峰 `delayMs`（`placementFlightDelayMs(order)`），导致拖尾恒落纯白 `#FFFFFF` 且多颗齐飞重叠糊成一团；丝带拱高与真实飞豆 `sin(π * eased) * clamp(dist * 0.18, 18, 42)` 未同步。
2. **星屑原地喷射 + 丝带质感生硬（P1）**：`ParticleSystem2D` 发射器静止停在起点且 `speed=42..52`、`gravityy=-40..-55`，粒子向下乱飞而非贴弧飘散；丝带采用两头细中间粗对称 `sin` 鼓包、`segDur` 偏短（`0.56×`）、加色峰值偏刺眼；且 `VFX_RIBBON_POOL_CAP = 24` 在 ≥5 颗连飞时被早抢占断尾。
3. **批量连飞缺乏合流减噪（P1）**：`beadCount >= 3` 时每颗均满额发射丝带与粒子，既消耗对象池又在叠加区泛白过曝。
4. **起飞瞬时反馈与材质区分不足（P2）**：起点缺少 60–80ms 起飞微闪锚定；4 种珠面材质（`facet-4` / `jelly` / `pearl` / `celadon-crackle`）飞行光尾观感完全同质。

**本单目标**：按 P0 + P1 + P2 全量收口 `flight-start` 链路，实现真机/模拟器上「起点贴槽、弧线贴豆、色随珠走、星屑随弧、批飞错峰清爽、零新增 `.ts` 与 `.meta`、零新增 DrawCall、`vfx-pool-runner.ts` 严守 ≤ 320 行」。

---

## §2 冻结不变项与工程红线

1. **零新增 `.ts` 文件（规避 L1 `.meta` 债务）**：禁止在 `games/beads/src/` 与 `games/beads/cocos/assets/scripts/` 下新建任何 `.ts` 源文件（测试文件 `games/beads/tests/*.test.ts` 不受此限）。所有新增纯 TS 飞行光效计算函数一律落入既有模块 `games/beads/src/config/vfx-events.ts`。
2. **`vfx-pool-runner.ts` 硬行数门禁 ≤ 320 行**：`vfx-theme-manifest.test.ts` 与 `vfx-m4-wiring-and-sakura-atlas.test.ts` 机械断言 `vfx-pool-runner.ts ≤ 320L`；纯数学/颜色混合/批飞合流/材质档位逻辑必须下沉 `vfx-events.ts`，`vfx-pool-runner.ts` 仅保留轻量 Cocos 槽位驱动。
3. **L6 分层红线**：`games/beads/src/game/`（含 `feedback-fx.ts`）严禁导入 `games/beads/src/view/`（含 `palette.ts`）；因此逻辑层只传整数 `colorIdx`，由视图层 `vfx-event-coords.ts` 完成 `colorIdx → colorHex` 查表。
4. **K-052 玩法时序只读**：严禁修改 `motion-flight.ts` 中任何飞行时长或错峰常量数值；`flight-start` 仅消费既有常量。
5. **零热路径分配 & 零非确定性随机（L4）**：`VfxEmitEvent` 保持单槽原地覆写，新增字段必须在 `createVfxEmitEvent` 与 `resetVfxEmitEvent` 全部归零（K-258）；禁止 `Math.random()`；禁止导入 `config/tuning.js` barrel；Cocos 壳层 `vfx-pool-runner.ts` 禁止 `.js` 导入后缀、禁止裸 `wx.`/`tt.`、禁止硬编码主题 ID（`themeId === 'classic'` 等）。
6. **Cocos 镜像严格一致**：修改 `games/beads/src/` 后必须运行 `pnpm run framework:sync` 并经 `pnpm run framework:sync:check` 验绿。

---

## §3 接口与契约锁定

### 3.1 `games/beads/src/config/vfx-events.ts`（同步镜像至 `cocos/assets/scripts/game/config/vfx-events.ts`）

1. **扩展 `VfxEmitEvent`（3 个扁平数值字段）**：
   - `delayMs: number`（默认 `0`；批量错峰起飞延迟，单位 ms）
   - `flightOrder: number`（默认 `0`；批次内 0-based 序号）
   - `colorIdx: number`（默认 `0`；1-based 珠色索引，`0` 表示未指定）
   - `createVfxEmitEvent()` 与 `resetVfxEmitEvent(ev, kind)` 必须将三字段全部复位为 `0`（K-258）。
   - `fillGameplayVfxEvent(out, params)` 新增可选参数 `delayMs?: number`、`flightOrder?: number`、`colorIdx?: number` 并写入 `out`。

2. **新增纯 TS 飞行光效计算原语（零分配、零 `Math.random()`、零 `cc`/`wx`）**：
   - `flightArcLiftPx(dx: number, dy: number): number`
     - 与 `drawFlights` 的 `arc = clamp(hypot(dx, dy) * 0.18, 18, 42)` 同源；因二次贝塞尔中点 `B(0.5)` 抬升量为 `0.5 * curveLiftPx`，返回 **`2 * clamp(hypot(dx, dy) * 0.18, 18, 42)`**（范围 `[36, 84]` px），使贝塞尔中点与真实飞豆最高点逐像素贴合。
   - `blendFlightColorHex(beadHex: string, themeAccentHex: string, beadWeight?: number): string`
     - 默认 `beadWeight = 0.55`（珠色 55% + 主题高光色 45% 线性 RGB 混合并输出 `#RRGGBB`）。
     - 若 `beadHex` 为空、非法或为占位纯白 `#FFFFFF`（不区分大小写），直接回落规范化后的 `themeAccentHex`（避免纯白过曝）。
   - `export interface FlightBatchPlan { readonly ribbonSegs: number; readonly ribbonWidthMul: number; readonly emitTrailParticles: boolean; readonly emitLaunchFlash: boolean; }`
   - `resolveFlightBatchPlan(order: number, beadCount: number, distPx: number): FlightBatchPlan`（返回冻结/静态常量表项，**热路径零对象分配**）：
     - 单颗或小批（`beadCount <= 2`）：`ribbonSegs = distPx < 140 ? 4 : 6`，`ribbonWidthMul = 1.0`，`emitTrailParticles = true`，`emitLaunchFlash = true`。
     - 批量连飞（`beadCount >= 3`）：
       - 领头（`order <= 0`）：`ribbonSegs = 5`，`ribbonWidthMul = 0.90`，`emitTrailParticles = true`，`emitLaunchFlash = true`。
       - 队尾（`order >= beadCount - 1`）或偶数位（`order % 2 === 0`）：`ribbonSegs = 5`，`ribbonWidthMul = 0.82`，`emitTrailParticles = true`，`emitLaunchFlash = false`。
       - 其余中间珠：`ribbonSegs = 4`，`ribbonWidthMul = 0.65`，`emitTrailParticles = false`，`emitLaunchFlash = false`。
   - `export interface FlightMaterialProfile { readonly widthMul: number; readonly alphaMul: number; readonly beadWeight: number; readonly flashScale: number; }`
   - `resolveFlightMaterialProfile(beadStyle: string): FlightMaterialProfile`（返回模块级 `Object.freeze` 静态表项，零分配；先做 `-holeless` 后缀剥离）：
     - `facet-4`（切面晶钻）：`{ widthMul: 1.0, alphaMul: 1.0, beadWeight: 0.55, flashScale: 1.05 }`（锐利亮白核心）
     - `jelly`（软糖果冻）：`{ widthMul: 1.12, alphaMul: 0.88, beadWeight: 0.65, flashScale: 0.92 }`（柔润偏珠色）
     - `pearl`（柔光珍珠）：`{ widthMul: 0.94, alphaMul: 0.92, beadWeight: 0.42, flashScale: 1.0 }`（轻盈偏主题柔光）
     - `celadon-crackle`（冰裂青瓷）：`{ widthMul: 0.90, alphaMul: 0.96, beadWeight: 0.48, flashScale: 1.08 }`（清透瓷釉微闪）
     - 其余/未知样式：回落 `facet-4` 档位。
   - `flightRibbonTaperWidth(baseWidthPx: number, tMid: number, materialWidthMul: number): number`
     - 彗星式单调渐变收窄（`tMid ∈ [0, 1]`：`0` 靠近尾端、`1` 靠近珠头；注意 `spawnRibbonArc` 中 `t0` 从起点向终点递增，`tm = (t0 + t1) * 0.5` 越接近终点珠头越宽，或按发射时序头粗尾细：`scale = 0.28 + 0.72 * Math.pow(clamp(tMid, 0, 1), 0.75)`），乘以 `baseWidthPx * materialWidthMul`（头宽 ~18–20px → 尾宽 ~5px）。

### 3.2 `games/beads/src/game/beads-game/feedback-fx.ts`

- 导入 `FLIGHT_BOARD_TO_BOARD_MS`、`FLIGHT_TRAY_TO_BOARD_MS`、`placementFlightDelayMs`（直连 `../../config/tuning/motion-flight.js`，严禁导入 `tuning.js` barrel）。
- `pushTrayToBoard(slot, toRow, toCol, colorIdx, order = 0, count = 1)`：
  - `_emitGameplayVfx` 补传：`colorIdx`、`durationMs: FLIGHT_TRAY_TO_BOARD_MS`、`delayMs: Math.round(placementFlightDelayMs(order))`、`flightOrder: order`、`beadCount: count`。
- `pushBoardToBoard(fromRow, fromCol, toRow, toCol, colorIdx, order = 0, count = 1)`：
  - `_emitGameplayVfx` 补传：`colorIdx`、`durationMs: FLIGHT_BOARD_TO_BOARD_MS`、`delayMs: Math.round(placementFlightDelayMs(order))`、`flightOrder: order`、`beadCount: count`。
- `pushBoardToTray`：**保持克制不发重拖尾**（不新增 `flight-start` 发射）。

### 3.3 `games/beads/src/view/vfx-event-coords.ts`

- 直连导入：`TRAY_COLS, trayPreviewFits`（`../config/tuning/board-tray.js`）、`LEVELS_DATA`（`../config/data-facade.js`）、`flightTrayLayoutFor`（`./play-page/shared.js`）、`beadColorOf, beadInksFor, DEMO_BEAD_INKS`（`./palette.js`）。
- **`flight-start` 起点对齐（`stage === 1` 托盘→盘面）**：
  - 废除硬编码 `110 + colIdx * 106` 与 `designH * 0.78`。
  - 改用与 `drawFlights` / `powerup-vfx-coords.ts` 完全同源的公式：
    ```ts
    const unlockedRows = Math.max(1, Math.ceil((snap.traySlots?.length || TRAY_COLS) / TRAY_COLS));
    const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
    const lay = flightTrayLayoutFor(rows);
    const safeSlot = Math.max(0, Math.floor(ev.rectX));
    const slotRow = Math.min(Math.max(0, rows - 1), Math.floor(safeSlot / TRAY_COLS));
    srcX = lay.slotCenterX(safeSlot % TRAY_COLS);
    srcY = designH - lay.slotCenterY(slotRow);
    ```
- **`colorIdx → colorHex` 解析（仅在 `ev.colorIdx > 0` 且 `ev.colorHex === '#FFFFFF'` 或空串时）**：
  - 按 `snap.levelIndex` 从 `LEVELS_DATA.levels` 取当前关卡（若存在且匹配则 `beadInksFor(level)`，否则回落 `DEMO_BEAD_INKS`；`beadInksFor` 内置 WeakMap 缓存，零分配），写入 `ev.colorHex = beadColorOf(inks, ev.colorIdx)`。
  - 若 `ev.colorIdx <= 0`（如 VfxLab 手工直传自定义 `colorHex`），原样保留 `ev.colorHex`。

### 3.4 `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（严格 ≤ 320 行）

1. **丝带池扩容**：`VFX_RIBBON_POOL_CAP` 从 `24` 提升至 **`40`**（复用同一丝带材质与合批，0 新增 DrawCall）。
2. **`flight-start` 丝带与起飞微闪**：
   - `reduceMotion === true` 时 `flight-start` 不发射丝带与拖尾粒子（保持静止降级，零视觉干扰）。
   - 计算 `dx = toX - x`、`dy = toY - y`、`dist = Math.hypot(dx, dy)`、`lift = flightArcLiftPx(dx, dy)`、`dur = ev.durationMs > 0 ? ev.durationMs : 155`、`delay = Math.max(0, ev.delayMs)`。
   - 调用 `resolveFlightBatchPlan(ev.flightOrder, Math.max(1, ev.beadCount), dist)` 与 `resolveFlightMaterialProfile(this._beadStyle)`。
   - 颜色：`blendFlightColorHex(ev.colorHex, pal.accentHex, matProf.beadWeight)`。
   - 丝带调用 `spawnRibbonArc`：
     - 宽度由 `flightRibbonTaperWidth(baseW, tm, matProf.widthMul)` 驱动（基础头宽 `Math.min(20, Math.max(14, cell * 0.44)) * batch.ribbonWidthMul`）。
     - 单段寿命延长至 `segDur = Math.max(110, Math.round(dur * 0.65))`，错峰跨度 `t0 * dur * 0.35`，峰值 alpha 收敛为 `Math.min(0.72, 0.60 * matProf.alphaMul)`（替代刺眼 `0.85`）。
   - **起飞微闪（P2）**：当 `batch.emitLaunchFlash && !reduceMotion` 时，在 `(ev.x, ev.y)` 发射 1 枚轻量高光闪点（时长 `70ms`、`delayMs: delay`、`size = cell * 0.9 * matProf.flashScale`、`alpha = 0.52 * matProf.alphaMul`，复用现有 quad 池槽，0 新增节点池）。
3. **`ParticleSystem2D` 随弧运动 + `PositionType.FREE`（P1 核心）**：
   - `ParticleSlot` 扩展平铺字段：`followArc: boolean; sx: number; sy: number; ex: number; ey: number; lift: number; delayMs: number; started: boolean;`（构造期预置，零分配）。
   - `flight-start` 发射 `flight-trail` 粒子前先查 `batch.emitTrailParticles`（批飞中段跳过以减噪）且 `!reduceMotion`；获取 `trail` 池槽后：
     - 设置 `ps.positionType = ParticleSystem2D.PositionType.FREE`（若引擎常量存在，安全保护 `ParticleSystem2D.PositionType?.FREE ?? 0`），确保发射器移动后已生粒子留在原地按弧线拖出彗星尾，而非整团平移。
     - 写入弧线起终点（已转 Cocos 局部坐标 `sx/sy/ex/ey`）、`lift`、`durationMs = dur`、`delayMs = delay`。
     - 若 `delay > 0`，先 `s.started = false` 且暂不 `resetSystem()`；在 `_tickPsArray` 中当 `elapsedMs >= delayMs` 时再触发 `ps.resetSystem()`，并在 `t = clamp((elapsedMs - delayMs) / durationMs, 0, 1)` 沿同一二次贝塞尔曲线实时 `s.node.setPosition(bx, by, 0)`，到达 `t >= 1` 时 `ps.stopSystem()` 并留自然淡出余量后回收。
   - `spawnParticleBurst` 对 `flight-start` 使用与丝带同源的混合色 `blendFlightColorHex(...)`。

### 3.5 双主题 `flight-trail.plist` 参数调优（零 `.meta` 改动）

- `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`：
  - `speed`: `42 → 14`，`speedVariance`: `18 → 8`
  - `gravityy`: `-40 → -10`
  - `startParticleSize`: `13 → 10`，`startParticleSizeVariance`: `4 → 3`
  - `finishParticleSize`: `3 → 2`，`finishParticleSizeVariance`: `2 → 1`
  - `duration`: `0.22 → 0.16`，`particleLifespan`: `0.28 → 0.24`，`maxParticles`: `12 → 10`
- `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`：
  - `speed`: `52 → 18`，`speedVariance`: `20 → 10`
  - `gravityx`: `-32 → -14`，`gravityy`: `-55 → -18`
  - `startParticleSize`: `16 → 12`，`startParticleSizeVariance`: `4 → 3`
  - `finishParticleSize`: `7 → 4`，`finishParticleSizeVariance`: `2 → 1`
  - `duration`: `0.24 → 0.18`，`particleLifespan`: `0.46 → 0.34`，`maxParticles`: `14 → 12`

---

## §4 文件白名单（Hard Whitelist）

仅允许修改/新增以下路径，超出即属越界：
1. `games/beads/src/config/vfx-events.ts`
2. `games/beads/src/game/beads-game/feedback-fx.ts`
3. `games/beads/src/view/vfx-event-coords.ts`
4. `games/beads/cocos/assets/scripts/game/config/vfx-events.ts`（`pnpm run framework:sync` 自动镜像）
5. `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx.ts`（`pnpm run framework:sync` 自动镜像）
6. `games/beads/cocos/assets/scripts/game/view/vfx-event-coords.ts`（`pnpm run framework:sync` 自动镜像）
7. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
8. `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`
9. `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`
10. `games/beads/tests/vfx-flight-start-polish.test.ts`（新建，单模块专注测试 ≤ 400L）
11. `production/specs/beads-vfx-flight-start-polish/{spec,tasks,checklist}.md`（仅回填执行结果/勾选 `[x]`，不改契约）
12. `production/TASKS.md` & `production/TASKS-DETAIL.md`（收口状态回填）
13. `games/beads/tests/vfx-m3-full-cutover.test.ts`（**2026-12-28 追认扩单**：仅限更新 `L188` 处旧托盘硬编码断言 `DESIGN_H * 0.78` 为与 `flightTrayLayoutFor(rows)` 同源的期望值，不削弱其余断言）
14. `games/beads/tests/vfx-workshop-classic-lab.test.ts`（**2026-12-28 追认扩单**：仅限更新 `L111` 处旧槽数断言 `'VFX_RIBBON_POOL_CAP = 24'` 为 `'VFX_RIBBON_POOL_CAP = 40'`，不削弱其余断言）

---

## §5 范围外（Out of Scope）

- 不改 Harness 2D Canvas 预览层（`dev/harness/*`）与对比录制脚本（`tools/scripts/record-vfx-compare.mjs`）；后续视觉调优以模拟器/真机为准。
- 不改 `BeadsBootstrap.ts`、`vfx-director.ts`、`vfx-theme-loader.ts`、`powerup-gpu-fx.ts`、`motion-flight.ts`。
- 不修改任何 `.scene`、`.prefab`、`.meta`、Shader `.effect` 或合图 PNG。
- 不给 `pushBoardToTray`（盘→托取回）增加重型光尾或粒子。
- 不修改现有 UI 金样夹具（`wxg-t-298-ui-golden.json`）与封箱夹具（`wxg-t-211-s3-seal.json`）。

---

## §6 验收场景（WHEN / THEN）

1. **S1 · 托盘→盘面与盘面→盘面坐标/颜色/时序全量对齐**
   - **WHEN** `FeedbackFx.pushTrayToBoard(slot, toRow, toCol, colorIdx, order, count)` 在不同托盘行数（1/2/4 行含扩展预览行）下触发 `flight-start`，并经 `resolveGameplayVfxDesignCoords(ev, snap, designH)` 换算
   - **THEN** `ev.x` / `ev.y` 与 `flightTrayLayoutFor(rows)` 槽心（Y-down）误差 `< 0.01px`；`ev.durationMs === 155`（盘→盘为 `160`）；`ev.delayMs === Math.round(placementFlightDelayMs(order))`；`ev.colorHex` 为关卡色板真实珠色（非 `#FFFFFF`）；且 `resetVfxEmitEvent` 会将 `delayMs`/`flightOrder`/`colorIdx` 全量复位为 `0`。
2. **S2 · 颜色融合与贝塞尔拱高同源**
   - **WHEN** 调用 `blendFlightColorHex('#E84C3D', '#FFE099', 0.55)` 与 `blendFlightColorHex('#FFFFFF', '#FFE099', 0.55)`；以及调用 `flightArcLiftPx(dx, dy)`
   - **THEN** 有效珠色返回精确混合色（非纯白、非原主题色）；纯白/空串/非法 hex 安全回落主题高光色；`flightArcLiftPx(dx, dy) * 0.5` 与 `clamp(hypot(dx, dy) * 0.18, 18, 42)` 逐值相等。
3. **S3 · 批量连飞合流减噪 & 材质微调**
   - **WHEN** 分别以 `beadCount = 1` 与 `beadCount = 6`（`order = 0..5`）调用 `resolveFlightBatchPlan`；以 4 种现役材质（含 `-holeless` 变体）及未知样式调用 `resolveFlightMaterialProfile`
   - **THEN** `beadCount = 6` 时仅首/尾/偶数位开启 `emitTrailParticles`，中间奇数位降为 4 段细丝带且关闭粒子，仅首颗开启 `emitLaunchFlash`；4 种材质返回互有区分的冻结配置，未知样式安全回落 `facet-4`；所有返回对象零每次分配。
4. **S4 · Cocos 运行时契约、粒子随弧与 320 行硬门禁**
   - **WHEN** 静态核验 `vfx-pool-runner.ts` 与双主题 `flight-trail.plist`
   - **THEN** `vfx-pool-runner.ts` 行数 **≤ 320 行**，含 `VFX_RIBBON_POOL_CAP = 40`、`PositionType.FREE`、弧线跟随插值、`delayMs` 延迟启动、彗星收窄 `flightRibbonTaperWidth` 与起飞微闪；双主题 `flight-trail.plist` 参数符合 §3.5 目标区间；`reduceMotion` 路径不发射丝带与拖尾粒子；现有 10 套 GPU VFX 单测与新单测 `vfx-flight-start-polish.test.ts` 全绿。
5. **S5 · 异常与边界兜底**
   - **WHEN** `slot < 0` 或越界、`colorIdx <= 0` 或越出关卡色板、`beadCount = 0`、`order < 0`
   - **THEN** 全链路零抛错、`NaN` 零产出、槽位安全钳位到有效行、颜色安全回落默认墨色/主题高光色。
6. **S6 · 模拟器/真机人工视觉验收 `[R]`**
   - **WHEN** 在微信开发者工具模拟器或真机进入对局，执行单颗托→盘、盘→盘与 ≥5 颗批量连飞（分别在 Classic 与 Sakura 主题及不同材质下）
   - **THEN** 光尾严格从对应托盘槽心发出并贴合豆子抛物线，带豆子本体染色，星屑沿弧线轻飘不向下乱射，多颗连飞错峰流畅无断尾、不过曝泛白。

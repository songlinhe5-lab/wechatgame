# Spec — `beads-vfx-v11-core-remake`（按 v1.1 总纲重做核心飞豆/落点光效引擎）

- **Task ID**：`WXG-T-1467`
- **Status**：规划就绪（待执行端施工）
- **Orchestration Mode**：`跨域编排子包（Wave 1 / 共 3 波，承接 vfx-design-principles.md v1.1）`
- **Base Commit**：`5ec4d732fa5d6cb292a774f1bbb8116a5fb66f0b`
- **Owner**：规划端（Neon）→ 执行端 IDE（施工）→ 盲审端（Neon）
- **Created**：2026-12-29
- **Authoritative Sources**：
  - `games/beads/design/art/specs/vfx-design-principles.md`（v1.1 正式准则，已入仓 `5ec4d732f`）
  - `games/beads/src/config/tuning/motion-flight.ts`（K-052 只读：`FLIGHT_TRAY_TO_BOARD_MS=155`、`FLIGHT_BOARD_TO_BOARD_MS=160`、`FLIGHT_ARC_*`、`placementFlightDelayMs`）
  - `games/beads/src/config/bead-material-feedback.ts`（8 种现役珠面 ID 正本）
  - `games/beads/tests/vfx-theme-manifest.test.ts` & `vfx-m4-wiring-and-sakura-atlas.test.ts`（`vfx-pool-runner.ts ≤ 320L`、`VFX_PARTICLE_POOL_CAPS.trail === 2`、零 `Math.random()`、零 `.js` 后缀、零主题 ID 硬编码）
  - `knowledge/INDEX.md`：`K-045` / `K-243`（脏工作树隔离）、`K-052`（玩法时序不改）、`K-110`（双宿主镜像同步）、`K-249`（定长池）、`K-258`（全字段复位）
- **Context Read Budget（施工端必读上限 ≤ 24k tok）**：
  - `games/beads/design/art/specs/vfx-design-principles.md`（220L）
  - `games/beads/src/config/vfx-events.ts`（392L）
  - `games/beads/src/config/vfx-theme-manifest.ts`（334L）
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`（仅读 L125–185，`drawFlights`）
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（312L）
  - `games/beads/tests/flight-fx.test.ts`（仅读 L340–375，`BOARD_TO_BOARD` 弧高断言）
- **既有脏工作树披露（K-045 / K-243）**：
  - 当前工作树存在未提交的前序 VFX/台面垫/Harness 文件；执行端**仅修改 §4 白名单文件**，严禁暂存、提交或还原白名单外任何文件。

---

## §1 重做三波路线图与本单（Wave 1）目标

按 `vfx-design-principles.md` v1.1 §9，整套光效重做拆为 3 个可独立验证与盲审的串行子包：
- **Wave 1（本单 `WXG-T-1467`）**：核心轨迹、色彩钳位、8 珠面材质族、时间/空间解耦丝带、分层余韵（Quad 轻尘 + `trail=2`）、20 颗满批零抢占预算与 `impact` 节奏收紧；
- **Wave 2（后续领号）**：相机缩放/拖拽 `60–80ms` 快淡出、弹窗/暂停/屏外生命周期同步与 2D `combo` Lv3+ 去重；
- **Wave 3（后续领号）**：双主题 8 格合图（`≥4px` 安全边 + 预乘硬剪影）、1D LUT 与 `.plist` 重制，以及 `VfxLab` 3 剧本 × 3 底色 × 3 极端豆色验收矩阵。

**本单目标**：在不新增任何 `src/`/`scripts/` `.ts` 与 `.meta`、严守 `vfx-pool-runner.ts ≤ 320L` 与 `vfx-events.ts ≤ 500L` 的前提下，落地 v1.1 §9 #1–#5 全部核心物理与视觉引擎改造。

---

## §2 冻结不变项与工程红线

1. **零新增业务 `.ts` / `.meta` 文件（L1）**：所有新增纯 TS 计算函数全部落入既有 `games/beads/src/config/vfx-events.ts`（严守 `≤ 500L / ≤ 7500 tok` 棘轮红线）；禁止手工改 `.scene`/`.prefab`/`.meta`。
2. **`vfx-pool-runner.ts` 硬行数门禁 ≤ 320 行**：纯算式与查表全部下沉 `vfx-events.ts`，runner 仅做轻量槽位编排；禁止 `.js` 相对后缀、禁止 `Math.random()`、禁止裸 `wx.`/`tt.`、禁止硬编码主题 ID。
3. **K-052 玩法时序只读**：禁止修改 `motion-flight.ts` 中任何时长或错峰常量。
4. **热路径零分配（K-258）**：所有策略/材质族返回模块级 `Object.freeze` 常量；`ParticleSlot` / `QuadSlot` / `RibbonSlot` 原地复用。
5. **Cocos 镜像一致（K-110）**：改完 `games/beads/src/**` 后必跑 `pnpm run framework:sync` 并经 `pnpm run framework:sync:check` 验绿。

---

## §3 接口、数据与数值契约

### 3.1 `games/beads/src/view/play-page/draw-combo-vfx.ts`（§9 #1）
- 在 `drawFlights` 的 `FLIGHT_KIND_BOARD_TO_BOARD` 分支，将 `arcSign = -1` 改为 **`arcSign = 1`**（更新注释说明 Y-up `+Y` 真正向上拱，避免盘底横移下坠蹭底槽，并与 GPU 侧 `upArcOnly = true` 同源）。
- 同步更新 `games/beads/tests/flight-fx.test.ts` 中对应断言为 `from.y + (to.y - from.y) * eased + Math.sin(Math.PI * eased) * expectedArc`。

### 3.2 `games/beads/src/config/vfx-events.ts`（§9 #2–#5）
1. **极端珠色亮度钳位（§2.3 & §5.2）**：
   - 新增导出 `normalizeVfxBeadColorHex(beadHex: string, themeAccentHex: string): string`：
     - 非法、空串或 `#FFFFFF`（不区分大小写）直接回落规范化后的 `themeAccentHex`；
     - 用 `luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255` 判定：
       - **暗豆（`luma < 0.25`）**：向 `themeAccentHex` 线性提亮使输出亮度 `≥ 0.35`（若 `accentLuma > 0.35`，`t = clamp((0.35 - luma) / Math.max(0.05, accentLuma - luma), 0.35, 0.75)`；否则各通道线性提亮至 `0.35`），杜绝黑豆变成脏灰泥；
       - **浅豆（`luma > 0.85`）**：按 `0.78 / luma` 压低明度后再混入 `35%` `themeAccentHex`，确保输出亮度 `≤ 0.78`，杜绝白豆在暖纸/樱花浅底上隐身；
       - 常规色（`0.25 ≤ luma ≤ 0.85`）原样返回规范化 `#RRGGBB`。
   - `blendFlightColorHex(beadHex, themeAccentHex, beadWeight = 0.55)` 先调用 `normalizeVfxBeadColorHex(beadHex, themeAccentHex)` 再做线性 RGB 混合。
2. **4 光学材质族覆盖全量 8 珠面（§2.6）**：
   - `resolveFlightMaterialProfile(beadStyle: string): FlightMaterialProfile`（先剥 `-holeless`，全返模块级 `Object.freeze` 常量）：
     - 高反切面族（`facet-4` 及未知回落）：`{ widthMul: 1.0, alphaMul: 1.0, beadWeight: 0.55, flashScale: 1.05 }`
     - 半透胶冻族（`jelly`、`amber-beeswax`）：`{ widthMul: 1.12, alphaMul: 0.88, beadWeight: 0.65, flashScale: 0.92 }`
     - 温润釉光族（`pearl`、`ceramic-glaze`）：`{ widthMul: 0.94, alphaMul: 0.92, beadWeight: 0.42, flashScale: 1.0 }`；`celadon-crackle`：`{ widthMul: 0.90, alphaMul: 0.96, beadWeight: 0.48, flashScale: 1.08 }`
     - 哑光器物族（`matte`、`wood-lacquer`）：`{ widthMul: 0.86, alphaMul: 0.84, beadWeight: 0.50, flashScale: 0.82 }`
3. **`outQuad` 丝带唤醒延迟与时间/空间解耦原语（§3.1）**：
   - `flightRibbonWakeDelayMs(t0: number, durationMs: number): number`：`Math.round(Math.max(0, durationMs) * (1 - Math.sqrt(Math.max(0, 1 - clamp01(t0)))))`。
   - `flightRibbonSpatialScale(tMid: number): number`：拱顶呼吸 `(1 + 0.12 * Math.sin(Math.PI * tm))` × 末段 15% 收束 `(tm > 0.85 ? 1 - 0.35 * ((tm - 0.85) / 0.15) : 1)`。
   - `flightRibbonAgeScale(ageRatio: number): number`：随单段老化单调收窄，`p = clamp01(ageRatio)` ⇒ `0.15 + 0.85 * Math.pow(1 - p, 1.15)`（刚被豆经过最宽 `1.0`，随尾龄自然变尖）。
   - `flightRibbonAgeAlpha(ageRatio: number): number`：瞬发慢收，`p < 0.10 ? 0.65 + 3.5 * p : Math.pow(1 - (p - 0.10) / 0.90, 1.25)`（1–2 帧达峰 `1.0`，单调衰减至 `0`）。
4. **20 颗满批零抢占与 `BOARD_TO_BOARD` 60% 分级（§3.4 & §4.3）**：
   - `FlightBatchPlan` 新增只读字段 `readonly dustCount: number`（合批 Quad 空气余韵微尘枚数，`0..3`）。
   - `resolveFlightBatchPlan(order: number, beadCount: number, distPx: number, isBoardToBoard = false): FlightBatchPlan`（全返冻结静态表项，零分配）：
     - **`TRAY_TO_BOARD`（`isBoardToBoard = false`）**：
       - `beadCount <= 2`：`segs = distPx < 140 ? 4 : 6`, `widthMul = 1.0`, `emitTrailParticles = true`, `emitLaunchFlash = true`, `dustCount = 3`。
       - `3 <= beadCount <= 6`：
         - `order <= 0`：`segs = 5`, `widthMul = 0.90`, `emitTrailParticles = true`, `emitLaunchFlash = true`, `dustCount = 2`；
         - `order === 1 || order === 2`：`segs = 4`, `widthMul = 0.80`, `emitTrailParticles = (order === 2)`, `emitLaunchFlash = true`, `dustCount = 1`；
         - `order >= 3`：`segs = 4`, `widthMul = 0.68`, `emitTrailParticles = false`, `emitLaunchFlash = false`, `dustCount = (order === beadCount - 1 ? 1 : 0)`。
         （6 颗总段数 = `5 + 4×5 = 25 ≤ 40`，粒子发射器 `≤ 2`）
       - `beadCount >= 7`（7–20 颗）：
         - `order === 0`：`segs = 5`, `widthMul = 0.88`, `emitTrailParticles = true`, `emitLaunchFlash = true`, `dustCount = 2`；
         - `order === 1`：`segs = 4`, `widthMul = 0.78`, `emitTrailParticles = false`, `emitLaunchFlash = true`, `dustCount = 1`；
         - `order === 2`：`segs = 4`, `widthMul = 0.72`, `emitTrailParticles = true`, `emitLaunchFlash = true`, `dustCount = 1`；
         - `order >= 3`：抽样步幅 `stride = Math.max(2, Math.ceil((beadCount - 3) / 5))`；仅 `order === beadCount - 1 || (order - 3) % stride === 0` 时给 `segs = 4, widthMul = 0.64, emitTrailParticles = false, emitLaunchFlash = false, dustCount = 1`；其余中间珠返回 **`segs = 0`**（合流省略，不占丝带池、`dustCount = 0`）。
         （20 颗满批总段数 ≤ `5 + 4 + 4 + 5×4 = 33 ≤ 40`，粒子发射器严格 `≤ 2`！）
     - **`BOARD_TO_BOARD`（`isBoardToBoard = true`）**：按 ~60% 强度降档（冻结对照表：`widthMul × 0.60`、`emitLaunchFlash = false`、`emitTrailParticles = (order <= 0)`、`dustCount = Math.min(1, base.dustCount)`，段数保持同源防抢占上限）。

### 3.3 `games/beads/src/config/vfx-theme-manifest.ts`（§4.1）
- `VFX_PARTICLE_POOL_CAPS.trail` 从 `5` 收回 **`2`**（严格满足并发 `ParticleSystem2D` 发射器 `≤ 2` 与 `vfx-theme-manifest.test.ts` 既定契约 `{ burst: 6, trail: 2, finale: 1 }`）。
- `DEFAULT_CLASSIC_MANIFEST.presets['flight-trail'].maxParticlesT3` 收回 **`12`**、`DEFAULT_SAKURA_MANIFEST.presets['flight-trail'].maxParticlesT3` 收回 **`14`**（守 P3 占 T1 粒子上限 `≤ 35%`）。

### 3.4 `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（严守 ≤ 320 行）
1. **丝带时间/空间解耦与 `≤ 260ms` 快收**：
   - `spawnRibbonArc`：当 `upArcOnly === true`（飞豆路径）时，每段唤醒延迟改用 `flightRibbonWakeDelayMs(t0, durationMs)`，单段寿命 `segDur = Math.max(90, Math.min(135, Math.round(durationMs * segDurRatio)))`（`flight-start` 传 `segDurRatio = 0.72` ⇒ 末段 `~92ms + 112ms = 204ms ≤ 260ms`），初始段宽改用 `Math.max(4, widthPx * matWidthMul * flightRibbonSpatialScale(tm))`；非 `upArcOnly` 路径保持既有道具行为。
   - `tick` 丝带循环：段缩放 Y 改用 `flightRibbonAgeScale(p)`、透明改用 `flightRibbonAgeAlpha(p) * s.peakAlpha`（真正头宽尾尖彗星渐细 + 瞬发慢收）。
2. **飞豆分支（`spawnEventQuad`）**：
   - `isB2B = ev.stage === 2` 透传给 `resolveFlightBatchPlan(ev.flightOrder, Math.max(1, ev.beadCount), dist, isB2B)`；
   - `batch.ribbonSegs > 0` 时才调 `spawnRibbonArc`（20 颗满批合流珠跳过丝带零抢占）；
   - 新增 **Quad 空气余韵微尘（`batch.dustCount` 枚，0 额外 DrawCall）**：沿弧线中段随机（`randFn()`，禁 `Math.random()`）偏移 `±18px`，尺寸 `12–16px`，时长 `320–390ms`（在 `320–400ms` 余韵窗内），峰值透明受限 `≤ 0.22`（通过 `QuadSlot` 或暗色/低 α 通道控制，复用 `_flightPool`/`_impactPool` 的 `secondarySprite`/`sparkle` 槽）。
   - 起飞闪光收紧至 `100ms`（`batch.emitLaunchFlash` 生效时），彗星头光核保持 `dur`（`155ms`）并在末段随 `outQuad` 收束。
3. **随弧粒子与 `impact` / `color-wave` 对齐**：
   - `spawnParticleBurst` 对 `flight-start` 同步传 `ev.stage === 2` 查 `batch.emitTrailParticles`；
   - `_tickPsArray` 随弧粒子宽限从 `s.durationMs + 640` 收紧至 **`s.durationMs + 240`**（总 `155 + 240 = 395ms ≤ 400ms`）；
   - `impact`：GPU 冲击环时长 `260 → 190ms`，材质碎屑 `310 + rand*90 → 195 + rand*45`（`≤ 240ms`）；
   - `color-wave`：入色经过 `normalizeVfxBeadColorHex(ev.colorHex, pal.primaryHex)`，黑豆不脏、白豆不隐身。

---

## §4 文件变更白名单（Hard Whitelist）

仅允许新增或修改以下路径（超出即越界）：
1. `games/beads/src/config/vfx-events.ts`
2. `games/beads/src/config/vfx-theme-manifest.ts`
3. `games/beads/src/view/play-page/draw-combo-vfx.ts`
4. `games/beads/cocos/assets/scripts/game/config/vfx-events.ts`（`framework:sync` 自动镜像）
5. `games/beads/cocos/assets/scripts/game/config/vfx-theme-manifest.ts`（`framework:sync` 自动镜像）
6. `games/beads/cocos/assets/scripts/game/view/play-page/draw-combo-vfx.ts`（`framework:sync` 自动镜像）
7. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（严守 **≤ 320L**）
8. `games/beads/tests/vfx-v11-core-remake.test.ts`（新建，**≤ 400L**）
9. `games/beads/tests/flight-fx.test.ts`（仅更新 `BOARD_TO_BOARD` 上拱 `+Math.sin` 断言）
10. `games/beads/tests/vfx-flight-start-polish.test.ts`（仅同步更新与 v1.1 冲突的旧时长/唤醒断言）
11. `production/specs/beads-vfx-v11-core-remake/{tasks,checklist}.md`（仅回填执行结果，不改 `spec.md`）
12. `production/TASKS.md`、`production/TASKS-DETAIL.md`（结单状态回填）

**明确禁止**：禁止新增任何 `src/`/`scripts/` `.ts` 文件；禁止编辑 `.scene`/`.prefab`/`.meta`/`.plist`/`.effect`/PNG；禁止触碰 `BeadsBootstrap.ts`、`vfx-director.ts`、`play-page.ts` 与仓内无关脏文件。

---

## §5 范围外（Out of Scope）

- 相机缩放/拖拽 `60–80ms` 快淡出、弹窗避让、暂停/屏外同步与 2D `combo` Lv3+ 去重（归 **Wave 2**）。
- 双主题 8 格合图、1D LUT、`.plist` 重制与 `VfxLab` 3×3×3 验收脚本（归 **Wave 3**）。
- 修改 `motion-flight.ts`（K-052）、UI 金样或封箱夹具。

---

## §6 验收场景（WHEN / THEN）

1. **S1 · `BOARD_TO_BOARD` 2D/GPU 统一上拱 `+Y`**
   - **WHEN** `drawFlights` 渲染 `FLIGHT_KIND_BOARD_TO_BOARD`（`progress = 0.5`）
   - **THEN** 珠心 `y = from.y + (to.y - from.y) * eased + Math.sin(Math.PI * eased) * expectedArc`（真正 `+Y` 上拱），与 GPU `upArcOnly = true` 同源重合。
2. **S2 · 极端黑/白豆亮度安全钳位**
   - **WHEN** 调用 `normalizeVfxBeadColorHex` 与 `blendFlightColorHex` 传入黑豆 `#141418`、白豆 `#FBFBF8`、常规红豆 `#E84C3D`、占位 `#FFFFFF` 与空串
   - **THEN** 黑豆输出亮度 `≥ 0.35`（不脏黑）、白豆输出亮度 `≤ 0.78`（浅底不隐身）、常规色保留色相、非法/占位安全回落规范化主题色。
3. **S3 · 8 珠面 → 4 光学材质族全覆盖与零分配**
   - **WHEN** 对全部 8 种现役珠面（含 `-holeless`）及未知字符串调用 `resolveFlightMaterialProfile`
   - **THEN** 均返回对应光学族的冻结静态引用（`matte`/`wood-lacquer` 落哑光族、`amber-beeswax` 落胶冻族、`ceramic-glaze` 落釉光族、未知落 `facet-4`），连续调用返回同一对象引用。
4. **S4 · `outQuad` 唤醒、时间/空间解耦与 20 颗满批零抢占**
   - **WHEN** 对 `t0 ∈ [0, 1]` 校验 `flightRibbonWakeDelayMs` / `flightRibbonAgeScale` / `flightRibbonAgeAlpha` / `flightRibbonSpatialScale`，并对 `beadCount = 1, 6, 12, 20` 累加所有 `order = 0..beadCount-1` 的 `ribbonSegs` 与 `emitTrailParticles` 计数
   - **THEN** 任意批次下 `∑ ribbonSegs ≤ 40`（零池抢占）、`∑ emitTrailParticles ≤ 2`（严格 `≤ VFX_PARTICLE_POOL_CAPS.trail`）、`BOARD_TO_BOARD` 宽度为同序 `TRAY_TO_BOARD` 的 `60%` 且无起飞闪；`ageScale` 与 `ageAlpha` 在峰值后严格单调递减；`t0 = 0.75` 时唤醒延迟精确等于 `round(dur * 0.5)`。
5. **S5 · Cocos Runner 契约、预算与硬门禁**
   - **WHEN** 静态校验 `vfx-pool-runner.ts` 与 `vfx-theme-manifest.ts`
   - **THEN** `vfx-pool-runner.ts ≤ 320L`、零 `Math.random()`、零 `.js` 导入、零裸 `wx.`/`tt.`、含 `flightRibbonWakeDelayMs` / `flightRibbonAgeScale` / `s.durationMs + 240` / `impact` 190ms 环与 `≤ 240ms` 碎屑 / `color-wave` `normalizeVfxBeadColorHex`；`VFX_PARTICLE_POOL_CAPS.trail === 2`；`vfx-events.ts ≤ 500L`；全部定向单测与静态门禁全绿。
6. **S6 · 边界与异常兜底**
   - **WHEN** 传入 `beadCount = 0`、`order = -1`、`t0 = -0.5 / 1.5`、`durationMs = 0`、非法 hex
   - **THEN** 全链路零抛错、零 `NaN`、输出安全钳位。

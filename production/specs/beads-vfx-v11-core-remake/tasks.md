# Tasks — `beads-vfx-v11-core-remake`（`WXG-T-1467` · Wave 1）

> 执行前请先阅读 `production/specs/beads-vfx-v11-core-remake/spec.md` 与 `games/beads/design/art/specs/vfx-design-principles.md`（v1.1），严守 §4 白名单、零新增 `src/`/`scripts/` `.ts` 与 `.meta`、`vfx-pool-runner.ts ≤ 320L` 及 K-045 脏树隔离。

## 执行端启动指令（可直接复制给 Trae / Qoder / Cursor / CodeBuddy）

```text
请使用 wxgame-handoff-exec 技能执行任务 WXG-T-1467（beads-vfx-v11-core-remake，v1.1 光效重做 Wave 1）。

请先阅读以下规划三件套与设计总纲：
- production/specs/beads-vfx-v11-core-remake/spec.md
- production/specs/beads-vfx-v11-core-remake/tasks.md
- production/specs/beads-vfx-v11-core-remake/checklist.md
- games/beads/design/art/specs/vfx-design-principles.md

核心纪律（务必严守）：
1. 严格限定 spec.md §4 文件白名单，零新增 src/scripts `.ts` 文件，零手工改 `.meta`/`.plist`/`.effect`/PNG；严守 K-045/K-243，禁止触碰、暂存或还原仓内无关脏文件。
2. 严守行数与架构门禁：`vfx-pool-runner.ts ≤ 320L`、`vfx-events.ts ≤ 500L`、零 `Math.random()`、零裸 `wx.`/`tt.`、零 `.js` Cocos 相对后缀、零硬编码主题 ID、`check:arch` 本单 0 新增违例。
3. 按 Task 1–4 顺序施工，完成后运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run check:es5spread`、`pnpm run check:tasks`、`pnpm run check:arch`、`pnpm run typecheck` 及全部 9 套定向 Vitest，全部验证后回填 `checklist.md`（保留 `[R]` 真机目检未勾）与台账状态为 `🔄 待人工验收 [R]`。
```

---

## Task Dependencies

`Task 1 (2D BOARD_TO_BOARD 上拱)` + `Task 2 (vfx-events.ts + vfx-theme-manifest.ts 契约与预算)` → `Task 3 (vfx-pool-runner.ts 重做落地)` → `Task 4 (专项单测、门禁与台账回填)`

---

## Task 1：统一 2D `BOARD_TO_BOARD` 上拱弧线（`+Y`）
- **目标文件**：
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`
  - `games/beads/tests/flight-fx.test.ts`
- **动作**：
  1. 在 `draw-combo-vfx.ts` 的 `FLIGHT_KIND_BOARD_TO_BOARD` 分支将 `arcSign = -1` 改为 `arcSign = 1`（同步更正注释：Y-up 坐标系 `+Y` 为真正向上拱，与 `TRAY_TO_BOARD` 及 GPU `upArcOnly = true` 同源）。
  2. 在 `flight-fx.test.ts` 中对应 `盘→盘微弧` 断言由 `- Math.sin(Math.PI * eased) * expectedArc` 更新为 `+ Math.sin(Math.PI * eased) * expectedArc`（更新注释说明已按 v1.1 修正 Y-up 方向）。
- **验证**：`pnpm --filter @wxgame/beads exec vitest run tests/flight-fx.test.ts`。

## Task 2：纯 TS 色彩钳位、8 珠面材质族、解耦曲线与 20 颗零抢占预算
- **目标文件**：
  - `games/beads/src/config/vfx-events.ts`
  - `games/beads/src/config/vfx-theme-manifest.ts`
- **动作**：
  1. 在 `vfx-events.ts` 新增并导出 §3.2 规定的纯函数（零分配、零 `Math.random()`、整文件严守 `≤ 500L`）：
     - `normalizeVfxBeadColorHex(beadHex, themeAccentHex)`（暗豆 `L<0.25` 提亮至 `≥0.35`，浅豆 `L>0.85` 压边至 `≤0.78`，非法/`#FFFFFF` 回落主题色），并让 `blendFlightColorHex` 经其预处理；
     - `resolveFlightMaterialProfile(beadStyle)` 扩展覆盖全量 8 种珠面（`facet-4` / `matte` / `jelly` / `pearl` / `celadon-crackle` / `ceramic-glaze` / `amber-beeswax` / `wood-lacquer` + `-holeless`），按 4 光学族返回模块级 `Object.freeze` 常量；
     - `flightRibbonWakeDelayMs(t0, durationMs)`（`outQuad` 到达延迟 `dur * (1 - sqrt(1 - t0))`）；
     - `flightRibbonSpatialScale(tMid)`（拱顶 `+12%` 呼吸 × 末段 15% 收束）；
     - `flightRibbonAgeScale(ageRatio)` 与 `flightRibbonAgeAlpha(ageRatio)`（时间维彗星单调渐细 + 瞬发慢收）；
     - `FlightBatchPlan` 增加 `dustCount: number`，扩展 `resolveFlightBatchPlan(order, beadCount, distPx, isBoardToBoard = false)`：确保 `beadCount = 1..20` 下 `∑ ribbonSegs ≤ 40`、`∑ emitTrailParticles ≤ 2`，且 `isBoardToBoard` 为 60% 强度降档表（全静态冻结对象）。
  2. 在 `vfx-theme-manifest.ts` 将 `VFX_PARTICLE_POOL_CAPS.trail` 收回 `2`，`flight-trail` 的 `maxParticlesT3` 收回 `12`（classic）/ `14`（sakura）。
- **验证**：`pnpm run framework:sync && pnpm run framework:sync:check` + `pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-manifest.test.ts`。

## Task 3：`vfx-pool-runner.ts` 按 v1.1 重做飞行、余韵轻尘、`impact` 与 `color-wave`
- **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- **动作**：
  1. 从 `../game/config/vfx-events` 导入新增的纯函数（无 `.js` 后缀）。
  2. `spawnRibbonArc`：`upArcOnly === true` 时使用 `flightRibbonWakeDelayMs(t0, durationMs)`、段宽使用 `flightRibbonSpatialScale(tm)`、`segDur` 钳制至 `Math.max(90, Math.min(135, Math.round(durationMs * segDurRatio)))`（`flight-start` 传 `segDurRatio = 0.72`，主尾 `≤ 260ms`）。
  3. `tick` 丝带循环：Y 缩放改用 `flightRibbonAgeScale(p)`，透明度改用 `flightRibbonAgeAlpha(p) * s.peakAlpha`。
  4. `spawnEventQuad`（`flight-start`）：
     - 传 `ev.stage === 2` 给 `resolveFlightBatchPlan`；`batch.ribbonSegs > 0` 时才发丝带；
     - 起飞闪光收紧至 `100ms`；保留彗星头光核（`dur`，`outQuad`，`upArcOnly = true`）；
     - 按 `batch.dustCount`（`0..3`）沿弧中段生成合批 Quad 空气余韵微尘（`320–390ms`，`α ≤ 0.22`，使用 `randFn()` 禁 `Math.random()`，0 额外 DrawCall）。
  5. `spawnParticleBurst`（`flight-start`）同步传 `ev.stage === 2`；`_tickPsArray` 随弧回收宽限由 `s.durationMs + 640` 收紧至 `s.durationMs + 240`（总 `≤ 400ms`）。
  6. `impact` 时长收紧：GPU 环 `260 → 190ms`，碎屑 `195 + Math.round(randFn() * 45)`（`≤ 240ms`）；`color-wave` 接入 `normalizeVfxBeadColorHex`。
  7. **硬门禁**：确保 `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts ≤ 320`。
- **验证**：`wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（≤ 320）。

## Task 4：专项单测、全门禁自验与台账回填
- **目标文件**：
  - `games/beads/tests/vfx-v11-core-remake.test.ts`（新建，≤ 400L）
  - `games/beads/tests/vfx-flight-start-polish.test.ts`（同步更新与 v1.1 冲突的旧断言）
  - `production/specs/beads-vfx-v11-core-remake/checklist.md`
  - `production/TASKS.md`、`production/TASKS-DETAIL.md`
- **动作**：
  1. 编写 `vfx-v11-core-remake.test.ts` 完整覆盖 spec §6 S1–S6（极端黑/白豆亮度钳位、8 珠面 4 光学族、20 颗批飞 `∑segs ≤ 40` & `∑trail ≤ 2`、`BOARD_TO_BOARD` 60% 分级、`outQuad` 唤醒与时间/空间解耦单调性、`vfx-pool-runner.ts ≤ 320L` 与 `impact`/`color-wave`/`+240ms` 静态契约、越界边界）。
  2. 同步 `vfx-flight-start-polish.test.ts` 中涉及 `+640ms` / `120ms` / 旧宽度的过时断言，确保不破坏既有 S1–S5 覆盖。
  3. 执行同步与门禁：
     ```bash
     pnpm run framework:sync
     pnpm run framework:sync:check
     wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/src/config/vfx-events.ts games/beads/tests/vfx-v11-core-remake.test.ts
     pnpm run check:es5spread
     pnpm run check:tasks
     pnpm run check:arch
     pnpm run typecheck
     pnpm --filter @wxgame/beads exec vitest run \
       tests/vfx-v11-core-remake.test.ts \
       tests/vfx-flight-start-polish.test.ts \
       tests/vfx-theme-manifest.test.ts \
       tests/vfx-m3-full-cutover.test.ts \
       tests/vfx-workshop-classic-lab.test.ts \
       tests/vfx-m4-wiring-and-sakura-atlas.test.ts \
       tests/vfx-gpu-foundation-static.test.ts \
       tests/vfx-dual-themes-static.test.ts \
       tests/flight-fx.test.ts
     ```
  4. 回填 `checklist.md` 自动项（保留 `[R]` 未勾）及 `production/TASKS.md` / `production/TASKS-DETAIL.md` 状态为 `🔄 待人工验收 [R]`。

---

## Review Fix Queue

> 盲审未开始；若盲审发现 P0/P1 缺陷，将由盲审轨按 `T-Fix-01..N` 写入本节。

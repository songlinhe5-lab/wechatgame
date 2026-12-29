# Checklist — `beads-vfx-flight-start-polish`（`WXG-T-1465`）

> **人工项规则**：带 `[R]` 标记的条目只能由用户/QA 在微信开发者工具模拟器或真机目检确认后勾选，执行端禁止代勾。

## 1. 契约与架构红线
- [x] `VfxEmitEvent` 新增 `delayMs`、`flightOrder`、`colorIdx` 且 `createVfxEmitEvent` / `resetVfxEmitEvent` 全量复位为 `0`（K-258）
- [x] `games/beads/src/config/vfx-events.ts` 导出 5 个零分配纯函数：`flightArcLiftPx`、`blendFlightColorHex`、`resolveFlightBatchPlan`、`resolveFlightMaterialProfile`、`flightRibbonTaperWidth`
- [x] `feedback-fx.ts` 仅直连 `config/tuning/motion-flight.js`（零 barrel、零导入 `view/` 守 L6），`pushTrayToBoard` 与 `pushBoardToBoard` 全量透传 `colorIdx` / `durationMs` / `delayMs` / `flightOrder` / `beadCount`，`pushBoardToTray` 保持不发重拖尾
- [x] `vfx-event-coords.ts` `stage === 1` 改用 `flightTrayLayoutFor(rows)` 同源坐标并完成 `colorIdx → colorHex` 查表
- [x] `vfx-pool-runner.ts` 行数 **≤ 320 行**（实测 **311 行**），无 `.js` 导入后缀、无裸 `wx.`/`tt.`、无 `Math.random()`、无主题 ID 硬编码
- [x] `VFX_RIBBON_POOL_CAP = 40`，`flight-trail` 粒子启用 `PositionType.FREE` + 沿二次贝塞尔随弧移动 + `delayMs` 延迟点火；彗星式头粗尾细收窄 + 60–80ms 起飞微闪 + 批飞合流减噪 + 4 材质微调均已落地
- [x] 双主题 `flight-trail.plist`（`vfx-classic` / `vfx-sakura`）已按 §3.5 调优且零 `.meta` 改动
- [x] 零新增 `.ts` 源文件（`games/beads/src/` 与 `cocos/assets/scripts/` 下均无新增 `.ts`）
- [x] 白名单隔离：仅修改 spec §4 列出文件，未触碰/未暂存/未还原仓内既有无关脏文件（K-045 / K-243）

## 2. 自动化门禁（执行端实跑并贴结果）
- [x] `pnpm run framework:sync` & `pnpm run framework:sync:check` 全绿（写入 2：`feedback-fx.ts`、`vfx-event-coords.ts`）
- [ ] `pnpm run typecheck`（Exit 2：本单 4 处 TS2345 已清零；唯一残留为无关脏文件 `tests/table-mat-phase1-closeout.test.ts(36,10): TS6133 'parseAlpha'`，按 K-045 未触碰）
- [x] `pnpm run check:es5spread` 全绿（453 shipped source file(s), Exit 0）
- [x] `pnpm run check:tasks` 全绿（主表 684 行 / 详情 710 节）
- [x] `pnpm run check:arch` 本单违例清零（`vfx-event-coords.ts` 与 `feedback-fx.ts` 均 0 违例；总违例 28 → 26，余为仓内既有）
- [x] 定向 Vitest 全绿（8 套件，**68/68 passed**, Exit 0）：
  - [x] `tests/vfx-flight-start-polish.test.ts`（覆盖 S1–S5，**10/10**）
  - [x] `tests/vfx-theme-manifest.test.ts`（含 `vfx-pool-runner.ts ≤ 320L` 门禁，**10/10**）
  - [x] `tests/vfx-m3-full-cutover.test.ts`（已更新 `L188` 为 `flightTrayLayoutFor(rows)` 同源期望，**6/6**）
  - [x] `tests/vfx-workshop-classic-lab.test.ts`（已更新 `L111` 为 `VFX_RIBBON_POOL_CAP = 40`，**4/4**）
  - [x] `tests/vfx-m4-wiring-and-sakura-atlas.test.ts`（**3/3**）
  - [x] `tests/vfx-gpu-foundation-static.test.ts`（**4/4**）
  - [x] `tests/powerup-gpu-vfx-polish.test.ts`（**8/8**）
  - [x] `tests/flight-fx.test.ts`（**23/23**）

## 3. 人工视觉验收 `[R]`（模拟器 / 真机）
- [ ] `[R]` 单颗托→盘 / 盘→盘：光尾严格从对应托盘槽心或原格心出发，沿豆子抛物线中点贴合飞入目标格，呈现「珠色 + 主题高光」自然混色与 60–80ms 起飞微闪
- [ ] `[R]` 粒子随弧：Classic 与 Sakura 主题下星屑/花瓣沿飞豆弧线轻飘尾随，不再原地停在起点向下乱射
- [ ] `[R]` 批量连飞（≥5 颗）：错峰顺滑、无中途断尾（40 槽池充裕）、叠交区不过曝泛白
- [ ] `[R]` 材质差异与 `reduceMotion`：切换 4 种珠面材质可见轻微光尾质感差异；开启 `reduceMotion` 后飞行光尾静默不播

## 4. 白名单追认扩单与存量红披露
- **已追认扩单（2026-12-28，写入 `spec.md §4` #13–#14）**：
  - `games/beads/tests/vfx-m3-full-cutover.test.ts:188`：授权更新旧托盘硬编码断言 `expect(ev.y).toBeCloseTo(DESIGN_H * 0.78, 3)` 为与 `flightTrayLayoutFor(rows)` 同源的期望值。
  - `games/beads/tests/vfx-workshop-classic-lab.test.ts:111`：授权更新旧槽数断言 `VFX_RIBBON_POOL_CAP = 24` → `40`。
- 存量无关红披露（K-243）：`tests/vfx-theme-and-tray-skins.test.ts` 存在 5 条既有失败（托盘扩容与装扮馆/9 折券），与本单白名单改动无关。

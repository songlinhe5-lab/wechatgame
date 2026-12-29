# Tasks — `WXG-T-1475`（`beads-vfx-v11-p2-polish-and-panorama-fit`）

> **一键复制给执行端 IDE（Trae / Qoder / Cursor / CodeBuddy）的启动指令**：
> ```text
> 请使用 wxgame-handoff-exec 技能执行任务 WXG-T-1475（beads-vfx-v11-p2-polish-and-panorama-fit：光效 v1.1 3 项 P2 精修 + 全景图案上下左右双向适配 ≥1 豆宽留白）。
>
> 请先完整阅读以下规划三件套：
> - production/specs/beads-vfx-v11-p2-polish-and-panorama-fit/spec.md
> - production/specs/beads-vfx-v11-p2-polish-and-panorama-fit/tasks.md
> - production/specs/beads-vfx-v11-p2-polish-and-panorama-fit/checklist.md
>
> 核心纪律（严守）：
> 1. 严格在 spec.md §4 文件白名单内施工，零新增 src/scripts .ts 文件，零手改 .meta/.scene/.prefab；严守 K-045/K-243，保留工作树内已盲审 PASS 的 WXG-T-1470/1471/1473/1474 与 14 份 Cocos 自动刷新 .meta，严禁触碰仓内并发 WXG-T-1472 等无关脏文件。
> 2. 严守行数/棘轮红线：vfx-pool-runner.ts ≤ 320L、board-camera-controller.ts 与 board-interaction-coordinator.ts 严守 0 行增量、新单测 ≤ 300L；vfx-classic ≤ 52KB、vfx-sakura ≤ 50KB；重跑 patch-vfx-classic-atlas8.py 前务必先执行 `git checkout HEAD -- games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png` 防止 4 格原手绘纹理二次量化退化。
> 3. 完成后执行 pnpm run framework:sync && pnpm run framework:sync:check、pnpm run check:es5spread、pnpm run check:tasks、pnpm run check:links、pnpm run check:arch（确认本单 0 新增违例）、pnpm run typecheck（披露既有 table-mat TS6133）、wc -l 核验行数，并运行 T-05 列出的全部 26 套 Vitest，全绿后回填 checklist.md（留 [R] 真机目检未勾）并汇报真实退出码。
> ```

---

## SubTasks（按依赖顺序执行）

### T-01：新增 `hudProgressBarBottomY` / `setLiveSafeTop` 与 `BeadGrid.contentRowSpan()`
- **目标文件**：
  - `games/beads/src/config/tuning/layout.ts`
  - `games/beads/src/game/beads-game/lifecycle-debug-coordinator.ts`
  - `games/beads/src/entities/grid.ts`
- **具体改法**：
  1. `layout.ts`：新增 `setLiveSafeTop` / `liveSafeTopVal`（默认 0）与 `hudProgressBarBottomY(safeTopPx = liveSafeTopVal(), designH = liveDesignHeight())`（`safeTopPx > 0 ? designH - safeTopPx - 114 : designH - 132`）；
  2. `lifecycle-debug-coordinator.ts`：设置 `this._host._safeTop = anchors.st` 后同步调用 `setLiveSafeTop(anchors.st)`；
  3. `grid.ts`：构造期预计算 `_contentRows` 并导出 `contentRowSpan(): number`。

### T-02：升级全景双向适配与走廊居中（`board-camera.ts` 及全链路调用点）
- **目标文件**：
  - `games/beads/src/systems/board-camera.ts`
  - `games/beads/src/game/beads-game/board-camera-controller.ts`（**0 行增量**）
  - `games/beads/src/game/beads-game/board-camera/{gesture-ops,tween-ops,nav-search}.ts`
  - `games/beads/src/game/beads-game/board-interaction-coordinator.ts`（**0 行增量**）
- **具体改法**：
  1. `board-camera.ts`：按 `spec.md §3.2` 实现 `computeFitZoom(cols, rows, contentCols?, contentRows?)`（横向 `min(TRAY_PANEL_WIDTH/natW, (DESIGN_W+BEAD_GAP)/((spanC+2)*BEAD_PITCH))` + 纵向 `(availH+BEAD_GAP)/((spanR+2)*BEAD_PITCH)`）、`computeFitOffsetX`、`computeFitOffsetY`（1334 基准 `corridorMidY=BAND_MID_Y` 保 `offsetY=0`，高屏居中于 `(TRAY_BAND.yMax + clearTop)/2`）与 `fitCamera(..., contentRows?, bounds?)`；
  2. 同步更新 `board-camera-controller.ts:224`、`gesture-ops.ts:56/206`、`tween-ops.ts:226-228`（全景按钮目标 `ox/oy` 改调 `computeFitOffsetX/Y`）与 `253-256`（`tweenToFit` 改调 `fitCamera(..., grid)` + `clampCamera(..., grid)`）、`nav-search.ts:54`、`board-interaction-coordinator.ts:158/233` 透传 `contentRowSpan()` 与 `grid`。

### T-03：P2-1 顶部「过关！」瘦身胶囊 + 镜像同步
- **目标文件**：`games/beads/src/view/view-model.ts`
- **具体改法**：
  1. 引入 `hudProgressBarBottomY`；
  2. `drawBanners` 在 `gpuVfxActive && (snap.waveProgress > 0 || snap.subBanner !== '')` 时画 `188×36`（`radius = 18`）暖胡桃金边胶囊，`pillY = hudProgressBarBottomY(snap.safeTop, liveDesignHeight()) - 20`，文字字号改 `UI_FONT.body`；默认 `gpuVfxActive = false` 逐字节不变；
  3. 运行 `pnpm run framework:sync && pnpm run framework:sync:check`。

### T-04：P2-2 蒸汽降重叠提亮 & `steamPuff` 暖灰底影 + P2-3 Stage 3 主副 8 星
- **目标文件**：
  - `games/beads/cocos/assets/bundles/{vfx-classic,vfx-sakura}/particles/iron-steam.plist`
  - `tools/scripts/patch-vfx-classic-atlas8.py` → 重生成 `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（**严守 ≤ 320L**）
- **具体改法**：
  1. 双主题 `iron-steam.plist`：`maxParticles = 18`、`emissionRate = 30`、`startColorAlpha = 0.38`（保预乘 `1/771`）；
  2. `patch-vfx-classic-atlas8.py`：`build_steam_puff` 改 `r = 0.78 + 0.22 * shade`、`g = 0.73 + 0.24 * shade`、`b = 0.67 + 0.28 * shade`；先执行 `git checkout HEAD -- games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png` 再运行 `python3 tools/scripts/patch-vfx-classic-atlas8.py`，确认 `vfx-classic ≤ 52 KB`；
  3. `vfx-pool-runner.ts`：Stage 3 8 枚星芒升级为 `const big = i % 2 === 0, ss = big ? 64 : 48;`、`580ms`、`big ? pal.flashHex : pal.accentHex`，确保 `wc -l ≤ 320`。

### T-05：同步既有断言、新增聚焦测试并跑齐 26 套 Vitest 与静态门禁
- **目标文件**：
  - `games/beads/tests/board-camera.test.ts`（仅同步已追认改判的 L132/L157-158/L322/L384 断言）
  - `games/beads/tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts`（仅同步胶囊 `188×36` 与 `pillY`）
  - `games/beads/tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts`（仅同步 `iron-steam.plist`、胶囊 `188×36` 与 Stage 3 主副星）
  - 新增 `games/beads/tests/vfx-p2-and-panorama-fit.test.ts`（≤ 300L）
- **具体改法**：
  1. 新单测覆盖 `spec.md §6` 全部 S1–S4（含 1334 基准与 1696 高屏玫瑰四边 ≥ 1 豆宽间隙与居中验证，且在 `afterEach` 复位 `setLiveDesignHeight(DESIGN_H)` / `setLiveSafeTop(0)` 防止跨用例污染！）；
  2. 运行全量门禁与 26 套 Vitest：
     - `pnpm run framework:sync:check && pnpm run check:es5spread && pnpm run check:tasks && pnpm run check:links`
     - `pnpm run check:arch`（确认本单白名单 0 新增违例）
     - `pnpm run typecheck`
     - `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/src/game/beads-game/board-camera-controller.ts games/beads/src/game/beads-game/board-interaction-coordinator.ts games/beads/tests/vfx-p2-and-panorama-fit.test.ts`
     - `pnpm --filter @wxgame/beads exec vitest run tests/vfx-p2-and-panorama-fit.test.ts tests/board-camera.test.ts tests/camera-feel.test.ts tests/camera-glide-panorama-fixes.test.ts tests/flow-hint-core.test.ts tests/flow-audit-regressions.test.ts tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts tests/vfx-quality-governor.test.ts tests/vfx-v11-wave3-finale-and-assets.test.ts tests/vfx-v11-lifecycle-and-dedupe.test.ts tests/vfx-v11-visual-polish.test.ts tests/vfx-v11-core-remake.test.ts tests/vfx-1d-lut-ramp.test.ts tests/vfx-dual-themes-static.test.ts tests/vfx-flight-start-polish.test.ts tests/vfx-theme-manifest.test.ts tests/vfx-m3-full-cutover.test.ts tests/vfx-workshop-classic-lab.test.ts tests/vfx-m4-wiring-and-sakura-atlas.test.ts tests/vfx-gpu-foundation-static.test.ts tests/powerup-gpu-vfx-polish.test.ts tests/powerup-gpu-vfx-events.test.ts tests/flow-combo-score-and-tray-fix.test.ts tests/confetti.test.ts tests/flight-fx.test.ts`

---

## Review Fix Queue

### T-Fix-01 [P0 · 既有单测 Mock 崩溃回归] `nav-search.ts:54` 兼容缺省 `contentRowSpan` 的精简 Mock Grid
- **目标文件**：`games/beads/src/game/beads-game/board-camera/nav-search.ts`（L54，+ Cocos 镜像）
- **根因**：`tests/board-camera.test.ts:1646`（`mock 兼容：grid 未提供 version / idleHintCount > 0 / !playing / 换盘 / resetForAssembly 均穿透重算`）构造的精简 mock `grid` 仅提供 `contentColSpan()`、未提供 `contentRowSpan()`；`nav-search.ts:54` 直接调用 `grid.contentRowSpan()` 抛出 `TypeError: grid.contentRowSpan is not a function`，引入真实回归。
- **修改要求**：
  1. 将 `nav-search.ts:54` 改为兼容可选调用：
     `const fit = computeFitZoom(grid.cols, grid.rows, grid.contentColSpan(), typeof grid.contentRowSpan === 'function' ? grid.contentRowSpan() : undefined);`
  2. 运行 `pnpm run framework:sync && pnpm run framework:sync:check`。
- **验证命令**：
  `pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts -t "mock 兼容"`（必须 PASS）

### T-Fix-02 [P1 · 顶部浮标 1.16px 几何交叠消除] 收紧 `drawBanners` 浮标为 `188×34`（`pillY = barBottom - 18`）实现严格零重叠
- **目标文件**：
  - `games/beads/src/view/view-model.ts`（L330–336，+ Cocos 镜像）
  - `games/beads/tests/vfx-p2-and-panorama-fit.test.ts`、`games/beads/tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts`、`games/beads/tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts`
- **根因**：`pillH = 36` + `pillY = barBottom - 20` 时底缘在 `barBottom - 38 = 1474`，而 1696 高屏 27 行玫瑰 `1×pitch = 36.69px`（`roseInkTop = 1475.16`），存在 `1.16px` 几何交叠（`vfx-p2-and-panorama-fit.test.ts:154` 已如实暴露）。
- **修改要求**：
  1. 将 `view-model.ts` `drawBanners` 暖胡桃浮标微调为 `pillW = 188`、`pillH = 34`（`radius = 17`）、`pillY = barBottom - 18`（顶缘 `barBottom - 1`、底缘 `barBottom - 35 = 1477 > 1475.16`，实现严格零重叠 `+1.84px` 净空）；
  2. 同步上述 3 份单测中的胶囊尺寸断言，并将 `vfx-p2-and-panorama-fit.test.ts` 改为严格断言 `expect(pill!.y).toBeGreaterThan(roseInkTop)`；
  3. 运行 `pnpm run framework:sync && pnpm run framework:sync:check` 并重跑定向单测。
- **验证命令**：
  `pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/vfx-p2-and-panorama-fit.test.ts tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts tests/vfx-v11-wave3-finale-and-assets.test.ts`

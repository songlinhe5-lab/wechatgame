# Spec — 《千面拼豆》光效 v1.1 3 项 P2 精修 + 全景图案上下左右双向适配（≥1 豆宽留白）

- **Feature**: `beads-vfx-v11-p2-polish-and-panorama-fit`
- **Task ID**: `WXG-T-1475`
- **Target**: `games/beads`（全景相机双向适配与居中 + 3 项 P2 光效细节精修）
- **Orchestration Mode**: 轻量单域（承接工作树内已盲审 PASS 的 `WXG-T-1470`/`1471`/`1473`/`1474`，完成后随全波次统一结单入库）
- **Base Commit**: `242732dce71a1fbd6a8361decc6948521d49639a`
- **Authoritative Sources**:
  - 用户 2026-12-29 拍板裁决（基于 `SVID_20261229_201923_1.mp4` 实拍）：
    1. 3 项 P2 光效精修（顶部「过关！」胶囊瘦身贴进度条不碰顶瓣、烫豆蒸汽降重叠提亮+底影增强、Stage 3 主副 8 星增显）；
    2. **全景图案双向适配**：对花朵等修长图案，在顶部进度条与底部托盘之间压缩对齐，不光看左右边缘还要看上下空间，**保持上下左右各边 ≥ 1 颗豆宽间隙**（且至少一轴贴齐该留白/托盘宽）。
  - `games/beads/design/gdd/systems-index.md §3.1/§3.3`（所有冻结数值 `TRAY_PANEL_WIDTH=666` / `BEAD_PITCH=32` / `BEAD_GAP=2` / `CAMERA_ZOOM_MIN=0.2` / `CAMERA_ZOOM_MAX=2.0` / `TRAY_BAND.yMax=450` **零改动**）
  - 知识库必读：`K-045`（脏工作树隔离）、`K-243`（存量红只报不修）、`K-261`（合图无色带单次量化）

## 上下文读取预算声明（`WXG-T-1400`）

执行端必读文件总估算约 **16k tokens**（远低于 60k 阈值）：
- `games/beads/src/config/tuning/layout.ts`（L1–60，~1.2k tok）
- `games/beads/src/entities/grid.ts`（L95–130，~0.8k tok）
- `games/beads/src/systems/board-camera.ts`（L100–155 & L225–275，~2.8k tok）
- `games/beads/src/game/beads-game/board-camera/{gesture-ops,tween-ops,nav-search}.ts`（对应调用行，~2.0k tok）
- `games/beads/src/game/beads-game/{board-camera-controller,board-interaction-coordinator,lifecycle-debug-coordinator}.ts`（对应调用行，~1.5k tok）
- `games/beads/src/view/view-model.ts`（L320–360，~0.8k tok）
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（L155–180，~0.8k tok）
- `tools/scripts/patch-vfx-classic-atlas8.py`（L90–130，~0.8k tok）
- `games/beads/tests/board-camera.test.ts`（L104–170 & L320–395，~2.5k tok）

---

## §1 本单目标（2 大块 · 4 项交付）

1. **全景图案（初始开局 / 点击「全景」/ 过关 `snapFinale`）上下左右双向压缩对齐（P0 体验升级）**：
   - 恢复 `computeFitZoom` 的纵向高度腿，以「底部托盘顶缘 `TRAY_BAND.yMax = 450` ↔ 顶部进度条底缘 `barY`」为真实净空走廊，同时约束横向与纵向**四边均保留 ≥ 1 颗豆宽（`1 × pitch`）间隙**（横向仍不超过 `TRAY_PANEL_WIDTH = 666`）；
   - 高屏机（`liveDesignHeight() > DESIGN_H`）与非对称墨界图案在 `fitCamera` / `togglePanorama` / `tweenToFit` 时自动将真实墨界中心对齐到进度条与托盘走廊中点 `corridorMidY`，彻底告别“玫瑰底部压托盘、顶部大留空或撞进度条”；
   - 基准 1334 屏且对称盘面保持 `offsetY = 0`，守住既有 `camera-glide-panorama-fixes.test.ts` 与 1334 夹具零漂移。
2. **P2-1 顶部「过关！」暖胡桃浮标瘦身贴进度条下沿**：
   - `view-model.ts` `drawBanners` 将浮标由 `240×56` 收轻巧为 **`188×36`（`radius = 18`）**，锚在进度条底缘正下方净空（`pillY = barY - 20`），配合全景顶部 1 豆宽间隙，对 27 行修长玫瑰也**零触碰顶瓣**。
3. **P2-2 烫豆蒸汽降同点叠加提亮 + `steamPuff` 暖灰底影层次**：
   - 双主题 `iron-steam.plist`：`maxParticles = 18`、`emissionRate = 30`、`startColorAlpha = 0.38`（保 `blendFuncSource=1 / blendFuncDestination=771`）；
   - `patch-vfx-classic-atlas8.py` 略加深 `steamPuff` 底部暖灰体积阴影，先 `git checkout HEAD -- games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png` 还原 4 格原手绘底图后重生成，`vfx-classic` 整包严守 `≤ 52 KB`。
4. **P2-3 烫豆第 3 拍收尾 8 枚星芒升级为「4 主星 + 4 副星」错峰闪耀**：
   - `vfx-pool-runner.ts`（严守 `≤ 320L`）Stage 3 8 枚星芒偶数位为主星（`64×64`、`pal.flashHex` 白心暖金），奇数位为副星（`48×48`、`pal.accentHex` 暖金），`580ms` 错峰闪耀，在浅绿/暖纸底上清晰抓眼。

---

## §2 架构红线与既有约束

1. **零新增 `src/` 与 `scripts/` `.ts` 文件**，零手改 `.scene`/`.prefab`/`.meta`；
2. **行数/棘轮红线**：
   - `vfx-pool-runner.ts` **≤ 320L**（当前 318L，0 新增行）
   - `board-camera-controller.ts` 与 `board-interaction-coordinator.ts` **严守 0 行增量**（仅在既有单行调用上补可选参数）
   - `vfx-classic` 整包 **≤ 52 KB**（`53248 B`）、`vfx-sakura` **≤ 50 KB**（`51200 B`）
3. **热路径零分配**：`fitCorridorBounds` / `computeFitZoom` / `computeFitOffsetX` / `computeFitOffsetY` 均为纯标量运算，零临时对象分配；`BeadGrid` 构造期预计算 `_contentRows` 并通过 `contentRowSpan()` O(1) 返回；
4. **K-045 / K-243 工作树隔离**：严禁触碰并发 `WXG-T-1472` 等脏文件，保留 `WXG-T-1470`/`1471`/`1473`/`1474` 与 14 份 Cocos 自动刷新 `.meta`。

---

## §3 详细契约

### 3.1 运行时 `safeTop` 单源与 `BeadGrid.contentRowSpan()`
1. **`games/beads/src/config/tuning/layout.ts`**：
   - 新增 `setLiveSafeTop(safeTopPx: number): void` 与 `liveSafeTopVal(): number`（默认 `0`，同构于 `setLiveDesignHeight`）；
   - 新增纯标量派生函数 `hudProgressBarBottomY(safeTopPx = liveSafeTopVal(), designH = liveDesignHeight()): number`：
     - `safeTopPx > 0 ? designH - safeTopPx - 114 : designH - 132`（与 `drawHud` / `drawHudProgressBar` 逐像素同源：1334 基准无刘海 = `1202`，1696 屏 `safeTop=70` = `1512`）。
2. **`games/beads/src/game/beads-game/lifecycle-debug-coordinator.ts`**：
   - 写入 `this._host._safeTop = anchors.st;` 后紧跟 `setLiveSafeTop(anchors.st);`。
3. **`games/beads/src/entities/grid.ts`**：
   - 新增 `private readonly _contentRows: number;`（构造期 `inkMaxR < 0 ? this.rows : inkMaxR - inkMinR + 1`）与 `contentRowSpan(): number { return this._contentRows; }`。

### 3.2 全景双向适配与走廊居中（`games/beads/src/systems/board-camera.ts`）
1. **净空走廊计算（纯标量）**：
   - `clearBottom = TRAY_BAND.yMax`（`450`）；
   - `clearTop = hudProgressBarBottomY()`；
   - 高屏（`liveDesignHeight() > DESIGN_H`）：`corridorMidY = Math.round((clearBottom + clearTop) / 2)`、`availH = Math.max(320, clearTop - clearBottom)`；
   - 基准屏（`liveDesignHeight() <= DESIGN_H`）：`corridorMidY = BAND_MID_Y`（`840`，保 1334 基准对称盘 `offsetY = 0` 兼容既有单测）、`availH = Math.max(320, 2 * Math.min(BAND_MID_Y - clearBottom, clearTop - BAND_MID_Y))`（1334 下 = `724`，确保上下距进度条与托盘均 ≥ 1 豆宽）。
2. **`computeFitZoom(cols: number, rows: number, contentCols?: number, contentRows?: number): number`**：
   - `spanC = contentCols !== undefined && contentCols > 0 && contentCols < cols ? contentCols : cols;`
   - `spanR = contentRows !== undefined && contentRows > 0 && contentRows < rows ? contentRows : rows;`
   - `natW = spanC * BEAD_PITCH - BEAD_GAP;`
   - `fitW = Math.min(TRAY_PANEL_WIDTH / natW, (DESIGN_W + BEAD_GAP) / ((spanC + 2) * BEAD_PITCH));`
   - `fitH = (availH + BEAD_GAP) / ((spanR + 2) * BEAD_PITCH);`
   - `return Math.min(CAMERA_ZOOM_MAX, fitW, fitH);`
3. **`computeFitOffsetX(cols: number, zoom: number, bounds?: BoardContentBounds): number` & `computeFitOffsetY(rows: number, zoom: number, bounds?: BoardContentBounds): number`**：
   - `computeFitOffsetX`：无 `bounds` 时返回 `0`；否则 `((cols - 1) * 0.5 - (bounds.contentMinCol + bounds.contentMaxCol) * 0.5) * BEAD_PITCH * zoom`（归零 `-0`）；
   - `computeFitOffsetY`：`baseY = corridorMidY - BAND_MID_Y`（1334 基准恒 `0`，高屏为正抬升至进度条与托盘中点），叠加墨界偏心 `bounds ? ((bounds.contentMinRow + bounds.contentMaxRow) * 0.5 - (rows - 1) * 0.5) * BEAD_PITCH * zoom : 0`（归零 `-0`）。
4. **`fitCamera(cam, cols, rows, contentCols?, contentRows?, bounds?)`**：
   - 写入 `cam.zoom = computeFitZoom(cols, rows, contentCols, contentRows)`、`cam.offsetX = computeFitOffsetX(cols, cam.zoom, bounds)`、`cam.offsetY = computeFitOffsetY(rows, cam.zoom, bounds)`。
5. **全链路调用点同步**（透传 `grid.contentRowSpan()` 与 `grid`）：
   - `board-camera-controller.ts:224`（0 行增量）、`gesture-ops.ts:56/206`、`tween-ops.ts:226-228`（点击「全景」按钮同步用 `computeFitOffsetX/Y` 对齐走廊中心！）与 `253-256`（`tweenToFit` 过关回全景同步调用 `fitCamera(..., grid)` + `clampCamera(cam, cols, rows, grid)`）、`nav-search.ts:54`、`board-interaction-coordinator.ts:158/233`（0 行增量）。

### 3.3 3 项 P2 光效精修
1. **P2-1（`games/beads/src/view/view-model.ts`）**：
   - `drawBanners` 中 `gpuVfxActive && (snap.waveProgress > 0 || snap.subBanner !== '')` 分支：
     - `pillW = 188`, `pillH = 36`, `radius = 18`；
     - `const barBottom = hudProgressBarBottomY(snap.safeTop, liveDesignHeight());`
     - `const pillY = barBottom - 20;`（紧贴进度条下沿 2px 留白，底缘 `barBottom - 38`，完全落在修长图案 1 豆宽顶隙内零重叠！）；
     - 文字字号改用 `UI_FONT.body`（或 `UI_FONT.levelCellName`，适配 36px 精巧胶囊高度）。
2. **P2-2（双主题 `iron-steam.plist` + `patch-vfx-classic-atlas8.py`）**：
   - 双主题 `iron-steam.plist`：`maxParticles = 18`、`emissionRate = 30`、`startColorAlpha = 0.38`（其余尺寸 `56→132`、`gravityy=120`、`blendFuncSource=1 / blendFuncDestination=771` 保持不变）；
   - `tools/scripts/patch-vfx-classic-atlas8.py`：`build_steam_puff` 底部暖灰体积明暗加深为 `r = 0.78 + 0.22 * shade`、`g = 0.73 + 0.24 * shade`、`b = 0.67 + 0.28 * shade`；先执行 `git checkout HEAD -- games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png` 还原无损 4 格原图后再运行脚本重生成，验证 `vfx-classic ≤ 52 KB`。
3. **P2-3（`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`，严守 `≤ 320L`）**：
   - `iron-finale` Stage 3 的 8 枚星芒：`const big = i % 2 === 0, ss = big ? 64 : 48;`、`durationMs = 580`、色值 `big ? pal.flashHex : pal.accentHex`，0 新增行。

---

## §4 文件变更白名单（Hard Whitelist）

### 允许修改
1. `games/beads/src/config/tuning/layout.ts`（+ Cocos 镜像）
2. `games/beads/src/entities/grid.ts`（+ Cocos 镜像）
3. `games/beads/src/systems/board-camera.ts`（+ Cocos 镜像）
4. `games/beads/src/game/beads-game/lifecycle-debug-coordinator.ts`（+ Cocos 镜像）
5. `games/beads/src/game/beads-game/board-camera-controller.ts`（**0 行增量**，+ Cocos 镜像）
6. `games/beads/src/game/beads-game/board-camera/{gesture-ops,tween-ops,nav-search}.ts`（+ Cocos 镜像）
7. `games/beads/src/game/beads-game/board-interaction-coordinator.ts`（**0 行增量**，+ Cocos 镜像）
8. `games/beads/src/view/view-model.ts`（+ Cocos 镜像）
9. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（**严守 ≤ 320L**）
10. `games/beads/cocos/assets/bundles/{vfx-classic,vfx-sakura}/particles/iron-steam.plist`（2 档）
11. `tools/scripts/patch-vfx-classic-atlas8.py` → 重生成 `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`
12. `games/beads/tests/board-camera.test.ts`（仅同步已追认改判的 4 处旧 v1.65 断言）
13. `games/beads/tests/vfx-v11-wave3b-tier-and-finale-fix.test.ts`（仅同步胶囊尺寸 `188×36` 与 `pillY`）
14. `games/beads/tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts`（仅同步新 `iron-steam.plist` 参数、胶囊尺寸与 Stage 3 主副星尺寸）

### 允许新增
15. `games/beads/tests/vfx-p2-and-panorama-fit.test.ts`（≤ 300L 聚焦测试）

### 允许更新（自检与台账）
16. `production/specs/beads-vfx-v11-p2-polish-and-panorama-fit/{checklist,tasks}.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`

### 严格禁止触碰
- ⛔ 禁止改动 `systems-index.md §3` 冻结常量值、`beads-shell.ts`、`feedback-fx.ts`、任何 `.meta`/`.scene`/`.prefab`；
- ⛔ 禁止触碰仓内并发 `WXG-T-1472` 等脏文件。

---

## §5 Out of Scope

1. 不修改双指缩放倍率上下限 `[0.2, 2.0]` 与 `clampCamera` 平移 2 格可见规则。
2. 不修改 2D 结算木牌内「去装扮 / 寄明信片」按钮排版。

---

## §6 验收场景（WHEN / THEN）

- **S1（全景双向压缩对齐，四边 ≥ 1 豆宽间隙）**：
  - 对玫瑰原型（`29×29`，墨界 `17×27`）在 1334 基准屏与 1696 高屏（`safeTop=70`）调用 `fitCamera` 后，按 `gridLayoutFor` 校验墨界四边：
    - 左隙 ≥ `pitch`、右隙 ≥ `pitch`；
    - 顶隙（`hudProgressBarBottomY - inkTop`）≥ `pitch`、底隙（`inkBottom - TRAY_BAND.yMax`）≥ `pitch`；
    - 至少一轴紧贴 1 豆宽或 `TRAY_PANEL_WIDTH`（误差 ≤ `2px`），且在 1696 高屏上墨界上下中心精确落在 `(TRAY_BAND.yMax + hudProgressBarBottomY) / 2`（±1px）。
  - 对宽图（`24×14`）与小图（`6×5`）：宽图仍由横向主导且上下充裕居中，小图钉 `CAMERA_ZOOM_MAX = 2.0`；
  - 1334 基准屏对称盘 `offsetX === 0 && offsetY === 0`（`camera-glide-panorama-fixes.test.ts` 全绿）。
- **S2（P2-1 顶部「过关！」瘦身浮标不碰修长花瓣）**：
  - `buildBeadsView(..., { gpuPowerupVfxActive: true })` 输出 `188×36`（`radius=18`）暖胡桃金边胶囊，中心 `pillY = hudProgressBarBottomY(snap.safeTop, liveDesignHeight()) - 20`，胶囊底缘高于 1696 高屏玫瑰顶缘（零重叠）。
- **S3（P2-2 烫豆蒸汽降重叠提亮 + `steamPuff` 暖灰底影 + 包体预算）**：
  - 双主题 `iron-steam.plist` 均满足 `maxParticles=18`、`emissionRate=30`、`startColorAlpha=0.38`、`blendFuncSource=1`、`blendFuncDestination=771`；
  - `atlas_classic_512x256.png` 8 格 4px 全透明安全边通过，且 `vfx-classic ≤ 52 KB`、`vfx-sakura ≤ 50 KB`。
- **S4（P2-3 Stage 3 主副 8 星与行数红线）**：
  - `vfx-pool-runner.ts ≤ 320L`，Stage 3 8 星含 `big ? 64 : 48`、`580` 与 `big ? pal.flashHex : pal.accentHex`。
- **S5（全量静态门禁与定向单测）**：
  - `framework:sync:check`、`check:es5spread`、`check:tasks`、`check:links`、`check:arch`（本单 0 新增违例）及全部 26 套相机/全景/VFX Vitest 全绿。

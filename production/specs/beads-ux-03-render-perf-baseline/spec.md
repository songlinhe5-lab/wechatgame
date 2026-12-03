# TODO-UX-03 · 32×32~48×48 大盘渲染耗时基线、热路径零分配收口与金样零漂移 Spec

- **Feature**: `beads-ux-03-render-perf-baseline`
- **Task ID**: `WXG-T-1162`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `78c39be111b534222f29ab07a69f0b66cfb093b3`
- **Plan Source**: `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track B `TODO-UX-03`（第 242 行）
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源：`FOCUS_DIM_MS=120`、`FOCUS_DIM_MIX=0.26`、`FLIGHT_POOL_MAX=32`、`GRID_MAX_ROWS=64`、`GRID_MAX_COLS=64`、`TRAY_TIER_SLOTS=[12,24,48]`）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配、Cocos 镜像同步纪律）
  - `games/beads/src/view/play-page.ts`（`drawGrid` / `drawTray` / `drawFlights` / `flightIndexForBoard`）
  - `games/beads/src/view/bead-render.ts`（`FilledBeadOptions` / `EmptySocketTintOptions` / `TargetTileOptions` / `tintBlitOpts` / `dimAlpha`）
  - `games/beads/src/game/beads-game/feedback-fx.ts`（32 槽飞行池）与 `snapshot-projection.ts`（`emptyColorMask` / `trayActionableMask`）
  - `games/beads/tests/ui-golden.test.ts`（13 态 UI 金样）与 `games/beads/tests/bead-style-seal.test.ts`（S3 封箱四腿）
  - 知识库命中条目：**K-051**（纸面推论须实测复算）、**K-089 / K-144**（假绿守卫 + 定位前置腿）、**K-183**（镜像与源码守卫同步）、**K-193**（测量证据含环境参数可复现）、**K-241**（边界可达性实核）、**K-243**（白名单外存量/环境红只报不修）

## 1. Why

Track A（`TODO-FLOW-01`~`06`）已落地 Focus Dim（Blit `alpha` 原生调制）、`FLIGHT_POOL_MAX = 32` 定长飞行池与 `trayActionableMask` 托盘可直清投影，但尚缺 32×32~48×48 大盘（如 `L00016` 三叶草、`L00029` 鹿王及全满合成盘）下的逐帧耗时、堆分配与指令量基线对照。

前置只读侦察同时在 `games/beads/src/view/play-page.ts` 检出 3 处可零漂移消除的视图热路径热点（用户已拍板纳入本单收口并做优化前后实测对照）：
- **H1**（`play-page.ts:1071`）：`drawGrid` filled 分支内层循环每格新建 `const draft = { ... }`（48×48 满盘每帧至多 **2,304** 个字面量对象，而同函数 834 行 `tileOpts` 与 709 行 `flightDraft` 均已外提复用）。
- **H2**（`play-page.ts:1044`）：`drawGrid` filled 分支每格线性扫描 `flightIndexForBoard(snap, i, j)`，满 32 槽飞行时 48×48 盘每帧最多做 `2,304 × 32 = 73,728` 次数组读（即便 32 槽全为 `FLIGHT_KIND_BOARD_TO_TRAY` 目标不在盘面亦逐格全扫）。
- **H3**（`play-page.ts:1485 / 1563 / 1602 / 1619`）：`drawTray` 槽循环内每槽新建 `EmptySocketTintOptions` / `FilledBeadOptions` 字面量与 `tp: FillPopEnvelope`（最多 48 槽/帧）。

本单完成 **H1/H2/H3 零漂移热路径收口 + 可复跑基准脚本（含 `--expose-gc` 堆与 p50/p95 ms）+ 常驻 Vitest 确定性守卫 + QA 优化前后基线对照报告**。

## 2. What Changes

- `games/beads/src/view/play-page.ts`（及 `framework:sync` 同步镜像 `games/beads/cocos/assets/scripts/game/view/play-page.ts`）：收口 H1 / H2 / H3 视图热路径对象分配与无谓飞行扫描，保持产出 `DrawCommand` 序列与 Base Commit **逐字节等价**。
- `tools/scripts/beads-ux03-bench.mjs`（新增）+ 根 `package.json`（仅加 1 条 `"bench:beads:ux03"` script）：可复跑的 32×32 / 48×48 大盘基准测量脚本，覆盖真实关 `L00016` / `L00029` 与全满合成盘 × 4 组通道矩阵（C0/C1/C2a·C2b/C3），分层采集逻辑/快照层与视图建模层的 `p50 / p95 / mean ms`、命令数分项与 `--expose-gc` 稳态堆增量。
- `games/beads/tests/ux03-render-baseline.test.ts`（新增）：常驻确定性 Vitest 守卫（S1–S6），不写墙钟毫秒阈值（防 CI 抖动假红），钉死 Focus Dim 零遮罩矩形、32 槽满载零分配与 H2 短路等价性、`trayActionableMask` 零分配与默认帧零微光点、H1/H3 复用草稿槽零跨格泄漏、以及热路径结构性静态守卫。
- `production/qa/beads/ux03-large-board-perf-baseline.md`（新增）：落盘环境参数、优化前（Base `78c39be1`）vs 优化后实测对照表、零 GC 分层口径说明、封箱 S3 + UI 金样 13 态零漂移取证及与 `TODO-UX-04` 真机压测的衔接界线。

## 3. 接口、数据与数值契约

> 本单不修改任何冻结常量、不新增/修改公共游戏 API、不改变任何 `RenderModel` 指令语义与顺序。

### 3.1 `play-page.ts` 热路径收口契约（H1 / H2 / H3）

1. **H1（`drawGrid` 盘面 filled 草稿槽复用）**：
   - 在 `drawGrid` 格循环外声明 1 个局部可变草稿对象 `beadDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] }`（与同函数既有 `tileOpts` 同作用域，禁止用模块级状态引发重入风险）。
   - 每个非 void 且 `state === 'filled'` 格迭代开始时，必须**无条件覆写全部必选/常驻字段**，并**显式将全部条件可选字段复位为 `undefined`**，严禁跨格残留：
     - 常驻覆写：`targetColorIdx`、`size`、`inks`、`styleId`、`drawInset`、`hideHole`、`maskGauge`、`dimMix`；
     - 条件字段先复位 `undefined` 再按条件写：`lift`、`liftX`、`scale`、`contactAlpha`、`contactWidth`、`shadowAlpha`、`shadowDy`、`lodLayers`、`forceVector`。
2. **H2（`drawGrid` 飞行目标扫描 O(N×32) 短路）**：
   - 在 `drawGrid` 格循环之前（仅 `snap.flightCount > 0` 时），一次线性扫描 `0..FLIGHT_POOL_MAX-1`（至多 32 次整数读取），仅针对**落盘飞行**（`kind !== 0 && kind !== FLIGHT_KIND_BOARD_TO_TRAY && toRow >= 0 && toCol >= 0`）统计 `boardFlightCount` 与目标行列包围盒 `[bfMinR, bfMaxR]`、`[bfMinC, bfMaxC]`（全为栈上标量，零分配）。
   - 在 `drawGrid` filled 格循环内：
     ```ts
     const flightIdx =
         boardFlightCount > 0 && i >= bfMinR && i <= bfMaxR && j >= bfMinC && j <= bfMaxC
             ? flightIndexForBoard(snap, i, j)
             : -1;
     ```
   - `flightIndexForBoard` 内部同步过滤 `kind === FLIGHT_KIND_BOARD_TO_TRAY`（`toRow < 0` 本就不可能匹配有效盘格），数学语义与全扫 **100% 等价**。
3. **H3（`drawTray` 槽循环草稿槽复用）**：
   - 在 `drawTray` 槽循环外声明并初始化 3 个局部草稿对象：
     - `trayEmptySocketOpts`（空槽 `drawEmptySocket` 用：`maskGauge`, `styleId`, `trayZone: true`, `tintBasePainted: tintArm`）；
     - `trayFilledSocketOpts`（有珠槽 `drawEmptySocket` 用：`maskGauge`, `styleId`, `trayZone: true`, `tintSocketSize: socketFace`, `tintBasePainted: tintArm`）；
     - `trayBeadDraft`（有珠槽 `drawFilledBead` 用：每次迭代显式写入 `size`, `targetColorIdx`, `drawInset`, `hideHole`, `maskGauge`, `lift`, `liftX`, `scale`, `inks`, `styleId`，并显式设 `shadowAlpha = selected ? SELECTED_SHADOW_ALPHA : undefined`，其余可选字段保持 `undefined`）。
   - `drawTray` 内 `trayLand` 分支的 `FillPopEnvelope` 直接复用模块级已有的 `flightPopScratch`（两者受 `if (!flightOwnsTarget && snap.trayLandCount > 0)` 与 `flightPopP > 0` 严格互斥，使用前显式归零 5 个标量字段或经 `fillPopEnvelope` 全字段覆写）。

### 3.2 分层「零 GC 分配」度量契约

- **框架边界事实（禁止误判）**：`packages/framework/src/core/render/render-model.ts` 中 `RenderModelBuilder` 每次发指令都会 `push({ kind, ... })`（本单不修改框架核心）。
- **本单实测与守卫分三层**：
  1. **逻辑 / 快照层（`FeedbackFx` + `projectSnapshot`）**：120 帧满载循环前后预分配数组引用严格不变（`===`），`--expose-gc` 稳态每帧堆增量 ≈ 0 B（允许 V8 计时器微噪在报告中如实披露，但不得随帧数线性泄露）。
  2. **视图自身热路径（`play-page.ts` + `bead-render.ts`）**：`drawGrid` / `drawTray` 循环内零 per-cell / per-slot 对象字面量分配；Focus Dim 走 `tintBlitOpts` 复用 + `dimAlpha` 纯标量，零字符串拼接；`--expose-gc` 视图层每帧分配较优化前可量化下降（48×48 下消除每帧 2,304+ 对象字面量）。
  3. **命令流零膨胀**：Focus Dim 开启相对于静态基线 `rect` / `blit` 命令总数零增量（仅允许同色空格呼吸环 `drawStateRing` 在有空格时增加，且在纯全满盘无空格场景为精确 0 增量）；`trayActionableMask === 0` 时托盘微光点命令数精确为 0；静态默认帧所有 `blit` 命令不含 `alpha` 键。

### 3.3 基准脚本 CLI 契约（`tools/scripts/beads-ux03-bench.mjs`）

- 运行命令：`node --expose-gc --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/beads-ux03-bench.mjs [--warmup=30] [--frames=120] [--json]`
- 根 `package.json` 注册 `"bench:beads:ux03": "node --expose-gc --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/beads-ux03-bench.mjs"`。
- 必含 4 组盘面 × 5 组通道状态矩阵：
  - 盘面：`L00016`（真实 32×32 三叶草）、`L00029`（真实 48×48 鹿王）、`SYN-32x32`（全满 1024 格合成盘）、`SYN-48x48`（全满 2304 格合成盘，48 槽满托盘）。
  - 通道状态（均注入确定性 tint runtime mock 使 `drawTargetTile` / `drawFilledBead` 命中真实 Blit 调制臂）：
    - `C0` 静态基线（无选中、`focusDimProgress=0`、`flightCount=0`、`trayActionableMask=0`）
    - `C1` Focus Dim 满档（`activeColorIdx=1`、`focusDimProgress=1`、`dimMix=0.26`）
    - `C2a` 满载 32 槽盘→托（`FLIGHT_POOL_MAX=32` 全 `FLIGHT_KIND_BOARD_TO_TRAY`）
    - `C2b` 满载 32 槽落盘混合（16 槽 `TRAY_TO_BOARD` + 16 槽 `BOARD_TO_BOARD`）
    - `C3` 三通道全开极限（Focus Dim + 32 槽混合飞行 + `trayActionableMask` 多色可直清）
- ⛔ 禁止在基准脚本中使用 `Math.random()`（L4），所有夹具与步进必须 100% 确定性。

### 3.4 数值与色板真源

- 常量全由 `games/beads/src/config/tuning.ts`（源头 `systems-index.md §3`）导入：`FOCUS_DIM_MS`、`FOCUS_DIM_MIX`、`FLIGHT_POOL_MAX`、`FLIGHT_KIND_BOARD_TO_TRAY`、`FLIGHT_KIND_TRAY_TO_BOARD`、`FLIGHT_KIND_BOARD_TO_BOARD`、`TRAY_COLS`、`TRAY_SLOT`、`SELECTED_SHADOW_ALPHA`、`BEAD_DRAW_INSET`、`BEAD_DRAW_INSET_SMALL`、`DESIGN_W`。
- 色板全由 `games/beads/src/view/palette.ts` 导入（禁止新增裸 hex）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。
> **存量/环境红纪律（K-243）**：执行全仓门禁若遇白名单外的存量/环境 FAIL，一律只记录回报，⛔ 顺手修改白名单外源码或删除资产/文档。

### 允许新增
- `tools/scripts/beads-ux03-bench.mjs`
- `games/beads/tests/ux03-render-baseline.test.ts`
- `production/qa/beads/ux03-large-board-perf-baseline.md`

### 允许修改
- `games/beads/src/view/play-page.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`（仅由 `pnpm run framework:sync` 自动同步生成，禁止手工修改）
- `package.json`（仅允许新增 1 行 `"bench:beads:ux03"` script）
- `ctx/index.json`、`ctx/BUDGET.md`、`ctx/hot-files.md`（仅由 `pnpm run ctx:build` 生成，因新增 `production/qa/beads/ux03-large-board-perf-baseline.md` 触发索引更新）
- `production/specs/beads-ux-03-render-perf-baseline/tasks.md`
- `production/specs/beads-ux-03-render-perf-baseline/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ 工作区并发脏文件：`games/beads/package.json` 及两个未跟踪 `.ts.meta` 文件（严禁 `git add`、修改或恢复）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 与 `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`（本单承诺零漂移，禁止重抓或改夹具）
- ⛔ `packages/framework/**`（含 `RenderModelBuilder`）、`games/breakout/**`、`games/beads/design/gdd/systems-index.md`
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（留待盲审 PASS 后由盲审端统一收口）

## 5. Out of Scope（明确不做）

- ❌ 修改框架 `RenderModelBuilder` 为命令对象池（属框架级 ADR 范畴，不纳入本单）
- ❌ 真机（iOS / Android 微信小游戏）`ShellPerfProbe` 压测取证（归 `TODO-UX-04`）
- ❌ 重抓或修改任何 UI 金样 / S3 封箱夹具（本单要求逐字节零漂移）
- ❌ 修改 `play-page.ts` 视觉表现、几何布局、动效参数或游戏逻辑

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 32×32 与 48×48 大盘 Focus Dim Blit 调制零遮罩矩形膨胀
- **WHEN** 在 `L00016`（32×32）、`L00029`（48×48）与 `SYN-48x48` 全满盘注入确定性 tint runtime，分别渲染 `C0`（无选中）与 `C1`（选中色 1、`focusDimProgress = 1`）
- **THEN**
  1. `C1` 相对于 `C0` 的 `rect` 命令数 **严格相等（+0 遮罩矩形）**，`blit` 总数严格相等；
  2. `C1` 中非目标色 tile 与珠体的 `blit` 命令 `alpha` 均 `toBeCloseTo(1 - FOCUS_DIM_MIX, 9)`，目标色 `blit` 的 `alpha` 为 `undefined`；
  3. 全部 `blit` 的 `fx.base` 唯一颜色值集合大小 ≤ 关卡调色板色数（不因 Focus Dim 派生新 hex 击穿图集）；
  4. `C0` 中任意 `blit` 命令均不含 `alpha` 键（`!('alpha' in cmd)`）。

### Scenario S2: `FLIGHT_POOL_MAX = 32` 满载飞行池零分配与 H2 短路等价性
- **WHEN** 在 48×48 大盘下分别推入 32 槽 `BOARD_TO_TRAY`（C2a）、32 槽 `TRAY_TO_BOARD` + `BOARD_TO_BOARD`（C2b），再尝试超池推入第 33 颗，并连续推进 120 帧直至排空
- **THEN**
  1. 推入前 32 颗均返回 `true`、`snap.flightCount === 32`，第 33 颗返回 `false` 并立即落座不溢槽；
  2. 飞行在途帧发成对 `container('flights')` / `containerEnd`，落盘目标格由飞行珠接管隐藏（不双画）；
  3. H2 行列包围盒短路后的 48×48 帧与暴力参照（逐格匹配全部 32 槽）对比，所有隐藏格坐标集与 `DrawCommand` 序列 **100% 逐条等价**；
  4. 120 帧推进前后，`BeadsSnapshot` 的 9 条飞行槽定长数组引用（`flightKinds` ~ `flightPopProgress`）严格 `===` 同一对象（零重建）。

### Scenario S3: `trayActionableMask` 渲染通道零分配与默认帧零图元
- **WHEN** 在 48 槽满托盘下对比 `trayActionableMask === 0`（无匹配空格）与多色可直清态（含在途隐藏槽与非组首槽），并连续投影 120 帧
- **THEN**
  1. `trayActionableMask === 0` 时，托盘容器内可直清微光点 `circle` 命令数为 **0**；
  2. 多色可直清时，仅每个可直清色且未隐藏的**组首槽**发出恰 1 枚暖白微光点；
  3. 连续 120 帧 `projectSnapshot` 前后，`snap.cells`、`snap.traySlots`、`snap.boardGroupRows`、`snap.boardGroupCols` 引用严格 `===` 同一数组（零分配）。

### Scenario S4: H1 / H3 复用草稿槽零跨格字段泄漏（异常/混合态守卫）
- **WHEN** 在同一帧内紧邻排列「高配特效格」（同时带 `groupLift > 0`、`placeProgress > 0`、`lodLayers > 0`、`dimMix > 0`）与「纯静息普通格」，并在托盘紧邻排列「选中态有珠槽（带 `lift` + `shadowAlpha`）」与「未选中普通有珠槽」，分别在矢量臂与 tint 臂下渲染
- **THEN** 第 2 格 / 第 1 槽发出的全部 `DrawCommand` 与将其放入独立单格快照渲染的结果 **逐字段完全相等**（证明 `lift`/`liftX`/`scale`/`contactAlpha`/`contactWidth`/`shadowAlpha`/`shadowDy`/`lodLayers`/`dimMix` 无任何跨格串漏）。

### Scenario S5: 封箱金样与 UI 金样零漂移
- **WHEN** 完成 H1/H2/H3 收口并同步 Cocos 镜像后运行既有 `ui-golden.test.ts` 与 `bead-style-seal.test.ts`
- **THEN** `ui-golden.test.ts` 13 态与 `bead-style-seal.test.ts` 全部通过，**夹具零修改、零重抓**；`framework:sync:check` 与 `cocos:check` 通过。

### Scenario S6: 热路径静态守卫与可复跑基准报告
- **WHEN** 运行 `ux03-render-baseline.test.ts` 与 `pnpm run bench:beads:ux03`
- **THEN**
  1. 静态守卫先定位 `function drawGrid(` 与 `function drawTray(`（前置定位腿防假绿，K-144），确认其内层格/槽循环体不存在 `const draft` / `const tp: FillPopEnvelope` 字面量分配回流；
  2. `pnpm run bench:beads:ux03` exit 0 输出完整 Markdown 对照表（4 盘面 × 5 通道状态），且 `production/qa/beads/ux03-large-board-perf-baseline.md` 如实记录 Base Commit（优化前）vs 优化后的逐帧 `p50/p95 ms`、命令数与 `--expose-gc` 堆增量对照，数值可由同一命令复现。

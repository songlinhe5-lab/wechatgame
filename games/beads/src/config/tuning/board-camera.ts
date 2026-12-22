// [WXG-T-1372] Wave B1 拆分片：网格布局、相机与格命中（原 `config/tuning/board.ts`，由 barrel 重导出）。

import { BEAD_CELL, BEAD_GAP, BEAD_PITCH } from './board-grid.js';

import { BEAD_HIT_PAD, TOUCH_MIN } from './board-tray.js';

import { DESIGN_W, PUZZLE_BAND, TRAY_BAND } from './layout.js';

// ─────────────────────────────────────────────────────── grid layout derivation
/** Derived geometry for one level's grid, centred inside `PUZZLE_BAND`. */
export interface GridLayout {
  /** Left edge x of column 0. */
  readonly left: number;
  /** Top edge y of row 0 (row 0 is the top row; y grows upward). */
  readonly top: number;
  /** Bottom edge y of the last row. */
  readonly bottom: number;
  readonly cols: number;
  readonly rows: number;
  /** Camera-scaled cell edge (`BEAD_CELL · zoom`; = BEAD_CELL at identity). */
  readonly cell: number;
  /** Camera-scaled grid pitch (`BEAD_PITCH · zoom`; = BEAD_PITCH at identity). */
  readonly pitch: number;
  /** `colCenterX(j) = gridLeft + BEAD_CELL/2 + BEAD_PITCH * j` (§3.3). */
  colCenterX(j: number): number;
  /** `rowCenterY(i) = gridTop − BEAD_CELL/2 − BEAD_PITCH * i` (§3.3). */
  rowCenterY(i: number): number;
}

/**
 * Board-camera state (WXG-T-169 / ADR-0015 丁-3 「布局即相机」).
 *
 * Three scalars: a uniform `zoom` and a design-space `offsetX/offsetY` pan.
 * The camera is folded into `gridLayoutFor` so the grid's centres ARE the
 * on-screen geometry and hit-testing reads the very same numbers — no second
 * coordinate space, no inverse-transform channel (the ADR-0011 offset-bug class
 * stays closed). The authoritative instance is held by the gameplay layer
 * (L5: view + hit-test are read-only consumers).
 */
export interface BoardCamera {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

/** Identity camera — `gridLayoutFor(cols, rows, IDENTITY_CAMERA)` equals today's output. */
export const IDENTITY_CAMERA: BoardCamera = { zoom: 1, offsetX: 0, offsetY: 0 };

// ───────────────────────── WXG-T-169 棋盘相机 / 手势工程占位值 ─────────────────────────
// ⚠ 数值**未冻结**：最终档位与阈值属 `systems-index §3` 真源，须走 §3 变更单 + 真机 playtest
//   定值（ADR-0015 §3.4「只交能力不交数值」）。下列仅为「跑得起来 + 口径清晰」的工程占位，
//   QA 不得据本组占位数值造判据。
/** 棋盘区 tap ↔ drag 分界（设计空间 px）：按下到抬起全程 **切比雪夫位移** L∞ = max(|dx|,|dy|) < 此值判为 tap（抬起才提交）；度量形态归 GDD `input-control §2.1` v2.5（WXG-T-171 裁定）。 */
export const BOARD_TAP_MOVE_THRESHOLD = 8; // [待确认]
/**
 * 初始「含边距适配」视图四周留白（设计 px）：把棋盘缩放到正好放进 PUZZLE_BAND 且居中不贴边。
 *
 * **§3.3 v1.57（WXG-T-207-A）由工程占位转正冻结**（旧：仅住本行、带 `[待确认]`、未入 §3 表）。
 * **裁定 = 不随基尺派生**（保持绝对 24）：留边语义属「屏幕呼吸」而非「珠子尺度」；且派生几乎
 * 不买空间 —— 取 `PITCH/2 = 16` 时 `c_max = floor(720/32) = 22`（**列数不变**）、仅 `r_max`
 * 18→19（多 1 行），收益小于把占位值改写的冻结成本（正本变更单 §1.1）。
 * ⚠ 本值是 **§3.3 顶格档算式的分母项**（旧 `c_max = floor((750−2×24+2)/32) = 22`、
 * `r_max = floor((640−2×24+2)/32) = 18`）⇒ 顶格档不能建在未冻结的占位值上，这才是转正的动因。
 * ⚠ **[WXG-T-262 三续裁 v1.65] 作用域再收窄 = 仅平移夹取窗口项**：fit 档横向目标宽改
 * `TRAY_PANEL_WIDTH`（666，用户裁「对齐托盘整体宽度」）且**高度腿退役**（初屏可不完整，
 * 带外行走既有格心裁除 + 拖动可见）⇒ 本值不再进 `computeFitZoom`；旧 v1.64「仅纵向留白」
 * 口径随之作废。本值**零改动**，⛔ 不得删常量（clampCamera/控件净空等消费面另计）。
 * 真机若判「贴边」⇒ 走 §3 变更单，不在本单预登记。
 */
export const BOARD_FIT_MARGIN = 24;
/**
 * 缩放**绝对倍率**下限（§3.3 v1.59 冻结，WXG-T-217，用户 2026-09-27 拍板）。
 * 取代旧「下限 = fit」口径（`fit` 仅作初始视图，不再是下钳）。
 * 不变式：`CAMERA_ZOOM_MIN ≤ fit ≤ CAMERA_ZOOM_MAX`（**[WXG-T-262 · 用户 2026-10-06 裁「适配/初始 =
 * 整盘放大到左右留空隙」推翻旧 `fit ≤ 1`** ⇒ 小盘 fit 可 >1，顶格档仍恰为 1；最大盘 32×32
 * fit = 512/1022 ≈ 0.501，下界天然成立）。
 * 负面后果如实：小盘可缩至 0.2（22 列盘 ≈140 px 宽、四周大留白），交互合理性 `[待真机 playtest]`。
 */
export const CAMERA_ZOOM_MIN = 0.2;
/**
 * 缩放**绝对倍率**上限（§3.3 v1.59 冻结，WXG-T-217；zoom=1 ⇔ 珠绘制边长恰为静息档 26 设计 px）。
 *
 * **退役 `CAMERA_ZOOM_MAX_SPAN`**（旧口径 `fit × 2.5`，从未冻结占位 ⇒ 退役不涉翻改冻结值）。
 * 现有关卡 `fit` 全 = 1 ⇒ 实盘放大上限由 2.5 **降为 2.0**（用户知情拍板）。[WXG-T-262 注：
 * 本句前提已变 —— 适配档放大后现有关卡初始 fit 全 >1（顶格档除外），上限仍挂本值 ⇒ 初始档
 * 不会越过烘焙/LOD 已覆盖的 ×2.0 档。]
 * 烘焙侧最大档直接挂本值（`BEAD_CELL × CAMERA_ZOOM_MAX`，不再 × fit，保证只缩小不放大，
 * 正本 `proposals/bead-visual-style-spec §13`）；低倍段（0.2–0.7）画质/闪烁验证待
 * `proposals/zoom-bake-mip-validation.md`。
 */
export const CAMERA_ZOOM_MAX = 2.0;
/**
 * 低倍点击门（§3.3 v1.59 新登，**`[待真机]`**，未验前不作 QA 判据）：
 * `zoom < 本值` 时棋盘区 tap **不放珠**，改以点击处为焦点放大到 `zoom = 1`。
 * 理由 = 0.2 档珠热区仅 `GRID_HIT_SIZE × 0.2 ≈ 9` 设计 px 不可命中；
 * 行为正本 = GDD `input-control §2.1`「棋盘区 tap·低倍档」行（v2.11）。
 */
/**
 * 【WXG-T-1148 S2 作废】低倍点击门旧写死倍率（§3.3 v1.59）。
 * ⇒ 判定已换为屏幕实际格径 `ZOOM_FOCUS_GRID_PX`（下方）；本常量不再被代码消费，
 * 保留仅供 ux-spec / proposals 旧引用回查（⛔ 新代码不得依赖）。
 */
export const ZOOM_TAP_MIN = 0.7; // [已作废 · WXG-T-1148 S2]

// ───────────── 相机手感组：惯性平移 + 刹停吞 tap（WXG-T-1148 · TODO-FLOW-03 S1）─────────────
// 规格正本 = 玩法优化计划 §3.1（6 态状态机）；数值真源 = systems-index §3.3 新增行。
// 抬手速度 = 最近 4 个固定步（≈67ms @60fps，落在计划 60–80ms 采样窗）位移按线性权重
// （越新越重）求 Σw·dx / Σw·dt；单位 = **设计 px/s**（与本文件其余尺子同基准）。
/** 抬手速度模长 ≥ 本值才进 Gliding 滑行（低于 = 直接 Idle，⛔ 无自造微动）。 */
export const CAMERA_FLICK_V_MIN = 80; // [待真机]
/** 滑行每秒速度保留率（指数衰减 `v *= KEEP^dt`；0.12 ⇒ ≈半衰期 330ms）。 */
export const CAMERA_GLIDE_KEEP = 0.12; // [待真机]
/** 滑行速度衰减到本值以下 ⇒ 收敛回 Idle（零残留，防无限微滚）。 */
export const CAMERA_GLIDE_V_STOP = 12; // [待真机]
/** 计划 §3.1 冻结：滑行中按下速度 > 本值 ⇒ BrakeSwallow（立即清零速度 + 吞 tap）。 */
export const CAMERA_BRAKE_V = 120;

// ────── 低倍智能门 + 聚焦动画（WXG-T-1148 · TODO-FLOW-03 S2）──────
// 规格正本 = 玩法优化计划 §3.1（低倍自适应聚焦）；数值真源 = systems-index §3.3 相机手感组 S2 行。
/** 屏幕实际格径（`gridLayoutFor().pitch` = `BEAD_PITCH × zoom`，设计 px）< 本值 ⇒ 低倍，触发聚焦。 */
export const ZOOM_FOCUS_GRID_PX = 22; // [待真机]
/** 触发聚焦时的目标绝对倍率（旧硬切 1.0 抬为平滑至本值，居中点击格）。 */
export const ZOOM_FOCUS_TARGET = 1.15; // [待真机]
/** 聚焦动画时长（ms，ease-out 逐帧插值）。 */
export const ZOOM_FOCUS_MS = 220;
/** 智能放行阈值：被点格属 ≥ 本值 8 向连通同色匹配空格 ⇒ 不中断、照常落子。 */
export const ZOOM_FOCUS_RELEASE_CELLS = 4;

// ────── 全景/返回记忆胶囊 + 屏外方向箭头（WXG-T-1148 · TODO-FLOW-03 S3）──────
// 规格正本 = 玩法优化计划 §3.1；数值真源 = systems-index §3.3 全景导航组。
/** 当前倍率高于 fit 本值 ⇒ 显示「全景」胶囊（滞回上限）。 */
export const PANORAMA_SHOW_DELTA = 0.1;
/** 全景胶囊视觉尺寸（设计 px）。 */
export const PANORAMA_W = 72;
export const PANORAMA_H = 48;
/** 胶囊距设计右缘。 */
export const PANORAMA_RIGHT = 20;
/** 胶囊距托盘带上沿。 */
export const PANORAMA_TRAY_GAP = 16;
/** 进入全景动画时长（ms）。 */
export const PANORAMA_MS = 220;
/** 全景返回记忆存活时长（ms）。 */
export const PANORAMA_RETURN_MS = 4000;
/** 屏外箭头中心距视口四边内缩量（设计 px）。 */
export const OFFSCREEN_ARROW_INSET = 28;
/** 点击箭头后居中目标动画时长（ms）。 */
export const OFFSCREEN_TARGET_MS = 240;
/** 无选中色时，仅在本值以内的错位珠才启用终局箭头。 */
export const OFFSCREEN_ENDGAME_MAX_MISPLACED = 5;
/** 全景胶囊固定几何（视觉与命中同源）。 */
export const PANORAMA_RECT = {
  x: DESIGN_W - PANORAMA_RIGHT - PANORAMA_W,
  y: TRAY_BAND.yMax + PANORAMA_TRAY_GAP,
  w: PANORAMA_W,
  h: PANORAMA_H,
} as const;

// ───────────── 免费「寻珠指路」左胶囊（WXG-T-1206 · beads-flow-hint-ui §3.1）─────────────
// 表现层布局常量（K-052 判例）：不入 systems-index §3。
/**
 * 免费「寻珠指路」胶囊视觉矩形（**与右侧 `PANORAMA_RECT` 严格左右对称**：
 * 左缘 = `PANORAMA_RIGHT` 20、右缘 = 92；y/h 同全景）。
 */
export const LOCATE_HINT_RECT = {
  x: PANORAMA_RIGHT, // 20
  y: TRAY_BAND.yMax + PANORAMA_TRAY_GAP, // 466
  w: PANORAMA_W, // 72
  h: PANORAMA_H, // 48
} as const;

/**
 * 寻珠指路合规热区（`TOUCH_MIN = 88`；底缘贴 `TRAY_BAND.yMax` = 450 不抢托盘，
 * 顶缘 538 < `PUZZLE_BAND.yMin` = 560）。视觉胶囊 72×48 在热区内同心居中。
 */
export const LOCATE_HINT_HIT_RECT = {
  x: Math.max(0, LOCATE_HINT_RECT.x - (TOUCH_MIN - LOCATE_HINT_RECT.w) / 2), // 12
  y: TRAY_BAND.yMax, // 450
  w: TOUCH_MIN, // 88
  h: TOUCH_MIN, // 88
} as const;

// ───────────── 棋盘缩放控件（盘面下方净空带 · 与上方相机组同口径）─────────────
// ⚠ `ZOOM_CTRL_HOT` 等几何为工程参；净空公式随 §3.3 v1.59 换源（旧 × SPAN）。
/**
 * `[WXG-T-462]` 控件条**整条隐藏**（用户 2026-10-27 裁定「这块面板隐藏不展示」）：
 * 绘制（`drawZoomControls`）与命中（`BoardCameraController.zoomHit`）同源早退 ⇒
 * 不产生「隐形热区吃点击」；缩放能力不受影响（盘面**双指捏合**链路不动，
 * `setZoomForDebug` 调试腿保留）。恢复展示 = 改回 `true`，几何常量零改动。
 */
export const ZOOM_CONTROLS_VISIBLE = false;
/** 控件条各元素热区边长（= `TOUCH_MIN`，`accessibility C1`「视觉不变、热区扩大」）。 */
export const ZOOM_CTRL_HOT = TOUCH_MIN;
/** 控件条距 `PUZZLE_BAND` 左缘的内边距（设计 px）。 */
export const ZOOM_CTRL_PAD = 12;
/** slider 轨道热区宽（视觉轨道在热区内缩绘制）。 */
export const ZOOM_SLIDER_HOT_W = 240;
/**
 * 控件条与盘带下沿的**让位量**：放大到最大档时，最底行格的命中框会向下外溢
 * `BEAD_HIT_PAD × zoom`（热区不随 `BEAD_CELL` 缩 ⇒ 只随 zoom 缩）= 8 × 2.0 = **16**。
 * §3.3 v1.59：公式换源 `BEAD_HIT_PAD × CAMERA_ZOOM_MAX`（旧 × SPAN = 20）⇒ 控件条整体上移 4px，
 * §3.1 盘带可行区间下界 552→548，现值 560 仍在区间内（两带值不动）。
 * 控件条上界 = `PUZZLE_BAND.yMin − 本值` ⇒ 与盘面热区**相切不重叠**（珠子本体永不越带沿）。
 */
export const ZOOM_CTRL_BOARD_CLEARANCE = BEAD_HIT_PAD * CAMERA_ZOOM_MAX; // 16

/** 缩放控件几何（渲染 `view-model` 与命中 `beads-game` **单一真源**，`gridLayoutFor` 判例）。 */
export interface ZoomControlLayout {
  readonly reset: { x: number; y: number; w: number; h: number };
  readonly fit: { x: number; y: number; w: number; h: number };
  readonly track: { x: number; y: number; w: number; h: number };
}

/**
 * 缩放控件条：[1:1][适配][slider]，各热区 88×88，**落在盘面以外的底部净空带**
 * （§3.3 v1.59 换源后现 y∈[456,544]；旧 × SPAN 口径为 [452,540]）。
 * 上沿 = `PUZZLE_BAND.yMin − ZOOM_CTRL_BOARD_CLEARANCE`（与放大态盘热区相切）⇒ 没有一颗珠子的
 * 点击被吃掉；下沿 = 456，距托盘 row0 槽热区顶 444 有 **12px** 富余（`[待真机]`）⇒ 也不抢托盘。
 * 零遮叠 = 本函数存在的意义；不变量钉在 `tests/tuning.test.ts`（符号式，不写快照数）。
 * 事件语义：轨道按下/拖动 → 线性映射 zoom（绝对档 [CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]）；
 * `reset` → 恒等相机（1.0×）；`fit` → `fitCamera`。
 */
export function zoomControlLayout(): ZoomControlLayout {
  const y = PUZZLE_BAND.yMin - ZOOM_CTRL_BOARD_CLEARANCE - ZOOM_CTRL_HOT;
  return {
    reset: { x: ZOOM_CTRL_PAD, y, w: ZOOM_CTRL_HOT, h: ZOOM_CTRL_HOT },
    fit: { x: ZOOM_CTRL_PAD + ZOOM_CTRL_HOT, y, w: ZOOM_CTRL_HOT, h: ZOOM_CTRL_HOT },
    track: {
      x: ZOOM_CTRL_PAD + ZOOM_CTRL_HOT * 2 + 8,
      y,
      w: ZOOM_SLIDER_HOT_W,
      h: ZOOM_CTRL_HOT,
    },
  };
}

/**
 * Derive the band-centred grid geometry for a `cols × rows` pattern, optionally
 * transformed by a board camera (WXG-T-169 / ADR-0015 丁-3).
 *
 * **本函数零逻辑改动**（§3.3 v1.57）：它已经全量由 `BEAD_PITCH / BEAD_CELL / BEAD_GAP`
 * 派生 ⇒ 换基尺 = 自动等比缩。动的只是下面的注释快照（旧文是 52 基取证，K-053）。
 *
 * Horizontal: centred in 750. Vertical: centred in `PUZZLE_BAND`（现高 560；旧 640，
 * 下沿 480→560 为缩放控件条让高，见 §3.1 行注）。
 * 约束**全部符号化、不写快照数**（§3.3 v1.57 新行）：
 *  `gridLeft ≥ BEAD_CELL/2`（边缘珠外溢不越屏）、`gridTop ≤ PUZZLE_BAND.yMax`、
 *  `gridBottom ≥ PUZZLE_BAND.yMin`、`natH ≤ 带高 − BEAD_CELL`。
 * 旧文「left ≥ 30 容纳到 13 列：(750−674)/2 = 38」与「12 行：1111/489」均为 52 基快照，
 * 随本次改注作废（32 基下 13 列 = `(750−414)/2 = 168`）。
 *
 * **顶格档（`fit = 1` 的最大盘，由 `BOARD_FIT_MARGIN` 而非本函数决定）**：
 *  `c_max = floor((750 − 2×24 + 2)/32) = 22`、`r_max = floor((560 − 2×24 + 2)/32) = 16`
 *  ⇒ 历史：13×11（52 基）→ 22×18（§3.3 v1.57）→ **22×16（盘带下沿抬至 560）**。
 *  守卫断言见 `tests/board-camera.test.ts`「顶格档」例（公式腿 + 字面快照腿双钉）。
 *
 * With `camera` omitted (or identity zoom=1 / offset=0) the produced numbers are
 * **bit-identical** to the pre-zoom version — the level layout, snapshot and
 * every existing assertion must not drift at the identity step (regression anchor).
 * ⚠ 本句只保证**公式同构**，不保证**快照同值**（常量换尺 ⇒ 坐标逐条重 bless）。
 */
export function gridLayoutFor(cols: number, rows: number, camera?: BoardCamera): GridLayout {
  const z = camera ? camera.zoom : 1;
  const ox = camera ? camera.offsetX : 0;
  const oy = camera ? camera.offsetY : 0;
  const pitch = BEAD_PITCH * z;
  const cell = BEAD_CELL * z;
  const width = cols * pitch - BEAD_GAP * z;
  const height = rows * pitch - BEAD_GAP * z;
  const left = (DESIGN_W - width) / 2 + ox;
  const bandMidY = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
  const top = bandMidY + height / 2 + oy;
  const bottom = top - height;
  return {
    left,
    top,
    bottom,
    cols,
    rows,
    cell,
    pitch,
    colCenterX: (j: number) => left + cell / 2 + pitch * j,
    rowCenterY: (i: number) => top - cell / 2 - pitch * i,
  };
}

/**
 * Grid cell hit test — the single source shared by gameplay (`beads-game::_hitGridCell`)
 * and the layout⇄hit regression test so the two can never drift (WXG-T-169 / ADR-0015).
 *
 * `[WXG-T-1067]` **口径 = 格子范围（无缝网格），不再用「以格心为圆心的圆 + 取最近」**：
 * 用户 2026-11-25 令「以格子范围为点击判定区域」。旧实现的两个缺陷叠加后把边界条带让给邻格：
 *  ① 圆心取 `colCenterX/rowCenterY`（= 珠子中心 `cell/2`），比格子几何中心 `pitch/2` **偏半条缝**
 *     （`BEAD_GAP/2`）；
 *  ② 半径 `GRID_HIT_SIZE·z/2`（46z/2 = 23z）**远大于格子半宽** `pitch·z/2`（16z）⇒ 相邻热区重叠
 *     `2×PAD − GAP` = 14z，边界归属完全由「谁更近」决定。
 * 真机 harness 实测（13×12 格 × 9 采样 = 1404 点）：**51.92% 的格子内采样被判给右/下邻格**
 * （每格右缘、下缘各约 1.2px 让渡；`miss` 仅 0.07%）⇒ 玩家体感「点这颗消那颗 / 有地方点不到」。
 *
 * 现在的判据：点落在哪一格的 `pitch×pitch` 网格里就归哪一格 ⇒ 每点归属**唯一**、O(1)（旧为
 * O(rows×cols) 双重扫描）。盘外 `BEAD_HIT_PAD`（= `(GRID_HIT_SIZE − BEAD_CELL)/2` = 8）内仍归
 * 最近边缘格，保留「边缘珠也好点」的容错；再往外 `null`（盘外空白点击不消费）。
 */
export function hitGridCell(
  layout: GridLayout,
  zoom: number,
  x: number,
  y: number,
): { row: number; col: number } | null {
  const pad = BEAD_HIT_PAD * zoom;
  let col = Math.floor((x - layout.left) / layout.pitch);
  let row = Math.floor((layout.top - y) / layout.pitch);
  if (col < 0) {
    if (x < layout.left - pad) return null;
    col = 0;
  } else if (col >= layout.cols) {
    if (x > layout.left + layout.pitch * layout.cols + pad) return null;
    col = layout.cols - 1;
  }
  if (row < 0) {
    if (y > layout.top + pad) return null;
    row = 0;
  } else if (row >= layout.rows) {
    if (y < layout.top - layout.pitch * layout.rows - pad) return null;
    row = layout.rows - 1;
  }
  return { row, col };
}

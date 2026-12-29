/**
 * Board camera + gesture resolution (WXG-T-169 / ADR-0015 甲′ 的「手势解算留游戏侧」).
 *
 * Pure functions over a `BoardCamera` (three scalars) and a reusable `Gesture`
 * memory object — no `cc` / `wx` / DOM (L2/L3), no allocation on the hot path
 * (callers hold one camera + one gesture instance and mutate them in place).
 *
 * Why here and not in the framework: ADR-0013 — "the framework knows structure,
 * not gameplay". The framework only exposes a second pointer slot
 * (`InputSnapshot.isDown2/x2/y2`); interpreting two fingers as a pinch, or a
 * one-finger move as a pan, is beads gameplay and lives in this layer. The camera
 * it produces is folded into `gridLayoutFor`, so render and hit-test stay in
 * lock-step (丁-3 「布局即相机」).
 *
 * View model (真机三反馈修正 WXG-T-169 · §3.3 v1.59 绝对倍率化 WXG-T-217):
 *  - 初始 = 「宽度钉到托盘」：横向铺到**托盘整体宽度**（`TRAY_PANEL_WIDTH`，面板外框 666，
 *    左右缘与托盘对齐）、带内居中。**[WXG-T-262 三续裁 v1.65]** 高度腿退役（用户裁「还是不够宽，
 *    宽度对齐托盘整体宽度」）⇒ 长盘初屏**上下不完整**，带外行可见性/拖动见下方「平移夹取」
 *    与 `view-model` 离屏剔除（[五续裁 v1.67]：显示不限带内，手势区仍限带内）
 *    `[待真机]`。**[WXG-T-262] 小盘同样放大**（上钳 `CAMERA_ZOOM_MAX`）⇒ fit 允许 >1，
 *    钳在绝对档 [CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX] 内。
 *  - 缩放有界（绝对倍率）：`zoom ∈ [CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]` = [0.2, 2.0]；
 *    `fit` 仅作初始视图，不再是下钳（旧 `fit × CAMERA_ZOOM_MAX_SPAN` 口径已退役）。
 *  - 平移有界：[WXG-T-262 六续裁 v1.68] 双条件同时满足才夹（拖动边触操作界 **且** 背向边
 *    过操作心）；[七续裁 v1.69] Y 操作边界 = 「菜单下 ~ 托盘上」（非盘带沿），上下限不对称；
 *    X 仍整幅对称。至少半盘恒在操作区内 ⇒ 不丢盘）
 */
import { CAMERA_ZOOM_MAX, CAMERA_ZOOM_MIN, gridLayoutFor, hitGridCell, IDENTITY_CAMERA, type BoardCamera } from '../config/tuning/board-camera.js';
import { BEAD_GAP, BEAD_PITCH } from '../config/tuning/board-grid.js';
import { TRAY_PANEL_WIDTH, trayTopY } from '../config/tuning/board-tray.js';
import { DESIGN_H, DESIGN_W, hudProgressBarBottomY, liveDesignHeight, liveTrayTopVal, liveVisibleXMaxVal, liveVisibleXMinVal, PUZZLE_BAND, setLiveTrayTop } from '../config/tuning/layout.js';


/**
 * 拖动/缩放的**可见窗口**（设计 px）：横向 = 屏宽整幅；纵向 = 屏高整幅
 * （`liveDesignHeight()`，逐机实际设计高，基准档 1334）。
 * `[WXG-T-1105 · 用户 2026-11-27 令]` 纵向由 `PUZZLE_BAND`（560 高）换成**整屏**：
 * 「上下拖动和缩放的边界在屏幕的顶部和底部」——与左右同尺，仍在屏幕边各留 4 格。
 */
const WINDOW_W = DESIGN_W;
/** 盘面布局锚心（`gridLayoutFor` 的落点，⛔ 与 `PUZZLE_BAND` 同源，不得另起一份算式）。 */
const BAND_MID_Y = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;

/**
 * 纵向**操作边界**史（现口径见 {@link clampCamera}）：`[WXG-T-262 七续裁 v1.69]` 曾把窗口定为
 * 「菜单下 ~ 托盘上」（716 高）；`[WXG-T-1090]` 换成「盘面任一侧至少 4 格可见」并沿用盘带作窗口；
 * `[WXG-T-1105]` 再把窗口换成**整屏高**（用户令「上下拖动和缩放的边界在屏幕的顶部和底部」）。
 */

/**
 * The slice of `InputSnapshot` this module reads. Duck-typed so the module does
 * not import framework internals; the real snapshot satisfies it structurally.
 */
export interface PinchInput {
  isDown: boolean;
  isDown2: boolean;
  /** owner (first finger) screen px */
  x: number;
  y: number;
  /** second finger screen px */
  x2: number;
  y2: number;
}

/** Per-gesture memory; the caller owns one instance and reuses it every frame. */
export interface Gesture {
  /** two-finger distance at the moment the second finger landed (0 = not pinching) */
  pinchDist0: number;
  /** camera zoom captured at that anchor */
  zoom0: number;
  /**
   * `[WXG-T-1148 · TODO-FLOW-03 S1]` 焦点捏合（计划 §3.1「双指缩放严格按两指设计中点做
   * 焦点补偿」）：true = 调用方每帧喂了设计中点，缩放绕**上一帧中点**保位 + 中点位移跟拖；
   * false = 旧盘心锚口径（调用方未给中点 ⇒ 既有测试/链路零行为变化）。
   */
  focused: boolean;
  /** 上一帧双指中点（设计坐标，仅 focused 时消费）。 */
  midX: number;
  midY: number;
}

export function createGesture(): Gesture {
  return { pinchDist0: 0, zoom0: IDENTITY_CAMERA.zoom, focused: false, midX: 0, midY: 0 };
}

export function resetGesture(g: Gesture): void {
  g.pinchDist0 = 0;
  g.zoom0 = IDENTITY_CAMERA.zoom;
  g.focused = false;
  g.midX = 0;
  g.midY = 0;
}

function clamp(v: number, lo: number, hi: number): number {
  const r = v < lo ? lo : v > hi ? hi : v;
  // 归一 -0：offset 下界为 -maxOffX，maxOffX=0 时会交出 -0 → 渗进快照/JSON 与断言。
  return r === 0 ? 0 : r;
}

/** Zoomed board pixel size in design space (uniform scale, gap scales too). */
function boardPx(cols: number, rows: number, zoom: number): { w: number; h: number } {
  return {
    w: (cols * BEAD_PITCH - BEAD_GAP) * zoom,
    h: (rows * BEAD_PITCH - BEAD_GAP) * zoom,
  };
}

/**
 * Zoom that fits a `cols × rows` board. **[WXG-T-262 裁定]** 小盘也放大（初始视图 = 「适配」档），
 * 上钳 `CAMERA_ZOOM_MAX` ⇒ 不变式 `MIN ≤ fit ≤ MAX`（下界天然成立：最宽 32 列 fit = 666/1022 ≈ 0.65
 * > MIN 0.2，不设死码下钳）。
 * **[WXG-T-262 三续裁 v1.65（用户裁「（适配）放大效果还是不够宽，宽度需要对齐托盘整体宽度」）]**：
 * 横向目标宽 = `TRAY_PANEL_WIDTH`（666 面板外宽，非槽行宽 642、非 `DESIGN_W − 2×24` = 702），
 * 盘面居中 ⇒ 左右缘与托盘面板外框对齐；**高度腿退役**（旧 `fitH` 的 `min` 项删除）⇒ 高盘初屏
 * 上下溢出盘带。[五续裁 v1.67 订正] 溢出行**照画**（带内剔除退役，`view-model` 离屏剔除
 * 兜性能）；拖动可见性见 `clampCamera`；带外屏位仍属 HUD/托盘路由区，手势不可点中盘面。
 * 代价（如实）：顶格档「行数域」消失（fit 不再看 rows），长盘「开局完整可见」不变式退役 `[待真机]`。
 * **[WXG-T-1056 · 用户 2026-11-25 真机裁「初始盘面偏小，缩放比例不对」]**：可选第三参 `contentCols`
 * = **内容列跨度**（非空/非 void 格的列轴包围盒，口径同选关格缩略 T-1055 / 详情 T-1052 的墨界）：
 * 给定后横向目标改钉**墨界宽** ⇒ 带空边大盘（如 L9 曼陀罗名义 30 列、墨 24 列）初始不再被
 * 名义阵摊薄（fit 666/958≈0.70 → 666/766≈0.87）。缺省 / ≤0 ⇒ 名义列（逐字节旧口径）；
 * 墨界 = 名义列的盘（现池其余关）换算不变。平移夹取 / 命中仍按名义阵（⛔ 玩法域不改）。
 */
/** 盘面外剪影描边 + 砖片微溢在 1:1 下的单边外扩量（`OUTLINE_BASE_WIDTH 4 + TILE_BLEED 1`，随 zoom 线性缩放）。 */
export const BOARD_FIT_OUTLINE_PAD = 5;

/** 复位实时托盘顶缘覆盖（换关/重开装配时调用，回落默认 2 行托盘顶缘 402）。 */
export function resetFitTrayTop(): void {
  setLiveTrayTop(0);
}

/** 当前全景适配走廊下界：优先取实时托盘视觉顶缘（如 48 槽 4 行 = 450），缺省回落默认 2 行托盘顶缘 402。 */
export function fitTrayTopY(): number {
  const live = liveTrayTopVal();
  return live > 0 ? live : trayTopY(2);
}

function fitCorridorMidY(): number {
  if (liveDesignHeight() > DESIGN_H) {
    return Math.round((fitTrayTopY() + hudProgressBarBottomY()) / 2);
  }
  return BAND_MID_Y;
}

function fitCorridorAvailH(): number {
  const clearBottom = fitTrayTopY();
  const clearTop = hudProgressBarBottomY();
  if (liveDesignHeight() > DESIGN_H) {
    return Math.max(320, clearTop - clearBottom);
  }
  return Math.max(320, 2 * Math.min(BAND_MID_Y - clearBottom, clearTop - BAND_MID_Y));
}

export function computeFitZoom(
  cols: number,
  rows: number,
  contentCols?: number,
  contentRows?: number,
): number {
  const spanC = contentCols !== undefined && contentCols > 0 && contentCols < cols ? contentCols : cols;
  const spanR = contentRows !== undefined && contentRows > 0 && contentRows < rows ? contentRows : rows;
  const natW = spanC * BEAD_PITCH - BEAD_GAP;
  const rim = 2 * BOARD_FIT_OUTLINE_PAD;
  const fitW = Math.min(TRAY_PANEL_WIDTH / natW, (DESIGN_W + BEAD_GAP) / ((spanC + 2) * BEAD_PITCH + rim));
  const fitH = (fitCorridorAvailH() + BEAD_GAP) / ((spanR + 2) * BEAD_PITCH + rim);
  return Math.min(CAMERA_ZOOM_MAX, fitW, fitH);
}

/** 计算适配居中 X 偏移（有墨界时将墨界中心对齐屏中；归零 `-0`）。 */
export function computeFitOffsetX(cols: number, zoom: number, bounds?: BoardContentBounds): number {
  if (!bounds) return 0;
  const ox = ((cols - 1) * 0.5 - (bounds.contentMinCol + bounds.contentMaxCol) * 0.5) * BEAD_PITCH * zoom;
  return ox === 0 ? 0 : ox;
}

/** 计算适配居中 Y 偏移（高屏对齐进度条↔托盘走廊中点，1334 对称盘恒为 0；归零 `-0`）。 */
export function computeFitOffsetY(rows: number, zoom: number, bounds?: BoardContentBounds): number {
  const baseY = fitCorridorMidY() - BAND_MID_Y;
  const inkY = bounds
    ? ((bounds.contentMinRow + bounds.contentMaxRow) * 0.5 - (rows - 1) * 0.5) * BEAD_PITCH * zoom
    : 0;
  const oy = baseY + inkY;
  return oy === 0 ? 0 : oy;
}

/** Reset a camera to identity in place (tests / neutral baseline). */
export function resetCamera(cam: BoardCamera): void {
  cam.zoom = IDENTITY_CAMERA.zoom;
  cam.offsetX = IDENTITY_CAMERA.offsetX;
  cam.offsetY = IDENTITY_CAMERA.offsetY;
}

/** Set a camera to the fitting, centred initial view for a board (开局 / 换关 / 重试 / 冲刺换 stage)。 */
export function fitCamera(
  cam: BoardCamera,
  cols: number,
  rows: number,
  contentCols?: number,
  contentRows?: number,
  bounds?: BoardContentBounds,
): void {
  cam.zoom = computeFitZoom(cols, rows, contentCols, contentRows);
  cam.offsetX = computeFitOffsetX(cols, cam.zoom, bounds);
  cam.offsetY = computeFitOffsetY(rows, cam.zoom, bounds);
}

/**
 * Fold a two-finger pinch into `cam`. Returns `true` while two fingers are down
 * (caller should recompute the layout); `false` when a single finger is down.
 * Zoom is bounded to the absolute range `[CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]`
 * (§3.3 v1.59; board-independent — `fit` no longer clamps).
 * `[WXG-T-1100]` 缩放后必须复用 `clampCamera` 的 4 格可见边界：否则 offset
 * 留在旧档，缩到低倍时盘面被推出视口（拖动/残差/按钮三路都已夹，唯独本路曾漏）。
 *
 * The ratio is `current / anchor two-finger distance`, so the gesture is
 * scale-relative and never jumps when the second finger lands.
 *
 * `[WXG-T-1148 · TODO-FLOW-03 S1]` 给定双指**设计坐标中点**（调用方经 viewport 换算）即切
 * 焦点锚：offset = r·(o + Δ) + (1−r)·K，r = 本帧新 zoom / 上一帧实际 zoom，Δ = 中点帧间位移
 * （双指平移跟手），K = 中点−锚心（`gridLayoutFor` 的缩放锚 = 带心，⛔ 不另推屏幕式，K-085）。
 * 逐帧基线自洽（含上钳/夹取后的实际 zoom），退锚即旧盘心口径。夹取越界时焦点不严格保位
 * ——`clampCamera` 4 格护栏优先（同 `zoomAtPoint` 既有裁定）。
 */
export function applyPinch(
  snap: PinchInput,
  cam: BoardCamera,
  g: Gesture,
  cols: number,
  rows: number,
  midDesignX?: number,
  midDesignY?: number,
): boolean {
  if (!snap.isDown2) {
    // Second finger up (or never down): drop the pinch anchor. The remaining
    // owner finger must NOT be re-read as a pinch (owner non-migration,
    // ADR-0015 §3.2-3); single-finger drag is handled by the caller via applyPan.
    if (g.pinchDist0 !== 0) resetGesture(g);
    return false;
  }
  const dist = Math.hypot(snap.x - snap.x2, snap.y - snap.y2);
  if (g.pinchDist0 === 0) {
    g.pinchDist0 = dist; // just became two-finger — anchor baseline + zoom
    g.zoom0 = cam.zoom;
    g.focused = midDesignX !== undefined && midDesignY !== undefined;
    if (g.focused) {
      g.midX = midDesignX as number;
      g.midY = midDesignY as number;
    }
    return true;
  }
  if (dist > 0) {
    const zNew = clamp((g.zoom0 * dist) / g.pinchDist0, CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX);
    if (g.focused && midDesignX !== undefined && midDesignY !== undefined && cam.zoom > 0) {
      // 先跟中点平移，再绕中点缩放（上一帧基线 ⇒ 不跳）。
      const ox = cam.offsetX + (midDesignX - g.midX);
      const oy = cam.offsetY + (midDesignY - g.midY);
      const r = zNew / cam.zoom;
      cam.offsetX = r * ox + (1 - r) * (midDesignX - DESIGN_W / 2);
      cam.offsetY = r * oy + (1 - r) * (midDesignY - BAND_MID_Y);
      g.midX = midDesignX;
      g.midY = midDesignY;
    }
    cam.zoom = zNew;
    clampCamera(cam, cols, rows);
  }
  return true;
}

/**
 * Fold a single-finger pan into `cam` by a **design-space** delta (+x right,
 * +y up — the same axes `gridLayoutFor` offsets use). The caller converts the
 * owner's screen `dx/dy` to design units via the viewport scale (and flips y),
 * so the board tracks the finger 1:1. Offsets are clamped to the board extents.
 */
export function applyPan(
  ddxDesign: number,
  ddyDesign: number,
  cam: BoardCamera,
  cols: number,
  rows: number,
): void {
  cam.offsetX += ddxDesign;
  cam.offsetY += ddyDesign;
  clampCamera(cam, cols, rows);
}

/**
 * Clamp zoom (to the absolute `[CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]`, §3.3 v1.59) and pan.
 * **[WXG-T-262 六续裁 v1.68（用户裁「必须同时满足滑动方向边界到达最大操作边界并且
 * 滑动反方向边界超过中心点才会被限制这个方向滑动，否则可以滑动这个方向」）]**
 * 单轴夹取 = 两条件 AND：① 拖动方向盘缘 ≥ 操作边界（视口边）；② 背向盘缘 ≥ 视口
 * 中线 ⇒ 上限 `maxOff = max(盘, 视口 − 盘)/2`：盘越视口时退化为 v1.66/67 的 `盘/2`
 * （盘缘至中线，数值不变）；窄盘（盘 < 视口一半）改为可拖至**拖动方向盘缘顶格操作边界**
 * （旧 `盘/2` 对窄盘偏严）。链：v1.66 越界轴 `盘/2` → v1.67 两轴统一 → 本批双条件式。
 * 护栏不变：不丢盘（大盘至少半盘在操作区内，窄盘全盘在内）。
 * **[七续裁 v1.69]** 纵向窗口换尺：操作边界 = 「菜单下 ~ 托盘上」（`OP_Y_LO/HI`，716 高），
 * 不再用 `PUZZLE_BAND` 的 560；新操作心相对带心偏 −8 ⇒ Y 轴上下限**不对称**（如实）。
 */
/** 非 void 真实珠面内容包围盒（含端点下标，由 `BeadGrid` 构造期一次计算）。 */
export interface BoardContentBounds {
  readonly contentMinRow: number;
  readonly contentMaxRow: number;
  readonly contentMinCol: number;
  readonly contentMaxCol: number;
}

/**
 * `[WXG-T-1090/1446]` 拖动/缩放边界至少要露出的真实珠面行/列数（无论缩小放大，上下左右至少 2 行/列可见）。
 */
export const MIN_VISIBLE_CELLS = 2;

export function clampCamera(
  cam: BoardCamera,
  cols: number,
  rows: number,
  bounds?: BoardContentBounds,
): void {
  cam.zoom = clamp(cam.zoom, CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX);
  const pitch = BEAD_PITCH * cam.zoom;
  const b = boardPx(cols, rows, cam.zoom);
  const minR = bounds && Number.isFinite(bounds.contentMinRow) ? bounds.contentMinRow : 0;
  const maxR = bounds && Number.isFinite(bounds.contentMaxRow) ? bounds.contentMaxRow : Math.max(0, rows - 1);
  const minC = bounds && Number.isFinite(bounds.contentMinCol) ? bounds.contentMinCol : 0;
  const maxC = bounds && Number.isFinite(bounds.contentMaxCol) ? bounds.contentMaxCol : Math.max(0, cols - 1);
  const contentCols = Math.max(1, maxC - minC + 1);
  const contentRows = Math.max(1, maxR - minR + 1);
  const minVisX = Math.min(MIN_VISIBLE_CELLS, contentCols) * pitch;
  const minVisY = Math.min(MIN_VISIBLE_CELLS, contentRows) * pitch;
  // X：真实珠面左/右可见宽度各 ≥ minVisX（视口 = 全宽 `WINDOW_W`）。
  const visXMin = liveVisibleXMinVal();
  const visXMax = liveVisibleXMaxVal();
  let minOffX = visXMin + minVisX - WINDOW_W / 2 + b.w / 2 - (maxC + 1) * pitch;
  let maxOffX = visXMax - minVisX - WINDOW_W / 2 + b.w / 2 - minC * pitch;
  if (minOffX > maxOffX) { const mid = (minOffX + maxOffX) / 2; minOffX = mid; maxOffX = mid; }
  // Y：`[WXG-T-1105/1446]` 视口 = 整屏高（0..screenH），真实珠面上/下可见高度各 ≥ minVisY。
  const screenH = liveDesignHeight();
  let minOffY = minVisY - BAND_MID_Y - b.h / 2 + minR * pitch;
  let maxOffY = screenH - minVisY - BAND_MID_Y - b.h / 2 + (maxR + 1) * pitch;
  if (minOffY > maxOffY) { const mid = (minOffY + maxOffY) / 2; minOffY = mid; maxOffY = mid; }
  cam.offsetX = clamp(cam.offsetX, minOffX, maxOffX);
  cam.offsetY = clamp(cam.offsetY, minOffY, maxOffY);
}

/** slider 归一位置 t∈[0,1] → zoom：绝对档 `[CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]` 线性插值（§3.3 v1.59，与 fit 无关）。 */
export function zoomFromSliderT(t: number): number {
  return CAMERA_ZOOM_MIN + clamp(t, 0, 1) * (CAMERA_ZOOM_MAX - CAMERA_ZOOM_MIN);
}

/** zoom → slider 归一位置 t∈[0,1]（`zoomFromSliderT` 的逆；knob 定位用）。 */
export function sliderTFromZoom(zoom: number): number {
  const span = CAMERA_ZOOM_MAX - CAMERA_ZOOM_MIN;
  return span > 0 ? clamp((zoom - CAMERA_ZOOM_MIN) / span, 0, 1) : 0;
}

/**
 * 低倍点击档（§3.3 v1.59 `ZOOM_TAP_MIN`，行为正本 `input-control §2.1`）：
 * 以设计空间点 (x, y) 为焦点把 zoom 设为 `target`（该点屏幕位置尽量不变），平移保持夹取口径。
 * 实现＝直接拿 `gridLayoutFor`（渲染/命中唯一真源）算新档零偏移下的目标格屏幕位，再解
 * `offset = 焦点屏幕位 − 新档零偏移屏幕位`：不另发明屏幕式（历版手推均因与真源微差而错），
 * 也保证焦点格由 `hitGridCell` 在同一真源下选出。冷路径（一次点击一次），热路径禁 alloc 不适用。
 * 补偿越出新档平移悬挑时 clampCamera 锁边，被点格不严格跟手——既有口径优先（测试钉两分支）。
 */
export function zoomAtPoint(
  cam: BoardCamera,
  x: number,
  y: number,
  target: number,
  cols: number,
  rows: number,
): void {
  const z0 = cam.zoom;
  if (z0 <= 0) return;
  const z1 = clamp(target, CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX);
  const cell = hitGridCell(gridLayoutFor(cols, rows, cam), z0, x, y);
  const j = cell ? cell.col : Math.floor(cols / 2);
  const i = cell ? cell.row : Math.floor(rows / 2);
  const fresh = gridLayoutFor(cols, rows, { zoom: z1, offsetX: 0, offsetY: 0 });
  cam.zoom = z1;
  cam.offsetX = x - fresh.colCenterX(j);
  cam.offsetY = y - fresh.rowCenterY(i);
  clampCamera(cam, cols, rows);
}

/** 直接设定 zoom（slider / 按钮路径），夹取到合法域并按新尺寸夹平移。 */
export function setCameraZoom(
  cam: BoardCamera,
  zoom: number,
  cols: number,
  rows: number,
): void {
  cam.zoom = zoom;
  clampCamera(cam, cols, rows);
}

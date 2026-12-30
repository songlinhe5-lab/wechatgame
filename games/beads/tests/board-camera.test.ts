/**
 * WXG-T-169 / ADR-0015 甲′ 相机模型判据（`board-camera.ts`）——直接对应真机三反馈：
 *   ① 缩放绝对倍率有界 [CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]（§3.3 v1.59；旧 [fit, fit×SPAN] 退役）；
 *   ② 平移：[WXG-T-262 六续裁 v1.68] 双条件同时满足才夹（拖动边触操作界 **且** 背向边过
 *      操作心）；[七续裁 v1.69] Y 操作边界 = 「菜单下 ~ 托盘上」（非盘带沿，上下限不对称），
 *      X 仍整幅对称 = `max(盘, 视口−盘)/2`；
 *   ③ fitCamera 初始 zoom = 含边距适配、居中不贴边（issue 3）；
 *   ④ **WXG-T-172 · F3 甲裁**（以实现为准）后的复位**落点**：复位档 = `fit` 初始，实际复位点
 *      只有 `_setupLevel` / `_loadStage` 两处；回菜单 / 后台隐藏当帧**不**复位（ADR-0015 §3.4）。
 */
import { describe, expect, it, vi } from 'vitest';
import {
  applyPinch,
  applyPan,
  clampCamera,
  createGesture,
  resetCamera,
  fitCamera,
  computeFitOffsetX,
  computeFitOffsetY,
  computeFitZoom,
  BOARD_FIT_OUTLINE_PAD,
  sliderTFromZoom,
  zoomAtPoint,
  zoomFromSliderT,
  MIN_VISIBLE_CELLS,
  type PinchInput,
} from '../src/systems/board-camera.js';
import {
  createBeadsHarness,
  simpleTestLevel,
  placeColor,
  firstEmptyCell,
  burnToRemaining,
  type Harness,
} from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import {
  IDENTITY_CAMERA,
  type BoardCamera,
  BOARD_TAP_MOVE_THRESHOLD,
  CAMERA_ZOOM_MIN,
  CAMERA_ZOOM_MAX,
  BEAD_PITCH,
  BEAD_GAP,
  DESIGN_W,
  TRAY_PANEL_WIDTH,
  PUZZLE_BAND,
  GRID_MIN_COLS,
  GRID_MIN_ROWS,
  LEVEL_TIME_MIN,
  ZOOM_FOCUS_MS,
  ZOOM_FOCUS_RELEASE_CELLS,
  ZOOM_FOCUS_TARGET,
  PANORAMA_SHOW_DELTA,
  gridLayoutFor,
  liveDesignHeight,
} from '../src/config/tuning.js';
import { countEmptyColorRun } from '../src/systems/placement.js';
import { BoardCameraController, type BoardCameraHost } from '../src/game/beads-game/board-camera-controller.js';
import type { BeadGrid } from '../src/entities/grid.js';
import { STAGE_PATTERN_POOL } from '../src/config/levels.js';
import { pausePanelLayout, rectContains } from '../src/systems/pause-panel.js';

const cam = (): BoardCamera => ({ zoom: 1, offsetX: 0, offsetY: 0 });

/**
 * Y 夹取镜像（`[WXG-T-1105]` 与 `clampCamera` 同构：窗口 = **整屏高**，盘心仍锚盘带心）。
 * 返回 [下限, 上限]（zoom = 1 档，与旧镜像同口径）。
 */
const BAND_MID = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
const VIS4 = MIN_VISIBLE_CELLS * BEAD_PITCH; // zoom=1 档的 4 格可见宽
const SCREEN_H = liveDesignHeight();
const clampY = (bh: number): [number, number] => [
  VIS4 - BAND_MID - bh / 2,
  SCREEN_H - VIS4 - BAND_MID + bh / 2,
];

const two = (x: number, y: number, x2: number, y2: number): PinchInput => ({
  isDown: true,
  isDown2: true,
  x,
  y,
  x2,
  y2,
});

// 6×5 小盘：**[WXG-T-262 · 用户 2026-10-06 裁「不是 1:1，整盘放大到左右留空隙；初始 = 适配档」]**
// ⇒ fit = 放大档（本盘越上钳 → `CAMERA_ZOOM_MAX`；旧「fit=1 不放大」口径推翻）。“大盘”（fit<1）仍需越过**顶格档**。
// ⚠ **v1.57（§3.3 5mm→32/dip 基）换尺后的直接后果**：旧夹具 13×12 在新尺下
// `fit = 1`（顶格档由 13×11 抬到 22×18）⇒ 它不再是“缩放档”，借用它的用例全部当场红。
// 本文件因此把 `BC×BR` 抬到 **顶格档 + 1 行**（取最小越界量：既仍钉住“fit<1”
// 这一族行为，又不把夹具无关地拉大）。⛔ 不得为了绿而删断言（K-036）。
// ⚠ **盘带下沿 480→560（缩放控件条让高）后本值随之落为 22×17**——形式不变、只跟真源动。
const SC = 6;
const SR = 5;
const BC = 22;
const BR = 17;

/** 顶格档快照（正本 = `systems-index §3.3` “顶格档”行）：
 * 13×11（52 基）→ 22×18（§3.3 v1.57）→ 22×16（盘带下沿抬至 560）→ 20×16（v1.64）→
 * **列域 20，行数域退役**（§3.3 v1.65 · WXG-T-262 三续裁：fit 只看宽（基准 `TRAY_PANEL_WIDTH`
 * 666），`floor((666+2)/32)` = 20；行高不再参与 fit ⇒ 顶格档只剩列轴）。 */
const TOP_COLS = 20;
const TOP_ROWS = 16; // 仅作“行轴独立性”腿的基准盘高，不再是顶格档约束

describe('computeFitZoom / fitCamera（issue 3 初始适配）', () => {
  it('小盘 → fit = 放大档（WXG-T-262：整盘放大到留边，越上钳钉 `CAMERA_ZOOM_MAX`；⛔ 旧 fit=1 回潮即红）', () => {
    expect(computeFitZoom(SC, SR)).toBe(CAMERA_ZOOM_MAX);
  });
  it('中间档（不越上钳的放大盘）→ 1 < fit < MAX', () => {
    // 12×16（现池最大尺）：[v1.65] fit = 666/382 = 1.743（宽度钉到托盘面板外宽；高度腿已退役）
    const f = computeFitZoom(12, 16);
    expect(f).toBeGreaterThan(1);
    expect(f).toBeLessThan(CAMERA_ZOOM_MAX);
  });
  it('大盘 → fit<1，且适配后棋盘不越**托盘整体宽**（[v1.65] 横向目标 = TRAY_PANEL_WIDTH）', () => {
    const fit = computeFitZoom(BC, BR);
    expect(fit).toBeLessThan(1);
    expect(fit).toBeGreaterThan(0);
    const natW = BC * BEAD_PITCH - BEAD_GAP;
    expect(natW * fit).toBeLessThanOrEqual(TRAY_PANEL_WIDTH + 1e-6);
  });
  it('fitCamera 把相机设为 zoom=fit、offset=0（居中）', () => {
    const c: BoardCamera = { zoom: 9, offsetX: 50, offsetY: -50 };
    fitCamera(c, BC, BR);
    expect(c.zoom).toBeCloseTo(computeFitZoom(BC, BR), 9);
    expect(c.offsetX).toBe(0);
    expect(c.offsetY).toBe(computeFitOffsetY(BR, c.zoom));
  });
  it('`[WXG-T-1056]` fit 基准 = **内容列跨度**（墨界钉托盘）：30 列盘四周各 3 空列 ⇒ 墨 24 列口径放大', () => {
    // 用户 2026-11-25 真机裁「初始盘面偏小，缩放比例不对」（L9 曼陀罗名义 30×30、墨 24×24）：
    // 旧口径按名义列钉托盘 ⇒ 空边进比例，圆图案只占托盘宽 80%。新口径同选关格 T-1055 / 详情 T-1052。
    const fNom = computeFitZoom(30, 30);
    const fInk = computeFitZoom(30, 30, 24);
    expect(fInk).toBeCloseTo(
      Math.min(
        TRAY_PANEL_WIDTH / (24 * BEAD_PITCH - BEAD_GAP),
        (750 + BEAD_GAP) / ((24 + 2) * BEAD_PITCH + 2 * BOARD_FIT_OUTLINE_PAD),
        (800 + BEAD_GAP) / ((30 + 2) * BEAD_PITCH + 2 * BOARD_FIT_OUTLINE_PAD),
      ),
      12,
    );
    expect(fInk, '墨界 < 名义列 ⇒ 初始放大').toBeGreaterThan(fNom);
    expect(computeFitZoom(BC, BR, BC), '无空边 ⇒ 与名义口径逐位相同').toBe(computeFitZoom(BC, BR));
    expect(computeFitZoom(30, 30, 0), '无墨 ⇒ 回落名义阵').toBe(fNom);
    expect(computeFitZoom(30, 30), '不传第三参 ⇒ 逐字节旧口径').toBe(fNom);
  });

  // 顶格档（fit ≥ 1 的最大盘）随基准动：13×11（52 基）→ 22×18（§3.3 v1.57）→ 22×16（v1.58 让高）
  //→ 20×16（v1.64）→ **列域 20，行数域退役**（§3.3 v1.65 · WXG-T-262 三续裁「宽度对齐托盘整体
  //  宽度」：fit = min(MAX, TRAY_PANEL_WIDTH/natW)，高度腿删除 ⇒ 顶格档只剩列轴）。
  // 两腿：① 公式腿（列域由 `TRAY_PANEL_WIDTH` 派生）② 快照腿（字面 20）——换尺必同时红。
  // 旧「纵向由 BOARD_FIT_MARGIN 派生」公式腿随高度腿退役 ⇒ 换成**行轴独立性腿**（防“行高
  // 静偷偷回 fit 式”回潮，断言加非删，K-036 合规）。
  it('顶格档 = 列域 20（fit≥1 只看宽，v1.65），越列必缩、行高不参与', () => {
    const cMax = Math.floor((TRAY_PANEL_WIDTH + BEAD_GAP) / BEAD_PITCH);
    expect(cMax).toBe(TOP_COLS); // 快照腿：换尺 ⇒ 本行必跟着 §3 动（668/32=20.875→20）
    // 派生守卫（**[WXG-T-262] `⇔ fit = 1` 改 `⇔ fit ≥ 1`**：顶格档内一律放大或恰压线，
    // 越档必缩。⛔ 666 非 `32n−2` 整珠宽 ⇒ 不存在恰 `fit=1` 盘宽，勿改回 toBe(1)。
    expect(computeFitZoom(TOP_COLS, TOP_ROWS)).toBeGreaterThanOrEqual(1);
    expect(computeFitZoom(TOP_COLS - 1, TOP_ROWS - 1)).toBeGreaterThan(1);
    expect(computeFitZoom(GRID_MIN_COLS, GRID_MIN_ROWS)).toBe(CAMERA_ZOOM_MAX); // 6×5 越上钳钉格
    // 越列或超高一档均会受双向适配（四边 ≥ 1 豆宽间隙）约束；1334 基准对称盘 offset = 0
    expect(computeFitZoom(TOP_COLS + 1, TOP_ROWS)).toBeLessThan(1);
    expect(computeFitZoom(TOP_COLS, TOP_ROWS + 1)).toBeLessThanOrEqual(computeFitZoom(TOP_COLS, TOP_ROWS));
    expect(computeFitZoom(TOP_COLS, 40)).toBeLessThan(computeFitZoom(TOP_COLS, TOP_ROWS));
    // ⛔ 本例**不**钉“出货关表逐关 fit=1”：那又是对关表内容的巧合耦合（本文件 :236-238
    // 已登记 v1.46 关表重置失配的教训）。“现 8 关均 ≤ 顶格档”是变更单 §2.2 的
    // 文档结论，它属 `levels.test.ts` 的规模闸职责，不属相机公式本例。
  });
  it('resetCamera 回恒等（测试基线）', () => {
    const c: BoardCamera = { zoom: 2, offsetX: 5, offsetY: 5 };
    resetCamera(c);
    expect(c.zoom).toBe(IDENTITY_CAMERA.zoom);
    expect(c.offsetX).toBe(0);
    expect(c.offsetY).toBe(0);
  });
});

describe('applyPinch（issue 2 缩放有界 · §3.3 v1.59 绝对档）', () => {
  it('single finger is not a pinch (false, unchanged)', () => {
    const c = cam();
    const g = createGesture();
    const one: PinchInput = { isDown: true, isDown2: false, x: 10, y: 10, x2: 0, y2: 0 };
    expect(applyPinch(one, c, g, SC, SR)).toBe(false);
    expect(c.zoom).toBe(1);
  });
  it('anchors on 2nd finger landing without a jump', () => {
    const c = cam();
    c.zoom = 2;
    const g = createGesture();
    expect(applyPinch(two(100, 100, 200, 100), c, g, SC, SR)).toBe(true);
    expect(c.zoom).toBe(2);
    expect(g.pinchDist0).toBeCloseTo(100, 6);
  });
  it('spread/pinch drives zoom by the relative ratio', () => {
    const c = cam();
    const g = createGesture();
    applyPinch(two(0, 0, 100, 0), c, g, SC, SR); // anchor 100, zoom0=1
    applyPinch(two(0, 0, 200, 0), c, g, SC, SR); // ratio 2 → 2
    expect(c.zoom).toBeCloseTo(2, 6);
  });
  it('clamps to the absolute range [CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]（与 fit 无关）', () => {
    const c = cam();
    const g = createGesture();
    applyPinch(two(0, 0, 100, 0), c, g, SC, SR);
    applyPinch(two(0, 0, 100000, 0), c, g, SC, SR); // huge spread → max
    expect(c.zoom).toBeCloseTo(CAMERA_ZOOM_MAX, 6);
    const c2 = cam();
    const g2 = createGesture();
    applyPinch(two(0, 0, 100, 0), c2, g2, SC, SR);
    applyPinch(two(0, 0, 0.0001, 0), c2, g2, SC, SR); // collapse → min = CAMERA_ZOOM_MIN（旧「下限 = fit」已退役）
    expect(c2.zoom).toBeCloseTo(CAMERA_ZOOM_MIN, 6);
  });
  it('2nd finger up drops the anchor (no re-anchor on owner)', () => {
    const c = cam();
    const g = createGesture();
    applyPinch(two(0, 0, 100, 0), c, g, SC, SR);
    expect(g.pinchDist0).toBe(100);
    const lifted: PinchInput = { isDown: true, isDown2: false, x: 0, y: 0, x2: 100, y2: 0 };
    expect(applyPinch(lifted, c, g, SC, SR)).toBe(false);
    expect(g.pinchDist0).toBe(0);
  });
  it('[WXG-T-1100] 拖到边缘后捏合缩小，X/Y 可见格数仍 ≥ 4（漏夹则红）', () => {
    const cols = 13;
    const rows = 12;
    const c = cam();
    applyPan(1e4, 1e4, c, cols, rows); // 先把相机停在拖动允许的边缘（恰好 4 格）
    const g = createGesture();
    applyPinch(two(0, 0, 100, 0), c, g, cols, rows); // 落第二指，锚 zoom=1
    applyPinch(two(0, 0, 1, 0), c, g, cols, rows); // 捏到最低倍（0.2）：旧 offset 不再合法

    const layout = gridLayoutFor(cols, rows, c);
    const right = layout.left + cols * layout.pitch - BEAD_GAP * c.zoom;
    const visW = Math.min(right, DESIGN_W) - Math.max(layout.left, 0);
    // `[WXG-T-1105]` 纵向视口 = 整屏高（旧盘带窗口已退役）
    const visH = Math.min(layout.top, liveDesignHeight()) - Math.max(layout.bottom, 0);
    expect(visW / layout.pitch).toBeGreaterThanOrEqual(4 - 1e-6);
    expect(visH / layout.pitch).toBeGreaterThanOrEqual(4 - 1e-6);
  });
});

describe('applyPan + clampCamera（issue 1 能拖 / issue 2 拖不出屏）', () => {
  it('clampCamera 顺带把越界的 zoom 拉回区间', () => {
    const c: BoardCamera = { zoom: 999, offsetX: 0, offsetY: 0 };
    clampCamera(c, SC, SR);
    expect(c.zoom).toBeCloseTo(CAMERA_ZOOM_MAX, 6);
  });
});

// §3.3 v1.59 `ZOOM_TAP_MIN` 低倍点击档的数学腿（行为正本 = `input-control §2.1`「tap·低倍档」）：
// 焦点不变式 = 被点珠的格心屏幕位缩放前后不变；屏幕位一律用 `gridLayoutFor`（渲染/命中同一真源）算，
// 不另写公式（历版正是手推屏幕式错了两回——判据与被测面同源才不会假红）。
// 诚实登记：板小于视口的盘（如 22×17 @1.0：702 < 750）平移锁 0，焦点补偿被既有口径吞掉
// ⇒ 跟手分支一律用 32×32 大盘（@1.0 悬挑 X 503 / Y 210）；补偿越界时只验「仍缩到 1.0 + offset 被夹」。
describe('zoomAtPoint（低倍点击焦点放大）', () => {
  const BIG = 32; // = GRID_MAX_COLS/ROWS，@1.0 板 1022 大于视口 750 ⇒ 有平移余量可验跟手分支
  it('焦点 = 盘心：缩放后仍居中（理想 offset = 0，不触夹）', () => {
    // 奇数盘（21×21）⇒ 盘心恰落中心格心；偶数盘的「盘心」在两格之间，hitGridCell 会选到
    // 邻格（等距取小者）⇒ 理想 offset = ±PITCH/2·(2j−cols+1) 不为 0（本例旧败因）。
    const c = cam();
    c.zoom = 0.3;
    const before = gridLayoutFor(21, 21, c);
    const px = before.left + ((21 * BEAD_PITCH - BEAD_GAP) * 0.3) / 2;
    const py = (before.top + before.bottom) / 2;
    zoomAtPoint(c, px, py, 1, 21, 21);
    expect(c.zoom).toBe(1);
    expect(c.offsetX).toBeCloseTo(0, 9);
    expect(c.offsetY).toBeCloseTo(0, 9);
  });
  it('大盘靠内格跟手：格心屏幕位不变，理想 offset 在悬挑区内未被夹', () => {
    const c = cam();
    c.zoom = 0.3;
    const before = gridLayoutFor(BIG, BIG, c);
    const bead = { row: 20, col: 10 }; // 距盘心 ≤ 8 格 ⇒ 理想补偿 X −258 / Y +32，均在悬挑区内
    const px = before.colCenterX(bead.col);
    const py = before.rowCenterY(bead.row);
    zoomAtPoint(c, px, py, 1, BIG, BIG);
    expect(c.zoom).toBe(1);
    const fresh = gridLayoutFor(BIG, BIG, { zoom: 1, offsetX: 0, offsetY: 0 });
    const idealX = px - fresh.colCenterX(bead.col);
    const idealY = py - fresh.rowCenterY(bead.row);
    const maxOffX = (BIG * BEAD_PITCH - BEAD_GAP) / 2; // v1.66：盘缘至中线 ⇒ 半盘宽（旧 (b−750)/2=136 作废）
    const [, yUpper] = clampY((BIG * BEAD_PITCH - BEAD_GAP) * c.zoom); // WXG-T-1105 镜像（夹取发生在 zoom=1）
    expect(Math.abs(idealX)).toBeLessThan(maxOffX); // 本例恰为 −(col−(cols−1)/2)·PITCH = −258
    expect(Math.abs(idealY)).toBeLessThan(yUpper);
    expect(c.offsetX).toBeCloseTo(idealX, 6);
    expect(c.offsetY).toBeCloseTo(idealY, 6);
    const after = gridLayoutFor(BIG, BIG, c);
    expect(after.colCenterX(bead.col)).toBeCloseTo(px, 6);
    expect(after.rowCenterY(bead.row)).toBeCloseTo(py, 6);
  });
  it('目标超上限被夹到 CAMERA_ZOOM_MAX', () => {
    const c = cam();
    c.zoom = 1;
    zoomAtPoint(c, 400, 800, 9, SC, SR);
    expect(c.zoom).toBe(CAMERA_ZOOM_MAX);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// WXG-T-172 · F3 甲裁（以实现为准）⇒ 复位口径的**落点测试**（QA TC-CAM-08 的 [Node] 半边）。
//
// 判据源 = `ADR-0015 §3.4` 回写后正文：复位档 = 相机归 **fit 初始**（不是归恒等），
// 实际复位触发点 = **两处**（`_setupLevel`：换关/新局/重试/跳关；`_loadStage`：冲刺换 stage）。
// 断言一律走 `computeFitZoom(cols, rows)` **函数调用**，不钉字面 zoom：尺族常量（含
// `BOARD_FIT_MARGIN`，v1.65 起已退出 fit 算式）不作字面判据；缩放上下限自 **§3.3 v1.59**
// 已冻结（CAMERA_ZOOM_MIN/MAX），本组仍走符号引用防换尺漂移。
// 另锁一条**负向**口径（旧 §3.4 误列的复位点）：后台隐藏当帧不复位 ⇒ 见末例。「回菜单」同属
// 不复位一类（暂停面板次钮只上报意图 + 切屏归 shell，路径上不触碰相机），但那是 shell 接线 ⇒
// 本节不为其虚构断言；按新口径也**不得**写出「回菜单后当帧复位」这类断言（那本身是错的）。
// ─────────────────────────────────────────────────────────────────────────────

/** 相机权威存于玩法层私有字段（§3.3-1 / L5）；落点测试按现状读，不为此扩公开 API。 */
function cameraOf(game: BeadsGame): BoardCamera {
  return (game as unknown as { _board: { camera: BoardCamera } })._board.camera;
}

/** 把相机弄脏：7.5 恒在合法档 [CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX] 之外 ⇒ 复位缺失必留痕，不靠巧合相等。 */
function dirtyCamera(game: BeadsGame): void {
  const c = cameraOf(game);
  c.zoom = 7.5;
  c.offsetX = 123;
  c.offsetY = -77;
}

/** 新口径核心断言：zoom 逐位等于当前棋盘的 fit（非 toBeCloseTo），offset 归零。 */
function expectFitReset(game: BeadsGame): void {
  const c = cameraOf(game);
  expect(c.zoom).toBe(
    computeFitZoom(game.grid.cols, game.grid.rows, game.grid.contentColSpan(), game.grid.contentRowSpan()),
  );
  expect(c.offsetX).toBe(computeFitOffsetX(game.grid.cols, c.zoom, game.grid));
  expect(c.offsetY).toBe(computeFitOffsetY(game.grid.rows, c.zoom, game.grid));
}

/** 冲刺换 stage 的复位点是私有装配函数（无公开入口；本单不为其扩 API）。 */
function loadStageForTest(game: BeadsGame, n: number): void {
  (game as unknown as { _loadStage(n: number): void })._loadStage(n);
}

/** 顶格档 + 1 行的大盘（`BC×BR` = 22×17 ⇒ fit<1）；时长取关卡下沿，只为重试例少烧表。 */
function bigTestLevel(): ReturnType<typeof simpleTestLevel> {
  return simpleTestLevel({
    id: 91,
    cols: BC,
    rows: BR,
    time: LEVEL_TIME_MIN,
    // 行宽由 BC 派生（旧硬编 13 字串随 BC=22 与列数不一致，校验器必拒）。
    pattern: Array.from({ length: BR }, () => '123'.repeat(BC).slice(0, BC)),
  });
}

/** 6×5 小盘（屏内容得下 ⇒ fit=1 恒等档）；不依赖 shipped 关卡数据。 */
function smallTestLevel(): ReturnType<typeof simpleTestLevel> {
  return simpleTestLevel({
    id: 92,
    cols: SC,
    rows: SR,
    time: LEVEL_TIME_MIN,
    pattern: Array.from({ length: SR }, () => '123123'),
  });
}

/** 把当前 stage 打到完成（直接投放，不走时间）；与 `sprint.test.ts` 同形。 */
function fillCurrentStage(h: Harness): void {
  const game = h.game;
  const stage = game.stageIndex;
  let guard = 0;
  while (!game.grid.isComplete() && game.phase === 'playing' && game.stageIndex === stage) {
    const cell = firstEmptyCell(game);
    if (!cell) break;
    if (!placeColor(game, game.grid.requiredColor(cell.row, cell.col), cell.row, cell.col)) break;
    if (++guard > 5000) throw new Error('fillCurrentStage: ran away');
  }
}

describe('复位落点 = fit 初始（WXG-T-172 / ADR-0015 §3.4 · TC-CAM-08）', () => {
  it('`[WXG-T-1056]` 装配腿：带空边大盘（30×30、墨 24×24）进关 ⇒ zoom = 墨界 fit > 名义 fit', () => {
    const margined = simpleTestLevel({
      id: 93,
      cols: 30,
      rows: 30,
      time: LEVEL_TIME_MIN,
      pattern: Array.from({ length: 30 }, (_r, i) =>
        i < 3 || i > 26 ? '.'.repeat(30) : '...'.repeat(1) + '123'.repeat(8).slice(0, 24) + '...'.repeat(1),
      ),
    });
    const h = createBeadsHarness({ noAssemble: true, levels: [margined], saveKey: 'wxgame.beads.test.cam1056-ink' });
    dirtyCamera(h.game);
    h.game.goToLevel(0);
    expect(h.game.grid.cols).toBe(30);
    expect(cameraOf(h.game).zoom, '初始 zoom 按内容行列跨度（24×24）双向适配，⛔ 名义 30×30 摊薄').toBe(
      computeFitZoom(30, 30, 24, 24),
    );
    expect(cameraOf(h.game).zoom).toBeGreaterThan(computeFitZoom(30, 30));
  });

  it('换关（_setupLevel）：`BC×BR` 大盘归 fit，且 fit<1 ⇒ 与旧「恒等」档不等价', () => {
    // 受控夹具（先例 = 同文件小盘例喂 smallTestLevel、retry 例喂 bigTestLevel）：
    // 旧版 `goToLevel(7)` + `LEVELS[7 % LEVELS.length]` 是对**出货关表**的巧合耦合 ——
    // 索引 7 在「钳到末关」与「取模」两种映射下落不到同一关，v1.46 关表重置（8 关 → studio 三关）即失配。
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [smallTestLevel(), bigTestLevel()],
      saveKey: 'wxgame.beads.test.cam172-switch-big',
    });
    expect(h.game.levelIndex).toBe(0);
    dirtyCamera(h.game);

    h.game.goToLevel(1); // 6×5 → `BC×BR`（换关即重算 fit）

    expect(h.game.grid.cols).toBe(BC);
    expect(h.game.grid.rows).toBe(BR);
    expect(computeFitZoom(BC, BR)).toBeLessThan(1); // 大盘不再 zoom=1
    expectFitReset(h.game);
  });

  it('换关（_setupLevel）：6×5 小盘归 **fit 放大档**（[WXG-T-262] 推翻旧「fit=1 与恒等逐位相同」回归锚）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [smallTestLevel()],
      saveKey: 'wxgame.beads.test.cam172-switch-small',
    });
    dirtyCamera(h.game);

    h.game.goToLevel(0); // 6×5

    expect(h.game.grid.cols).toBe(SC);
    expect(h.game.grid.rows).toBe(SR);
    expectFitReset(h.game);
    // [WXG-T-262 · 用户裁「不是 1:1，整盘放大到左右留空隙；初始 = 适配档」]：6×5 越上钳
    // ⇒ 落点 = `CAMERA_ZOOM_MAX`；⛔ 回潮成恒等 1.0 即本钉红。
    expect(cameraOf(h.game).zoom).toBe(CAMERA_ZOOM_MAX);
    // 放大档的布局确实等比放大（列心距 = 基尺节距 × zoom，绕带心）。
    const withCam = gridLayoutFor(SC, SR, cameraOf(h.game));
    const bare = gridLayoutFor(SC, SR);
    expect(withCam.pitch).toBeCloseTo(bare.pitch * CAMERA_ZOOM_MAX, 9);
  });

  it('重试（retryLevel → _setupLevel）：大盘重新归 fit（不是恒等）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [bigTestLevel()],
      saveKey: 'wxgame.beads.test.cam172-retry',
    });
    expect(h.game.grid.cols).toBe(BC);
    burnToRemaining(h, 0); // 烧穿倒计时 → GAME_OVER
    expect(h.game.phase).toBe('game-over');
    dirtyCamera(h.game);

    expect(h.game.retryLevel()).toBe(true);

    expect(h.game.phase).toBe('playing');
    expectFitReset(h.game);
    expect(cameraOf(h.game).zoom).toBeLessThan(1);
  });

  it('冲刺换 stage（_loadStage）：真实链路 stage0→1 归 fit；再取大盘 stage 验「按新尺寸重算」', () => {
    const h = createBeadsHarness({ noAssemble: true, saveKey: 'wxgame.beads.test.cam172-stage' });
    h.game.startSprint();
    expect(h.game.stageIndex).toBe(0);
    dirtyCamera(h.game);

    fillCurrentStage(h); // 填满 → _completeStage 内部 _loadStage(1)

    expect(h.game.stageIndex).toBe(1);
    expect(h.count('sprint:stage')).toBe(2); // 开局横幅 + 换 stage
    expectFitReset(h.game);
    const stage1Dims: readonly [number, number] = [h.game.grid.cols, h.game.grid.rows];

    // 第二档：棋盘尺寸不同，锁住「按新尺寸重算」而非写死 1。
    // 尺寸正本 = `STAGE_PATTERN_POOL`（冲刺 stage 图案走 `buildStagePattern(n)` → pool[n % pool.length]，
    // **与出货关表无关**）；旧版拿 `LEVELS[7 % LEVELS.length]` 比对是巧合耦合，
    // v1.46 关表重置（demo 8 关 → studio 三关）后即失配。先例：同文件 retry 例喂 `bigTestLevel()`。
    dirtyCamera(h.game);
    loadStageForTest(h.game, 8);
    const stage8 = STAGE_PATTERN_POOL[8 % STAGE_PATTERN_POOL.length]!;
    expect(h.game.grid.cols).toBe(stage8[0]!.length);
    expect(h.game.grid.rows).toBe(stage8.length);
    expectFitReset(h.game);
    // (b) 两档尺寸不同 ⇒ 排除“两次恰好同尺”的偶然相等。
    expect([h.game.grid.cols, h.game.grid.rows]).not.toEqual(stage1Dims);
    // ⚠ 旧腿 `expect(zoom).toBeLessThan(1)` 的前提已被 v1.57 取消：§3.3 换 32 基后顶格档
    // 抬到 22×18，而冲刺池（= `STAGE_PATTERN_POOL` ≡ `LEVELS` 图案）均≤顶格档 ⇒
    // **池内不再存在 fit<1 的盘**（不是断言写错，是被测前提消失，变更单 §2.2）。
    // ⛔ 不删不补是违规（K-036）⇒ “不是写死 1”改由下面探针腿承担：
    //    对**越界尺寸**直接跑 `fitCamera`，若实现被写成常量 1（或任何定值）本腿必红。
    const probe: BoardCamera = { zoom: 9, offsetX: 0, offsetY: 0 };
    fitCamera(probe, BC, BR);
    expect(probe.zoom).toBeLessThan(1);
    expect(probe.zoom).toBe(computeFitZoom(BC, BR));
  });

  it('后台隐藏（onPause/onResume）当帧不复位 ⇒ 复位由下次装配承担（新口径负向锁）', () => {
    const h = createBeadsHarness({ noAssemble: true, saveKey: 'wxgame.beads.test.cam172-hide' });
    dirtyCamera(h.game);

    h.game.onPause();
    expect(h.game.phase).toBe('paused');
    expect(cameraOf(h.game).zoom).toBe(7.5); // 隐藏路径不触碰相机（旧 §3.4 误列 InputManager.reset()）
    expect(cameraOf(h.game).offsetX).toBe(123);
    h.game.onResume();
    expect(cameraOf(h.game).zoom).toBe(7.5);

    h.game.goToLevel(0); // 下一局装配 = 复位真正发生处
    expectFitReset(h.game);
  });
});

describe('盘面下方缩放控件：slider ↔ zoom 映射（§3.3 v1.59 绝对档，与 fit 无关）', () => {
  // 夹取域与捏合共用同一绝对区间；轨道端点 = 0.2 / 2.0，不再随盘而变。
  const COLS = 29;
  const ROWS = 29;

  it('端点与往返：t=0 ⇒ MIN、t=1 ⇒ MAX，且 t→zoom→t 恒等', () => {
    expect(zoomFromSliderT(0)).toBe(CAMERA_ZOOM_MIN);
    expect(zoomFromSliderT(1)).toBeCloseTo(CAMERA_ZOOM_MAX, 10);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(sliderTFromZoom(zoomFromSliderT(t))).toBeCloseTo(t, 10);
    }
  });

  it('越界 t 被夹到端点（轨道外拖拽不产生域外 zoom）', () => {
    expect(zoomFromSliderT(-5)).toBe(CAMERA_ZOOM_MIN);
    expect(zoomFromSliderT(5)).toBeCloseTo(CAMERA_ZOOM_MAX, 10);
  });

  it('fit 不变式（§3.3 v1.59）：MIN ≤ fit ≤ 1 ≤ MAX，最大盘也在区间内', () => {
    const fit = computeFitZoom(COLS, ROWS);
    expect(fit).toBeLessThan(1);
    expect(fit).toBeGreaterThanOrEqual(CAMERA_ZOOM_MIN);
    expect(1).toBeLessThanOrEqual(CAMERA_ZOOM_MAX);
  });

});

describe('[WXG-T-1090] 相机边界 = 至少 4 格可见（拖动与缩放同源）', () => {
  it('任意方向拖到底 / 任意倍率，盘面在**屏幕**内的可见格数恒 ≥ 4', () => {
    // 用户 2026-11-26 令：「珠面上下左右拖动时候，边缘限制必须至少展现出 4 格珠子；
    // 缩放时候这个限制必须在缩放过程中也要严格限制」。本用例取代 v1.66/67/68/69 的旧窗口断言。
    // `[WXG-T-1105]` 纵向视口同步换成整屏高（用户 2026-11-27 令）。
    const cols = 13, rows = 12;
    for (const zoom of [CAMERA_ZOOM_MIN, 1, 1.6, CAMERA_ZOOM_MAX]) {
      for (const [dx, dy] of [[1e4, 0], [-1e4, 0], [0, 1e4], [0, -1e4], [1e4, 1e4], [-1e4, -1e4]]) {
        const cam = { zoom, offsetX: 0, offsetY: 0 };
        applyPan(dx, dy, cam, cols, rows);
        // 盘面尺寸 = 与 `boardPx` 同式（含缝）
        const b = { w: (cols * BEAD_PITCH - BEAD_GAP) * cam.zoom, h: (rows * BEAD_PITCH - BEAD_GAP) * cam.zoom };
        const pitch = BEAD_PITCH * cam.zoom;
        const left = 750 / 2 + cam.offsetX - b.w / 2; // WINDOW_W = 设计宽 750
        const right = 750 / 2 + cam.offsetX + b.w / 2;
        const visW = Math.min(right, 750) - Math.max(left, 0);
        const bottom = BAND_MID + cam.offsetY - b.h / 2;
        const top = BAND_MID + cam.offsetY + b.h / 2;
        const visH = Math.min(top, liveDesignHeight()) - Math.max(bottom, 0);
        expect(visW / pitch, `zoom=${zoom} dx=${dx} ⇒ 可见列数`).toBeGreaterThanOrEqual(4 - 1e-6);
        expect(visH / pitch, `zoom=${zoom} dy=${dy} ⇒ 可见行数`).toBeGreaterThanOrEqual(4 - 1e-6);
      }
    }
  });

  it('`[WXG-T-1105]` 纵向边界 = **屏幕**上/下沿（不再是盘带沿）：拖到底恰好留 4 格', () => {
    // 用户 2026-11-27 令：「上下拖动和缩放的边界在屏幕的顶部和底部」。
    const cols = 13, rows = 12;
    const minVis = MIN_VISIBLE_CELLS * BEAD_PITCH; // zoom = 1

    // 往**下**拖到底（offsetY → −∞）：盘顶缘停在离屏底 4 格处 ⇒ 远低于盘带下沿 560（旧口径必红）。
    const c = cam();
    applyPan(0, -1e4, c, cols, rows);
    const low = gridLayoutFor(cols, rows, c);
    expect(low.top).toBeCloseTo(minVis, 6);
    expect(low.top).toBeLessThan(PUZZLE_BAND.yMin + minVis);

    // 往**上**拖到底（offsetY → +∞）：盘底缘停在离屏顶 4 格处。
    const c2 = cam();
    applyPan(0, 1e4, c2, cols, rows);
    const high = gridLayoutFor(cols, rows, c2);
    expect(high.bottom).toBeCloseTo(liveDesignHeight() - minVis, 6);
    expect(high.top - high.bottom).toBeGreaterThan(0);
  });
});

// ─────────── [WXG-T-1148 · TODO-FLOW-03 S1] 焦点捏合 + 惯性 + 刹停 + 退单指防抖 ───────────

const STEP_S = 1 / 60;

/** 一帧完整固定步（与 `board-drag-follow.test.ts` 同形）。 */
function gframe(h: Harness, samples: Array<{ id: number; x: number; y: number; phase: 'down' | 'move' | 'up' }>): void {
  h.input.beginFrame();
  for (const s of samples) h.input.push({ ...s, time: 0 });
  h.game.update(STEP_S);
  h.input.endFrame(STEP_S);
}

function gscreen(h: Harness, designX: number, designY: number): { x: number; y: number } {
  const s = { x: 0, y: 0 };
  h.services.viewport.designToScreen(s, designX, designY);
  return s;
}

/** 手势态机只读（同 `cameraOf` 的私有读取判例，不为此扩公开 API）。 */
function gestureOf(game: BeadsGame): { state: string; glideSpeed: number } {
  return (game as unknown as { _board: { state: string; glideSpeed: number } })._board;
}

describe('[WXG-T-1148] applyPinch 中点焦点（计划 §3.1「双指缩放严格按两指设计中点」）', () => {
  it('缩放前后中点下方的盘上内容保位；⛔ 旧盘心锚「假通过」由对照腿钉死', () => {
    const cols = 16;
    const rows = 16;
    const mid = { x: DESIGN_W / 2 + 90, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 - 60 };
    const frac = (c: BoardCamera) => {
      const L = gridLayoutFor(cols, rows, c);
      return { fx: (mid.x - L.left) / L.pitch, fy: (L.top - mid.y) / L.pitch };
    };
    const c = cam();
    c.zoom = 0.8;
    const before = frac(c);
    const s0: PinchInput = { isDown: true, isDown2: true, x: mid.x - 50, y: mid.y, x2: mid.x + 50, y2: mid.y };
    const g = createGesture();
    applyPinch(s0, c, g, cols, rows, mid.x, mid.y); // 锚帧：零跳
    expect(c.zoom).toBeCloseTo(0.8, 9);
    applyPinch({ ...s0, x2: mid.x + 100 }, c, g, cols, rows, mid.x, mid.y); // dist×1.5 ⇒ zoom×1.5
    expect(c.zoom).toBeCloseTo(1.2, 6);
    const after = frac(c);
    expect(after.fx, '焦点捏合：中点下内容列位不变').toBeCloseTo(before.fx, 2);
    expect(after.fy, '焦点捏合：中点下内容行位不变').toBeCloseTo(before.fy, 2);

    // 对照腿：不喂中点 = 旧盘心锚 ⇒ 同缩放比下中点内容必漂（focal 真在起作用）。
    const c2 = cam();
    c2.zoom = 0.8;
    const g2 = createGesture();
    applyPinch(s0, c2, g2, cols, rows);
    applyPinch({ ...s0, x2: mid.x + 100 }, c2, g2, cols, rows);
    expect(Math.abs(frac(c2).fx - before.fx), '盘心锚必漂（⛔ 对照腿假绿）').toBeGreaterThan(0.2);
  });
});

// ─────────── [WXG-T-1155 · TODO-UX-01] 焦点平移补偿 / 极值夹取 / 退指对称 / 相位（纯测试补强） ───────────
// 判据纪律：几何一律从 `gridLayoutFor` 取数（K-085）；集成腿全走 `gframe` 真输入链（K-038）；
// 上下限一律 `CAMERA_ZOOM_MIN` / `CAMERA_ZOOM_MAX` 符号（⛔ 字面量）。⛔ 不改生产代码。

describe('[WXG-T-1155] applyPinch 中点平移补偿与退化输入', () => {
  const cols = 16;
  const rows = 16;
  // 盘 16×16 起始 zoom 0.8，中点取带心偏右下（A 组全程不触夹，见各例数值腿）。
  const m0 = { x: DESIGN_W / 2 + 90, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 - 60 };
  /** 中点下方的内容分数格坐标（`[WXG-T-1148]` 段 `frac` 同式，K-085）。 */
  const fracAt = (c: BoardCamera, mid: { x: number; y: number }) => {
    const L = gridLayoutFor(cols, rows, c);
    return { fx: (mid.x - L.left) / L.pitch, fy: (L.top - mid.y) / L.pitch };
  };
  const spread = (mid: { x: number; y: number }, half: number): PinchInput =>
    two(mid.x - half, mid.y, mid.x + half, mid.y);

  it('A1 纯平移：间距不变、中点 Δ=(+40,−30) ⇒ zoom 不变、offset 恰变 Δ', () => {
    const c = cam();
    c.zoom = 0.8;
    const g = createGesture();
    applyPinch(spread(m0, 50), c, g, cols, rows, m0.x, m0.y); // 锚帧（dist=100）
    const o0 = { ...c };
    const m1 = { x: m0.x + 40, y: m0.y - 30 };
    expect(applyPinch(spread(m1, 50), c, g, cols, rows, m1.x, m1.y)).toBe(true);
    expect(c.zoom).toBe(o0.zoom); // r = 1 ⇒ 零缩放
    expect(c.offsetX - o0.offsetX).toBeCloseTo(40, 9);
    expect(c.offsetY - o0.offsetY).toBeCloseTo(-30, 9);
  });

  it('A2 平移+缩放同帧：本帧前 M0 下方的内容，本帧后出现在 M1 下方（分数格保位）', () => {
    const c = cam();
    c.zoom = 0.8;
    const g = createGesture();
    applyPinch(spread(m0, 50), c, g, cols, rows, m0.x, m0.y);
    const before = fracAt(c, m0);
    const m1 = { x: m0.x + 60, y: m0.y + 25 };
    applyPinch(spread(m1, 62.5), c, g, cols, rows, m1.x, m1.y); // dist 100→125 ⇒ ×1.25
    expect(c.zoom).toBeCloseTo(0.8 * 1.25, 6);
    const after = fracAt(c, m1);
    expect(after.fx, 'M0 下内容列位 ⇒ 出现在 M1 下').toBeCloseTo(before.fx, 6);
    expect(after.fy, 'M0 下内容行位 ⇒ 出现在 M1 下').toBeCloseTo(before.fy, 6);
  });

  it('A3 多帧连续（≥8 帧斜线 + 先放后缩回锚距）：每帧保位、回锚距 zoom 回 zoom0、无累计漂移', () => {
    const c = cam();
    c.zoom = 0.8;
    const g = createGesture();
    applyPinch(spread(m0, 50), c, g, cols, rows, m0.x, m0.y);
    const o0 = { ...c };
    const steps = 8;
    const total = { x: 30, y: 20 }; // 斜线总位移（末帧 mid = m0 + total）
    let prev = { mid: { ...m0 }, frac: fracAt(c, m0) };
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mid = { x: m0.x + total.x * t, y: m0.y + total.y * t };
      // 前半放大到 ×1.5，后半缩回 ×1.0（末帧 dist = 锚距）。
      const ratio = i <= steps / 2 ? 1 + 0.5 * (i / (steps / 2)) : 1.5 - 0.5 * ((i - steps / 2) / (steps / 2));
      applyPinch(spread(mid, 50 * ratio), c, g, cols, rows, mid.x, mid.y);
      const now = fracAt(c, mid);
      expect(now.fx, `第 ${i} 帧列保位`).toBeCloseTo(prev.frac.fx, 6);
      expect(now.fy, `第 ${i} 帧行保位`).toBeCloseTo(prev.frac.fy, 6);
      prev = { mid, frac: now };
    }
    expect(c.zoom, '回到锚定间距 ⇒ zoom 回 zoom0').toBeCloseTo(0.8, 9);
    // 无累计漂移：zoom 回卷后 offset = 初始 + ΣΔ。
    expect(c.offsetX - o0.offsetX, '列向无累计漂移').toBeCloseTo(total.x, 6);
    expect(c.offsetY - o0.offsetY, '行向无累计漂移').toBeCloseTo(total.y, 6);
  });

  it('A4 锚后零距离帧：该帧零改动无 NaN；次帧恢复间距仍按原 pinchDist0，平移补齐两帧累计 Δ', () => {
    const c = cam();
    c.zoom = 0.8;
    const g = createGesture();
    applyPinch(spread(m0, 50), c, g, cols, rows, m0.x, m0.y);
    const anchored = { ...c };
    const dist0 = g.pinchDist0;
    expect(dist0).toBeCloseTo(100, 9);
    const mA = { x: m0.x + 25, y: m0.y + 10 };
    applyPinch(two(mA.x, mA.y, mA.x, mA.y), c, g, cols, rows, mA.x, mA.y); // dist = 0
    expect(c.zoom).toBe(anchored.zoom);
    expect(c.offsetX).toBe(anchored.offsetX);
    expect(c.offsetY).toBe(anchored.offsetY);
    expect(Number.isFinite(c.offsetX) && Number.isFinite(c.offsetY) && Number.isFinite(c.zoom)).toBe(true);
    const mB = { x: m0.x + 40, y: m0.y + 18 };
    applyPinch(spread(mB, 50), c, g, cols, rows, mB.x, mB.y);
    expect(g.pinchDist0, '比例基线仍是原锚距').toBeCloseTo(dist0, 9);
    expect(c.zoom).toBeCloseTo(0.8, 6); // dist 回 100 ⇒ r = 1
    expect(c.offsetX - anchored.offsetX, '平移补齐两帧累计 Δ').toBeCloseTo(mB.x - m0.x, 6);
    expect(c.offsetY - anchored.offsetY, '平移补齐两帧累计 Δ').toBeCloseTo(mB.y - m0.y, 6);
  });

  it('A5 零距离锚定：首帧双指重合 ⇒ pinchDist0=0、返回 true、相机不变；次帧 dist>0 成新锚且零跳（钉住现行为）', () => {
    const c = cam();
    c.zoom = 0.8;
    const g = createGesture();
    const before = { ...c };
    expect(applyPinch(two(m0.x, m0.y, m0.x, m0.y), c, g, cols, rows, m0.x, m0.y)).toBe(true);
    expect(g.pinchDist0).toBe(0); // 重合帧锚距 = 0 ⇒ 不构成有效基线
    expect(g.zoom0).toBe(0.8);
    expect(c.zoom).toBe(before.zoom);
    expect(c.offsetX).toBe(before.offsetX);
    expect(c.offsetY).toBe(before.offsetY);
    const m1 = { x: m0.x + 10, y: m0.y - 5 };
    expect(applyPinch(spread(m1, 50), c, g, cols, rows, m1.x, m1.y)).toBe(true);
    expect(g.pinchDist0, '次帧成为新锚').toBeCloseTo(100, 9);
    expect(c.zoom, '锚帧零跳').toBe(before.zoom);
    expect(c.offsetX).toBe(before.offsetX);
    expect(c.offsetY).toBe(before.offsetY);
  });

  it('A6 极小非零锚距（现行为钉住，Q1 裁定 2026-12-03）：锚距 0.5→100 ⇒ zoom 夹到 CAMERA_ZOOM_MAX、offset 有限且 ≥4 格可见', () => {
    const c = cam();
    c.zoom = 0.8;
    const g = createGesture();
    applyPinch(two(m0.x - 0.25, m0.y, m0.x + 0.25, m0.y), c, g, cols, rows, m0.x, m0.y); // 锚距 0.5
    expect(g.pinchDist0).toBeCloseTo(0.5, 9);
    applyPinch(spread(m0, 50), c, g, cols, rows, m0.x, m0.y); // ×200 ⇒ 越上钳
    expect(c.zoom, '无 eps 守卫：直接夹到上限（现行为钉住）').toBe(CAMERA_ZOOM_MAX);
    expect(Number.isFinite(c.offsetX) && Number.isFinite(c.offsetY)).toBe(true);
    const L = gridLayoutFor(cols, rows, c);
    const right = L.left + cols * L.pitch - BEAD_GAP * c.zoom;
    const visW = Math.min(right, DESIGN_W) - Math.max(L.left, 0);
    const visH = Math.min(L.top, liveDesignHeight()) - Math.max(L.bottom, 0);
    expect(visW / L.pitch).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    expect(visH / L.pitch).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
  });
});

describe('[WXG-T-1155] 焦点捏合 × 绝对档极值 × 4 格夹取', () => {
  /** 屏幕内可见格数（`[WXG-T-1100]` 同法，K-085：一律从 `gridLayoutFor` 取数）。 */
  const visCells = (c: BoardCamera, cols: number, rows: number) => {
    const L = gridLayoutFor(cols, rows, c);
    const right = L.left + cols * L.pitch - BEAD_GAP * c.zoom;
    return {
      w: (Math.min(right, DESIGN_W) - Math.max(L.left, 0)) / L.pitch,
      h: (Math.min(L.top, liveDesignHeight()) - Math.max(L.bottom, 0)) / L.pitch,
    };
  };
  const clampMid = { x: DESIGN_W / 2 + 80, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 + 40 };
  const spreadAt = (mid: { x: number; y: number }, half: number): PinchInput =>
    two(mid.x - half, mid.y, mid.x + half, mid.y);

  it('B1 触上限：焦点放大越过 CAMERA_ZOOM_MAX 钉格；继续张开且中点不动 ⇒ zoom/offset 逐位不变（r=1 无漂移）', () => {
    const cols = 16;
    const rows = 16;
    const c = cam();
    const g = createGesture();
    applyPinch(spreadAt(clampMid, 50), c, g, cols, rows, clampMid.x, clampMid.y);
    applyPinch(spreadAt(clampMid, 5000), c, g, cols, rows, clampMid.x, clampMid.y); // ×100 ⇒ 越上钳
    expect(c.zoom).toBe(CAMERA_ZOOM_MAX);
    const frozen = { ...c };
    applyPinch(spreadAt(clampMid, 9000), c, g, cols, rows, clampMid.x, clampMid.y);
    expect(c.zoom).toBe(frozen.zoom);
    expect(c.offsetX).toBe(frozen.offsetX);
    expect(c.offsetY).toBe(frozen.offsetY);
  });

  it('B2 触下限：焦点缩小越过 CAMERA_ZOOM_MIN 钉格；继续捏合逐位不变', () => {
    const cols = 16;
    const rows = 16;
    const c = cam();
    const g = createGesture();
    applyPinch(spreadAt(clampMid, 50), c, g, cols, rows, clampMid.x, clampMid.y);
    applyPinch(spreadAt(clampMid, 0.00005), c, g, cols, rows, clampMid.x, clampMid.y); // 1e-4/100 ⇒ 越下钳
    expect(c.zoom).toBe(CAMERA_ZOOM_MIN);
    const frozen = { ...c };
    applyPinch(spreadAt(clampMid, 0.000005), c, g, cols, rows, clampMid.x, clampMid.y);
    expect(c.zoom).toBe(frozen.zoom);
    expect(c.offsetX).toBe(frozen.offsetX);
    expect(c.offsetY).toBe(frozen.offsetY);
  });

  it('B3 小盘（SC×SR）：中点在盘外远角，放大到 MAX / 缩到 MIN ⇒ 每帧 ≥4 格可见、再 clamp 逐位幂等', () => {
    const mid = { x: DESIGN_W + 160, y: liveDesignHeight() + 160 };
    for (const [half2, expectZoom] of [
      [5000, CAMERA_ZOOM_MAX],
      [0.00005, CAMERA_ZOOM_MIN],
    ] as const) {
      const c = cam();
      const g = createGesture();
      applyPinch(spreadAt(mid, 50), c, g, SC, SR, mid.x, mid.y);
      applyPinch(spreadAt(mid, half2), c, g, SC, SR, mid.x, mid.y);
      expect(c.zoom, `越界腿钉到 ${expectZoom}`).toBe(expectZoom);
      const v = visCells(c, SC, SR);
      expect(v.w, '可见列格数 ≥ MIN_VISIBLE_CELLS').toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
      expect(v.h, '可见行格数 ≥ MIN_VISIBLE_CELLS').toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
      const copy = { ...c };
      clampCamera(copy, SC, SR);
      expect(copy, 'clampCamera 幂等').toEqual(c);
    }
  });

  it('B4 大盘（48×48）：中点贴屏边放大到 MAX、缩到 MIN、再拖到夹取生效 ⇒ ≥4 格且夹取帧恰 ≈ MIN_VISIBLE_CELLS、幂等', () => {
    const cols = 48;
    const rows = 48;
    const mid = { x: DESIGN_W - 1, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 };
    const c = cam();
    const g = createGesture();
    applyPinch(spreadAt(mid, 50), c, g, cols, rows, mid.x, mid.y);
    applyPinch(spreadAt(mid, 5000), c, g, cols, rows, mid.x, mid.y); // → MAX
    expect(c.zoom).toBe(CAMERA_ZOOM_MAX);
    let v = visCells(c, cols, rows);
    expect(v.w).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    expect(v.h).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    applyPinch(spreadAt(mid, 1), c, g, cols, rows, mid.x, mid.y); // → MIN
    expect(c.zoom).toBe(CAMERA_ZOOM_MIN);
    v = visCells(c, cols, rows);
    expect(v.w).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    expect(v.h).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    // 低倍下中点沿屏边继续平移 ⇒ 夹取生效帧贴边一侧可见 = 恰 4 格（焦点不保位被允许，clamp 优先）。
    for (let i = 1; i <= 4; i++) {
      const m = { x: mid.x + 60 * i, y: mid.y };
      applyPinch(spreadAt(m, 1), c, g, cols, rows, m.x, m.y);
      v = visCells(c, cols, rows);
      expect(v.w, `第 ${i} 帧仍 ≥4 格`).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
      expect(v.h).toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    }
    expect(v.w, '夹取生效帧贴边一侧可见 ≈ MIN_VISIBLE_CELLS').toBeCloseTo(MIN_VISIBLE_CELLS, 6);
    const copy = { ...c };
    clampCamera(copy, cols, rows);
    expect(copy, 'clampCamera 幂等').toEqual(c);
  });

  it('B5 先拖到边缘再焦点放大：applyPan(1e4,1e4) 停边后带中点放大到 MAX ⇒ 可见格数仍 ≥4（WXG-T-1100 对称腿）', () => {
    const cols = 13;
    const rows = 12;
    const c = cam();
    applyPan(1e4, 1e4, c, cols, rows); // 停在拖动允许的边缘（恰好 4 格）
    const mid = { x: DESIGN_W / 2 + 120, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 + 80 };
    const g = createGesture();
    applyPinch(spreadAt(mid, 50), c, g, cols, rows, mid.x, mid.y);
    applyPinch(spreadAt(mid, 5000), c, g, cols, rows, mid.x, mid.y);
    expect(c.zoom).toBe(CAMERA_ZOOM_MAX);
    const v = visCells(c, cols, rows);
    expect(v.w, 'X 向 ≥ MIN_VISIBLE_CELLS').toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    expect(v.h, 'Y 向 ≥ MIN_VISIBLE_CELLS').toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
  });
});

describe('[WXG-T-1155] 退单指对称分支与多轮重锚（真输入链）', () => {
  const t1155h = (key: string): Harness =>
    createBeadsHarness({ noAssemble: true, levels: [bigTestLevel()], saveKey: `wxgame.beads.test.${key}` });
  const bandMid = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
  /** 控制器只读面（state / glideSpeed / pinchDist0 同宿主 `_board`，私有读取判例）。 */
  const ctrlOf = (game: BeadsGame): { state: string; glideSpeed: number; pinchDist0: number } =>
    (game as unknown as { _board: { state: string; glideSpeed: number; pinchDist0: number } })._board;
  /** 进 pinching 的标准起手：owner 落带内 → 次指落下（落指点在 PUZZLE_BAND 带内 ⇒ 走 pressBoard）。 */
  const enterPinching = (h: Harness, p1: { x: number; y: number }, p2: { x: number; y: number }): void => {
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    gframe(h, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
  };

  it('C1 次指先抬（加强）：退指帧 camera 逐位等于上一帧、pinchDist0=0、state=panning', () => {
    const h = t1155h('t1155-c1');
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    const gl = ctrlOf(h.game);
    enterPinching(h, p1, p2);
    expect(gl.state).toBe('pinching');
    gframe(h, [{ id: 2, x: p2.x + 40, y: p2.y, phase: 'move' }]); // 张开 ⇒ zoom 必动
    const before = { ...cameraOf(h.game) };
    expect(before.zoom, '前置：本帧确实缩放过（⛔ 零跳断言空转）').not.toBe(1);
    gframe(h, [{ id: 2, x: p2.x + 40, y: p2.y, phase: 'up' }]);
    expect(cameraOf(h.game), '退指帧零跳').toEqual(before);
    expect(gl.pinchDist0, '退指即清锚').toBe(0);
    expect(gl.state).toBe('panning');
  });

  it('C2 主指先抬：⇒ idle、零派发；id=2 独走 ≥3 帧 camera 逐位不变（owner 不迁移）；id=2 抬后仍 idle 无 gliding', () => {
    const h = t1155h('t1155-c2');
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    enterPinching(h, p1, p2);
    gframe(h, [{ id: 2, x: p2.x + 40, y: p2.y, phase: 'move' }]);
    const frozen = { ...cameraOf(h.game) };
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'up' }]); // 主指先抬
    expect(gl.state, 'owner 抬 ⇒ idle（次指不接管）').toBe('idle');
    expect(h.count('board:selected')).toBe(ev0);
    for (let i = 1; i <= 3; i++) {
      gframe(h, [{ id: 2, x: p2.x + 40 + i * 30, y: p2.y, phase: 'move' }]);
      expect(cameraOf(h.game), `id=2 独走第 ${i} 帧零改动`).toEqual(frozen);
      expect(gl.state).toBe('idle');
    }
    gframe(h, [{ id: 2, x: p2.x + 130, y: p2.y, phase: 'up' }]);
    expect(gl.state).toBe('idle');
    expect(gl.glideSpeed, '无假惯性').toBe(0);
    expect(h.count('board:selected')).toBe(ev0);
  });

  it('C3 主指先抬后再落新指：id=3 成 owner 进 pendingTap；次帧（次指仍在场）进 pinching、锚帧 zoom 零跳', () => {
    const h = t1155h('t1155-c3');
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    const p3 = gscreen(h, DESIGN_W / 2 - 20, bandMid + 30);
    const gl = ctrlOf(h.game);
    enterPinching(h, p1, p2);
    gframe(h, [{ id: 2, x: p2.x + 40, y: p2.y, phase: 'move' }]);
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'up' }]);
    expect(gl.state).toBe('idle');
    const frozen = { ...cameraOf(h.game) };
    gframe(h, [{ id: 3, x: p3.x, y: p3.y, phase: 'down' }]);
    expect(gl.state, 'id=3 接管 owner ⇒ pendingTap').toBe('pendingTap');
    gframe(h, []); // 次指（id=2）仍在场
    expect(gl.state).toBe('pinching');
    expect(cameraOf(h.game), '重锚帧零跳').toEqual(frozen);
  });

  it('C4 多轮重锚：panning→pinching→panning→pinching→panning 两轮，锚/退帧零跳、第二轮比例相对第二轮锚、全程零派发、末次慢速抬手不进 gliding', () => {
    const h = t1155h('t1155-c4');
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p1.x + 20, y: p1.y, phase: 'move' }]);
    expect(gl.state).toBe('panning');
    // 第一轮捏合
    const pre1 = { ...cameraOf(h.game) };
    gframe(h, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
    expect(gl.state).toBe('pinching');
    expect(cameraOf(h.game), '锚帧 1 零跳').toEqual(pre1);
    gframe(h, [{ id: 2, x: p2.x + 30, y: p2.y, phase: 'move' }]);
    const mid1 = { ...cameraOf(h.game) };
    expect(mid1.zoom, '第一轮缩放生效').not.toBe(pre1.zoom);
    gframe(h, [{ id: 2, x: p2.x + 30, y: p2.y, phase: 'up' }]);
    expect(cameraOf(h.game), '退指帧 1 零跳').toEqual(mid1);
    expect(gl.state).toBe('panning');
    // 第二轮捏合（重锚）
    const pre2 = { ...cameraOf(h.game) };
    gframe(h, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
    expect(gl.state).toBe('pinching');
    expect(cameraOf(h.game), '锚帧 2 零跳').toEqual(pre2);
    // 第二轮比例：相对**第二轮锚定时的 zoom**（owner 在 p1.x+20 ⇒ dist0 = 100）。
    const d0 = Math.abs(p2.x - (p1.x + 20));
    const d1 = d0 + 20;
    const expected = pre2.zoom * (d1 / d0);
    expect(expected, '前置：不触上限').toBeLessThan(CAMERA_ZOOM_MAX);
    gframe(h, [{ id: 2, x: p2.x + 20, y: p2.y, phase: 'move' }]);
    expect(cameraOf(h.game).zoom, '第二轮 zoom = zoom0₂ × dist/dist0₂').toBeCloseTo(expected, 6);
    const mid2 = { ...cameraOf(h.game) };
    gframe(h, [{ id: 2, x: p2.x + 20, y: p2.y, phase: 'up' }]);
    expect(cameraOf(h.game), '退指帧 2 零跳').toEqual(mid2);
    expect(gl.state).toBe('panning');
    // 末次慢速抬手（无位移样本）⇒ 不进 gliding。
    gframe(h, [{ id: 1, x: p1.x + 20, y: p1.y, phase: 'up' }]);
    expect(gl.state, '末次慢速抬手不进 gliding').toBe('idle');
    expect(gl.glideSpeed).toBe(0);
    expect(h.count('board:selected'), '全程零派发').toBe(ev0);
  });

  it('C5 次指落下次帧即抬：1 帧 pinching（锚帧零跳）→ 次帧抬 ⇒ panning；owner 抬手零派发', () => {
    const h = t1155h('t1155-c5');
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    enterPinching(h, p1, p2);
    expect(gl.state).toBe('pinching');
    const anchored = { ...cameraOf(h.game) };
    expect(anchored.zoom, '锚帧零跳（恒等档）').toBe(1);
    gframe(h, [{ id: 2, x: p2.x, y: p2.y, phase: 'up' }]);
    expect(gl.state).toBe('panning');
    expect(cameraOf(h.game)).toEqual(anchored);
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'up' }]);
    expect(h.count('board:selected'), 'owner 抬手零派发').toBe(ev0);
    expect(gl.state).toBe('idle');
  });

  it('C6 次指同帧落下并抬起（现行为钉住，Q3 裁定 2026-12-03）：isDown2=false、state 保持 pendingTap、camera 不变；owner 原地抬手提交 1 次 tap（对照腿事件增量一致）', () => {
    const h = t1155h('t1155-c6');
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    const taps0 = h.game.tapsThisLevel;
    const cam0 = { ...cameraOf(h.game) };
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    gframe(h, [
      { id: 2, x: p2.x, y: p2.y, phase: 'down' },
      { id: 2, x: p2.x, y: p2.y, phase: 'up' },
    ]);
    expect(h.services.input.snapshot.isDown2, '同帧 down+up ⇒ 快照看不到次指').toBe(false);
    expect(gl.state, '仍 pendingTap（⛔ 不回 pinching）').toBe('pendingTap');
    expect(cameraOf(h.game)).toEqual(cam0);
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, 'owner 原地抬手提交 1 次 tap（现行为钉住）').toBe(taps0 + 1);
    const selDelta = h.count('board:selected') - ev0;
    // 对照腿：同夹具同点单指 tap（⛔ 依赖格内具体珠色，只比事件增量）。
    const h2 = t1155h('t1155-c6-ref');
    const ev0b = h2.count('board:selected');
    const taps0b = h2.game.tapsThisLevel;
    gframe(h2, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    gframe(h2, [{ id: 1, x: p1.x, y: p1.y, phase: 'up' }]);
    expect(h2.game.tapsThisLevel - taps0b, '对照腿同样提交 1 次 tap').toBe(1);
    expect(h2.count('board:selected') - ev0b, '两腿 board:selected 增量一致').toBe(selDelta);
  });
});

describe('[WXG-T-1155] 非 PLAYING 相位（D3 因 Q2 裁定为 bug 移出本单）', () => {
  const t1155h = (key: string): Harness =>
    createBeadsHarness({ noAssemble: true, levels: [bigTestLevel()], saveKey: `wxgame.beads.test.${key}` });
  const bandMid = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
  const ctrlOf = (game: BeadsGame): { state: string; glideSpeed: number } =>
    (game as unknown as { _board: { state: string; glideSpeed: number } })._board;

  it('D1 onPause 后双指 down/move：state=idle、camera 逐位不变', () => {
    const h = t1155h('t1155-d1');
    const gl = ctrlOf(h.game);
    h.game.onPause();
    expect(h.game.phase).toBe('paused');
    // 落点取暂停面板盘左外（盘板 x∈[95,655]）⇒ 必不落在任何面板按钮上（防误点「继续」）。
    const mid = { x: 40, y: bandMid };
    for (const b of pausePanelLayout('normal').buttons) {
      expect(rectContains(b.rect, mid.x, mid.y), `落点须避开面板按钮 ${b.id}`).toBe(false);
    }
    const p1 = gscreen(h, mid.x, mid.y);
    const p2 = gscreen(h, mid.x + 80, mid.y);
    const cam0 = { ...cameraOf(h.game) };
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    expect(gl.state, '非 PLAYING 起手不进 pendingTap').toBe('idle');
    gframe(h, [{ id: 2, x: p2.x, y: p2.y, phase: 'down' }]);
    gframe(h, [
      { id: 1, x: p1.x + 30, y: p1.y, phase: 'move' },
      { id: 2, x: p2.x + 30, y: p2.y, phase: 'move' },
    ]);
    expect(gl.state).toBe('idle');
    expect(cameraOf(h.game), '非 PLAYING 双指全程相机零改动').toEqual(cam0);
  });

  it('D2 PLAYING 中拖动、切 PAUSED 后原地抬手：零派发、不进 gliding、camera 逐位不变（step 非 PLAYING 清速）', () => {
    const h = t1155h('t1155-d2');
    const gl = ctrlOf(h.game);
    const ev0 = h.count('board:selected');
    const p = gscreen(h, DESIGN_W / 2, bandMid);
    // 既有 flingRight 是 [WXG-T-1148] 段局部函数 ⇒ 本段另写同节奏腿（每帧 +40 屏幕 px × 4 帧）。
    expect(40, '前置：节奏越 tap 阈 ⇒ 进 panning').toBeGreaterThan(BOARD_TAP_MOVE_THRESHOLD);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    let x = p.x;
    for (let i = 0; i < 4; i++) {
      x += 40;
      gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
    }
    expect(gl.state).toBe('panning');
    h.game.onPause();
    expect(h.game.phase).toBe('paused');
    const camPaused = { ...cameraOf(h.game) };
    gframe(h, [{ id: 1, x, y: p.y, phase: 'up' }]); // 不移动直接抬手
    gframe(h, []);
    gframe(h, []);
    expect(h.count('board:selected'), '抬手零派发').toBe(ev0);
    expect(gl.state, 'endGesture 可能瞬时置 gliding，但 step 非 PLAYING 清速 ⇒ 后续帧不在 gliding').not.toBe('gliding');
    expect(cameraOf(h.game), '暂停期相机逐位不变').toEqual(camPaused);
  });
});

describe('[WXG-T-1148] 惯性平移 Gliding + BrakeSwallow 刹停 + 退单指防抖', () => {
  const harness = (key: string): Harness =>
    createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: `wxgame.beads.test.${key}` });

  /** 快速甩盘（右向）→ 抬手 ⇒ 进入滑行。返回 harness。 */
  function flingRight(h: Harness): void {
    const p = gscreen(h, DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    let x = p.x;
    for (let i = 0; i < 4; i++) {
      x += 40;
      gframe(h, [{ id: 1, x, y: p.y, phase: 'move' }]);
    }
    gframe(h, [{ id: 1, x, y: p.y, phase: 'up' }]);
  }

  it('甩动抬手 ⇒ 盘面继续滑行并自行收敛；慢拖抬手 ⇒ 零自造位移', () => {
    const h = harness('cam-glide');
    flingRight(h);
    const gl = gestureOf(h.game);
    expect(gl.state, '快甩抬手应进 Gliding').toBe('gliding');
    const x0 = cameraOf(h.game).offsetX;
    gframe(h, []);
    gframe(h, []);
    expect(cameraOf(h.game).offsetX - x0, '滑行推进（⛔ 零惯性即红）').toBeGreaterThan(2);
    for (let i = 0; i < 300; i++) gframe(h, []); // v0≈2400 → V_STOP=12 需 KEEP=0.12 衰减 ≈2.5s（150 帧），留余量
    const conv = cameraOf(h.game).offsetX;
    gframe(h, []);
    expect(cameraOf(h.game).offsetX).toBeCloseTo(conv, 9);
    expect(gl.state, '衰减到 vStop 收敛回 idle').toBe('idle');

    // 慢拖腿：越阈后 4 帧微速（≈30 设计px/s < FLICK_V_MIN）⇒ 抬手零滑行。
    const h2 = harness('cam-glide-slow');
    const p = gscreen(h2, DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2);
    gframe(h2, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    let x = p.x;
    for (let i = 0; i < 5; i++) {
      x += i === 0 ? 10 : 0.5;
      gframe(h2, [{ id: 1, x, y: p.y, phase: 'move' }]);
    }
    gframe(h2, [{ id: 1, x, y: p.y, phase: 'up' }]);
    expect(gestureOf(h2.game).state, '慢拖抬手不进惯性').toBe('idle');
    const sx = cameraOf(h2.game).offsetX;
    gframe(h2, []);
    expect(cameraOf(h2.game).offsetX).toBeCloseTo(sx, 9);
  });

  it('滑行中短按即放 = 刹停吞 tap：零选取、速度清零、不再起飞', () => {
    const h = harness('cam-brake');
    flingRight(h);
    const gl = gestureOf(h.game);
    expect(gl.state).toBe('gliding');
    gframe(h, []); // 让滑行推一两帧（速度仍 > CAMERA_BRAKE_V）
    gframe(h, []);
    const p = gscreen(h, DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    expect(gl.state, '高速按下 ⇒ BrakeSwallow').toBe('brakeSwallow');
    expect(gl.glideSpeed, '刹停帧速度清零').toBe(0);
    const evBefore = h.count('board:selected');
    gframe(h, [{ id: 1, x: p.x + 3, y: p.y + 3, phase: 'up' }]); // 未越 8 阈 ⇒ 吞 tap
    expect(h.count('board:selected'), 'BrakeSwallow 抬手零派发（⛔ 零误选）').toBe(evBefore);
    expect(gl.state).toBe('idle');
    const x1 = cameraOf(h.game).offsetX;
    gframe(h, []);
    gframe(h, []);
    expect(cameraOf(h.game).offsetX, '吞 tap 后不得二次起飞').toBeCloseTo(x1, 9);
  });

  it('双指退单指 ⇒ 强制 Panning 重锚，续拖抬手零误点（⛔ 不回 PendingTap）', () => {
    const h = harness('cam-pinch-exit');
    const mid = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    const p1 = gscreen(h, DESIGN_W / 2 - 60, mid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, mid);
    const gl = gestureOf(h.game);
    const ev0 = h.count('board:selected');
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'down' }]);
    // 次指落下 + 拉开 ⇒ Pinching
    gframe(h, [
      { id: 1, x: p1.x, y: p1.y, phase: 'move' },
      { id: 2, x: p2.x, y: p2.y, phase: 'down' },
    ]);
    expect(gl.state, '双指在场 = pinching').toBe('pinching');
    gframe(h, [{ id: 2, x: p2.x + 30, y: p2.y, phase: 'move' }]);
    // 次指先抬 ⇒ 退单指：强制 panning（绝不 pendingTap）
    gframe(h, [{ id: 2, x: p2.x + 30, y: p2.y, phase: 'up' }]);
    expect(gl.state, '退单指 = panning 重锚').toBe('panning');
    expect(h.count('board:selected'), '退指帧零派发').toBe(ev0);
    // 续拖再抬手 ⇒ 全程不误选
    const ox = cameraOf(h.game).offsetX;
    gframe(h, [{ id: 1, x: p1.x + 20, y: p1.y, phase: 'move' }]);
    expect(Math.abs(cameraOf(h.game).offsetX - ox), '续拖即平移（无缝接力）').toBeGreaterThan(1);
    gframe(h, [{ id: 1, x: p1.x + 20, y: p1.y, phase: 'up' }]);
   expect(h.count('board:selected'), '捏合链抬手零误点').toBe(ev0);
  });
});

// ─── WXG-T-1148 S2 ────────────────────────────────────────────────────────────

describe('[WXG-T-1148 S2] countEmptyColorRun（智能放行纯函数判据）', () => {
  it('≥4 连通同色空区 → count ≥ RELEASE_CELLS', () => {
    // 6x5: 前两行前三列 colorIdx=1 → 6 格 8-连通 ≥ 4
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ pattern: ['111223', '111223', '123123', '123123', '123123'] })],
      saveKey: 'wxgame.beads.test.s2-run4',
    });
    expect(
      countEmptyColorRun(h.game.grid, 0, 0, 1, ZOOM_FOCUS_RELEASE_CELLS),
    ).toBeGreaterThanOrEqual(ZOOM_FOCUS_RELEASE_CELLS);
  });

  it('孤立同色（周围异色） → count < RELEASE_CELLS', () => {
    // cell(0,0)='1', (0,1)='2', (1,0)='2', (1,1)='3' → 无相邻 '1'
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ pattern: ['123123', '231323', '312123', '123123', '123123'] })],
      saveKey: 'wxgame.beads.test.s2-iso',
    });
    expect(
      countEmptyColorRun(h.game.grid, 0, 0, 1, ZOOM_FOCUS_RELEASE_CELLS),
    ).toBeLessThan(ZOOM_FOCUS_RELEASE_CELLS);
  });

  it('filled 格 → 0（不满足 empty 前提）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ pattern: ['111223', '111223', '123123', '123123', '123123'] })],
      saveKey: 'wxgame.beads.test.s2-fil',
    });
    h.game.grid.fill(0, 0); // state → 'filled'
    expect(
      countEmptyColorRun(h.game.grid, 0, 0, 1, ZOOM_FOCUS_RELEASE_CELLS),
    ).toBe(0);
  });
});

describe('[WXG-T-1148 S2] 低倍 tap → 220ms ease-out 聚焦动画', () => {
  const s2h = (key: string): Harness =>
    createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: `wxgame.beads.test.${key}` });

  it('pitch < 22 → 聚焦吞 tap、动画终态 zoom→TARGET、focusActive 归 false', () => {
    const h = s2h('s2-focus');
    const c = cameraOf(h.game);
    c.zoom = 0.6; // pitch = 32×0.6 = 19.2 < 22
    (h.game as unknown as { _recomputeLayout(): void })._recomputeLayout();
    const mid = { x: DESIGN_W / 2, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 };
    const p = gscreen(h, mid.x, mid.y);
    const ev0 = h.count('board:selected');
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    expect(h.count('board:selected'), '低倍聚焦吞 tap（零选中）').toBe(ev0);
    const board = (h.game as unknown as { _board: { _focusActive: boolean } })._board;
    expect(board._focusActive, '聚焦动画已启动').toBe(true);
    // 推进 > 220ms（≈ 14 帧）
    const frames = Math.ceil(ZOOM_FOCUS_MS / 1000 / STEP_S) + 2;
    for (let i = 0; i < frames; i++) gframe(h, []);
    expect(board._focusActive, '动画自然结束').toBe(false);
    expect(c.zoom, '终态 ≈ TARGET').toBeCloseTo(ZOOM_FOCUS_TARGET, 2);
  });

  it('pitch ≥ 22（zoom=1） → 聚焦不触发（tap 交 handleTap）', () => {
    const h = s2h('s2-pass');
    // identity camera zoom=1 → pitch=32 > 22 → gate 不触发
    // 制造错位珠使 board:selected 可触发: fill(2,2, wrongColor) → misplaced
    h.game.grid.fill(2, 2, 2); // cell(2,2) colorIdx=3, bead=2 → misplaced
    const mid = { x: DESIGN_W / 2, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 };
    const p = gscreen(h, mid.x, mid.y);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    const board = (h.game as unknown as { _board: { _focusActive: boolean } })._board;
    expect(board._focusActive, '非低倍 → 聚焦不触发').toBe(false);
    expect(h.count('board:selected'), '非低倍 ⇒ tap 到达 handleTap').toBeGreaterThan(0);
  });
});

describe('[WXG-T-1148 S2] 聚焦动画中手势打断 → snap 取目标', () => {
  it('新按下 ⇒ focusActive 清零、相机一步到位', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.s2-snap' });
    const c = cameraOf(h.game);
    c.zoom = 0.6;
    (h.game as unknown as { _recomputeLayout(): void })._recomputeLayout();
    const mid = { x: DESIGN_W / 2, y: (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 };
    const p = gscreen(h, mid.x, mid.y);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    const board = (h.game as unknown as { _board: { _focusActive: boolean; _focusTo: { zoom: number } } })._board;
    expect(board._focusActive).toBe(true);
    const targetZoom = board._focusTo.zoom;
    // 推进 2 帧（动画中段）
    gframe(h, []);
    gframe(h, []);
    expect(board._focusActive, '打断前仍 active').toBe(true);
    // 新按下 → pressBoard → _snapFocus
    const p2 = gscreen(h, DESIGN_W / 2 + 40, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 + 20);
    gframe(h, [{ id: 1, x: p2.x, y: p2.y, phase: 'down' }]);
    expect(board._focusActive, '打断后聚焦停止').toBe(false);
    expect(c.zoom, '相机 snap 到目标').toBeCloseTo(targetZoom, 6);
  });
});

// ─── WXG-T-1148 S3 · 全景/返回记忆胶囊 + 屏外方向箭头 ───────────────────────

describe('[WXG-T-1148 S3] 全景/返回记忆胶囊', () => {
  const cols = 22;
  const rows = 17;
  const pattern = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => String(((r + c) % 3) + 1)).join(''),
  );
  const s3h = (key: string): Harness =>
    createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ cols, rows, pattern })],
      saveKey: `wxgame.beads.test.${key}`,
    });
  const capsule = (): { x: number; y: number } => ({ x: 658 + 36, y: 466 + 24 });
  const tapDesign = (h: Harness, x: number, y: number): void => {
    // 生产每帧渲染前读 snapshot ⇒ refreshNavigation；夹具显式复现该推进点，
    // 避免 setZoom() 后尚未投影导航态就点击，把测试顺序误判为实现缺陷。
    void h.game.snapshot;
    const p = gscreen(h, x, y);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
  };
  const advance = (h: Harness, ms: number): void => {
    const frames = Math.ceil(ms / 1000 / STEP_S) + 1;
    for (let i = 0; i < frames; i++) gframe(h, []);
  };

  it('fit+0.1 滞回显隐；点击胶囊记忆视角、220ms 回 fit，且不计玩法点击', () => {
    const h = s3h('s3-panorama');
    const board = (h.game as unknown as { _board: { setZoom(z: number): void } })._board;
    const c = cameraOf(h.game);
    const fit = computeFitZoom(cols, rows, h.game.grid.contentColSpan());
    board.setZoom(fit);
    expect(h.game.snapshot.panoramaMode, 'fit 档隐藏').toBe(0);
    board.setZoom(fit + PANORAMA_SHOW_DELTA + 1e-6);
    expect(h.game.snapshot.panoramaMode, '越过 0.1 滞回显示').toBe(1);
    c.offsetX = 37;
    c.offsetY = -19;
    board.setZoom(fit + 0.3);
    const taps = h.game.tapsThisLevel;
    const selected = h.count('board:selected');
    const p = capsule();
    tapDesign(h, p.x, p.y);
    expect(h.game.snapshot.panoramaMode, '进入全景 ⇒ 胶囊切返回').toBe(2);
    expect(h.game.tapsThisLevel, '相机按钮不计玩法点击').toBe(taps);
    expect(h.count('board:selected'), '相机按钮不落盘').toBe(selected);
    advance(h, 220);
    expect(c.zoom).toBeCloseTo(fit, 6);
    expect(c.offsetX).toBeCloseTo(0, 6);
    expect(c.offsetY).toBeCloseTo(computeFitOffsetY(rows, fit, h.game.grid), 6);
  });

  it('返回记忆 4 秒过期；远区点击立即取消', () => {
    const h = s3h('s3-panorama-ttl');
    const c = cameraOf(h.game);
    const fit = computeFitZoom(cols, rows, h.game.grid.contentColSpan());
    c.zoom = fit + 0.3;
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(c.zoom);
    const p = capsule();
    tapDesign(h, p.x, p.y);
    advance(h, 220);
    expect(h.game.snapshot.panoramaMode).toBe(2);
    advance(h, 4000);
    expect(h.game.snapshot.panoramaMode, 'TTL 到期回隐藏').toBe(0);

    // TTL 到期只清记忆，不改变当前 fit 视角 ⇒ 必须先重新放大，入口才会按通用规则出现。
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(fit + 0.3);
    tapDesign(h, p.x, p.y);
    expect(h.game.snapshot.panoramaMode, '重新进入全景').toBe(2);
    tapDesign(h, DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2);
    expect(h.game.snapshot.panoramaMode, '远区点击取消返回记忆').toBe(0);
  });

  it('再点返回飞回记忆点，完成后清记忆；换关复位清空', () => {
    const h = s3h('s3-panorama-return');
    const c = cameraOf(h.game);
    const fit = computeFitZoom(cols, rows, h.game.grid.contentColSpan());
    c.zoom = fit + 0.35;
    c.offsetX = 41;
    c.offsetY = -23;
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(c.zoom);
    const memory = { zoom: c.zoom, ox: c.offsetX, oy: c.offsetY };
    const p = capsule();
    tapDesign(h, p.x, p.y);
    advance(h, 220);
    tapDesign(h, p.x, p.y);
    advance(h, 400);
    expect(c.zoom).toBeCloseTo(memory.zoom, 6);
    expect(c.offsetX).toBeCloseTo(memory.ox, 6);
    expect(c.offsetY).toBeCloseTo(memory.oy, 6);
    expect(h.game.snapshot.panoramaMode, '返回完成清记忆 ⇒ 仍放大，恢复全景入口').toBe(1);

    tapDesign(h, p.x, p.y);
    expect(h.game.snapshot.panoramaMode).toBe(2);
    h.game.goToLevel(0);
    expect(h.game.snapshot.panoramaMode, '换关不留全景记忆').toBe(0);
  });

  it('reduceMotion 开启时全景/返回瞬时到位', () => {
    const h = s3h('s3-panorama-reduce');
    (h.game as unknown as { _settings: { values: { reduceMotion: boolean } } })._settings.values.reduceMotion = true;
    const c = cameraOf(h.game);
    const fit = computeFitZoom(cols, rows, h.game.grid.contentColSpan());
    c.zoom = fit + 0.3;
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(c.zoom);
    const p = capsule();
    tapDesign(h, p.x, p.y);
    expect(c.zoom, '全景无动画').toBeCloseTo(fit, 6);
    tapDesign(h, p.x, p.y);
    expect(c.zoom, '返回无动画').toBeCloseTo(fit + 0.3, 6);
  });
});

describe('[WXG-T-1148 S3] 屏外方向箭头', () => {
  const cols = 30;
  const rows = 30;
  const target = { row: 15, col: 15 };
  const pattern = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => String(((r + c) % 3) + 1)).join(''),
  );
  const arrowH = (key: string): Harness => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ cols, rows, pattern })],
      saveKey: `wxgame.beads.test.${key}`,
    });
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r !== target.row || c !== target.col) h.game.grid.fill(r, c, 1);
      }
    }
    const slot = h.game.giveTrayBead(1);
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(h.game.selectTraySlot(slot)).toBe(true);
    return h;
  };

  it('仅当全部目标在屏外时显示；箭头贴在盘面带内缩 28dp 边界且用目标色', () => {
    const h = arrowH('s3-arrow');
    const c = cameraOf(h.game);
    c.zoom = 2;
    c.offsetX = 1000;
    c.offsetY = -1000;
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(2);
    const snap = h.game.snapshot;
    expect(snap.offscreenArrowVisible, '唯一目标已移出屏 ⇒ 显示箭头').toBe(true);
    expect(snap.offscreenArrowColorIdx, '箭头颜色 = 选中目标色').toBe(1);
    // `[WXG-T-1154 · P1-8]` 锚框改**可视盘面带** `PUZZLE_BAND` 内缩 28（旧整屏高把
    // HUD/托盘带误算可视区）。
    const edge = [
      Math.abs(snap.offscreenArrowX - 28),
      Math.abs(snap.offscreenArrowX - (DESIGN_W - 28)),
      Math.abs(snap.offscreenArrowY - (PUZZLE_BAND.yMin + 28)),
      Math.abs(snap.offscreenArrowY - (PUZZLE_BAND.yMax - 28)),
    ];
    expect(Math.min(...edge), '箭头中心落在盘面带四边内缩 28dp').toBeLessThan(1e-6);
  });

  it('点击箭头 240ms 平移居中目标，且不计玩法点击', () => {
    const h = arrowH('s3-arrow-center');
    const c = cameraOf(h.game);
    c.zoom = 2;
    c.offsetX = 1000;
    c.offsetY = -1000;
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(2);
    const snap = h.game.snapshot;
    expect(snap.offscreenArrowVisible).toBe(true);
    const taps = h.game.tapsThisLevel;
    const p = gscreen(h, snap.offscreenArrowX, snap.offscreenArrowY);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '箭头按钮不计玩法点击').toBe(taps);
    for (let i = 0; i < 16; i++) gframe(h, []);
    const layout = gridLayoutFor(cols, rows, c);
    expect(layout.colCenterX(target.col)).toBeCloseTo(DESIGN_W / 2, 4);
    // `[WXG-T-1154 · P1-8]` 居中基准 = 盘面带中心（⛔ 整屏高）。
    expect(layout.rowCenterY(target.row)).toBeCloseTo((PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2, 4);
    expect(h.game.snapshot.offscreenArrowVisible, '目标居中后箭头隐藏').toBe(false);
  });
});

describe('[WXG-T-1396] 单遍离屏箭头三态与导航脏键缓存', () => {
  const cols = 30;
  const rows = 30;
  const pattern = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => String(((r + c) % 3) + 1)).join(''),
  );
  const mkH = (key: string): Harness =>
    createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ cols, rows, pattern })],
      saveKey: `wxgame.beads.test.${key}`,
    });
  const selectColor1 = (h: Harness): void => {
    const slot = h.game.giveTrayBead(1);
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(h.game.selectTraySlot(slot)).toBe(true);
  };
  const setCam = (h: Harness, zoom: number, ox: number, oy: number): void => {
    const c = cameraOf(h.game);
    c.zoom = zoom;
    c.offsetX = ox;
    c.offsetY = oy;
    (h.game as unknown as { _board: { setZoom(z: number): void } })._board.setZoom(zoom);
  };

  it('① 带内有同色 empty ⇒ 箭头不亮', () => {
    const h = mkH('d1-arrow-inband-empty');
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 15 && c === 15) continue;
        h.game.grid.fill(r, c, 1);
      }
    }
    selectColor1(h);
    setCam(h, 2, 0, 0); // 盘心在带内 ⇒ 唯一同色空格 (15,15) 在带内
    expect(h.game.snapshot.offscreenArrowVisible).toBe(false);
  });

  it('② 0 空格 + 屏外挡路豆 ⇒ 指向最近挡路豆（颜色用选中色）', () => {
    const h = mkH('d1-arrow-blocker');
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        h.game.grid.fill(r, c, 1);
      }
    }
    expect(h.game.grid.setBead(15, 15, 2)).toBe(true); // 底色 1、珠色 2 ⇒ 错位挡路豆
    selectColor1(h);
    setCam(h, 2, 1000, -1000);
    const snap = h.game.snapshot;
    expect(snap.offscreenArrowVisible).toBe(true);
    expect(snap.offscreenArrowColorIdx).toBe(1);
  });

  it('③ 带内挡路豆 + 屏外同色空格 ⇒ 仍指向屏外最近 empty 空格（不被带内挡路豆误短路）', () => {
    const h = mkH('d1-arrow-blocker-vs-empty');
    setCam(h, 2, 1000, -1000);
    const c = cameraOf(h.game);
    const layout = gridLayoutFor(cols, rows, c);
    const cx = DESIGN_W / 2;
    const cy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    const targetX = layout.colCenterX(15);
    const targetY = layout.rowCenterY(15);
    const targetAngle = Math.atan2(targetY - cy, targetX - cx);
    // 带内找一个与目标方向差异最大的 1 色格作挡路豆（几何一律从 gridLayoutFor 取数，K-085）
    let pick = { row: -1, col: -1 };
    let bestDiff = -1;
    for (let r = 0; r < rows; r++) {
      for (let cc = 0; cc < cols; cc++) {
        if (r === 15 && cc === 15) continue;
        if (((r + cc) % 3) + 1 !== 1) continue;
        const x = layout.colCenterX(cc);
        const y = layout.rowCenterY(r);
        if (!(x >= 0 && x <= DESIGN_W && y >= PUZZLE_BAND.yMin && y <= PUZZLE_BAND.yMax)) continue;
        const ang = Math.atan2(y - cy, x - cx);
        let diff = Math.abs(ang - targetAngle);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        if (diff > bestDiff) {
          bestDiff = diff;
          pick = { row: r, col: cc };
        }
      }
    }
    expect(pick.row, '前置：带内存在可作挡路豆的 1 色格').toBeGreaterThanOrEqual(0);
    for (let r = 0; r < rows; r++) {
      for (let cc = 0; cc < cols; cc++) {
        if (r === 15 && cc === 15) continue; // 屏外同色空格（底色 1）
        h.game.grid.fill(r, cc, 1);
      }
    }
    expect(h.game.grid.setBead(pick.row, pick.col, 2)).toBe(true); // 带内挡路豆
    selectColor1(h);
    const snap = h.game.snapshot;
    expect(snap.offscreenArrowVisible).toBe(true);
    expect(snap.offscreenArrowColorIdx).toBe(1);
    // 方向 = 指向屏外空格（而非带内挡路豆）
    expect(Math.cos(snap.offscreenArrowAngle - targetAngle)).toBeCloseTo(1, 6);
  });

  it('导航脏键缓存：稳态连续取快照 O(1) 早退（不扫盘），改盘后立即重算', () => {
    const h = mkH('d1-nav-cache');
    setCam(h, 2, 1000, -1000);
    void h.game.snapshot;
    const spy = vi.spyOn(h.game.grid, 'cell');
    const again = h.game.snapshot;
    expect(spy).not.toHaveBeenCalled(); // 脏键全等 ⇒ 导航早退
    expect(again).toBe(h.game.snapshot);
    h.game.grid.fill(0, 0, 1); // 版本自增 ⇒ 缓存失效
    h.game.snapshot;
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('mock 兼容：grid 未提供 version / idleHintCount > 0 / !playing / 换盘 / resetForAssembly 均穿透重算', () => {
    const mcols = 6;
    const mrows = 5;
    const cells = Array.from({ length: mrows * mcols }, (_, i) => ({
      state: 'filled' as const,
      colorIdx: (i % 3) + 1,
      beadColorIdx: (i % 3) + 1,
      void: false,
    }));
    cells[0]!.beadColorIdx = (cells[0]!.colorIdx % 3) + 1; // 唯一错位珠（残局扫描门开）
    const mkGrid = (withVersion: boolean, version: number) => {
      let cellCalls = 0;
      const grid = {
        rows: mrows,
        cols: mcols,
        misplacedCount: 1,
        contentColSpan: () => mcols,
        cell: (r: number, cc: number) => {
          cellCalls++;
          return cells[r * mcols + cc];
        },
        ...(withVersion ? { version } : {}),
      };
      return { grid, cellCalls: () => cellCalls };
    };
    const cam: BoardCamera = { zoom: 3, offsetX: 0, offsetY: 0 };
    let current = mkGrid(true, 1);
    let playing = true;
    let idleCount = 0;
    const host: BoardCameraHost = {
      get grid() {
        return current.grid as unknown as BeadGrid;
      },
      get playing() {
        return playing;
      },
      get layout() {
        return gridLayoutFor(mcols, mrows, cam);
      },
      reduceMotion: false,
      selectedColor: () => -1,
      selectedIdleFired: () => false,
      idleHintCount: () => idleCount,
      idleHintPick: () => ({ row: 2, col: 2, colorIdx: 1, slot: -1 }) as never,
      trayHoldingCount: () => 0,
      handleTap: () => {},
      layoutChanged: () => {},
    };
    const board = new BoardCameraController(host);
    const bc = board.camera as BoardCamera;
    bc.zoom = 3;
    bc.offsetX = 0;
    bc.offsetY = 0;

    // 有 version 且输入不变 ⇒ 第二次早退不扫盘
    board.refreshNavigation();
    const first = current.cellCalls();
    expect(first).toBeGreaterThan(0);
    board.refreshNavigation();
    expect(current.cellCalls()).toBe(first);

    // 版本变化 ⇒ 立即重算
    current = mkGrid(true, 2);
    board.refreshNavigation();
    expect(current.cellCalls()).toBeGreaterThan(0);

    // idleHintCount > 0 ⇒ 视为脏（不早退）
    current = mkGrid(true, 2);
    idleCount = 1;
    board.refreshNavigation();
    const idleFirst = current.cellCalls();
    board.refreshNavigation();
    expect(current.cellCalls()).toBeGreaterThan(idleFirst);
    idleCount = 0;

    // !playing ⇒ 复位缓存；回到 playing 后重算
    current = mkGrid(true, 2);
    playing = false;
    board.refreshNavigation();
    playing = true;
    board.refreshNavigation();
    expect(current.cellCalls()).toBeGreaterThan(0);

    // 换盘实例（同版本号）⇒ 重算
    current = mkGrid(true, 2);
    board.refreshNavigation();
    expect(current.cellCalls()).toBeGreaterThan(0);

    // resetForAssembly 复位缓存
    current = mkGrid(true, 2);
    board.refreshNavigation();
    const beforeReset = current.cellCalls();
    board.resetForAssembly();
    bc.zoom = 3;
    bc.offsetX = 0;
    bc.offsetY = 0;
    board.refreshNavigation();
    expect(current.cellCalls()).toBeGreaterThan(beforeReset);

    // grid.version === undefined（mock 兼容）⇒ 每帧穿透重算、不崩溃
    current = mkGrid(false, 1);
    board.refreshNavigation();
    const mockFirst = current.cellCalls();
    expect(mockFirst).toBeGreaterThan(0);
    board.refreshNavigation();
    expect(current.cellCalls()).toBeGreaterThan(mockFirst);
  });
});

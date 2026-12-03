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
import { describe, expect, it } from 'vitest';
import {
  applyPinch,
  applyPan,
  clampCamera,
  createGesture,
  resetCamera,
  fitCamera,
  computeFitZoom,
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
import { STAGE_PATTERN_POOL } from '../src/config/levels.js';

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
    expect(c.offsetY).toBe(0);
  });
  it('`[WXG-T-1056]` fit 基准 = **内容列跨度**（墨界钉托盘）：30 列盘四周各 3 空列 ⇒ 墨 24 列口径放大', () => {
    // 用户 2026-11-25 真机裁「初始盘面偏小，缩放比例不对」（L9 曼陀罗名义 30×30、墨 24×24）：
    // 旧口径按名义列钉托盘 ⇒ 空边进比例，圆图案只占托盘宽 80%。新口径同选关格 T-1055 / 详情 T-1052。
    const fNom = computeFitZoom(30, 30);
    const fInk = computeFitZoom(30, 30, 24);
    expect(fInk).toBeCloseTo(TRAY_PANEL_WIDTH / (24 * BEAD_PITCH - BEAD_GAP), 12);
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
    // 越列一档必缩；行数不参与 fit（v1.65 高度腿退役，新长盘初屏上下溢出：带外行
    // 照画 + 平移拖动可见（上限口径见 clampCamera 族），v1.67/68）。
    expect(computeFitZoom(TOP_COLS + 1, TOP_ROWS)).toBeLessThan(1);
    expect(computeFitZoom(TOP_COLS, TOP_ROWS + 1)).toBe(computeFitZoom(TOP_COLS, TOP_ROWS));
    expect(computeFitZoom(TOP_COLS, 40)).toBe(computeFitZoom(TOP_COLS, TOP_ROWS));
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
  expect(c.zoom).toBe(computeFitZoom(game.grid.cols, game.grid.rows));
  expect(c.offsetX).toBe(0);
  expect(c.offsetY).toBe(0);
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
    expect(cameraOf(h.game).zoom, '初始 zoom 按内容列跨度（24）钉托盘，⛔ 名义 30 列摊薄').toBe(
      computeFitZoom(30, 30, 24),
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
    loadStageForTest(h.game, 7);
    const stage7 = STAGE_PATTERN_POOL[7 % STAGE_PATTERN_POOL.length]!;
    expect(h.game.grid.cols).toBe(stage7[0]!.length);
    expect(h.game.grid.rows).toBe(stage7.length);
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
    expect(c.offsetY).toBeCloseTo(0, 6);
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

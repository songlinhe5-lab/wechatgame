/**
 * G3 `vfx_powerup_sweep` / G4 `vfx_complete_wave` — 场景级动效（WXG-T-146 · T-128 落码②）。
 *
 * 规格正本：`art/assets-spec.md` §1.6.3（扫光）/ §1.6.4（过关波浪，含 **层序死结论** 联动）。
 * 毫秒真源：`design/ux/ux-spec.md` §5「道具生效 400ms」「过关庆祝 800ms + 20ms/列」。
 *
 * 三层判据各管一段，互不越界：
 *   ① 包络 = `scene-vfx.ts` 纯函数（无状态、无命令）；
 *   ② 观感 = `buildBeadsFrame` 命令层（L5：视图只读快照）；
 *   ③ 时序 = game 侧计时槽与 **裁定 1 的面板延迟门**（表现层不持状态 ⇒ 门只能在 game 侧）。
 */

import { describe, it, expect } from 'vitest';
import { RenderModelBuilder, type DrawCommand, type RectCommand } from '@wxgame/framework';
import {
  BEAD_CELL,
  BEAD_DRAW_INSET,
  BEAD_PITCH,
  CLEAR_PANEL_DELAY_MS,
  FLIGHT_TRAY_TO_BOARD_MS,
  FOCUS_RING_STYLES,
  IRON_REDUCE_MOTION_MS,
  HUD_BAND,
  SELECT_LIFT_MS,
  SELECT_LIFT_PX,
  SELECT_LIFT_PEAK_T,
  SELECT_LIFT_REBOUND,
  SELECT_LIFT_STAGGER,
  SWEEP_ALPHAS,
  SWEEP_MS,
  SWEEP_TAN,
  SWEEP_WIDTHS,
  SWEEP_X_FROM,
  SWEEP_X_TO,
  SWEEP_Y_MAX,
  SWEEP_Y_MIN,
  WAVE_COL_DELAY_MS,
  WAVE_LIFT_PX,
  COLOR_WAVE_MS,
  COLOR_WAVE_SWEEP_MS,
  COLOR_WAVE_LOCK_RING_ALPHA,
  WAVE_BEAD_LOD_LAYERS,
  WAVE_MS,
  WAVE_RISE_RATIO,
  WAVE_SCALE_PEAK,
  WAVE_WINDOW_MIN_MS,
  TILE_BLEED,
} from '../src/config/tuning.js';
import { drawFilledBead, type FilledBeadOptions } from '../src/view/bead-render.js';
import { drawLegacyTenBead } from '../src/view/bead-styles/legacy-ten.js';
import {
  SWEEP_LAYER_COUNT,
  liftEase,
  liftStaggerPhase,
  sweepCenterX,
  sweepQuad,
  waveEnvelope,
  waveWindowMs,
  type WaveEnvelope,
} from '../src/view/scene-vfx.js';
import {
  BEAD_HIGHLIGHT_HEX,
  DEFAULT_PALETTE,
  DEMO_BEAD_INKS,
  cueInkOf,
  withAlpha,
} from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel, pinIdentityCamera, type Harness } from './helpers.js';
import type { BeadsSnapshot, ColorCueMode } from '../src/game/state.js';

/** [WXG-T-235] B0 底图的**绘制**边长（= 格距 + 每边 `TILE_BLEED`）。
 *  ⚠ 布局格距仍是 `gridPitch`；两者在 WXG-T-235 之前恰好相等，故旧判据写 `BEAD_PITCH` 也过。 */
const B0_TILE_PX = BEAD_PITCH + 2 * TILE_BLEED;


const freshWave = (): WaveEnvelope => ({ scale: 1, dy: 0, active: false });

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

const countPolygons = (cmds: readonly DrawCommand[]): number =>
  cmds.filter((c) => c.kind === 'polygon').length;

/** 填满整块棋盘（空盘装配 ⇒ 走真实 tap 路径触发 `LEVEL_CLEAR`）。 */
function fillBoard(harness: Harness): void {
  const grid = harness.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      const slot = harness.game.giveTrayBead(grid.requiredColor(r, c));
      if (slot < 0) throw new Error(`tray full at (${r},${c})`);
      harness.game.selectTraySlot(slot);
      if (!harness.game.tapGridCell(r, c)) throw new Error(`place failed at (${r},${c})`);
    }
  }
}

function mkClear(saveKey: string): Harness {
  const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
  fillBoard(h);
  expect(h.game.phase).toBe('level-clear');
  return h;
}

/** 单颗珠的命令流（LOD / 垫判据用，绕开关卡与快照）。 */
function emitBead(options: FilledBeadOptions): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  drawFilledBead(builder, 200, 300, 1, options);
  return builder.end().commands;
}

/**
 * 抬起珠的**珠心 y 与孔径**：取该格窗口内唯一的那枚 `circle` = 孔心（已填格无凹槽图元）。
 * 定位不用尺寸公式（抄实现 ⇒ 变异时只报「找不到」而不报数字差）；位移拿珠心也是
 * `§1.2` 既有判例：rect 底边会随放大偏移，珠心才是与缩放无关的正确基准。
 */
function liftedBeadAt(snap: BeadsSnapshot, row: number, col: number): { y: number; r: number } {
  const bx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
  const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
  const got = renderSnap(snap).find(
    (c) =>
      c.kind === 'circle' &&
      // **六裁（WXG-T-221）**：facet-4 每颗珠发两枚同心 circle（环 stroke-only + pit 底）；
      // 抬起量/孔径等比判据锚**孔底 pit**（= 真透，随档纯等比缩放）；环 = pit+1dp 不随格径等比。
      (c as { fill?: string }).fill !== undefined &&
      // **[WXG-T-236 定标] 排除抬起槽内投影**：影是**另一枚**带 fill 的 circle（`r ≡ 坑半宽`），
      // 且**画在珠之前** ⇒ 命令序在珠的孔底之前。原「取第一枚带 fill 的 circle」假设已失效，
      // 会把影误认成珠（实测误判值 `-1.3` = `-(r13 × LIFT_SHADOW_SINK 0.10)`，正是影的 y 偏移）。
      // 判别用**半径比**：影 `r = 坑半宽 ≈ 0.43 × gridCell`，孔底 `r ≈ 0.20 × gridCell`
      // （满豆 ⌀12 孔 / 26dp 珠）⇒ 阈值 0.35 两侧余量充足，且随豆径档/缩放档同比成立。
      (c as { r: number }).r < snap.gridCell * 0.35 &&
      Math.abs((c as { x: number }).x - bx) <= snap.gridCell / 2 &&
      Math.abs((c as { y: number }).y - cy) <= snap.gridCell,
  );
  expect(got, `格 (${row},${col}) 内未找到孔 ⇒ 本夹具没发抬起（或被可视窗剔除）`).toBeDefined();
  return { y: (got as { y: number }).y, r: (got as { r: number }).r };
}
/** 该格格心 y（与 `drawGrid` 同一公式，⇒ 不依赖实现细节也能算位移）。 */
const cellCenterY = (snap: BeadsSnapshot, row: number): number =>
  snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
/** 本文件所有抬起用例的默认锚 = (1,2)（`mkMisplaced` 只摆这一颗）。 */
const liftedBead = (snap: BeadsSnapshot): { y: number; r: number } => liftedBeadAt(snap, 1, 2);

// ───────────────────────────────── G3 §1.6.3 · 包络

describe('G3 vfx_powerup_sweep · 包络（assets-spec §1.6.3）', () => {
  it('中心线扫程 = [-260, 1010]，两端点取规格值且全程单调不减', () => {
    expect(sweepCenterX(0)).toBeCloseTo(SWEEP_X_FROM, 6);
    expect(sweepCenterX(1)).toBeCloseTo(SWEEP_X_TO, 6);
    let prev = Number.NEGATIVE_INFINITY;
    for (let p = 0; p <= 1 + 1e-9; p += 0.01) {
      const x = sweepCenterX(Math.min(1, p));
      expect(x).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = x;
    }
  });

  it('斜切 20°：y 越大 x 越靠右，顶/底右移量 = SWEEP_TAN × 玩法区高', () => {
    const quad = sweepQuad(0, 0, [0, 0, 0, 0, 0, 0, 0, 0]);
    const shear = SWEEP_TAN * (SWEEP_Y_MAX - SWEEP_Y_MIN);
    expect(quad[4]).toBeCloseTo(quad[2] + shear, 6); // 右上 − 右下
    expect(quad[6]).toBeCloseTo(quad[0] + shear, 6); // 左上 − 左下
    expect(shear).toBeGreaterThan(400); // ≈442px（§1.6.3「顶部相对底部右移」）
  });

  it('三层宽 [36,84,210] 与 α [0.14,0.10,0.06]：核心最窄最亮、广层最宽最暗', () => {
    expect(SWEEP_WIDTHS.length).toBe(SWEEP_LAYER_COUNT);
    expect(SWEEP_ALPHAS.length).toBe(SWEEP_LAYER_COUNT);
    for (let i = 0; i < SWEEP_LAYER_COUNT; i++) {
      const quad = sweepQuad(i, 0, [0, 0, 0, 0, 0, 0, 0, 0]);
      expect(quad[2] - quad[0]).toBeCloseTo(SWEEP_WIDTHS[i]!, 6);
    }
    expect(SWEEP_ALPHAS[0]!).toBeGreaterThan(SWEEP_ALPHAS[2]!);
    expect(SWEEP_MS).toBe(400); // ux-spec §5 真源
  });

  it('⛔ 不进 HUD 带：`SWEEP_Y_MAX` 由 `HUD_BAND.yMin` 派生 ⇒ 顶点 y 恒 ≤ 该值', () => {
    expect(SWEEP_Y_MAX).toBe(HUD_BAND.yMin);
    const quad = sweepQuad(2, 0, [0, 0, 0, 0, 0, 0, 0, 0]);
    for (let k = 1; k < 8; k += 2) expect(quad[k]).toBeLessThanOrEqual(HUD_BAND.yMin);
  });
});

// ───────────────────────────────── G3 · 观感（命令层）

describe('G3 vfx_powerup_sweep · 命令层', () => {
  it('生效期恰 +3 条 polygon，绘制序反序（先广后核心 ⇒ 后画的更亮）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.g3-view' });
    const base = h.game.snapshot;
    const cmds = renderSnap({ ...base, sweepProgress: 0.5, reduceMotion: false });
    expect(countPolygons(cmds) - countPolygons(renderSnap({ ...base, sweepProgress: 0 }))).toBe(
      SWEEP_LAYER_COUNT,
    );
    const sweeps = cmds.filter(
      (c) => c.kind === 'polygon' && c.fill === withAlpha(BEAD_HIGHLIGHT_HEX, SWEEP_ALPHAS[2]!),
    );
    expect(sweeps).toHaveLength(1); // 广层（最低 α）排在三层之首
  });

  it('D1（reduceMotion）⇒ 整条关停，零图元（合法性 = A6 面板信息通道）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.g3-d1' });
    const base = h.game.snapshot;
    expect(
      countPolygons(renderSnap({ ...base, sweepProgress: 0.5, reduceMotion: true })),
    ).toBe(countPolygons(renderSnap({ ...base, sweepProgress: 0, reduceMotion: true })));
  });

  it('道具生效即上弦：`usePowerup` 成功后扫光走完一周期并归零', () => {
    // 默认装配（`swaps` ⇒ 存在错位珠）才有可归位目标；空盘时 solver 合法返回 false。
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.g3-arm' });
    expect(h.game.grid.misplacedCount).toBeGreaterThan(0);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    // 上弦**当帧** p = 0（与 G1 `placeProgress` 同族的「0 = 未激活」约定 ⇒ 视图守卫把 p=0 读作关闭）。
    // 代价 = 首帧不画（一帧 16.7ms，且此时斜带主体仍在 x < 0 屏外），非缺陷。
    expect(h.game.snapshot.sweepProgress).toBe(0);
    h.advance(1 / 60);
    const p = h.game.snapshot.sweepProgress;
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThan(1);
    h.advance(SWEEP_MS / 1000);
    expect(h.game.snapshot.sweepProgress).toBe(0); // 单次循环，不残留
  });

  /**
   * 裁定「恒播满」（**WXG-T-128 待裁③ = 甲**，2026-09-19 用户拍板）：
   * 扫光臂起后**恒播满 `SWEEP_MS`**，**不因状态切换（含离 playing 进 level-clear）中断**。
   *
   * 为什么必须钉住：`FeedbackFx.stepPresentation` 与 `_stepConfettiFx` 同属**表现层步进组**（`beads-game.ts`
   * `_update` 末尾、不受 `playing` 门约束），而 G6 彩带正是「level-clear 臂起、播满 800ms」
   * 的判例；裁定 1「庆祝先行放完再落遮罩」亦同精神（面板延迟 `CLEAR_PANEL_DELAY_MS` 开
   * ⇒ 400ms 扫光必然在面板前播完、无遮挡）。**给扫光加 playing 门会与上述两条分叉**。
     *
   * 构造要点（v1.95 换版，WXG-T-431）：改用 **`trayRestore` 单珠直移 + 同帧动手**——
   * 全盘就位留 1 空格 + 托盘 1 颗匹配珠 ⇒ 归位即全清过关（level-clear 同帧达成）。
   * ⛔ 旧 `solver` 单颗序列构造（`solverSequenceMs(1) = 320ms < SWEEP_MS` 留 80ms 观测窗）
   * 随 v1.95 作废：`windowRestore` 最小可过关点名 = 2 颗（交换对，序列 400ms ≡ 扫光
   * ⇒ 窗口消失）。同帧动手路径下「过关不掐断」的观测窗口恒存在（扫光自起点起算 400ms）。
   */
   it('裁定「恒播满」（WXG-T-128 待裁③ 甲）：道具归位致过关 ⇒ 扫光不被掐断、仍走完 400ms', () => {
     const h = createBeadsHarness({
       levels: [simpleTestLevel()],
       saveKey: 'wxgame.beads.test.g3-clear-continue',
       noAssemble: true,
     });
     const grid = h.game.grid;
     // 全部可填格就位，仅留 (0,0) 空；托盘注入 1 颗匹配珠 ⇒ trayRestore 恰点名 1 格
     // （托盘→盘直移，源格是托盘槽不留盘面空格 ⇒ 落格后全满零错位即过关）。
     for (let r = 0; r < grid.rows; r++) {
       for (let c = 0; c < grid.cols; c++) {
         if (!grid.isFillable(r, c) || (r === 0 && c === 0)) continue;
         grid.fill(r, c, grid.requiredColor(r, c));
       }
     }
     expect(h.game.giveTrayBead(grid.requiredColor(0, 0))).toBeGreaterThanOrEqual(0);
     expect(grid.misplacedCount).toBe(0); // 盘面本就零错位（过关只差这颗珠落格）

     expect(h.game.usePowerup('trayRestore')).toBe(true);
    // v1.95：trayRestore **同帧动手** ⇒ 过关判定同帧达成（不再有 23 帧逐帧推进窗口）。
    expect(h.game.phase).toBe('level-clear'); // ① 确已过关
    h.advance(1 / 60); // 扫光起点帧 progress 读数 = 0（elapsed 起点）⇒ 推进一帧再读
    // ② 裁定甲：过关**不掐断**扫光 —— 过关后扫光仍在途。
    // ⚠ 判别力自检（K-036）：「加 `playing` 门」这一变异下本条**仍会通过**（门令扫光冻结在非零值
    // 而非归零）⇒ 真正的判别力在 ③（冻结 ⇒ 永不推进/永不归零）。故 ① ② 只作前置，③ 才是判据。
    const pAtClear = h.game.snapshot.sweepProgress;
    expect(pAtClear).toBeGreaterThan(0);
    h.advance(1 / 60); // ③ 过关后**仍在推进**（加门 ⇒ 冻结 ⇒ 本条失败）
    expect(h.game.snapshot.sweepProgress).toBeGreaterThan(pAtClear);
    h.advance(SWEEP_MS / 1000); // ④ 越过 400ms
    expect(h.game.snapshot.sweepProgress).toBe(0); // 到点自清、零残留（与 G6 彩带同判例）
  });
});

// ───────────────────────────────── G4 §1.6.4 · 包络

describe('G4 vfx_complete_wave · 包络（assets-spec §1.6.4）', () => {
  it('单列窗口 W = max(240, 800 − 20×(cols−1))', () => {
    expect(waveWindowMs(1)).toBe(WAVE_MS);
    expect(waveWindowMs(7)).toBe(680);
    expect(waveWindowMs(13)).toBe(560);
    expect(waveWindowMs(40)).toBe(WAVE_WINDOW_MIN_MS); // 触底不外溢
    expect(waveWindowMs(0)).toBe(WAVE_MS); // cols < 1 兜底
  });

  it('鼓起 ease-out 至峰 1.08@p=0.35、落下 ease-in 回 1.0@p=1、dy 单峰 3px@p=0.5', () => {
    const window = waveWindowMs(1);
    const peak = waveEnvelope(0, WAVE_RISE_RATIO * window, window, freshWave());
    expect(peak.scale).toBeCloseTo(WAVE_SCALE_PEAK, 6);
    const rest = waveEnvelope(0, window, window, freshWave());
    expect(rest.active).toBe(false);
    expect(rest.scale).toBe(1);
    expect(rest.dy).toBe(0);
    const crest = waveEnvelope(0, 0.5 * window, window, freshWave());
    expect(crest.dy).toBeCloseTo(WAVE_LIFT_PX, 6);
  });

  // 旧名钉字面量「= 49.68 < pitch 52」是 5mm(50) 基快照（`IMPACT-0020a §7.2-4` 点名的同类样本）。
  // §3.3 **v1.57** 换 32/dip 基后：`(30 − 2×4) × 1.08 = 23.76 < pitch 32`，缝 8.24px（旧 2.32）。
  // ⇒ 标题改为只写**公式**（断言本就是符号式，未为绿而改；K-036 / K-053）。
  it('零叠压：峰径 (BEAD_CELL−2×BEAD_DRAW_INSET)×WAVE_SCALE_PEAK < BEAD_PITCH，且留 ≥2px 缝', () => {
    const drawn = (BEAD_CELL - 2 * BEAD_DRAW_INSET) * WAVE_SCALE_PEAK;
    expect(drawn).toBeLessThan(BEAD_PITCH);
    expect(BEAD_PITCH - drawn).toBeGreaterThan(2); // 留 ≥2px 缝 ⇒ 波浪期不糊成一片
  });

  it('列错峰 20ms：后列未轮到 = 满层静息（质感落差来源）', () => {
    const window = waveWindowMs(6);
    const lagging = waveEnvelope(3, 2 * WAVE_COL_DELAY_MS, window, freshWave());
    expect(lagging.active).toBe(false);
    expect(lagging.scale).toBe(1);
    const leading = waveEnvelope(0, 2 * WAVE_COL_DELAY_MS, window, freshWave());
    expect(leading.active).toBe(true);
  });
});

// ───────────────────────────────── G4 · 降档与层序死结论

describe('G4 vfx_complete_wave · LOD 降档 + B0 底图不参与 lift（v1.5-r8）', () => {
  /**
   * **对照臂（`legacy-ten`）同夹具**：本组两条断的对象是「降档砍哪三层」与
   * 「lift 驱动阴影衰减/侧壁变长」，两个通道都只在十层存在（§K.5 行 1/2/4/12 同族，
   * 台账外连带 ⇒ 回传登记）。四棱新基线侧的对应腿：LOD no-op 见
   * `bead-render.test.ts`，lift 两通道见同文件与 `bead-style-ledger.test.ts`。
   */
  function emitLegacyTen(options: FilledBeadOptions): readonly DrawCommand[] {
    const builder = new RenderModelBuilder(750, 1334);
    builder.begin();
    drawLegacyTenBead(builder, 200, 300, 1, options);
    return builder.end().commands;
  }

  // 新基线侧正面登记：四棱 7 命令（六裁孔拆环+底）无可砍集 ⇒ `WAVE_BEAD_LOD_LAYERS` 在本臂上是 no-op
  //（波浪期命令数不降 = 转正的既定后果，⛔ 不得被读成“降档失效”的 bug）。
  it('四棱新基线：波浪降档不削命令（7 条 = C7 上限 7 ⇒ 结构性 no-op）', () => {
    const full = emitBead({ targetColorIdx: 0, scale: WAVE_SCALE_PEAK });
    const lod = emitBead({
      targetColorIdx: 0,
      scale: WAVE_SCALE_PEAK,
      lodLayers: WAVE_BEAD_LOD_LAYERS,
    });
    expect(full).toHaveLength(7);
    expect(lod).toEqual(full);
  });

  it('[legacy-ten] 降档砍 3 个图元（L0a / L3b / L4′），中心孔与 L1 主体恒在', () => {
    const full = emitLegacyTen({ targetColorIdx: 0, scale: WAVE_SCALE_PEAK });
    const lod = emitLegacyTen({ targetColorIdx: 0, scale: WAVE_SCALE_PEAK, lodLayers: WAVE_BEAD_LOD_LAYERS });
    // 旧集为 4 条（L4 三条里砍 L4a/L4b）；L4 已并为一枚椭圆高光 ⇒ 降档只砍该 1 条。
    expect(full.length - lod.length).toBe(3);
    expect(lod.length).toBeGreaterThan(0);
    // 孔 = 识别红线，降档后仍在。
    expect(lod.filter((c) => c.kind === 'circle')).toHaveLength(2);
  });

  it('[legacy-ten] ⛔ 珠体函数不输出底图；`lift` 把整颗珠（含孔）一起抬（§1.6.1 P0 陷阱 #2）', () => {
    // 两侧同走降档 ⇒ 图元集相同，唯一变量 = `lift`。
    const still = emitLegacyTen({ targetColorIdx: 0, lodLayers: WAVE_BEAD_LOD_LAYERS });
    const lifted = emitLegacyTen({ targetColorIdx: 0, lift: WAVE_LIFT_PX, lodLayers: WAVE_BEAD_LOD_LAYERS });
    // B0 已上提为独立函数 ⇒ 珠体输出里根本不存在 pitch 宽图元，
    // “底图被抬走”在结构上不可发生（旧判据靠比对两条 rect，现在由签名保）。
    const rectAt = (cmds: readonly DrawCommand[], i: number): RectCommand => {
      const c = cmds[i]!;
      expect(c.kind).toBe('rect');
      return c as RectCommand;
    };
    expect(still.some((c) => c.kind === 'rect' && c.w === B0_TILE_PX)).toBe(false);
    // ① 位移：拿孔心（= 珠心，无其他修正）量 ⇒ 恰好等于 lift（rect.y 已不能当尺，
    //    因为 size 与 shadowDy 也会随 lift 变）。
    const holeY = (cmds: readonly DrawCommand[]): number =>
      (cmds.filter((c) => c.kind === 'circle')[0] as { y: number }).y;
    expect(holeY(lifted) - holeY(still)).toBeCloseTo(WAVE_LIFT_PX, 6);
    // ② 投影随高度变淡 —— 降档集里 L0a 已砍 ⇒ **L0b 是第 0 条**（不是非降档时的第 1 条）；
    //    ③ 接触面本就在降档集外，其三通道断言由 `bead-render.test` 专例负责。
    const alphaOf = (c: RectCommand): number =>
      Number(/([\d.]+)\)$/.exec(c.fill ?? '')?.[1] ?? NaN);
    expect(alphaOf(rectAt(lifted, 0))).toBeLessThan(alphaOf(rectAt(still, 0)));
    // ④ 侧壁随高度变长（降档后：第 1 条 = L1 主体、第 2 条 = L2′ 侧壁）。
    expect(rectAt(lifted, 2).h).toBeGreaterThan(rectAt(still, 2).h);
  });
});

// ───────────────────────────────── G4 · 面板延迟门（裁定 1）

describe('G4 过关庆祝 · 裁定 1 的面板延迟门', () => {
  it('同帧不开面板、波浪推进；过 800ms 门后面板开、波浪归零', () => {
    const h = mkClear('wxgame.beads.test.g4-gate');
    expect(h.game.clearPanel.visible).toBe(false); // 新契约：庆祝优先
    expect(h.game.snapshot.waveProgress).toBeGreaterThanOrEqual(0);
    h.advance(0.2);
    const mid = h.game.snapshot.waveProgress;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(h.game.clearPanel.visible).toBe(false);
    // C2 修复后飞行每帧只推进一次：面板门 = 末珠飞行时长 + 800ms 庆祝延迟。
    h.advance((CLEAR_PANEL_DELAY_MS - 0.2 * 1000 + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1);
    expect(h.game.clearPanel.visible).toBe(true);
    expect(h.game.snapshot.waveProgress).toBe(0);
  });

  it('[WXG-T-1164] D1 退化窗：400ms 静态去缝（无逐列弹跳）⇒ 到点开面板、不空等 1400ms', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.g4-d1' });
    h.game.applySettingsAction('toggle-reduce-motion');
    expect(h.game.reduceMotion).toBe(true);

    fillBoard(h);
    expect(h.game.phase).toBe('level-clear');
    expect(h.game.clearPanel.visible).toBe(false); // D1 不再同帧直开（改走退化窗）
    h.advance(0.2);
    expect(h.game.snapshot.waveProgress).toBeGreaterThan(0); // 通道在播（分母 = IRON_REDUCE_MOTION_MS）
    h.advance((IRON_REDUCE_MOTION_MS - 0.2 * 1000 + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1);
    expect(h.game.clearPanel.visible).toBe(true); // 400ms 到点即开（无 1400ms 惩罚）
    expect(h.game.snapshot.waveProgress).toBe(0);
  });
});

// ───────────────── 单色齐备提示（T-244 十六→十八批 · 三档表达同一个时机、只换渲染通道）

describe('单色齐备提示 · 某色全部归位（T-244 十六/十七/十八批 · jump / pulse / lock）', () => {
  /**
   * 公共场景：色 1 只留 `(rows−1, 0)` 一颗未落 ⇒ 用**真实落子**在同帧触发提示；
   * 色 2 只填了第 1 列（第 4 列仍空）⇒ 本色**未齐**，当「不参与」的对照珠。
   * 测试关 pattern = 列色 [1,2,3,1,2,3] ⇒ 色 1 跨第 0/3 两列（错峰与参与集都可测）。
   * `grid.fill` = BOOT 装配（不发 `bead:placed` ⇒ 不误臂）。
   */
  const setup = (saveKey: string, mode: ColorCueMode): { h: Harness; restA: number; restB: number } => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
    h.game.setColorCueMode(mode);
    const grid = h.game.grid;
    const lastRow = grid.rows - 1;
    for (let r = 0; r < grid.rows; r++) {
      for (const c of [0, 3, 1]) {
        if (r === lastRow && c === 0) continue;
        grid.fill(r, c);
      }
    }
    // 静息珠心（提示起播**之前**取）：色 1 = 参与珠、色 2 = 对照珠。
    const restA = liftedBeadAt(h.game.snapshot, 0, 0).y;
    const restB = liftedBeadAt(h.game.snapshot, 0, 1).y;
    const slot = h.game.giveTrayBead(1);
    expect(slot).toBeGreaterThanOrEqual(0);
    h.game.selectTraySlot(slot);
    expect(h.game.tapGridCell(lastRow, 0)).toBe(true);
    return { h, restA, restB };
  };

  /** 本格格心的**状态环** α（`stroke` = 指定墨；同格多环取最亮那一枚；无环 = 0）。 */
  const ringAlphaAt = (snap: BeadsSnapshot, row: number, col: number, ink: string): number => {
    const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
    const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
    let best = 0;
    for (const c of renderSnap(snap)) {
      if (c.kind !== 'rect' || c.stroke !== ink) continue;
      if (Math.abs(c.x + c.w / 2 - cx) > 0.5 || Math.abs(c.y + c.h / 2 - cy) > 0.5) continue;
      best = Math.max(best, c.alpha ?? 1);
    }
    return best;
  };

  /** 整格**罩层**（`pulse` 档的打底光）：边长恰 = `gridPitch`（⛔ 不是 B0 的 `gridPitch + 2×TILE_BLEED`）。 */
  const washAt = (snap: BeadsSnapshot, row: number, col: number): boolean => {
    const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
    const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
    return renderSnap(snap).some(
      (c) =>
        c.kind === 'rect' &&
        c.fill !== undefined &&
        c.stroke === undefined &&
        Math.abs(c.w - snap.gridPitch) < 0.01 &&
        Math.abs(c.x + c.w / 2 - cx) < 0.5 &&
        Math.abs(c.y + c.h / 2 - cy) < 0.5,
    );
  };

  // [WXG-T-1211 二十一批] 罩层/环墨由 `endpoints.lit` 改「宣告墨」`cueInks`（浅珠 `shadeMid` /
  // 中暗珠 `TRAY_DOT_INK`）⇒ 断言墨标识随契约换源（判定强度不降，K-053）。
  const LIT1 = cueInkOf(DEMO_BEAD_INKS, 1);
  const LIT2 = cueInkOf(DEMO_BEAD_INKS, 2);

  it('`jump`：⛔ 落位队列未空不起跳（让位门）；放行后跳高 = `SELECT_LIFT_PX`，邻色静息；走完归零', () => {
    const { h, restA, restB } = setup('wxgame.beads.test.color-wave-jump', 'jump');
    // 促成落子那一帧 `_placeFx` 还在跑 ⇒ 门应挡着（旧版在此同帧起跳 ⇒ 与落位争 `draft.lift`）
    expect(h.game.snapshot.colorWaveColorIdx, '落位队列未空就起跳 ⇒ 让位门失效').toBe(0);
    expect(h.game.snapshot.colorWaveProgress).toBe(0);
    const snap0 = h.game.snapshot;

    // 门释放时刻 = 落位队列跑完那一帧（单颗 G1 = 120ms）⇒ ⛔ 不猜采样点，扫整个窗口取**峰值**
    let peak = 0;
    let peakNeighbor = 0;
    let sawProgress = false;
    let armedIdx = 0;
    for (let k = 0; k < 20; k++) {
      h.advance(0.03);
      const s = h.game.snapshot;
      sawProgress = sawProgress || s.colorWaveProgress > 0;
      armedIdx = armedIdx || s.colorWaveColorIdx;
      expect(s.waveProgress, '与 G4 串了（全盘未达成）').toBe(0);
      peak = Math.max(peak, liftedBeadAt(s, 0, 0).y - restA);
      peakNeighbor = Math.max(peakNeighbor, liftedBeadAt(s, 0, 1).y - restB);
    }
    const zoomScale = snap0.gridCell / BEAD_CELL;
    expect(armedIdx, '让位门从未放行 ⇒ 主角色没上').toBe(1);
    expect(sawProgress).toBe(true);
    // 下界 0.8×选中高度：既报「没接上波浪」（=0），也报「还在跳 G4 的 3dp」（=3 < 4.8）
    expect(peak, '该色珠未跳或跳高不够 ⇒ 参与集/`COLOR_WAVE_LIFT_PX` 没接上').toBeGreaterThan(
      0.8 * SELECT_LIFT_PX * zoomScale,
    );
    expect(peakNeighbor, '邻色珠跟着跳 ⇒ 参与集过宽').toBe(0);
    expect(h.game.snapshot.colorWaveProgress, '到点不自清 ⇒ 通道常驻了').toBe(0);
  });

  it('`pulse`：光带**从左到右扫过**该色格（列 0 先亮、列 3 后亮）⇒ 珠体零位移；邻色不亮；扫完即消', () => {
    const { h, restA } = setup('wxgame.beads.test.color-wave-pulse', 'pulse');
    // [WXG-T-1147 · 哑巴修复③] `pulse` 与 `jump` 同进让位门：落子帧不再当场起播，
    // 声（引爆和弦）与光同在队列释放帧。
    expect(h.game.snapshot.colorWaveColorIdx, '落位队列未空就当场起播 ⇒ 让位门失效').toBe(0);
    // cols=6 ⇒ 错峰 = 400/5 = 80ms、单珠闪 400ms（[WXG-T-1211] 二十一批 600/200→400/400）
    // ⇒ 列 0 与列 3 的首亮帧必须差开。
    // ⛔ 不猜采样点（门释放/帧粒度会浮动）：扫全程，只问顺序与墙钟时长这两个事实。
    let firstLit0 = -1;
    let firstLit3 = -1;
    let lastLit = -1;
    let sawWash = false;
    let armedIdx = 0;
    // 通道全长 + 收尾 4 帧；[WXG-T-1147] 再留 12 帧给让位门（末珠触底 ≤200ms 才起播）。
    const steps = Math.ceil(COLOR_WAVE_SWEEP_MS / 20) + 4 + 12;
    for (let k = 0; k < steps; k++) {
      h.advance(0.02);
      const s = h.game.snapshot;
      armedIdx = armedIdx || s.colorWaveColorIdx;
      const lit0 = ringAlphaAt(s, 0, 0, LIT1) > 0;
      const lit3 = ringAlphaAt(s, 0, 3, LIT1) > 0;
      if (firstLit0 < 0 && lit0) firstLit0 = k;
      if (firstLit3 < 0 && lit3) firstLit3 = k;
      if (lit0 || lit3) lastLit = k;
      sawWash = sawWash || washAt(s, 0, 0);
      expect(liftedBeadAt(s, 0, 0).y, 'pulse 档动了珠体 ⇒ 又去抢落位的位移通道').toBe(restA);
      expect(ringAlphaAt(s, 0, 1, LIT2), '邻色跟着亮 ⇒ 参与集过宽').toBe(0);
      // [WXG-T-1211] 扫色守卫补腿：同帧邻色格罩层也零绘制（宣告墨换源后罩层不得串色）。
      expect(washAt(s, 0, 1), '邻色格罩层被画 ⇒ cwFlash 参与集串色').toBe(false);
    }
    const end = h.game.snapshot;
    expect(armedIdx, '让位门从未放行 ⇒ 主角色没上').toBe(1);
    expect(firstLit0, '该色格从未亮 ⇒ 亮度通道没接上').toBeGreaterThanOrEqual(0);
    expect(firstLit3, '光带没扫到后列 ⇒ 不是「从左到右」').toBeGreaterThan(firstLit0);
    // 二十批：通道比旧的 `COLOR_WAVE_MS` 长 ⇒ 墙钟上“最后一次亮”必须落在旧通道结束之后。
    // 这一条同时盯 `FeedbackFx._colorWaveTotalMs()` 与 view 侧乘数这对耦合（两者不一致 ⇒ 本断言必红）。
    expect(
      lastLit * 20,
      `光带在 ${lastLit * 20}ms 就扫完了 ⇒ pulse 通道未走 ` +
      `${COLOR_WAVE_SWEEP_MS}ms 长通道（与 FeedbackFx._colorWaveTotalMs 不同值？）`,
    ).toBeGreaterThan(COLOR_WAVE_MS);
    expect(sawWash, '整格罩层未画 ⇒ 只剩一条细环').toBe(true);
    expect(ringAlphaAt(end, 0, 3, LIT1), '扫完不清 ⇒ 变成了常驻态').toBe(0);
    expect(washAt(end, 0, 3)).toBe(false);
  });

  it('`lock`：零往复 ⇒ 该色**常驻**弱环（跨列都在），未齐色零环；`off` 全关', () => {
    const { h } = setup('wxgame.beads.test.color-wave-lock', 'lock');
    const snap = h.game.snapshot;
    expect(snap.colorWaveProgress, '`lock` 档不该驱动任何动画通道').toBe(0);
    expect((snap.colorLockedMask >> 1) & 1, '齐备位图未置 ⇒ 常驻态没有载体').toBe(1);
    // 色 1 跨第 0/3 两列 ⇒ 两列的格都要有环（参与集 = 该色全部珠）
    expect(ringAlphaAt(snap, 0, 0, LIT1)).toBe(COLOR_WAVE_LOCK_RING_ALPHA);
    expect(ringAlphaAt(snap, 0, 3, LIT1)).toBe(COLOR_WAVE_LOCK_RING_ALPHA);
    expect(ringAlphaAt(snap, 0, 1, LIT2), '未齐色也亮 ⇒ 判据漏了参与集').toBe(0);
    h.advance(1);
    expect(ringAlphaAt(h.game.snapshot, 0, 0, LIT1), '常驻态不该随时间衰减').toBe(COLOR_WAVE_LOCK_RING_ALPHA);

    h.game.setColorCueMode('off');
    expect(ringAlphaAt(h.game.snapshot, 0, 0, LIT1)).toBe(0);
  });
});

// ───────────────── §5 选中抬起 · 格级分离影（四棱基线补做）

describe('§5 选中抬起 · 格级分离影（`bead-visual-style-spec §11.6`）', () => {
  /** 空盘 + 一颗色 1 的错位珠（(1,2) 底色 ≠ 1 ⇒ 可作板锚），**尚未选中**。 */
  function mkMisplaced(saveKey: string): Harness {
    const h = createBeadsHarness({
      seed: 'lift-shadow',
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey,
    });
    h.game.goToLevel(0);
    pinIdentityCamera(h.game); // [WXG-T-262] 换关重入 fit ⇒ 本组像素判据回恒等档
    expect(h.game.grid.fill(1, 2, 1)).toBe(true);
    return h;
  }

  // [WXG-T-236 八轮 · 2026-10-03 用户裁定「有珠 / 无珠的格底不是一张图 ⇒ 都按无珠的格底实现」]
  //
  // 旧腿「抬起格**仍画**槽」的前提（⛔ 槽只在 `lift > 0` 时画）**已被本裁定推翻** ⇒ 改为两条新不变式：
  //  ① **有珠格也画坑底**（格底统一）：数「有珠格内的 rect 条数」与「空格内」应**相同**
  //     —— 同图元同色档（`tilePainted=true` + 同一 `colorIdx` 墨档）。
  //  ② **抬起只加影、不加坑**：rect 数**逐条不变**，circle 数 **+1**（影）。
  //     ⚠ 旧腿用 `rect 数增加` 当「抬起多出槽部件」的代理 —— 该代理在新口径下**恒为假**
  //     （坑底已常画，抬起唯一的增量是**圆形**的影），故必须换判据。
  it('有珠格也画坑底（格底统一）+ 抬起只多一枚影圆、rect 数不变', () => {
    const h = mkMisplaced('wxgame.beads.test.lift-socket');
    const snap0 = h.game.snapshot;

    // ① 有珠格 (1,2) 的**坑底层集**与空格 (0,0) 同源：宽度多重集相差**恰好一条**（= 珠的 PLATE）。
    //    ⚠ 不能只比「条数相等」—— 有珠格还多一枚珠体 PLATE（实测 6 vs 5）；
    //    也不能只比「条数 ≥」—— 那抓不到「坑底少画一层」。宽度多重集才既能证明**同源**又能定位**唯一增量**。
    const widthsInCell = (snap: BeadsSnapshot, row: number, col: number): number[] => {
      const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
      const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
      const half = snap.gridCell / 2 + 1e-6;
      return renderSnap(snap)
        .filter(
          (c) =>
            c.kind === 'rect' &&
            Math.abs((c as { x: number }).x + (c as { w: number }).w / 2 - cx) <= half &&
            Math.abs((c as { y: number }).y + (c as { h: number }).h / 2 - cy) <= half,
        )
        .map((c) => (c as { w: number }).w)
        .sort((a, b) => b - a);
    };
    const wBead = widthsInCell(snap0, 1, 2);
    const wEmpty = widthsInCell(snap0, 0, 0);
    // **多重集差**（不是位置假设）：⚠ 格内还有 B0 底图（`gridPitch` 宽，**两格都有** ⇒ 相消），
    //   所以「最宽那条」是 B0、不是增量 ⇒ 只能按宽度计数做差。
    const tally = (xs: readonly number[]): Map<number, number> => {
      const m = new Map<number, number>();
      for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
      return m;
    };
    const tb = tally(wBead);
    const te = tally(wEmpty);
    const diff: number[] = [];
    for (const [w, n] of tb) diff.push(...Array(n - (te.get(w) ?? 0)).fill(w));
    // 唯一增量 = 珠面绘制边长（`drawFilledBead` 口径：`(outer − inset×2)`，inset 随格径等比）
    const cell = snap0.gridCell;
    const expectedBeadFace = cell - 2 * ((BEAD_DRAW_INSET * cell) / BEAD_CELL);
    expect(diff.length, '有珠格相对空格应恰好多一枚珠面 PLATE').toBe(1);
    expect(diff[0], '唯一增量 = 珠面绘制边长').toBeCloseTo(expectedBeadFace, 6);
    // 且坑底层集**逐层同源**（空格的每条宽度在有珠格都至少同样多）
    for (const [w, n] of te) {
      expect(tb.get(w) ?? 0, `坑底层宽 ${w} 在有珠格不足 ${n} 条 ⇒ 坑底未与空格同源`)
        .toBeGreaterThanOrEqual(n);
    }

    // ② 抬起：rect 不变、circle +1
    // [WXG-T-1146] 选中锚建起 ⇒ Focus Dim 呼吸环合法入场；
    // [2026-12-20 双档 A/B] `drawFocusTargetRing` 另画同色内衬填充（宽 = `gridCell * fillScale`），
    // 本判据服务的是**坑底/珠面几何**（fill rect）⇒ 计数排除描边环与落子提示内衬（封箱静态未选中帧仍零新图元）。
    // [T-Fix-05] 内衬宽按快照实际档位 `hintStyleTier` 取 `fillScale`（残局夹具为 B 档）。
    const fillRects = (cs: readonly DrawCommand[], tier: BeadsSnapshot['hintStyleTier']): number => {
      const focusFillW = snap0.gridCell * FOCUS_RING_STYLES[tier].fillScale;
      return cs.filter(
        (c) => c.kind === 'rect'
          && !(c as unknown as { stroke?: string }).stroke
          && Math.abs(c.w - focusFillW) > 1e-6,
      ).length;
    };
    const rectsBefore = fillRects(renderSnap(snap0), snap0.hintStyleTier);
    const circlesBefore = renderSnap(snap0).filter((c) => c.kind === 'circle').length;
    const polysBefore = renderSnap(snap0).filter((c) => c.kind === 'polygon').length;
    expect(h.game.selectBoardBead(1, 2)).toBe(true);
    h.advance(SELECT_LIFT_MS / 1000 + 0.02);
    const snapAfter = h.game.snapshot;
    const after = renderSnap(snapAfter);
    expect(fillRects(after, snapAfter.hintStyleTier), '抬起不应新增 fill rect（坑底已常画）')
      .toBe(rectsBefore);
    // [WXG-T-236 九轮] 影已由**圆**改为**圆角正方形多边形**（⛔ 不是 circle）⇒ 判据同步改数多边形。
    expect(after.filter((c) => c.kind === 'polygon').length, '抬起应恰好多一枚影多边形')
      .toBe(polysBefore + 1);
    // `[WXG-T-1434]` 聚焦可落空格环改全圆形（3 层 × 同色空目标数）；抬起影仍为多边形，不得多出影圆。
    const focusTargets = snapAfter.cells.filter(
      (c) => !c.void && c.state === 'empty' && c.colorIdx === snapAfter.activeColorIdx,
    ).length;
    expect(after.filter((c) => c.kind === 'circle').length, '新增 circle 仅聚焦目标环 3 层 × 目标数')
      .toBe(circlesBefore + focusTargets * 3);
  });

  it('抬起量走等比：恒等档逐位不变、缩档随 `gridCell` 同比缩（K-077 同族）', () => {
    const h = mkMisplaced('wxgame.beads.test.lift-shadow-zoom');
    expect(h.game.selectBoardBead(1, 2)).toBe(true);
    h.advance(SELECT_LIFT_MS / 1000 + 0.02);
    const base = h.game.snapshot;
    // 本夹具必须在恒等档，否则下一条“逐位不变”不是它想输的断言。
    expect(base.gridCell).toBe(BEAD_CELL);
    const at = (z: number) => {
      const s: BeadsSnapshot = { ...base, gridCell: base.gridCell * z, gridPitch: base.gridPitch * z };
      const bead = liftedBead(s);
      return { lift: bead.y - (s.gridTop - s.gridCell / 2 - s.gridPitch * 1), r: bead.r, cell: s.gridCell };
    };
    const one = at(1);
    // ① 恒等档乘子恰为 1 ⇒ 旧行为逐位不变（seal / 「1 点击 = 1 珠」类判据的前提）
    expect(one.lift).toBe(SELECT_LIFT_PX);
    expect(one.r).toBe(6);
    // ② 缩档/胀档下抬起量与珠体/影/底图同源 ⇒ 间隙占格径比例恒定（修复前三个档 恒为 6）
    for (const z of [0.75, 1.5, 3]) {
      expect(at(z).lift).toBeCloseTo(SELECT_LIFT_PX * z, 9);
    }
    /** ③ 孔径随档缩放（`liftT` 按**当前档**归一 + `Math.min(1,·)` 钉 C5 峰值）。
     *
     * ⚠ **WXG-T-214 口径**：孔径末端取整（真透半径取整 ⇒ 直径恒偶）⇒ 严格等比被打破。
     * **WXG-T-221 七裁（真透制 0.44，派生后取整 dp）实测三档 = 4 / 9 / 18**（注入探针实测，
     * 非手推：抬起珠 `liftT` 各档钉顶 = 1 ⇒ `size = 26z × 1.04 = 27.04z`，连续真透半径 = 5.9616·z，
     * got = round(·) ⇒ 0.75→4.47→4 ／ 1.5→8.94→9 ／ 3→17.88→18）。
     * 与「以**已取整**的恒等档 r=6 为锚」的等比期望 6z 相比，偏差 = 本档取整残差(≤0.5)
     * ＋ 锚点自身取整偏差 ×z（连续 5.9616 → 6 ⇒ ≈+0.04z）⇒ 带宽式期望易手推凑数
     * （旧「≤0.5」/四裁版「≤0.5·z」/六裁版手推 6.2419·z ⇒ 5/9/19 皆错，一并作废；
     * 按本轮探针口径六裁应约为 round(6.52·z) ⇒ 5/9/20，当时钉的 19 与探针式不自洽 ⇒ 六裁读数未取证，不作依据）。
     * ⇒ 本腿改**逐档零容差钉值**：任何超发（含 C5「scale 峰值合计 <1.12」前提破坏）必红，
     * 判别力不随档衰减。⚠ §13.3 遗留仍未落：取整应只在烘焙基准生效、运行时连续缩放；
     * 真落地时本三值随改为 4.47 / 8.94 / 17.88 的连续期望（届时走 §4 变更纪律）。 */
    expect([at(0.75).r, at(1.5).r, at(3).r]).toEqual([4, 9, 18]);
  });
});

// ───────────── §5 抬起曲线与错峰（v1.5-r16 · ease-in-out + 回弹 + 组内错峰）

describe('§5 抬起曲线与错峰（v1.5-r16）', () => {
  /** 两颗同色错位珠的组（列 2 底 = 3 ⇒ 色 1 恒为错位），锚 = (2,2)。 */
  function mkPairGroup(saveKey: string): Harness {
    const h = createBeadsHarness({
      seed: 'lift-stagger',
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey,
    });
    h.game.goToLevel(0);
    pinIdentityCamera(h.game); // [WXG-T-262] 换关重入 fit ⇒ 本组像素判据回恒等档
    expect(h.game.grid.fill(1, 2, 1)).toBe(true);
    expect(h.game.grid.fill(2, 2, 1)).toBe(true);
    expect(h.game.selectBoardBead(2, 2)).toBe(true);
    expect(h.game.snapshot.boardGroupCount).toBe(2);
    return h;
  }

  it('liftEase：两端精确、峰值 = 1+REBOUND 在 PEAK_T、起手缓（非旧 ease-out 的即跳）', () => {
    expect(liftEase(0)).toBe(0);
    expect(liftEase(1)).toBe(1); // 稳态抬起量不变 ⇒ 现有 Δy 类判据不漂
    expect(liftEase(SELECT_LIFT_PEAK_T)).toBeCloseTo(1 + SELECT_LIFT_REBOUND, 9);
    const samples: number[] = [];
    for (let i = 0; i <= 100; i++) samples.push(liftEase(i / 100));
    expect(Math.max(...samples)).toBeCloseTo(1 + SELECT_LIFT_REBOUND, 6); // 过冲存在且不越此值
    expect(Math.min(...samples)).toBe(0); // 全程不下穿底面
    // ease-in 起步：首帧斜率远低于线性（旧 easeOutQuad 首帧斜率 = 2 ⇒ “啪地弹上去”的来源）
    expect((liftEase(0.02) - liftEase(0)) / 0.02).toBeLessThan(0.25);
    expect(liftEase(0.9)).toBeGreaterThan(1); // 峰后仍在回落途中，不是一步到位
  });

  it('liftStaggerPhase：组尾晚起；p=0 全 0、p=1 全到位（不留悬珠）；lastRank=0 退化无错峰', () => {
    expect(liftStaggerPhase(0, 0, 5)).toBe(0);
    expect(liftStaggerPhase(0, 5, 5)).toBe(0);
    expect(liftStaggerPhase(1, 0, 5)).toBe(1);
    expect(liftStaggerPhase(1, 5, 5)).toBe(1);
    expect(liftStaggerPhase(0.6, 5, 5)).toBeLessThan(liftStaggerPhase(0.6, 0, 5));
    expect(liftStaggerPhase(0.5, 0, 0)).toBeCloseTo(0.5 / (1 - SELECT_LIFT_STAGGER), 9);
  });

  it('帧级：中途帧锚珠高于组尾珠（从锚揭开），满帧两者等高（错峰收敛）', () => {
    const h = mkPairGroup('wxgame.beads.test.lift-stagger-frame');
    h.advance((SELECT_LIFT_MS * 0.6) / 1000);
    const mid = h.game.snapshot;
    const anchorLift = liftedBeadAt(mid, 2, 2).y - cellCenterY(mid, 2);
    const tailLift = liftedBeadAt(mid, 1, 2).y - cellCenterY(mid, 1);
    expect(anchorLift).toBeGreaterThan(tailLift);
    h.advance(SELECT_LIFT_MS / 1000);
    const full = h.game.snapshot;
    expect(liftedBeadAt(full, 2, 2).y - cellCenterY(full, 2)).toBe(SELECT_LIFT_PX);
    expect(liftedBeadAt(full, 1, 2).y - cellCenterY(full, 1)).toBe(SELECT_LIFT_PX);
  });

  it('D1（reduceMotion）不走曲线与错峰 ⇒ 同帧整组直接到位（静态）', () => {
    const h = mkPairGroup('wxgame.beads.test.lift-stagger-d1');
    const d1: BeadsSnapshot = { ...h.game.snapshot, reduceMotion: true, liftProgress: 0 };
    expect(liftedBeadAt(d1, 2, 2).y - cellCenterY(d1, 2)).toBe(SELECT_LIFT_PX);
    expect(liftedBeadAt(d1, 1, 2).y - cellCenterY(d1, 1)).toBe(SELECT_LIFT_PX);
  });
});

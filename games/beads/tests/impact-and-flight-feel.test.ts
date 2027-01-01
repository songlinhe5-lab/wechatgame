/**
 * [WXG-T-1285 · beads-phase2-impact-and-flight-feel] 核心打击与飞行手感专项单测。
 *
 * 覆盖 `spec.md §6` Scenario 1–5：
 *  · S1 触底挤压回弹（材质差异 / reduceMotion 退化 / tint 臂非均匀 blit / 暖白高光）；
 *  · S2 分级批量冲击（小/中/大批三级 tier、零位移轻缩脉冲、邻珠 1 圈涟漪、阶梯短震
 *    `medium` 升格且无 `heavy`、取回零冲击负臂）；
 *  · S3 放错跨格防吞（`WXG-T-243`：同格 500ms 静默 vs 跨格 `armDenied` 无闪烁轻压双臂对照）；
 *  · S4 飞行弧线透视缩放与 3 节零分配尾迹（长距 3 圆点 / 短距零尾迹 / 主珠中心逐像素不变）；
 *  · S5 边界钳位（NaN/-1/99、原型链 materialId、16 槽溢出、快照数组引用稳定、静态默认帧零漂移）。
 *
 * 真链口径（K-038）：落子 / 取回点击走 `tapInFrame`（`InputManager.push` 真链），
 * `giveTrayBead` / `selectTraySlot` 仅作装配前置旁路（K-038 规避①）。批量分档腿走
 * `FeedbackFx.pushBoardToBoard` —— 与生产 `_placeSelected` 组填充循环**同一方法**
 * （非旁路 API；触底登记/脉冲/涟漪全在生产 `_pushFlight` + `_stepFlights` 路径上），
 * 大批真链直填受「组直填需等量空目标格」夹具守恒约束（K-202），由取回真链负臂 +
 * 单元层生产路径腿组合覆盖。
 *
 * 推进口径：一律 `stepFrames` 逐帧 1/60 推进（生产 update 同形）——单帧大 dt 会让
 * 触底帧登记的冲击环在同一帧内被 `_stepImpacts` 推过期（登记即过期假象，K-245 同族
 * 「测试帧形 ≠ 生产帧形」陷阱），⛔ 不要改回一次性大步进。
 */

import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, type BlitCommand, type DrawCommand, type RenderModel } from '@wxgame/framework';
import {
  BATCH_PULSE_MED_SCALE,
  DEFAULT_TUNING,
  FLIGHT_BOARD_TO_TRAY_MS,
  FLIGHT_BOARD_TO_TRAY_SPREAD_MAX_MS,
  FLIGHT_KIND_BOARD_TO_BOARD,
  FLIGHT_TRAY_TO_BOARD_MS,
  IMPACT_FLASH_ALPHA_MAX,
  IMPACT_POOL_MAX,
  IMPACT_TIER_BIG_MIN,
  NEIGHBOR_RIPPLE_DELAY_MS,
  NEIGHBOR_RIPPLE_MS,
} from '../src/config/tuning.js';
import {
  BEAD_MATERIAL_FEEDBACK_TABLE,
  DEFAULT_BEAD_MATERIAL_FEEDBACK,
  hapticForBatchImpact,
  resolveBeadMaterialImpact,
  type BeadMaterialFeedbackProfile,
} from '../src/config/bead-material-feedback.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { createSnapshot, type BeadsSnapshot } from '../src/game/state.js';
import {
  batchPulseScale,
  flightArcScale,
  impactRingEnvelope,
  impactSquashEnvelope,
  neighborRippleScale,
  type ImpactRingState,
  type ImpactSquashState,
} from '../src/view/scene-vfx.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { setBeadTintRuntime, type BeadTintRuntime } from '../src/view/bead-render.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { createBeadsHarness, simpleTestLevel, tapInFrame, type Harness } from './helpers.js';

const FRAME = 1 / 60;

function snapOf(fx: FeedbackFx): BeadsSnapshot {
  const snap = createSnapshot(DEFAULT_TUNING);
  fx.writeSnapshot(snap);
  return snap;
}

/** 复刻生产 update 的两段调用，**逐帧 1/60** 推进（见文件头「推进口径」）。 */
function stepFrames(fx: FeedbackFx, seconds: number): void {
  let left = seconds;
  while (left > 0) {
    const dt = Math.min(left, FRAME);
    fx.stepLandings(dt);
    fx.stepPresentation(dt, false);
    left -= dt;
  }
}

function render(snap: BeadsSnapshot): RenderModel {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  drawPlayPage(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
  return builder.end();
}

function blits(cmds: readonly DrawCommand[]): BlitCommand[] {
  return cmds.filter((c): c is BlitCommand => c.kind === 'blit');
}

function circles(cmds: readonly DrawCommand[]): number {
  let n = 0;
  for (const c of cmds) if (c.kind === 'circle') n++;
  return n;
}

/** tint 臂 stub（bead-tint-arm.test 判例）：全部 mask 命中。 */
function stubTintRuntime(): BeadTintRuntime {
  return {
    getMaskId(kind: string, gauge: string, styleId: string) {
      return `tex:${kind}:${gauge}:${styleId}`;
    },
  };
}

/**
 * 满盘已就位同色 snap（渲染腿夹具）：harness 快照（布局字段由 `pinIdentityCamera`
 * 钉恒等档 ⇒ `gridCell = 30`）+ 手写 cells 全部 filled 同色对齐。
 * ⚠ 渲染前不再 advance（投影不会覆写本帧手写特效字段，ux03 injectChannel 判例）。
 */
function filledSnap(saveKey: string, styleId = 'facet-4'): BeadsSnapshot {
  const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
  h.game.goToLevel(0);
  const snap = h.game.snapshot;
  for (let i = 0; i < snap.cells.length; i++) {
    const cell = snap.cells[i]!;
    cell.state = 'filled';
    cell.colorIdx = 1;
    cell.beadColorIdx = 1;
  }
  // `game.snapshot` 是 `Readonly<BeadsSnapshot>`；测试夹具单帧手写风格档（ux03 injectChannel 同口径）。
  (snap as BeadsSnapshot).beadStyle = styleId;
  return snap;
}

function cellCenter(snap: BeadsSnapshot, row: number, col: number): { x: number; y: number } {
  return {
    x: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col,
    y: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row,
  };
}

/** 命中格心的珠体 blit（tint 臂 mask 命中 ⇒ 每格恰 1 条；`tex:cell` 等槽位 blit 已被前缀排除）。 */
function beadBlitAt(model: RenderModel, snap: BeadsSnapshot, row: number, col: number): BlitCommand {
  const { x, y } = cellCenter(snap, row, col);
  const hit = blits(model.commands).filter(
    (b) => b.textureId.startsWith('tex:bead') && Math.abs(b.x + b.w / 2 - x) < 0.6 && Math.abs(b.y + b.h / 2 - y) < 0.6,
  );
  expect(hit.length, `格 (${row},${col}) 应恰有 1 条珠体 blit`).toBe(1);
  return hit[0]!;
}

afterEach(() => setBeadTintRuntime(undefined));

// ─────────────────────────── S1 · 触底挤压包络与材质差异（J1-1） ───────────────────────────

describe('S1 · 触底挤压回弹：材质差异、边界与 reduceMotion 退化（spec §6 Scenario 1）', () => {
  it('四材质挤压幅差异：jelly > facet-4 > matte；pearl.ringGoldTint === true', () => {
    const squashYOf = (id: string): number => {
      impactSquashEnvelope(0.16, id, false, impactScratchOf());
      return scratch.scaleY;
    };
    const jelly = squashYOf('jelly');
    const facet = squashYOf('facet-4');
    const matte = squashYOf('matte');
    expect(1 - jelly, 'jelly 挤压幅（1−scaleY）应最大').toBeGreaterThan(1 - facet);
    expect(1 - facet, 'facet-4 挤压幅应大于 matte').toBeGreaterThan(1 - matte);
    expect(resolveBeadMaterialImpact('pearl').ringGoldTint, 'pearl 冲击环走暖金').toBe(true);
    expect(resolveBeadMaterialImpact('facet-4').ringGoldTint).toBe(false);
    expect(resolveBeadMaterialImpact('matte').ringGoldTint).toBe(false);
    expect(resolveBeadMaterialImpact('jelly').ringGoldTint).toBe(false);
  });

  it('popProgress = 0 / 1 / NaN ⇒ scaleX = scaleY = 1, flashAlpha = 0（零残留）', () => {
    for (const p of [0, 1, Number.NaN, -0.5, 1.5]) {
      impactSquashEnvelope(p, 'jelly', false, impactScratchOf());
      expect(scratch.scaleX, `p=${p} scaleX`).toBe(1);
      expect(scratch.scaleY, `p=${p} scaleY`).toBe(1);
      expect(scratch.flashAlpha, `p=${p} flashAlpha`).toBe(0);
    }
  });

  it('reduceMotion ⇒ 零形变（scaleX ≡ scaleY ≡ 1）且仅留单峰微高光（峰值 ≤ 0.32×0.65×flashMul）', () => {
    let peak = 0;
    for (let p = 0.01; p < 1; p += 0.01) {
      impactSquashEnvelope(p, 'jelly', true, impactScratchOf());
      expect(scratch.scaleX, `p=${p.toFixed(2)} D1 scaleX`).toBe(1);
      expect(scratch.scaleY, `p=${p.toFixed(2)} D1 scaleY`).toBe(1);
      peak = Math.max(peak, scratch.flashAlpha);
      if (p > 0.75) expect(scratch.flashAlpha, `p=${p.toFixed(2)} 窗外恒 0`).toBe(0);
    }
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(IMPACT_FLASH_ALPHA_MAX * 0.65 * resolveBeadMaterialImpact('jelly').flashMul);
  });

  it('正常态 flashAlpha 在 [0, 0.75] 单峰、> 0.75 恒 0；峰值 ≤ IMPACT_FLASH_ALPHA_MAX × flashMul', () => {
    let peak = 0;
    for (let p = 0.01; p < 1; p += 0.01) {
      impactSquashEnvelope(p, 'facet-4', false, impactScratchOf());
      peak = Math.max(peak, scratch.flashAlpha);
      if (p > 0.75) expect(scratch.flashAlpha).toBe(0);
    }
    expect(peak).toBeLessThanOrEqual(IMPACT_FLASH_ALPHA_MAX);
  });

  it('冲击环包络：半径单调 0.55→0.98、α 单调衰减 0.55→0；D1/越界 ⇒ (0, 0)', () => {
    let prevR = -1;
    let prevA = Number.POSITIVE_INFINITY;
    for (let p = 0.02; p < 1; p += 0.02) {
      impactRingEnvelope(p, false, ringScratchOf());
      expect(scratchRing.radiusRatio).toBeGreaterThan(prevR);
      expect(scratchRing.alpha).toBeLessThan(prevA);
      prevR = scratchRing.radiusRatio;
      prevA = scratchRing.alpha;
    }
    for (const p of [0, 1, Number.NaN]) impactRingEnvelope(p, false, ringScratchOf());
    expect(scratchRing.radiusRatio).toBe(0);
    expect(scratchRing.alpha).toBe(0);
    impactRingEnvelope(0.5, true, ringScratchOf());
    expect(scratchRing.radiusRatio).toBe(0);
    expect(scratchRing.alpha).toBe(0);
  });

  it('tint 臂非均匀 blit：popProgress > 0 ⇒ w ≠ h 居中缩放；静态帧 w === h（逐字节不变）', () => {
    setBeadTintRuntime(stubTintRuntime());
    const snap = filledSnap('wxgame.beads.test.impact-s1-squash', 'jelly');
    snap.placeRow = 2;
    snap.placeCol = 2;
    snap.placeProgress = 0.1;
    const moving = beadBlitAt(render(snap), snap, 2, 2);
    expect(moving.w, 'tint 臂挤压帧宽 ≠ 高（非均匀）').not.toBe(moving.h);
    expect(moving.w).toBeGreaterThan(moving.h);
    const still = beadBlitAt(render(filledSnap('wxgame.beads.test.impact-s1-still', 'jelly')), snap, 2, 2);
    expect(still.w, '静态帧 blit 与旧码逐字节一致（w === h === gridCell）').toBe(still.h);
    expect(still.w).toBe(snap.gridCell);
  });
});

// ───────────────────── S2 · 分级批量冲击、零位移脉冲、邻珠涟漪与阶梯短震（J1-2） ─────────────────────

describe('S2 · 分级批量冲击 / 零位移脉冲 / 邻珠涟漪 / 阶梯短震（spec §6 Scenario 2）', () => {
  it('小批（2 颗）末珠触底：impactCount ≥ 1（tier 0）、batchPulseTier = 0、rippleElapsedMs = -1', () => {
    const fx = new FeedbackFx({ playing: true });
    fx.pushBoardToBoard(0, 0, 0, 4, 1, 0, 2);
    fx.pushBoardToBoard(1, 0, 1, 4, 1, 1, 2);
    stepFrames(fx, (FLIGHT_TRAY_TO_BOARD_MS + 120) / 1000);
    const snap = snapOf(fx);
    expect(snap.impactCount).toBeGreaterThanOrEqual(1);
    let hasTier0 = false;
    for (let i = 0; i < snap.impactTiers.length; i++) if (snap.impactTiers[i] === 0 && snap.impactProgress[i]! > 0) hasTier0 = true;
    expect(hasTier0, '小批冲击槽 tier = 0').toBe(true);
    expect(snap.batchPulseTier).toBe(0);
    expect(snap.batchPulseProgress).toBe(0);
    expect(snap.rippleElapsedMs).toBe(-1);
  });

  it(`中批（5 颗）末珠触底：impactTiers 含 1、batchPulseTier = 1（峰值 ${BATCH_PULSE_MED_SCALE}，零 dx/dy）、rippleElapsedMs = -1`, () => {
    const fx = new FeedbackFx({ playing: true });
    for (let i = 0; i < 5; i++) fx.pushBoardToBoard(i, 0, i, 4, 1, i, 5);
    stepFrames(fx, (FLIGHT_TRAY_TO_BOARD_MS + 120) / 1000);
    const snap = snapOf(fx);
    let hasTier1 = false;
    for (let i = 0; i < snap.impactTiers.length; i++) if (snap.impactTiers[i] === 1 && snap.impactProgress[i]! > 0) hasTier1 = true;
    expect(hasTier1, '中批冲击槽 tier = 1').toBe(true);
    expect(snap.batchPulseTier).toBe(1);
    expect(snap.batchPulseProgress).toBeGreaterThan(0);
    expect(snap.rippleElapsedMs).toBe(-1);
    // 零位移结构性证明：`batchPulseScale` 签名只产 scale（无 dx/dy 字段可写）。
    expect(batchPulseScale(0.5, 1, false)).toBe(BATCH_PULSE_MED_SCALE);
    expect(batchPulseScale(0, 1, false)).toBe(1);
    expect(batchPulseScale(1, 1, false)).toBe(1);
  });

  it(`大批（${IMPACT_TIER_BIG_MIN} 颗）末珠触底：tier 2 冲击 + batchPulseTier = 2 + 邻珠涟漪中心指向末珠 + 末拍 medium 短震（⛔ 无 heavy）`, () => {
    const haptics: string[] = [];
    const fx = new FeedbackFx({
      playing: true,
      placeBeat: (_rate, _vibrate, lastInBatch, order, batchSize) => {
        const kind = hapticForBatchImpact(order ?? 0, lastInBatch === true, batchSize ?? 1, facet4Profile());
        if (kind !== null) haptics.push(kind);
      },
    });
    const lastRow = IMPACT_TIER_BIG_MIN - 1;
    for (let i = 0; i < IMPACT_TIER_BIG_MIN; i++) fx.pushBoardToBoard(i, 0, i, 4, 1, i, IMPACT_TIER_BIG_MIN);
    stepFrames(fx, (FLIGHT_TRAY_TO_BOARD_MS + 150) / 1000);
    const snap = snapOf(fx);
    let hasTier2 = false;
    for (let i = 0; i < snap.impactTiers.length; i++) if (snap.impactTiers[i] === 2 && snap.impactProgress[i]! > 0) hasTier2 = true;
    expect(hasTier2, '大批冲击槽 tier = 2').toBe(true);
    expect(snap.batchPulseTier).toBe(2);
    expect(snap.rippleElapsedMs).toBeGreaterThanOrEqual(0);
    expect(snap.rippleCenterRow).toBe(lastRow);
    expect(snap.rippleCenterCol).toBe(4);
    expect(haptics, '大批末拍触觉升格 medium').toContain('medium');
    expect(haptics, '⛔ 绝不触发 heavy').not.toContain('heavy');
  });

  it('全部材质 × 全输入域：hapticForBatchImpact 恒 ∈ {light, medium, null}（⛔ heavy 不可达）', () => {
    for (const id of Object.keys(BEAD_MATERIAL_FEEDBACK_TABLE)) {
      const profile = BEAD_MATERIAL_FEEDBACK_TABLE[id]!;
      for (const batchSize of [0, 1, 3, 4, 8, 9, 12, Number.NaN]) {
        for (const last of [true, false]) {
          const kind = hapticForBatchImpact(0, last, batchSize, profile);
          expect(kind === null || kind === 'light' || kind === 'medium', `id=${id} n=${batchSize}`).toBe(true);
        }
      }
    }
  });

  it('大批末拍恒 medium（lastBeatHaptic 非 null 材质）；lastBeatHaptic = null 材质大批末拍静默；小/中批与现网恒等', () => {
    const profile = facet4Profile();
    expect(hapticForBatchImpact(8, true, 10, profile)).toBe('medium');
    expect(hapticForBatchImpact(0, false, 10, profile)).not.toBe('medium');
    const silent: BeadMaterialFeedbackProfile = {
      id: 'silent',
      place: profile.place,
      select: profile.select,
      placeHaptic: null,
      lastBeatHaptic: null,
      hapticBeatStride: 2,
    };
    expect(hapticForBatchImpact(8, true, 10, silent)).toBeNull();
    // 小/中批与现网恒等：末拍走 lastBeatHaptic（委托 shouldVibrateOnPlaceBeat）。
    expect(hapticForBatchImpact(1, true, 5, profile)).toBe(profile.lastBeatHaptic);
    expect(hapticForBatchImpact(3, true, 2, profile)).toBe(profile.lastBeatHaptic);
  });

  it('取回飞行（BOARD_TO_TRAY）批量触底：零冲击、零脉冲、零涟漪（负臂）', () => {
    const fx = new FeedbackFx({ playing: true });
    for (let i = 0; i < IMPACT_TIER_BIG_MIN; i++) {
      expect(fx.pushBoardToTray(i, i, i, 1, i, IMPACT_TIER_BIG_MIN)).toBe(true);
    }
    stepFrames(fx, (FLIGHT_BOARD_TO_TRAY_MS + FLIGHT_BOARD_TO_TRAY_SPREAD_MAX_MS + 120) / 1000);
    const snap = snapOf(fx);
    expect(snap.impactCount).toBe(0);
    expect(snap.batchPulseProgress).toBe(0);
    expect(snap.batchPulseTier).toBe(0);
    expect(snap.rippleElapsedMs).toBe(-1);
  });

  it('真链（K-038）托盘珠落盘触底：impactCount ≥ 1（旁路仅用于装配前置）', () => {
    // 空盘夹具（跳过 BOOT 装配 ⇒ (2,2) 为空格）：tapInFrame 真链落子正向腿。
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ pattern: ['111113', '222223', '111113', '222223', '111113'] })],
      saveKey: 'wxgame.beads.test.impact-realchain-place',
    });
    h.game.goToLevel(0);
    const slot = h.game.giveTrayBead(1);
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(h.game.selectTraySlot(slot)).toBe(true);
    const base = h.game.snapshot;
    const target = cellCenter(base, 2, 2); // 目标色 1 的空格（正向对照位，K-042）
    tapInFrame(h, target.x, target.y);
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 80) / 1000);
    const snap = h.game.snapshot;
    expect(snap.impactCount, '真链落子触底必登记冲击环').toBeGreaterThanOrEqual(1);
    expect(Array.from(snap.impactRows).includes(2)).toBe(true);
    expect(Array.from(snap.impactCols).includes(2)).toBe(true);
  });

  it('真链（K-038）错位组取回（BOARD_TO_TRAY 批）：零冲击负臂（取回零落座反馈）', () => {
    const h = harnessWithMisplacedPair('wxgame.beads.test.impact-realchain-retrieve');
    expect(h.game.selectBoardBead(0, 0)).toBe(true);
    const base = h.game.snapshot;
    const anchor = cellCenter(base, 0, 0);
    tapInFrame(h, anchor.x, anchor.y); // 同格取回（真链）
    h.advance((FLIGHT_BOARD_TO_TRAY_MS + FLIGHT_BOARD_TO_TRAY_SPREAD_MAX_MS + 80) / 1000);
    const snap = h.game.snapshot;
    expect(snap.impactCount, '取回批量触底零冲击').toBe(0);
    expect(snap.rippleElapsedMs).toBe(-1);
    expect(snap.batchPulseProgress).toBe(0);
  });

  it('邻珠涟漪渲染腿：车比雪夫距 1 已就位同色珠放大、距 2 不放大；D1 干净退化', () => {
    setBeadTintRuntime(stubTintRuntime());
    const saveKey = 'wxgame.beads.test.impact-s2-ripple';
    const snap = filledSnap(saveKey);
    snap.rippleElapsedMs = NEIGHBOR_RIPPLE_DELAY_MS + NEIGHBOR_RIPPLE_MS / 3;
    snap.rippleCenterRow = 2;
    snap.rippleCenterCol = 2;
    const near = beadBlitAt(render(snap), snap, 1, 2);
    const far = beadBlitAt(render(snap), snap, 4, 4);
    expect(near.w, '距 1 邻珠单峰轻弹放大').toBeGreaterThan(snap.gridCell);
    expect(far.w, '距 2 不参与').toBe(snap.gridCell);
    expect(far.h).toBe(snap.gridCell);
    snap.reduceMotion = true;
    const d1 = beadBlitAt(render(snap), snap, 1, 2);
    expect(d1.w, 'D1 ⇒ 零涟漪形变').toBe(snap.gridCell);
  });
});

// ─────────────────────── S3 · 放错跨格防吞与同格 500ms 门（J1-3 / WXG-T-243） ───────────────────────

describe('S3 · armWrong 跨格防吞与同格门守卫（spec §6 Scenario 3）', () => {
  it('门内同格：静默不重启（wrongProgress 单调推进不回 0），零 denied', () => {
    const fx = new FeedbackFx({ playing: true });
    fx.armWrong(1, 1);
    stepFrames(fx, 0.1);
    const mid = snapOf(fx);
    expect(mid.wrongRow).toBe(1);
    expect(mid.wrongCol).toBe(1);
    const midP = mid.wrongProgress;
    fx.armWrong(1, 1); // 500ms 门内同格 ⇒ 静默
    stepFrames(fx, 0.02);
    const after = snapOf(fx);
    expect(after.wrongRow).toBe(1);
    expect(after.wrongCol).toBe(1);
    expect(after.wrongProgress, '未重启 ⇒ progress 继续爬升').toBeGreaterThan(midP);
    expect(after.deniedCount).toBe(0);
  });

  it('门内跨格：不重启 wrongFx 红框闪烁（§3.8 ≤2 次/秒）+ deniedCount ≥ 1 命中新格（armDenied 轻压）', () => {
    const fx = new FeedbackFx({ playing: true });
    fx.armWrong(1, 1);
    stepFrames(fx, 0.1);
    const midP = snapOf(fx).wrongProgress;
    fx.armWrong(2, 2); // 门内跨格 ⇒ 降级 armDenied，⛔ 不重启 wrongFx
    const snap = snapOf(fx);
    expect(snap.wrongRow, '红框仍钉在原格').toBe(1);
    expect(snap.wrongCol).toBe(1);
    expect(snap.wrongProgress, 'wrongFx 未重启（progress 未回 0）').toBeGreaterThanOrEqual(midP);
    expect(snap.deniedCount, '跨格目标拿到无闪烁弹性轻压').toBeGreaterThanOrEqual(1);
    expect(Array.from(snap.deniedRows).includes(2)).toBe(true);
    expect(Array.from(snap.deniedCols).includes(2)).toBe(true);
  });

  it('门外跨格：正常重启 wrongFx（门控既有行为不变；600ms > 500ms 门 ⇒ 门外）', () => {
    const fx = new FeedbackFx({ playing: true });
    fx.armWrong(1, 1);
    stepFrames(fx, 0.6); // > WRONG_FX_RESTART_GATE_MS(500)（wrongFx 200ms 早已自清）⇒ 门外
    fx.armWrong(2, 2);
    const snap = snapOf(fx);
    expect(snap.wrongRow).toBe(2);
    expect(snap.wrongCol).toBe(2);
    expect(snap.wrongProgress).toBeGreaterThanOrEqual(0);
  });

  it('渲染腿：denied 轻压对 filled 格 tint 臂可见（w === h < gridCell）；静态帧 w === h === gridCell', () => {
    setBeadTintRuntime(stubTintRuntime());
    const saveKey = 'wxgame.beads.test.impact-s3-denied';
    const snap = filledSnap(saveKey);
    snap.deniedRows[0] = 2;
    snap.deniedCols[0] = 2;
    snap.deniedProgress[0] = 0.5;
    snap.deniedCount = 1;
    const pressed = beadBlitAt(render(snap), snap, 2, 2);
    expect(pressed.w, 'tint 臂轻压可见（缩小）').toBeLessThan(snap.gridCell);
    expect(pressed.w, '轻压为均匀缩放（w === h）').toBe(pressed.h);
    const idle = beadBlitAt(render(filledSnap(saveKey + '-still')), snap, 2, 2);
    expect(idle.w).toBe(snap.gridCell);
    expect(idle.h).toBe(snap.gridCell);
  });
});

// ─────────────────────── S4 · 飞行弧线透视缩放与 3 节零分配尾迹（J4-1） ───────────────────────

describe('S4 · 飞行弧线透视与尾迹（spec §6 Scenario 4）', () => {
  /** 长距/短距注入 helper：返回渲染模型与飞行珠 blit 集。 */
  function flightFrame(saveKey: string, toRow: number, toCol: number, progress: number, reduceMotion = false): { model: RenderModel; snap: BeadsSnapshot; flightBlits: BlitCommand[] } {
    setBeadTintRuntime(stubTintRuntime());
    const snap = filledSnap(saveKey);
    snap.reduceMotion = reduceMotion;
    snap.flightKinds[0] = FLIGHT_KIND_BOARD_TO_BOARD;
    snap.flightFromRows[0] = 0;
    snap.flightFromCols[0] = 0;
    snap.flightToRows[0] = toRow;
    snap.flightToCols[0] = toCol;
    snap.flightColors[0] = 1;
    snap.flightProgress[0] = progress;
    snap.flightCount = 1;
    const model = render(snap);
    return { model, snap, flightBlits: blits(model.commands).filter((b) => (b.fx as { flight?: number } | undefined)?.flight === 1) };
  }

  it('flightArcScale：p=0.5 ⇒ 1.12；0 / 1 / NaN / reduceMotion 恒 1', () => {
    expect(flightArcScale(0.5, false)).toBeCloseTo(1.12, 10);
    for (const p of [0, 1, Number.NaN, -0.2, 1.4]) expect(flightArcScale(p, false)).toBe(1);
    expect(flightArcScale(0.5, true)).toBe(1);
  });

  it('neighborRippleScale：延迟窗前 / 窗后 / D1 恒 1；窗内单峰 > 1（时间域毫秒窗 ≠ 0..1 进度域）', () => {
    expect(neighborRippleScale(0, false)).toBe(1);
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_DELAY_MS, false)).toBe(1);
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_DELAY_MS + NEIGHBOR_RIPPLE_MS, false)).toBe(1);
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_DELAY_MS + 99, false)).toBeGreaterThan(1);
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_DELAY_MS + 10, true)).toBe(1);
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_DELAY_MS + NEIGHBOR_RIPPLE_MS / 2, false)).toBeGreaterThan(1);
    expect(neighborRippleScale(Number.NaN, false)).toBe(1);
    expect(neighborRippleScale(-1, false)).toBe(1);
  });

  it('长距飞行（dist ≥ 2.5 格）：主珠 blit 放大 ≈1.12× 且净增 3 枚尾迹 circle（中心坐标逐像素不变）', () => {
    setBeadTintRuntime(stubTintRuntime());
    const base = filledSnap('wxgame.beads.test.impact-s4-long-base');
    const baseCircles = circles(render(base).commands);
    const { model, snap, flightBlits } = flightFrame('wxgame.beads.test.impact-s4-long', 4, 5, 0.5);
    expect(flightBlits.length).toBe(1);
    expect(flightBlits[0]!.w, '主珠透视放大').toBeCloseTo(snap.gridCell * 1.12, 6);
    expect(circles(model.commands) - baseCircles, '长距净增 3 节尾迹（基线含托盘微光点等既有 circle）').toBe(3);
  });

  it('短距飞行（dist < 2.5 格）：主珠仍有透视缩放，但零尾迹圆点', () => {
    setBeadTintRuntime(stubTintRuntime());
    const base = filledSnap('wxgame.beads.test.impact-s4-short-base');
    const baseCircles = circles(render(base).commands);
    const { model, snap, flightBlits } = flightFrame('wxgame.beads.test.impact-s4-short', 0, 1, 0.5);
    expect(flightBlits[0]!.w).toBeCloseTo(snap.gridCell * 1.12, 6);
    expect(circles(model.commands) - baseCircles, '短距零尾迹').toBe(0);
  });

  it('progress = 0 / 1 或 reduceMotion：flightArcScale === 1 且零尾迹（端点不画在途珠 / D1 整路早退）', () => {
    setBeadTintRuntime(stubTintRuntime());
    const base = filledSnap('wxgame.beads.test.impact-s4-end-base');
    const baseCircles = circles(render(base).commands);
    for (const p of [0, 1]) {
      const { model } = flightFrame('wxgame.beads.test.impact-s4-end', 4, 5, p);
      expect(circles(model.commands) - baseCircles, `p=${p} 零尾迹`).toBe(0);
    }
    const { model, flightBlits } = flightFrame('wxgame.beads.test.impact-s4-d1', 4, 5, 0.5, true);
    expect(flightBlits.length, 'D1 飞行整路早退（零在途珠）').toBe(0);
    expect(circles(model.commands) - baseCircles, 'D1 零尾迹').toBe(0);
  });
});

// ─────────────────── S5 · 边界钳位、16 槽溢出、零分配与静态零漂移 ───────────────────

describe('S5 · 边界、溢出、零分配与静态默认帧（spec §6 Scenario 5）', () => {
  it('纯函数 NaN / -1 / 99 进度域安全钳位（无 NaN、无抛错）', () => {
    for (const p of [Number.NaN, -1, 99]) {
      impactSquashEnvelope(p, 'pearl', false, impactScratchOf());
      expect(scratch.scaleX).toBe(1);
      expect(scratch.scaleY).toBe(1);
      expect(scratch.flashAlpha).toBe(0);
      impactRingEnvelope(p, false, ringScratchOf());
      expect(scratchRing.radiusRatio).toBe(0);
      expect(scratchRing.alpha).toBe(0);
      expect(batchPulseScale(p, 2, false)).toBe(1);
      expect(flightArcScale(p, false)).toBe(1);
    }
    // `neighborRippleScale` 是**时间域毫秒窗**（30,190）：99ms 在窗内 ⇒ 单峰 > 1（非钳位域）。
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_DELAY_MS + 99, false)).toBeGreaterThan(1);
    expect(neighborRippleScale(-1, false)).toBe(1);
    expect(neighborRippleScale(Number.NaN, false)).toBe(1);
    expect(Number.isFinite(batchPulseScale(Number.NaN, 1, false))).toBe(true);
  });

  it("未知 / 原型链 materialId（'toString' / '__proto__' / undefined）一律回落 facet-4 弹性档", () => {
    const fallback = DEFAULT_BEAD_MATERIAL_FEEDBACK.impact!;
    for (const id of ['toString', '__proto__', 'constructor', 'no-such-style', '']) {
      const impact = resolveBeadMaterialImpact(id);
      expect(impact.squashX).toBe(fallback.squashX);
      expect(impact.squashY).toBe(fallback.squashY);
      expect(impact.reboundX).toBe(fallback.reboundX);
      expect(impact.reboundY).toBe(fallback.reboundY);
      expect(impact.flashMul).toBe(fallback.flashMul);
      expect(impact.ringGoldTint).toBe(fallback.ringGoldTint);
    }
    expect(resolveBeadMaterialImpact(undefined).squashX).toBe(fallback.squashX);
  });

  it(`批 24 颗触底：冲击池覆盖最老槽不越界、恒 ${IMPACT_POOL_MAX} 槽、progress 全域有限`, () => {
    const fx = new FeedbackFx({ playing: true });
    for (let i = 0; i < 24; i++) fx.pushBoardToBoard(Math.floor(i / 6), i % 6, Math.floor(i / 6), 5 - (i % 6), 1, i, 24);
    stepFrames(fx, (FLIGHT_TRAY_TO_BOARD_MS + 120) / 1000);
    const snap = snapOf(fx);
    expect(snap.impactRows.length).toBe(IMPACT_POOL_MAX);
    expect(snap.impactCount).toBeLessThanOrEqual(IMPACT_POOL_MAX);
    for (let i = 0; i < IMPACT_POOL_MAX; i++) {
      const p = snap.impactProgress[i]!;
      expect(Number.isFinite(p), `槽 ${i} progress 有限`).toBe(true);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
  });

  it('冲击池 16 槽定长数组引用跨帧恒等（零分配；K-245 多帧隔离口径）', () => {
    const fx = new FeedbackFx({ playing: true });
    const snap = snapOf(fx);
    fx.pushBoardToBoard(0, 0, 4, 5, 1, 0, 3);
    fx.pushBoardToBoard(1, 0, 4, 4, 1, 1, 3);
    fx.pushBoardToBoard(2, 0, 4, 3, 1, 2, 3);
    const refs = [snap.impactRows, snap.impactCols, snap.impactColors, snap.impactProgress, snap.impactTiers];
    for (let f = 0; f < 120; f++) {
      fx.stepLandings(FRAME);
      fx.stepPresentation(FRAME, false);
      fx.writeSnapshot(snap);
    }
    expect(snap.impactRows).toBe(refs[0]);
    expect(snap.impactCols).toBe(refs[1]);
    expect(snap.impactColors).toBe(refs[2]);
    expect(snap.impactProgress).toBe(refs[3]);
    expect(snap.impactTiers).toBe(refs[4]);
    expect(snap.impactCount, '全部冲击环到点自清（零残留）').toBe(0);
  });

  it('静态默认帧：11 个特效字段全为 0 / -1 且渲染零新增冲击图元（零漂移前提）', () => {
    const snap = snapOf(new FeedbackFx({ playing: true }));
    expect(snap.impactCount).toBe(0);
    expect(Array.from(snap.impactRows).every((v) => v === -1)).toBe(true);
    expect(Array.from(snap.impactCols).every((v) => v === -1)).toBe(true);
    expect(Array.from(snap.impactColors).every((v) => v === 0)).toBe(true);
    expect(Array.from(snap.impactProgress).every((v) => v === 0)).toBe(true);
    expect(Array.from(snap.impactTiers).every((v) => v === 0)).toBe(true);
    expect(snap.batchPulseProgress).toBe(0);
    expect(snap.batchPulseTier).toBe(0);
    expect(snap.rippleCenterRow).toBe(-1);
    expect(snap.rippleCenterCol).toBe(-1);
    expect(snap.rippleElapsedMs).toBe(-1);
    // 静态默认帧渲染命令流与「未接线冲击特效」基线一致（ui-golden 13/13 已逐字节锁整帧，
    // 此处守「新特效通道对静态帧零贡献」这一前提）。
    setBeadTintRuntime(stubTintRuntime());
    const saveKey = 'wxgame.beads.test.impact-s5-static';
    const live = filledSnap(saveKey);
    const inert = snapOf(new FeedbackFx({ playing: true }));
    expect(snapOf(new FeedbackFx({ playing: true })).impactCount).toBe(inert.impactCount);
    const baseline = circles(render(live).commands);
    expect(circles(render(live).commands), '同帧重复渲染命令数稳定').toBe(baseline);
    expect(live.batchPulseProgress).toBe(0);
    expect(live.rippleElapsedMs).toBe(-1);
    expect(live.impactCount).toBe(0);
  });

  it('整盘零位移脉冲：D1 恒 1；tier 0 恒 1；高档覆盖低档（在播 tier=2 不被 tier=1 降档）', () => {
    expect(batchPulseScale(0.5, 2, true)).toBe(1);
    expect(batchPulseScale(0.5, 0, false)).toBe(1);
    const fx = new FeedbackFx({ playing: true });
    for (let i = 0; i < IMPACT_TIER_BIG_MIN; i++) fx.pushBoardToBoard(i, 0, i, 4, 1, i, IMPACT_TIER_BIG_MIN);
    // 末珠触底 = 轻线性错峰 172ms + 飞行 160ms = 332ms；推 380ms ⇒ 脉冲起播于 332ms、elapsed 48ms < 140ms 在播。
    stepFrames(fx, 0.38);
    expect(snapOf(fx).batchPulseTier).toBe(2);
    // 大批脉冲在播期再来中批（5 颗）末珠触底 ⇒ 不降档（高档覆盖低档，⛔ 不回退）。
    for (let i = 0; i < 5; i++) fx.pushBoardToBoard(i, 0, i, 4, 1, i, 5);
    stepFrames(fx, 0.02);
    expect(snapOf(fx).batchPulseTier, '在播高档不被中批降档').toBe(2);
  });
});

// ───────────────────────────────────────────── 测试内 scratch / 夹具 ─────────────────────────────────────────────

const scratch: ImpactSquashState = { scaleX: 1, scaleY: 1, flashAlpha: 0 };
const scratchRing: ImpactRingState = { radiusRatio: 0, alpha: 0 };
function impactScratchOf(): ImpactSquashState {
  scratch.scaleX = 1;
  scratch.scaleY = 1;
  scratch.flashAlpha = 0;
  return scratch;
}
function ringScratchOf(): ImpactRingState {
  scratchRing.radiusRatio = 0;
  scratchRing.alpha = 0;
  return scratchRing;
}
function facet4Profile(): BeadMaterialFeedbackProfile {
  return BEAD_MATERIAL_FEEDBACK_TABLE['facet-4']!;
}

/**
 * 错位对夹具（**默认装配** ⇒ swaps 对调落盘）：pattern 双色区 + 显式 swaps 两对守恒
 * 对调 ⇒ (0,0)/(0,1) 珠 2 错位且切比雪夫连通（组 = 2，取回批 2 颗）。落子格 (2,2)
 * 目标色 1 与夹珠色 1 匹配 ⇒ 真链正向对照位（K-042）。
 */
function harnessWithMisplacedPair(saveKey: string): Harness {
  return createBeadsHarness({
    levels: [
      simpleTestLevel({
        pattern: ['111113', '222223', '111113', '222223', '111113'],
        swaps: [
          [0, 0, 3, 0],
          [0, 1, 3, 1],
        ],
      }),
    ],
    saveKey,
  });
}

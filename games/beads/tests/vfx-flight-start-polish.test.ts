/**
 * `[WXG-T-1465]` `flight-start` 飞豆拖尾质感升级专项单测（覆盖 spec §6 S1–S5）。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEVELS_DATA } from '../src/config/data-facade.js';
import { TRAY_COLS, trayPreviewFits } from '../src/config/tuning/board-tray.js';
import { DESIGN_H } from '../src/config/tuning/layout.js';
import {
  FLIGHT_ARC_DIST_RATIO,
  FLIGHT_ARC_MAX_PX,
  FLIGHT_ARC_MIN_PX,
  FLIGHT_BOARD_TO_BOARD_MS,
  FLIGHT_TRAY_TO_BOARD_MS,
  placementFlightDelayMs,
} from '../src/config/tuning/motion-flight.js';
import {
  blendFlightColorHex,
  createVfxEmitEvent,
  fillGameplayVfxEvent,
  flightArcLiftPx,
  flightRibbonTaperWidth,
  resetVfxEmitEvent,
  resolveFlightBatchPlan,
  resolveFlightMaterialProfile,
  type VfxEmitEvent,
} from '../src/config/vfx-events.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { beadColorOf, beadInksFor, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { flightTrayLayoutFor } from '../src/view/play-page/shared.js';
import { resolveGameplayVfxDesignCoords } from '../src/view/vfx-event-coords.js';
import type { BeadsSnapshot, SnapshotSlot } from '../src/game/state.js';

import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const RUNNER_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts');
const CLASSIC_PLIST = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist');
const SAKURA_PLIST = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist');

function makeSnap(slotCount: number, trayCanExpand: boolean): BeadsSnapshot {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel()],
    saveKey: `wxgame.beads.test.flight-start-polish-${slotCount}-${trayCanExpand ? 1 : 0}`,
  });
  const base = h.game.snapshot;
  const slots: SnapshotSlot[] = Array.from({ length: slotCount }, () => ({ state: 'free', colorIdx: 0 }));
  return { ...base, traySlots: slots, trayCanExpand };
}

function plistReal(xml: string, key: string): number {
  const re = new RegExp(`<key>${key}</key>\\s*<real>([^<]+)</real>`);
  const m = xml.match(re);
  expect(m, `missing plist key ${key}`).toBeTruthy();
  return Number(m![1]);
}

describe('WXG-T-1465 S1 · 坐标 / 颜色 / 时序全量对齐与复用槽复位', () => {
  it('createVfxEmitEvent 与 resetVfxEmitEvent 将 delayMs / flightOrder / colorIdx 复位为 0', () => {
    const ev = createVfxEmitEvent();
    expect(ev.delayMs).toBe(0);
    expect(ev.flightOrder).toBe(0);
    expect(ev.colorIdx).toBe(0);

    fillGameplayVfxEvent(ev, {
      kind: 'flight-start',
      anchorRow: 1,
      anchorCol: 2,
      delayMs: 75,
      flightOrder: 3,
      colorIdx: 4,
    });
    expect(ev.delayMs).toBe(75);
    expect(ev.flightOrder).toBe(3);
    expect(ev.colorIdx).toBe(4);

    resetVfxEmitEvent(ev, 'impact');
    expect(ev.delayMs).toBe(0);
    expect(ev.flightOrder).toBe(0);
    expect(ev.colorIdx).toBe(0);
  });

  it('pushTrayToBoard / pushBoardToBoard 全量透传且 pushBoardToTray 不发 flight-start', () => {
    const emitted: Array<{
      kind: string;
      stage: number;
      colorIdx: number;
      durationMs: number;
      delayMs: number;
      flightOrder: number;
      beadCount: number;
      x: number;
      y: number;
      toX: number;
      toY: number;
      colorHex: string;
    }> = [];
    const snap = makeSnap(12, true);
    const level = LEVELS_DATA.levels[snap.levelIndex];
    const inks = level ? beadInksFor(level) : DEMO_BEAD_INKS;
    const expectedColor1 = beadColorOf(inks, 1);

    const fx = new FeedbackFx({
      playing: true,
      reduceMotion: false,
      emitVfx: (ev: VfxEmitEvent) => {
        resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
        emitted.push({
          kind: ev.kind,
          stage: ev.stage,
          colorIdx: ev.colorIdx,
          durationMs: ev.durationMs,
          delayMs: ev.delayMs,
          flightOrder: ev.flightOrder,
          beadCount: ev.beadCount,
          x: ev.x,
          y: ev.y,
          toX: ev.toX,
          toY: ev.toY,
          colorHex: ev.colorHex,
        });
      },
    });

    expect(fx.pushBoardToTray(0, 0, 0, 1, 0, 1)).toBe(true);
    expect(emitted).toHaveLength(0);

    expect(fx.pushTrayToBoard(3, 1, 2, 1, 2, 5)).toBe(true);
    const trayEv = emitted[0]!;
    const rows = 1 + (trayPreviewFits(1) ? 1 : 0);
    const lay = flightTrayLayoutFor(rows);
    expect(trayEv.kind).toBe('flight-start');
    expect(trayEv.stage).toBe(1);
    expect(trayEv.durationMs).toBe(FLIGHT_TRAY_TO_BOARD_MS);
    expect(trayEv.delayMs).toBe(Math.round(placementFlightDelayMs(2)));
    expect(trayEv.flightOrder).toBe(2);
    expect(trayEv.beadCount).toBe(5);
    expect(trayEv.colorIdx).toBe(1);
    expect(trayEv.colorHex).toBe(expectedColor1);
    expect(trayEv.colorHex.toUpperCase()).not.toBe('#FFFFFF');
    expect(trayEv.x).toBeCloseTo(lay.slotCenterX(3), 2);
    expect(trayEv.y).toBeCloseTo(DESIGN_H - lay.slotCenterY(0), 2);

    expect(fx.pushBoardToBoard(0, 1, 2, 3, 2, 4, 6)).toBe(true);
    const b2bEv = emitted[1]!;
    expect(b2bEv.stage).toBe(2);
    expect(b2bEv.durationMs).toBe(FLIGHT_BOARD_TO_BOARD_MS);
    expect(b2bEv.delayMs).toBe(Math.round(placementFlightDelayMs(4)));
    expect(b2bEv.flightOrder).toBe(4);
    expect(b2bEv.beadCount).toBe(6);
    expect(b2bEv.colorIdx).toBe(2);
    expect(b2bEv.colorHex).toBe(beadColorOf(inks, 2));
  });

  it('1/2/4 行托盘下 stage=1 起点与 flightTrayLayoutFor(rows) 误差 < 0.01px', () => {
    for (const [slotCount, canExpand, slot] of [
      [12, false, 5],
      [12, true, 11],
      [24, true, 17],
      [48, false, 40],
    ] as const) {
      const snap = makeSnap(slotCount, canExpand);
      const unlockedRows = Math.max(1, Math.ceil(slotCount / TRAY_COLS));
      const rows = unlockedRows + (canExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
      const lay = flightTrayLayoutFor(rows);
      const ev = createVfxEmitEvent();
      fillGameplayVfxEvent(ev, { kind: 'flight-start', anchorRow: 0, anchorCol: 0, rectX: slot, stage: 1 });
      resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
      expect(Math.abs(ev.x - lay.slotCenterX(slot % TRAY_COLS))).toBeLessThan(0.01);
      expect(Math.abs(ev.y - (DESIGN_H - lay.slotCenterY(Math.floor(slot / TRAY_COLS))))).toBeLessThan(0.01);
    }
  });
});

describe('WXG-T-1465 S2 · 颜色融合与贝塞尔拱高同源', () => {
  it('blendFlightColorHex 线性混合并在纯白/空串/非法 hex 时回落主题高光色', () => {
    const mixed = blendFlightColorHex('#E84C3D', '#FFE099', 0.55);
    expect(mixed).toMatch(/^#[0-9A-F]{6}$/);
    expect(mixed).not.toBe('#FFFFFF');
    expect(mixed).not.toBe('#E84C3D');
    expect(mixed).not.toBe('#FFE099');
    expect(mixed).toBe('#F28F66');

    expect(blendFlightColorHex('#FFFFFF', '#ffe099', 0.55)).toBe('#FFE099');
    expect(blendFlightColorHex('#ffffff', '#ffe099', 0.55)).toBe('#FFE099');
    expect(blendFlightColorHex('', '#ffe099', 0.55)).toBe('#FFE099');
    expect(blendFlightColorHex('not-a-hex', '#ffe099', 0.55)).toBe('#FFE099');
    expect(blendFlightColorHex('#4A7096', 'invalid', 0.55)).toBe('#4A7096');
    expect(blendFlightColorHex('#123456', 'invalid', 0.55)).not.toBe('#123456');
  });

  it('flightArcLiftPx * 0.5 与 drawFlights 弧高公式逐值相等', () => {
    for (const [dx, dy] of [[0, 0], [30, 40], [120, 90], [400, 600]] as const) {
      const expected = Math.max(FLIGHT_ARC_MIN_PX, Math.min(FLIGHT_ARC_MAX_PX, Math.hypot(dx, dy) * FLIGHT_ARC_DIST_RATIO));
      expect(flightArcLiftPx(dx, dy) * 0.5).toBeCloseTo(expected, 6);
    }
  });
});

describe('WXG-T-1465 S3 · 批量连飞合流减噪、材质微调与彗星收窄', () => {
  it('beadCount=1/6 下批飞方案符合合流减噪且零分配复用冻结对象', () => {
    const shortSingle = resolveFlightBatchPlan(0, 1, 100);
    const longSingle = resolveFlightBatchPlan(0, 1, 220);
    expect(shortSingle).toBe(resolveFlightBatchPlan(0, 1, 80));
    expect(shortSingle).toEqual({ ribbonSegs: 4, ribbonWidthMul: 1.0, emitTrailParticles: true, emitLaunchFlash: true, dustCount: 3 });
    expect(longSingle).toEqual({ ribbonSegs: 6, ribbonWidthMul: 1.0, emitTrailParticles: true, emitLaunchFlash: true, dustCount: 3 });

    const plans = [0, 1, 2, 3, 4, 5].map((order) => resolveFlightBatchPlan(order, 6, 200));
    expect(plans[0]).toEqual({ ribbonSegs: 5, ribbonWidthMul: 0.90, emitTrailParticles: true, emitLaunchFlash: true, dustCount: 2 });
    expect(plans[1]).toEqual({ ribbonSegs: 4, ribbonWidthMul: 0.80, emitTrailParticles: false, emitLaunchFlash: true, dustCount: 1 });
    expect(plans[2]).toEqual({ ribbonSegs: 4, ribbonWidthMul: 0.80, emitTrailParticles: true, emitLaunchFlash: true, dustCount: 1 });
    expect(plans[3]).toEqual({ ribbonSegs: 4, ribbonWidthMul: 0.68, emitTrailParticles: false, emitLaunchFlash: false, dustCount: 0 });
    expect(plans[4]).toEqual({ ribbonSegs: 4, ribbonWidthMul: 0.68, emitTrailParticles: false, emitLaunchFlash: false, dustCount: 0 });
    expect(plans[5]).toEqual({ ribbonSegs: 4, ribbonWidthMul: 0.68, emitTrailParticles: false, emitLaunchFlash: false, dustCount: 1 });
    expect(Object.isFrozen(plans[0])).toBe(true);
    expect(plans[3]).toBe(plans[4]);
  });

  it('4 种材质与 -holeless 变体互有区分且未知样式回落 facet-4', () => {
    const facet = resolveFlightMaterialProfile('facet-4');
    const jelly = resolveFlightMaterialProfile('jelly');
    const pearl = resolveFlightMaterialProfile('pearl');
    const celadon = resolveFlightMaterialProfile('celadon-crackle');
    expect(resolveFlightMaterialProfile('jelly-holeless')).toBe(jelly);
    expect(resolveFlightMaterialProfile('pearl-holeless')).toBe(pearl);
    expect(resolveFlightMaterialProfile('unknown-style')).toBe(facet);
    expect(Object.isFrozen(facet)).toBe(true);
    expect(new Set([facet.widthMul, jelly.widthMul, pearl.widthMul, celadon.widthMul]).size).toBe(4);
    expect(flightRibbonTaperWidth(20, 1, 1)).toBeCloseTo(20, 6);
    expect(flightRibbonTaperWidth(20, 0, 1)).toBeCloseTo(5.6, 6);
    expect(flightRibbonTaperWidth(20, 0.8, 1)).toBeGreaterThan(flightRibbonTaperWidth(20, 0.2, 1));
  });
});

describe('WXG-T-1465 S4 · Cocos 运行时契约、双主题 plist 与 320 行门禁', () => {
  it('vfx-pool-runner.ts 严守 ≤ 320 行与 flight-start 全量特性', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    const lines = src.split(/\r?\n/).length;
    expect(lines).toBeLessThanOrEqual(320);
    expect(src).toContain('export const VFX_RIBBON_POOL_CAP = 40;');
    expect(src).toContain('PositionType');
    expect(src).toContain('followArc');
    expect(src).toContain('flightArcLiftPx');
    expect(src).toContain('blendFlightColorHex');
    expect(src).toContain('resolveFlightBatchPlan');
    expect(src).toContain('resolveFlightMaterialProfile');
    expect(src).toContain('flightRibbonTaperWidth');
    expect(src).toContain('batch.emitLaunchFlash');
    expect(src).toContain('batch.emitTrailParticles');
    expect(src).toContain('this._lastReduceMotion');
    expect(src).not.toContain('Math.random');
    expect(src).not.toMatch(/\bwx\./);
    expect(src).not.toMatch(/\btt\./);
    expect(src).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
  });

  it('双主题 flight-trail.plist 参数符合加宽目标值', () => {
    const classic = readFileSync(CLASSIC_PLIST, 'utf8');
    expect(plistReal(classic, 'speed')).toBe(36);
    expect(plistReal(classic, 'speedVariance')).toBe(16);
    expect(plistReal(classic, 'gravityx')).toBe(0);
    expect(plistReal(classic, 'gravityy')).toBe(-22);
    expect(plistReal(classic, 'startParticleSize')).toBe(18);
    expect(plistReal(classic, 'startParticleSizeVariance')).toBe(4);
    expect(plistReal(classic, 'finishParticleSize')).toBe(4);
    expect(plistReal(classic, 'finishParticleSizeVariance')).toBe(1);
    expect(plistReal(classic, 'duration')).toBe(0.18);
    expect(plistReal(classic, 'emissionRate')).toBe(120);
    expect(plistReal(classic, 'particleLifespan')).toBe(0.22);
    expect(plistReal(classic, 'particleLifespanVariance')).toBe(0.06);
    expect(plistReal(classic, 'maxParticles')).toBe(20);
    expect(plistReal(classic, 'sourcePositionVariancex')).toBe(16);
    expect(plistReal(classic, 'sourcePositionVariancey')).toBe(16);

    const sakura = readFileSync(SAKURA_PLIST, 'utf8');
    expect(plistReal(sakura, 'speed')).toBe(44);
    expect(plistReal(sakura, 'speedVariance')).toBe(18);
    expect(plistReal(sakura, 'gravityx')).toBe(-22);
    expect(plistReal(sakura, 'gravityy')).toBe(-26);
    expect(plistReal(sakura, 'startParticleSize')).toBe(20);
    expect(plistReal(sakura, 'startParticleSizeVariance')).toBe(5);
    expect(plistReal(sakura, 'finishParticleSize')).toBe(5);
    expect(plistReal(sakura, 'finishParticleSizeVariance')).toBe(2);
    expect(plistReal(sakura, 'duration')).toBe(0.20);
    expect(plistReal(sakura, 'emissionRate')).toBe(130);
    expect(plistReal(sakura, 'particleLifespan')).toBe(0.28);
    expect(plistReal(sakura, 'particleLifespanVariance')).toBe(0.08);
    expect(plistReal(sakura, 'maxParticles')).toBe(24);
    expect(plistReal(sakura, 'sourcePositionVariancex')).toBe(18);
    expect(plistReal(sakura, 'sourcePositionVariancey')).toBe(18);
  });

  it('WXG-T-1466/1467 发射率解除、回收宽限 240ms、加宽丝带、100ms 闪光与随弧彗星头光核契约', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    expect(src).toContain('followArc ? Math.max(40, Math.round(count / Math.max(0.08, arcDurMs * 0.001))) : Math.max(4, count * 2.2)');
    expect(src).toContain('ae >= s.durationMs + 240');
    expect(src).toContain('Math.min(0.86, peakAlphaMul)');
    expect(src).toContain('Math.min(52, Math.max(24, cell * 0.72)) * batch.ribbonWidthMul');
    expect(src).toContain('flightRibbonAgeScale(p)');
    expect(src).toContain('flightRibbonAgeAlpha(p)');
    expect(src).toContain('Math.min(0.86, 0.80 * mp.alphaMul), 0.72, 0.30, true');
    expect(src).toContain('0.50, 1.35, 100, 1, \'particle\', false, pal.flashHex, cell * 1.45 * mp.flashScale');
    expect(src).toContain('if (batch.emitLaunchFlash || batch.emitTrailParticles)');
    expect(src).toContain('cell * 1.05 * mp.flashScale, cell * 1.05 * mp.flashScale, del, lift, \'softGlow\', 0, 0, 0, 0, \'outQuad\', true, 0.62');
    expect(src).toContain('slot.upArcOnly');
  });
});

describe('WXG-T-1465 S5 · 异常与边界兜底', () => {
  it('越界槽位、异常 colorIdx、beadCount=0 与 order<0 均零抛错且零 NaN', () => {
    const snap = makeSnap(12, false);
    const ev = createVfxEmitEvent();

    fillGameplayVfxEvent(ev, { kind: 'flight-start', anchorRow: 0, anchorCol: 0, rectX: 999, stage: 1, colorIdx: 999 });
    resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
    expect(Number.isFinite(ev.x)).toBe(true);
    expect(Number.isFinite(ev.y)).toBe(true);
    expect(ev.colorHex).toMatch(/^#[0-9A-Fa-f]{6}$/);

    // colorIdx <= 0 时保留自定义 colorHex（VfxLab 直传场景）
    fillGameplayVfxEvent(ev, { kind: 'flight-start', anchorRow: 0, anchorCol: 0, rectX: -3, stage: 1, colorIdx: 0, colorHex: '#12AB34' });
    resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.colorHex).toBe('#12AB34');
    expect(Number.isFinite(ev.x)).toBe(true);
    expect(Number.isFinite(ev.y)).toBe(true);

    expect(resolveFlightBatchPlan(-5, 0, -10).ribbonSegs).toBeGreaterThanOrEqual(4);
    expect(flightRibbonTaperWidth(18, -2, 1)).toBeGreaterThan(0);
    expect(flightRibbonTaperWidth(18, 2, 1)).toBeCloseTo(18, 6);
  });
});

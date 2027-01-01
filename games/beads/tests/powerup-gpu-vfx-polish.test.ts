/**
 * powerup-gpu-vfx-polish.test.ts — WXG-T-1458 四道具 GPU 真机锚定、零偏色、粒型爆发与体验抛光。
 * 覆盖 spec.md §6 全部 5 场景。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { powerupCardRects } from '../src/config/tuning/powerup-layout.js';
import { TRAY_COLS } from '../src/config/tuning/board-tray.js';
import { createVfxEmitEvent, fillPowerupVfxEvent } from '../src/config/vfx-events.js';
import { createSnapshot } from '../src/game/state.js';
import { DEFAULT_TUNING } from '../src/config/tuning.js';
import { drawIronBurstAccent, drawSieveBurstAccent } from '../src/view/play-page/powerup/vfx-burst.js';
import { drawSweep } from '../src/view/play-page/draw-powerup-band.js';
import { boardCenterX, boardCenterY, flightTrayLayoutFor, hudTimerCy } from '../src/view/play-page/shared.js';
import { resolvePowerupVfxDesignCoords } from '../src/view/powerup-vfx-coords.js';

const ROOT = resolve(__dirname, '../../..');
const readText = (rel: string): string => readFileSync(resolve(ROOT, rel), 'utf8');

function makeSnap() {
  const snap = createSnapshot(DEFAULT_TUNING);
  snap.gridRows = 12;
  snap.gridCols = 12;
  snap.gridCell = 40;
  snap.gridPitch = 44;
  snap.gridLeft = 100;
  snap.gridTop = 1000;
  snap.hourglassSlotEnabled = true;
  snap.reduceMotion = false;
  return snap;
}

describe('Scenario 1: 四道具坐标精准锚定与 Y 轴翻转（零分配）', () => {
  it('windowRestore 计算窗口中心并换算 rectW/rectH 为像素宽高，rectW<=0 回落 anchor', () => {
    const snap = makeSnap();
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, {
      powerupKind: 'windowRestore',
      x: 0, y: 0, rectX: 2, rectY: 3, rectW: 4, rectH: 3, anchorRow: 4, anchorCol: 3, durationMs: 650,
    });
    const out = resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    expect(out).toBe(ev);
    const cell = snap.gridCell;
    const expCx = (boardCenterX(snap, 2) - cell * 0.5 + boardCenterX(snap, 5) + cell * 0.5) * 0.5;
    const expCyUp = (boardCenterY(snap, 3) + cell * 0.5 + boardCenterY(snap, 5) - cell * 0.5) * 0.5;
    expect(out.x).toBeCloseTo(expCx, 4);
    expect(out.y).toBeCloseTo(DESIGN_H - expCyUp, 4);
    // 含 gridPitch 槽距：4×40 + 3×(44-40) = 172；3×40 + 2×(44-40) = 128
    expect(out.rectW).toBeCloseTo(172, 4);
    expect(out.rectH).toBeCloseTo(128, 4);

    // rectW <= 0 回落 anchorRow/anchorCol
    fillPowerupVfxEvent(ev, {
      powerupKind: 'windowRestore',
      x: 0, y: 0, rectW: 0, rectH: 0, anchorRow: 5, anchorCol: 6, durationMs: 650,
    });
    resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.x).toBeCloseTo(boardCenterX(snap, 6), 4);
    expect(ev.y).toBeCloseTo(DESIGN_H - boardCenterY(snap, 5), 4);
  });

  it('randomRestore 锚定筛心并换算 <=20 的格半径为设计像素半径', () => {
    const snap = makeSnap();
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, {
      powerupKind: 'randomRestore',
      x: 0, y: 0, anchorRow: 4, anchorCol: 7, radiusPx: 3, durationMs: 620,
    });
    const out = resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    expect(out).toBe(ev);
    expect(ev.x).toBeCloseTo(boardCenterX(snap, 7), 4);
    expect(ev.y).toBeCloseTo(DESIGN_H - boardCenterY(snap, 4), 4);
    expect(ev.radiusPx).toBe(120);

    // 已是像素半径 (>20) 不再重复乘 gridCell
    ev.radiusPx = 150;
    resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.radiusPx).toBe(150);
  });

  it('trayRestore 起点取托盘中心、终点取目标簇中心；hourglass 起点取第 4 卡、终点取时钟中心', () => {
    const snap = makeSnap();
    snap.traySlots = new Array(TRAY_COLS).fill(1);
    snap.trayCanExpand = false;
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, {
      powerupKind: 'trayRestore',
      x: 0, y: 0, anchorRow: 2, anchorCol: 8, durationMs: 560,
    });
    resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    const lay = flightTrayLayoutFor(1);
    expect(ev.x).toBeCloseTo(DESIGN_W * 0.5, 4);
    expect(ev.y).toBeCloseTo(DESIGN_H - lay.slotCenterY(0), 4);
    expect(ev.toX).toBeCloseTo(boardCenterX(snap, 8), 4);
    expect(ev.toY).toBeCloseTo(DESIGN_H - boardCenterY(snap, 2), 4);

    fillPowerupVfxEvent(ev, { powerupKind: 'hourglass', x: 0, y: 0, durationMs: 680 });
    snap.hourglassSlotEnabled = true;
    snap.activePowerupSlots = ['windowRestore', 'randomRestore', 'hourglass'];
    resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    const card = powerupCardRects(true)[2]!;
    expect(ev.x).toBeCloseTo(card.x + card.w * 0.5, 4);
    expect(ev.y).toBeCloseTo(DESIGN_H - (card.bottom + card.h * 0.5), 4);
    expect(ev.toX).toBeCloseTo(DESIGN_W * 0.5, 4);
    expect(ev.toY).toBeCloseTo(DESIGN_H - hudTimerCy(snap), 4);
  });

  it('非 powerup-sweep 事件保持原样不修改', () => {
    const snap = makeSnap();
    const ev = createVfxEmitEvent();
    ev.kind = 'impact';
    ev.x = 123;
    ev.y = 456;
    expect(resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H)).toBe(ev);
    expect(ev.x).toBe(123);
    expect(ev.y).toBe(456);
  });
});

describe('Scenario 2: GPU 退让门保留 2D drawSwapArcs 因果弧线', () => {
  function seedSwapArc(snap: ReturnType<typeof makeSnap>) {
    snap.swapArcCount = 1;
    snap.swapArcData[0] = 1;
    snap.swapArcData[1] = 1;
    snap.swapArcData[2] = 4;
    snap.swapArcData[3] = 5;
    snap.swapArcData[4] = 2;
  }

  it('windowRestore / randomRestore / trayRestore 在 gpuPowerupVfxActive=true 下保留弧线且抑制叠加面片', () => {
    const runIron = (gpu: boolean): readonly DrawCommand[] => {
      const snap = makeSnap();
      snap.powerupIronRow = 2; snap.powerupIronCol = 2; snap.powerupIronRows = 4; snap.powerupIronCols = 4;
      seedSwapArc(snap);
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      drawIronBurstAccent(b, snap, 0.25, '#E0B866', undefined, gpu);
      return b.end().commands;
    };
    const ironFull = runIron(false);
    const ironGated = runIron(true);
    expect(ironGated.some((c) => c.kind === 'line')).toBe(true);
    expect(ironGated.length).toBeLessThan(ironFull.length);

    const runSieve = (gpu: boolean): readonly DrawCommand[] => {
      const snap = makeSnap();
      snap.powerupSieveRow = 4; snap.powerupSieveCol = 4; snap.powerupSieveRadius = 3;
      seedSwapArc(snap);
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      drawSieveBurstAccent(b, snap, 0.4, '#78C2AD', undefined, gpu);
      return b.end().commands;
    };
    const sieveFull = runSieve(false);
    const sieveGated = runSieve(true);
    expect(sieveGated.some((c) => c.kind === 'line')).toBe(true);
    expect(sieveGated.length).toBeLessThan(sieveFull.length);

    const snapBrush = makeSnap();
    snapBrush.powerupFxKind = 'trayRestore';
    snapBrush.powerupFxProgress = 0.4;
    snapBrush.powerupBrushFromSlot = 0;
    snapBrush.powerupBrushToRow = 3;
    snapBrush.powerupBrushToCol = 3;
    snapBrush.traySlots = new Array(TRAY_COLS).fill(1);
    seedSwapArc(snapBrush);
    const bBrush = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    bBrush.begin();
    drawSweep(bBrush, snapBrush, undefined, true);
    expect(bBrush.end().commands.some((c) => c.kind === 'line')).toBe(true);
  });
});

describe('Scenario 3: 材质 tintColor 纯白零偏色', () => {
  it('vfx-theme-loader.ts 将 matDissolve/matLite/matRimFlow 染色统一置 Color.WHITE', () => {
    const loaderSrc = readText('games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts');
    expect(loaderSrc).toContain("mat.setProperty('tintColor', Color.WHITE)");
    expect(loaderSrc).toContain("assets.matDissolve = mk('dissolve'");
    expect(loaderSrc).toContain("assets.matLite = mk('lite'");
    expect(loaderSrc).toContain("assets.matRimFlow = mk('rim'");
    expect(loaderSrc).toContain("assets.matRimFlow.setProperty('secondaryColor', Color.WHITE)");
    expect(loaderSrc).not.toContain('hexToColor(rp.tintHex)');
    expect(loaderSrc).not.toContain('hexToColor(rim.tintHex)');
  });
});

describe('Scenario 4: BeadsBootstrap 主题 / reduceMotion / T0 与 setDesignSize 联动', () => {
  it('BeadsBootstrap 增量同步状态并加 tier > 0 守卫；vfx-director 暴露 setDesignSize 与 spawnParticlePreset', () => {
    const bootSrc = readText('games/beads/cocos/assets/scripts/BeadsBootstrap.ts');
    expect(bootSrc).toContain('this._vfxDirector?.isReady === true && this._vfxDirector.tier > 0');
    expect(bootSrc).toContain('resolveActiveVfxThemeId(snap.vfxThemeId)');
    expect(bootSrc).toContain('d.switchTheme(nextTheme)');
    expect(bootSrc).toContain('d.setReduceMotion(snap.reduceMotion)');
    expect(bootSrc).toContain('d.setDesignSize(DESIGN_W, designH)');
    expect(bootSrc).toContain('resolvePowerupVfxDesignCoords(ev, snap, designH)');

    const dirSrc = readText('games/beads/cocos/assets/scripts/vfx/vfx-director.ts');
    expect(dirSrc).toContain('setDesignSize(w: number, h: number): void');
    expect(dirSrc).toContain('spawnParticlePreset:');
  });
});

describe('Scenario 5: M2 粒型爆发、沙漏延迟起爆与壳层红线', () => {
  it('powerup-gpu-fx 接入四预设粒子池、真实尺寸、弯弧与沙漏 240ms 延迟；壳层满足 L1–L5 红线', () => {
    const fxSrc = readText('games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts');
    for (const preset of ["'impact'", "'color-wave'"]) {
      expect(fxSrc).toContain(`spawnParticlePreset(${preset}`);
    }
    expect(fxSrc).toContain("'softGlow'");
    expect(fxSrc).toContain("'steamPuff'");
    expect(fxSrc).toContain("'sparkle'");
    expect(fxSrc).toContain('rw, rh');
    expect(fxSrc).toContain('240, 0');
    expect(fxSrc).toContain('-110');

    const runnerSrc = readText('games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts');
    expect(runnerSrc).toContain('slot.delayMs');
    expect(runnerSrc).toContain('slot.curveLiftPx');
    expect(runnerSrc).toContain('setContentSize(widthPx > 0 ? widthPx : 64, heightPx > 0 ? heightPx : 64)');

    const coordSrc = readText('games/beads/src/view/powerup-vfx-coords.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    expect(coordSrc).not.toMatch(/config\/tuning\.js/);
    expect(coordSrc).not.toMatch(/from\s+['"]cc['"]/);
    expect(coordSrc).not.toMatch(/\bMath\.random\s*\(/);

    const vfxFiles = [
      'games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-director.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts',
    ];
    for (const rel of vfxFiles) {
      const clean = readText(rel).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
      expect(clean, rel).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
      expect(clean, rel).not.toMatch(/(?<!\.)\bwx\./);
      expect(clean, rel).not.toMatch(/(?<!\.)\btt\./);
      expect(clean, rel).not.toMatch(/\bMath\.random\s*\(/);
      expect(clean, rel).not.toContain('cc_spriteTexture');
      expect(clean, rel).not.toMatch(/\binstantiate\s*\(/);
    }
  });
});

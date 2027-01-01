import { describe, expect, it } from 'vitest';
import { App, NodePlatform, RenderModelBuilder, createRng } from '@wxgame/framework';
import type { RenderModel } from '@wxgame/framework';
import {
  CANCEL_RETURN_MS,
  DEFAULT_DRAG_OFFSET_CELLS,
  DESIGN_W,
  HIT_STOP_MS,
  HOVER_SCALE,
  JELLY_PLACE_WOBBLE_MS,
  JuiceSystem,
  MAT_PULSE_STOP_EPS,
  MAX_ACTIVE_PARTICLES,
  PICKUP_WOBBLE_AMP,
  PROFILE_STORAGE_KEY,
  SHAKE_DURATION_MS,
  TRAY_DEAL_START_SCALE,
  computeLayout,
  createBlockBlastGame,
  createDefaultProfile,
  drawMatCorners,
  drawStyledBlockCell,
  drawStyledBlockCellRect,
  getPieceById,
  resolveSkinTheme,
} from '../src/index.js';

const LAYOUT = computeLayout(750, 1334);
const PALETTE = resolveSkinTheme().palette;
const CLEAR_COLOR = PALETTE.pieceColors[1]!;

function coords(list: readonly (readonly [number, number])[]): { row: number; col: number }[] {
  return list.map(([row, col]) => ({ row, col }));
}

describe('JuiceSystem area-conserving springs & neighbor propagation', () => {
  it('keeps scaleX * scaleY === 1, holds neighbors at 1.0 before 28ms, then decays and settles', () => {
    const j = new JuiceSystem(createRng('spring-seed'));
    const placed = coords([[0, 0]]);
    const occupied = (row: number, col: number) => row === 1 && col === 0;
    j.onPlace(placed, occupied);
    j.update(0.01);
    const sx = j.getCellScaleX(0, 0);
    const sy = j.getCellScaleY(0, 0);
    expect(sx).not.toBe(1);
    expect(sx * sy).toBeCloseTo(1, 10);
    expect(j.getCellScaleX(1, 0)).toBe(1);
    expect(j.getCellScaleX(2, 0)).toBe(1);

    j.update(0.03);
    expect(j.getCellScaleX(1, 0)).not.toBe(1);
    expect(j.getCellScaleX(1, 0) * j.getCellScaleY(1, 0)).toBeCloseTo(1, 10);

    j.update(JELLY_PLACE_WOBBLE_MS / 1000 + 0.1);
    expect(j.getCellScaleX(0, 0)).toBe(1);
    expect(j.getCellScaleY(0, 0)).toBe(1);
    expect(j.getCellScaleX(1, 0)).toBe(1);
    expect(j.isAnimating()).toBe(false);
  });

  it('skips neighbor wobble for placed-piece cells and outside the board', () => {
    const j = new JuiceSystem(createRng('neighbor-seed'));
    j.onPlace(coords([[0, 0], [0, 1]]), () => true);
    j.update(0.04);
    expect(j.getCellScaleX(0, 1)).not.toBe(1);
    j.update(1);
    const far = new JuiceSystem(createRng('edge-seed'));
    far.onPlace(coords([[0, 0]]), () => true);
    far.update(0.04);
    expect(far.getCellScaleX(-1, 0)).toBe(1);
    expect(far.getCellScaleX(0, -1)).toBe(1);
    expect(far.isAnimating()).toBe(true);
  });
});

describe('JuiceSystem particle cap, hit-stop, shake and dirty-frame pulse', () => {
  it('caps active particles at 48, fires hit-stop and 110ms shake, and settles pulse to 0', () => {
    const j = new JuiceSystem(createRng('clear-seed'));
    const cleared = coords(
      Array.from({ length: 16 }, (_, i) => [Math.floor(i / 8), i % 8] as const),
    );
    for (let k = 0; k < 6; k++) {
      j.onClear(cleared, CLEAR_COLOR, 2, 120, k + 1, LAYOUT.boardRect, LAYOUT.cellSize, createRng(`c-${k}`));
      j.update(0.001);
      expect(j.getParticleCount()).toBeLessThanOrEqual(MAX_ACTIVE_PARTICLES);
    }
    expect(j.getParticleCount()).toBe(MAX_ACTIVE_PARTICLES);
    expect(j.hitStopActive).toBe(true);
    expect(j.shakeAmp).toBeGreaterThan(0);
    expect(j.matPulseEnergy).toBeGreaterThan(0);

    j.update(HIT_STOP_MS / 1000 + 0.002);
    expect(j.hitStopActive).toBe(false);
    j.update(SHAKE_DURATION_MS / 1000);
    expect(j.shakeAmp).toBe(0);

    let sawImmediateZero = false;
    let sawCleanRelease = false;
    for (let i = 0; i < 240; i++) {
      j.update(0.05);
      const pulse = j.matPulseEnergy;
      expect(j.getParticleCount()).toBeLessThanOrEqual(MAX_ACTIVE_PARTICLES);
      if (pulse > 0) {
        expect(pulse).toBeGreaterThanOrEqual(MAT_PULSE_STOP_EPS);
      } else {
        if (!sawImmediateZero) sawImmediateZero = true;
        if (j.isAnimating() === false) sawCleanRelease = true;
      }
    }
    expect(sawImmediateZero).toBe(true);
    expect(j.matPulseEnergy).toBe(0);
    expect(sawCleanRelease).toBe(true);
    expect(j.isAnimating()).toBe(false);
  });

  it('does not inject mat pulse for a single non-combo line and decays below stop epsilon to zero', () => {
    const j = new JuiceSystem(createRng('pulse-seed'));
    j.onClear(coords([[0, 0]]), CLEAR_COLOR, 1, 10, 1, LAYOUT.boardRect, LAYOUT.cellSize, createRng('p'));
    expect(j.matPulseEnergy).toBe(0);
    j.onClear(coords([[0, 0]]), CLEAR_COLOR, 2, 10, 1, LAYOUT.boardRect, LAYOUT.cellSize, createRng('p2'));
    expect(j.matPulseEnergy).toBeGreaterThan(0);
    for (let i = 0; i < 200; i++) j.update(0.05);
    expect(j.matPulseEnergy).toBe(0);
  });

  it('caps matPulseEnergy at 1.0 under repeated multi-line clears (T-Fix-04)', () => {
    const j = new JuiceSystem(createRng('cap-seed'));
    const cells = coords([[0, 0], [0, 1]]);
    for (let i = 0; i < 5; i++) {
      j.onClear(cells, CLEAR_COLOR, 2, 100, i + 1, LAYOUT.boardRect, LAYOUT.cellSize, createRng(`cap-${i}`));
      expect(j.matPulseEnergy).toBeLessThanOrEqual(1);
    }
    expect(j.matPulseEnergy).toBe(1);
  });
});

describe('JuiceSystem cancel return, tray stagger and pickup feedback', () => {
  it('eases cancel return over CANCEL_RETURN_MS and staggers tray entry from 0.72x', () => {
    const j = new JuiceSystem(createRng('cancel-seed'));
    j.onCancelReturn(100, 200, 50, 300);
    expect(j.cancelReturnActive).toBe(true);
    j.update(CANCEL_RETURN_MS / 2000);
    expect(j.cancelReturnX).toBeLessThan(100);
    expect(j.cancelReturnX).toBeGreaterThan(50);
    expect(j.cancelReturnY).toBeGreaterThan(200);
    j.update(CANCEL_RETURN_MS / 2000 + 0.001);
    expect(j.cancelReturnActive).toBe(false);
    expect(j.cancelReturnX).toBeCloseTo(50, 5);
    expect(j.cancelReturnY).toBeCloseTo(300, 5);

    const tray = new JuiceSystem(createRng('tray-seed'));
    tray.onTrayDeal();
    expect(tray.getTrayEntryScale(0)).toBe(TRAY_DEAL_START_SCALE);
    expect(tray.getTrayEntryScale(1)).toBe(TRAY_DEAL_START_SCALE);
    expect(tray.getTrayEntryScale(2)).toBe(TRAY_DEAL_START_SCALE);
    tray.update(0.05);
    expect(tray.getTrayEntryScale(0)).not.toBe(TRAY_DEAL_START_SCALE);
    expect(tray.getTrayEntryScale(2)).toBe(TRAY_DEAL_START_SCALE);
    tray.update(0.05);
    expect(tray.getTrayEntryScale(1)).not.toBe(TRAY_DEAL_START_SCALE);
    expect(tray.getTrayEntryScale(2)).not.toBe(TRAY_DEAL_START_SCALE);
    tray.update(0.3);
    expect(tray.getTrayEntryScale(0)).toBe(1);
    expect(tray.getTrayEntryScale(1)).toBe(1);
    expect(tray.getTrayEntryScale(2)).toBe(1);
    expect(tray.isAnimating()).toBe(false);
  });

  it('ramps hover scale with a pickup wobble and resets on drag end', () => {
    const j = new JuiceSystem(createRng('pick-seed'));
    j.onPick();
    j.update(0.1);
    const sx = j.getDragScaleX();
    const sy = j.getDragScaleY();
    expect(sx).toBeGreaterThan(1);
    expect(sx).toBeLessThanOrEqual(HOVER_SCALE * (1 + PICKUP_WOBBLE_AMP));
    expect(sy).toBeGreaterThan(0);
    j.update(0.3);
    expect(j.getDragScaleX()).toBeCloseTo(HOVER_SCALE, 6);
    expect(j.isAnimating()).toBe(false);
    j.onDragEnd();
    expect(j.getDragScaleX()).toBe(1);
    expect(j.getDragScaleY()).toBe(1);
  });
});

describe('JuiceSystem reduced motion, all-clear wave & out-of-bounds safety', () => {
  it('keeps only clear fade and popups under reducedMotion and returns 1 out of bounds', () => {
    const j = new JuiceSystem(createRng('reduced-seed'));
    j.setReducedMotion(true);
    j.onPlace(coords([[0, 0]]), () => true);
    j.update(0.01);
    expect(j.getCellScaleX(0, 0)).toBe(1);
    expect(j.getCellScaleY(0, 0)).toBe(1);
    j.onPick();
    expect(j.getDragScaleX()).toBe(1);
    expect(j.getDragScaleY()).toBe(1);

    j.onClear(coords([[0, 0], [0, 1]]), CLEAR_COLOR, 2, 20, 2, LAYOUT.boardRect, LAYOUT.cellSize, createRng('r'));
    expect(j.getParticleCount()).toBe(0);
    expect(j.shakeAmp).toBe(0);
    expect(j.hitStopActive).toBe(false);
    expect(j.matPulseEnergy).toBe(0);
    expect(j.getClearFlashAlpha(0, 0)).toBeGreaterThan(0);
    expect(j.getPopupCount()).toBe(1);
    expect(j.getPopupText(0)).toBe('连消 ×2');

    j.onNewRecord(750, LAYOUT.hudRect.y, PALETTE, createRng('nr'));
    expect(j.getConfettiCount()).toBe(0);
    expect(j.getRecordSweepProgress()).toBe(-1);
    j.onAllClear(LAYOUT.boardRect);
    expect(j.getAllClearWaveProgress()).toBe(-1);
    expect(j.getPopupCount()).toBe(2);

    expect(j.getCellScaleX(-1, 9)).toBe(1);
    expect(j.getCellScaleY(8, 0)).toBe(1);
    expect(j.getCellScaleY(0, 9)).toBe(1);
    j.update(2);
    expect(j.isAnimating()).toBe(false);
  });

  it('runs all-clear wave and record confetti when motion is enabled', () => {
    const j = new JuiceSystem(createRng('motion-seed'));
    j.onAllClear(LAYOUT.boardRect);
    const wave = j.getAllClearWaveProgress();
    expect(wave).toBeGreaterThanOrEqual(0);
    expect(wave).toBeLessThan(1);
    j.onNewRecord(750, LAYOUT.hudRect.y, PALETTE, createRng('confetti'));
    expect(j.getConfettiCount()).toBe(24);
    expect(j.getRecordSweepProgress()).toBeGreaterThanOrEqual(0);
    j.update(5);
    expect(j.getAllClearWaveProgress()).toBe(-1);
    expect(j.getRecordSweepProgress()).toBe(-1);
    expect(j.getConfettiCount()).toBe(0);
    expect(j.isAnimating()).toBe(false);
  });
});

describe('BlastGame invalid-drop cancel return hides the tray slot (no double ghost)', () => {
  function bootPlaying(): { game: ReturnType<typeof createBlockBlastGame>; app: App } {
    const platform = new NodePlatform({ width: DESIGN_W, height: 1334, pixelRatio: 1 });
    const game = createBlockBlastGame({ seed: 'cancel-ghost-seed', fresh: false, startInPlaying: true });
    const app = new App({ game, designWidth: DESIGN_W, designHeight: 1334, seed: 'cancel-ghost-seed', platform });
    app.services.storage.set(PROFILE_STORAGE_KEY, JSON.stringify({ ...createDefaultProfile(), tutorialCompleted: true }));
    app.startHostDriven();
    return { game, app };
  }
  function renderGame(game: ReturnType<typeof createBlockBlastGame>): RenderModel {
    const builder = new RenderModelBuilder(DESIGN_W, 1334);
    game.buildRenderModel(builder);
    return builder.end();
  }
  function cellsInRect(
    model: RenderModel, fill: string, rect: { x: number; y: number; width: number; height: number },
  ): number {
    let count = 0;
    const H = model.designHeight;
    for (const cmd of model.commands) {
      if (cmd.kind !== 'rect' || cmd.fill !== fill) continue;
      const cx = cmd.x + cmd.w / 2;
      const cyDown = H - (cmd.y + cmd.h / 2);
      if (cx >= rect.x && cx <= rect.x + rect.width && cyDown >= rect.y && cyDown <= rect.y + rect.height) count++;
    }
    return count;
  }

  it('hides the tray slot during 0<t<120ms cancel flight, then restores it after return ends', () => {
    const { game, app } = bootPlaying();
    const layout = computeLayout(DESIGN_W, 1334);
    const cs = layout.cellSize;
    const slotRect = layout.traySlotRects[0]!;
    const slot = game.snapshot.tray[0]!;
    expect(getPieceById(slot.pieceId).cells.length).toBeGreaterThan(0);
    const fill = resolveSkinTheme().blockStyle.pieceColors[slot.colorId]!;
    const originX = slotRect.x + slotRect.width / 2;
    const originY = slotRect.y + slotRect.height / 2;
    const dropX = layout.boardRect.x + layout.boardRect.width / 2;
    const dropY = layout.boardRect.y - 2 * cs + DEFAULT_DRAG_OFFSET_CELLS * cs;
    const screen = { x: 0, y: 0, width: DESIGN_W, height: 1334 };

    app.input.push({ id: 1, x: originX, y: originY, phase: 'down', time: 0 });
    app.tick(1 / 60);
    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'move', time: 16 });
    app.tick(1 / 60);
    expect(game.snapshot.tray[0]).toEqual(slot);
    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'up', time: 32 });
    app.tick(1 / 60);
    const atStart = renderGame(game);
    expect(cellsInRect(atStart, fill, slotRect)).toBe(0);
    expect(cellsInRect(atStart, fill, screen)).toBeGreaterThan(0);

    app.tick(1 / 60);
    expect(cellsInRect(renderGame(game), fill, slotRect)).toBe(0);
    for (let i = 0; i < 8; i++) app.tick(1 / 60);
    expect(cellsInRect(renderGame(game), fill, slotRect)).toBeGreaterThan(0);
    expect(game.snapshot.tray[0]).toEqual(slot);
    app.dispose();
  });
});

describe('SkinPainter independent (w, h) cells & mat pulse', () => {
  function build(fn: (builder: RenderModelBuilder) => void) {
    const builder = new RenderModelBuilder(750, 1334);
    fn(builder);
    return builder.end();
  }

  it('draws independent w/h cells and forwards drawStyledBlockCell', () => {
    const theme = resolveSkinTheme();
    const rectModel = build((b) => drawStyledBlockCellRect(b, 10, 20, 120, 60, 1, theme, 1, true));
    const first = rectModel.commands[0]!;
    expect(first.kind).toBe('rect');
    if (first.kind === 'rect') {
      expect(first.w).toBe(120);
      expect(first.h).toBe(60);
      expect(first.radius ?? 0).toBeLessThanOrEqual(30);
    }
    const squareModel = build((b) => drawStyledBlockCell(b, 10, 20, 80, 1, theme));
    const square = squareModel.commands[0]!;
    if (square.kind === 'rect') {
      expect(square.w).toBe(80);
      expect(square.h).toBe(80);
    }
    const empty = build((b) => drawStyledBlockCellRect(b, 0, 0, 0, 40, 1, theme));
    expect(empty.commands.length).toBe(0);
  });

  it('brightens mat corner glow as pulseEnergy rises', () => {
    const theme = resolveSkinTheme();
    const calm = build((b) => drawMatCorners(b, theme.mat, 750, 1334));
    const pulsed = build((b) => drawMatCorners(b, theme.mat, 750, 1334, 0.45));
    const c0 = calm.commands[0]!;
    const c1 = pulsed.commands[0]!;
    expect(c0.kind).toBe('circle');
    if (c0.kind === 'circle' && c1.kind === 'circle') {
      expect(c1.alpha ?? 1).toBeGreaterThan(c0.alpha ?? 1);
      expect(c1.r).toBeGreaterThan(c0.r);
    }
  });
});

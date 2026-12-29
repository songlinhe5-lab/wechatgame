/**
 * `[WXG-T-1470]` v1.1 光效重做 Wave 2 专项单测（覆盖 spec.md §6 S1–S6）。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import {
  DESIGN_H,
  DESIGN_W,
  liveVisibleXMaxVal,
  liveVisibleXMinVal,
  setLiveVisibleXBounds,
} from '../src/config/tuning/layout.js';
import { createVfxEmitEvent } from '../src/config/vfx-events.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import {
  clipGameplayVfxToViewport,
  createVfxLifecycleState,
  evaluateVfxLifecycle,
  isPlayModalOpen,
  VFX_LC_CAMERA_FADE,
  VFX_LC_MODAL_BLOCKED,
  VFX_LC_MODAL_FADE,
  VFX_LC_NONE,
  VFX_LC_RESET_LEVEL,
} from '../src/view/vfx-event-coords.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const COORDS_PATH = resolve(REPO_ROOT, 'games/beads/src/view/vfx-event-coords.ts');
const RUNNER_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts');
const DIRECTOR_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-director.ts');
const BOOTSTRAP_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/BeadsBootstrap.ts');
const DRAW_GRID_PATH = resolve(REPO_ROOT, 'games/beads/src/view/play-page/draw-grid.ts');
const COMBO_VFX_PATH = resolve(REPO_ROOT, 'games/beads/src/view/play-page/draw-combo-vfx.ts');
const LOCATE_PATH = resolve(REPO_ROOT, 'games/beads/src/view/play-page/draw-grid/overlays-locate.ts');

type Snap = Parameters<typeof drawPlayPage>[1];

function makeBaseSnap(): Snap {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel()],
    saveKey: 'wxgame.beads.test.vfx-v11-wave2',
  });
  return {
    ...h.game.snapshot,
    trayCanExpand: false,
    reduceMotion: false,
    debugFlags: 0,
    panoramaMode: 0,
    urgentVisual: false,
    hourglassFreezeRemainingSec: 0,
    flowComboTier: 0,
    flowComboWindowRatio: 0,
    flowAuraGraduated: false,
    comboVfxKind: '',
    comboVfxProgress: 0,
    comboVfxRow: -1,
    comboVfxCol: -1,
    comboPulseProgress: 0,
    comboPulseRow: -1,
    comboPulseCol: -1,
    comboPulseTier: 0,
    comboToastCount: 0,
    impactCount: 0,
    colorWaveProgress: 0,
    waveProgress: 0,
    ironFused: false,
    confettiProgress: 0,
    colorCompleteRingProgress: 0,
    colorCompleteRingRow: -1,
    colorCompleteRingCol: -1,
    panelVisible: false,
    clearPanelVisible: false,
    finishPanelVisible: false,
    sprintSettleVisible: false,
    failOverlayActive: false,
    buyConfirmModalState: 'closed',
    camZoom: 1,
    gridLeft: 100,
    gridTop: 900,
  };
}

function renderPlay(snap: Snap, gpuActive: boolean): readonly DrawCommand[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true, { gpuPowerupVfxActive: gpuActive });
  return b.end().commands;
}

function countLines(filePath: string): number {
  const raw = readFileSync(filePath, 'utf8');
  const trimmed = raw.endsWith('\n') ? raw.slice(0, -1) : raw;
  return trimmed.split('\n').length;
}

describe('WXG-T-1470 S1 · 相机缩放/拖拽分层快淡出与阈值检测', () => {
  it('camZoom / gridLeft / gridTop 越阈值时触发 VFX_LC_CAMERA_FADE，微抖不触发', () => {
    const st = createVfxLifecycleState();
    const s0 = makeBaseSnap();
    expect(evaluateVfxLifecycle(st, s0, true, false, false, true)).toBe(VFX_LC_NONE);

    // 微抖（在阈值内）：不触发
    const sTiny = { ...s0, camZoom: 1.001, gridLeft: 101, gridTop: 901 };
    expect(evaluateVfxLifecycle(st, sTiny, true, false, false, true)).toBe(VFX_LC_NONE);

    // 缩放变化 > 0.002
    const sZoom = { ...sTiny, camZoom: 1.1 };
    expect(evaluateVfxLifecycle(st, sZoom, true, false, false, true)).toBe(VFX_LC_CAMERA_FADE);

    // 平移变化 > 1.5
    const sPanX = { ...sZoom, gridLeft: 110 };
    expect(evaluateVfxLifecycle(st, sPanX, true, false, false, true)).toBe(VFX_LC_CAMERA_FADE);

    const sPanY = { ...sPanX, gridTop: 910 };
    expect(evaluateVfxLifecycle(st, sPanY, true, false, false, true)).toBe(VFX_LC_CAMERA_FADE);
  });

  it('vfx-pool-runner.ts 仅对 !isFlight && durationMs >= 300 槽挂入淡出且重复调用不重置 fadeLeftMs', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    expect(src).toContain('fadeOutActive(fadeMs = 70, includeAllModal = false): void');
    expect(src).toContain('Math.max(40, Math.min(80, Math.round(fadeMs)))');
    expect(src).toContain('!includeAllModal && (s.isFlight || s.durationMs < 300)');
    expect(src).toContain('s.fadeLeftMs > 0 ? Math.min(s.fadeLeftMs, dur) : dur');
    expect(src).toContain('fadeLeftMs: 0, fadeDurMs: 0');
    expect(src).toContain('slot.fadeLeftMs = 0; slot.fadeDurMs = 0;');
    // 弹窗模式同时收紧丝带与粒子池
    expect(src).toContain('this._ribbonPool');
    expect(src).toContain('s.ps.stopSystem()');
    expect(src).toContain('this._burstPsPool');
    expect(src).toContain('this._trailPsPool');
    expect(src).toContain('this._finalePsPool');
  });
});

describe('WXG-T-1470 S2 · 7 类阻断性弹窗上升沿快淡出与过关彩带放行', () => {
  it('isPlayModalOpen 覆盖其余 7 类阻断性弹窗入口，clearPanelVisible 放行 victory-finale', () => {
    const base = makeBaseSnap();
    expect(isPlayModalOpen(base, false)).toBe(false);
    expect(isPlayModalOpen({ ...base, clearPanelVisible: true }, false)).toBe(false);
    expect(isPlayModalOpen(base, true)).toBe(true);
    expect(isPlayModalOpen({ ...base, panelVisible: true }, false)).toBe(true);
    expect(isPlayModalOpen({ ...base, finishPanelVisible: true }, false)).toBe(true);
    expect(isPlayModalOpen({ ...base, sprintSettleVisible: true }, false)).toBe(true);
    expect(isPlayModalOpen({ ...base, failOverlayActive: true }, false)).toBe(true);
    expect(isPlayModalOpen({ ...base, buyConfirmModalState: 'open' }, false)).toBe(true);
    expect(
      isPlayModalOpen(
        {
          ...base,
          rankPanel: {
            visible: true,
            progress: 1,
            modalState: 'open',
            interactive: true,
            state: 'ready',
            board: 'settle-total',
            count: 0,
            settings: false,
            canvas: false,
            tabs: true,
          },
        },
        false,
      ),
    ).toBe(true);
  });

  it('clearPanelVisible 同帧不触发 MODAL_FADE，切下一关/重玩/离局立即返回 RESET_LEVEL', () => {
    const st = createVfxLifecycleState();
    const s0 = makeBaseSnap();
    evaluateVfxLifecycle(st, s0, true, false, false, true);

    const sClear = { ...s0, clearPanelVisible: true };
    expect(evaluateVfxLifecycle(st, sClear, true, false, true, false)).toBe(VFX_LC_NONE);
    expect(st.modalOpen).toBe(false);

    // 切下一关
    expect(
      evaluateVfxLifecycle(st, { ...sClear, levelIndex: sClear.levelIndex + 1 }, true, false, false, true),
    ).toBe(VFX_LC_RESET_LEVEL);

    // 重玩（终态 → playing）
    evaluateVfxLifecycle(st, sClear, true, false, true, false);
    expect(evaluateVfxLifecycle(st, s0, true, false, false, true)).toBe(VFX_LC_RESET_LEVEL);

    // 离局回主菜单
    evaluateVfxLifecycle(st, sClear, true, false, true, false);
    expect(evaluateVfxLifecycle(st, sClear, false, false, false, false)).toBe(VFX_LC_RESET_LEVEL);
  });

  it('上升沿返回 MODAL_FADE | MODAL_BLOCKED，持续帧仅返回 MODAL_BLOCKED，关闭后恢复', () => {
    const st = createVfxLifecycleState();
    const s0 = makeBaseSnap();
    evaluateVfxLifecycle(st, s0, true, false, false, true);

    const sModal = { ...s0, panelVisible: true, camZoom: 1.5 };
    const f1 = evaluateVfxLifecycle(st, sModal, true, false, false, false);
    expect(f1).toBe(VFX_LC_MODAL_FADE | VFX_LC_MODAL_BLOCKED);
    expect(st.modalOpen).toBe(true);

    const f2 = evaluateVfxLifecycle(st, sModal, true, false, false, false);
    expect(f2).toBe(VFX_LC_MODAL_BLOCKED);
    expect(st.modalOpen).toBe(true);

    const f3 = evaluateVfxLifecycle(st, { ...s0, camZoom: 1.5 }, true, false, false, true);
    expect(f3).toBe(VFX_LC_NONE);
    expect(st.modalOpen).toBe(false);
  });
});

describe('WXG-T-1470 S3 · 离局/切关/同关终态重开即时清场', () => {
  it('离局回主菜单触发 RESET_LEVEL 且复位状态', () => {
    const st = createVfxLifecycleState();
    const s0 = makeBaseSnap();
    evaluateVfxLifecycle(st, s0, true, false, false, true);

    expect(evaluateVfxLifecycle(st, s0, false, false, false, false)).toBe(VFX_LC_RESET_LEVEL);
    expect(st.wasInPlay).toBe(false);
    expect(st.hasLevel).toBe(false);
    expect(st.hasCamera).toBe(false);
    // 持续离局不重复触发
    expect(evaluateVfxLifecycle(st, null, false, false, false, false)).toBe(VFX_LC_NONE);
  });

  it('切关（mode/levelIndex/levelId）与终态重开均返回 RESET_LEVEL 且不误触发 CAMERA_FADE', () => {
    const st = createVfxLifecycleState();
    const s0 = makeBaseSnap();
    evaluateVfxLifecycle(st, s0, true, false, false, true);

    const sNext = { ...s0, levelIndex: s0.levelIndex + 1, camZoom: 1.8, gridLeft: 300 };
    expect(evaluateVfxLifecycle(st, sNext, true, false, false, true)).toBe(VFX_LC_RESET_LEVEL);

    const sMode = { ...sNext, mode: 'zen' as const, camZoom: 2.0 };
    expect(evaluateVfxLifecycle(st, sMode, true, false, false, true)).toBe(VFX_LC_RESET_LEVEL);

    const sId = { ...sMode, levelId: 'other-id', gridTop: 400 };
    expect(evaluateVfxLifecycle(st, sId, true, false, false, true)).toBe(VFX_LC_RESET_LEVEL);

    // 终态 → playing 视为同关重开
    evaluateVfxLifecycle(st, sId, true, false, true, false);
    expect(
      evaluateVfxLifecycle(st, { ...sId, camZoom: 1.0, gridLeft: 0 }, true, false, false, true),
    ).toBe(VFX_LC_RESET_LEVEL);
  });
});

describe('WXG-T-1470 S4 · 屏外退化与 drawFlights 同源', () => {
  it('TRAY_TO_BOARD 目标离屏跳过，BOARD_TO_BOARD 单起点离屏钳位、双离屏跳过，impact 离屏跳过', () => {
    const prevMin = liveVisibleXMinVal();
    const prevMax = liveVisibleXMaxVal();
    setLiveVisibleXBounds(0, DESIGN_W);
    try {
      const snap = makeBaseSnap();
      const ev = createVfxEmitEvent();
      ev.cellSize = 48;

      // stage=1: 终点离屏 → false
      ev.kind = 'flight-start';
      ev.stage = 1;
      ev.x = 300;
      ev.y = 900;
      ev.toX = DESIGN_W + 200;
      ev.toY = 400;
      expect(clipGameplayVfxToViewport(ev, snap, DESIGN_H)).toBe(false);

      // stage=1: 终点在屏内 → true
      ev.toX = 360;
      ev.toY = 400;
      expect(clipGameplayVfxToViewport(ev, snap, DESIGN_H)).toBe(true);

      // stage=2: 仅起点离屏 → 钳位到 [half, DESIGN_W - half] × [half, DESIGN_H - half]
      ev.stage = 2;
      ev.x = -120;
      ev.y = DESIGN_H + 80;
      ev.toX = 400;
      ev.toY = 500;
      expect(clipGameplayVfxToViewport(ev, snap, DESIGN_H)).toBe(true);
      expect(ev.x).toBe(24);
      expect(ev.y).toBe(DESIGN_H - 24);

      // stage=2: 起终点双离屏 → false
      ev.x = -200;
      ev.y = -200;
      ev.toX = DESIGN_W + 200;
      ev.toY = DESIGN_H + 200;
      expect(clipGameplayVfxToViewport(ev, snap, DESIGN_H)).toBe(false);

      // impact 离屏 → false；屏内 → true
      ev.kind = 'impact';
      ev.x = -100;
      ev.y = 400;
      expect(clipGameplayVfxToViewport(ev, snap, DESIGN_H)).toBe(false);
      ev.x = 200;
      ev.y = 400;
      expect(clipGameplayVfxToViewport(ev, snap, DESIGN_H)).toBe(true);
    } finally {
      setLiveVisibleXBounds(prevMin, prevMax);
    }
  });
});

describe('WXG-T-1470 S5 · 2D Lv3+ 连击与单色齐备双轨去重', () => {
  it('GPU 激活时退让 2D Lv3+ burst 斜扫多边形与 colorCompleteRing，保留木牌、星芒与常驻盘缘', () => {
    const snap = makeBaseSnap();
    snap.comboVfxKind = 'burst';
    snap.comboVfxProgress = 0.5;
    snap.comboVfxRow = 1;
    snap.comboVfxCol = 1;
    snap.colorCompleteRingProgress = 0.5;
    snap.colorCompleteRingRow = 1;
    snap.colorCompleteRingCol = 1;
    snap.colorCompleteRingColorIdx = 1;
    snap.flowComboTier = 4;
    snap.flowComboWindowRatio = 0.8;
    snap.comboToastCount = 1;
    snap.comboToastTiers = [3, 0, 0, 0];
    snap.comboToastStreaks = [5, 0, 0, 0];
    snap.comboToastProgress = [0.4, 0, 0, 0];

    const cmds2d = renderPlay(snap, false);
    const cmdsGpu = renderPlay(snap, true);

    const polys2d = cmds2d.filter((c) => c.kind === 'polygon').length;
    const polysGpu = cmdsGpu.filter((c) => c.kind === 'polygon').length;
    expect(polysGpu).toBeLessThan(polys2d);

    const circles2d = cmds2d.filter((c) => c.kind === 'circle').length;
    const circlesGpu = cmdsGpu.filter((c) => c.kind === 'circle').length;
    expect(circlesGpu).toBeLessThan(circles2d);

    // 保留连击木牌/飘字文案
    const textsGpu = cmdsGpu.filter((c) => c.kind === 'text');
    expect(textsGpu.length).toBeGreaterThan(0);

    // 纯 burst（无常驻盘缘）时 GPU 激活退让 3 层 burst 盘缘
    const snapPureBurst = { ...snap, flowComboTier: 0, flowComboWindowRatio: 0, colorCompleteRingProgress: 0 };
    const pure2d = renderPlay(snapPureBurst, false);
    const pureGpu = renderPlay(snapPureBurst, true);
    expect(pureGpu.length).toBeLessThan(pure2d.length);
  });
});

describe('WXG-T-1470 S6 · 静态接线、§20-3 与三模块行数红线', () => {
  it('行数上限、§20-3 禁判及 BeadsBootstrap / director / 2D 视图接线齐全', () => {
    expect(countLines(RUNNER_PATH)).toBeLessThanOrEqual(320);
    expect(countLines(DIRECTOR_PATH)).toBeLessThanOrEqual(260);
    expect(countLines(DRAW_GRID_PATH)).toBeLessThanOrEqual(241);

    const coordsSrc = readFileSync(COORDS_PATH, 'utf8');
    expect(coordsSrc).not.toMatch(/\b(screen|overlay|phase)\s*[!=]==/);

    const dirSrc = readFileSync(DIRECTOR_PATH, 'utf8');
    expect(dirSrc).toContain('fadeOutBoardMediumFx(fadeMs = 70)');
    expect(dirSrc).toContain('fadeOutForModal(fadeMs = 70)');

    const bootSrc = readFileSync(BOOTSTRAP_PATH, 'utf8');
    expect(bootSrc).toContain('onAfterRender(): void');
    expect(bootSrc).toContain('evaluateVfxLifecycle');
    expect(bootSrc).toContain('clipGameplayVfxToViewport');
    expect(bootSrc).toContain('resolveGameplayVfxDesignCoords');
    expect(bootSrc).toContain('vfxLifecycle.modalOpen');

    const comboSrc = readFileSync(COMBO_VFX_PATH, 'utf8');
    expect(comboSrc).toContain('burstRimAllowed && !gpuVfxActive');
    expect(comboSrc).toContain('!rm && !gpuVfxActive');

    const locateSrc = readFileSync(LOCATE_PATH, 'utf8');
    expect(locateSrc).toContain('!gpuVfxActive &&');
  });
});

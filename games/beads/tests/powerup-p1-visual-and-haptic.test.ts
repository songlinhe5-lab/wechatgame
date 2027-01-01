/**
 * powerup-p1-visual-and-haptic.test.ts — WXG-T-1494 道具 P1 四项视觉与手感回归测试。
 *
 * 覆盖：
 *  - P1-1（扫豆刷）：真实落点锚点（分簇时不落空地）+ `targetColSpan` 像素跨度 + 无冗余 `groupLand` + GPU 丝带对准真实跨度
 *  - P1-2（熨贴片）：`gridPitch` 精确尺寸 + 三拍时机（Beat 1 outExpo/全窗闪、Beat 2 sheen 150ms+对角丝带、Beat 3 steamPuff ≥280ms）+ 热压微沉
 *  - P1-3（抖豆筛）：Lv3 解除 440px 截断 + 双竹金筛缘弧线 + 筛缘甩屑 + 瞄准四向刻度
 *  - P1-4（定格沙漏）：顶环+全盘覆盖冰霜波 + `hourglass:activated`/`hourglass:thaw-warn` 双触觉闭环
 */
import { describe, expect, it } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  createRng,
  type EventMap,
  type GameServices,
  type HapticKind,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { DEFAULT_TUNING } from '../src/config/tuning.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { createVfxEmitEvent, fillPowerupVfxEvent, VFX_EVENT_BUS_TOPIC, type VfxEmitEvent } from '../src/config/vfx-events.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { hapticKindFor } from '../src/game/beads-game/effects-dispatch.js';
import { createSnapshot } from '../src/game/state.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, beadInksFor } from '../src/view/palette.js';
import { evalFilledCell } from '../src/view/play-page/draw-grid/cell-filled-draft.js';
import type { GridFrameCtx } from '../src/view/play-page/draw-grid/base-helpers.js';
import { drawAimOverlay } from '../src/view/play-page/powerup/aim-overlay.js';
import { boardCenterX } from '../src/view/play-page/shared.js';
import { resolvePowerupVfxDesignCoords } from '../src/view/powerup-vfx-coords.js';
import { simpleTestLevel } from './helpers.js';

interface PowerupFxDecision {
  readonly allowed: boolean;
  readonly emitScale: number;
  readonly useLiteRingShader: boolean;
  readonly skipSecondaryRing: boolean;
}

interface PowerupGpuSpawnSpec {
  kind: 'impact' | 'flight' | 'overlay';
  matKind: string;
  useLiteShader: boolean;
  x: number; y: number; toX: number; toY: number;
  baseScale: number; endScale: number;
  durationMs: number; colorHex: string; particles: number;
  widthPx?: number; heightPx?: number; slot?: string; delayMs?: number; easing?: string;
}

interface PowerupGpuFxHost {
  readonly themeId: 'classic' | 'window-sakura';
  readonly reduceMotion: boolean;
  readonly designW: number;
  readonly designH: number;
  readonly rimFlowMuted: boolean;
  readonly allowRimFlow: boolean;
  nextRand(): number;
  markFullscreenOverdraw(): void;
  spawnSlot(spec: PowerupGpuSpawnSpec): boolean;
  spawnRibbonArc(
    sx: number, sy: number, ex: number, ey: number,
    curveLiftPx: number, durationMs: number, colorHex: string,
    segments: number, widthPx: number, delayMs: number,
    peakAlphaMul?: number,
  ): boolean;
  spawnParticlePreset(
    presetKey: string, x: number, y: number, colorHex: string, emitScale: number,
  ): boolean;
}

const GPU_FX_PATH = '../cocos/assets/scripts/vfx/powerup-gpu-fx.js';
const loadDispatch = async () =>
  ((await import(/* @vite-ignore */ GPU_FX_PATH)) as {
    dispatchPowerupGpuFx: (ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision) => boolean;
  }).dispatchPowerupGpuFx;

const FULL_DECISION: PowerupFxDecision = {
  allowed: true,
  emitScale: 1,
  useLiteRingShader: false,
  skipSecondaryRing: false,
};

interface RecordedRibbon {
  sx: number; sy: number; ex: number; ey: number;
  lift: number; dur: number; color: string; delay: number;
}

function createFakeGpuHost(opts?: { reduceMotion?: boolean }) {
  const spawns: PowerupGpuSpawnSpec[] = [];
  const ribbons: RecordedRibbon[] = [];
  const presets: string[] = [];
  let randSeed = 0x12345678;
  const host: PowerupGpuFxHost = {
    themeId: 'classic',
    reduceMotion: opts?.reduceMotion ?? false,
    designW: DESIGN_W,
    designH: DESIGN_H,
    rimFlowMuted: false,
    allowRimFlow: true,
    nextRand: () => {
      randSeed = (randSeed * 1664525 + 1013904223) >>> 0;
      return randSeed / 4294967296;
    },
    markFullscreenOverdraw: () => {},
    spawnSlot: (spec) => {
      spawns.push({ ...spec });
      return true;
    },
    spawnRibbonArc: (sx, sy, ex, ey, lift, dur, color, _segs, _w, delay) => {
      ribbons.push({ sx, sy, ex, ey, lift, dur, color, delay });
      return true;
    },
    spawnParticlePreset: (key) => {
      presets.push(key);
      return true;
    },
  };
  return { host, spawns, ribbons, presets };
}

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

function setupGame(saveKey: string) {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const events = new EventBus<EventMap>();
  const emittedVfx: VfxEmitEvent[] = [];
  const haptics: { kind: HapticKind }[] = [];
  events.on(VFX_EVENT_BUS_TOPIC, (payload) => {
    emittedVfx.push({ ...(payload as VfxEmitEvent) });
  });
  events.on('haptic:trigger', (payload) => {
    haptics.push(payload as { kind: HapticKind });
  });
  const services: GameServices = {
    events,
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage: platform.createStorage(),
    rng: createRng(`${saveKey}-rng`),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const game = new BeadsGame({
    levels: [simpleTestLevel({ time: 120 })],
    noBootAssembly: true,
    armClockOnStart: true,
    hourglassSlotEnabled: true,
    powerupAimingEnabled: true,
    onConsumePowerupInventory: () => true,
    saveKey,
  });
  game.init(services);
  return { game, events, emittedVfx, haptics };
}

describe('P1-1: 扫豆刷真实落点簇与去冗余 groupLand', () => {
  it('分簇清空两端列时 anchor 必为真实落点格，携带 targetColSpan 且不写冗余 groupLand', async () => {
    const dispatchPowerupGpuFx = await loadDispatch();
    const { game, emittedVfx } = setupGame('wxgame.beads.test.p1-tray-span');
    const g = game.grid;
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cell = g.cell(r, c);
        if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
      }
    }
    const leftPt = { r: 0, c: 0, req: g.requiredColor(0, 0) };
    const rightPt = { r: 0, c: g.cols - 1, req: g.requiredColor(0, g.cols - 1) };
    g.clearCell(leftPt.r, leftPt.c);
    g.clearCell(rightPt.r, rightPt.c);
    game.tray.insertGrouped(leftPt.req);
    game.tray.insertGrouped(rightPt.req);

    expect(game.usePowerupAnchored('trayRestore', 0, 0, 0, 1)).toBe(true);
    const snap = game.snapshot;
    expect(snap.groupLandCount).toBe(0);

    const ev = emittedVfx.find((e) => e.powerupKind === 'trayRestore')!;
    expect(ev).toBeDefined();
    const hitLeft = ev.anchorRow === leftPt.r && ev.anchorCol === leftPt.c;
    const hitRight = ev.anchorRow === rightPt.r && ev.anchorCol === rightPt.c;
    expect(hitLeft || hitRight).toBe(true);
    expect(ev.rectY).toBe(0);
    expect(ev.rectH).toBe(g.cols);

    // 坐标换算：rectY=minTargetColX, rectH=widthPx
    resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    const minX = boardCenterX(snap, 0);
    const maxX = boardCenterX(snap, g.cols - 1);
    expect(ev.rectY).toBeCloseTo(minX, 4);
    expect(ev.rectH).toBeCloseTo(maxX - minX, 4);

    // GPU Beat 2 短风弧（delay >= 42ms）：贴着托盘上沿向上扬起即散开，横向覆盖托盘跨度
    const gpu = createFakeGpuHost();
    expect(dispatchPowerupGpuFx(ev, gpu.host, FULL_DECISION)).toBe(true);
    const breeze = gpu.ribbons.filter((r) => r.delay >= 42);
    expect(breeze.length).toBe(3);
    for (const r of breeze) {
      expect(r.ey).toBeLessThan(r.sy);
    }
    expect(breeze[0]!.sx).toBeLessThan(breeze[2]!.sx);
  });
});

describe('P1-2: 熨贴片 gridPitch 精确尺寸、三拍对齐与热压微沉', () => {
  it('resolvePowerupVfxDesignCoords 含槽距，dispatchWindowRestore 三拍对齐', async () => {
    const dispatchPowerupGpuFx = await loadDispatch();
    const snap = makeSnap();
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, {
      powerupKind: 'windowRestore',
      x: 0, y: 0, rectX: 1, rectY: 1, rectW: 6, rectH: 6, anchorRow: 3, anchorCol: 3, durationMs: 650,
    });
    resolvePowerupVfxDesignCoords(ev, snap, DESIGN_H);
    // 6×40 + 5×(44-40) = 260
    expect(ev.rectW).toBeCloseTo(260, 4);
    expect(ev.rectH).toBeCloseTo(260, 4);

    const gpu = createFakeGpuHost();
    expect(dispatchPowerupGpuFx(ev, gpu.host, FULL_DECISION)).toBe(true);
    const flash = gpu.spawns.find((s) => s.slot === 'softGlow')!;
    expect(flash.widthPx).toBeCloseTo(260 * 0.94, 2);
    expect(flash.easing).toBe('outExpo');
    const rim = gpu.spawns.find((s) => s.matKind === 'rim')!;
    expect(rim.baseScale).toBeCloseTo(1.10, 4);
    expect(rim.easing).toBe('outExpo');
    const sheen = gpu.spawns.find((s) => s.matKind === 'sheen')!;
    expect(sheen.delayMs).toBe(150);
    expect(sheen.durationMs).toBe(380);
    expect(gpu.ribbons.length).toBe(1);
    expect(gpu.ribbons[0]!.delay).toBe(155);
    const puffs = gpu.spawns.filter((s) => s.slot === 'steamPuff');
    expect(puffs.length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...puffs.map((p) => p.delayMs ?? 0))).toBeGreaterThanOrEqual(280);
  });

  it('evalFilledCell 在 windowRestore 归位窗内产生负 lift 热压下沉，reduceMotion 归 0', () => {
    const run = (reduceMotion: boolean): number => {
      const snap = makeSnap();
      snap.reduceMotion = reduceMotion;
      snap.solverPowerupKind = 'windowRestore';
      snap.solverProgress = 0.5;
      snap.solverCellCount = 1;
      snap.solverLandCount = 1;
      snap.solverLandRows[0] = 0;
      snap.solverLandCols[0] = 0;
      snap.solverLandSteps[0] = 0;
      const cell = { state: 'filled' as const, colorIdx: 1, beadColorIdx: 1, void: false, locked: false };
      snap.cells[0] = cell;
      const inks = beadInksFor(simpleTestLevel());
      const ctx = {
        pop: { scale: 1, contactAlpha: 0, contactWidth: 0, shadowAlpha: 0, shadowDy: 0 },
        wave: { active: false, scale: 1, dy: 0 },
        ironState: { active: false, stage: 0, elapsedMs: 0, peelProgress: 0 },
        ironOn: false,
        boardScale: 1,
        boardCx: 0,
        boardCy: 0,
        cue: 'off',
        cwT: 0,
        cwWindow: 0,
        cwFlashDelay: 0,
        cwColor: 0,
        solverN: 1,
        solverT: 260,
        solverHintA: 0,
        beadDrawInset: 0,
        dimMix: 0,
        activeColor: 0,
        liftScale: 1,
        groupLastRank: 0,
        boardFlightCount: 0,
        bfMinR: 0,
        bfMaxR: 0,
        bfMinC: 0,
        bfMaxC: 0,
        tileOpts: {},
        hideBoard: false,
        hideBeads: false,
        settleGlint: 'off',
        focusInk: '#000000',
        blockCueOn: false,
        blockRingA: 0,
        gpuVfxActive: false,
      } as unknown as GridFrameCtx;
      const ev = evalFilledCell(snap, inks, ctx, 0, 0, cell, boardCenterX(snap, 0), 980);
      return ev.opts.lift ?? 0;
    };
    expect(run(false)).toBeLessThan(0);
    expect(run(true)).toBe(0);
  });
});

describe('P1-3: 抖豆筛解除 440px 截断、筛缘弧线/甩屑与瞄准刻度', () => {
  it('Lv3 筛圈直径突破 440px 上限；Beat 1 双弧线 + Beat 3 从筛缘甩出', async () => {
    const dispatchPowerupGpuFx = await loadDispatch();
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, {
      powerupKind: 'randomRestore',
      x: 375, y: 600, radiusPx: 260, durationMs: 620,
    });
    const gpu = createFakeGpuHost();
    expect(dispatchPowerupGpuFx(ev, gpu.host, FULL_DECISION)).toBe(true);

    const rings = gpu.spawns.filter((s) => s.matKind === 'ring');
    expect(rings.length).toBe(2);
    expect(rings[0]!.widthPx).toBeGreaterThan(500);
    expect(rings[0]!.delayMs).toBe(140);
    expect(gpu.ribbons.length).toBe(2);

    const chips = gpu.spawns.filter((s) => s.slot === 'primarySprite' || s.slot === 'secondarySprite');
    expect(chips.length).toBeGreaterThanOrEqual(4);
    for (const c of chips) {
      expect(Math.hypot(c.x - 375, c.y - 600)).toBeGreaterThan(100);
    }
  });

  it('randomRestore 瞄准预览绘制色板停靠条与独立确认胶囊', () => {
    const snap = makeSnap();
    snap.aimingPowerup = 'randomRestore';
    snap.aimingColorIdx = 1;
    snap.aimingColorCount = 2;
    snap.aimingColors[0] = 1;
    snap.aimingColors[1] = 2;
    snap.aimingCount = 6;
    snap.aimingTotalForColor = 8;
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawAimOverlay(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const texts = b.end().commands.filter((c) => c.kind === 'text').map((c) => c.text);
    expect(texts.some((t) => t.includes('切色'))).toBe(true);
    expect(texts.some((t) => t.includes('归位 6/8'))).toBe(true);
  });
});

describe('P1-4: 定格沙漏全盘覆盖冰霜波与双触觉闭环', () => {
  it('GPU 发射顶环（240ms）与全盘覆盖 ringFrost（直径 ≥ designH * 0.9）', async () => {
    const dispatchPowerupGpuFx = await loadDispatch();
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, {
      powerupKind: 'hourglass',
      x: 620, y: 1180, toX: 375, toY: 120, freezeSec: 18, durationMs: 680,
    });
    const gpu = createFakeGpuHost();
    expect(dispatchPowerupGpuFx(ev, gpu.host, FULL_DECISION)).toBe(true);
    const frostRings = gpu.spawns.filter((s) => s.matKind === 'ringFrost');
    expect(frostRings.length).toBe(2);
    expect(frostRings[0]!.delayMs).toBe(240);
    expect(frostRings[1]!.delayMs).toBe(285);
    expect(frostRings[1]!.widthPx).toBeGreaterThanOrEqual(DESIGN_H * 0.9);
  });

  it('hapticKindFor 与 BeadsGame 端到端对 hourglass:activated/thaw-warn 派发 medium/light', () => {
    expect(hapticKindFor('hourglass:activated')).toBe('medium');
    expect(hapticKindFor('hourglass:thaw-warn')).toBe('light');

    const { game, haptics } = setupGame('wxgame.beads.test.p1-hg-haptic');
    expect(game.useHourglass()).toBe(true);
    expect(haptics.some((h) => h.kind === 'medium')).toBe(true);

    haptics.length = 0;
    for (let i = 0; i < Math.round(17 / (1 / 60)); i++) {
      game.update(1 / 60);
    }
    expect(haptics.some((h) => h.kind === 'light')).toBe(true);
  });

  it('[WXG-T-1489] windowRestore / randomRestore / hourglass 均按 ev.tier 实现 Lv1 < Lv2 < Lv3 视觉阶梯', async () => {
    const dispatchPowerupGpuFx = await loadDispatch();
    const run = (kind: 'windowRestore' | 'randomRestore' | 'hourglass', tier: number) => {
      const ev = createVfxEmitEvent();
      fillPowerupVfxEvent(ev, {
        powerupKind: kind,
        x: 375, y: 640, toX: 375, toY: 120,
        rectW: 260, rectH: 260, radiusPx: 140, freezeSec: 18, tier, durationMs: 650,
      });
      const gpu = createFakeGpuHost();
      expect(dispatchPowerupGpuFx(ev, gpu.host, FULL_DECISION)).toBe(true);
      return { spawns: gpu.spawns.length, ribbons: gpu.ribbons.length };
    };
    for (const kind of ['windowRestore', 'randomRestore', 'hourglass'] as const) {
      const l1 = run(kind, 1);
      const l2 = run(kind, 2);
      const l3 = run(kind, 3);
      expect(l2.spawns + l2.ribbons, `${kind} Lv2 > Lv1`).toBeGreaterThan(l1.spawns + l1.ribbons);
      expect(l3.spawns + l3.ribbons, `${kind} Lv3 > Lv2`).toBeGreaterThan(l2.spawns + l2.ribbons);
    }
  });

  it('[WXG-T-1499] window-sakura 下沙漏 Lv1-Lv3 恒锁青瓷冷色系且 reduceMotion 全阶退化为单环', async () => {
    const dispatchPowerupGpuFx = await loadDispatch();
    const isCeladonOrFrost = (hex: string): boolean => {
      const h = hex.replace('#', '');
      if (h.length !== 6) return false;
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      // 青瓷/霜白特征：G 通道 ≥ R 且 B 通道 ≥ R（零暖金/樱粉泄漏）
      return g >= r && b >= r;
    };
    for (const tier of [1, 2, 3] as const) {
      const gpu = createFakeGpuHost();
      const sakuraHost: PowerupGpuFxHost = { ...gpu.host, themeId: 'window-sakura' };
      const ev = createVfxEmitEvent();
      fillPowerupVfxEvent(ev, {
        powerupKind: 'hourglass', x: 620, y: 1180, toX: 375, toY: 120, freezeSec: 20, tier, durationMs: 680,
      });
      expect(dispatchPowerupGpuFx(ev, sakuraHost, FULL_DECISION)).toBe(true);
      for (const s of gpu.spawns) expect(isCeladonOrFrost(s.colorHex), `spawn ${s.colorHex}`).toBe(true);
      for (const r of gpu.ribbons) expect(isCeladonOrFrost(r.color), `ribbon ${r.color}`).toBe(true);
    }
    for (const kind of ['windowRestore', 'randomRestore', 'trayRestore', 'hourglass'] as const) {
      const gpu = createFakeGpuHost({ reduceMotion: true });
      const ev = createVfxEmitEvent();
      fillPowerupVfxEvent(ev, {
        powerupKind: kind, x: 375, y: 640, toX: 375, toY: 120, rectW: 260, rectH: 260, radiusPx: 140, tier: 3, durationMs: 650,
      });
      expect(dispatchPowerupGpuFx(ev, gpu.host, FULL_DECISION)).toBe(true);
      expect(gpu.spawns.length, `${kind} reduceMotion 仅 1 环`).toBe(1);
      expect(gpu.ribbons.length, `${kind} reduceMotion 零丝带`).toBe(0);
      expect(gpu.spawns[0]!.matKind).toBe(kind === 'hourglass' ? 'ringFrost' : 'ring');
    }
  });
});

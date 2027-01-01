/**
 * powerup-gpu-vfx-events.test.ts — WXG-T-1455 四道具 GPU 事件契约、方案 1 配色、四档降级与壳层静态门禁。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
  type DrawCommand,
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  VFX_EVENT_BUS_TOPIC,
  createVfxEmitEvent,
  fillPowerupVfxEvent,
  resolvePowerupGpuPalette,
  type VfxEmitEvent,
  type VfxPowerupKind,
} from '../src/config/vfx-events.js';
import { VfxQualityGovernor } from '../src/systems/vfx-quality-governor.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { powerupCardRects } from '../src/config/tuning/powerup-layout.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { renderPlayPage } from '../src/ui/play-binding.js';
import { boardCenterX, boardCenterY } from '../src/view/play-page/shared.js';
import { simpleTestLevel } from './helpers.js';

const ROOT = resolve(__dirname, '../../..');
const readText = (rel: string): string => readFileSync(resolve(ROOT, rel), 'utf8');

function setupGame(saveKey: string) {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const events = new EventBus<EventMap>();
  const emitted: VfxEmitEvent[] = [];
  events.on(VFX_EVENT_BUS_TOPIC, (payload) => {
    emitted.push({ ...(payload as VfxEmitEvent) });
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
    levels: [simpleTestLevel()],
    noBootAssembly: true,
    armClockOnStart: true,
    hourglassSlotEnabled: true,
    powerupAimingEnabled: true,
    onConsumePowerupInventory: () => true,
    saveKey,
  });
  game.init(services);
  const g = game.grid;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
    }
  }
  const coords: { r: number; c: number; req: number }[] = [];
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void) coords.push({ r, c, req: g.requiredColor(r, c) });
    }
  }
  for (let i = 0; i < coords.length; i++) {
    const j = coords.findIndex((x, idx) => idx > i && x.req !== coords[i]!.req);
    if (j > i) {
      g.setBead(coords[i]!.r, coords[i]!.c, coords[j]!.req);
      g.setBead(coords[j]!.r, coords[j]!.c, coords[i]!.req);
      break;
    }
  }
  return { game, emitted };
}

describe('Scenario 1: 四道具事件真链与零分配载荷', () => {
  it('fillPowerupVfxEvent 原地覆写复用同一对象并清零残留字段', () => {
    const slot = createVfxEmitEvent();
    slot.freezeSec = 99;
    slot.radiusPx = 42;
    const ret = fillPowerupVfxEvent(slot, {
      powerupKind: 'windowRestore',
      x: 100,
      y: 200,
      rectX: 1,
      rectY: 2,
      rectW: 6,
      rectH: 6,
      anchorRow: 3,
      anchorCol: 4,
      beadCount: 5,
      durationMs: 650,
    });
    expect(ret).toBe(slot);
    expect(slot.kind).toBe('powerup-sweep');
    expect(slot.powerupKind).toBe('windowRestore');
    expect(slot.freezeSec).toBe(0);
    expect(slot.radiusPx).toBe(0);
    expect(slot.rectW).toBe(6);
    expect(slot.beadCount).toBe(5);
    expect(slot.tier).toBe(1);
    expect(slot.durationMs).toBe(650);

    fillPowerupVfxEvent(slot, { powerupKind: 'trayRestore', x: 0, y: 0, tier: 3, durationMs: 560 });
    expect(slot.tier).toBe(3);
  });

  it('[WXG-T-1489] 四道具 Lv1 / Lv2 / Lv3 均透传 effectiveLevel 至 powerup-sweep ev.tier', () => {
    for (const lv of [1, 2, 3] as const) {
      const h = setupGame(`wxgame.beads.test.gpu-vfx-tier-${lv}`);
      const g = h.game.grid;
      const req0 = g.requiredColor(0, 0);
      g.clearCell(0, 0);
      h.game.tray.insertGrouped(req0);
      expect(h.game.usePowerup('trayRestore', lv)).toBe(true);
      const ev = h.emitted.find((e) => e.powerupKind === 'trayRestore');
      expect(ev).toBeDefined();
      expect(ev!.tier, `trayRestore Lv${lv} 事件应透传 tier=${lv}`).toBe(lv);

      h.game.setPowerupLevels({ windowRestore: lv, randomRestore: lv, trayRestore: lv, hourglass: lv });
      expect(h.game.useHourglass()).toBe(true);
      const hgEv = h.emitted.find((e) => e.powerupKind === 'hourglass');
      expect(hgEv?.tier, `hourglass Lv${lv} 事件应透传 tier=${lv}`).toBe(lv);
    }
  });

  it('windowRestore / randomRestore / hourglass 触发时各发射 1 次 powerup-sweep', () => {
    const cards = powerupCardRects(true);
    // 1) windowRestore
    const hWin = setupGame('wxgame.beads.test.gpu-vfx-win');
    const winSnap = hWin.game.snapshot;
    expect(hWin.game.tapDesign(cards[0]!.x + cards[0]!.w / 2, cards[0]!.bottom + cards[0]!.h / 2)).toBe(true);
    expect(hWin.game.tapDesign(boardCenterX(winSnap, 0), boardCenterY(winSnap, 0))).toBe(true);
    const winEv = hWin.emitted.find((e) => e.powerupKind === 'windowRestore')!;
    expect(winEv.kind).toBe('powerup-sweep');
    expect(winEv.durationMs).toBe(650);
    expect(winEv.rectW).toBeGreaterThan(0);

    // 2) randomRestore
    const hRand = setupGame('wxgame.beads.test.gpu-vfx-rand');
    const randSnap = hRand.game.snapshot;
    expect(hRand.game.tapDesign(cards[1]!.x + cards[1]!.w / 2, cards[1]!.bottom + cards[1]!.h / 2)).toBe(true);
    expect(hRand.game.tapDesign(boardCenterX(randSnap, 0), boardCenterY(randSnap, 0))).toBe(true);
    const randEv = hRand.emitted.find((e) => e.powerupKind === 'randomRestore')!;
    expect(randEv.durationMs).toBe(620);
    expect(randEv.radiusPx).toBeGreaterThan(0);

    // 3) trayRestore（决策 2A：1 键直发，构造托盘持珠 + 空格）
    const hTray = setupGame('wxgame.beads.test.gpu-vfx-tray');
    const tg = hTray.game.grid;
    const req0 = tg.requiredColor(0, 0);
    tg.clearCell(0, 0);
    hTray.game.tray.insertGrouped(req0);
    const trayRect = cards[2]!;
    expect(hTray.game.tapDesign(trayRect.x + trayRect.w / 2, trayRect.bottom + trayRect.h / 2)).toBe(true);
    expect(hTray.game.snapshot.aimingPowerup).toBe('');
    const trayEv = hTray.emitted.find((e) => e.powerupKind === 'trayRestore');
    expect(trayEv).toBeDefined();
    expect(trayEv!.kind).toBe('powerup-sweep');
    expect(trayEv!.durationMs).toBe(560);
    expect(trayEv!.beadCount).toBeGreaterThan(0);
    expect(trayEv!.toX).toBe(0);
    expect(trayEv!.toY).toBe(0);

    // 4) hourglass
    const hHg = setupGame('wxgame.beads.test.gpu-vfx-hg');
    expect(hHg.game.useHourglass()).toBe(true);
    const hgEv = hHg.emitted.find((e) => e.powerupKind === 'hourglass')!;
    expect(hgEv.durationMs).toBe(680);
    expect(hgEv.freezeSec).toBeGreaterThan(0);
  });

  it('renderPlayPage 退让真链：true 抑制 2D 爆发霜层/环，false 保留', () => {
    const h = setupGame('wxgame.beads.test.gpu-gate-chain');
    expect(h.game.useHourglass()).toBe(true);
    for (let i = 0; i < 10; i++) h.game.update(1 / 60);
    const renderWith = (gpuActive: boolean): readonly DrawCommand[] => {
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      renderPlayPage(h.game, b, gpuActive);
      return b.end().commands;
    };
    const full = renderWith(false);
    const gated = renderWith(true);
    expect(gated.length).toBeLessThan(full.length);
  });
});

describe('Scenario 2: 方案 1 双主题配色与沙漏语义锁色', () => {
  it('三道具随 classic / window-sakura 切换，hourglass 恒锁 #6CC6B5', () => {
    const kinds: readonly VfxPowerupKind[] = ['windowRestore', 'randomRestore', 'trayRestore'];
    for (const k of kinds) {
      const c = resolvePowerupGpuPalette(k, 'classic');
      const s = resolvePowerupGpuPalette(k, 'window-sakura');
      expect(c.semanticLocked).toBe(false);
      expect(s.semanticLocked).toBe(false);
      expect(c.primaryHex).not.toBe(s.primaryHex);
    }
    const hgC = resolvePowerupGpuPalette('hourglass', 'classic');
    const hgS = resolvePowerupGpuPalette('hourglass', 'window-sakura');
    expect(hgC.primaryHex).toBe('#6CC6B5');
    expect(hgS.primaryHex).toBe('#6CC6B5');
    expect(hgC.semanticLocked).toBe(true);
    expect(hgS.semanticLocked).toBe(true);

    // WXG-T-1500：window-sakura 熨贴片蒸汽辅色不得为近纯白，防暖白底泛白糊团
    const sakWin = resolvePowerupGpuPalette('windowRestore', 'window-sakura').secondaryHex.replace('#', '');
    const lum = (0.2126 * parseInt(sakWin.slice(0, 2), 16) + 0.7152 * parseInt(sakWin.slice(2, 4), 16) + 0.0722 * parseInt(sakWin.slice(4, 6), 16)) / 255;
    expect(lum).toBeLessThan(0.78);
  });
});

describe('Scenario 3 & 4: 四档降级、400ms Overdraw 互斥与 reduceMotion 退化', () => {
  it('T3/T2 溶解环，T1 切 lite 环并缩放粒子，T0 禁全屏叠层；markFullscreenOverdraw 静音 rimFlow 400ms', () => {
    const g3 = new VfxQualityGovernor(3);
    const d3 = g3.decideEmit('powerup-sweep', 100, 16, 0, 16);
    expect(d3.allowed).toBe(true);
    expect(d3.useLiteRingShader).toBe(false);
    g3.markFullscreenOverdraw(100);
    expect(g3.isRimFlowMuted(300)).toBe(true);
    expect(g3.isRimFlowMuted(501)).toBe(false);

    const g1 = new VfxQualityGovernor(1);
    const d1 = g1.decideEmit('powerup-sweep', 100, 16, 0, 16);
    expect(d1.allowed).toBe(true);
    expect(d1.useLiteRingShader).toBe(true);
    expect(d1.emitScale).toBeCloseTo(0.45, 5);

    // P1 优先级在满池时仍被放行（缩放而不被挤掉）
    const dPreempt = g1.decideEmit('powerup-sweep', 600, 16, 52, 20);
    expect(dPreempt.allowed).toBe(true);

    const g0 = new VfxQualityGovernor(0);
    expect(g0.decideEmit('powerup-sweep', 100, 16, 0, 16).reason).toBe('tier-disabled');

    g3.setReduceMotion(true);
    expect(g3.decideEmit('powerup-sweep', 100, 16, 0, 16).reason).toBe('reduce-motion');
  });
});

describe('Scenario 5: Cocos 壳层静态规范与导演未就绪回退', () => {
  it('powerup-gpu-fx.ts / vfx-director.ts / vfx-lab-controller.ts / BeadsBootstrap.ts 遵守零后缀、零裸 wx、零 Math.random、零 instantiate', () => {
    const files = [
      'games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-director.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts',
      'games/beads/cocos/assets/scripts/BeadsBootstrap.ts',
    ];
    for (const rel of files) {
      const raw = readText(rel);
      const src = raw.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
      expect(src, rel).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
      expect(src, rel).not.toMatch(/(?<!\.)\bwx\./);
      expect(src, rel).not.toMatch(/(?<!\.)\btt\./);
      expect(src, rel).not.toMatch(/\bMath\.random\s*\(/);
      expect(src, rel).not.toContain('cc_spriteTexture');
    }
    const gpuSrc = readText('games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts');
    expect(gpuSrc).not.toMatch(/\binstantiate\s*\(/);
    const dirSrc = readText('games/beads/cocos/assets/scripts/vfx/vfx-director.ts');
    expect(dirSrc).toContain('get isReady(): boolean');
    expect(dirSrc).toContain('dispatchPowerupGpuFx');
    const labSrc = readText('games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts');
    for (const label of ['熨贴片', '抖豆筛', '扫豆刷', '定格沙漏']) {
      expect(labSrc).toContain(label);
    }
    const bootSrc = readText('games/beads/cocos/assets/scripts/BeadsBootstrap.ts');
    expect(bootSrc).toContain('VFX_EVENT_BUS_TOPIC');
    expect(bootSrc).toContain('get gpuPowerupVfxActive(): boolean');
    expect(bootSrc).toContain('d.isReady');
  });

  it('WXG-T-1501 Req4: Lv1 windowRestore 清晰可见且降档触发兜底 ring', async () => {
    const gpuFxPath = '../cocos/assets/scripts/vfx/powerup-gpu-fx.js';
    const mod = (await import(/* @vite-ignore */ gpuFxPath)) as {
      dispatchPowerupGpuFx: (ev: unknown, host: unknown, decision: unknown) => boolean;
    };
    const spawns: Array<{ matKind: string; slot?: string; peakAlpha?: number; colorHex: string; useLiteShader: boolean }> = [];
    const ribbons: Array<{ peakAlphaMul?: number }> = [];
    const host = {
      themeId: 'classic' as const, reduceMotion: false, designW: 750, designH: 1334,
      rimFlowMuted: false, allowRimFlow: true,
      nextRand: () => 0.5, markFullscreenOverdraw: () => {},
      spawnSlot: (s: { matKind: string; slot?: string; peakAlpha?: number; colorHex: string; useLiteShader: boolean }) => { spawns.push({ ...s }); return true; },
      spawnRibbonArc: (_sx: number, _sy: number, _ex: number, _ey: number, _l: number, _d: number, _c: string, _n: number, _w: number, _dl: number, peakAlphaMul?: number) => { ribbons.push({ peakAlphaMul }); return true; },
      spawnParticlePreset: () => true,
    };
    const ev = createVfxEmitEvent();
    fillPowerupVfxEvent(ev, { powerupKind: 'windowRestore', x: 375, y: 600, rectW: 260, rectH: 260, tier: 1, durationMs: 650 });
    expect(mod.dispatchPowerupGpuFx(ev, host, { allowed: true, emitScale: 1, useLiteRingShader: false, skipSecondaryRing: false })).toBe(true);
    expect(spawns.find((s) => s.slot === 'softGlow')!.peakAlpha).toBeGreaterThanOrEqual(0.78);
    expect(spawns.find((s) => s.matKind === 'rim')!.peakAlpha).toBeGreaterThanOrEqual(0.88);
    expect(spawns.find((s) => s.matKind === 'sheen')!.peakAlpha).toBeGreaterThanOrEqual(0.80);
    expect(ribbons[0]!.peakAlphaMul).toBeGreaterThanOrEqual(0.86);
    expect(spawns.find((s) => s.slot === 'sparkle')!.peakAlpha).toBeGreaterThanOrEqual(0.90);

    spawns.length = 0;
    expect(mod.dispatchPowerupGpuFx(ev, host, { allowed: true, emitScale: 0.45, useLiteRingShader: true, skipSecondaryRing: true })).toBe(true);
    expect(spawns.some((s) => s.matKind === 'ring' && s.useLiteShader)).toBe(true);
  });
});

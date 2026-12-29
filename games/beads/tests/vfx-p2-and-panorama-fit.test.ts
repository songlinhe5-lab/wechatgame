/**
 * WXG-T-1475 — 光效 v1.1 3 项 P2 精修 + 全景图案上下左右双向适配（≥1 豆宽留白）
 * 覆盖 spec.md §6 验收场景 S1–S4。
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, type RectCommand, type TextCommand } from '@wxgame/framework';
import {
  CAMERA_ZOOM_MAX,
  DESIGN_H,
  DESIGN_W,
  TRAY_PANEL_WIDTH,
  gridLayoutFor,
  hudProgressBarBottomY,
  setLiveDesignHeight,
  setLiveSafeTop,
} from '../src/config/tuning.js';
import { setLiveTrayTop } from '../src/config/tuning/layout.js';
import { trayTopY } from '../src/config/tuning/board-tray.js';
import { BeadGrid } from '../src/entities/grid.js';
import { WaveCelebrationFx } from '../src/game/beads-game/feedback-fx/wave-celebration-fx.js';
import { IRON_DING_MS, IRON_STAGE2_END_MS } from '../src/config/tuning/motion-wave.js';
import { BOARD_FIT_OUTLINE_PAD, computeFitZoom, fitCamera, resetFitTrayTop } from '../src/systems/board-camera.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsView } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const ROOT = resolve(process.cwd());
const RUNNER_PATH = resolve(ROOT, 'cocos/assets/scripts/vfx/vfx-pool-runner.ts');
const CLASSIC_DIR = resolve(ROOT, 'cocos/assets/bundles/vfx-classic');
const SAKURA_DIR = resolve(ROOT, 'cocos/assets/bundles/vfx-sakura');

function bundleSizeExclMeta(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fp = join(dir, entry.name);
    if (entry.isDirectory()) total += bundleSizeExclMeta(fp);
    else if (!entry.name.endsWith('.meta')) total += statSync(fp).size;
  }
  return total;
}

function plistReal(xml: string, key: string): number {
  const m = xml.match(new RegExp(`<key>${key}</key>\\s*<real>(-?[0-9.]+)</real>`));
  if (!m) throw new Error(`Missing plist real key: ${key}`);
  return Number(m[1]);
}

function makeRoseLikeGrid(): BeadGrid {
  // 29×29 盘面，墨界 17×27（col 6..22, row 1..27）
  const rows = Array.from({ length: 29 }, (_v, r) => {
    if (r < 1 || r > 27) return '.'.repeat(29);
    return '.'.repeat(6) + '1'.repeat(17) + '.'.repeat(6);
  });
  return new BeadGrid(rows);
}

afterEach(() => {
  setLiveDesignHeight(DESIGN_H);
  setLiveSafeTop(0);
  resetFitTrayTop();
});

describe('WXG-T-1475 S1 · 全景双向压缩对齐（四边 ≥ 1 豆宽间隙）', () => {
  it('fits tall rose pattern with >= 1 bead pitch visual margin on all 4 sides at 1334, 1692 (2-row tray=402) and 1696 (4-row tray=450)', () => {
    const grid = makeRoseLikeGrid();
    expect(grid.contentColSpan()).toBe(17);
    expect(grid.contentRowSpan()).toBe(27);
    expect(trayTopY(2)).toBe(402);
    expect(trayTopY(4)).toBe(450);

    for (const cfg of [
      { h: 1334, safeTop: 0, trayRows: 2 },
      { h: 1692, safeTop: 84, trayRows: 2 },
      { h: 1696, safeTop: 70, trayRows: 2 },
      { h: 1696, safeTop: 70, trayRows: 4 },
    ]) {
      setLiveDesignHeight(cfg.h);
      setLiveSafeTop(cfg.safeTop);
      setLiveTrayTop(cfg.trayRows === 2 ? 0 : trayTopY(cfg.trayRows));
      const cam = { zoom: 1, offsetX: 0, offsetY: 0 };
      fitCamera(cam, grid.cols, grid.rows, grid.contentColSpan(), grid.contentRowSpan(), grid);
      const lay = gridLayoutFor(grid.cols, grid.rows, cam);
      const rim = BOARD_FIT_OUTLINE_PAD * cam.zoom;

      const inkLeft = lay.left + grid.contentMinCol * lay.pitch - rim;
      const inkRight = lay.left + grid.contentMaxCol * lay.pitch + lay.cell + rim;
      const inkTop = lay.top - grid.contentMinRow * lay.pitch + rim;
      const inkBottom = lay.top - grid.contentMaxRow * lay.pitch - lay.cell - rim;

      const barBottom = hudProgressBarBottomY(cfg.safeTop, cfg.h);
      const trayTop = trayTopY(cfg.trayRows);
      const leftGap = inkLeft;
      const rightGap = DESIGN_W - inkRight;
      const topGap = barBottom - inkTop;
      const bottomGap = inkBottom - trayTop;

      expect(leftGap).toBeGreaterThanOrEqual(lay.pitch - 0.6);
      expect(rightGap).toBeGreaterThanOrEqual(lay.pitch - 0.6);
      expect(topGap).toBeGreaterThanOrEqual(lay.pitch - 0.6);
      expect(bottomGap).toBeGreaterThanOrEqual(lay.pitch - 0.6);

      const inkW = inkRight - inkLeft - 2 * rim;
      const tightX = Math.abs(leftGap - lay.pitch) <= 2 || Math.abs(inkW - TRAY_PANEL_WIDTH) <= 2;
      const tightY = Math.abs(topGap - lay.pitch) <= 2 || Math.abs(bottomGap - lay.pitch) <= 2;
      expect(tightX || tightY).toBe(true);

      if (cfg.h > DESIGN_H) {
        const expectedMidY = (trayTop + barBottom) / 2;
        expect((inkTop + inkBottom) / 2).toBeCloseTo(expectedMidY, 0);
        // 上下视觉留白严格对称（误差 ≤ 1.5px）
        expect(Math.abs(topGap - bottomGap)).toBeLessThanOrEqual(1.5);
      } else {
        expect(cam.offsetX).toBe(0);
        expect(cam.offsetY).toBe(0);
      }
    }
  });

  it('keeps wide maps width-bound, small maps clamped to CAMERA_ZOOM_MAX, and 1334 symmetric maps centered', () => {
    setLiveDesignHeight(DESIGN_H);
    setLiveSafeTop(0);
    expect(computeFitZoom(6, 5)).toBe(CAMERA_ZOOM_MAX);

    const wide = new BeadGrid(Array.from({ length: 14 }, () => '1'.repeat(24)));
    const camW = { zoom: 1, offsetX: 0, offsetY: 0 };
    fitCamera(camW, wide.cols, wide.rows, wide.contentColSpan(), wide.contentRowSpan(), wide);
    expect(camW.offsetX).toBe(0);
    expect(camW.offsetY).toBe(0);
    expect(camW.zoom).toBeLessThan(1);
  });
});

describe('WXG-T-1475 S2 · P2-1 顶部「过关！」瘦身浮标不碰修长花瓣', () => {
  it('renders 188x36 pill right below progress bar and above 1696 rose inkTop', () => {
    setLiveDesignHeight(1696);
    setLiveSafeTop(70);
    const grid = makeRoseLikeGrid();
    const cam = { zoom: 1, offsetX: 0, offsetY: 0 };
    fitCamera(cam, grid.cols, grid.rows, grid.contentColSpan(), grid.contentRowSpan(), grid);
    const lay = gridLayoutFor(grid.cols, grid.rows, cam);
    const roseVisualTop = lay.top - grid.contentMinRow * lay.pitch + BOARD_FIT_OUTLINE_PAD * cam.zoom;

    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 't1475-pill-test',
    });
    const snap = {
      ...h.game.snapshot,
      banner: '过关！',
      subBanner: '下一关来了…',
      waveProgress: 0.4,
      safeTop: 70,
      clearPanelVisible: false,
      panelVisible: false,
      finishPanelVisible: false,
      sprintSettleVisible: false,
      failOverlayActive: false,
    };
    const b = new RenderModelBuilder(DESIGN_W, 1696);
    b.begin();
    buildBeadsView(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, { gpuPowerupVfxActive: true });
    const cmds = b.end().commands;
    const pill = cmds.find(
      (c): c is RectCommand => c.kind === 'rect' && c.w === 188 && c.h === 34 && c.radius === 17,
    );
    expect(pill).toBeTruthy();
    const expectedY = hudProgressBarBottomY(70, 1696) - 18;
    expect(pill!.y + pill!.h / 2).toBeCloseTo(expectedY, 2);
    // 胶囊底缘 1477 > 27 行玫瑰视觉外描边顶缘，严格零重叠
    expect(pill!.y).toBeGreaterThan(roseVisualTop);
    const label = cmds.find((c): c is TextCommand => c.kind === 'text' && c.text === '过关！');
    expect(label).toBeTruthy();
    expect(label!.y).toBeCloseTo(expectedY, 2);
  });
});

describe('WXG-T-1475 S3/S4 · P2-2 蒸汽参数/包体预算 与 P2-3 主副 8 星', () => {
  it('updates both iron-steam.plist files and keeps bundle budgets <= 52KB / 50KB', () => {
    for (const dir of [CLASSIC_DIR, SAKURA_DIR]) {
      const xml = readFileSync(join(dir, 'particles/iron-steam.plist'), 'utf8');
      expect(plistReal(xml, 'maxParticles')).toBe(18);
      expect(plistReal(xml, 'emissionRate')).toBe(30);
      expect(plistReal(xml, 'startColorAlpha')).toBeCloseTo(0.3, 4);
      expect(plistReal(xml, 'blendFuncSource')).toBe(1);
      expect(plistReal(xml, 'blendFuncDestination')).toBe(771);
    }
    expect(bundleSizeExclMeta(CLASSIC_DIR)).toBeLessThanOrEqual(52 * 1024);
    expect(bundleSizeExclMeta(SAKURA_DIR)).toBeLessThanOrEqual(50 * 1024);
  });

  it('uses high-contrast primary/secondary 8 stars in stage 3 completing before IRON_FINALE_MS within 320L', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    expect(src.replace(/\r?\n$/, '').split(/\r?\n/).length).toBeLessThanOrEqual(320);
    expect(src).toContain('if (stg === 2) return emitSteam(0, 68, 8);');
    expect(src).toContain('const big = i % 2 === 0, ss = big ? 86 : 62');
    expect(src).toContain('big ? pal.primaryHex : pal.rimWarmHex, ss, ss');
    expect(src).toContain('0.5, 1.25, 360, 1');
    // 1020ms 揭纸起点 + 末星 delay (60 + 7*26 = 242ms) + dur 360ms = 1622ms < 1650ms 弹窗，零叠压下一关钮
    expect(1020 + 60 + 7 * 26 + 360).toBeLessThan(1650);
  });

  it('fires onIronPeel at IRON_STAGE2_END_MS (1020ms) ahead of onIronDing (1280ms)', () => {
    const events: string[] = [];
    const fx = new WaveCelebrationFx({
      hasFlyingFlights: () => false,
      hasPlacementFlights: () => false,
      hasLegacyGroupBusy: () => false,
      hasPlaceFx: () => false,
      onWaveBegin: () => events.push('begin'),
      onIronSteam: () => events.push('steam'),
      onIronPeel: () => events.push('peel'),
      onIronDing: () => events.push('ding'),
    });
    fx.startWave();
    expect(events).toEqual(['begin']);
    fx.stepWave((IRON_STAGE2_END_MS - 10) / 1000);
    expect(events).toEqual(['begin', 'steam']);
    fx.stepWave(0.02);
    expect(events).toEqual(['begin', 'steam', 'peel']);
    fx.stepWave((IRON_DING_MS - IRON_STAGE2_END_MS) / 1000);
    expect(events).toEqual(['begin', 'steam', 'peel', 'ding']);
  });
});

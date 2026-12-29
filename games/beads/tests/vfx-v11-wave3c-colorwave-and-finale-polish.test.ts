/**
 * WXG-T-1474 — 光效 v1.1 单色正位去孤立大环、过关礼花避文字与烫豆蒸汽/收光/落点精修
 * 覆盖 spec.md §6 验收场景 S1–S4。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type RectCommand, type TextCommand } from '@wxgame/framework';
import { DESIGN_W, liveDesignHeight } from '../src/config/tuning.js';
import { createVfxEmitEvent } from '../src/config/vfx-events.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { resolveGameplayVfxDesignCoords } from '../src/view/vfx-event-coords.js';
import { buildBeadsView } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const ROOT = resolve(process.cwd());
const RUNNER_PATH = resolve(ROOT, 'cocos/assets/scripts/vfx/vfx-pool-runner.ts');
const VIEW_MODEL_PATH = resolve(ROOT, 'src/view/view-model.ts');
const COORDS_PATH = resolve(ROOT, 'src/view/vfx-event-coords.ts');
const RING_EFFECT_PATH = resolve(ROOT, 'cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect');
const CLASSIC_STEAM_PATH = resolve(ROOT, 'cocos/assets/bundles/vfx-classic/particles/iron-steam.plist');
const SAKURA_STEAM_PATH = resolve(ROOT, 'cocos/assets/bundles/vfx-sakura/particles/iron-steam.plist');

function plistReal(xml: string, key: string): number {
  const m = xml.match(new RegExp(`<key>${key}</key>\\s*<real>(-?[0-9.]+)</real>`));
  if (!m) throw new Error(`Missing plist real key: ${key}`);
  return Number(m[1]);
}

function sampleSnap(overrides: Record<string, unknown> = {}) {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel()],
    saveKey: 't1474-test',
  });
  return { ...h.game.snapshot, ...overrides };
}

describe('WXG-T-1474 S1 · color-wave 真实色块重心与去孤立大环', () => {
  it('computes lower-half color centroid, prioritizes anchorCol/Row, and falls back to board center', () => {
    const dh = liveDesignHeight();
    const cols = 4;
    const rows = 4;
    const cells = Array.from({ length: cols * rows }, (_, idx) => {
      const r = Math.floor(idx / cols);
      return {
        state: 'locked' as const,
        colorIdx: r >= 2 ? 2 : 1,
        beadColorIdx: r >= 2 ? 2 : 1,
        void: false,
      };
    });
    const snap = sampleSnap({
      gridCols: cols,
      gridRows: rows,
      gridLeft: 100,
      gridTop: 900,
      gridCell: 50,
      gridPitch: 60,
      cells,
    });
    const boardH = snap.gridPitch * (rows - 1) + snap.gridCell;
    const boardCx = snap.gridLeft + (snap.gridPitch * (cols - 1) + snap.gridCell) * 0.5;
    const boardCyDown = (dh - snap.gridTop) + boardH * 0.5;

    // 仅下半部（row 2, 3）为 colorIdx = 2，重心 yDown 应显著大于 boardCyDown
    const evCentroid = createVfxEmitEvent();
    evCentroid.kind = 'color-wave';
    evCentroid.tier = 2;
    evCentroid.anchorRow = -1;
    evCentroid.anchorCol = -1;
    resolveGameplayVfxDesignCoords(evCentroid, snap, dh);
    expect(evCentroid.y).toBeGreaterThan(boardCyDown + 40);
    expect(evCentroid.x).toBeCloseTo(boardCx, 2);

    // 无匹配颜色回落盘面中心
    const evFallback = createVfxEmitEvent();
    evFallback.kind = 'color-wave';
    evFallback.tier = 9;
    evFallback.anchorRow = -1;
    evFallback.anchorCol = -1;
    resolveGameplayVfxDesignCoords(evFallback, snap, dh);
    expect(evFallback.x).toBeCloseTo(boardCx, 2);
    expect(evFallback.y).toBeCloseTo(boardCyDown, 2);

    // 指定 anchorRow/Col 优先使用锚定格
    const evAnchored = createVfxEmitEvent();
    evAnchored.kind = 'color-wave';
    evAnchored.tier = 2;
    evAnchored.anchorRow = 0;
    evAnchored.anchorCol = 0;
    resolveGameplayVfxDesignCoords(evAnchored, snap, dh);
    expect(evAnchored.x).toBeCloseTo(snap.gridLeft + snap.gridCell * 0.5, 2);
    expect(evAnchored.y).toBeCloseTo(dh - (snap.gridTop - snap.gridCell * 0.5), 2);
  });

  it('keeps color-wave centroid allocation-free and removes 460px ring from runner', () => {
    const coordsSrc = readFileSync(COORDS_PATH, 'utf8');
    const blockStart = coordsSrc.indexOf("if (ev.kind === 'color-wave')");
    const blockEnd = coordsSrc.indexOf('// iron-finale / victory-finale');
    expect(blockStart).toBeGreaterThan(-1);
    const block = coordsSrc.slice(blockStart, blockEnd);
    expect(block).not.toMatch(/\.filter\(|\.map\(|new Array|\[\]/);

    const runnerSrc = readFileSync(RUNNER_PATH, 'utf8');
    const cwStart = runnerSrc.indexOf("if (ev.kind === 'color-wave')");
    const cwEnd = runnerSrc.indexOf("if (ev.kind === 'iron-finale')");
    expect(cwStart).toBeGreaterThan(-1);
    const cwBlock = runnerSrc.slice(cwStart, cwEnd);
    expect(cwBlock).not.toContain("'ring'");
    expect(cwBlock).not.toContain('460, 460');
    // 单色正位扫光完全交给 2D 逐珠 cwFlash，GPU 侧不再发射无遮罩整盘矩形 sheen
    expect(cwBlock).not.toContain("'sheen'");
    expect(cwBlock).toContain('d = 85 + (i % 2) * 36');
    expect(cwBlock).toContain('320, 1');
    expect(cwBlock).toContain('0.85');
  });
});

describe('WXG-T-1474 S2 · victory-finale 顶拱发射避木牌文字', () => {
  it('lifts non-radial victory-finale particle emitters to top arch and narrows side quad spray', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    expect(src).toContain("const topFinale = presetKey === 'victory-finale' && assets.manifest.finaleTemplate !== 'radial-bloom'");
    expect(src).toContain('slot.node.setPosition(topFinale ? 0 : local.x, topFinale ? designH * 0.36 : local.y, 0);');
    expect(src).toContain('(left ? 1 : -1) * (70 + randFn() * 95)');
    expect(src).toContain('Math.round(designW * 0.40)');
    expect(src).toContain('1180 + Math.round(randFn() * 380)');
  });
});

describe('WXG-T-1474 S3 · 烫豆前 0.2s 无灰条闪跳与暖胡桃木浮标', () => {
  it('renders walnut gold-bordered pill when subBanner is non-empty and waveProgress is 0, without touching snap.phase', () => {
    const viewModelSrc = readFileSync(VIEW_MODEL_PATH, 'utf8');
    expect(viewModelSrc).not.toContain('snap.phase');

    const snap = sampleSnap({
      banner: '过关！',
      subBanner: '下一关来了…',
      waveProgress: 0,
      confettiProgress: 0,
      clearPanelVisible: false,
      panelVisible: false,
      finishPanelVisible: false,
      sprintSettleVisible: false,
      failOverlayActive: false,
    });
    const dh = liveDesignHeight();

    // 默认 gpuPowerupVfxActive=false 仍绘制 200px 灰幕布
    const bDefault = new RenderModelBuilder(DESIGN_W, dh);
    bDefault.begin();
    buildBeadsView(bDefault, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const defaultRects = bDefault.end().commands.filter((c): c is RectCommand => c.kind === 'rect');
    expect(defaultRects.some((r) => r.w === DESIGN_W && r.h === 200)).toBe(true);

    // gpuPowerupVfxActive=true 直接绘制暖胡桃木金边浮标胶囊
    const bGpu = new RenderModelBuilder(DESIGN_W, dh);
    bGpu.begin();
    buildBeadsView(bGpu, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, { gpuPowerupVfxActive: true });
    const gpuCmds = bGpu.end().commands;
    const gpuRects = gpuCmds.filter((c): c is RectCommand => c.kind === 'rect');
    const gpuTexts = gpuCmds.filter((c): c is TextCommand => c.kind === 'text');
    expect(gpuRects.some((r) => r.w === DESIGN_W && r.h === 200)).toBe(false);

    const pill = gpuRects.find((r) => r.w === 188 && r.h === 34 && r.radius === 17);
    expect(pill).toBeTruthy();
    expect(pill!.fill).toBe(withAlpha(WOOD_CONTROL_INK.walnutInset, 0.90));
    expect(pill!.stroke).toBe(WOOD_CONTROL_INK.goldAccent);
    expect(pill!.lineWidth).toBe(2);
    expect(gpuTexts.some((t) => t.text === '过关！' && t.fill === WOOD_CONTROL_INK.contentText)).toBe(true);
  });
});

describe('WXG-T-1474 S4 · 蒸汽柔和升腾、第 3 拍香槟金、8 星增显与落点珠色环', () => {
  it('updates both iron-steam.plist files while keeping premultiplied 1/771 blend', () => {
    for (const path of [CLASSIC_STEAM_PATH, SAKURA_STEAM_PATH]) {
      const xml = readFileSync(path, 'utf8');
      expect(plistReal(xml, 'maxParticles')).toBe(18);
      expect(plistReal(xml, 'emissionRate')).toBe(30);
      expect(plistReal(xml, 'startColorAlpha')).toBeCloseTo(0.3, 4);
      expect(plistReal(xml, 'startParticleSize')).toBe(56);
      expect(plistReal(xml, 'finishParticleSize')).toBe(132);
      expect(plistReal(xml, 'gravityy')).toBe(120);
      expect(plistReal(xml, 'sourcePositionVariancey')).toBe(70);
      expect(plistReal(xml, 'particleLifespan')).toBeCloseTo(0.9, 4);
      expect(plistReal(xml, 'blendFuncSource')).toBe(1);
      expect(plistReal(xml, 'blendFuncDestination')).toBe(771);
    }
  });

  it('updates vfx-pool-runner.ts physical fireworks, impact blend, no full-board sheen & decoupled sheen peakAlpha within 320L', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    expect(src.replace(/\r?\n$/, '').split(/\r?\n/).length).toBeLessThanOrEqual(320);
    expect(src).toContain('_spawnFireworkPs');
    expect(src).toContain('ps.radialAccel = radialAccel');
    expect(src).toContain('const ae = s.elapsedMs - s.delayMs;');
    // combo / color-wave / iron-finale 不再发射无遮罩整盘矩形 sheen，避免光带溢出到空白桌垫
    const eventSection = src.slice(src.indexOf("if (ev.kind === 'combo')"), src.indexOf("if (ev.kind === 'victory-finale')"));
    expect(eventSection).not.toContain("'sheen'");
    // sheen 顶点进度解码与 peakAlpha 解耦（v_color.a 纯传 1-p，peakAlpha 缩放 rgb）
    expect(src).toContain("slot.matKind === 'sheen' ? Math.round((1 - p) * 255)");
    const sheenEff = readFileSync(resolve(ROOT, 'cocos/assets/bundles/vfx-common/effects/vfx-glaze-sheen.effect'), 'utf8');
    expect(sheenEff).toContain('float rgbGain');
    expect(sheenEff).toContain('normVertexRgb');
    expect(src).toContain('IRON_FW_SHELLS');
    expect(src).toContain('blendFlightColorHex(ev.colorHex, manifest.ringProfile.tintHex, 0.45)');
    const impactBlock = src.slice(src.indexOf("if (ev.kind === 'impact')"), src.indexOf("if (ev.kind === 'combo')"));
    expect(impactBlock).not.toContain("'ring'");
    expect(impactBlock).not.toContain("'ringFrost'");
  });

  it('softens inner white filament weights in vfx-ring-dissolve.effect', () => {
    const eff = readFileSync(RING_EFFECT_PATH, 'utf8');
    expect(eff).toContain('mix(baseTint, vec3(1.0, 0.96, 0.86), 0.30)');
    expect(eff).toContain('innerFilament * 0.28 + crackleBoost');
  });
});

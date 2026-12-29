/**
 * `[WXG-T-1459 · M3]` GPU 光效全量接管 8 类事件与旧程序化特效/3 套旧主题下线验证测试。
 *
 * 覆盖验收口径：
 * 1. `FeedbackFx` 零分配复用同一 `VfxEmitEvent` 槽，全量发射 7 类非道具事件（与 `powerup-sweep` 共 8 类）；
 * 2. `vfx-themes.ts` 与 `VFX_THEME_PRICES_COINS` 收敛为 2 套一期 GPU 主题（`classic` / `window-sakura`），
 *    旧存档里的已下线主题 ID（`warm-wood-origin` / `celadon-ripple` / `gold-stardust` / `starlight` / `celadon` / `neon`）无损回落 `'classic'`；
 * 3. `resolveGameplayVfxDesignCoords` 正确完成 Y-up → Y-down 设计像素坐标换算且原地复用载荷引用；
 * 4. `gpuPowerupVfxActive=true` 时 2D `drawPlayPage` 静默旧冲击环 / 烫熨蒸汽火花 / 彩带烟花，默认 `false` 保持经典输出；
 * 5. `BeadsBootstrap.ts` 接入 `resolveGameplayVfxDesignCoords`、`switchTheme`、`setReduceMotion` 与 `tier > 0` 守卫。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { VFX_THEME_PRICES_COINS } from '../src/config/tuning/menu-shop-cat.js';
import { IRON_FINALE_MS, IRON_STAGE2_START_MS, IRON_STAGE4_START_MS } from '../src/config/tuning/motion-wave.js';
import {
  createVfxEmitEvent,
  fillGameplayVfxEvent,
  type VfxEmitEvent,
  type VfxEventKind,
} from '../src/config/vfx-events.js';
import {
  DEFAULT_VFX_THEME_ID,
  isRegisteredVfxThemeId,
  registeredVfxThemes,
  vfxThemeById,
} from '../src/config/vfx-themes.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { defaultBeadsSave, normalizeSettings } from '../src/game/save-schema.js';
import { defaultBeadsMeta, normalizeBeadsMeta } from '../src/game/meta-save-schema.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { resolveGameplayVfxDesignCoords } from '../src/view/vfx-event-coords.js';
import { TRAY_COLS, trayPreviewFits } from '../src/config/tuning/board-tray.js';
import { flightTrayLayoutFor } from '../src/view/play-page/shared.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const ROOT = resolve(__dirname, '..');

type Snap = Parameters<typeof drawPlayPage>[1];

function makeBaseSnap(): Snap {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel()],
    saveKey: 'wxgame.beads.test.m3-cutover',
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
    comboVfxKind: '',
    comboVfxProgress: 0,
    comboVfxRow: -1,
    comboVfxCol: -1,
    comboPulseProgress: 0,
    comboPulseRow: -1,
    comboPulseCol: -1,
    comboPulseTier: 0,
    impactCount: 0,
    colorWaveProgress: 0,
    waveProgress: 0,
    ironFused: false,
    confettiProgress: 0,
  };
}

function renderPlay(snap: Snap, gpuActive: boolean): readonly DrawCommand[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true, { gpuPowerupVfxActive: gpuActive });
  return b.end().commands;
}

describe('WXG-T-1459 M3 —— 8 类 GPU 光效事件全量接线与零分配复用', () => {
  it('FeedbackFx 覆盖 7 类非道具事件发射且复用同一载荷对象引用', () => {
    const emitted: Array<{ kind: VfxEventKind; stage: number; tier: number; anchorRow: number; anchorCol: number }> = [];
    const refs = new Set<VfxEmitEvent>();

    const fx = new FeedbackFx({
      playing: true,
      reduceMotion: false,
      emitVfx: (ev) => {
        refs.add(ev);
        emitted.push({
          kind: ev.kind,
          stage: ev.stage,
          tier: ev.tier,
          anchorRow: ev.anchorRow,
          anchorCol: ev.anchorCol,
        });
      },
    });

    // 1. flight-start (tray -> board) & flight-end + impact
    expect(fx.pushTrayToBoard(0, 1, 2, 3, 0, 1)).toBe(true);
    // 推进飞行至触底
    for (let i = 0; i < 40; i++) fx.stepPresentation(0.02, false);

    // 2. armPlace / registerCellImpact -> impact
    fx.registerCellImpact(0, 1, 2);

    // 3. armCombo -> combo
    fx.armCombo({ kind: 'particles', tier: 2, durationMs: 600 }, 1, 1);

    // 4. markColorAligned -> color-wave
    fx.markColorAligned(3);
    for (let i = 0; i < 40; i++) fx.stepPresentation(0.02, false);

    // 5. startWave -> iron-finale (stage 1 / 2 / 3)
    fx.startWave();
    for (let i = 0; i < 90; i++) fx.stepWave(0.02);

    // 6. startConfetti -> victory-finale
    fx.startConfetti();

    const kinds = new Set(emitted.map((e) => e.kind));
    expect(kinds.has('flight-start')).toBe(true);
    expect(kinds.has('flight-end')).toBe(true);
    expect(kinds.has('impact')).toBe(true);
    expect(kinds.has('combo')).toBe(true);
    expect(kinds.has('color-wave')).toBe(true);
    expect(kinds.has('iron-finale')).toBe(true);
    expect(kinds.has('victory-finale')).toBe(true);

    // 零分配验证：全程复用唯一 VfxEmitEvent 实例
    expect(refs.size).toBe(1);
    // 烫熨演出 3 阶段均发射
    const ironStages = new Set(emitted.filter((e) => e.kind === 'iron-finale').map((e) => e.stage));
    expect(ironStages.has(1)).toBe(true);
    expect(ironStages.has(3)).toBe(true);
  });
});

describe('WXG-T-1459 M3 —— 一期双主题收敛与旧存档无损回落', () => {
  it('registeredVfxThemes 与 VFX_THEME_PRICES_COINS 收敛为 classic / window-sakura 两套', () => {
    const themes = registeredVfxThemes();
    expect(themes.map((t) => t.id)).toEqual(['classic', 'window-sakura']);
    expect(vfxThemeById('classic')?.isClassic).toBe(true);
    expect(vfxThemeById('window-sakura')?.isClassic).toBe(false);
    expect(Object.keys(VFX_THEME_PRICES_COINS)).toEqual(['window-sakura']);
    expect(VFX_THEME_PRICES_COINS['window-sakura']).toBe(500);

    for (const retired of ['warm-wood-origin', 'celadon-ripple', 'gold-stardust', 'starlight', 'celadon', 'neon']) {
      expect(isRegisteredVfxThemeId(retired)).toBe(false);
      expect(vfxThemeById(retired)).toBeUndefined();
    }
  });

  it('旧存档设置与 Meta 拥有表中的已下线主题 ID 自动回落 classic 且不抛错', () => {
    const baseSettings = defaultBeadsSave().settings;
    for (const retired of ['warm-wood-origin', 'celadon-ripple', 'gold-stardust', 'starlight', 'celadon', 'neon']) {
      expect(normalizeSettings({ ...baseSettings, vfxThemeId: retired }).vfxThemeId).toBe(DEFAULT_VFX_THEME_ID);
    }
    expect(normalizeSettings({ ...baseSettings, vfxThemeId: 'window-sakura' }).vfxThemeId).toBe('window-sakura');

    const { meta } = normalizeBeadsMeta({
      ...defaultBeadsMeta(),
      ownedVfxThemeIds: ['classic', 'warm-wood-origin', 'window-sakura', 'celadon-ripple', 'gold-stardust'],
    });
    expect([...(meta.ownedVfxThemeIds ?? [])].sort()).toEqual(['classic', 'window-sakura']);
  });
});

describe('WXG-T-1459 M3 —— 非道具事件坐标换算（Y-up → Y-down）', () => {
  it('原地换算格子中心与盘面中心坐标，透传 powerup-sweep', () => {
    const snap = makeBaseSnap();
    const ev = createVfxEmitEvent();

    fillGameplayVfxEvent(ev, { kind: 'impact', anchorRow: 1, anchorCol: 2, tier: 1 });
    const ret = resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ret).toBe(ev);
    expect(ev.x).toBeCloseTo(snap.gridLeft + snap.gridCell * 0.5 + snap.gridPitch * 2, 3);
    const expectedYUp = snap.gridTop - snap.gridCell * 0.5 - snap.gridPitch * 1;
    expect(ev.y).toBeCloseTo(DESIGN_H - expectedYUp, 3);
    expect(ev.cellSize).toBe(snap.gridCell);

    fillGameplayVfxEvent(ev, { kind: 'flight-start', anchorRow: 0, anchorCol: 1, rectX: 2, stage: 1 });
    resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.toX).toBeCloseTo(snap.gridLeft + snap.gridCell * 0.5 + snap.gridPitch * 1, 3);
    const unlockedRows = Math.max(1, Math.ceil((snap.traySlots?.length || TRAY_COLS) / TRAY_COLS));
    const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
    expect(ev.y).toBeCloseTo(DESIGN_H - flightTrayLayoutFor(rows).slotCenterY(0), 3);

    fillGameplayVfxEvent(ev, { kind: 'victory-finale', durationMs: 2200 });
    resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.rectW).toBeGreaterThan(0);
    expect(ev.rectH).toBeGreaterThan(0);
    expect(ev.x).toBeCloseTo(ev.rectX + ev.rectW * 0.5, 3);
    expect(ev.y).toBeCloseTo(ev.rectY + ev.rectH * 0.5, 3);

    ev.kind = 'powerup-sweep';
    ev.x = 123;
    ev.y = 456;
    resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.x).toBe(123);
    expect(ev.y).toBe(456);
  });
});

describe('WXG-T-1459 M3 —— GPU 激活态 2D 退让门与宿主静态接线', () => {
  it('gpuPowerupVfxActive=true 静默 2D 冲击环、烫熨蒸汽/火花与彩带烟花；false 保留 2D 回退', () => {
    const base = makeBaseSnap();
    const impactSnap: Snap = {
      ...base,
      impactCount: 1,
      impactRows: [0],
      impactCols: [0],
      impactColors: [1],
      impactProgress: [0.4],
      impactTiers: [1],
    };
    const impact2d = renderPlay(impactSnap, false);
    const impactGpu = renderPlay(impactSnap, true);
    expect(impact2d.length).toBeGreaterThan(impactGpu.length);

    const steamSnap: Snap = {
      ...base,
      waveProgress: (IRON_STAGE2_START_MS + 100) / IRON_FINALE_MS,
      ironFused: false,
    };
    expect(renderPlay(steamSnap, false).length).toBeGreaterThan(renderPlay(steamSnap, true).length);

    const sparkSnap: Snap = {
      ...base,
      waveProgress: (IRON_STAGE4_START_MS + 120) / IRON_FINALE_MS,
      ironFused: true,
    };
    expect(renderPlay(sparkSnap, false).length).toBeGreaterThan(renderPlay(sparkSnap, true).length);

    const confettiSnap: Snap = {
      ...base,
      confettiProgress: 0.35,
    };
    expect(renderPlay(confettiSnap, false).length).toBeGreaterThan(renderPlay(confettiSnap, true).length);
  });

  it('BeadsBootstrap.ts 完成非道具坐标换算、主题同步、reduceMotion 与 tier > 0 守卫', () => {
    const src = readFileSync(resolve(ROOT, 'cocos/assets/scripts/BeadsBootstrap.ts'), 'utf8');
    expect(src).toContain('resolveGameplayVfxDesignCoords');
    expect(src).toContain('resolveActiveVfxThemeId');
    expect(src).toContain('d.switchTheme(');
    expect(src).toContain('d.setReduceMotion(');
    expect(src).toContain('this._vfxDirector.tier > 0');
  });
});

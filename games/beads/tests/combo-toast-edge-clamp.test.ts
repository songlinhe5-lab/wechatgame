/**
 * `[WXG-T-1469]` 连击飘字（Lv1–Lv4）左右极限列边缘防裁切回归测试：
 *  - 覆盖 12 列满宽棋盘左右最外列（col = 0 / col = gridCols - 1）；
 *  - 覆盖弹入过冲峰帧（`progress = 0.12`, `scale ≈ 1.10`）与稳态帧（`progress = 0.50`, `scale = 1.0`）；
 *  - 覆盖程序化降级腿与位图就绪腿（Lv1–Lv3 9-slice / Lv4 皇冠整张 blit），断言牌面左缘 `≥ 0`、右缘 `≤ DESIGN_W`；
 *  - 断言同档不同 `progress` 下 `tx` 恒定（零弹入水平抖动），且中列落子不误受边界偏移影响。
 */
import { describe, expect, it } from 'vitest';
import {
  RenderModelBuilder,
  type BlitCommand,
  type DrawCommand,
  type RectCommand,
  type TextCommand,
} from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import { comboToastText } from '../src/systems/combo-vfx.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import {
  COMBO_TOAST_MAX_SCALE,
  comboPlaqueHalfWidth,
  comboToastXMargin,
} from '../src/view/play-page/combo/plaque-vfx.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const FRAME = 1 / 60;

/** 12×8 满宽铺屏棋盘（gridLeft=24, cell=58, pitch=60 ⇒ col=0 锚点 x=53、col=11 锚点 x=713），
 * 精确复现真机最左/最右列贴边触发连击飘字的几何条件。 */
function makeWideBoardBase(saveKey: string): BeadsSnapshot {
  const row = '123123123123';
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ cols: 12, rows: 8, pattern: Array.from({ length: 8 }, () => row) })],
    saveKey,
    canStartRun: () => true,
  });
  h.advance(FRAME);
  return {
    ...h.game.snapshot,
    gridLeft: 24,
    gridCell: 58,
    gridPitch: 60,
  };
}

function renderCommands(snap: BeadsSnapshot): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

function withToast(
  base: BeadsSnapshot,
  opts: { tier: number; streak: number; col: number; progress: number },
): BeadsSnapshot {
  return {
    ...base,
    comboToastCount: 1,
    comboToastStreaks: [opts.streak, 0, 0, 0],
    comboToastTiers: [opts.tier, 0, 0, 0],
    comboToastRows: [3, -1, -1, -1],
    comboToastCols: [opts.col, -1, -1, -1],
    comboToastProgress: [opts.progress, 0, 0, 0],
  } as BeadsSnapshot;
}

describe('[WXG-T-1469] 连击木牌与文案左右边缘防裁切', () => {
  it('comboToastXMargin 按峰值缩放覆盖 Lv1–Lv4 全部牌面半宽并留有安全余量', () => {
    for (const tier of [1, 2, 3, 4] as const) {
      const margin = comboToastXMargin(tier);
      const peakHalf = comboPlaqueHalfWidth(tier, COMBO_TOAST_MAX_SCALE);
      expect(margin, `Lv${tier} margin 严格大于峰值半宽`).toBeGreaterThan(peakHalf);
      expect(margin, `Lv${tier} margin 不超过半屏宽`).toBeLessThan(DESIGN_W * 0.5);
    }
    expect(comboToastXMargin(1)).toBeLessThan(comboToastXMargin(2));
    expect(comboToastXMargin(2)).toBeLessThan(comboToastXMargin(3));
    expect(comboToastXMargin(3)).toBeLessThan(comboToastXMargin(4));
  });

  it('12 列宽盘左右极限列（col=0 与 col=11）：程序化腿四档木牌与文案全段不越界', () => {
    const base = makeWideBoardBase('wxgame.beads.test.toast-clamp-proc');
    const lastCol = base.gridCols - 1;
    const leftAx = base.gridLeft + base.gridCell * 0.5;
    const rightAx = base.gridLeft + base.gridCell * 0.5 + base.gridPitch * lastCol;
    expect(leftAx, '12 列最左列锚点低于旧 90px 边距').toBeLessThan(90);
    expect(rightAx, '12 列最右列锚点超过 DESIGN_W - 90').toBeGreaterThan(DESIGN_W - 90);

    for (const [tier, streak] of [[1, 3], [2, 39], [3, 39], [4, 48]] as const) {
      const margin = comboToastXMargin(tier);
      const label = comboToastText(streak, tier);
      for (const col of [0, lastCol]) {
        const expectedTx = col === 0 ? margin : DESIGN_W - margin;
        for (const progress of [0.12, 0.5]) {
          const snap = withToast(base, { tier, streak, col, progress });
          const cmds = renderCommands(snap);
          const texts = cmds.filter((c): c is TextCommand => c.kind === 'text' && c.text === label);
          expect(texts, `Lv${tier} col=${col} p=${progress} 文案渲染`).toHaveLength(2);
          for (const t of texts) {
            expect(t.x, `Lv${tier} col=${col} p=${progress} tx 定常钳制`).toBeCloseTo(expectedTx, 6);
          }

          // 检验与木牌中心同 x 的牌面主体矩形严格落在 [0, DESIGN_W] 内（不含外圈柔光）。
          const plaqueHalf = comboPlaqueHalfWidth(tier, progress < 0.2 ? COMBO_TOAST_MAX_SCALE : 1);
          const rects = cmds.filter(
            (c): c is RectCommand =>
              c.kind === 'rect' && Math.abs((c.x + c.w * 0.5) - expectedTx) < 0.5 && c.w >= 180,
          );
          expect(rects.length, `Lv${tier} col=${col} 命中程序化木牌矩形`).toBeGreaterThan(0);
          for (const r of rects) {
            expect(r.x, `Lv${tier} col=${col} p=${progress} 木牌左缘 ≥ 0`).toBeGreaterThanOrEqual(0);
            expect(r.x + r.w, `Lv${tier} col=${col} p=${progress} 木牌右缘 ≤ DESIGN_W`).toBeLessThanOrEqual(DESIGN_W);
          }
          expect(expectedTx - plaqueHalf, `Lv${tier} 左留白 > 0`).toBeGreaterThan(0);
          expect(expectedTx + plaqueHalf, `Lv${tier} 右留白 < DESIGN_W`).toBeLessThan(DESIGN_W);
        }
      }
    }
  });

  it('位图就绪腿（Lv1–Lv3 9-slice / Lv4 皇冠 blit）：左右极限列全段不越界且弹入零水平抖动', () => {
    setMenuBitmapResolver((id) => id.includes('combo_plaque_lv'));
    try {
      const base = makeWideBoardBase('wxgame.beads.test.toast-clamp-bmp');
      const lastCol = base.gridCols - 1;
      for (const [tier, streak] of [[1, 3], [2, 39], [3, 39], [4, 48]] as const) {
        const label = comboToastText(streak, tier);
        for (const col of [0, lastCol]) {
          const xs: number[] = [];
          for (const progress of [0.05, 0.12, 0.25, 0.6]) {
            const cmds = renderCommands(withToast(base, { tier, streak, col, progress }));
            const blit = cmds.find(
              (c): c is BlitCommand => c.kind === 'blit' && c.textureId.includes(`combo_plaque_lv${tier}`),
            );
            expect(blit, `Lv${tier} col=${col} p=${progress} 命中位图牌面`).toBeDefined();
            expect(blit!.x, `Lv${tier} 位图左缘 ≥ 0`).toBeGreaterThanOrEqual(0);
            expect(blit!.x + blit!.w, `Lv${tier} 位图右缘 ≤ DESIGN_W`).toBeLessThanOrEqual(DESIGN_W);
            const text = cmds.find((c): c is TextCommand => c.kind === 'text' && c.text === label);
            expect(text).toBeDefined();
            xs.push(text!.x);
          }
          // 同一档位整个生命周期 tx 严格定常（避免弹入缩放过冲引发水平抖动）。
          for (const x of xs) {
            expect(x).toBeCloseTo(xs[0]!, 6);
          }
        }
      }
    } finally {
      setMenuBitmapResolver();
    }
  });

  it('中间列落子触发飘字仍精准锚定格心（不误受边角钳制）', () => {
    const base = makeWideBoardBase('wxgame.beads.test.toast-clamp-mid');
    const midCol = Math.floor(base.gridCols / 2);
    const midAx = base.gridLeft + base.gridCell * 0.5 + base.gridPitch * midCol;
    const label = comboToastText(39, 3);
    const texts = renderCommands(withToast(base, { tier: 3, streak: 39, col: midCol, progress: 0.5 })).filter(
      (c): c is TextCommand => c.kind === 'text' && c.text === label,
    );
    expect(texts).toHaveLength(2);
    for (const t of texts) {
      expect(t.x, '中列精准贴合落子格心').toBeCloseTo(midAx, 6);
    }
  });
});

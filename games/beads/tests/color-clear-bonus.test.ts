/**
 * WXG-T-1317 · §3.10/§3.11 清色零奖秒 + 心流 combo 逐颗计数守卫。
 *
 * 判据：
 *   ① 清色不再奖秒：普通关与 Boss 关某色首次全部归位 ⇒ 零 `timer:bonus`、remaining 不增；
 *   ② combo 逐颗计数：一批 N 颗正确落位 = streak +N（不再按批 +1）；
 *   ③ combo 门槛抬高：Lv3 首达 = 55 颗（`+4s` 实际到账）；
 *   ④ D-4 判星补偿普通关与 Boss 关同口径（`_starJudgeBonusSec` = 实际到账）；
 *   ⑤ 冲刺局零 timer:bonus。
 */

import { describe, expect, it } from 'vitest';
import { FLOW_COMBO_BONUS_SEC_LV3, FLOW_COMBO_TIERS, FLOW_COMBO_MILESTONE_STEP } from '../src/config/tuning.js';
import { createBeadsHarness, placeColor, simpleTestLevel, type Harness } from './helpers.js';

type Priv = {
  _placeStreak: number;
  _comboBonusSec: number;
  _starJudgeBonusSec: number;
};

function privOf(h: Harness): Priv {
  return h.game as unknown as Priv;
}

function fillableCells(h: Harness): { row: number; col: number }[] {
  const out: { row: number; col: number }[] = [];
  for (let r = 0; r < h.game.grid.rows; r++) {
    for (let c = 0; c < h.game.grid.cols; c++) {
      if (h.game.grid.isFillable(r, c)) out.push({ row: r, col: c });
    }
  }
  return out;
}

function placeCorrect(h: Harness, row: number, col: number, wait = 0.17): void {
  expect(placeColor(h.game, h.game.grid.requiredColor(row, col), row, col)).toBe(true);
  h.advance(wait);
}

/** 按色填满（每颗间隔 6s 超窗断连，隔离 combo 加时）。 */
function fillColorSlow(h: Harness, colorIdx: number): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c);
      if (!cell || cell.void || grid.requiredColor(r, c) !== colorIdx) continue;
      if (cell.state === 'filled') continue;
      const slot = h.game.giveTrayBead(colorIdx);
      if (slot < 0) throw new Error(`托盘满：(${r},${c})`);
      h.game.selectTraySlot(slot);
      expect(h.game.tapGridCell(r, c)).toBe(true);
      h.advance(6, 0.5);
    }
  }
}

describe('WXG-T-1317 清色零奖秒与 combo 逐颗计数', () => {
  it('① 普通关清色零 timer:bonus、remaining 不增；视觉锁色仍在（不抛错）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 91 })],
      saveKey: 'test.t1317.normal-color-zero',
    });
    h.advance(10);
    const colors = [...h.game.grid.neededColorCounts().entries()].filter(([, n]) => n > 0).map(([c]) => c);
    expect(colors.length).toBeGreaterThanOrEqual(2);
    const before = h.game.snapshot.remaining;
    fillColorSlow(h, colors[0]!);
    expect(h.all('timer:bonus').filter((b) => (b as { reason?: string }).reason === 'color-clear')).toHaveLength(0);
    expect(h.game.snapshot.remaining).toBeLessThanOrEqual(before);
  });

  it('② 逐颗计数：托盘 7 颗同批归位 = streak 7（不是 1）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [
        simpleTestLevel({
          cols: 9,
          rows: 5,
          pattern: ['111111111', '231231231', '313131313', '131313131', '313131313'],
        }),
      ],
      saveKey: 'test.t1317.batch-count',
    });
    for (let i = 0; i < 7; i++) h.game.giveTrayBead(1);
    h.game.selectTraySlot(0);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    h.advance(0.2);
    expect(privOf(h)._placeStreak).toBe(7);
  });

  it('③ 门槛与里程碑常量：15/32/55/85，里程碑步进 15；55 颗首达 Lv3 +4s 实际到账并计 D-4 账', () => {
    expect(FLOW_COMBO_TIERS).toEqual([15, 32, 55, 85]);
    expect(FLOW_COMBO_MILESTONE_STEP).toBe(15);
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 95, cols: 12, rows: 5, pattern: Array.from({ length: 5 }, () => '123123123123') })],
      saveKey: 'test.t1317.lv3',
    });
    h.advance(10);
    const cells = fillableCells(h);
    for (let i = 0; i < 55; i++) placeCorrect(h, cells[i]!.row, cells[i]!.col);
    expect(privOf(h)._placeStreak).toBe(55);
    expect(privOf(h)._comboBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);
    expect(privOf(h)._starJudgeBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);
  });

  it('④ Boss 关 combo 加时同样计 D-4 账（普通+Boss 同口径）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [
        simpleTestLevel({
          id: 9,
          uid: 'L00009',
          cols: 12,
          rows: 5,
          pattern: Array.from({ length: 5 }, () => '123123123123'),
        }),
      ],
      saveKey: 'test.t1317.boss-d4',
    });
    h.advance(10);
    const cells = fillableCells(h);
    for (let i = 0; i < 55; i++) placeCorrect(h, cells[i]!.row, cells[i]!.col);
    expect(privOf(h)._comboBonusSec).toBe(FLOW_COMBO_BONUS_SEC_LV3);
    expect(privOf(h)._starJudgeBonusSec, 'Boss 腿同口径补偿').toBe(FLOW_COMBO_BONUS_SEC_LV3);
  });

  it('⑤ 冲刺局清色零 timer:bonus', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'test.t1317.sprint',
    });
    h.game.startSprint();
    h.advance(0.5);
    const colors = [...h.game.grid.neededColorCounts().entries()].filter(([, n]) => n > 0).map(([c]) => c);
    const grid = h.game.grid;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const cell = grid.cell(r, c);
        if (!cell || cell.void || grid.requiredColor(r, c) !== colors[0] || cell.state === 'filled') continue;
        const slot = h.game.giveTrayBead(colors[0]!);
        if (slot < 0) throw new Error(`托盘满：(${r},${c})`);
        h.game.selectTraySlot(slot);
        expect(h.game.tapGridCell(r, c), `冲刺落珠 (${r},${c})`).toBe(true);
      }
    }
    expect(h.all('timer:bonus')).toHaveLength(0);
  });
});

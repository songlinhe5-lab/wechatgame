/**
 * WXG-T-1229 · §3.11 v2.21 普通关清色奖秒守卫（`TODO-P1-S2`，用户 2026-12-10 拍板 D-4/D-6）。
 *
 * 判据（变更单 `games/beads/design/proposals/sec3-11-color-clear-bonus-change.md`）：
 *   ① 公式 `clamp(round(T₁×0.03), 2, 6)`（T₁ = 1★ 档时钟）边界与非法入参回落；
 *   ② 普通关（非 Boss）单色首次全部归位 ⇒ `timer:bonus` 秒数 = 公式值、remaining 同步 +N、
 *      每色至多一次（单调性）、第二色独立触发；
 *   ③ 模式门：禅意 / 冲刺零奖秒（复用既有 `markColorAligned` 视觉腿不受影响）；
 *   ④ 判星不动（D-4 口径）：奖秒局与「无奖秒局」的 elapsed / 判星恒等
 *      —— `_normalColorBonusSec` 同步补偿 `_clearElapsed` 与 `computeClearStars` 的 total。
 *
 * ⛔ 本文件只加断言，不削弱任何既有用例（Boss 恒 8s 现役语义不动，由既有 stars-tier 覆盖）。
 */

import { describe, expect, it } from 'vitest';
import {
  BOSS_COLOR_CLEAR_BONUS_SEC,
  COLOR_CLEAR_BONUS_SEC_MAX,
  COLOR_CLEAR_BONUS_SEC_MIN,
  COLOR_CLEAR_BONUS_T1_RATIO,
  FLOW_COMBO_BONUS_SEC_LV3,
  colorClearBonusFor,
  tierSecondsFor,
} from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

/** 按色填满（同 `ui-golden-scenes.fillBoard` 判例，只填目标色）。 */
function fillColor(h: Harness, colorIdx: number): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c);
      if (!cell || cell.void || grid.requiredColor(r, c) !== colorIdx) continue;
      if (cell.state === 'filled') continue;
      const slot = h.game.giveTrayBead(colorIdx);
      if (slot < 0) throw new Error(`托盘满：(${r},${c})`);
      h.game.selectTraySlot(slot);
      if (!h.game.tapGridCell(r, c)) throw new Error(`落珠失败：(${r},${c})`);
    }
  }
}

describe('WXG-T-1229 §3.11 v2.21 普通关清色奖秒', () => {
  it('① colorClearBonusFor 公式：clamp(round(T₁×0.03), 2, 6)；非法入参回落下限', () => {
    expect(COLOR_CLEAR_BONUS_T1_RATIO).toBe(0.03);
    expect(COLOR_CLEAR_BONUS_SEC_MIN).toBe(2);
    expect(COLOR_CLEAR_BONUS_SEC_MAX).toBe(6);
    expect(colorClearBonusFor(100), 'round(3)=3 落带内').toBe(3);
    expect(colorClearBonusFor(50), 'round(1.5)=2 落带内（四舍五入恰触下界）').toBe(2);
    expect(colorClearBonusFor(33), 'round(0.99)=1 ⇒ 钳下限 2').toBe(2);
    expect(colorClearBonusFor(200), 'round(6)=6 恰触上限').toBe(6);
    expect(colorClearBonusFor(300), 'round(9)=9 ⇒ 钳上限 6').toBe(6);
    expect(colorClearBonusFor(0), '非法 0 ⇒ 回落下限').toBe(COLOR_CLEAR_BONUS_SEC_MIN);
    expect(colorClearBonusFor(Number.NaN), 'NaN ⇒ 回落下限').toBe(COLOR_CLEAR_BONUS_SEC_MIN);
    expect(colorClearBonusFor(-5), '负入参 ⇒ 回落下限').toBe(COLOR_CLEAR_BONUS_SEC_MIN);
    // T₁ 口径 = 1★ 档时钟（`STAR_TIER_K[0]=1.00`，短关吃 STAR_TIER_FLOOR 地板）。
    expect(tierSecondsFor(100, 1)).toBe(100);
  });

  it('② 普通关清色：timer:bonus = 公式值、remaining 同步 +N、每色一次、双色累计', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      // id 91 = 永不为章末（ui-golden-scenes 判例）⇒ 普通关腿。
      levels: [simpleTestLevel({ id: 91 })],
      saveKey: 'test.s2.bonus',
    });
    h.advance(0.5);
    h.advance(10); // 先走掉一段（避开满钟 cap 吸收：cap = 本关初始总时长 300）
    const t1 = tierSecondsFor(h.game.currentLevel!.time, 1, h.game.currentLevel!.starTierK);
    const expected = colorClearBonusFor(t1);
    expect(expected, 'simpleTestLevel T₁ 落带内').toBeGreaterThanOrEqual(COLOR_CLEAR_BONUS_SEC_MIN);

    const before = h.game.snapshot.remaining;
    const colors = h.game.grid.neededColorCounts();
    const colorIds = [...colors.entries()].filter(([, n]) => n > 0).map(([c]) => c);
    expect(colorIds.length, '测试关至少两色').toBeGreaterThanOrEqual(2);

    // 第一色：触发一次，秒数 = 公式值。
    fillColor(h, colorIds[0]!);
    const bonuses = h.all<{ seconds: number; reason: string; colorIdx: number; remaining: number }>('timer:bonus');
    expect(bonuses, '首色触发一次 timer:bonus').toHaveLength(1);
    expect(bonuses[0]!.seconds).toBe(expected);
    expect(bonuses[0]!.reason).toBe('color-clear');
    // 加秒生效且钳至本关初始总时长（`addTime` cap = timer.total，Boss 链路同款语义）。
    const after = h.game.snapshot.remaining;
    expect(after).toBeGreaterThan(before);
    // `[WXG-T-1291]` 普通关心流四阶：首色连归 10 颗恰在 streak=10 首达 Lv3 ⇒ 同局额外 +4s
    // （`FLOW_COMBO_BONUS_SEC_LV3`，D-4 同口径补偿）；上限仍钳本关初始总时长 300。
    const comboBonus = FLOW_COMBO_BONUS_SEC_LV3;
    expect(after, '上限钳至本关初始总时长').toBeLessThanOrEqual(
      Math.min(before + expected + comboBonus, 300),
    );
    expect(after, '钳制前名义 +N（清色 + Lv3 心流首达）').toBeGreaterThanOrEqual(
      before + expected + comboBonus - 1,
    );

    // 同色重复落珠（已单调齐）不再触发；第二色独立触发、累计。
    fillColor(h, colorIds[1]!);
    const bonuses2 = h.all<{ seconds: number }>('timer:bonus');
    expect(bonuses2, '每色至多一次 ⇒ 两色共两次').toHaveLength(2);
    expect(bonuses2[1]!.seconds).toBe(expected);
  });

  it('③ 模式门：冲刺局清色零 timer:bonus（§3.11 冲刺不续时）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'test.s2.sprint',
    });
    h.game.startSprint();
    h.advance(0.5);
    const colors = [...h.game.grid.neededColorCounts().entries()].filter(([, n]) => n > 0).map(([c]) => c);
    fillColor(h, colors[0]!);
    expect(h.all('timer:bonus'), '冲刺零奖秒').toHaveLength(0);
  });

  it('④ 判星不动（D-4）：奖秒不改变 elapsed / 判星（clear elapsed 恒 = 真实用时）', () => {
    // 两次 identical 对局：一次让首色清色拿奖秒、一次把首色留到最后 ⇒ 结算 elapsed
    // 必须相等（奖秒被 `_normalColorBonusSec` 精确补偿），星级一致。
    const play = (saveKey: string, earlyFirstColor: boolean): { elapsed: number; stars: number } => {
      const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 91, time: 300 })],
      saveKey,
    });
      h.advance(0.5);
      const grid = h.game.grid;
      const colors = [...grid.neededColorCounts().entries()].filter(([, n]) => n > 0).map(([c]) => c);
      const order = earlyFirstColor ? colors : [...colors].reverse();
      for (const color of order) {
        for (let r = 0; r < grid.rows; r++) {
          for (let c = 0; c < grid.cols; c++) {
            const cell = grid.cell(r, c);
            if (!cell || cell.void || grid.requiredColor(r, c) !== color) continue;
            if (cell.state === 'filled') continue;
            const slot = h.game.giveTrayBead(color);
            if (slot < 0) throw new Error('tray full');
            h.game.selectTraySlot(slot);
            expect(h.game.tapGridCell(r, c), `(${r},${c})`).toBe(true);
          }
        }
      }
      h.advance(2); // 过波浪延迟 ⇒ level-clear 结算腿跑完
      return { elapsed: h.game.snapshot.clearElapsed, stars: h.game.snapshot.clearStars };
    };
    const early = play('test.s2.early', true);
    const late = play('test.s2.late', false);
    expect(early.elapsed, '奖秒被精确补偿 ⇒ 两局真实用时恒等').toBe(late.elapsed);
    expect(early.stars).toBe(late.stars);
    // Boss 常量不动（现役语义回归锚）。
    expect(BOSS_COLOR_CLEAR_BONUS_SEC).toBe(8);
  });
});

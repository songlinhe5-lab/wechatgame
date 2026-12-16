/**
 * P0-1 第一章收尾：章末关（L9）通过 ⇒ 进本章 FINISH，不再自动推进到第二章 L10。
 *
 * 判据来源：`games/beads/design/gdd/core-loop.md` §8-8（本次改为「章末关通过 → 本章结算」）。
 * 章界真源 = `games/beads/src/config/arcs.ts` 的 `ARCS[].levelRefs`（派生 `isBossLevelId`），
 * ⛔ 不写死关数、⛔ 不删 L10（K-161 / K-151）。
 */

import { describe, expect, it } from 'vitest';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { finishPanelLabel, finishPanelLayout } from '../src/systems/finish-panel.js';
import { canAdvanceAcrossArc } from '../src/game/beads-game/menu-projection.js';
import { arcEntryTicket, emptyArcTicketResult } from '../src/systems/arc-ticket.js';
import { ARCS } from '../src/config/arcs.js';
import {
  advancePastClearWave,
  createBeadsHarness,
  firstEmptyCell,
  placeColor,
  simpleTestLevel,
  type Harness,
} from './helpers.js';

/** 第一章 1–9 + 第二章 10（id 轴与 `ARCS.levelRefs` 同轴 ⇒ 9 / 10 是章末 boss）。 */
const CHAPTER_LEVELS = Array.from({ length: 10 }, (_, i) => simpleTestLevel({ id: i + 1 }));

/**
 * `[WXG-T-1321]` shell 同判据门票闸门（生产 = `beads-shell` 注入 `MenuProjection` 闸门）：
 * 上一章清单 = `ARCS[arc-1].levelRefs` 展平（截到关表长），星账读 game 实时 `starsByLevel`
 *（`arc-ticket` 单源，⛔ 第二份判据）。
 */
function shellLikeGate(getGame: () => Harness['game']): (fromIndex: number, toIndex: number) => boolean {
  return (fromIndex, toIndex) =>
    canAdvanceAcrossArc(fromIndex, toIndex, (arc) => {
      const game = getGame();
      const slots: number[] = [];
      const refs = ARCS[arc - 1]?.levelRefs ?? [];
      for (const range of refs) {
        for (let lv = range[0]; lv <= range[1] && lv <= game.levelCount; lv += 1) slots.push(lv - 1);
      }
      return arcEntryTicket(game.starsByLevel, slots, emptyArcTicketResult()).satisfied;
    });
}

type Rect = { xMin: number; xMax: number; yMin: number; yMax: number };

function centre(rect: Rect): { x: number; y: number } {
  return { x: (rect.xMin + rect.xMax) / 2, y: (rect.yMin + rect.yMax) / 2 };
}

/** `noAssemble` 夹具：把整盘填到只剩最后一格，再落下最后一格 ⇒ LEVEL_CLEAR。 */
function clearCurrentLevel(game: ReturnType<typeof createBeadsHarness>['game']): void {
  while (game.grid.filledCount < game.grid.fillableTotal - 1 && game.phase === 'playing') {
    const cell = firstEmptyCell(game)!;
    expect(placeColor(game, game.grid.requiredColor(cell.row, cell.col), cell.row, cell.col)).toBe(true);
  }
  const last = firstEmptyCell(game)!;
  expect(placeColor(game, game.grid.requiredColor(last.row, last.col), last.row, last.col)).toBe(true);
  expect(game.phase).toBe('level-clear');
}

describe('P0-1 第一章收尾（core-loop §8-8）', () => {
  it('L9 结算主钮 ⇒ FINISH，总览只列本章 9 关，且不进 L10', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: CHAPTER_LEVELS,
      saveKey: 'wxgame.beads.test.arc-finish-l9',
    });

    h.game.goToLevel(8); // L9
    clearCurrentLevel(h.game);
    advancePastClearWave(h);
    expect(h.game.snapshot.clearLastLevel).toBe(true);

    const next = centre(clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect);
    h.game.tapDesign(next.x, next.y);
    h.advance(1 / 60);

    expect(h.game.phase).toBe('finish');
    expect(h.game.levelIndex).toBe(8); // ⛔ 不得推进到 L10（index 9）
    expect(h.game.snapshot.finishStars.length).toBe(9); // 总览 = 本章，不含第二章
    // `[WXG-T-923]` 范围分档：非末关 ⇒ 本章口径（首行 1 / 标题「本章通关」）。
    expect(h.game.snapshot.finishFirstLevel).toBe(1);
    expect(h.game.snapshot.finishAllClear).toBe(false);
  });

  it('`[WXG-T-923]` L10（末关）⇒ 全部通关口径：10 行 + finishAllClear', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: CHAPTER_LEVELS,
      saveKey: 'wxgame.beads.test.arc-finish-l10',
    });

    h.game.goToLevel(9); // L10
    clearCurrentLevel(h.game);
    advancePastClearWave(h);
    const next = centre(clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect);
    h.game.tapDesign(next.x, next.y);
    h.advance(1 / 60);

    expect(h.game.phase).toBe('finish');
    expect(h.game.snapshot.finishStars.length).toBe(10); // 全部开放内容
    expect(h.game.snapshot.finishFirstLevel).toBe(1);
    expect(h.game.snapshot.finishAllClear).toBe(true);
    // 行标签用**全局关号**：第 10 行 = 第 10 关（不是章内 1）。
    expect(finishPanelLayout(10, 1).rows[9]!.level).toBe(10);
  });

  it('本章 FINISH 的「重玩」⇒ 回到 L1 继续普通模式', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: CHAPTER_LEVELS,
      saveKey: 'wxgame.beads.test.arc-finish-replay',
    });

    h.game.goToLevel(8);
    clearCurrentLevel(h.game);
    advancePastClearWave(h);
    const next = centre(clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect);
    h.game.tapDesign(next.x, next.y);
    h.advance(1 / 60);
    expect(h.game.phase).toBe('finish');

    // `[WXG-T-1321]` 主钮位改门票分流（未达成档 = 「去选关」），退回过关弹窗只走右上 ✕。
    const close = centre(finishPanelLayout(9).closeRect);
    h.game.tapDesign(close.x, close.y);
    h.advance(1 / 60);

    expect(h.game.phase).toBe('level-clear');
  });

  it('回归：非 boss 关表仍按「全局末关 ⇒ FINISH」收尾', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 91 }), simpleTestLevel({ id: 92 }), simpleTestLevel({ id: 93 })],
      saveKey: 'wxgame.beads.test.arc-finish-legacy',
    });

    h.game.goToLevel(2);
    clearCurrentLevel(h.game);
    advancePastClearWave(h);
    const next = centre(clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect);
    h.game.tapDesign(next.x, next.y);
    h.advance(1 / 60);

    expect(h.game.phase).toBe('finish');
    expect(h.game.snapshot.finishStars.length).toBe(3);
  });

  it('`[WXG-T-1321]` 门票未开 ⇒ 主钮「去选关」、finishNextArcOpen=false，enterNextArc 拒绝', () => {
    let gameRef: Harness['game'] | null = null;
    const h = createBeadsHarness({
      noAssemble: true,
      levels: CHAPTER_LEVELS,
      saveKey: 'wxgame.beads.test.arc-gate-shut',
      canAdvanceAcrossArc: shellLikeGate(() => gameRef!),
    });
    gameRef = h.game;

    h.game.goToLevel(8); // L9 boss
    clearCurrentLevel(h.game);
    advancePastClearWave(h);
    const next = centre(clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect);
    h.game.tapDesign(next.x, next.y);
    h.advance(1 / 60);
    expect(h.game.phase).toBe('finish');

    // 仅 L9 一关有星（1/9 通关、3/24★）⇒ 门票未开 ⇒ 主钮「去选关」。
    expect(h.game.snapshot.finishNextArcOpen).toBe(false);
    expect(finishPanelLayout(9, 1, false).buttons.map((b) => b.id)).toEqual(['menu', 'share']);
    expect(finishPanelLabel('menu')).toBe('去选关');
    expect(h.game.enterNextArc()).toBe(false);
    expect(h.game.phase).toBe('finish'); // 未达成档不得越章
  });

  it('`[WXG-T-1321]` 门票达成（9 关全通 3★ = 27 ≥ 24）⇒ 主钮「进入下一章」，enterNextArc 落 L10', () => {
    let gameRef: Harness['game'] | null = null;
    const h = createBeadsHarness({
      noAssemble: true,
      levels: CHAPTER_LEVELS,
      saveKey: 'wxgame.beads.test.arc-gate-open',
      canAdvanceAcrossArc: shellLikeGate(() => gameRef!),
    });
    gameRef = h.game;

    // 通前 8 关（每关满盘 ⇒ 3★），再打 L9 boss 进 FINISH。
    for (let i = 0; i < 8; i += 1) {
      h.game.goToLevel(i);
      clearCurrentLevel(h.game);
      advancePastClearWave(h);
      const nextBtn = centre(clearPanelLayout({ lastLevel: false }).buttons.find((b) => b.id === 'next')!.rect);
      h.game.tapDesign(nextBtn.x, nextBtn.y);
      h.advance(1 / 60);
      expect(h.game.phase).toBe('playing');
    }
    h.game.goToLevel(8); // L9 boss
    clearCurrentLevel(h.game);
    advancePastClearWave(h);
    const next = centre(clearPanelLayout({ lastLevel: true }).buttons.find((b) => b.id === 'next')!.rect);
    h.game.tapDesign(next.x, next.y);
    h.advance(1 / 60);
    expect(h.game.phase).toBe('finish');

    // 上一章全通关且 27 ≥ 24 ⇒ 门票开 ⇒ 主钮「进入下一章」。
    expect(h.game.snapshot.finishNextArcOpen).toBe(true);
    expect(finishPanelLayout(9, 1, true).buttons.map((b) => b.id)).toEqual(['next-arc', 'share']);
    expect(finishPanelLabel('next-arc')).toBe('进入下一章');
    expect(h.game.enterNextArc()).toBe(true);
    expect(h.game.phase).toBe('playing');
    expect(h.game.levelIndex).toBe(9); // L10 = 第二章首关
  });
});

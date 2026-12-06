/**
 * S7 结算·过关面板判据（WXG-T-063；`[WXG-T-509]` 精简 / `[WXG-T-949]` 按 Figma 重排）。
 *
 * 冻结来源：`ux/ux-spec.md` §3.4（v1.58：木牌 545×585 + 星 / 用时 / 豆 / 提示 + 双钮）、
 * §4（`LEVEL_CLEAR` 等按钮）、§5（星入场逐颗 150ms）。数值与几何镜像在 `config/tuning.ts`。
 *
 * 本文件钉三件事：① 新几何（545×585 木牌 / 内容区 545×465 / 279×106 + 192×101 双钮）；
 * ② 内容精简（只留 星 / 用时 / 豆 / 差距提示）；③ 时长文案（<60 秒 → `41秒`，≥60 → `1分05秒`）。
 */

import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import {
  CLEAR_ACTION_H,
  CLEAR_ACTION_W,
  CLEAR_PANEL_SIZE,
  CLEAR_PANEL_TOP_DOWN,
  CLEAR_RETRY_W,
  CLEAR_REWARD_DY,
  CLEAR_SECONDARY_H,
  CLEAR_SECONDARY_W,
  CLEAR_STARS_DY,
  CLEAR_TIME_DY,
  CLEAR_TITLE_DY,
  DESIGN_H,
  DESIGN_W,
  TOUCH_MIN,
  normalSettleScore,
} from '../src/config/tuning.js';
import {
  CLEAR_PANEL_TITLE,
  ClearPanel,
  clearPanelLabel,
  clearPanelLayout,
  hitClearPanel,
} from '../src/systems/clear-panel.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { formatDurationCn } from '../src/view/ui-theme.js';
import { createBeadsHarness, simpleTestLevel, advancePastClearWave, type Harness } from './helpers.js';

const NORMAL = { lastLevel: false } as const;

function render(harness: Harness, patch: Partial<Harness['game']['snapshot']> = {}): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, { ...harness.game.snapshot, ...patch }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

/** 填满整块棋盘（不推进时钟 ⇒ 通关时剩余 = 总量 ⇒ ratio = 1 ⇒ 3★）。 */
function fillBoard(harness: Harness): void {
  const grid = harness.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      const slot = harness.game.giveTrayBead(grid.requiredColor(r, c));
      if (slot < 0) throw new Error(`tray full at (${r},${c})`);
      harness.game.selectTraySlot(slot);
      if (!harness.game.tapGridCell(r, c)) throw new Error(`place failed at (${r},${c})`);
    }
  }
}

function tapButton(harness: Harness, id: 'next' | 'menu' | 'retry', lastLevel = false): boolean {
  const rect = clearPanelLayout({ lastLevel }).buttons.find((b) => b.id === id)!.rect;
  return harness.game.tapDesign((rect.xMin + rect.xMax) / 2, (rect.yMin + rect.yMax) / 2);
}

describe('结算页 v2 背板投放 / v1 背板清理（2026-11-21）', () => {
  it('clear 帧恒发 v2 整张木牌，零 v1 纸面板 / 9-slice 木框 / 木纹标题牌', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 95 })],
      saveKey: 'wxgame.beads.test.cp-board',
    });
    fillBoard(h);
    advancePastClearWave(h);
    const cmds = render(h);
    const blitIds = cmds
      .filter((c) => c.kind === 'blit')
      .map((c) => (c as { textureId: string }).textureId);
    expect(blitIds.filter((id) => id === 'bitmap__ui_clear_panel_board'), 'v2 整张木牌').toHaveLength(1);
    for (const old of [
      'bitmap__ui_panel_frame_9s',
      'bitmap__ui_panel_face_9s',
      'bitmap__ui_wood_grain',
    ]) {
      expect(blitIds, `v1 旧件 ${old} 已清理`).not.toContain(old);
    }
    expect(cmds.some((c) => c.kind === 'rect' && c.w === 380 && c.h === 96), 'v1 程序化标题牌退场').toBe(false);
  });
});

describe('S7 结算面板 · 精简几何（ux-spec §3.4 v1.58）', () => {
  it('木牌 545×585 距屏顶 356；牌内锚点按 Figma；主钮 279×106 + 次钮 192×101 顶对齐', () => {
    const layout = clearPanelLayout(NORMAL);
    const plate = layout.panel;
    expect(plate.xMax - plate.xMin).toBe(CLEAR_PANEL_SIZE.w);
    expect(plate.yMax - plate.yMin).toBe(CLEAR_PANEL_SIZE.h);
    expect((plate.xMin + plate.xMax) / 2).toBe(DESIGN_W / 2);
    expect(plate.yMax).toBe(DESIGN_H - CLEAR_PANEL_TOP_DOWN);
    // 牌内四锚距牌顶（Figma 92 / 193.5 / 278.5 / 345）。
    expect(layout.titleY).toBe(plate.yMax - CLEAR_TITLE_DY);
    expect(layout.starsY).toBe(plate.yMax - CLEAR_STARS_DY);
    expect(layout.timeY).toBe(plate.yMax - CLEAR_TIME_DY);
    expect(layout.rewardY).toBe(plate.yMax - CLEAR_REWARD_DY);
    // `[2026-11-21]` v1 程序化标题牌（380×96）随旧背板清理退场 ⇒ 判据见下方 v2 背板 describe。

    // `[WXG-T-226]` 三钮一行（用户裁 A）+ 独立回放小钮（160×96，不动原行几何）。
    // `[WXG-T-1191]` `double-coins` 恒进布局表（显隐由 opts/snapshot 门控）⇒ 三钮断言排除之，
    // 另按 spec §3.3.2 冻结几何单独断言。
    const actionButtons = layout.buttons.filter((b) => b.id !== 'replay' && b.id !== 'double-coins');
    expect(actionButtons.map((b) => b.id)).toEqual(['next', 'retry', 'menu']);
    const next = layout.buttons.find((b) => b.id === 'next')!;
    const retry = layout.buttons.find((b) => b.id === 'retry')!;
    const menu = layout.buttons.find((b) => b.id === 'menu')!;
    expect(next.rect.xMax - next.rect.xMin).toBe(CLEAR_ACTION_W);
    expect(next.rect.yMax - next.rect.yMin).toBe(CLEAR_ACTION_H);
    expect(retry.rect.xMax - retry.rect.xMin).toBe(CLEAR_RETRY_W);
    expect(menu.rect.xMax - menu.rect.xMin).toBe(CLEAR_SECONDARY_W);
    // `[WXG-T-1191]` 2× 领豆钮冻结几何：rect(385, rewardY−44, 230, 88)，≥ TOUCH_MIN，
    // 下缘离三钮顶 6px、整盒落牌内、与三钮/replay 零重叠（spec §3.3.2）。
    const dbl = layout.buttons.find((b) => b.id === 'double-coins')!;
    expect(dbl.rect.xMin).toBe(385);
    expect(dbl.rect.xMax - dbl.rect.xMin).toBe(230);
    expect(dbl.rect.yMax - dbl.rect.yMin).toBe(TOUCH_MIN);
    expect(dbl.rect.yMin).toBe(layout.rewardY - 44);
    expect(dbl.rect.yMin - next.rect.yMax).toBe(6);
    expect(dbl.rect.xMax).toBeLessThan(plate.xMax);
    expect(dbl.rect.yMin).toBeGreaterThan(menu.rect.yMax);
    for (const b of [retry, menu]) {
      expect(b.rect.yMax - b.rect.yMin).toBe(CLEAR_SECONDARY_H);
      expect(b.rect.xMax - b.rect.xMin).toBeGreaterThanOrEqual(TOUCH_MIN);
    }
    // 同行**顶对齐**、主左→重玩→次回右、都在板内。
    expect(next.rect.yMax).toBe(menu.rect.yMax);
    expect(next.rect.xMax).toBeLessThan(retry.rect.xMin);
    expect(retry.rect.xMax).toBeLessThan(menu.rect.xMin);
    expect(next.rect.xMin).toBeGreaterThan(plate.xMin);
    expect(menu.rect.xMax).toBeLessThan(plate.xMax);
  });

  it('四行自上而下：牌 > 星 > 用时 > 豆 > 提示（双钮下方），且全在 545×465 内容区内', () => {
    const l = clearPanelLayout(NORMAL);
    expect(l.titleY).toBeGreaterThan(l.starsY);
    expect(l.starsY).toBeGreaterThan(l.timeY);
    expect(l.timeY).toBeGreaterThan(l.rewardY);
    expect(l.rewardY).toBeGreaterThan(l.hintY);
    // `[WXG-T-949]` Figma 未给 <3★ 态 ⇒ 提示放双钮下方，不再挤在豆与按钮之间。
    expect(l.hintY).toBeLessThan(l.buttons[0]!.rect.yMin);

    const inside = (y: number): boolean => y > l.content.yMin && y < l.content.yMax;
    for (const y of [l.starsY, l.timeY, l.rewardY, l.hintY]) expect(inside(y), `y=${y}`).toBe(true);
    expect(l.content.xMax - l.content.xMin).toBe(545);
    expect(l.content.yMax - l.content.yMin).toBe(465);
    expect(l.starsY + 99 / 2).toBeLessThan(l.content.yMax);
  });

  it('标题 = 「过关」；主钮 / 弱化次钮文案', () => {
    expect(CLEAR_PANEL_TITLE).toBe('过关');
    expect(clearPanelLabel('next', false)).toBe('下一关');
    expect(clearPanelLabel('next', true)).toBe('查看结果');
    expect(clearPanelLabel('menu', false)).toBe('回主界面');
  });

  it('命中三钮；板外 / 钮间隙零命中', () => {
    const layout = clearPanelLayout(NORMAL);
    const next = layout.buttons.find((b) => b.id === 'next')!;
    const retry = layout.buttons.find((b) => b.id === 'retry')!;
    const menu = layout.buttons.find((b) => b.id === 'menu')!;
    const centre = (r: { xMin: number; xMax: number; yMin: number; yMax: number }) =>
      [(r.xMin + r.xMax) / 2, (r.yMin + r.yMax) / 2] as const;
    expect(hitClearPanel(...centre(next.rect), NORMAL)).toBe('next');
    expect(hitClearPanel(...centre(retry.rect), NORMAL)).toBe('retry');
    expect(hitClearPanel(...centre(menu.rect), NORMAL)).toBe('menu');
    expect(hitClearPanel((next.rect.xMax + retry.rect.xMin) / 2, centre(next.rect)[1], NORMAL)).toBeNull();
    expect(hitClearPanel(0, 0, NORMAL)).toBeNull();
    expect(hitClearPanel(next.rect.xMin - 5, next.rect.yMin + 5, NORMAL)).toBeNull();
  });
});

describe('S7 结算面板 · 时长文案（[WXG-T-509]）', () => {
  it('formatDurationCn：<60 秒用「秒」，≥60 秒进位，整分省略 00 秒', () => {
    expect(formatDurationCn(0)).toBe('0秒');
    expect(formatDurationCn(41)).toBe('41秒');
    expect(formatDurationCn(59)).toBe('59秒');
    expect(formatDurationCn(60)).toBe('1分');
    expect(formatDurationCn(65)).toBe('1分05秒');
    expect(formatDurationCn(120)).toBe('2分');
    expect(formatDurationCn(125)).toBe('2分05秒');
  });

  it('渲染串 = `用时41秒`（不是 mm:ss），且不含浮点尾数', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 93 })],
      saveKey: 'wxgame.beads.test.cp-time',
    });
    fillBoard(h);
    advancePastClearWave(h);
    // 注入：本关用时 = 41 秒（`[WXG-T-945]` 面板只读快照的实际用时）⇒ 不依赖帧数。
    const cmds = render(h, { clearElapsed: 41 });
    const time = cmds.find((c) => c.kind === 'text' && c.text.startsWith('用时')) as
      | Extract<DrawCommand, { kind: 'text' }>
      | undefined;
    expect(time?.text).toBe('用时41秒');
    expect(time!.text).not.toContain(':');
    expect(time!.text).not.toContain('.');
  });

  it('满 3★：不画差距提示；2★：给出「再快N秒可得3★」；续时局不画', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 94 })],
      saveKey: 'wxgame.beads.test.cp-hint',
    });
    fillBoard(h);
    advancePastClearWave(h);
    // 3★（用时 0）⇒ 提示不出现。
    const full = render(h, { clearStars: 3, clearStarsShown: 3, clearElapsed: 0 });
    expect(full.some((c) => c.kind === 'text' && c.text.startsWith('再快'))).toBe(false);

    // 2★：elapsed 220s，3★ 线 210s ⇒ 再快 10 秒。
    const two = render(h, { clearStars: 2, clearStarsShown: 2, clearElapsed: 220 });
    const hint = two.find((c) => c.kind === 'text' && c.text.startsWith('再快')) as
      | Extract<DrawCommand, { kind: 'text' }>
      | undefined;
    expect(hint?.text).toBe('再快40秒可得3★');

    // 续时局：星级与用时无关 ⇒ 整行不画。
    const revived = render(h, {
      clearStars: 2, clearStarsShown: 2, clearElapsed: 220, revived: true,
    });
    expect(revived.some((c) => c.kind === 'text' && c.text.startsWith('再快'))).toBe(false);
  });

  it('`[WXG-T-945]` 用时取本局实际时钟（2★/3★ 档不再按 1★ 时钟虚高）', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 96 })],
      saveKey: 'wxgame.beads.test.cp-elapsed',
    });
    fillBoard(h);
    advancePastClearWave(h);
    // 2★ 档：本局时钟 = level.time × 0.85（300 → 255），剩 30s ⇒ 实际用时 225s。
    // 旧式（1★ 时钟 − 剩余）= 270s ⇒ 会错成「4分30秒 / 再快1分」。
    const cmds = render(h, {
      clearStars: 2, clearStarsShown: 2, clearElapsed: 225,
    });
    const texts = cmds.filter((c) => c.kind === 'text').map((c) => String((c as { text?: string }).text ?? ''));
    expect(texts).toContain('用时3分45秒');
    expect(texts).toContain('再快45秒可得3★');
  });

  it('`[WXG-T-946]` 大字号（E2）放大说明行：提示 28→35，数字 / 标题不缩放', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 97 })],
      saveKey: 'wxgame.beads.test.cp-largetext',
    });
    fillBoard(h);
    advancePastClearWave(h);
    const cmds = render(h, {
      clearStars: 2, clearStarsShown: 2, clearElapsed: 220, largeText: true,
    });
    const hint = cmds.find((c) => c.kind === 'text' && c.text.startsWith('再快')) as
      | Extract<DrawCommand, { kind: 'text' }>
      | undefined;
    expect(hint?.font).toContain('35px');
    const time = cmds.find((c) => c.kind === 'text' && c.text.startsWith('用时')) as
      | Extract<DrawCommand, { kind: 'text' }>
      | undefined;
    expect(time?.font).not.toContain('35px');
  });
});

describe('S7 结算面板 · 内容精简（[WXG-T-509]）', () => {
  it('只画四类内容：标题 / 星 / 用时 / 豆；品质分、判星长串、剩余/道具/动作、好友榜全部退场', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 95 })],
      saveKey: 'wxgame.beads.test.cp-clean',
    });
    fillBoard(h);
    advancePastClearWave(h);
    const cmds = render(h, { clearCoins: 45 });

    const texts = cmds.filter((c) => c.kind === 'text').map((c) => String((c as { text?: string }).text ?? ''));
    expect(texts).toContain('过关');
    expect(texts.some((t) => t.startsWith('用时'))).toBe(true);
    expect(texts).toContain('+45 豆');
    for (const banned of ['品质分', '剩余', '动作', '好友', '这关榜', '3★ 用时']) {
      expect(texts.some((t) => t.includes(banned)), `不应再画「${banned}」`).toBe(false);
    }
  });
});

describe('S7 结算面板 · 时序与流转（不改）', () => {
  it('ramps progress 0→1 on open and 1→0 on close, and blocks taps while fading out', () => {
    const panel = new ClearPanel();
    expect(panel.visible).toBe(false);
    expect(panel.progress).toBe(0);
    expect(panel.hitTest(DESIGN_W / 2, 0, NORMAL)).toBeNull();

    panel.open();
    expect(panel.visible).toBe(true);
    expect(panel.interactive).toBe(true);
    panel.update(100);
    expect(panel.progress).toBeGreaterThan(0);
    expect(panel.progress).toBeLessThan(1);
    panel.update(200);
    expect(panel.progress).toBe(1);

    panel.close();
    expect(panel.interactive).toBe(false);
    const primary = clearPanelLayout(NORMAL).buttons[0]!.rect;
    expect(panel.hitTest((primary.xMin + primary.xMax) / 2, (primary.yMin + primary.yMax) / 2, NORMAL)).toBeNull();
    panel.update(150);
    expect(panel.visible).toBe(false);
    expect(panel.progress).toBe(0);
  });

  it('enters stars one every CLEAR_STAR_STEP_MS with a 0→1.2→1 pop', () => {
    const panel = new ClearPanel();
    panel.open();
    expect(panel.starsShown(3)).toBe(1);
    panel.update(150);
    expect(panel.starsShown(3)).toBe(2);
    panel.update(150);
    expect(panel.starsShown(3)).toBe(3);
    panel.update(150);
    expect(panel.starsShown(3)).toBe(3);

    const fresh = new ClearPanel();
    fresh.open();
    expect(fresh.starScale(0)).toBe(0);
    fresh.update(75);
    expect(fresh.starScale(0)).toBeCloseTo(1.2, 6);
    fresh.update(75);
    expect(fresh.starScale(0)).toBe(1);
  });

  it('opens on clear, does NOT auto-advance, and leaves via the single button', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 91 }), simpleTestLevel({ id: 92 })],
      saveKey: 'wxgame.beads.test.cp-1',
    });
    fillBoard(h);
    expect(h.game.phase).toBe('level-clear');
    advancePastClearWave(h);
    expect(h.game.clearPanel.visible).toBe(true);

    h.advance(3);
    expect(h.game.phase).toBe('level-clear');
    expect(h.game.levelIndex).toBe(0);

    expect(h.game.clearPanel.interactive).toBe(true);
    expect(tapButton(h, 'next')).toBe(true);
    expect(h.game.phase).toBe('playing');
    expect(h.game.levelIndex).toBe(1);

    // 原副钮位（主钮右侧）零响应。
    const hidden = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 91 }), simpleTestLevel({ id: 92 })],
      saveKey: 'wxgame.beads.test.cp-2',
    });
    fillBoard(hidden);
    advancePastClearWave(hidden);
    const onlyBtn = clearPanelLayout(NORMAL).buttons[0]!.rect;
    hidden.game.tapDesign(onlyBtn.xMax + 5, onlyBtn.yMin + 5);
    expect(hidden.game.phase).toBe('level-clear');
    expect(hidden.game.mode).toBe('normal');
  });

  it('`[WXG-T-226]` 重玩钮：重开当前关（不推进 levelIndex），走 `_gateRunStart` 体力闸门', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 91 }), simpleTestLevel({ id: 92 })],
      saveKey: 'wxgame.beads.test.cp-retry',
    });
    fillBoard(h);
    advancePastClearWave(h);
    expect(h.game.phase).toBe('level-clear');
    expect(tapButton(h, 'retry')).toBe(true);
    expect(h.game.phase).toBe('playing');
    expect(h.game.levelIndex).toBe(0);
  });

  it('assembles the settle data the panel shows (§8-2 C7 + stars)', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.cp-3',
    });
    fillBoard(h);
    expect(h.game.lastStars).toBe(3);
    const cleared = h.last<{ ratio: number; stars: number }>('level:cleared')!;
    expect(cleared.stars).toBe(3);
    expect(cleared.ratio).toBeCloseTo(1, 6);
    expect(h.game.lastSettleScore).toBe(
      normalSettleScore(cleared.stars, cleared.ratio, 0, false),
    );
    expect(h.game.lastSettleScore).toBe(4200);
    expect(h.game.snapshot.clearStars).toBe(3);
    expect(h.game.snapshot.clearLastLevel).toBe(true);
  });
});

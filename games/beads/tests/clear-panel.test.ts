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
  CLEAR_CONTENT_BAND,
  CLEAR_ROLL_MS,
  DESIGN_H,
  DESIGN_W,
  TIMEOUT_TEXTURES,
} from '../src/config/tuning.js';
import { computeDialogLayout } from '../src/config/tuning/dialog.js';
import {
  CLEAR_PANEL_TITLE,
  ClearPanel,
  clearDialogFrame,
  clearPanelLabel,
  clearPanelLayout,
  hitClearPanel,
} from '../src/systems/clear-panel.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { formatDurationCn } from '../src/view/ui-theme.js';
import { createBeadsHarness, simpleTestLevel, advancePastClearWave, type Harness } from './helpers.js';

const NORMAL = { lastLevel: false } as const;

function render(harness: Harness, patch: Partial<Harness['game']['snapshot']> = {}): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  // `[WXG-T-1222]` 包 3：默认钉静止态（`open`/1）——harness 快照的面板相位停在动效中段，
  // 缺省覆盖会把整版缩放到非静止值（patch 可显式覆盖回动态相位）。
  buildBeadsFrame(builder, {
    ...harness.game.snapshot,
    clearPanelModalState: 'open',
    clearPanelProgress: 1,
    // `[WXG-T-1291]` 静止终值帧：面板年龄越过 360ms 滚动窗（滚动中间态由专项单测覆盖）。
    clearPanelAgeMs: CLEAR_ROLL_MS,
    ...patch,
  }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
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

describe('结算页背板（2026-11-21 v2 → [WXG-T-1222] 包 3 模版统一）', () => {
  it('clear 帧恒发模版 medium 木牌（timeout plaque 九宫格），零 v1 纸面板 / 9-slice 木框 / 木纹标题牌 / 旧整张木牌', () => {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 95 })],
      saveKey: 'wxgame.beads.test.cp-board',
    });
    fillBoard(h);
    advancePastClearWave(h);
    setMenuBitmapResolver((id) => id === TIMEOUT_TEXTURES.plaque);
    try {
      const cmds = render(h);
      const blitIds = cmds
        .filter((c) => c.kind === 'blit')
        .map((c) => (c as { textureId: string }).textureId);
      expect(blitIds.filter((id) => id === TIMEOUT_TEXTURES.plaque), '模版 medium 木牌').toHaveLength(1);
      // 旧 `clearPanelBoard` 纹理随外壳统一退场（资产清理另单，spec §4 明确禁删纹理）。
      expect(blitIds, 'v2 旧整张木牌退场').not.toContain('bitmap__ui_clear_panel_board');
      for (const old of [
        'bitmap__ui_panel_frame_9s',
        'bitmap__ui_panel_face_9s',
        'bitmap__ui_wood_grain',
      ]) {
        expect(blitIds, `v1 旧件 ${old} 已清理`).not.toContain(old);
      }
      expect(cmds.some((c) => c.kind === 'rect' && c.w === 380 && c.h === 96), 'v1 程序化标题牌退场').toBe(false);
    } finally {
      setMenuBitmapResolver(undefined);
    }
  });
});

describe('S7 结算面板 · 模版几何（[WXG-T-1222] 包 3 spec §3.2-4）', () => {
  it('模版 medium 木牌居中；内容带四锚（44/114/176/232）；底三钮直取模版钮行热区；2× 胶囊右齐；replay 落内容框右下角', () => {
    const layout = clearPanelLayout(NORMAL);
    const band = CLEAR_CONTENT_BAND;
    const dlg = clearDialogFrame();
    const plate = layout.panel;
    expect(plate.xMax - plate.xMin).toBe(dlg.plate.w);
    expect(plate.yMax - plate.yMin).toBe(dlg.plate.h);
    expect((plate.xMin + plate.xMax) / 2).toBe(DESIGN_W / 2);
    // 内容带四锚距 content 顶（spec §3.2-4：星 44 / 用时 114 / 豆 176 / 提示 232）。
    const top = dlg.content.y + dlg.content.h;
    expect(layout.titleY).toBe(dlg.titleCenter.cy);
    expect(layout.starsY).toBe(top - band.starsFromTop);
    expect(layout.timeY).toBe(top - band.timeFromTop);
    expect(layout.rewardY).toBe(top - band.rewardFromTop);
    expect(layout.hintY).toBe(top - band.hintFromTop);

    // `[WXG-T-1222]` 底三钮 = 模版钮行（146×76 视觉 / 88 热区），命中直取 `dlg.buttons[0..2].hit`。
    // `[WXG-T-1191]` `double-coins` 恒进布局表（显隐由 opts/snapshot 门控）⇒ 三钮断言排除之。
    const actionButtons = layout.buttons.filter((b) => b.id !== 'replay' && b.id !== 'double-coins');
    expect(actionButtons.map((b) => b.id)).toEqual(['next', 'retry', 'menu']);
    const next = layout.buttons.find((b) => b.id === 'next')!;
    const retry = layout.buttons.find((b) => b.id === 'retry')!;
    const menu = layout.buttons.find((b) => b.id === 'menu')!;
    for (const [i, b] of actionButtons.entries()) {
      expect(b.rect.xMin).toBe(dlg.buttons[i]!.hit.x);
      expect(b.rect.yMin).toBe(dlg.buttons[i]!.hit.y);
    }
    // `[WXG-T-1191]` 2× 领豆钮：热区 176×88 右齐 content 右缘、垂直中心 = 奖例行（spec §3.2-4）。
    const dbl = layout.buttons.find((b) => b.id === 'double-coins')!;
    expect(dbl.rect.xMax - dbl.rect.xMin).toBe(band.doubleW);
    expect(dbl.rect.yMax - dbl.rect.yMin).toBe(band.doubleHitH);
    expect(dbl.rect.xMax).toBe(dlg.content.x + dlg.content.w);
    expect((dbl.rect.yMin + dbl.rect.yMax) / 2).toBe(layout.rewardY);
    // EP15-S4 回放小钮：112×54 落内容框右下角（右缘内缩 14、底缘内缩 8）。
    const replay = layout.buttons.find((b) => b.id === 'replay')!;
    expect(replay.rect.xMax - replay.rect.xMin).toBe(band.replayW);
    expect(replay.rect.yMax - replay.rect.yMin).toBe(band.replayH);
    expect(replay.rect.xMax).toBe(dlg.content.x + dlg.content.w - band.replayRightInset);
    expect(replay.rect.yMin).toBe(dlg.content.y + band.replayBottomInset);
    // 行序与板内约束 + 宽度阶梯（重玩 < 回主界面 < 下一关）。
    expect(next.rect.xMax).toBeLessThan(retry.rect.xMin);
    expect(retry.rect.xMax).toBeLessThan(menu.rect.xMin);
    const wRetry = retry.rect.xMax - retry.rect.xMin;
    const wMenu = menu.rect.xMax - menu.rect.xMin;
    const wNext = next.rect.xMax - next.rect.xMin;
    expect(wRetry).toBeLessThan(wMenu);
    expect(wMenu).toBeLessThan(wNext);
    expect(next.rect.xMin).toBeGreaterThan(plate.xMin);
    expect(menu.rect.xMax).toBeLessThan(plate.xMax);
  });

  it('四行自上而下：标题 > 星 > 用时 > 豆 > 提示 > 底钮（y-up），且全在 456×256 内容带内', () => {
    const l = clearPanelLayout(NORMAL);
    const band = CLEAR_CONTENT_BAND;
    expect(l.titleY).toBeGreaterThan(l.starsY);
    expect(l.starsY).toBeGreaterThan(l.timeY);
    expect(l.timeY).toBeGreaterThan(l.rewardY);
    expect(l.rewardY).toBeGreaterThan(l.hintY);
    // 达到 3★ 时核心评价行（scoreY === timeY）显示得分与右侧「新纪录」印章，均在内容带内。
    expect(l.scoreY).toBe(l.timeY);
    expect(l.scoreY).toBeGreaterThan(l.content.yMin);
    expect(l.newBestBadge.xMin).toBeGreaterThanOrEqual(l.content.xMin);
    expect(l.newBestBadge.xMax).toBeLessThanOrEqual(l.content.xMax);
    expect(l.newBestBadge.yMin).toBeGreaterThan(l.content.yMin);
    expect(l.newBestBadge.yMax).toBeLessThanOrEqual(l.content.yMax);
    expect((l.newBestBadge.yMin + l.newBestBadge.yMax) / 2).toBe(l.scoreY);
    // spec §3.2-4：提示行居内容带底段（top−232），仍高于模版底钮行上沿（y-up）。
    expect(l.hintY).toBeGreaterThan(l.buttons[0]!.rect.yMax);

    const inside = (y: number): boolean => y > l.content.yMin && y < l.content.yMax;
    for (const y of [l.starsY, l.timeY, l.rewardY, l.hintY]) expect(inside(y), `y=${y}`).toBe(true);
    const dlg = computeDialogLayout('medium', 3, false);
    expect(l.content.xMax - l.content.xMin).toBe(dlg.content.w);
    expect(l.content.yMax - l.content.yMin).toBe(dlg.content.h);
    // 星（76 直径档，位图纵横 99/96，含中星 archLift + archScale）整颗在内容带内不顶边框。
    expect(l.starsY + (band.starSize * (99 / 96)) / 2).toBeLessThan(l.content.yMax);
    expect(l.starsY + band.archLift + (band.starSize * band.archScale * (99 / 96)) / 2).toBeLessThan(l.content.yMax);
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
    // 未达 3★：以「用时41秒」为主（不含 mm:ss 与浮点尾数）；已达 3★：以「得分 ...」为主。
    const cmds = render(h, { clearStars: 2, clearStarsShown: 2, clearElapsed: 41 });
    const time = cmds.find((c) => c.kind === 'text' && c.text.startsWith('用时')) as
      | Extract<DrawCommand, { kind: 'text' }>
      | undefined;
    expect(time?.text).toBe('用时41秒');
    expect(time!.text).not.toContain(':');
    expect(time!.text).not.toContain('.');
    const cmds3 = render(h, { clearStars: 3, clearStarsShown: 3, clearScore: 14949, clearPanelAgeMs: CLEAR_ROLL_MS });
    expect(cmds3.some((c) => c.kind === 'text' && c.text === '得分 14,949')).toBe(true);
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

  it('`[WXG-T-946]` 大字号（E2）放大辅助行：提示 24→30，数字 / 标题不缩放', () => {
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
    expect(hint?.font).toContain('30px');
    const time = cmds.find((c) => c.kind === 'text' && c.text.startsWith('用时')) as
      | Extract<DrawCommand, { kind: 'text' }>
      | undefined;
    expect(time?.font).not.toContain('30px');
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
    const cmds = render(h, { clearCoins: 45, clearScore: 1234, clearPanelAgeMs: CLEAR_ROLL_MS });

    const texts = cmds.filter((c) => c.kind === 'text').map((c) => String((c as { text?: string }).text ?? ''));
    expect(texts).toContain('过关');
    expect(texts.some((t) => t.startsWith('得分'))).toBe(true);
    expect(texts).toContain('+45 豆');
    for (const banned of ['品质分', '剩余', '动作', '好友', '这关榜', '3★ 用时', '难度×']) {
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

  it('assembles the settle data the panel shows (新版 C7 关卡工坊分 + stars + 新纪录)', () => {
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
    // `[WXG-T-1291 · spec §3.2]` 普通关切新版 C7「关卡工坊分」（默认测试关 id=90 为章末 Boss
    // ⇒ 难度系数 ×2.2；`[WXG-T-1317]` 逐颗计数门槛 15/32/55/85 下 30 颗连归落珠分 3800
    // （前 14 颗 tier0 + 后 16 颗 tier1） + 速度奖 1500 + 满星 1000 + 零道具 500 + 未扩 300 = 7100
    // × 2.2 = 15620）；旧 normalSettleScore(4200) 退为兼容腿。
    expect(h.game.lastSettleScore).toBe(15620);
    expect(h.game.lastSettleScore).not.toBe(4200);
    expect(h.game.snapshot.clearStars).toBe(3);
    expect(h.game.snapshot.clearScore).toBe(15620);
    expect(h.game.snapshot.clearIsNewBest).toBe(true);
    expect(h.game.snapshot.clearDifficultyMul).toBeCloseTo(2.2, 6);
    expect(h.game.snapshot.clearLastLevel).toBe(true);
  });
});

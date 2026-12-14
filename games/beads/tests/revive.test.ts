/**
 * Ordinary-mode fail-page revive (systems-index §3.11 / WXG-T-058).
 *
 * The Mock never calls `wx.createRewardedVideoAd`. Tests settle it explicitly.
 */

import { describe, it, expect } from 'vitest';
import {
  MockRewardedAdProvider,
  NoopRewardedAdProvider,
  RenderModelBuilder,
  type DrawCommand,
} from '@wxgame/framework';
import {
  BOSS_COLOR_CLEAR_BONUS_SEC,
  CAPSULE_AVOID,
  COLOR_CLEAR_BONUS_SEC_MAX,
  DESIGN_H,
  DESIGN_W,
  REVIVE_BONUS_MAX_SEC,
  REVIVE_BONUS_MIN_SEC,
  REVIVE_BONUS_RATIO,
  REVIVE_BONUS_SEC,
  REVIVE_MAX_PER_LEVEL,
  TIMEOUT_GEO,
  TOUCH_MIN,
  computeClearStars,
  reviveBonusFor,
} from '../src/config/tuning.js';
import { DIALOG_BUTTON_ROW } from '../src/config/tuning/dialog.js';
import {
  failPanelHint,
  failPanelLabel,
  failPanelLayout,
  hitFailPanel,
  type FailPanelAction,
} from '../src/systems/fail-panel.js';
import { rectsOverlap } from '../src/systems/pause-panel.js';
import { sprintSettleLayout } from '../src/systems/sprint-settle.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import {
  createBeadsHarness,
  placeColor,
  simpleTestLevel,
  type Harness,
} from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';

function mockAd(harness: Harness): MockRewardedAdProvider {
  return harness.services.rewardedAd as MockRewardedAdProvider;
}

function tapFail(game: BeadsGame, id: FailPanelAction, reviveAvailable: boolean): boolean {
  // `[WXG-T-1270]` 命中面 = 游戏实时 calm 门（连败 ≥2 ⇒ calmOnly 布局，retry 落 medium 底行）；
  // 助手必须与 `hitFailPanel` 同档同源，否则「按 short 布局取点、按 medium 布局命中」必脱靶。
  const button = failPanelLayout(reviveAvailable, game.calmOfferAvailable).buttons.find((b) => b.id === id);
  if (!button) throw new Error(`fail-panel: no button "${id}"`);
  return game.tapDesign(
    (button.rect.xMin + button.rect.xMax) / 2,
    (button.rect.yMin + button.rect.yMax) / 2,
  );
}

function expire(harness: Harness): void {
  while (harness.game.phase === 'playing') harness.advance(0.5);
  expect(harness.game.phase).toBe('game-over');
}

function filledCount(game: BeadsGame): number {
  let n = 0;
  for (let row = 0; row < game.grid.rows; row++) {
    for (let col = 0; col < game.grid.cols; col++) {
      if (game.grid.cell(row, col)?.state === 'filled') n++;
    }
  }
  return n;
}

function traySignature(game: BeadsGame): string {
  const parts: string[] = [];
  for (let i = 0; i < game.tray.capacity; i++) {
    const slot = game.tray.slot(i)!;
    parts.push(slot.state === 'free' ? '-' : String(slot.colorIdx));
  }
  return parts.join(',');
}

function fillBoard(game: BeadsGame): void {
  for (let row = 0; row < game.grid.rows; row++) {
    for (let col = 0; col < game.grid.cols; col++) {
      if (!game.grid.isFillable(row, col)) continue;
      placeColor(game, game.grid.requiredColor(row, col), row, col);
    }
  }
}

function render(harness: Harness): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, harness.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

describe('fail-panel layout (ux-spec §3.5)', () => {
  it('keeps 稿面双钮（续时 426×154 / 重试 417×137）inside the plate and clear of the capsule', () => {
    for (const available of [true, false]) {
      const layout = failPanelLayout(available);
      expect(rectsOverlap(layout.panel, CAPSULE_AVOID)).toBe(false);
      expect(layout.buttons.some((b) => b.id === 'revive')).toBe(available);
      for (const button of layout.buttons) {
        // 续时特化大钮走 `TIMEOUT_GEO.continueBtn`；底部双钮（重试本关 / 回主菜单）走模版双钮行（216×88 热区）。
        const expectedW = button.id === 'revive' ? TIMEOUT_GEO.continueBtn.w : DIALOG_BUTTON_ROW.two.w;
        const expectedH = button.id === 'revive' ? TIMEOUT_GEO.continueBtn.h : DIALOG_BUTTON_ROW.hitMinH;
        expect(button.rect.xMax - button.rect.xMin).toBe(expectedW);
        expect(button.rect.yMax - button.rect.yMin).toBe(expectedH);
        expect(button.rect.yMax - button.rect.yMin).toBeGreaterThanOrEqual(TOUCH_MIN);
        expect(button.rect.xMin).toBeGreaterThanOrEqual(layout.panel.xMin);
        expect(button.rect.xMax).toBeLessThanOrEqual(layout.panel.xMax);
        expect(button.rect.yMin).toBeGreaterThanOrEqual(layout.panel.yMin);
        expect(button.rect.yMax).toBeLessThanOrEqual(layout.panel.yMax);
        expect(rectsOverlap(button.rect, CAPSULE_AVOID)).toBe(false);
      }
    }
    // 秒数真源在**副行**（稿 `233:40`），主行只「继续本关」；文案禁「看视频」（X-07）。
    expect(failPanelLabel('revive')).toBe('继续本关');
    expect(failPanelHint()).toContain(String(REVIVE_BONUS_SEC));
    expect(failPanelHint()).not.toMatch(/看视频/);
    expect(REVIVE_MAX_PER_LEVEL).toBe(1);
  });
});

describe('revive entry gated on ad availability (WXG-T-470 · X-07 选 B)', () => {
  it('rewardedAdAvailable=false ⇒ 快照复活钮隐藏、revive 位不再命中（无广告位不出假入口）', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.no-ad-unit',
    });
    (harness.services as { rewardedAdAvailable?: boolean }).rewardedAdAvailable = false;
    expire(harness);
    expect(harness.game.phase).toBe('game-over');
    expect(harness.game.snapshot.reviveAvailable).toBe(false);
    // 同一点位在「有广告位」布局里是 revive 钮；判 false（无广告位）后不得命中 revive
    const reviveRect = failPanelLayout(true).buttons.find((b) => b.id === 'revive')!.rect;
    const hit = hitFailPanel(
      (reviveRect.xMin + reviveRect.xMax) / 2,
      (reviveRect.yMin + reviveRect.yMax) / 2,
      false,
    );
    expect(hit).not.toBe('revive');
  });
});

describe('ordinary fail-page revive', () => {
  it('complete adds 60s, keeps grid/tray, returns to PLAYING; GAME_OVER does not tick', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.complete',
    });
    placeColor(harness.game, 1, 0, 0);
    harness.game.giveTrayBead(2);
    expire(harness);
    expect(harness.game.remaining).toBe(0);
    expect(harness.count('level:failed')).toBe(1);
    const filled = filledCount(harness.game);
    const tray = traySignature(harness.game);
    expect(filled).toBeGreaterThan(0);

    const spawnedAtFail = harness.count('tray:spawned');
    const ticksAtFail = harness.count('timer:tick');
    harness.advance(8);
    expect(harness.game.phase).toBe('game-over');
    expect(harness.game.remaining).toBe(0);
    expect(harness.count('tray:spawned')).toBe(spawnedAtFail);
    expect(harness.count('timer:tick')).toBe(ticksAtFail);

    expect(tapFail(harness.game, 'revive', true)).toBe(true);
    expect(harness.game.watchingAd).toBe(true);
    expect(harness.game.phase).toBe('game-over');
    expect(mockAd(harness).placement).toBe('fail-continue');

    mockAd(harness).settle('complete');
    const expectedBonus = reviveBonusFor(harness.game.snapshot.timeTotal);
    expect(harness.game.phase).toBe('playing');
    expect(harness.game.remaining).toBe(expectedBonus);
    expect(harness.game.reviveBonusSec).toBe(expectedBonus);
    expect(harness.game.revived).toBe(true);
    expect(filledCount(harness.game)).toBe(filled);
    expect(traySignature(harness.game)).toBe(tray);
    expect(harness.game.snapshot.reviveAvailable).toBe(false);
  });

  it('skip and error stay GAME_OVER with zero extra time', () => {
    const skip = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.skip',
    });
    expire(skip);
    tapFail(skip.game, 'revive', true);
    mockAd(skip).settle('skip');
    expect(skip.game.phase).toBe('game-over');
    expect(skip.game.remaining).toBe(0);
    expect(skip.game.revived).toBe(false);
    expect(skip.game.watchingAd).toBe(false);

    expect(tapFail(skip.game, 'revive', true)).toBe(true);
    mockAd(skip).settle('error');
    expect(skip.game.phase).toBe('game-over');
    expect(skip.game.remaining).toBe(0);
    expect(skip.game.revived).toBe(false);
    expect(skip.game.watchingAd).toBe(false);
  });

  it('a second successful revive is refused; retry resets bookkeeping', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.cap',
    });
    expire(harness);
    tapFail(harness.game, 'revive', true);
    mockAd(harness).settle('complete');
    expect(harness.game.revived).toBe(true);

    while (harness.game.phase === 'playing') harness.advance(0.5);
    expect(harness.game.phase).toBe('game-over');
    expect(harness.game.snapshot.reviveAvailable).toBe(false);
    expect(harness.game.requestRevive()).toBe(false);
    expect(failPanelLayout(false).buttons.some((b) => b.id === 'revive')).toBe(false);

    tapFail(harness.game, 'retry', false);
    expect(harness.game.phase).toBe('playing');
    expect(harness.game.revived).toBe(false);
    expect(harness.game.reviveBonusSec).toBe(0);
    expect(harness.game.remaining).toBe(300);
  });

  it('a tap outside the fail buttons does not retry; gear stays ignored', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.scrim',
    });
    expire(harness);
    expect(harness.game.tapDesign(20, 20)).toBe(false);
    expect(harness.game.phase).toBe('game-over');
    expect(harness.game.tapDesign(60, 1274)).toBe(false);
    expect(harness.game.phase).toBe('game-over');
  });

  it('Noop show never adds time and leaves a 即将开放 hint', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.noop',
      rewardedAd: new NoopRewardedAdProvider(),
    });
    expire(harness);
    expect(harness.game.requestRevive()).toBe(false);
    expect(harness.game.phase).toBe('game-over');
    expect(harness.game.remaining).toBe(0);
    expect(harness.game.revived).toBe(false);
    expect(harness.game.snapshot.failHint).toBe('即将开放');
  });

  it('sprint GAME_OVER has no revive and answers the settle panel buttons only', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      sprintTime: 90,
      saveKey: 'wxgame.beads.test.revive.sprint',
    });
    harness.game.startSprint();
    while (harness.game.phase === 'playing') harness.advance(1);
    expect(harness.game.phase).toBe('game-over');
    expect(harness.game.requestRevive()).toBe(false); // 冲刺无续时（§3.5）

    // WXG-T-067 起的契约：面板外**零响应**（此前任意点击都重开本局 ✗，与 §2.3/§3.5 冲突）。
    expect(harness.game.tapDesign(20, 20)).toBe(false);
    expect(harness.game.phase).toBe('game-over');

    const again = sprintSettleLayout().buttons.find((b) => b.id === 'again')!.rect;
    expect(
      harness.game.tapDesign((again.xMin + again.xMax) / 2, (again.yMin + again.yMax) / 2),
    ).toBe(true);
    expect(harness.game.phase).toBe('playing');
    expect(harness.game.mode).toBe('sprint');
  });

  it('a revived clear keeps its tier star (§3.7 v1.78：续时保底 = 进场档位星，不再按用时判星)', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.stars',
    });
    expire(harness);
    tapFail(harness.game, 'revive', true);
    mockAd(harness).settle('complete');
    expect(harness.game.expandTray()).toBe(true);
    fillBoard(harness.game);
    expect(harness.game.phase).toBe('level-clear');
    const payload = harness.last<{ remaining: number; ratio: number; stars: number }>('level:cleared')!;
    // 旧断言（v1.50）：星级 = 本局档位。**v1.78 订正（K-053 换形不换判据源）**：未续时改按用时判星，
    // 续时则保底 = 档位星。本局 1★ 档续时 ⇒ 期望值仍 1★，但语义已换 = **保底腿**在接线层生效
    // （调用点传 `game.revived`）；用时侧采样臂在 tuning.test / stars-tier.test。
    expect(payload.stars).toBe(1);
    expect(payload.ratio).toBeGreaterThan(0);
    expect(payload.remaining).toBeGreaterThan(0);
    expect(harness.game.lastStars).toBe(1);
  });

  it('draws the fail overlay copy instead of the generic banner', () => {
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 'wxgame.beads.test.revive.view',
    });
    expire(harness);
    const texts = render(harness)
      .filter((cmd): cmd is Extract<DrawCommand, { kind: 'text' }> => cmd.kind === 'text')
      .map((cmd) => cmd.text);
    expect(texts).toContain('时间到');
    expect(texts).toContain('继续本关');
    const expectedHint = `${reviveBonusFor(harness.game.snapshot.timeTotal)}秒`;
    expect(texts.some((t) => t.includes(expectedHint))).toBe(true);
    expect(texts).toContain('重试本关');
  });
});

describe('P2 · T8 体量缩放续时与 Boss 关清色奖秒', () => {
  it('reviveBonusFor 按本关总时长 0.35 倍缩放并受 [60, 300] 钳制，非法值兜底 180', () => {
    expect(REVIVE_BONUS_MIN_SEC).toBe(60);
    expect(REVIVE_BONUS_RATIO).toBe(0.35);
    expect(REVIVE_BONUS_MAX_SEC).toBe(300);
    expect(reviveBonusFor(70)).toBe(60);
    expect(reviveBonusFor(300)).toBe(105);
    expect(reviveBonusFor(745)).toBe(261);
    expect(reviveBonusFor(1500)).toBe(300);
    expect(reviveBonusFor(0)).toBe(REVIVE_BONUS_SEC);
    expect(reviveBonusFor(Number.NaN)).toBe(REVIVE_BONUS_SEC);
  });

  it('Boss 关（id=9）单色首次全部归位且未通关 ⇒ 加 +8s 并广播 timer:bonus；普通关走公式腿（v2.21）', () => {
    const pattern = ['123412', '234234', '342342', '423423', '234234'];
    const bossLevel = simpleTestLevel({
      id: 9,
      time: 300,
      pattern,
    });
    const boss = createBeadsHarness({
      noAssemble: true,
      levels: [bossLevel],
      saveKey: 'wxgame.beads.test.boss-color-clear',
    });
    boss.advance(20);
    const before = boss.game.remaining;
    placeColor(boss.game, 1, 0, 0);
    expect(boss.count('timer:bonus')).toBe(0); // 仅归位半数，未齐
    placeColor(boss.game, 1, 0, 4);
    expect(boss.count('timer:bonus')).toBe(1);
    const ev = boss.last<{ seconds: number; reason: string; colorIdx: number }>('timer:bonus')!;
    expect(ev.seconds).toBe(BOSS_COLOR_CLEAR_BONUS_SEC);
    expect(ev.reason).toBe('color-clear');
    expect(ev.colorIdx).toBe(1);
    expect(boss.game.remaining).toBeCloseTo(before + BOSS_COLOR_CLEAR_BONUS_SEC, 1);

    // 同一颜色不再重复奖秒；未全部通关前填满 2/3 仍各发一次，最后第 4 色直接触发过关不再加时
    for (let r = 0; r < pattern.length; r++) {
      for (let c = 0; c < pattern[r]!.length; c++) {
        const ch = pattern[r]![c]!;
        if (ch === '2') placeColor(boss.game, 2, r, c);
      }
    }
    expect(boss.count('timer:bonus')).toBe(2);
    for (let r = 0; r < pattern.length; r++) {
      for (let c = 0; c < pattern[r]!.length; c++) {
        const ch = pattern[r]![c]!;
        if (ch === '3') placeColor(boss.game, 3, r, c);
      }
    }
    expect(boss.count('timer:bonus')).toBe(3);
    for (let r = 0; r < pattern.length; r++) {
      for (let c = 0; c < pattern[r]!.length; c++) {
        const ch = pattern[r]![c]!;
        if (ch === '4') placeColor(boss.game, 4, r, c);
      }
    }
    expect(boss.game.phase).toBe('level-clear');
    expect(boss.count('timer:bonus')).toBe(3);

    // 普通非 Boss 关（id=1）v2.21 改走公式腿（WXG-T-1229）：T₁ = 300 ⇒ round(300×0.03)=9
    // 钳至上限 6s（⛔ 不再是 Boss 的恒值 8，也非旧 v2.20 的零发奖）
    const normal = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 1, time: 300, pattern })],
      saveKey: 'wxgame.beads.test.normal-no-color-bonus',
    });
    normal.advance(20);
    const normBefore = normal.game.remaining;
    placeColor(normal.game, 1, 0, 0);
    placeColor(normal.game, 1, 0, 4);
    expect(normal.count('timer:bonus')).toBe(1);
    const normEv = normal.last<{ seconds: number; reason: string }>('timer:bonus')!;
    expect(normEv.seconds).toBe(COLOR_CLEAR_BONUS_SEC_MAX);
    expect(normEv.reason).toBe('color-clear');
    expect(normal.game.remaining).toBeCloseTo(normBefore + COLOR_CLEAR_BONUS_SEC_MAX, 1);
  });
});

describe('computeClearStars (§3.7 v1.78 续时保底腿)', () => {
  it('用过广告 ⇒ stars = 进场档位星，⛔ 不按用时跳档（R4）', () => {
    // 订正声明（K-053）：旧 v1.50「选档即定星」三臂已换形为用时判星（主采样族见
    // tuning.test.ts）；本块只留**续时保底**主题臂。
    // 未续时：用时 100s ≤ 3★ 线 210 ⇒ 3★（即使只进了 2★ 档）
    expect(computeClearStars(200, 300, 300, 2)).toEqual({ ratio: 200 / 300, stars: 3 });
    // 续时：同盘保底回档位星 2★；1★ 档续时快完也不跳 ⇒ 1★
    expect(computeClearStars(200, 300, 300, 2, true).stars).toBe(2);
    expect(computeClearStars(290, 300, 300, 1, true).stars).toBe(1);
  });
});

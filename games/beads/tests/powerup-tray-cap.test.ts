/**
 * WXG-T-1518 · GDD §3.6 v2.40 扫豆刷纯底槽分阶上限（24/36/48 槽）+ 三主动道具统一 100 豆
 * + 全三件统一预览确认交互专项单测。
 */
import { describe, expect, it } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  createRng,
  type EventMap,
  type GameServices,
  type RewardedAdProvider,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  ALL_POWERUP_BUY_PRICES,
  POWERUP_BUY_PRICE_TRAY,
  POWERUP_WEEKLY_BUDGET_COINS,
  TRAY_RESTORE_BONUS_COUNTS,
  TRAY_RESTORE_SLOT_CAPS,
} from '../src/config/tuning/gameplay-powerups.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { powerupCardRects, trayConfirmCapsuleRect } from '../src/config/tuning/powerup-layout.js';
import { BeadsGame, type BeadsGameOptions } from '../src/game/beads-game.js';
import { selectTraySweepSlots } from '../src/systems/powerup-color-sieve.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { simpleTestLevel } from './helpers.js';

function makeBigLevel() {
  const rowA = '111111222222';
  const rowB = '333333111111';
  const pattern = [rowA, rowB, rowA, rowB, rowA, rowB, rowA, rowB]; // 8×12 = 96 格
  return simpleTestLevel({ rows: 8, cols: 12, pattern, time: 600 });
}

function setupRig(saveKey: string, extra: Partial<BeadsGameOptions> = {}) {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  let onRewardedCb: (() => void) | null = null;
  const baseAd = platform.createRewardedAdProvider();
  const rewardedAd: RewardedAdProvider = {
    isReady: () => true,
    load: (p) => baseAd.load(p),
    show: () => baseAd.show(),
    destroy: () => baseAd.destroy(),
    onRewarded: (cb) => { onRewardedCb = cb; return baseAd.onRewarded(cb); },
    onClose: (cb) => baseAd.onClose(cb),
    onError: (cb) => baseAd.onError(cb),
  };
  const services: GameServices = {
    events: new EventBus<EventMap>(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage: platform.createStorage(),
    rng: createRng(`${saveKey}-rng`),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd,
  };
  const game = new BeadsGame({
    levels: [makeBigLevel()],
    noBootAssembly: true,
    armClockOnStart: true,
    hourglassSlotEnabled: true,
    powerupAimingEnabled: true,
    onConsumePowerupInventory: () => true,
    saveKey,
    ...extra,
  });
  game.init(services);
  const g = game.grid;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cell(r, c);
      if (cell && !cell.void && cell.state === 'empty') g.fill(r, c, g.requiredColor(r, c));
    }
  }
  const priv = game as unknown as {
    _play: { _tray: { capacity: number; holdingCount: number; expand(): boolean; insertGrouped(c: number): number } };
  };
  return {
    game,
    tray: priv._play._tray,
    triggerAd: () => { if (onRewardedCb) onRewardedCb(); },
  };
}

function seedFull48Tray(game: BeadsGame, tray: { expand(): boolean; insertGrouped(c: number): number }) {
  tray.expand();
  tray.expand(); // 12 → 24 → 48
  const g = game.grid;
  // 清空前 4 行（48 格）把全部 48 颗豆放进托盘
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 12; c++) {
      const req = g.requiredColor(r, c);
      g.clearCell(r, c);
      tray.insertGrouped(req);
    }
  }
  // 留一对错位防整盘过关
  g.setBead(4, 0, 2);
  g.setBead(4, 6, 1);
}

function renderTexts(game: BeadsGame): string[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  buildBeadsFrame(b, game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return b.end().commands.filter((c) => c.kind === 'text').map((c) => c.text);
}

describe('WXG-T-1518 · GDD §3.6 v2.40 冻结常量', () => {
  it('三件主动道具统一 100 豆、沙漏 90 豆、周预算 300、扫豆刷底槽上限 24/36/48 且无尾扫', () => {
    expect(POWERUP_BUY_PRICE_TRAY).toBe(100);
    expect(ALL_POWERUP_BUY_PRICES).toEqual({
      windowRestore: 100,
      randomRestore: 100,
      trayRestore: 100,
      hourglass: 90,
    });
    expect(POWERUP_WEEKLY_BUDGET_COINS).toBe(300);
    expect(TRAY_RESTORE_SLOT_CAPS).toEqual({ 1: 24, 2: 36, 3: 48 });
    expect(TRAY_RESTORE_BONUS_COUNTS).toEqual({ 1: 0, 2: 0, 3: 0 });
  });
});

describe('WXG-T-1518 · 48 槽分阶清理上限（24 / 36 / 48）与无盘面尾扫', () => {
  it('Lv1 清 24 槽剩 24 槽；Lv2 清 36 槽剩 12 槽；Lv3 全清 48 槽；均不动盘面错位对', () => {
    for (const [lv, expectedCleared, expectedLeft] of [
      [1, 24, 24],
      [2, 36, 12],
      [3, 48, 0],
    ] as const) {
      const r = setupRig(`wxgame.beads.test.tray-cap-lv${lv}`);
      r.game.setPowerupLevels({ trayRestore: lv });
      seedFull48Tray(r.game, r.tray);
      expect(r.tray.holdingCount).toBe(48);

      const sel = selectTraySweepSlots(r.game.grid, r.tray as never, TRAY_RESTORE_SLOT_CAPS[lv]);
      expect(sel.slots).toHaveLength(expectedCleared);
      expect(sel.holdingTotal).toBe(48);

      const ok = r.game.usePowerupAnchored('trayRestore', 0, 0, -1);
      expect(ok).toBe(true);
      expect(r.tray.holdingCount).toBe(expectedLeft);
      // 取消盘面尾扫：第 4 行的错位对必须原封不动
      expect(r.game.grid.isMisplaced(4, 0)).toBe(true);
      expect(r.game.grid.isMisplaced(4, 6)).toBe(true);
      if (expectedLeft > 0) {
        expect(r.game.snapshot.powerupPlaqueText).toContain(`${expectedCleared}/48`);
      } else {
        expect(r.game.snapshot.powerupPlaqueText).toContain('扫清 48 槽');
      }
    }
  });
});

describe('WXG-T-1518 · 统一预览确认交互（库存 / 购买 / 看广告）与弹窗提示', () => {
  it('有库存点扫豆刷卡 → 进预览确认，点托盘/棋盘不误触，点独立确认胶囊才执行', () => {
    const r = setupRig('wxgame.beads.test.tray-aim-inv');
    seedFull48Tray(r.game, r.tray);
    const brush = powerupCardRects(true)[2]!;
    expect(r.game.tapDesign(brush.x + brush.w / 2, brush.bottom + brush.h / 2)).toBe(true);
    expect(r.game.snapshot.aimingPowerup).toBe('trayRestore');
    expect(r.game.snapshot.aimingCount).toBe(24);
    expect(r.game.snapshot.aimingTrayHolding).toBe(48);
    expect(r.game.snapshot.aimingTrayCap).toBe(24);

    // 点托盘区域不误触、不取消
    r.game.tapDesign(375, 290);
    expect(r.game.snapshot.aimingPowerup).toBe('trayRestore');
    expect(r.tray.holdingCount).toBe(48);

    // 确认胶囊文案可见
    const texts = renderTexts(r.game);
    expect(texts.some((t) => t.includes('扫回 24/48 槽'))).toBe(true);

    // 点托盘上方独立确认胶囊才执行
    const cap = trayConfirmCapsuleRect(4, r.game.snapshot.hudDy);
    r.game.tapDesign(cap.x + cap.w / 2, cap.bottom + cap.h / 2);
    expect(r.game.snapshot.aimingPowerup).toBe('');
    expect(r.tray.holdingCount).toBe(24);
  });

  it('0 库存点扫豆刷 → 购买确认弹窗明确提示最多清 24 槽(当前 48 颗) → 看广告后进预览确认不直接执行', () => {
    const r = setupRig('wxgame.beads.test.tray-aim-ad', {
      onConsumePowerupInventory: () => false,
      getPowerupInventory: () => ({ windowRestore: 0, randomRestore: 0, trayRestore: 0, hourglass: 0 }),
      onPowerupPurchase: () => true,
    });
    seedFull48Tray(r.game, r.tray);
    const brush = powerupCardRects(true)[2]!;
    r.game.tapDesign(brush.x + brush.w / 2, brush.bottom + brush.h / 2);
    expect(r.game.snapshot.buyConfirmType).toBe('trayRestore');
    expect(r.game.snapshot.buyConfirmPrice).toBe(100);

    r.game.update(0.35); // 等待弹窗打开动画稳定
    const texts = renderTexts(r.game);
    expect(texts.some((t) => t.includes('扫豆刷 Lv1') && t.includes('最多清 24 槽') && t.includes('48'))).toBe(true);

    // 看广告发奖 → 先进入预览确认，不立刻清空托盘
    expect(r.game.watchPowerupAd()).toBe(true);
    r.triggerAd();
    expect(r.game.snapshot.aimingPowerup).toBe('trayRestore');
    expect(r.tray.holdingCount).toBe(48);

    // 取消后预授权保留
    (r.game as unknown as { _powerupCoord: { cancelAiming(): void } })._powerupCoord.cancelAiming();
    expect(r.tray.holdingCount).toBe(48);
  });
});

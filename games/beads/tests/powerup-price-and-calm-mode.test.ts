/**
 * WXG-T-1270 专项单测（spec `production/specs/beads-phase2-powerup-price-and-calm-mode/spec.md` §6 场景 1–5）。
 *
 * - 场景 1：道具价格梯度 150/80/60 全链（单价 / 弹窗读数 / 扣款 / 149-80-59 边界）——
 *   扣款腿 rig 逐字仿真 shell（`MetaState.spendCoins`），参照 `powerup-buy-confirm.test.ts`。
 * - 场景 2：连败 1 次不触发、连败 2 次失败面板出「从容一局」钮（零重叠 + 热区 ≥ `TOUCH_MIN`）、
 *   真输入链 `tapDesign` 命中开启从容局（K-038：与命中面同源取点）。
 * - 场景 3：从容局极快通关硬封顶 1★、发豆按 1★ 档（`onClearCoins` 捕获）、结算文案换
 *   「从容一局 · 封顶1★」、连败计数清零。
 * - 场景 4：`calmSecondsFor` 1200 钳制 + `L00206` 569→683 不截断；sprint/daily/zen 隔离、
 *   跨关清零、未达阈值 `retryLevel(true)` 静默退回普通局。
 * - 场景 5：从容局崩溃快照恢复保留封顶；老 v1 快照缺 `calmMode` / 非布尔值安全降级（不丢档）。
 * - 场景 6（金样零漂移 + 机械门）：由 `tests/ui-golden.test.ts` 与 `check:frozen-values` 等命令承担，不在此重复。
 */

import { describe, expect, it } from 'vitest';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { MockRewardedAdProvider, RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import {
  CALM_MODE_FAIL_STREAK,
  CALM_MODE_STAR_CAP,
  CALM_MODE_TIME_MULTIPLIER,
  DESIGN_H,
  DESIGN_W,
  LEVEL_TIME_MAX,
  POWERUP_BUY_PRICE_RANDOM,
  POWERUP_BUY_PRICE_TRAY,
  POWERUP_BUY_PRICE_WINDOW,
  POWERUP_BUY_PRICES,
  STAMINA_REFILL_PLACEMENT,
  TOUCH_MIN,
  calmSecondsFor,
  computeClearStars,
  powerupBuyPrice,
} from '../src/config/tuning.js';
import {
  FAIL_CALM_BTN_HINT,
  FAIL_CALM_BTN_LABEL,
  failPanelLabel,
  failPanelLayout,
  hitFailPanel,
  type FailPanelAction,
} from '../src/systems/fail-panel.js';
import { pausePanelLayout, rectsOverlap } from '../src/systems/pause-panel.js';
import { buyConfirmLayout } from '../src/systems/buy-confirm-panel.js';
import { MetaState } from '../src/game/meta-state.js';
import { CRASH_KEY, parseCrashSnapshot, type CrashContext } from '../src/game/crash-snapshot.js';
import { computeDialogLayout } from '../src/config/tuning/dialog.js';
import { LEVELS } from '../src/config/levels.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { createTimeoutViewModel, updateTimeoutViewModel } from '../src/view/timeout-view-model.js';
import { drawTimeoutView } from '../src/view/timeout-view.js';
import {
  advancePastClearWave,
  createBeadsHarness,
  placeColor,
  simpleTestLevel,
  type Harness,
} from './helpers.js';

// ─────────────────────────────────────────── 局内助手（参照 revive.test.ts）

function expire(harness: Harness): void {
  let guard = 0;
  while (harness.game.phase === 'playing') {
    harness.advance(0.5);
    if (++guard > 60 * 1300) throw new Error('expire: ran away');
  }
  expect(harness.game.phase).toBe('game-over');
}

/** 真输入链 tap（K-038）：revive / calm 两道门一律取自游戏实时快照 ⇒ 与命中面同档同源取点。 */
function tapFail(game: BeadsGame, id: FailPanelAction): boolean {
  const button = failPanelLayout(game.snapshot.reviveAvailable, game.snapshot.calmOfferAvailable).buttons.find(
    (b) => b.id === id,
  );
  if (!button) throw new Error(`fail-panel: no button "${id}"`);
  return game.tapDesign((button.rect.xMin + button.rect.xMax) / 2, (button.rect.yMin + button.rect.yMax) / 2);
}

function fillBoard(game: BeadsGame): void {
  for (let row = 0; row < game.grid.rows; row++) {
    for (let col = 0; col < game.grid.cols; col++) {
      if (!game.grid.isFillable(row, col)) continue;
      placeColor(game, game.grid.requiredColor(row, col), row, col);
    }
  }
}

/** 当前帧全部文字命令（渲染流断言用）。 */
function frameTexts(game: BeadsGame): string[] {
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  const texts: string[] = [];
  for (const c of builder.end().commands) {
    if (c.kind === 'text') texts.push(c.text);
  }
  return texts;
}

/** 失败面板渲染流（参照 timeout-view.test.ts 的 frame 工厂；T-Fix-02 opening 缩放态断言用）。 */
function timeoutFrame(s: BeadsSnapshot): readonly DrawCommand[] {
  setMenuBitmapResolver(() => false);
  try {
    const vm = createTimeoutViewModel();
    updateTimeoutViewModel(vm, s);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawTimeoutView(b, vm, DEFAULT_PALETTE);
    return b.end().commands;
  } finally {
    setMenuBitmapResolver(undefined);
  }
}

/** 缺图腿下双大钮档唯一 hintBlue 面 = calm 大钮（revive 回退 success、底双钮为模版木面）。 */
function hintBlueRects(cmds: readonly DrawCommand[]) {
  return cmds.filter(
    (c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.hintBlue,
  );
}

/** 指定文案的描边面字（四向垫底无 shadow，面字带 shadow ⇒ 过滤唯一）。 */
function calmFaceText(cmds: readonly DrawCommand[], label: string) {
  return cmds.filter(
    (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && c.text === label && c.shadow !== undefined,
  );
}

/** 暂停面板「继续」钮心（崩溃恢复后走真链回 playing，参照 in-level-snapshot.test.ts）。 */
function tapResume(game: BeadsGame): void {
  const button = pausePanelLayout('normal').buttons.find((b) => b.id === 'resume')!;
  game.tapDesign((button.rect.xMin + button.rect.xMax) / 2, (button.rect.yMin + button.rect.yMax) / 2);
}

/** 连败 2 次并经真输入链开启从容局（场景 2 主路径复用腿）。 */
function enterCalm(harness: Harness): void {
  expire(harness); // 连败 1
  expect(harness.game.calmOfferAvailable).toBe(false);
  expect(tapFail(harness.game, 'retry'), '普通重开').toBe(true);
  expire(harness); // 连败 2（同关）
  expect(harness.game.calmOfferAvailable).toBe(true);
  expect(tapFail(harness.game, 'calm-retry'), '从容一局重开').toBe(true);
  expect(harness.game.calmMode).toBe(true);
}

// ─────────────────────────────────────────── 购买扣款 rig（参照 powerup-buy-confirm.test.ts）

interface BuyRig {
  readonly harness: Harness;
  readonly meta: MetaState;
  readonly game: BeadsGame;
}

/** 扣款腿 = shell 的 `spendCoins` 逐字仿真；余额读数腿同款注入。 */
function buyRig(saveKey: string, coins: number): BuyRig {
  const storage = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
  const meta = new MetaState({ storage, clock: () => 1_700_000_000_000, metaKey: `${saveKey}.meta` });
  if (coins > 0) meta.addCoins(coins);
  const harness = createBeadsHarness({
    saveKey,
    noAssemble: true,
    levels: [simpleTestLevel()],
    onPowerupPurchase: (type) => meta.spendCoins(powerupBuyPrice(type)),
    getPowerupBalance: () => meta.coins,
  });
  buildMisplaced(harness, 8);
  return { harness, meta, game: harness.game };
}

/** 受控错位局面：全部可填格按需求色就位后做指定次数**不同色两两对调**（逐字照搬既有 rig）。 */
function buildMisplaced(h: Harness, swaps: number): void {
  const grid = h.game.grid;
  const flat: { row: number; col: number }[] = [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') flat.push({ row: r, col: c });
    }
  }
  for (const { row, col } of flat) grid.fill(row, col, grid.requiredColor(row, col));
  const used = new Set<number>();
  let done = 0;
  for (let a = 0; a < flat.length && done < swaps; a++) {
    if (used.has(a)) continue;
    for (let b = a + 1; b < flat.length && done < swaps; b++) {
      if (used.has(b)) continue;
      if (grid.requiredColor(flat[a]!.row, flat[a]!.col) === grid.requiredColor(flat[b]!.row, flat[b]!.col)) continue;
      const ba = grid.cell(flat[a]!.row, flat[a]!.col)!.beadColorIdx;
      const bb = grid.cell(flat[b]!.row, flat[b]!.col)!.beadColorIdx;
      grid.setBead(flat[a]!.row, flat[a]!.col, bb);
      grid.setBead(flat[b]!.row, flat[b]!.col, ba);
      used.add(a);
      used.add(b);
      done += 1;
      break;
    }
  }
}

/** 购买确认弹窗「豆子购买」钮心。 */
function buyConfirmCenter(): { x: number; y: number } {
  const r = buyConfirmLayout().buttons.find((b) => b.id === 'buy-confirm')!.rect;
  return { x: (r.xMin + r.xMax) / 2, y: (r.yMin + r.yMax) / 2 };
}

/**
 * 扫豆刷（`trayRestore`）供料：真源语义 = 「把**托盘里**的珠子全部归位」⇒ 托盘须先有珠。
 * 构造必须守恒合法（§6 X-2：`#empty ≡ 托盘占用`）——`grid.retrieve`（真取回原语，就位珠拒绝）
 * 取 2 颗错位珠出盘、同色 `giveTrayBead` 入托盘；满盘直接注珠会触发 §8-27(b) 镜漂守卫整次拒绝。
 */
function seedTray(game: BeadsGame): void {
  const grid = game.grid;
  let seeded = 0;
  for (let r = 0; r < grid.rows && seeded < 2; r++) {
    for (let c = 0; c < grid.cols && seeded < 2; c++) {
      const color = grid.retrieve(r, c);
      if (color > 0) {
        expect(game.giveTrayBead(color), `托盘供料色 ${color}`).toBeGreaterThanOrEqual(0);
        seeded += 1;
      }
    }
  }
  expect(seeded, '夹具须有错位珠可供料').toBe(2);
}

/** 单型购买全链：免费 1 次 → 重铺错位 → 弹窗读数 → 确认扣款。返回扣款后余额。 */
function buyOnce(rig: BuyRig, type: 'windowRestore' | 'randomRestore' | 'trayRestore'): number {
  buildMisplaced(rig.harness, 4);
  if (type === 'trayRestore') seedTray(rig.game);
  expect(rig.game.usePowerup(type), `${type} 免费腿`).toBe(true);
  rig.harness.advance(0.5);
  buildMisplaced(rig.harness, 4);
  if (type === 'trayRestore') seedTray(rig.game);
  expect(rig.game.usePowerup(type), `${type} 免费用尽 ⇒ 弹窗`).toBe(false);
  expect(rig.game.pendingPowerupBuy).toBe(type);
  expect(rig.game.snapshot.buyConfirmPrice, `${type} 弹窗价格读数`).toBe(powerupBuyPrice(type));
  const c = buyConfirmCenter();
  expect(rig.game.tapDesign(c.x, c.y), '点「豆子购买」确认').toBe(true);
  expect(rig.game.pendingPowerupBuy).toBeNull();
  return rig.meta.coins;
}

// ─────────────────────────────────────────── 场景 1

describe('§6-1 道具价格梯度全链扣款与边界（150 / 80 / 60）', () => {
  it('三型单价 = 原子行；冻结查表纯派生', () => {
    expect(POWERUP_BUY_PRICE_WINDOW).toBe(150);
    expect(POWERUP_BUY_PRICE_RANDOM).toBe(80);
    expect(POWERUP_BUY_PRICE_TRAY).toBe(60);
    expect(powerupBuyPrice('windowRestore')).toBe(150);
    expect(powerupBuyPrice('randomRestore')).toBe(80);
    expect(powerupBuyPrice('trayRestore')).toBe(60);
    expect(POWERUP_BUY_PRICES).toEqual({ windowRestore: 150, randomRestore: 80, trayRestore: 60 });
    expect(Object.isFrozen(POWERUP_BUY_PRICES)).toBe(true);
  });

  it('免费用尽后购买：弹窗读数随型切换、扣款一次精确到位', () => {
    const rig = buyRig('test.calm.buy.chain', 1000);
    expect(buyOnce(rig, 'windowRestore'), '熨贴片扣 150').toBe(1000 - POWERUP_BUY_PRICE_WINDOW);
    expect(buyOnce(rig, 'randomRestore'), '抖豆筛扣 80').toBe(1000 - 150 - POWERUP_BUY_PRICE_RANDOM);
    expect(buyOnce(rig, 'trayRestore'), '扫豆刷扣 60').toBe(1000 - 150 - 80 - POWERUP_BUY_PRICE_TRAY);
  });

  it('余额边界：149 拒熨贴片（面板不关） / 80 成抖豆筛 / 59 拒扫豆刷', () => {
    const poor = buyRig('test.calm.buy.149', 149);
    buildMisplaced(poor.harness, 4);
    expect(poor.game.usePowerup('windowRestore'), '先耗免费腿').toBe(true);
    poor.harness.advance(0.5);
    buildMisplaced(poor.harness, 4);
    expect(poor.game.usePowerup('windowRestore')).toBe(false);
    poor.game.tapDesign(buyConfirmCenter().x, buyConfirmCenter().y);
    expect(poor.game.pendingPowerupBuy, '余额不足 ⇒ 面板保持打开').toBe('windowRestore');
    expect(poor.meta.coins, '拒扣：余额不变').toBe(149);

    const mid = buyRig('test.calm.buy.80', 80);
    expect(buyOnce(mid, 'randomRestore'), '80 恰好买得起抖豆筛').toBe(0);

    const broke = buyRig('test.calm.buy.59', 59);
    buildMisplaced(broke.harness, 4);
    seedTray(broke.game);
    expect(broke.game.usePowerup('trayRestore'), '先耗免费腿').toBe(true);
    broke.harness.advance(0.5);
    buildMisplaced(broke.harness, 4);
    seedTray(broke.game);
    expect(broke.game.usePowerup('trayRestore')).toBe(false);
    broke.game.tapDesign(buyConfirmCenter().x, buyConfirmCenter().y);
    expect(broke.game.pendingPowerupBuy).toBe('trayRestore');
    expect(broke.meta.coins, '59 < 60 ⇒ 拒扣').toBe(59);
  });
});

// ─────────────────────────────────────────── 场景 2

describe('§6-2 从容一局触发条件、面板钮与真输入链开启', () => {
  it('连败 1 次：offer false；失败面板布局与单参缓存同一对象（calm=false 路径零漂移）', () => {
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s2.one' });
    expire(harness);
    expect(harness.game.calmOfferAvailable).toBe(false);
    expect(harness.game.snapshot.calmOfferAvailable).toBe(false);
    // `calmOfferAvailable=false` 缺省参与显式 false 命中**同一缓存槽** ⇒ 逐字节全等。
    expect(failPanelLayout(false)).toBe(failPanelLayout(false, false));
    expect(failPanelLayout(false).buttons.map((b) => b.id)).toEqual(['retry', 'menu']);
    expect(hitFailPanelAt(failPanelLayout(false), 'calm-retry')).toBe(false);
  });

  it('连败 2 次：offer true；「从容一局」钮两档布局零重叠、热区 ≥ 88、文案正确', () => {
    expect(CALM_MODE_FAIL_STREAK).toBe(2);
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s2.two' });
    expire(harness);
    tapFail(harness.game, 'retry');
    expire(harness);
    expect(harness.game.calmOfferAvailable).toBe(true);

    // 可复活档（revive + calm 双大钮）：revive 顶 12 + h154、calm h96 间隔 18。
    const both = failPanelLayout(true, true);
    expect(both.buttons.map((b) => b.id)).toEqual(['revive', 'calm-retry', 'retry', 'menu']);
    const calm = both.buttons.find((b) => b.id === 'calm-retry')!;
    const revive = both.buttons.find((b) => b.id === 'revive')!;
    expect(Math.min(calm.rect.xMax - calm.rect.xMin, calm.rect.yMax - calm.rect.yMin), 'calm 热区 ≥ TOUCH_MIN')
      .toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(rectsOverlap(calm.rect, revive.rect), 'calm × revive 零重叠').toBe(false);
    // T-Fix-01（y-up 方位）：revive 在上（yMin 更大）、calm 随其下；两钮严格落于 medium 内容区。
    expect(revive.rect.yMin).toBeGreaterThan(calm.rect.yMax);
    const content = computeDialogLayout('medium', 2, false).content;
    for (const r of [revive.rect, calm.rect]) {
      expect(r.yMin).toBeGreaterThan(content.y);
      expect(r.yMax).toBeLessThan(content.y + content.h);
      expect(r.xMin).toBeGreaterThanOrEqual(content.x);
      expect(r.xMax).toBeLessThanOrEqual(content.x + content.w);
    }
    for (const b of both.buttons) {
      if (b.id !== 'calm-retry' && b.id !== 'revive') {
        expect(rectsOverlap(calm.rect, b.rect), `calm × ${b.id} 零重叠`).toBe(false);
      }
    }
    // 仅从容档（复活已用尽）：calm 复用大钮几何垂直居中，与底双钮零重叠。
    const calmOnly = failPanelLayout(false, true);
    expect(calmOnly.buttons.map((b) => b.id)).toEqual(['calm-retry', 'retry', 'menu']);
    const solo = calmOnly.buttons.find((b) => b.id === 'calm-retry')!;
    expect(Math.min(solo.rect.xMax - solo.rect.xMin, solo.rect.yMax - solo.rect.yMin))
      .toBeGreaterThanOrEqual(TOUCH_MIN);
    for (const b of calmOnly.buttons) {
      if (b.id !== 'calm-retry') expect(rectsOverlap(solo.rect, b.rect), `solo × ${b.id} 零重叠`).toBe(false);
    }
    expect(failPanelLabel('calm-retry')).toBe(FAIL_CALM_BTN_LABEL);
    expect(FAIL_CALM_BTN_LABEL).toBe('从容一局');
    expect(FAIL_CALM_BTN_HINT).toBe('时长+20% · 封顶1★');
  });

  it('真输入链点「从容一局」：扣 1 心进本局、时钟 = calmSecondsFor、关标含从容一局', () => {
    const level = simpleTestLevel();
    let gateCalls = 0;
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [level],
      saveKey: 'test.calm.s2.tap',
      canStartRun: () => {
        gateCalls += 1;
        return true;
      },
    });
    enterCalm(harness);
    expect(harness.game.snapshot.calmMode).toBe(true);
    const calmSec = calmSecondsFor(level.time, level.starTierK);
    expect(harness.game.remaining).toBe(calmSec);
    expect(harness.game.snapshot.timeTotal).toBe(calmSec);
    // 顶栏关标后缀（play-page 渲染流）。
    const texts = frameTexts(harness.game);
    expect(texts.some((t) => t.includes('从容一局')), '关标含「从容一局」').toBe(true);
    expect(gateCalls, 'gate 恰 2 次：1 普通重开 + 1 从容重开').toBe(2);
  });

  it('0 心阻断从容重开 → 停 game-over 看广告；补心续体重放仍进从容局（gate 透传 calmMode）', () => {
    const level = simpleTestLevel();
    let gateAllow = true;
    let gateCalls = 0;
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [level],
      saveKey: 'test.calm.s2.gate',
      canStartRun: () => {
        gateCalls += 1;
        return gateAllow;
      },
      onStaminaRefill: () => {
        gateAllow = true;
      },
    });
    expire(harness); // 连败 1
    expect(tapFail(harness.game, 'retry'), '普通重开过闸').toBe(true);
    expect(harness.game.phase).toBe('playing');
    expect(gateCalls).toBe(1);
    expire(harness); // 连败 2 ⇒ 从容资格达成
    expect(harness.game.calmOfferAvailable).toBe(true);
    gateAllow = false; // 0 心：闸关死
    expect(tapFail(harness.game, 'calm-retry'), 'tap consumed, retry gated').toBe(true);
    expect(harness.game.phase).toBe('game-over');
    expect(harness.game.calmMode, '⛔ 阻断期不得进从容局').toBe(false);
    expect(harness.game.watchingAd).toBe(true);
    const ad = harness.services.rewardedAd as MockRewardedAdProvider;
    expect(ad.placement).toBe(STAMINA_REFILL_PLACEMENT);
    ad.settle('complete'); // 补心发奖 → 重放挂起的 retryLevel(calmMode)
    expect(harness.game.phase, '续体进局').toBe('playing');
    expect(harness.game.calmMode, '从容意图跨 gate/广告保留').toBe(true);
    expect(harness.game.remaining).toBe(calmSecondsFor(level.time, level.starTierK));
    expect(gateCalls, '1 普通重开 + 1 被闸 + 1 续体重放').toBe(3);
  });

  it('普通重开（连败 1 次后）关标无后缀：calmMode=false 指令流零漂移', () => {
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s2.plain' });
    expire(harness);
    tapFail(harness.game, 'retry');
    expect(harness.game.calmMode).toBe(false);
    expect(frameTexts(harness.game).some((t) => t.includes('从容一局')), '普通局无从容后缀').toBe(false);
  });

  it('T-Fix-02 opening 缩放态：calm 钮文字随框同比缩放居中（⛔ anchorScale 不吃 geo.scale 二次缩放）', () => {
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s2.render' });
    expire(harness);
    const steady: BeadsSnapshot = {
      ...harness.game.snapshot,
      reviveAvailable: true,
      calmOfferAvailable: true,
      failModalState: 'open',
      failProgress: 1,
    };
    const opening: BeadsSnapshot = { ...steady, failModalState: 'opening', failProgress: 0.5 };
    const steadyCmds = timeoutFrame(steady);
    const openingCmds = timeoutFrame(opening);
    const rectS = hintBlueRects(steadyCmds);
    const rectO = hintBlueRects(openingCmds);
    expect(rectS, '稳态 calm 面').toHaveLength(1);
    expect(rectO, 'opening calm 面').toHaveLength(1);
    const scale = rectO[0]!.h / rectS[0]!.h;
    expect(scale, 'opening p=0.5 须真缩放（否则测试失效）').not.toBe(1);
    const titleS = calmFaceText(steadyCmds, FAIL_CALM_BTN_LABEL);
    const titleO = calmFaceText(openingCmds, FAIL_CALM_BTN_LABEL);
    const hintS = calmFaceText(steadyCmds, FAIL_CALM_BTN_HINT);
    const hintO = calmFaceText(openingCmds, FAIL_CALM_BTN_HINT);
    expect(titleS).toHaveLength(1);
    expect(titleO).toHaveLength(1);
    expect(hintS).toHaveLength(1);
    expect(hintO).toHaveLength(1);
    // 修复前：anchorScale = h(已缩放)/稿高 ⇒ frameLen 再乘 scale = 二次缩放（dy × scale²）；
    // 修复后：designH 锚比例 ⇒ 文字 dy 随框严格同比（dy × scale）。精度 0.005 足以区分两种路径。
    const dyS = rectS[0]!.y + rectS[0]!.h - titleS[0]!.y;
    const dyO = rectO[0]!.y + rectO[0]!.h - titleO[0]!.y;
    expect(dyO).toBeCloseTo(dyS * scale, 2);
    const dhS = rectS[0]!.y + rectS[0]!.h - hintS[0]!.y;
    const dhO = rectO[0]!.y + rectO[0]!.h - hintO[0]!.y;
    expect(dhO).toBeCloseTo(dhS * scale, 2);
    // 主/副行文字 y 严格位于缩放后钮框内部。
    expect(titleO[0]!.y).toBeGreaterThan(rectO[0]!.y);
    expect(titleO[0]!.y).toBeLessThan(rectO[0]!.y + rectO[0]!.h);
    expect(hintO[0]!.y).toBeGreaterThan(rectO[0]!.y);
    expect(hintO[0]!.y).toBeLessThan(rectO[0]!.y + rectO[0]!.h);
    // 回退腿文字回钮心（水平居中，⛔ 不留位图腿左偏）。
    expect(titleO[0]!.x).toBeCloseTo(rectO[0]!.x + rectO[0]!.w / 2, 6);
    expect(hintO[0]!.x).toBeCloseTo(rectO[0]!.x + rectO[0]!.w / 2, 6);
  });
});

/** 命中面探针：布局钮心命中指定 id？（场景 2 零漂移臂用）。 */
function hitFailPanelAt(layout: ReturnType<typeof failPanelLayout>, id: FailPanelAction): boolean {
  const b = layout.buttons.find((x) => x.id === id);
  if (!b) return false;
  return hitFailPanel((b.rect.xMin + b.rect.xMax) / 2, (b.rect.yMin + b.rect.yMax) / 2, false, false) === id;
}

// ─────────────────────────────────────────── 场景 3

describe('§6-3 从容一局 1★ 硬封顶与零额外奖励', () => {
  it('极快通关：computeClearStars 硬封顶 1★（同输入无从容旗为 3★）；发豆按 1★ 档；结算文案换封顶行', () => {
    const level = simpleTestLevel();
    const grantedStars: number[] = [];
    const harness = createBeadsHarness({
      noAssemble: true,
      levels: [level],
      saveKey: 'test.calm.s3.cap',
    });
    // 发豆腿捕获：`HarnessOptions` 无 `onClearCoins` 透传（helpers.ts 本单白名单外）⇒
    // 按仓内判例（`pinIdentityCamera` 同款私有转型）在构造后注入捕获桩。
    type ClearCoinsFn = (
      stars: number,
      isBoss: boolean,
      prevStars: number,
    ) => { coins: number; reason: string; capped: boolean } | undefined;
    (harness.game as unknown as { _onClearCoins?: ClearCoinsFn })._onClearCoins = (stars) => {
      grantedStars.push(stars);
      return { coins: 7, reason: 'test', capped: false };
    };
    enterCalm(harness);
    fillBoard(harness.game);
    expect(harness.game.phase).toBe('level-clear');
    expect(harness.game.snapshot.clearStars, '硬封顶 1★').toBe(CALM_MODE_STAR_CAP);
    // 纯函数臂：同输入（剩余 = 总时长，本应 3★）带从容旗 ⇒ 1★。
    const total = calmSecondsFor(level.time, level.starTierK);
    expect(computeClearStars(total, total, level.time, 3, false, level.starTierK, true)).toEqual({ ratio: 1, stars: 1 });
    expect(computeClearStars(total, total, level.time, 3, false, level.starTierK, false).stars).toBe(3);
    // 发豆腿：游戏按封顶后的星级（1）调 shell 发豆。
    expect(grantedStars.length).toBeGreaterThan(0);
    expect(grantedStars.every((s) => s === CALM_MODE_STAR_CAP), '发豆星级 = 1★ 档').toBe(true);
    expect(harness.game.snapshot.clearCoins).toBe(7);
    // 结算文案：封顶行替代「再快 X 秒」差距提示。
    advancePastClearWave(harness);
    const texts = frameTexts(harness.game);
    expect(texts.some((t) => t.includes('从容一局 · 封顶1★')), '结算封顶行入流').toBe(true);
    expect(texts.some((t) => t.includes('再快')), '⛔ 差距提示须被抑制').toBe(false);
  });

  it('通关后连败清零：重玩同关再败 1 次不触发 offer（阈值重新累计）', () => {
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s3.reset' });
    enterCalm(harness);
    fillBoard(harness.game);
    expect(harness.game.phase).toBe('level-clear');
    expect(harness.game.retryLevel(), '通关面板重玩（普通）').toBe(true);
    expect(harness.game.calmMode, '下一局非从容').toBe(false);
    expire(harness);
    expect(harness.game.calmOfferAvailable, '连败已清零 ⇒ 1 败不触发').toBe(false);
  });
});

// ─────────────────────────────────────────── 场景 4

describe('§6-4 边界钳制、模式隔离与未达阈值拦截', () => {
  it('calmSecondsFor：1100 → 1200 严格钳制；L00206(569) → 683 不截断', () => {
    expect(calmSecondsFor(1100)).toBe(1200);
    expect(calmSecondsFor(1100)).toBeLessThanOrEqual(LEVEL_TIME_MAX);
    const l206 = LEVELS.find((l) => l.uid === 'L00206');
    expect(l206, 'L00206 在现行关表').toBeDefined();
    expect(l206!.time).toBe(569);
    expect(calmSecondsFor(l206!.time, l206!.starTierK)).toBe(683);
    expect(calmSecondsFor(l206!.time, l206!.starTierK)).toBe(Math.round(calmSecondsFor(l206!.time, l206!.starTierK)));
    expect(CALM_MODE_TIME_MULTIPLIER).toBe(1.2);
  });

  it('跨关清零：A 关败 1 次 → 换 B 关再败 1 次 ⇒ offer 恒 false；B 关连败 2 次才触发', () => {
    const a = simpleTestLevel({ id: 90 });
    const b = simpleTestLevel({ id: 91 });
    const harness = createBeadsHarness({ noAssemble: true, levels: [a, b], saveKey: 'test.calm.s4.cross' });
    expire(harness);
    expect(harness.game.calmOfferAvailable).toBe(false);
    tapFail(harness.game, 'retry');
    harness.game.goToLevel(1);
    expect(harness.game.levelIndex).toBe(1);
    expire(harness);
    expect(harness.game.calmOfferAvailable, '换关清零 ⇒ B 关 1 败不触发').toBe(false);
    tapFail(harness.game, 'retry');
    expire(harness);
    expect(harness.game.calmOfferAvailable, 'B 关连败 2 次 ⇒ 触发').toBe(true);
  });

  it('未达阈值：连败 1 次后 retryLevel(true) 静默按普通局重开', () => {
    const level = simpleTestLevel();
    const harness = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'test.calm.s4.guard' });
    expire(harness);
    expect(harness.game.retryLevel(true), '重开本身成功').toBe(true);
    expect(harness.game.calmMode, '⛔ 未达阈值不得强开从容局').toBe(false);
    expect(harness.game.remaining).toBe(level.time);
  });

  it('sprint 模式隔离：连败 ≥ 2 次 offer 恒 false', () => {
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s4.sprint' });
    harness.game.startSprint();
    expect(harness.game.mode).toBe('sprint');
    expire(harness);
    expect(harness.game.calmOfferAvailable).toBe(false);
    expect(harness.game.retryLevel()).toBe(true);
    expire(harness);
    expect(harness.game.calmOfferAvailable, 'sprint 恒不触发').toBe(false);
  });

  it('daily 模式隔离：连败 ≥ 2 次 offer 恒 false', () => {
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s4.daily' });
    harness.game.startDailyLevel(0, '2026-12-14');
    expect(harness.game.mode).toBe('daily');
    expire(harness);
    expect(harness.game.retryLevel()).toBe(true);
    expire(harness);
    expect(harness.game.calmOfferAvailable, 'daily 恒不触发').toBe(false);
  });

  it('zen 模式隔离：无倒计时永不失败，offer 恒 false', () => {
    const harness = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'test.calm.s4.zen' });
    harness.game.startZenLevel(0);
    expect(harness.game.mode).toBe('zen');
    for (let i = 0; i < 120; i++) harness.advance(1);
    expect(harness.game.phase).toBe('playing');
    expect(harness.game.calmOfferAvailable, 'zen 恒不触发').toBe(false);
  });
});

// ─────────────────────────────────────────── 场景 5

describe('§6-5 崩溃恢复防绕过与老快照兼容', () => {
  it('从容局 onPause → 快照带 calmMode=true → 恢复后仍封顶 1★', () => {
    const level = simpleTestLevel();
    const inner = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
    const h1 = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'test.calm.s5.crash', storage: inner });
    enterCalm(h1);
    expect(placeColor(h1.game, 1, 0, 0)).toBe(true);
    h1.game.onPause();
    const raw = inner.get(CRASH_KEY);
    expect(raw).not.toBeNull();
    expect((JSON.parse(raw!) as Record<string, unknown>)['calmMode'], '快照如实记录从容标').toBe(true);

    // 杀进程：新 harness 读同一 storage。
    const h2 = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'test.calm.s5.crash', storage: inner });
    expect(h2.game.phase).toBe('paused');
    expect(h2.game.calmMode, '恢复后从容标保留').toBe(true);
    tapResume(h2.game);
    expect(h2.game.phase).toBe('playing');
    // 极快通关仍封顶。
    for (let r = 0; r < level.rows; r++) {
      for (let c = 0; c < level.cols; c++) {
        if (!h2.game.grid.isFillable(r, c)) continue;
        expect(placeColor(h2.game, h2.game.grid.requiredColor(r, c), r, c), `恢复局落子 (${r},${c})`).toBe(true);
      }
    }
    expect(h2.game.phase).toBe('level-clear');
    expect(h2.game.snapshot.clearStars, '恢复局极快通关仍 1★').toBe(CALM_MODE_STAR_CAP);
  });

  it('老 v1 快照缺 calmMode / 非布尔值：恢复不丢档且降级 false', () => {
    const level = simpleTestLevel();
    const inner = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
    const h1 = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'test.calm.s5.legacy', storage: inner });
    expect(placeColor(h1.game, 1, 0, 0)).toBe(true);
    h1.game.onPause();
    const obj = JSON.parse(inner.get(CRASH_KEY)!) as Record<string, unknown>;
    delete obj['calmMode']; // 模拟升级前写入的 v1 快照
    inner.set(CRASH_KEY, JSON.stringify(obj));

    const h2 = createBeadsHarness({ noAssemble: true, levels: [level], saveKey: 'test.calm.s5.legacy', storage: inner });
    expect(h2.game.phase, '缺 calmMode 不丢档（照常恢复 PAUSED）').toBe('paused');
    expect(h2.game.calmMode).toBe(false);

    // parse 层：非法布尔值同样降级 false，整份快照仍通过校验。
    obj['calmMode'] = 'yes';
    const ctx: CrashContext = {
      levelCount: 1,
      fillableCountFor: () => h2.game.grid.fillableTotal,
    };
    const { snapshot } = parseCrashSnapshot(obj, ctx);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.calmMode, '非布尔 ⇒ 降级 false').toBe(false);
  });
});

/**
 * §3.6 v1.80（WXG-T-351）道具购买**确认弹窗**（`ux-spec §3.7`）。
 *
 * 判据（提案 `bean-currency-economy §7.1`）：
 *  - 免费次数内**零扣豆**、不弹窗；
 *  - 免费用尽后点卡 ⇒ **只弹窗**，此刻零扣豆零事件（「确定」才提交）；
 *  - 确定 ⇒ 扣豆**一次** + 生效**一次** + 关窗；
 *  - 取消 / 点板外 ⇒ 零副作用关窗；
 *  - 豆子不足 ⇒ **面板不关闭** + 轻提示，零扣款零事件，可改选「看视频」
 *    （`powerups-v2 §2.6` / §8-20(c)；WXG-T-1262 用户拍板「改码从 spec」，
 *    ~~v1.95「关窗+轻提示」~~ 按 K-053 留档；v1.95 删除「达购买上限」路径：不设上限）；
 *  - 弹窗期间其余控件不响应（模态）。
 */
import { describe, expect, it } from 'vitest';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import type { MockRewardedAdProvider } from '@wxgame/framework';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import {
  POWERUP_BUY_DENIED_HINT,
  POWERUP_BUY_PRICE_WINDOW,
  powerupBuyPrice,
} from '../src/config/tuning.js';
import { MetaState } from '../src/game/meta-state.js';
import { buyConfirmLayout } from '../src/systems/buy-confirm-panel.js';
// `[WXG-T-1209]` 包 C：E4/E5 外壳入口断言通道（变异自证载体）。
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W, LEVEL_DETAIL_TITLE_SHADOW } from '../src/config/tuning.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, mixWith, withAlpha } from '../src/view/palette.js';
import { UI_FONT } from '../src/view/ui-theme.js';

/** 3662fa03 渐变化对齐：`wood-controls.ts::drawSmoothVerticalGradient` 的 12 段 stop 色集合
 * （同参同序推导 ⇒ 色改只动 `WOOD_CONTROL_INK` 单源，⛔ 复制字面色值）。 */
function gradStops(top: string, mid: string, bot: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < 12; i += 1) {
    const t = (i + 0.5) / 12;
    out.push(t < 0.5 ? mixWith(top, mid, t * 2) : mixWith(mid, bot, (t - 0.5) * 2));
  }
  return out;
}
const CONFIRM_GRAD_STOPS = gradStops(WOOD_CONTROL_INK.confirmTop, WOOD_CONTROL_INK.confirmBg, WOOD_CONTROL_INK.confirmBot);
const CANCEL_GRAD_STOPS = gradStops(WOOD_CONTROL_INK.cancelTop, WOOD_CONTROL_INK.cancelBg, WOOD_CONTROL_INK.cancelBot);

interface Rig {
  readonly harness: Harness;
  readonly meta: MetaState;
  readonly game: Harness['game'];
}

/** 每次点击价格（扣款腿 = shell 里的 `spendCoins`；这里逐字仿真）。 */
function rig(saveKey: string, coins = 200): Rig {
  const storage = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
  const now = 1_700_000_000_000;
  const meta = new MetaState({ storage, clock: () => now, metaKey: `${saveKey}.meta` });
  if (coins > 0) meta.addCoins(coins);
  const harness = createBeadsHarness({
    saveKey,
    noAssemble: true, // 受控错位局面（同 `powerups.test.ts`：装配器会自己铺盘，这里要可控）
    levels: [simpleTestLevel()],
    onPowerupPurchase: (type) => meta.spendCoins(powerupBuyPrice(type)),
    // `[WXG-T-1262]` 余额读数腿（shell 同款注入）。
    getPowerupBalance: () => meta.coins,
  });
  const rig: Rig = { harness, meta, game: harness.game };
  buildMisplaced(rig.harness, 12); // 尽量多铺错位：够 3 次免费 + 2 次购买（含一对交换连带归位）
  return rig;
}

/**
 * 装配受控错位局面（逐字照搬 `powerups.test.ts::buildMisplaced`）：
 * 先把全部可填格按需求色就位，再做指定次数的**不同色两两对调**。
 * ⚠ `flat` 必须在 `fill` 之前收集 —— `isFillable` 只对 `empty` 格为真。
 */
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

/** 重铺错位局面：现存错位珠就地归位（`setBead` 装配原语），再按同款两两对调造新错位。 */
function rebuildMisplaced(h: Harness, swaps: number): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.cols; c++)
      if (grid.isMisplaced(r, c)) grid.setBead(r, c, grid.requiredColor(r, c));
  const flat: { row: number; col: number }[] = [];
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'filled') flat.push({ row: r, col: c });
    }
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

/** `powerup:used` 已发次数（Harness 只有 `emitted` 数组，没有 countEvents）。 */
function usedCount(h: Harness): number {
  return h.emitted.filter((e) => e.type === 'powerup:used').length;
}

function centerOf(id: 'buy-ad' | 'buy-confirm' | 'buy-cancel'): { x: number; y: number } {
  const lay = buyConfirmLayout();
  const r = id === 'buy-cancel' ? lay.closeRect : lay.buttons.find((x) => x.id === id)!.rect;
  return { x: (r.xMin + r.xMax) / 2, y: (r.yMin + r.yMax) / 2 };
}

describe('[WXG-T-1209] 包 C · 购买确认走 DialogShell 入口（E4 标题 / E5 双钮）', () => {
  it('标题 = 外壳 detailTitle + 投影（改短文案在 560 板内）；双钮 = 木面族，⛔ 旧 drawButton 木面不残留', () => {
    const r = rig('test.buy.shell');
    r.game.usePowerup('windowRestore');
    r.harness.advance(0.5);
    r.game.usePowerup('windowRestore'); // 免费额度已尽 ⇒ 弹购买确认
    // `[WXG-T-1222]` 包 3：模版 Q 弹入场 ⇒ 推进到稳态再对拍（progress 0 = 零命令）。
    r.harness.advance(0.3);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    buildBeadsFrame(b, r.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const cmds = b.end().commands;
    const title = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> =>
        c.kind === 'text' && c.text === COPY_TOKENS.powerup_buy_confirm_title,
    );
    expect(title, 'E4 定稿文案「再用一次？」（WXG-T-1214 静态化）须入流').toBeDefined();
    const priceLine = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> =>
        c.kind === 'text' && c.text === COPY_TOKENS.powerup_buy_confirm_price.replace('{n}', String(powerupBuyPrice('windowRestore'))),
    );
    expect(priceLine, 'WXG-T-1214：价格读数「花 {n} 豆」须另起一行入流').toBeDefined();
    // `[WXG-T-1262]` §2.6 L1239「面板须显示单价与余额」⇒ 余额行同框入流。
    const balanceLine = cmds.find(
      (c): c is Extract<DrawCommand, { kind: 'text' }> =>
        c.kind === 'text' && c.text === COPY_TOKENS.powerup_buy_confirm_balance.replace('{n}', String(r.meta.coins)),
    );
    expect(balanceLine, 'WXG-T-1262：余额读数「余额 {n}」须入流').toBeDefined();
    expect(title!.font, '标题字号统一 detailTitle（64px）').toBe(UI_FONT.detailTitle);
    expect(title!.shadow, 'E4：外壳恒发投影，改回 label 直绘即红').toBeDefined();
    expect(title!.shadow!.color).toBe(withAlpha(DEFAULT_PALETTE.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha));
    const rects = cmds.filter((c): c is Extract<DrawCommand, { kind: 'rect' }> => c.kind === 'rect');
    const lay = buyConfirmLayout();
    const adBtn = lay.buttons.find((x) => x.id === 'buy-ad')!;
    const cb = lay.buttons.find((x) => x.id === 'buy-confirm')!;
    // 1A：左钮「看视频」走 confirm 族，右钮「豆子购买」走 cancel 族，右上叉走关闭。
    expect(rects.some((rc) => rc.x === adBtn.rect.xMin && rc.fill !== undefined && CONFIRM_GRAD_STOPS.includes(rc.fill)), 'E5：看视频 = 木面 confirm 族').toBe(true);
    expect(rects.some((rc) => rc.x === cb.rect.xMin && rc.fill !== undefined && CANCEL_GRAD_STOPS.includes(rc.fill)), 'E5：豆子购买 = 木面 cancel 族').toBe(true);
    // 旧 `drawButton('wood')` 面 = `palette.woodFace`（⛔ 限定钮位，整帧 HUD 另有同色）。
    expect(rects.some((rc) => (rc.x === adBtn.rect.xMin || rc.x === cb.rect.xMin) && rc.fill === DEFAULT_PALETTE.woodFace), 'E5：旧 drawButton wood 面不得残留').toBe(false);
  });
});

describe('§3.6 v1.80 · 道具购买确认弹窗', () => {
  it('免费次数内不弹窗、零扣豆', () => {
    const r = rig('test.buy.free');
    expect(r.game.grid.misplacedCount).toBeGreaterThan(0);
    expect(r.game.usePowerup('windowRestore')).toBe(true);
    expect(r.game.pendingPowerupBuy).toBeNull();
    expect(r.meta.coins).toBe(200);
  });

  it('免费用尽后点卡只弹窗：零扣豆、零事件、未记账', () => {
    const r = rig('test.buy.open');
    expect(r.game.usePowerup('windowRestore')).toBe(true);
    r.harness.advance(0.5); // 相 B 归位落地，棋盘恢复「仍有错位珠」
    const usedBefore = usedCount(r.harness);

    expect(r.game.usePowerup('windowRestore'), '超限 ⇒ 打开确认，不立即生效').toBe(false);
    expect(r.game.pendingPowerupBuy).toBe('windowRestore');
    expect(r.meta.coins, '弹窗期零扣豆').toBe(200);
    expect(usedCount(r.harness) - usedBefore, '弹窗期零事件').toBe(0);
    expect(r.game.powerups.bought('windowRestore'), '未确认 ⇒ 不记账').toBe(0);
  });

  it('确定 ⇒ 扣豆一次 + 生效一次 + 关窗', () => {
    const r = rig('test.buy.confirm');
    r.game.usePowerup('windowRestore');
    r.harness.advance(0.5);
    r.game.usePowerup('windowRestore'); // 免费用尽 ⇒ 打开确认
    const usedBefore = usedCount(r.harness);
    const c = centerOf('buy-confirm');

    expect(r.game.tapDesign(c.x, c.y), '点在「确定」上').toBe(true);
    expect(r.game.pendingPowerupBuy).toBeNull();
    expect(r.meta.coins).toBe(200 - POWERUP_BUY_PRICE_WINDOW);
    expect(POWERUP_BUY_PRICE_WINDOW, '熨贴片梯度价（§3.6 v2.23）').toBe(150);
    expect(usedCount(r.harness)).toBe(usedBefore + 1);
    expect(r.game.powerups.bought('windowRestore')).toBe(1);
  });

  it('取消 ⇒ 关窗且零扣豆零事件', () => {
    const r = rig('test.buy.cancel');
    r.game.usePowerup('windowRestore');
    r.harness.advance(0.5);
    const usedBefore = usedCount(r.harness);
    const c = centerOf('buy-cancel');

    r.game.tapDesign(c.x, c.y);
    expect(r.game.pendingPowerupBuy).toBeNull();
    expect(r.meta.coins).toBe(200);
    expect(usedCount(r.harness)).toBe(usedBefore);
  });

  it('点板外同样关窗（模态：不穿透到棋盘/控件）', () => {
    const r = rig('test.buy.outside');
    r.game.usePowerup('windowRestore');
    r.harness.advance(0.5);
    const layout = buyConfirmLayout();

    r.game.tapDesign(layout.panel.xMin - 40, layout.panel.yMin - 40);
    expect(r.game.pendingPowerupBuy).toBeNull();
    expect(r.meta.coins).toBe(200);
  });

  it('豆子不足 ⇒ 轻提示、零扣款零事件、**面板不关闭**，可改选看视频（§2.6 / §8-20c）', () => {
    const r = rig('test.buy.poor', 0);
    r.game.usePowerup('windowRestore');
    r.harness.advance(0.5);
    r.game.usePowerup('windowRestore'); // 免费用尽 ⇒ 打开确认
    expect(r.game.pendingPowerupBuy).toBe('windowRestore');
    const usedBefore = usedCount(r.harness);
    const c = centerOf('buy-confirm');

    r.game.tapDesign(c.x, c.y);
    expect(r.game.pendingPowerupBuy, '余额不足 ⇒ 面板保持打开').toBe('windowRestore');
    expect(r.game.powerupHint).toBe(POWERUP_BUY_DENIED_HINT);
    expect(r.meta.coins).toBe(0);
    expect(usedCount(r.harness)).toBe(usedBefore);

    // 面板未关 ⇒ 同窗直接改点「看视频」可成（§2.6「可改选视频」出口）。
    const ad = r.harness.services.rewardedAd as MockRewardedAdProvider;
    const adBtn = centerOf('buy-ad');
    r.game.tapDesign(adBtn.x, adBtn.y);
    ad.settle('complete');
    expect(r.game.pendingPowerupBuy, '视频腿成 ⇒ 关窗').toBeNull();
    expect(usedCount(r.harness)).toBe(usedBefore + 1);
    expect(r.meta.coins, '视频腿零扣豆').toBe(0);
  });

  it('不设次数上限（v1.95 换版，原判据「每关合计上限 2 次」作废）：重铺局面连续购买恒可', () => {
    const r = rig('test.buy.cap', 1000);
    const c = centerOf('buy-confirm');
    // 免费腿 1 次：windowRestore 在测试盘（6×5 < 6×6）= 整盘点名，免费一次即全清。
    expect(r.game.usePowerup('windowRestore'), '免费').toBe(true);
    r.harness.advance(0.5);
    // 每轮购买前重铺错位（setBead 装配原语允许就位⇄错位互转）；
    // 连买 3 次恒可（⛔ 无任何次数上限拦截，价格是唯一门槛），每次扣款恒 100。
    for (let i = 1; i <= 3; i++) {
      rebuildMisplaced(r.harness, 4);
      expect(r.game.usePowerup('windowRestore'), `开确认 ${i}`).toBe(false);
      expect(r.game.pendingPowerupBuy, `pending ${i}`).toBe('windowRestore');
      r.game.tapDesign(c.x, c.y);
      expect(r.game.powerups.bought('windowRestore'), `买成 ${i}`).toBe(i);
      r.harness.advance(0.5);
    }
    expect(r.meta.coins, '3×150 扣款').toBe(1000 - 3 * POWERUP_BUY_PRICE_WINDOW);
  });
});

describe('powerups-v2 §2.6 · 双通道看激励视频腿（2A 严格门禁）', () => {
  it('点「看视频」且完整观看（onRewarded）⇒ 生效道具且零扣豆', () => {
    const r = rig('test.buy.ad.rewarded', 200);
    const ad = r.harness.services.rewardedAd as MockRewardedAdProvider;
    r.game.usePowerup('windowRestore');
    r.harness.advance(0.5);
    rebuildMisplaced(r.harness, 4);
    expect(r.game.usePowerup('windowRestore')).toBe(false);
    expect(r.game.pendingPowerupBuy).toBe('windowRestore');
    const usedBefore = usedCount(r.harness);
    const adBtn = centerOf('buy-ad');
    r.game.tapDesign(adBtn.x, adBtn.y);
    expect(ad.placement).toBe('powerup-window');
    ad.settle('complete');
    expect(r.game.pendingPowerupBuy).toBeNull();
    expect(r.meta.coins, '看视频不扣豆').toBe(200);
    expect(usedCount(r.harness)).toBe(usedBefore + 1);
  });

  it('中途关闭（onDismissed）或失败（onError）⇒ 不发奖、不扣豆、保留弹窗可改走购买', () => {
    const r = rig('test.buy.ad.dismiss', 200);
    const ad = r.harness.services.rewardedAd as MockRewardedAdProvider;
    r.game.usePowerup('windowRestore');
    r.harness.advance(0.5);
    rebuildMisplaced(r.harness, 4);
    r.game.usePowerup('windowRestore');
    const usedBefore = usedCount(r.harness);
    const adBtn = centerOf('buy-ad');
    r.game.tapDesign(adBtn.x, adBtn.y);
    ad.settle('skip');
    expect(usedCount(r.harness), '未看完不发奖').toBe(usedBefore);
    expect(r.meta.coins).toBe(200);
    expect(r.game.pendingPowerupBuy, '保留弹窗可重试或改买').toBe('windowRestore');

    r.game.tapDesign(adBtn.x, adBtn.y);
    ad.settle('error');
    expect(usedCount(r.harness), '失败不发奖').toBe(usedBefore);
    expect(r.meta.coins).toBe(200);
    expect(r.game.pendingPowerupBuy, '失败后仍保留弹窗可改买').toBe('windowRestore');

    // 改走豆子购买仍可成功
    const buyBtn = centerOf('buy-confirm');
    r.game.tapDesign(buyBtn.x, buyBtn.y);
    expect(usedCount(r.harness)).toBe(usedBefore + 1);
    expect(r.meta.coins).toBe(200 - POWERUP_BUY_PRICE_WINDOW);
  });
});

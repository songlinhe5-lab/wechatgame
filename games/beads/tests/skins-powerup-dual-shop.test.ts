/**
 * WXG-T-1450 · 装扮馆道具页整合囤货购买与永久升阶双通道 UI 专项单测（spec §6）。
 * 覆盖：正常主路径（双通道同窗囤货+升阶）、边界（Lv3 满阶可囤 / 3/3 单型满 / 8/8 总满）、
 * 异常（余额不足不关窗含精确差额提示、兼容门关闭零漂移）。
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
  type DrawCommand,
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { DESIGN_H, DESIGN_W, WALL_ROWS } from '../src/config/tuning.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { drawSkinsPage } from '../src/view/skins-content.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import type { SkinConfirmMode, SkinsTabKind } from '../src/view/meta-types.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { UI_FONT } from '../src/view/ui-theme.js';

const NOW = 1796524800000;
type TextCmd = Extract<DrawCommand, { kind: 'text' }>;
const textsOf = (cmds: readonly DrawCommand[]): string[] =>
  cmds.filter((c): c is TextCmd => c.kind === 'text').map((c) => c.text);

function createRig(opts: {
  seedMeta?: Partial<ReturnType<typeof defaultBeadsMeta>>;
  powerupUpgradeEnabled?: boolean;
} = {}): BeadsShell {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const services: GameServices = {
    events: new EventBus<EventMap>(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('wxg-t-1450'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  storage.set('t1450.save', JSON.stringify(defaultBeadsSave()));
  storage.set('t1450.meta', JSON.stringify({ ...defaultBeadsMeta(), ...(opts.seedMeta ?? {}) }));
  const shell = createBeadsShell({
    clock: () => NOW,
    metaKey: 't1450.meta',
    play: { saveKey: 't1450.save' },
    initialScreen: 'menu',
    powerupUpgradeEnabled: opts.powerupUpgradeEnabled !== false,
  });
  shell.init(services);
  return shell;
}

function pointFor(
  shell: BeadsShell,
  overlay: MetaOverlay,
  id: MetaAction,
  slot?: number,
  mode: SkinConfirmMode = 'buy',
  tab: SkinsTabKind = 'bead-style',
  gate = true,
): { x: number; y: number } {
  const buttons = metaLayout(
    overlay, WALL_ROWS, shell.menuAnchors, true, mode, tab, 0,
    undefined, false, undefined, 0, 16, 7, gate,
  ).buttons;
  const found = buttons.find((b) => b.id === id && (slot === undefined || b.slot === slot));
  if (!found) throw new Error(`missing button ${overlay}/${id}/${slot ?? ''}`);
  return { x: found.box.x + found.box.w / 2, y: found.box.y + found.box.h / 2 };
}

function render(shell: BeadsShell): readonly DrawCommand[] {
  shell.update(0.25);
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands;
}

function openPowerupTab(shell: BeadsShell): void {
  const open = pointFor(shell, 'none', 'open-skins');
  expect(shell.tapMeta(open.x, open.y)).toBe(true);
  const tab = pointFor(shell, 'skins', 'skins-tab-powerup', undefined, 'buy', 'powerup-upgrade');
  expect(shell.tapMeta(tab.x, tab.y)).toBe(true);
  expect(shell.overlay).toBe('skins');
}

describe('WXG-T-1451 装扮馆道具横向工坊卡双独立按钮 UI', () => {
  it('正常主路径：大字号横向卡直购免弹窗(600→540) + 极简 2 钮升阶窗(540→340)', () => {
    const shell = createRig({ seedMeta: { coins: 600 } });
    openPowerupTab(shell);
    const cardCmds = render(shell).filter((c): c is TextCmd => c.kind === 'text');
    expect(cardCmds.find((t) => t.text === '扫豆刷')?.font).toBe(UI_FONT.labelBold);
    expect(cardCmds.find((t) => t.text === 'Lv1')?.font).toBe(UI_FONT.finishRing);
    expect(cardCmds.find((t) => t.text === '库存 0/3')?.font).toBe(UI_FONT.plateSub);
    expect(cardCmds.find((t) => t.text === '清托盘+避选色')?.font).toBe(UI_FONT.cell);
    expect(cardCmds.find((t) => t.text === '买1件 60豆')?.font).toBe(UI_FONT.plateSub);
    expect(cardCmds.find((t) => t.text === '升Lv2 200豆')?.font).toBe(UI_FONT.plateSub);

    // slot 2 = trayRestore；卡片上钮直购免弹窗
    const buy = pointFor(shell, 'skins', 'skin-powerup-buy', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(buy.x, buy.y)).toBe(true);
    expect(shell.overlay).toBe('skins');
    expect(shell.meta!.coins).toBe(540);
    expect(shell.meta!.powerupInventory.trayRestore).toBe(1);
    const afterBuy = textsOf(render(shell));
    expect(afterBuy).toContain('库存 1/3');
    expect(afterBuy.some((t) => t.includes('已购入「扫豆刷」×1'))).toBe(true);

    // 卡片下钮弹极简 2 钮升阶确认窗
    const up = pointFor(shell, 'skins', 'skin-powerup-upgrade', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(up.x, up.y)).toBe(true);
    expect(shell.overlay).toBe('skin-confirm');
    const modalLayout = metaLayout(
      'skin-confirm', WALL_ROWS, shell.menuAnchors, true, 'upgrade-powerup', 'powerup-upgrade', 0,
      undefined, false, undefined, 0, 16, 7, true,
    );
    expect(modalLayout.buttons.map((b) => b.id)).toEqual(['skin-confirm-cancel', 'skin-confirm-ok']);
    const allModalCmds = render(shell).filter((c): c is TextCmd => c.kind === 'text');
    const modalTitleIdx = allModalCmds.findIndex((t) => t.text === '道具升级');
    const modalCmds = modalTitleIdx >= 0 ? allModalCmds.slice(modalTitleIdx) : allModalCmds;
    const modalTexts = modalCmds.map((t) => t.text);
    expect(modalTexts).toContain('道具升级');
    expect(modalTexts).toContain('扫豆刷 Lv1 → Lv2');
    expect(modalTexts).toContain('清托盘+避选色 → 双避让+直归4珠');
    expect(modalTexts).toContain('消耗 200 豆');
    expect(modalCmds.find((t) => t.text === '取消')?.font).toBe(UI_FONT.label);
    expect(modalCmds.find((t) => t.text === '确认升级')?.font).toBe(UI_FONT.label);
    expect(modalTexts.some((t) => t.includes('总 '))).toBe(false);
    expect(modalTexts.some((t) => t.includes('当前余额'))).toBe(false);

    const ok = pointFor(shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(ok.x, ok.y)).toBe(true);
    expect(shell.overlay).toBe('skins');
    expect(shell.meta!.coins).toBe(340);
    expect(shell.meta!.powerupLevel('trayRestore')).toBe(2);
    expect(shell.play.powerupLevels.trayRestore).toBe(2);
    expect(textsOf(render(shell))).toContain('已升至 Lv2');
  });

  it('边界：Lv3 满阶点下钮轻提示不弹窗且上钮仍可囤货；3/3 或 8/8 满仓显示「已满仓」并拦截', () => {
    const shell = createRig({
      seedMeta: {
        coins: 500,
        powerupLevels: { windowRestore: 1, randomRestore: 1, trayRestore: 3, hourglass: 1 },
        powerupInventory: { windowRestore: 0, randomRestore: 0, trayRestore: 1, hourglass: 0 },
      },
    });
    openPowerupTab(shell);
    const texts = textsOf(render(shell));
    expect(texts).toContain('已满阶');
    expect(texts).toContain('买1件 60豆');

    const up = pointFor(shell, 'skins', 'skin-powerup-upgrade', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(up.x, up.y)).toBe(true);
    expect(shell.overlay).toBe('skins');
    expect(textsOf(render(shell))).toContain('已升至满阶');

    const buy = pointFor(shell, 'skins', 'skin-powerup-buy', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(buy.x, buy.y)).toBe(true);
    expect(shell.meta!.powerupInventory.trayRestore).toBe(2);
    expect(shell.meta!.coins).toBe(440);

    // 单型 3/3 满仓
    expect(shell.tapMeta(buy.x, buy.y)).toBe(true);
    expect(shell.meta!.powerupInventory.trayRestore).toBe(3);
    expect(textsOf(render(shell))).toContain('已满仓');
    const coinsAtCap = shell.meta!.coins;
    expect(shell.tapMeta(buy.x, buy.y)).toBe(false);
    expect(shell.meta!.coins).toBe(coinsAtCap);
    expect(textsOf(render(shell))).toContain('该道具库存已满（3/3）');

    // 总量 8/8 满仓
    const fullTotal = createRig({
      seedMeta: {
        coins: 500,
        powerupInventory: { windowRestore: 3, randomRestore: 3, trayRestore: 2, hourglass: 0 },
      },
    });
    openPowerupTab(fullTotal);
    expect(textsOf(render(fullTotal))).toContain('已满仓');
    const hgBuy = pointFor(fullTotal, 'skins', 'skin-powerup-buy', 3, 'buy', 'powerup-upgrade');
    expect(fullTotal.tapMeta(hgBuy.x, hgBuy.y)).toBe(false);
    expect(fullTotal.meta!.coins).toBe(500);
    expect(textsOf(render(fullTotal))).toContain('背包总库存已满（8/8）');
  });

  it('异常：余额不足 30 豆直购/升阶均提示精确差额且零扣豆；兼容门关闭零漂移', () => {
    const shell = createRig({ seedMeta: { coins: 30 } });
    openPowerupTab(shell);

    const buy = pointFor(shell, 'skins', 'skin-powerup-buy', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(buy.x, buy.y)).toBe(false);
    expect(shell.overlay).toBe('skins');
    expect(shell.meta!.coins).toBe(30);
    expect(textsOf(render(shell))).toContain('豆子不足，还差 30 豆');

    const up = pointFor(shell, 'skins', 'skin-powerup-upgrade', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(up.x, up.y)).toBe(true);
    expect(shell.overlay).toBe('skin-confirm');
    expect(textsOf(render(shell))).toContain('消耗 200 豆（还差 170 豆）');

    const ok = pointFor(shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(ok.x, ok.y)).toBe(false);
    expect(shell.overlay).toBe('skin-confirm');
    expect(shell.meta!.coins).toBe(30);
    expect(textsOf(render(shell))).toContain('豆子不足，还差 170 豆');

    // 兼容门关闭：无第 4 页签
    const off = createRig({ powerupUpgradeEnabled: false });
    const ids = metaLayout('skins', WALL_ROWS, off.menuAnchors, true).buttons.map((b) => b.id);
    expect(ids).not.toContain('skins-tab-powerup');
  });

  it('K-186 动效中途帧(geo.scale !== 1)：行卡底框宽与 buyBtn 宽之比恒等于 509 / 158（零二次缩放）', () => {
    const shell = createRig({ seedMeta: { coins: 600 } });
    const layout = metaLayout(
      'skins', WALL_ROWS, shell.menuAnchors, true, 'buy', 'powerup-upgrade', 0,
      undefined, false, undefined, 0, 16, 7, true,
    );
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawSkinsPage(b, {
      screen: 'menu',
      overlay: 'skins',
      skinsTab: 'powerup-upgrade',
      skinsPage: 0,
      powerupUpgradeEnabled: true,
      powerupLevels: { windowRestore: 1, randomRestore: 1, trayRestore: 1, hourglass: 1 },
      powerupInventory: { windowRestore: 0, randomRestore: 0, trayRestore: 0, hourglass: 0 },
      modalState: 'enter',
      modalProgress: 0.25,
      reduceMotion: false,
    } as never, DEFAULT_PALETTE, layout);
    const cmds = b.end().commands;
    type RectCmd = Extract<DrawCommand, { kind: 'rect' }>;
    const rects = cmds.filter((c): c is RectCmd => c.kind === 'rect');
    const buyText = cmds.find((c): c is TextCmd => c.kind === 'text' && c.text === '买1件 150豆');
    expect(buyText).toBeDefined();
    // 定位包裹 buy1件 文本的按钮底框（w 在缩放态 < 158）
    const buyBtnRect = rects
      .filter((r) => buyText!.x >= r.x && buyText!.x <= r.x + r.w && buyText!.y >= r.y && buyText!.y <= r.y + r.h)
      .sort((a, z) => a.w - z.w)[0]!;
    expect(buyBtnRect).toBeDefined();
    expect(buyBtnRect.w).not.toBeCloseTo(158, 1);
    // 定位包含该按钮的横向行卡底框（最窄包裹容器）
    const rowRect = rects
      .filter((r) => r.w > buyBtnRect.w * 2 && r.x < buyBtnRect.x && r.x + r.w > buyBtnRect.x + buyBtnRect.w
        && r.y < buyBtnRect.y && r.y + r.h > buyBtnRect.y + buyBtnRect.h)
      .sort((a, z) => a.w - z.w)[0]!;
    expect(rowRect).toBeDefined();
    expect(rowRect.w / buyBtnRect.w).toBeCloseTo(509 / 158, 4);
  });
});

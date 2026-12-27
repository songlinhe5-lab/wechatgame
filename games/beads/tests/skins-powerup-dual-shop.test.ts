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
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import type { SkinConfirmMode, SkinsTabKind } from '../src/view/meta-types.js';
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

describe('WXG-T-1450 装扮馆道具双通道 UI', () => {
  it('正常主路径：扫豆刷同窗先买1件(600→540)留窗刷库存，再升Lv2(540→340)关窗', () => {
    const shell = createRig({ seedMeta: { coins: 600 } });
    openPowerupTab(shell);
    const cardTexts = textsOf(render(shell));
    expect(cardTexts).toContain('Lv1');
    expect(cardTexts).toContain('库 0/3');
    expect(cardTexts).toContain('清托盘+避选色');

    // slot 2 = trayRestore
    const card = pointFor(shell, 'skins', 'skin-tap', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(card.x, card.y)).toBe(true);
    expect(shell.overlay).toBe('skin-confirm');
    const modalCmds = render(shell).filter((c): c is TextCmd => c.kind === 'text');
    expect(modalCmds.find((t) => t.text === '买1件 60豆')?.font).toBe(UI_FONT.cell);
    expect(modalCmds.find((t) => t.text === '升Lv2 200豆')?.font).toBe(UI_FONT.cell);

    const buy = pointFor(shell, 'skin-confirm', 'skin-confirm-buy-powerup', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(buy.x, buy.y)).toBe(true);
    expect(shell.overlay).toBe('skin-confirm');
    expect(shell.meta!.coins).toBe(540);
    expect(shell.meta!.powerupInventory.trayRestore).toBe(1);
    const afterBuy = textsOf(render(shell));
    expect(afterBuy).toContain('库存 1/3（总 1/8）');
    expect(afterBuy.some((t) => t.includes('已购入「扫豆刷」×1'))).toBe(true);

    const up = pointFor(shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(up.x, up.y)).toBe(true);
    expect(shell.overlay).toBe('skins');
    expect(shell.meta!.coins).toBe(340);
    expect(shell.meta!.powerupLevel('trayRestore')).toBe(2);
    expect(shell.play.powerupLevels.trayRestore).toBe(2);
    expect(textsOf(render(shell))).toContain('已升至 Lv2');
  });

  it('边界：Lv3 满阶仍可开窗囤货；3/3 单型满或 8/8 总满显示「背包已满」并拦截零扣豆', () => {
    const shell = createRig({
      seedMeta: {
        coins: 500,
        powerupLevels: { windowRestore: 1, randomRestore: 1, trayRestore: 3, hourglass: 1 },
        powerupInventory: { windowRestore: 0, randomRestore: 0, trayRestore: 1, hourglass: 0 },
      },
    });
    openPowerupTab(shell);
    const card = pointFor(shell, 'skins', 'skin-tap', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(card.x, card.y)).toBe(true);
    const texts = textsOf(render(shell));
    expect(texts).toContain('已满阶');
    expect(texts).toContain('买1件 60豆');

    const buy = pointFor(shell, 'skin-confirm', 'skin-confirm-buy-powerup', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(buy.x, buy.y)).toBe(true);
    expect(shell.meta!.powerupInventory.trayRestore).toBe(2);
    expect(shell.meta!.coins).toBe(440);

    // 升阶钮已满阶静默保护
    const up = pointFor(shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(up.x, up.y)).toBe(false);
    expect(shell.meta!.coins).toBe(440);

    // 单型 3/3 满仓
    expect(shell.tapMeta(buy.x, buy.y)).toBe(true);
    expect(shell.meta!.powerupInventory.trayRestore).toBe(3);
    expect(textsOf(render(shell))).toContain('背包已满');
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
    const hgCard = pointFor(fullTotal, 'skins', 'skin-tap', 3, 'buy', 'powerup-upgrade');
    expect(fullTotal.tapMeta(hgCard.x, hgCard.y)).toBe(true);
    expect(textsOf(render(fullTotal))).toContain('背包已满');
    expect(fullTotal.tapMeta(buy.x, buy.y)).toBe(false);
    expect(fullTotal.meta!.coins).toBe(500);
    expect(textsOf(render(fullTotal))).toContain('背包总库存已满（8/8）');
  });

  it('异常：余额不足 30 豆两次点击均不关窗并给出精确差额；兼容门关闭零漂移', () => {
    const shell = createRig({ seedMeta: { coins: 30 } });
    openPowerupTab(shell);
    const card = pointFor(shell, 'skins', 'skin-tap', 2, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(card.x, card.y)).toBe(true);

    const buy = pointFor(shell, 'skin-confirm', 'skin-confirm-buy-powerup', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(buy.x, buy.y)).toBe(false);
    expect(shell.overlay).toBe('skin-confirm');
    expect(shell.meta!.coins).toBe(30);
    expect(textsOf(render(shell))).toContain('豆子不足，还差 30 豆');

    const up = pointFor(shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'upgrade-powerup', 'powerup-upgrade');
    expect(shell.tapMeta(up.x, up.y)).toBe(false);
    expect(shell.overlay).toBe('skin-confirm');
    expect(shell.meta!.coins).toBe(30);
    expect(textsOf(render(shell))).toContain('豆子不足，还差 170 豆');

    // 兼容门关闭：无第 4 页签
    const off = createRig({ powerupUpgradeEnabled: false });
    const ids = metaLayout('skins', WALL_ROWS, off.menuAnchors, true).buttons.map((b) => b.id);
    expect(ids).not.toContain('skins-tab-powerup');
  });
});

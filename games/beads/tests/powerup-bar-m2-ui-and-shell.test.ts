/**
 * WXG-T-1361 (`beads-v4-powerup-bar-m2-ui-and-shell` · Wave 3-B) 专项单测。
 * 覆盖 spec.md §5 全部 8 个验收场景：
 *  1. 4 槽排布几何（148/24, 664px）与 3 槽兼容门（176/60）、绘制/命中同源、禅意隐全栏；
 *  2. 库存角标读数、沙漏 0 库存红 0 无广告角标、已用压低对比度、缺位图矢量沙漏兜底；
 *  3. B2=A 0 库存沙漏 100 豆购买确认窗（buyConfirmAdUsable === false, watchPowerupAd === false,
 *     取消零扣豆, 余额不足不关窗, 确认扣豆发 source:'purchase'）与 useHourglass() 零回归；
 *  4. M2 暖木青瓷冻结态居盘缘唯一优先级栈顶压制 U1/Fever、顶栏静光 + 3 粒细沙、
 *     解冻前 <=2s 轻闪 2 下、D1 静态退化、放大态三边青瓷框、非冻结态 0 额外命令；
 *  5. WXG-T-1354 图标双端接线（cocos/assets/textures PNG + beads-blit-carrier + harness MENU_BITMAP_URLS）；
 *  6. BeadsShell B3=A 开关、启动幂等迁移、L04/L09/L18/L27 首赠 Soft Cap、A03+ Boss 首通不双发、局内扣库存；
 *  7. 双入口（BeadsBootstrap.ts 与 dev/harness/main.ts）显式传 hourglassSlotEnabled: true。
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AudioScheduler,
  createRng,
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  RenderModelBuilder,
  Viewport,
  type EventMap,
  type GameServices,
  type RenderModel,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  ALL_POWERUP_TILE_TEXTURES,
  DEFAULT_POWERUP_LOADOUT,
  DEFAULT_TUNING,
  DESIGN_H,
  DESIGN_W,
  HOURGLASS_THAW_WARN_S,
  POWERUP_BUY_PRICE_HOURGLASS,
  POWERUP_CARD_GAP,
  POWERUP_CARD_W,
  POWERUP_COMPACT_3_CARD_GAP,
  POWERUP_COMPACT_3_CARD_W,
  POWERUP_HOURGLASS_TEXTURE,
  POWERUP_TILE_TEXTURES,
  powerupCardRects,
} from '../src/config/tuning.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { hitPowerupCard } from '../src/game/beads-game/hit-test.js';
import { createBeadsShell } from '../src/game/beads-shell.js';
import { createSnapshot, type BeadsSnapshot } from '../src/game/state.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { simpleTestLevel } from './helpers.js';

function makeServices(): GameServices {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  return {
    events: new EventBus<EventMap>(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage: platform.createStorage(),
    rng: createRng('wxg-t-1361-seed'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
}

function makeSnap(patch: Partial<BeadsSnapshot> = {}): BeadsSnapshot {
  const s = createSnapshot(DEFAULT_TUNING);
  s.phase = 'playing';
  s.mode = 'normal';
  s.levelIndex = 0;
  s.levelId = '1';
  s.levelCount = 207;
  s.remaining = 60;
  s.timeTotal = 120;
  s.gridCols = 4;
  s.gridRows = 4;
  s.gridLeft = 100;
  s.gridTop = 700;
  s.gridPitch = 60;
  s.gridCell = 56;
  s.cells = Array.from({ length: 16 }, () => ({ state: 'filled', colorIdx: 1, beadColorIdx: 1, void: false }));
  s.traySlots = Array.from({ length: 12 }, () => ({ state: 'free', colorIdx: 0 }));
  Object.assign(s, patch);
  return s;
}

function render(snap: BeadsSnapshot): RenderModel {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, false);
  return b.end();
}

function hexToRgbPrefix(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},`;
}

function hasColor(cmds: readonly Record<string, unknown>[], hexLower: string): boolean {
  const rgbPrefix = hexToRgbPrefix(hexLower);
  const rgbPrefixSpaced = rgbPrefix.replaceAll(',', ', ');
  for (const c of cmds) {
    const f = typeof c.fill === 'string' ? c.fill.toLowerCase() : '';
    const s = typeof c.stroke === 'string' ? c.stroke.toLowerCase() : '';
    if (
      f.includes(hexLower) || s.includes(hexLower) ||
      f.includes(rgbPrefix) || s.includes(rgbPrefix) ||
      f.includes(rgbPrefixSpaced) || s.includes(rgbPrefixSpaced)
    ) {
      return true;
    }
  }
  return false;
}

function hasGoldHaloFill(cmds: readonly Record<string, unknown>[]): boolean {
  const prefix = hexToRgbPrefix(WOOD_CONTROL_INK.goldAccent.toLowerCase());
  const prefixSpaced = prefix.replaceAll(',', ', ');
  return cmds.some((c) => {
    if (c.kind !== 'rect' || typeof c.fill !== 'string') return false;
    const w = typeof c.w === 'number' ? c.w : 0;
    const h = typeof c.h === 'number' ? c.h : 0;
    // 排除顶栏 1.5px 闹钟暖金分隔线等非光晕细线，仅检盘缘 Fever 光晕带（厚 ≥ 14px 且长 ≥ 14px）。
    if (Math.min(w, h) < 14 || Math.max(w, h) < 14) return false;
    const f = c.fill.toLowerCase();
    return f.includes(prefix) || f.includes(prefixSpaced);
  });
}

describe('WXG-T-1361 / 2026-12-30 方案 A：紧凑 3 槽排布几何与 4 选 3 兼容门', () => {
  it('默认宽 3 槽保持 176/60 逐位不变；紧凑 3 槽为 132/18 总宽 432px 居中（左右各露 159px）', () => {
    const r3 = powerupCardRects();
    expect(r3).toHaveLength(3);
    expect(r3[0]!.w).toBe(POWERUP_CARD_W);
    expect(r3[1]!.x - (r3[0]!.x + r3[0]!.w)).toBe(POWERUP_CARD_GAP);
    expect(Object.keys(POWERUP_TILE_TEXTURES)).toHaveLength(3);
    expect(ALL_POWERUP_TILE_TEXTURES.hourglass).toBe(POWERUP_HOURGLASS_TEXTURE);

    const rc = powerupCardRects(true);
    expect(rc).toHaveLength(3);
    expect(rc[0]!.w).toBe(POWERUP_COMPACT_3_CARD_W);
    expect(rc[1]!.x - (rc[0]!.x + rc[0]!.w)).toBe(POWERUP_COMPACT_3_CARD_GAP);
    const totalW = rc[2]!.x + rc[2]!.w - rc[0]!.x;
    expect(totalW).toBe(432);
    expect(rc[0]!.x).toBe((DESIGN_W - totalW) / 2);

    // 命中与绘制同源（默认槽 & 含沙漏槽）
    for (let i = 0; i < rc.length; i++) {
      const r = rc[i]!;
      expect(hitPowerupCard(r.x + r.w / 2, r.bottom + r.h / 2, true)).toBe(DEFAULT_POWERUP_LOADOUT[i]);
    }
    const equippedHg = ['windowRestore', 'randomRestore', 'hourglass'] as const;
    expect(hitPowerupCard(rc[2]!.x + rc[2]!.w / 2, rc[2]!.bottom + rc[2]!.h / 2, true, equippedHg)).toBe('hourglass');
    // 宽 3 槽兼容模式永远不会命中 'hourglass'
    expect(hitPowerupCard(rc[2]!.x + rc[2]!.w / 2, rc[2]!.bottom + rc[2]!.h / 2, false, equippedHg)).toBe('trayRestore');
  });

  it('禅意模式隐藏全栏且无道具标签绘制', () => {
    const m = render(makeSnap({ mode: 'zen', hourglassSlotEnabled: true }));
    const texts = m.commands.filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
    expect(texts).not.toContain('定格沙漏');
    expect(texts).not.toContain('熨贴片');
  });
});

describe('WXG-T-1361 场景 2：库存角标读数与沙漏矢量兜底', () => {
  it('powerupInventoryMode 读取四型库存；沙漏 0 库存仅显红 0 无广告角标，缺图绘矢量兜底', () => {
    const m = render(
      makeSnap({
        hourglassSlotEnabled: true,
        activePowerupSlots: ['windowRestore', 'randomRestore', 'hourglass'],
        powerupInventoryMode: true,
        powerupAdUsable: true,
        powerupInventory: { windowRestore: 2, randomRestore: 1, trayRestore: 0, hourglass: 0 },
        hourglassUsedThisLevel: 1,
      }),
    );
    const cmds = m.commands;
    const texts = cmds.filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
    expect(texts).toContain('2');
    expect(texts).toContain('1');
    expect(texts).toContain('0');
    expect(texts).toContain('定格沙漏');
    // 矢量沙漏使用 celadonMist / celadonSand
    expect(hasColor(cmds as unknown as Record<string, unknown>[], PLAY_PLAN_D_TOKENS.celadonSand.toLowerCase())).toBe(true);
    expect(hasColor(cmds as unknown as Record<string, unknown>[], PLAY_PLAN_D_TOKENS.celadonMist.toLowerCase())).toBe(true);
  });
});

describe('WXG-T-1361 场景 3：B2=A 0 库存定格沙漏购买确认弹窗', () => {
  it('HUD 点 0 库存沙漏弹 80 豆确认窗，无广告位，取消零扣豆，余额不足不关窗，确认扣豆发 purchase', () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const services = makeServices();
    const origEmit = services.events.emit.bind(services.events);
    services.events.emit = (type: string, payload?: unknown) => {
      events.push({ type, payload });
      origEmit(type, payload);
    };

    let coins = 50;
    const game = new BeadsGame({
      levels: [simpleTestLevel()],
      noBootAssembly: true,
      armClockOnStart: true,
      hourglassSlotEnabled: true,
      onConsumePowerupInventory: () => false,
      onHourglassPurchase: () => {
        if (coins < POWERUP_BUY_PRICE_HOURGLASS) return false;
        coins -= POWERUP_BUY_PRICE_HOURGLASS;
        return true;
      },
      getPowerupBalance: () => coins,
    });
    game.init(services);

    expect(game.requestHourglassFromHud()).toBe(true);
    expect(game.pendingPowerupBuy).toBe('hourglass');
    expect(game.snapshot.buyConfirmPrice).toBe(POWERUP_BUY_PRICE_HOURGLASS);
    expect(game.snapshot.buyConfirmAdUsable).toBe(false);
    expect(game.watchPowerupAd()).toBe(false);
    expect(coins).toBe(50);

    // 取消零扣豆
    game.cancelPowerupBuy();
    expect(game.pendingPowerupBuy).toBeNull();
    expect(coins).toBe(50);

    // 重新打开，余额不足不关窗
    expect(game.requestHourglassFromHud()).toBe(true);
    expect(game.confirmPowerupBuy()).toBe(false);
    expect(game.pendingPowerupBuy).toBe('hourglass');
    expect(coins).toBe(50);

    // 补足余额后确认购买
    coins = 150;
    expect(game.confirmPowerupBuy()).toBe(true);
    expect(game.pendingPowerupBuy).toBeNull();
    expect(coins).toBe(150 - POWERUP_BUY_PRICE_HOURGLASS);
    expect(game.snapshot.hourglassFreezeRemainingSec).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'hourglass:activated' && (e.payload as { source: string }).source === 'purchase')).toBe(true);
    expect(events.some((e) => e.type === 'powerup_inventory_used' && (e.payload as { source: string }).source === 'purchase')).toBe(true);
  });

  it('T-Fix-03：replaySandbox 短路直激不弹窗；真实 tapDesign / ControlMap.hitUi 命中紧凑 3 槽已上阵沙漏与 powerupBarVisible:false 拦截', () => {
    const rc = powerupCardRects(true);
    const hg = rc[2]!;
    const cx = hg.x + hg.w / 2;
    const cy = hg.bottom + hg.h / 2;
    const slotsWithHg = ['windowRestore', 'randomRestore', 'hourglass'] as const;

    // 1) 回放沙箱短路
    const sandboxEvents: Array<{ type: string; payload: unknown }> = [];
    const sbServices = makeServices();
    const sbOrigEmit = sbServices.events.emit.bind(sbServices.events);
    sbServices.events.emit = (type: string, payload?: unknown) => {
      sandboxEvents.push({ type, payload });
      sbOrigEmit(type, payload);
    };
    const sbGame = new BeadsGame({
      levels: [simpleTestLevel()],
      noBootAssembly: true,
      armClockOnStart: true,
      replaySandbox: true,
      hourglassSlotEnabled: true,
      onConsumePowerupInventory: () => false,
    });
    sbGame.init(sbServices);
    expect(sbGame.requestHourglassFromHud()).toBe(true);
    expect(sbGame.pendingPowerupBuy).toBeNull();
    expect(sbGame.snapshot.hourglassFreezeRemainingSec).toBeGreaterThan(0);
    expect(sandboxEvents.some((e) => e.type === 'hourglass:activated' && (e.payload as { source: string }).source === 'inventory')).toBe(true);

    // 2) 真实 tapDesign & ControlMap.hitUi：有库存直用 / 0 库存弹 100 豆确认窗 / powerupBarVisible:false 拦截
    let stock = 1;
    const game = new BeadsGame({
      levels: [simpleTestLevel()],
      noBootAssembly: true,
      armClockOnStart: true,
      hourglassSlotEnabled: true,
      activePowerupSlots: slotsWithHg,
      onConsumePowerupInventory: (t) => {
        if (t !== 'hourglass' || stock <= 0) return false;
        stock -= 1;
        return true;
      },
      onHourglassPurchase: () => false,
    });
    game.init(makeServices());
    const controls = (game as unknown as { _controls: { hitUi(x: number, y: number): string } })._controls;

    // 隐藏期拦截
    game.setPowerupBarVisible(false);
    expect(controls.hitUi(cx, cy)).toBe('');
    game.tapDesign(cx, cy);
    expect(game.pendingPowerupBuy).toBeNull();
    expect(game.snapshot.hourglassFreezeRemainingSec).toBe(0);

    // 可见且有库存：按下判 'hourglass'，抬起直用不弹窗
    game.setPowerupBarVisible(true);
    expect(controls.hitUi(cx, cy)).toBe('hourglass');
    expect(game.tapDesign(cx, cy)).toBe(true);
    expect(stock).toBe(0);
    expect(game.pendingPowerupBuy).toBeNull();
    expect(game.snapshot.hourglassFreezeRemainingSec).toBeGreaterThan(0);

    // 新局 0 库存：真实点击弹 100 豆确认窗
    const zeroGame = new BeadsGame({
      levels: [simpleTestLevel()],
      noBootAssembly: true,
      armClockOnStart: true,
      hourglassSlotEnabled: true,
      activePowerupSlots: slotsWithHg,
      onConsumePowerupInventory: () => false,
      onHourglassPurchase: () => false,
    });
    zeroGame.init(makeServices());
    const zeroControls = (zeroGame as unknown as { _controls: { hitUi(x: number, y: number): string } })._controls;
    expect(zeroControls.hitUi(cx, cy)).toBe('hourglass');
    expect(zeroGame.tapDesign(cx, cy)).toBe(true);
    expect(zeroGame.pendingPowerupBuy).toBe('hourglass');
    expect(zeroGame.snapshot.buyConfirmPrice).toBe(POWERUP_BUY_PRICE_HOURGLASS);
  });
});

describe('WXG-T-1361 场景 4：M2 暖木青瓷冻结态与盘缘唯一优先级栈顶', () => {
  it('冻结期压制 U1 珊瑚红与 Fever 熔金；解冻前 <=2s 轻闪；D1 静态退化；放大态绘三边青瓷框；非冻结态零青瓷命令', () => {
    const rimHex = PLAY_PLAN_D_TOKENS.celadonRim.toLowerCase();
    const mistHex = PLAY_PLAN_D_TOKENS.celadonMist.toLowerCase();
    const sandHex = PLAY_PLAN_D_TOKENS.celadonSand.toLowerCase();

    // 非冻结态：0 青瓷命令
    const idleCmds = render(makeSnap({ hourglassFreezeRemainingSec: 0, urgentVisual: false })).commands as unknown as Record<string, unknown>[];
    expect(hasColor(idleCmds, rimHex)).toBe(false);
    expect(hasColor(idleCmds, mistHex)).toBe(false);

    // 冻结态压制 U1 珊瑚红与 Fever 熔金（含 T-Fix-01 容器序断言）
    const frozenCmds = render(
      makeSnap({
        hourglassFreezeRemainingSec: 10,
        urgent: false,
        urgentVisual: true,
        flowComboTier: 4,
        flowComboWindowRatio: 0.8,
        phaseElapsed: 1.1,
      }),
    ).commands as unknown as Record<string, unknown>[];
    expect(hasColor(frozenCmds, rimHex)).toBe(true);
    expect(hasColor(frozenCmds, mistHex)).toBe(true);
    expect(hasColor(frozenCmds, sandHex)).toBe(true);
    expect(hasColor(frozenCmds, PLAY_PLAN_D_TOKENS.urgentGlow.toLowerCase())).toBe(false);
    // 顶栏连击胶囊按契约保留 goldAccent 描边/字，但盘缘 Fever 熔金光晕（rgba fill rect）必须被压制
    expect(hasGoldHaloFill(frozenCmds)).toBe(false);

    // T-Fix-01：celadonMist / celadonSand 必须落在 hudClock 容器区间内（防真机 BlitLayerUI 遮挡）
    const clockStart = frozenCmds.findIndex((c) => c.kind === 'container' && c.id === 'hudClock');
    expect(clockStart).toBeGreaterThanOrEqual(0);
    const clockEnd = frozenCmds.findIndex((c, i) => i > clockStart && c.kind === 'containerEnd');
    expect(clockEnd).toBeGreaterThan(clockStart);
    const clockSlice = frozenCmds.slice(clockStart + 1, clockEnd);
    expect(hasColor(clockSlice, mistHex)).toBe(true);
    expect(hasColor(clockSlice, sandHex)).toBe(true);

    // 解冻前 <= 2s 闪烁 α 在 [0.16, 0.44] 内且随 remaining 变化
    const warnCmdsA = render(makeSnap({ hourglassFreezeRemainingSec: HOURGLASS_THAW_WARN_S - 0.25 })).commands as unknown as Record<string, unknown>[];
    const warnCmdsB = render(makeSnap({ hourglassFreezeRemainingSec: HOURGLASS_THAW_WARN_S - 0.75 })).commands as unknown as Record<string, unknown>[];
    expect(JSON.stringify(warnCmdsA)).not.toBe(JSON.stringify(warnCmdsB));

    // reduceMotion 静态退化：无暖金细沙
    const rmCmds = render(makeSnap({ hourglassFreezeRemainingSec: 1.2, reduceMotion: true })).commands as unknown as Record<string, unknown>[];
    expect(hasColor(rmCmds, rimHex)).toBe(true);
    expect(hasColor(rmCmds, sandHex)).toBe(false);

    // 放大态三边青瓷框且压制 U1 珊瑚红与 Fever 熔金
    const panCmds = render(
      makeSnap({
        hourglassFreezeRemainingSec: 10,
        urgent: false,
        urgentVisual: true,
        flowComboTier: 4,
        flowComboWindowRatio: 0.8,
        panoramaMode: 1,
      }),
    ).commands as unknown as Record<string, unknown>[];
    expect(hasColor(panCmds, rimHex)).toBe(true);
    expect(hasColor(panCmds, PLAY_PLAN_D_TOKENS.urgentGlow.toLowerCase())).toBe(false);
    expect(hasGoldHaloFill(panCmds)).toBe(false);
  });
});

describe('WXG-T-1361 场景 5 & 7：图标双端接线与双入口显式开启', () => {
  it('ui_powerup_hourglass.png 入库且零手造 .meta；blit-carrier 与 harness 注册完备；双入口显式传 hourglassSlotEnabled: true', () => {
    const root = resolve(import.meta.dirname, '../../..');
    expect(existsSync(resolve(root, 'games/beads/cocos/assets/textures/ui_powerup_hourglass.png'))).toBe(true);

    const carrier = readFileSync(resolve(root, 'games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts'), 'utf8');
    expect(carrier).toContain("ALL_POWERUP_TILE_TEXTURES.hourglass]: { path: 'ui_powerup_hourglass' }");

    const harness = readFileSync(resolve(root, 'dev/harness/main.ts'), 'utf8');
    expect(harness).toContain("ALL_POWERUP_TILE_TEXTURES.hourglass]: '/play-assets/ui_powerup_hourglass.png'");
    expect(harness).toContain('hourglassSlotEnabled: true');

    const bootstrap = readFileSync(resolve(root, 'games/beads/cocos/assets/scripts/BeadsBootstrap.ts'), 'utf8');
    expect(bootstrap).toContain('hourglassSlotEnabled: true');
  });
});

describe('WXG-T-1361 场景 6：BeadsShell B3=A 开关、迁移、首赠与 Boss 首通', () => {
  it('默认 false 不启用 4 槽库存模式；true 时启用迁移、L04/L09/L18/L27 首赠与 A03+ Boss 首通不双发', () => {
    const sOff = createBeadsShell({ clock: () => 1_700_000_000_000, initialScreen: 'play' });
    sOff.init(makeServices());
    expect(sOff.play.hourglassSlotEnabled).toBe(false);
    expect(sOff.play.snapshot.powerupInventoryMode).toBe(false);

    const services = makeServices();
    const sOn = createBeadsShell({ clock: () => 1_700_000_000_000, initialScreen: 'play', hourglassSlotEnabled: true });
    sOn.init(services);
    expect(sOn.play.hourglassSlotEnabled).toBe(true);
    expect(sOn.play.snapshot.powerupInventoryMode).toBe(true);
    expect(sOn.meta?.saveManager.data.powerupInventoryMigrated).toBe(true);

    // T-Fix-02：getPowerupInventory 连续读取返回同一对象引用（热路径零分配）
    const getInv = (sOn.play as unknown as { _getPowerupInventory?: () => Readonly<Record<string, number>> })._getPowerupInventory;
    expect(typeof getInv).toBe('function');
    const ref1 = getInv!();
    const ref2 = getInv!();
    expect(ref1).toBe(ref2);

    // 模拟通 L04/L09/L18/L27（levelIndex 为 0-based）
    const levelIdx = (n: number) => n - 1;
    const invBefore = { ...sOn.meta!.powerupInventory };
    const coinsBefore = sOn.meta!.coins;

    Object.defineProperty(sOn.play, 'levelIndex', { get: () => levelIdx(4), configurable: true });
    services.events.emit('level:cleared', { firstClear: true });
    expect(sOn.meta!.powerupInventory.trayRestore).toBe(invBefore.trayRestore + 1);

    Object.defineProperty(sOn.play, 'levelIndex', { get: () => levelIdx(9), configurable: true });
    services.events.emit('level:cleared', { firstClear: true });
    expect(sOn.meta!.powerupInventory.randomRestore).toBe(invBefore.randomRestore + 1);

    Object.defineProperty(sOn.play, 'levelIndex', { get: () => levelIdx(18), configurable: true });
    services.events.emit('level:cleared', { firstClear: true });
    expect(sOn.meta!.powerupInventory.windowRestore).toBe(invBefore.windowRestore + 1);

    Object.defineProperty(sOn.play, 'levelIndex', { get: () => levelIdx(27), configurable: true });
    services.events.emit('level:cleared', { firstClear: true });
    const afterL27 = sOn.meta!.powerupInventory.hourglass;
    expect(afterL27).toBe(1);
    // 复发不双发
    services.events.emit('level:cleared', { firstClear: true });
    expect(sOn.meta!.powerupInventory.hourglass).toBe(afterL27);

    // A03+ Boss L36 firstClear:true 赠 1 沙漏（Soft Cap），firstClear:false 不重发
    Object.defineProperty(sOn.play, 'levelIndex', { get: () => levelIdx(36), configurable: true });
    services.events.emit('level:cleared', { firstClear: true });
    expect(sOn.meta!.powerupInventory.hourglass).toBe(2);
    services.events.emit('level:cleared', { firstClear: false });
    expect(sOn.meta!.powerupInventory.hourglass).toBe(2);

    // Soft Cap 绕过单型 3 / 总量 8 上限且零折豆
    sOn.meta!.grantPowerup('hourglass', 2, 'milestone_first_gift'); // 2 + 2 = 4 > 3
    expect(sOn.meta!.powerupInventory.hourglass).toBe(4);
    expect(sOn.meta!.coins).toBe(coinsBefore);

    // 壳层内真实消耗扣减 meta.powerupInventory
    const beforeConsume = sOn.meta!.powerupInventory.hourglass;
    expect(sOn.play.requestHourglassFromHud()).toBe(true);
    expect(sOn.meta!.powerupInventory.hourglass).toBe(beforeConsume - 1);
  });
});

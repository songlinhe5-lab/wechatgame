/**
 * `[WXG-T-1191 · TODO-MT-05]` 正向 IAA 闭环专项单测（spec §6 Scenarios 1–5）。
 *
 * 纪律：
 * - **K-089 反假绿**：每条正向腿配阴性对照（闸门关闭 ⇒ 零广告调用 / 零扣次 / 零发豆）；
 * - **K-245 逐检查点**：断言前一律**重新取** `game.snapshot` / `shell.meta` 现值，不复用旧引用；
 * - 广告替身双轨：Node 腿走 `MockRewardedAdProvider.settle`（广播订阅链）；小游戏腿走
 *   注入式 `capabilities.ads.showRewarded/showInterstitial`（handlers 链），与生产同分派。
 *
 * Scenarios：1=结算 2× 领豆全链路与反作弊；2=材质单局试用与零存档污染；
 * 3=自然断点插屏频控矩阵（Pacer 单测 + Shell 集成）；4=全点位 AnalyticsPort 漏斗；
 * 5=Meta 存档降级与云端合并。Scenario 6（冻结常量 / 金样硬门）走仓内门禁命令。
 */

import { describe, it, expect } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  MockRewardedAdProvider,
  NullAssetProvider,
  NullAudioBackend,
  Viewport,
  createRng,
  type AdOutcome,
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { MetaState, type ClearCoinGrant } from '../src/game/meta-state.js';
import { defaultBeadsMeta, normalizeBeadsMeta, type BeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { InterstitialPacer } from '../src/game/beads-game/effects-dispatch.js';
import { AnalyticsFeature } from '../src/features/analytics-feature.js';
import { clearPanelLayout, hitClearPanel, type ClearPanelAction } from '../src/systems/clear-panel.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { failConfirmLayout } from '../src/systems/fail-panel.js';
import { metaLayout } from '../src/view/meta-view.js';
import { BEADS_AD_PLACEMENTS, BEADS_INTERSTITIAL_PLACEMENTS } from '../src/config/ad-placements.js';
import { DEFAULT_BEAD_STYLE_ID, skinHallStyleIds } from '../src/config/bead-styles/registry.js';
import {
  AD_UNAVAILABLE_HINT,
  CLEAR_DOUBLE_AD_DAILY_LIMIT,
  CLEAR_PANEL_DELAY_MS,
  FLIGHT_TRAY_TO_BOARD_MS,
  INTERSTITIAL_COOLDOWN_SEC,
  INTERSTITIAL_LEVEL_INTERVAL,
  INTERSTITIAL_MIN_CLEARS,
  MATERIAL_TRIAL_AD_DAILY_LIMIT,
  TOUCH_MIN,
} from '../src/config/tuning.js';
import type { BeadsLevelRaw } from '../src/config/levels.js';
import { simpleTestLevel, starsLedger } from './helpers.js';

const DAY_MS = 25 * 60 * 60 * 1000; // > 24h ⇒ 必跨本地日（与 clear-coins 判例同）
const START = 1_700_000_000_000;
const WAVE_SEC = (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1;
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

const SECOND_STYLE = skinHallStyleIds()[1]!;

interface IaaEvent {
  type: string;
  payload: Record<string, unknown>;
}

/** 订阅 6 条 `iaa:*` 漏斗事件（EventMap 未含新键 ⇒ 与壳层同款松类型订阅，框架零改动）。 */
function trackIaa(events: EventBus<EventMap>, sink: IaaEvent[]): void {
  const bus = events as unknown as { on: (t: string, cb: (p: unknown) => void) => () => void };
  for (const t of [
    'iaa:offer',
    'iaa:click',
    'iaa:rewarded',
    'iaa:dismissed',
    'iaa:error',
    'iaa:interstitial',
  ]) {
    bus.on(t, (p) => sink.push({ type: t, payload: p as Record<string, unknown> }));
  }
}

function baseServices(platform: NodePlatform, events: EventBus<EventMap>): GameServices {
  return {
    events,
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage: platform.createStorage(),
    rng: createRng('positive-iaa-seed'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
}

/** 步进 `game.update`（同 helpers 夹具口径）。 */
function stepper(game: BeadsGame, input: InputManager) {
  return (seconds: number, step = 1 / 60): void => {
    const n = Math.max(1, Math.round(seconds / step));
    for (let i = 0; i < n; i++) {
      input.beginFrame();
      game.update(step);
      input.endFrame(step);
    }
  };
}

/** 填满整块棋盘（不推进时钟 ⇒ 3★ 非封顶首通）。 */
function fillBoard(game: BeadsGame): void {
  const grid = game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!grid.isFillable(r, c)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(r, c));
      if (slot < 0) throw new Error(`tray full at (${r},${c})`);
      game.selectTraySlot(slot);
      if (!game.tapGridCell(r, c)) throw new Error(`place failed at (${r},${c})`);
    }
  }
}

const rectOf = (id: ClearPanelAction) =>
  clearPanelLayout({ lastLevel: false, showDoubleCoins: true }).buttons.find((b) => b.id === id)!.rect;
const center = (rect: { xMin: number; xMax: number; yMin: number; yMax: number }) => ({
  x: (rect.xMin + rect.xMax) / 2,
  y: (rect.yMin + rect.yMax) / 2,
});
const overlaps = (
  a: { xMin: number; xMax: number; yMin: number; yMax: number },
  b: { xMin: number; xMax: number; yMin: number; yMax: number },
): boolean => a.xMin < b.xMax && b.xMin < a.xMax && a.yMin < b.yMax && b.yMin < a.yMax;

// ══════════════════════════ Scenario 1 · 结算 2× 领豆（游戏层，Node 广播腿）

interface GameRig {
  readonly game: BeadsGame;
  readonly services: GameServices;
  readonly ad: MockRewardedAdProvider;
  readonly iaa: IaaEvent[];
  readonly doubleCalls: number[];
  readonly rewardedAny: { n: number };
  advance(seconds: number): void;
  clear(): void;
}

function gameRig(o: { grant?: ClearCoinGrant | null; canWatch?: boolean } = {}): GameRig {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const events = new EventBus<EventMap>();
  const services = baseServices(platform, events);
  const iaa: IaaEvent[] = [];
  trackIaa(events, iaa);
  const doubleCalls: number[] = [];
  const rewardedAny = { n: 0 };
  const game = new BeadsGame({
    saveKey: 'test.positive-iaa.play',
    levels: [simpleTestLevel()],
    noBootAssembly: true,
    armClockOnStart: true,
    // 固定发一笔「首通 20 豆、未封顶」的账（复刷封顶腿由 `grant` 覆写）。
    onClearCoins: () => (o.grant === null ? undefined : (o.grant ?? { coins: 20, reason: '首通奖励', capped: false })),
    canWatchDoubleCoinAd: () => o.canWatch ?? true,
    onDoubleClearCoins: (extra) => {
      doubleCalls.push(extra);
      return true;
    },
    onAdRewardedAny: () => {
      rewardedAny.n += 1;
    },
  });
  game.init(services);
  const advance = stepper(game, services.input);
  return {
    game,
    services,
    ad: services.rewardedAd as MockRewardedAdProvider,
    iaa,
    doubleCalls,
    rewardedAny,
    advance,
    clear(): void {
      fillBoard(game);
      advance(WAVE_SEC);
    },
  };
}

describe('Scenario 1 · 过关结算 2× 领豆全链路与反作弊（spec §6-1）', () => {
  it('普通关首通非封顶 ⇒ 快照可点 + 冻结几何 176×88（右齐 content）与四钮零重叠 + 命中门控', () => {
    const r = gameRig();
    r.clear();
    // K-245：检查点重取快照
    const snap = r.game.snapshot;
    expect(r.game.phase).toBe('level-clear');
    expect(snap.clearDoubleAvailable, '首通非封顶 ⇒ 2× 钮可见可点').toBe(true);
    expect(snap.clearDoubled).toBe(false);
    expect(snap.clearCoins, '本笔实发 = 20').toBe(20);

    const dc = rectOf('double-coins');
    // `[WXG-T-1222]` 包 3 spec §3.2-4：热区 176×88 右齐 content 右缘（旧 230×88 退场）。
    expect(dc.xMax - dc.xMin).toBe(176);
    expect(dc.yMax - dc.yMin).toBe(88);
    expect(dc.yMax - dc.yMin).toBeGreaterThanOrEqual(TOUCH_MIN);
    for (const id of ['next', 'retry', 'menu', 'replay'] as const) {
      expect(overlaps(dc, rectOf(id)), `与 ${id} 零重叠`).toBe(false);
    }
    // 命中门控（spec §3.3.2：显隐 false ⇒ 零热区）
    const c = center(dc);
    expect(hitClearPanel(c.x, c.y, { lastLevel: false, showDoubleCoins: true })).toBe('double-coins');
    expect(hitClearPanel(c.x, c.y, { lastLevel: false, showDoubleCoins: false })).not.toBe('double-coins');
    // 曝光漏斗：进 `level-clear` 当刻恰 1 条 offer
    expect(r.iaa.filter((e) => e.type === 'iaa:offer')).toEqual([
      { type: 'iaa:offer', payload: { placement: 'clear-double-coins', levelId: 'l90', coins: 20 } },
    ]);
  });

  it('看完发奖 ⇒ 精确 +N、面板 2N、翻倍后钮退场且同局二次点击无效', () => {
    const r = gameRig();
    r.clear();
    const c = center(rectOf('double-coins'));
    expect(r.game.tapDesign(c.x, c.y), '点钮拉起激励视频（不关面板）').toBe(true);
    expect(r.ad.showing).toBe(true);
    expect(r.ad.placement).toBe(BEADS_AD_PLACEMENTS.clearDoubleCoins);
    expect(r.game.phase, '⛔ 拉广告不关结算面板').toBe('level-clear');
    expect(r.iaa.some((e) => e.type === 'iaa:click' && e.payload.coins === 20)).toBe(true);

    r.ad.settle('complete');
    expect(r.doubleCalls, '发豆腿恰 1 次，额 = 本笔实发 20').toEqual([20]);
    const snap = r.game.snapshot; // K-245 重取
    expect(snap.clearCoins, '面板显翻倍后总额 2N').toBe(40);
    expect(snap.clearDoubled).toBe(true);
    expect(snap.clearDoubleAvailable, '已翻倍 ⇒ 钮退场').toBe(false);
    expect(r.rewardedAny.n, 'onAdRewardedAny 通知插屏冷却重置').toBe(1);
    expect(r.iaa.some((e) => e.type === 'iaa:rewarded' && e.payload.coins === 20)).toBe(true);

    // 阴性对照（K-089）：同局二次点击无效
    expect(r.game.requestDoubleCoins()).toBe(false);
    expect(r.game.tapDesign(c.x, c.y), '钮已无热区 ⇒ 不消费').toBe(false);
    expect(r.doubleCalls.length).toBe(1);
  });

  it('未看完关闭 ⇒ 零发豆零扣态、按钮保留可重试；报错腿记 iaa:error', () => {
    const r = gameRig();
    r.clear();
    expect(r.game.requestDoubleCoins()).toBe(true);
    r.ad.settle('skip');
    expect(r.doubleCalls, '未看完 ⇒ 零发豆').toEqual([]);
    const snap = r.game.snapshot;
    expect(snap.clearDoubled).toBe(false);
    expect(snap.clearCoins, '豆额未变').toBe(20);
    expect(snap.clearDoubleAvailable, '钮保留可重试').toBe(true);
    // 重试成功
    expect(r.game.requestDoubleCoins()).toBe(true);
    r.ad.settle('error');
    expect(r.doubleCalls).toEqual([]);
    expect(
      r.iaa.some((e) => e.type === 'iaa:error' && e.payload.placement === 'clear-double-coins'),
      '报错腿记 iaa:error',
    ).toBe(true);
    expect(r.game.snapshot.clearDoubleAvailable, '报错后仍可重试').toBe(true);
  });

  it('封顶 / 禅意 / 日限耗尽 ⇒ clearDoubleAvailable=false 且点击热区无效', () => {
    // 复刷封顶腿
    const capped = gameRig({ grant: { coins: 2, reason: '复刷（今日已达上限）', capped: true } });
    capped.clear();
    expect(capped.game.snapshot.clearDoubleAvailable).toBe(false);
    const cc = center(rectOf('double-coins'));
    expect(capped.game.tapDesign(cc.x, cc.y)).toBe(false);
    expect(capped.doubleCalls).toEqual([]);
    expect(capped.ad.showing, '⛔ 不露假入口').toBe(false);

    // 禅意腿（zen 结算零发豆 ⇒ 天然不可点）
    const zen = gameRig();
    zen.game.startZenLevel(0);
    fillBoard(zen.game);
    zen.advance(WAVE_SEC);
    expect(zen.game.phase).toBe('level-clear');
    expect(zen.game.snapshot.clearDoubleAvailable).toBe(false);

    // 日限耗尽腿（壳层闸门 = false）
    const spent = gameRig({ canWatch: false });
    spent.clear();
    expect(spent.game.snapshot.clearDoubleAvailable).toBe(false);
    expect(spent.game.requestDoubleCoins()).toBe(false);
    expect(spent.ad.showing).toBe(false);
  });

  it('无发豆账（onClearCoins 缺省 ⇒ null）⇒ 零曝光零入口', () => {
    const r = gameRig({ grant: null });
    r.clear();
    expect(r.game.snapshot.clearDoubleAvailable).toBe(false);
    expect(r.iaa.filter((e) => e.type === 'iaa:offer')).toHaveLength(0);
  });
});

// ══════════════════════════ Scenario 1 尾 · Meta 日计数（2× 领豆 / 试用共享腿）

interface MetaRig {
  meta: MetaState;
  storage: ReturnType<NodePlatform['createStorage']>;
  advance(ms: number): void;
}

function metaRig(seed?: Partial<BeadsMeta>): MetaRig {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  if (seed) storage.set('test.positive-iaa.meta', JSON.stringify({ ...defaultBeadsMeta(), ...seed }));
  const now = { t: START };
  const meta = new MetaState({
    storage,
    clock: () => now.t,
    metaKey: 'test.positive-iaa.meta',
  });
  return { meta, storage, advance: (ms) => (now.t += ms) };
}

describe('Scenario 1/2 · Meta 日计数与反作弊（spec §6-1 末段）', () => {
  it('grantDoubleClearCoins：扣次 + 加豆 + 落盘，⛔ 不动 replayCoinsToday；用尽后拒绝；跨日恢复', () => {
    const r = metaRig();
    // 先刷一笔复刷豆，留档对照
    r.meta.grantClearCoins(3, false, 3);
    const rawBefore = JSON.parse(r.storage.get('test.positive-iaa.meta')!) as Record<string, unknown>;
    const replayBefore = rawBefore.replayCoinsToday;
    expect(replayBefore).toBeGreaterThan(0);

    const coinsBefore = r.meta.coins;
    expect(r.meta.doubleCoinAdsLeft).toBe(CLEAR_DOUBLE_AD_DAILY_LIMIT);
    expect(r.meta.grantDoubleClearCoins(20)).toBe(true);
    expect(r.meta.coins).toBe(coinsBefore + 20);
    expect(r.meta.doubleCoinAdsLeft).toBe(CLEAR_DOUBLE_AD_DAILY_LIMIT - 1);
    const rawAfter = JSON.parse(r.storage.get('test.positive-iaa.meta')!) as Record<string, unknown>;
    expect(rawAfter.replayCoinsToday, '2× 豆绝不进复刷日上限').toBe(replayBefore);
    expect(rawAfter.doubleCoinAdToday).toBe(1);

    // 非法入参腿
    expect(r.meta.grantDoubleClearCoins(0)).toBe(false);
    expect(r.meta.grantDoubleClearCoins(-5)).toBe(false);

    for (let i = 0; i < CLEAR_DOUBLE_AD_DAILY_LIMIT - 1; i++) expect(r.meta.grantDoubleClearCoins(1)).toBe(true);
    expect(r.meta.canWatchDoubleCoinAd, '日限用尽').toBe(false);
    expect(r.meta.grantDoubleClearCoins(1)).toBe(false);

    r.advance(DAY_MS);
    expect(r.meta.doubleCoinAdsLeft, '跨本地日归零恢复').toBe(CLEAR_DOUBLE_AD_DAILY_LIMIT);
  });

  it('consumeMaterialTrialAd：3→0 用尽拒绝 + 跨日恢复；重开 MetaState 读回当日计数', () => {
    const r = metaRig();
    expect(r.meta.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT);
    expect(r.meta.consumeMaterialTrialAd()).toBe(true);
    expect(r.meta.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT - 1);
    expect(r.meta.consumeMaterialTrialAd()).toBe(true);
    expect(r.meta.consumeMaterialTrialAd()).toBe(true);
    expect(r.meta.canWatchMaterialTrialAd, '日限用尽 ⇒ 拦截').toBe(false);
    expect(r.meta.consumeMaterialTrialAd()).toBe(false);
    r.advance(DAY_MS);
    expect(r.meta.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT);

    // 落盘续读（同 storage 重开）
    const r2 = metaRig();
    r2.meta.consumeMaterialTrialAd();
    const reopened = new MetaState({
      storage: r2.storage,
      clock: () => START,
      metaKey: 'test.positive-iaa.meta',
    });
    expect(reopened.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT - 1);
  });
});

// ══════════════════════════ 壳层替身（小游戏宿主：注入式 AdService）

interface FakeAds {
  readonly ads: {
    isPlacementEnabled(p: string): boolean;
    preload(_p: string): void;
    showRewarded(p: string): Promise<AdOutcome>;
    showInterstitial(p: string): Promise<boolean>;
    destroy(): void;
  };
  readonly rewardedCalls: string[];
  readonly interstitialCalls: string[];
  settleRewarded(outcome: AdOutcome): void;
  settleInterstitial(shown: boolean): void;
  rejectInterstitial(): void;
}

function fakeAds(): FakeAds {
  const rewardedCalls: string[] = [];
  const interstitialCalls: string[] = [];
  const pendingR: Array<(o: AdOutcome) => void> = [];
  const pendingI: Array<{ ok: (b: boolean) => void; err: () => void }> = [];
  return {
    rewardedCalls,
    interstitialCalls,
    ads: {
      isPlacementEnabled: () => true,
      preload: () => {},
      showRewarded: (p: string) =>
        new Promise<AdOutcome>((res) => {
          rewardedCalls.push(p);
          pendingR.push(res);
        }),
      showInterstitial: (p: string) =>
        new Promise<boolean>((ok, err) => {
          interstitialCalls.push(p);
          pendingI.push({ ok, err });
        }),
      destroy: () => {},
    },
    settleRewarded: (o) => pendingR.shift()?.(o),
    settleInterstitial: (b) => pendingI.shift()?.ok(b),
    rejectInterstitial: () => pendingI.shift()?.err(),
  };
}

interface ShellRig {
  readonly shell: BeadsShell;
  readonly ads: FakeAds;
  /** 广播腿替身（`!isMiniGame` 宿主唯一收口通道；小游戏 rig 也在册但不走它）。 */
  readonly mockAd: MockRewardedAdProvider;
  readonly iaa: IaaEvent[];
  readonly tracks: { event: string; params?: Readonly<Record<string, unknown>> }[];
  readonly storage: ReturnType<NodePlatform['createStorage']>;
  readonly now: { t: number };
  readonly levels: BeadsLevelRaw[];
  advance(seconds: number): void;
  clearCurrent(): void;
  tapNext(): void;
}

const SHELL_META_KEY = 'test.positive-iaa.shell.meta';
const SHELL_PLAY_KEY = 'test.positive-iaa.shell.play';

function shellRig(
  o: {
    levelCount?: number;
    seedMeta?: Partial<BeadsMeta>;
    seedStars?: number[];
    initialScreen?: 'play' | 'menu';
    /** false = 非小游戏宿主（Web harness / Node）⇒ 激励走 `services.rewardedAd` 广播腿（T-Fix-02）。 */
    miniGame?: boolean;
  } = {},
): ShellRig {
  const levels: BeadsLevelRaw[] = [];
  const n = o.levelCount ?? 2;
  for (let i = 0; i < n; i++) levels.push(simpleTestLevel({ id: 900 + i }));
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  if (o.seedMeta) {
    storage.set(SHELL_META_KEY, JSON.stringify({ ...defaultBeadsMeta(), ...o.seedMeta }));
  }
  if (o.seedStars) {
    storage.set(
      SHELL_PLAY_KEY,
      JSON.stringify({ ...defaultBeadsSave(), starsByUid: starsLedger(o.seedStars, levels) }),
    );
  }
  const events = new EventBus<EventMap>();
  const ads = fakeAds();
  const tracks: ShellRig['tracks'] = [];
  const services = {
    ...baseServices(platform, events),
    storage,
    ...(o.miniGame === false
      ? {
          // 非小游戏宿主：platform.info 原值（isMiniGame=false）+ 无 capabilities.ads ⇒ handlers 被丢，
          // 收口只剩 init 的 `services.rewardedAd` 广播订阅（T-Fix-02 被测面）。
          rewardedAdAvailable: true,
          capabilities: {
            analytics: {
              track: (event: string, params?: Readonly<Record<string, unknown>>) => tracks.push({ event, params }),
              reportError: () => {},
            },
          },
        }
      : {
          platform: { ...platform.info, isMiniGame: true },
          rewardedAdAvailable: true,
          capabilities: {
            ads: ads.ads,
            analytics: {
              track: (event: string, params?: Readonly<Record<string, unknown>>) => tracks.push({ event, params }),
              reportError: () => {},
            },
          },
        }),
  } as unknown as GameServices;
  const iaa: IaaEvent[] = [];
  trackIaa(events, iaa);
  const now = { t: START };
  const shell = createBeadsShell({
    clock: () => now.t,
    metaKey: SHELL_META_KEY,
    play: { saveKey: SHELL_PLAY_KEY, levels, armClockOnStart: true, noBootAssembly: true },
    ...(o.initialScreen ? { initialScreen: o.initialScreen } : {}),
  });
  shell.init(services);
  const rig: ShellRig = {
    shell,
    ads,
    mockAd: services.rewardedAd as MockRewardedAdProvider,
    iaa,
    tracks,
    storage,
    now,
    levels,
    advance(seconds: number): void {
      const step = 1 / 60;
      const n2 = Math.max(1, Math.round(seconds / step));
      for (let i = 0; i < n2; i++) shell.update(step);
    },
    clearCurrent(): void {
      fillBoard(shell.play);
      rig.advance(WAVE_SEC);
    },
    tapNext(): void {
      const c = center(rectOf('next'));
      shell.play.tapDesign(c.x, c.y);
    },
  };
  return rig;
}

const tapMetaCenter = (shell: BeadsShell, overlay: 'none' | 'skins' | 'skin-confirm', id: string, slot?: number): boolean => {
  const b = metaLayout(overlay).buttons.find(
    (btn) => btn.id === id && (slot === undefined || btn.slot === slot),
  )!;
  return shell.tapMeta(b.box.x + b.box.w / 2, b.box.y + b.box.h / 2);
};

// ══════════════════════════ Scenario 2 · 材质单局试用与零存档污染

describe('Scenario 2 · 高阶材质单局免费试用与零存档污染（spec §6-2）', () => {
  it('skin-confirm(buy) 三钮 ≥146×88 互不重叠；看完试用 ⇒ 扣次 + 纯内存体验态，存档零变动', async () => {
    const r = shellRig({ initialScreen: 'menu', seedMeta: { coins: 0 } });
    expect(tapMetaCenter(r.shell, 'none', 'open-skins')).toBe(true);
    expect(r.shell.overlay).toBe('skins');
    expect(tapMetaCenter(r.shell, 'skins', 'skin-tap', 1)).toBe(true);
    expect(r.shell.overlay).toBe('skin-confirm');
    expect(
      r.iaa.some((e) => e.type === 'iaa:offer' && e.payload.placement === 'material-trial' && e.payload.styleId === SECOND_STYLE),
      'buy 态开框 ⇒ 试用曝光 1 条',
    ).toBe(true);

    const btns = metaLayout('skin-confirm').buttons.filter((b) =>
      ['skin-confirm-cancel', 'skin-confirm-trial', 'skin-confirm-ok'].includes(b.id),
    );
    expect(btns.map((b) => b.id).sort()).toEqual(['skin-confirm-cancel', 'skin-confirm-ok', 'skin-confirm-trial']);
    for (const b of btns) {
      expect(b.box.w).toBeGreaterThanOrEqual(146);
      expect(b.box.h).toBeGreaterThanOrEqual(TOUCH_MIN);
    }
    for (let i = 0; i < btns.length; i++) {
      for (let j = i + 1; j < btns.length; j++) {
        const a = btns[i]!.box;
        const c2 = btns[j]!.box;
        expect(
          a.x < c2.x + c2.w && c2.x < a.x + a.w && a.y < c2.y + c2.h && c2.y < a.y + a.h,
          `${btns[i]!.id} × ${btns[j]!.id} 零重叠`,
        ).toBe(false);
      }
    }

    const metaRawBefore = r.storage.get(SHELL_META_KEY);
    const playRawBefore = r.storage.get(SHELL_PLAY_KEY);
    expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial')).toBe(true);
    expect(r.ads.rewardedCalls).toEqual([BEADS_AD_PLACEMENTS.materialTrial]);
    r.ads.settleRewarded({ status: 'rewarded' });
    await flush();

    expect(r.shell.meta!.materialTrialAdsLeft, '3→2 扣次').toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT - 1);
    expect(r.shell.play.trialBeadStyle).toBe(SECOND_STYLE);
    expect(r.shell.play.activeBeadStyle).toBe(SECOND_STYLE);
    expect(r.shell.meta!.ownsBeadStyle(SECOND_STYLE), '⛔ 未入拥有集').toBe(false);
    expect(r.shell.overlay, '发奖后收弹窗回装扮馆').toBe('skins');
    expect(
      r.iaa.some((e) => e.type === 'iaa:rewarded' && e.payload.placement === 'material-trial'),
    ).toBe(true);

    // 零存档污染（K-089 阴性对照）：settings.beadStyle 与 ownedBeadStyleIds 逐字节不变
    const metaAfter = JSON.parse(r.storage.get(SHELL_META_KEY)!) as Record<string, unknown>;
    const metaBefore = JSON.parse(metaRawBefore!) as Record<string, unknown>;
    expect(metaAfter.ownedBeadStyleIds).toEqual(metaBefore.ownedBeadStyleIds);
    expect(metaAfter.materialTrialAdToday, '仅日计数落盘').toBe(1);
    const playAfter = JSON.parse(r.storage.get(SHELL_PLAY_KEY)!) as { settings: { beadStyle: string } };
    const playBefore = JSON.parse(playRawBefore!) as { settings: { beadStyle: string } };
    expect(playAfter.settings.beadStyle, '⛔ 试用不写 settings.beadStyle').toBe(playBefore.settings.beadStyle);
    expect(playAfter.settings.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);
  });

  it('进普通关 ⇒ 快照/渲染切体验面；下一关 / 重玩 / 回菜单三条离局腿自动回退', async () => {
    const r = shellRig({ levelCount: 3, initialScreen: 'menu', seedMeta: { coins: 0 } });
    const grantTrial = async (): Promise<void> => {
      r.shell.showMenu(); // 试用入口在主菜单装扮馆 ⇒ 先回菜单
      tapMetaCenter(r.shell, 'none', 'open-skins');
      tapMetaCenter(r.shell, 'skins', 'skin-tap', 1);
      tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial');
      r.ads.settleRewarded({ status: 'rewarded' });
      await flush();
      // 发奖腿已自动收弹窗（spec §3.4.2）⇒ 直接离馆，⛔ 不再补点 cancel。
    };

    // 腿 A：过关点「下一关」回退
    await grantTrial();
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.snapshot.beadStyle, '盘面即体验材质').toBe(SECOND_STYLE);
    r.clearCurrent();
    expect(r.shell.play.snapshot.clearDoubleAvailable).toBe(true); // 顺带：试用不影响 2× 入口
    r.tapNext();
    expect(r.shell.play.trialBeadStyle, '下一关 ⇒ 回退').toBeNull();
    expect(r.shell.play.snapshot.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);

    // 腿 B：结算页点「重玩」回退
    await grantTrial();
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.trialBeadStyle).toBe(SECOND_STYLE);
    r.clearCurrent();
    expect(r.shell.play.retryLevel(), '重玩腿需处结算相位').toBe(true);
    expect(r.shell.play.trialBeadStyle, '重玩 ⇒ 回退').toBeNull();

    // 腿 C：回主菜单回退
    expect(r.shell.play.snapshot.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);
    await grantTrial();
    expect(r.shell.startGame()).toBe(true);
    r.shell.showMenu();
    expect(r.shell.play.trialBeadStyle, '回菜单 ⇒ 回退').toBeNull();
    expect(r.shell.meta!.materialTrialAdsLeft, '三腿共扣 3 次').toBe(0);
  });

  it('菜单看试用未进关 ⇒ 不被装配/切态误清（_trialArmedInRun 保护）；进禅意不消费不激活', async () => {
    const r = shellRig({ initialScreen: 'menu', seedMeta: { coins: 0 } });
    tapMetaCenter(r.shell, 'none', 'open-skins');
    tapMetaCenter(r.shell, 'skins', 'skin-tap', 1);
    tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial');
    r.ads.settleRewarded({ status: 'rewarded' });
    await flush();
    expect(r.shell.play.trialBeadStyle).toBe(SECOND_STYLE);
    expect(r.shell.meta!.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT - 1);

    // 禅意局：不激活（activeBeadStyle 恒等设置值）、不消费（体验卡仍在）
    r.shell.play.startZenLevel(0);
    expect(r.shell.play.trialBeadStyle, '进禅意不消费体验卡').toBe(SECOND_STYLE);
    expect(r.shell.play.activeBeadStyle, '禅意不激活试用面').toBe(DEFAULT_BEAD_STYLE_ID);
    expect(r.shell.play.snapshot.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);
    r.shell.showMenu();
    expect(r.shell.play.trialBeadStyle, '禅意离局也不误清').toBe(SECOND_STYLE);

    // 回普通关 ⇒ 重新生效并在离局时回退
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.snapshot.beadStyle).toBe(SECOND_STYLE);
    r.shell.showMenu();
    expect(r.shell.play.trialBeadStyle).toBeNull();
  });

  it('已拥有(equip 态)不响应试用；日限用尽拦截且零广告调用', async () => {
    // equip 腿
    const owned = shellRig({
      initialScreen: 'menu',
      seedMeta: { coins: 0, ownedBeadStyleIds: [DEFAULT_BEAD_STYLE_ID, SECOND_STYLE] },
    });
    tapMetaCenter(owned.shell, 'none', 'open-skins');
    tapMetaCenter(owned.shell, 'skins', 'skin-tap', 1);
    expect(owned.shell.overlay).toBe('skin-confirm');
    expect(owned.shell.meta!.canWatchMaterialTrialAd).toBe(true); // 日限仍在 ⇒ 拦截只可能来自 equip 态
    expect(tapMetaCenter(owned.shell, 'skin-confirm', 'skin-confirm-trial')).toBe(false);
    expect(owned.ads.rewardedCalls, 'equip 态 ⇒ 零广告调用').toEqual([]);
    expect(owned.shell.play.trialBeadStyle).toBeNull();

    // 日限用尽腿（同 rig 连看 3 次后第 4 次拦截）
    const r = shellRig({ initialScreen: 'menu', seedMeta: { coins: 0 } });
    for (let i = 0; i < MATERIAL_TRIAL_AD_DAILY_LIMIT; i++) {
      tapMetaCenter(r.shell, 'none', 'open-skins');
      tapMetaCenter(r.shell, 'skins', 'skin-tap', 1);
      expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial')).toBe(true);
      r.ads.settleRewarded({ status: 'rewarded' });
      await flush();
      expect(r.shell.meta!.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT - 1 - i);
      // 体验卡未进关即离馆 ⇒ 内存态仍在；同款拦截门要求先清（本用例只测日限腿）。
      r.shell.play.clearTrialBeadStyle();
      r.shell.showMenu();
    }
    tapMetaCenter(r.shell, 'none', 'open-skins');
    tapMetaCenter(r.shell, 'skins', 'skin-tap', 1);
    expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial'), '用尽 ⇒ 拦截').toBe(false);
    expect(r.ads.rewardedCalls).toHaveLength(MATERIAL_TRIAL_AD_DAILY_LIMIT);
  });

  it('暂停重开 / 失败重试 / 局内直跳 三条回退腿即时清体验态（T-Fix-01，spec Q2=A）', async () => {
    const r = shellRig({ levelCount: 3, initialScreen: 'menu', seedMeta: { coins: 0 } });
    const grantTrial = async (): Promise<void> => {
      r.shell.showMenu();
      tapMetaCenter(r.shell, 'none', 'open-skins');
      tapMetaCenter(r.shell, 'skins', 'skin-tap', 1);
      tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial');
      r.ads.settleRewarded({ status: 'rewarded' });
      await flush();
    };

    // 腿 D：暂停重开（paused → restart 钮）
    await grantTrial();
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.snapshot.beadStyle, '重开前盘面 = 体验面').toBe(SECOND_STYLE);
    (r.shell.play as unknown as { _requestPause(intent: 'manual'): void })._requestPause('manual');
    expect(r.shell.play.phase).toBe('paused');
    const rp = pausePanelLayout('normal').buttons.find((b) => b.id === 'restart')!;
    expect(
      r.shell.play.tapDesign((rp.rect.xMin + rp.rect.xMax) / 2, (rp.rect.yMin + rp.rect.yMax) / 2),
      '暂停面板 restart 命中',
    ).toBe(true);
    expect(r.shell.play.snapshot.failConfirming).toBe(true);
    const yesRect = failConfirmLayout().buttons.find((b) => b.id === 'confirm-yes')!.rect;
    expect(
      r.shell.play.tapDesign((yesRect.xMin + yesRect.xMax) / 2, (yesRect.yMin + yesRect.yMax) / 2),
      '确认重玩命中',
    ).toBe(true);
    expect(r.shell.play.phase).toBe('playing');
    const snapD = r.shell.play.snapshot; // K-245 检查点重取
    expect(r.shell.play.trialBeadStyle, '暂停重开 ⇒ 回退（⛔ 不可无限白嫖）').toBeNull();
    expect(snapD.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);

    // 腿 E：失败重试（game-over → retryLevel）
    await grantTrial();
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.trialBeadStyle).toBe(SECOND_STYLE);
    r.advance(301); // simpleTestLevel time=300 ⇒ 超时进失败相位
    expect(r.shell.play.phase).toBe('game-over');
    expect(r.shell.play.retryLevel()).toBe(true);
    const snapE = r.shell.play.snapshot; // K-245 重取
    expect(r.shell.play.trialBeadStyle, '失败重试 ⇒ 回退').toBeNull();
    expect(snapE.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);

    // 腿 F：局内直跳（goToLevel）
    await grantTrial();
    expect(r.shell.startGame()).toBe(true);
    expect(r.shell.play.trialBeadStyle).toBe(SECOND_STYLE);
    r.shell.play.goToLevel(1);
    const snapF = r.shell.play.snapshot; // K-245 重取
    expect(r.shell.play.trialBeadStyle, '局内直跳 ⇒ 即时回退').toBeNull();
    expect(snapF.beadStyle).toBe(DEFAULT_BEAD_STYLE_ID);
  });

  it('关闭(skip)/报错(error) ⇒ 零扣次零设态、弹窗保留可重试', async () => {
    const r = shellRig({ initialScreen: 'menu', seedMeta: { coins: 0 } });
    tapMetaCenter(r.shell, 'none', 'open-skins');
    tapMetaCenter(r.shell, 'skins', 'skin-tap', 1);
    expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial')).toBe(true);
    r.ads.settleRewarded({ status: 'skipped' });
    await flush();
    expect(r.shell.meta!.materialTrialAdsLeft, '未看完 ⇒ 零扣次').toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT);
    expect(r.shell.play.trialBeadStyle).toBeNull();
    expect(r.shell.overlay, '弹窗保留可重试').toBe('skin-confirm');
    expect(
      r.iaa.some((e) => e.type === 'iaa:dismissed' && e.payload.placement === 'material-trial'),
    ).toBe(true);

    expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial')).toBe(true);
    r.ads.settleRewarded({ status: 'error', message: 'mock' });
    await flush();
    expect(r.shell.meta!.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT);
    expect(r.shell.play.trialBeadStyle).toBeNull();
    expect(r.iaa.some((e) => e.type === 'iaa:error' && e.payload.placement === 'material-trial')).toBe(true);
  });

  it('非小游戏宿主广播腿 ⇒ skin-confirm-trial（skip/error/complete）与 stamina-refill 全收口（T-Fix-02）', async () => {
    const r = shellRig({ initialScreen: 'menu', seedMeta: { coins: 0, staminaCur: 0 }, miniGame: false });
    const mockAd = r.mockAd;
    expect(r.shell.meta!.stamina, '0 心种子（加心腿前置）').toBe(0);

    // skip 腿：广播 onClose 收口 ⇒ 零扣次零设态、弹窗保留、pending 已解锁可重试
    expect(tapMetaCenter(r.shell, 'none', 'open-skins')).toBe(true);
    expect(tapMetaCenter(r.shell, 'skins', 'skin-tap', 1)).toBe(true);
    expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial')).toBe(true);
    expect(mockAd.showing, '非小游戏宿主 ⇒ 广播腿真实拉起').toBe(true);
    expect(mockAd.placement).toBe(BEADS_AD_PLACEMENTS.materialTrial);
    mockAd.settle('skip');
    await flush();
    expect(r.shell.meta!.materialTrialAdsLeft, '未看完 ⇒ 零扣次').toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT);
    expect(r.shell.play.trialBeadStyle).toBeNull();
    expect(r.shell.overlay, '弹窗保留可重试').toBe('skin-confirm');
    expect(r.iaa.some((e) => e.type === 'iaa:dismissed' && e.payload.placement === 'material-trial')).toBe(true);

    // error 腿：pending 已解锁 ⇒ 可再点；报错零扣次
    expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial'), 'skip 后 pending 已清 ⇒ 可重试').toBe(true);
    mockAd.settle('error');
    await flush();
    expect(r.shell.meta!.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT);
    expect(r.iaa.some((e) => e.type === 'iaa:error' && e.payload.placement === 'material-trial')).toBe(true);

    // complete 腿：广播 onRewarded 收口 ⇒ 扣次 + 设体验态 + 收窗回馆（⛔ 修复前此处永久锁死）
    expect(tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial')).toBe(true);
    mockAd.settle('complete');
    await flush();
    expect(r.shell.meta!.materialTrialAdsLeft, '广播腿扣次 3→2').toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT - 1);
    expect(r.shell.play.trialBeadStyle).toBe(SECOND_STYLE);
    expect(r.shell.overlay, '发奖收窗回装扮馆').toBe('skins');
    expect(r.iaa.some((e) => e.type === 'iaa:rewarded' && e.payload.placement === 'material-trial')).toBe(true);
    // complete 同步补发的 onClose 不得二次消费（单飞守卫）⇒ 计数不再变
    expect(r.shell.meta!.materialTrialAdsLeft).toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT - 1);

    // 菜单 stamina-refill 广播腿：0 心 startGame → 拉加心位 → complete 发心 + 漏斗
    r.shell.showMenu();
    expect(r.shell.startGame()).toBe(false);
    expect(mockAd.placement).toBe(BEADS_AD_PLACEMENTS.staminaRefill);
    expect(r.iaa.some((e) => e.type === 'iaa:click' && e.payload.placement === 'stamina-refill')).toBe(true);
    mockAd.settle('complete');
    await flush();
    expect(r.shell.meta!.stamina, '广播腿发奖加心').toBeGreaterThan(0);
    expect(r.iaa.some((e) => e.type === 'iaa:rewarded' && e.payload.placement === 'stamina-refill')).toBe(true);
    expect(r.shell.startGame(), '加心后入局成功 ⇒ refill pending 已解锁').toBe(true);
  });
});

// ══════════════════════════ Scenario 3 · 自然断点插屏频控矩阵

describe('Scenario 3 · InterstitialPacer 纯频控单测（spec §6-3 上半）', () => {
  it('三门顺序裁决：newbie → interval → cooldown → allowed；markShown/recordRewardedAd 重置冷却', () => {
    const now = { t: 0 };
    // 注入 totalClears=2 ⇒ 首验新手门（⛔ 从 0 累加会先撞间隔门，三门不可分序）。
    const p = new InterstitialPacer({ clock: () => now.t, totalClears: INTERSTITIAL_MIN_CLEARS - 1 });
    expect(p.evaluate()).toEqual({ allowed: false, reason: 'newbie' });
    // 间隔门
    p.recordNormalClear(); // total=3=MIN_CLEARS，sinceLast=1
    expect(p.evaluate()).toEqual({ allowed: false, reason: 'interval' });
    // 放行
    p.recordNormalClear(); // sinceLast=2=LEVEL_INTERVAL
    expect(p.evaluate()).toEqual({ allowed: true });
    // 展示后：间隔 + 冷却双门（先按间隔判）
    p.markShown();
    p.recordNormalClear();
    expect(p.evaluate()).toEqual({ allowed: false, reason: 'interval' });
    p.recordNormalClear();
    expect(p.evaluate()).toEqual({ allowed: false, reason: 'cooldown' });
    // 冷却满足前刚看完任意激励 ⇒ 冷却即刻重置（杜绝连看双广告）
    now.t = (INTERSTITIAL_COOLDOWN_SEC - 10) * 1000;
    p.recordRewardedAd(); // lastAdMs = 170s
    p.recordNormalClear();
    p.recordNormalClear();
    expect(p.evaluate(), '170s+2 局 ⇒ 距任意激励 < 180s ⇒ 仍 cooldown').toEqual({
      allowed: false,
      reason: 'cooldown',
    });
    now.t = (INTERSTITIAL_COOLDOWN_SEC - 10 + INTERSTITIAL_COOLDOWN_SEC + 1) * 1000;
    expect(p.evaluate(), '距上次激励 > 180s ⇒ 放行').toEqual({ allowed: true });
  });

  it('注入初始 totalClears（星账口径）⇒ 新 session 不重置新手保护；默认阈值 = §3.11 冻结常量', () => {
    const now = { t: 0 };
    const seeded = new InterstitialPacer({ clock: () => now.t, totalClears: INTERSTITIAL_MIN_CLEARS });
    seeded.recordNormalClear();
    seeded.recordNormalClear();
    expect(seeded.evaluate(), '账号历史已达标 ⇒ 只看间隔门').toEqual({ allowed: true });
    // 冻结常量锚（数值漂移先看这里）
    expect(INTERSTITIAL_MIN_CLEARS).toBe(9);
    expect(INTERSTITIAL_LEVEL_INTERVAL).toBe(2);
    expect(INTERSTITIAL_COOLDOWN_SEC).toBe(180);
  });
});

describe('Scenario 3 · BeadsShell 集成（spec §6-3 下半）', () => {
  it('新手前 2 关：下一关/回主界面 ⇒ 零插屏（reason=newbie），评估事件照记', () => {
    const r = shellRig({ levelCount: 3, initialScreen: 'play' });
    r.clearCurrent();
    r.tapNext();
    expect(r.ads.interstitialCalls, '新手期 ⇒ showInterstitial 零调用').toEqual([]);
    expect(
      r.iaa.some((e) => e.type === 'iaa:interstitial' && e.payload.shown === false && e.payload.reason === 'newbie' && e.payload.trigger === 'after-clear'),
    ).toBe(true);
    // 回主界面腿（menu-from-clear）
    r.clearCurrent();
    r.shell.showMenu();
    expect(r.ads.interstitialCalls).toEqual([]);
    expect(
      r.iaa.some((e) => e.type === 'iaa:interstitial' && e.payload.trigger === 'menu-from-clear' && e.payload.reason === 'newbie'),
    ).toBe(true);
  });

  it('满 9 关矩阵：interval → allowed 展示 → markShown 后 cooldown；拒绝/失败流转不阻断', async () => {
    const r = shellRig({
      levelCount: 10,
      initialScreen: 'play',
      seedStars: [3, 3, 3, 3, 3, 3, 3, 3, 3, 0],
    });
    // totalClears 初值 = 9（星账，已达 §3.11 v2.36 新手保护门槛）；第 1 关过关 ⇒ sinceLast=1 → interval
    r.clearCurrent();
    r.tapNext();
    expect(r.ads.interstitialCalls).toEqual([]);
    expect(r.iaa.at(-1)?.payload.reason).toBe('interval');
    // 第 2 关过关 ⇒ sinceLast=2 → allowed → 展示成功
    r.clearCurrent();
    r.tapNext();
    expect(r.ads.interstitialCalls).toEqual([BEADS_INTERSTITIAL_PLACEMENTS.naturalBreak]);
    r.ads.settleInterstitial(true);
    await flush();
    expect(r.iaa.some((e) => e.type === 'iaa:interstitial' && e.payload.shown === true && e.payload.reason === 'shown')).toBe(true);
    // markShown 后：第 3 关 → interval；末关（通关腿）→ cooldown
    r.clearCurrent();
    r.tapNext();
    expect(r.ads.interstitialCalls).toHaveLength(1);
    expect(r.iaa.at(-1)?.payload.reason).toBe('interval');
    r.shell.play.goToLevel(9); // 跳到关表末关（levelCount = 10）
    r.clearCurrent(); // 末关 → finish
    r.tapNext();
    expect(r.shell.play.phase, '插屏评估不得阻断通关流转').toBe('finish');
    expect(r.ads.interstitialCalls).toHaveLength(1);
    expect(r.iaa.at(-1)?.payload.reason).toBe('cooldown');

    // 冷却已过 + 展示返回 false ⇒ reason=unavailable、流转照常
    r.now.t += (INTERSTITIAL_COOLDOWN_SEC + 1) * 1000;
    r.shell.play.restartRun();
    r.clearCurrent();
    r.tapNext();
    expect(r.ads.interstitialCalls).toHaveLength(2);
    r.ads.settleInterstitial(false);
    await flush();
    expect(r.iaa.at(-1)?.payload).toMatchObject({ shown: false, reason: 'unavailable' });
    expect(r.shell.play.phase, '展示失败 ⇒ 照常进下一关').toBe('playing');
    // reject 腿
    r.clearCurrent();
    r.tapNext();
    expect(r.ads.interstitialCalls).toHaveLength(3);
    r.ads.rejectInterstitial();
    await flush();
    expect(r.iaa.at(-1)?.payload).toMatchObject({ shown: false, reason: 'unavailable' });
    expect(r.shell.play.phase).toBe('playing');
  });

  it('禅意过关 / 失败页回菜单 / 暂停回菜单 ⇒ 绝对零插屏评估', () => {
    const r = shellRig({ levelCount: 3, initialScreen: 'play', seedStars: [3, 3, 3] });
    const before = r.iaa.filter((e) => e.type === 'iaa:interstitial').length;
    // 禅意过关 + 回展厅
    r.shell.play.startZenLevel(0);
    fillBoard(r.shell.play);
    r.advance(WAVE_SEC);
    expect(r.shell.play.phase).toBe('level-clear');
    r.shell.showMenu();
    // 失败页回菜单
    expect(r.shell.startGame()).toBe(true);
    r.advance(301); // simpleTestLevel time=300 ⇒ 超时
    expect(r.shell.play.phase).toBe('game-over');
    r.shell.showMenu();
    // 暂停回菜单（`_requestPause` 为私有腿 ⇒ 同 `pinIdentityCamera` 判例走受控 cast）
    expect(r.shell.startGame()).toBe(true);
    (r.shell.play as unknown as { _requestPause(intent: 'manual'): void })._requestPause('manual');
    expect(r.shell.play.phase).toBe('paused');
    r.shell.showMenu();
    expect(
      r.iaa.filter((e) => e.type === 'iaa:interstitial').length,
      '三条免疫腿 ⇒ 零评估零事件',
    ).toBe(before);
    expect(r.ads.interstitialCalls).toEqual([]);
  });
});

// ══════════════════════════ Scenario 4 · 全点位 AnalyticsPort 转化漏斗

describe('Scenario 4 · 全点位 AnalyticsPort 转化漏斗（spec §6-4）', () => {
  it('clear-double-coins / fail-continue / tray-expand / stamina-refill 全腿透传，零 undefined 泄漏', async () => {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const events = new EventBus<EventMap>();
    const ads = fakeAds();
    const tracks: { event: string; params?: Readonly<Record<string, unknown>> }[] = [];
    const services = {
      ...baseServices(platform, events),
      platform: { ...platform.info, isMiniGame: true },
      rewardedAdAvailable: true,
      capabilities: {
        ads: ads.ads,
        analytics: {
          track: (e: string, p?: Readonly<Record<string, unknown>>) => tracks.push({ event: e, params: p }),
          reportError: () => {},
        },
      },
    } as unknown as GameServices;
    let refill = 0;
    const game = new BeadsGame({
      saveKey: 'test.positive-iaa.funnel',
      levels: [simpleTestLevel()],
      noBootAssembly: true,
      armClockOnStart: true,
      onClearCoins: () => ({ coins: 20, reason: '首通奖励', capped: false }),
      canWatchDoubleCoinAd: () => true,
      onDoubleClearCoins: () => true,
      canStartRun: () => refill > 0, // 首次拒 ⇒ 走加心位；发奖后放行重放
      onStaminaRefill: () => {
        refill += 1;
      },
      canWatchStaminaAd: () => true,
    });
    game.init(services);
    new AnalyticsFeature().init({ services, shrinkBakeCache: () => {} });
    const advance = stepper(game, services.input);
    const iaaTracks = () => tracks.filter((t) => t.event.startsWith('iaa:'));

    // tray-expand：click → rewarded
    expect(game.requestTrayExpand()).toBe(true);
    ads.settleRewarded({ status: 'rewarded' });
    await flush();
    // fail-continue：burn → game-over → click → rewarded
    advance(301);
    expect(game.phase).toBe('game-over');
    expect(game.requestRevive()).toBe(true);
    ads.settleRewarded({ status: 'rewarded' });
    await flush();
    // 结算 2× 领豆：offer → click → dismissed → error → rewarded
    fillBoard(game);
    advance(WAVE_SEC);
    expect(game.requestDoubleCoins()).toBe(true);
    ads.settleRewarded({ status: 'skipped' });
    await flush();
    expect(game.requestDoubleCoins()).toBe(true);
    ads.settleRewarded({ status: 'error', message: 'mock' });
    await flush();
    expect(game.requestDoubleCoins()).toBe(true);
    ads.settleRewarded({ status: 'rewarded' });
    await flush();
    // stamina-refill：末关通关后 restartRun ⇒ 首次闸门拒 → 广告加心 → 重放成功
    const c = center(rectOf('next'));
    game.tapDesign(c.x, c.y); // 末关 → finish
    expect(game.restartRun()).toBe(false); // 闸门拒 ⇒ 拉加心位
    ads.settleRewarded({ status: 'rewarded' });
    await flush();
    expect(game.phase, '加心发奖后重放 restartRun 成功').toBe('playing');

    const names = iaaTracks().map((t) => `${t.event}|${(t.params as Record<string, unknown>)?.placement ?? ''}`);
    for (const want of [
      'iaa:click|tray-expand',
      'iaa:rewarded|tray-expand',
      'iaa:click|fail-continue',
      'iaa:rewarded|fail-continue',
      'iaa:offer|clear-double-coins',
      'iaa:click|clear-double-coins',
      'iaa:dismissed|clear-double-coins',
      'iaa:error|clear-double-coins',
      'iaa:rewarded|clear-double-coins',
      'iaa:click|stamina-refill',
      'iaa:rewarded|stamina-refill',
    ]) {
      expect(names, `AnalyticsPort 收到 ${want}`).toContain(want);
    }
    // 零 undefined 泄漏 + 既有事件映射未破坏
    for (const t of iaaTracks()) {
      expect(t.params, `${t.event} 必须有 params`).toBeDefined();
      for (const v of Object.values(t.params!)) expect(v, `${t.event} 字段零 undefined`).not.toBeUndefined();
    }
    expect(tracks.some((t) => t.event === 'level:cleared'), '既有 level:cleared 映射零破坏').toBe(true);
  });

  it('material-trial 与 natural-break 经壳层透传（复用 Scenario 2/3 壳腿）', async () => {
    const r = shellRig({
      levelCount: 10,
      initialScreen: 'play',
      seedStars: [3, 3, 3, 3, 3, 3, 3, 3, 3, 0],
      seedMeta: { coins: 0 },
    });
    // natural-break：过关点下一关 ⇒ interval 评估透传（totalClears 初值 = 9 已过新手保护门）
    r.clearCurrent();
    r.tapNext();
    await flush();
    const inter = r.tracks.find((t) => t.event === 'iaa:interstitial');
    expect(inter, 'AnalyticsPort 收到 iaa:interstitial').toBeDefined();
    expect(inter!.params).toMatchObject({
      placement: 'natural-break',
      trigger: 'after-clear',
      shown: false,
      reason: 'interval',
    });
    // material-trial：offer → click → rewarded
    tapMetaCenter(r.shell, 'none', 'open-skins');
    tapMetaCenter(r.shell, 'skins', 'skin-tap', 1);
    tapMetaCenter(r.shell, 'skin-confirm', 'skin-confirm-trial');
    r.ads.settleRewarded({ status: 'rewarded' });
    await flush();
    const evNames = r.tracks.filter((t) => t.event.startsWith('iaa:')).map((t) => `${t.event}|${(t.params as Record<string, unknown>)?.placement ?? ''}`);
    expect(evNames).toContain('iaa:offer|material-trial');
    expect(evNames).toContain('iaa:click|material-trial');
    expect(evNames).toContain('iaa:rewarded|material-trial');
    for (const t of r.tracks) {
      if (!t.event.startsWith('iaa:')) continue;
      for (const v of Object.values(t.params ?? {})) expect(v).not.toBeUndefined();
    }
  });
});

// ══════════════════════════ Scenario 5 · Meta 存档降级与云端合并

describe('Scenario 5 · Meta 存档降级与云端合并（spec §6-5）', () => {
  it('老档缺 4 字段 ⇒ 补齐 0/\'\' 且既有字段零丢失；越界负数/超上限钳位', () => {
    const legacy = defaultBeadsMeta() as unknown as Record<string, unknown>;
    delete legacy.doubleCoinAdToday;
    delete legacy.doubleCoinAdDate;
    delete legacy.materialTrialAdToday;
    delete legacy.materialTrialAdDate;
    legacy.coins = 123;
    const { meta, changed } = normalizeBeadsMeta(legacy);
    expect(meta.doubleCoinAdToday).toBe(0);
    expect(meta.doubleCoinAdDate).toBe('');
    expect(meta.materialTrialAdToday).toBe(0);
    expect(meta.materialTrialAdDate).toBe('');
    expect(meta.coins, '既有字段零丢失').toBe(123);
    expect(changed, '补齐即视为档面变更').toBe(true);

    const wild = normalizeBeadsMeta({
      ...defaultBeadsMeta(),
      doubleCoinAdToday: -3,
      materialTrialAdToday: 99,
    }).meta;
    expect(wild.doubleCoinAdToday, '负数 ⇒ 0').toBe(0);
    expect(wild.materialTrialAdToday, '超上限 ⇒ 冻结上限').toBe(MATERIAL_TRIAL_AD_DAILY_LIMIT);
  });

  it('mergeBeadsMeta：同日取大、跨日取新日期（多端不回退日限计数）', () => {
    const base = defaultBeadsMeta();
    const sameDay = mergeBeadsMeta(
      { ...base, doubleCoinAdToday: 2, doubleCoinAdDate: '2026-12-6', materialTrialAdToday: 1, materialTrialAdDate: '2026-12-6' },
      { ...base, doubleCoinAdToday: 4, doubleCoinAdDate: '2026-12-6', materialTrialAdToday: 3, materialTrialAdDate: '2026-12-6' },
    );
    expect(sameDay.doubleCoinAdToday, '同日取大（防双端各自扣次绕过日上限）').toBe(4);
    expect(sameDay.materialTrialAdToday).toBe(3);
    expect(sameDay.doubleCoinAdDate).toBe('2026-12-6');

    const crossDay = mergeBeadsMeta(
      { ...base, doubleCoinAdToday: 5, doubleCoinAdDate: '2026-12-5', materialTrialAdToday: 3, materialTrialAdDate: '2026-12-5' },
      { ...base, doubleCoinAdToday: 1, doubleCoinAdDate: '2026-12-6', materialTrialAdToday: 0, materialTrialAdDate: '' },
    );
    expect(crossDay.doubleCoinAdToday, '跨日取新日期侧计数').toBe(1);
    expect(crossDay.doubleCoinAdDate).toBe('2026-12-6');
    expect(crossDay.materialTrialAdToday, '远端空日期 = 从未参与 ⇒ 保留本地旧计数').toBe(3);
    expect(crossDay.materialTrialAdDate).toBe('2026-12-5');

    const staleRemote = mergeBeadsMeta(
      { ...base, doubleCoinAdToday: 2, doubleCoinAdDate: '2026-12-6' },
      { ...base, doubleCoinAdToday: 5, doubleCoinAdDate: '2026-12-4' },
    );
    expect(staleRemote.doubleCoinAdToday, '远端旧日期不得覆盖本地新计数').toBe(2);
  });
});

// ══════════════════════════ [WXG-T-1202 · TODO-AD-01] 局内激励失败友好轻提示（spec §6 S4）

describe('激励广告失败轻提示（AD_UNAVAILABLE_HINT）', () => {
  function hintRig() {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const events = new EventBus<EventMap>();
    const ads = fakeAds();
    const services = {
      ...baseServices(platform, events),
      platform: { ...platform.info, isMiniGame: true },
      capabilities: { ads: ads.ads },
    } as unknown as GameServices;
    const game = new BeadsGame({
      saveKey: 'test.positive-iaa.hint',
      levels: [simpleTestLevel()],
      noBootAssembly: true,
      armClockOnStart: true,
      onClearCoins: () => ({ coins: 20, reason: '首通奖励', capped: false }),
      canWatchDoubleCoinAd: () => true,
      onDoubleClearCoins: () => true,
    });
    game.init(services);
    return { game, ads, advance: stepper(game, services.input) };
  }

  it('tray-expand onError ⇒ 弹 AD_UNAVAILABLE_HINT；skipped ⇒ 静默不弹', async () => {
    const { game, ads } = hintRig();
    expect(game.requestTrayExpand()).toBe(true);
    ads.settleRewarded({ status: 'error', message: 'mock' });
    await flush();
    expect(game.powerupHint).toBe(AD_UNAVAILABLE_HINT);

    (game as unknown as { _clearHint(): void })._clearHint();
    expect(game.powerupHint).toBe('');
    expect(game.requestTrayExpand()).toBe(true);
    ads.settleRewarded({ status: 'skipped' });
    await flush();
    expect(game.powerupHint, '用户主动关闭不弹错误提示').toBe('');
  });

  it('fail-continue（revive）onError ⇒ 弹提示且保留重试；clearDoubleCoins onError ⇒ 弹提示', async () => {
    const { game, ads, advance } = hintRig();
    advance(301); // simpleTestLevel time=300 ⇒ 超时落败
    expect(game.phase).toBe('game-over');
    expect(game.requestRevive()).toBe(true);
    ads.settleRewarded({ status: 'error', message: 'mock' });
    await flush();
    expect(game.powerupHint).toBe(AD_UNAVAILABLE_HINT);
    expect(game.phase, '失败不发奖不续时，可重试').toBe('game-over');

    (game as unknown as { _clearHint(): void })._clearHint();
    // 结算 2× 腿：重开一局填满棋盘进 level-clear 后触发
    expect(game.requestRevive()).toBe(true);
    ads.settleRewarded({ status: 'rewarded' });
    await flush();
    fillBoard(game);
    advance(WAVE_SEC);
    expect(game.requestDoubleCoins()).toBe(true);
    ads.settleRewarded({ status: 'error', message: 'mock' });
    await flush();
    expect(game.powerupHint).toBe(AD_UNAVAILABLE_HINT);
  });
});

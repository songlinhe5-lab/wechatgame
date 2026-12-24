/**
 * `[WXG-T-1231]` 匠人订单专项（spec §6 Scenario 1–5）。
 *
 * 判据只走生产原语（⛔ 零复制判定逻辑）：派单/判定 = `systems/clear-panel.ts`；
 * Bot 可达 = 生产 `BeadsGame` + `createBotPolicy('greedy-acb')`（12 槽 0 道具，
 * `BOT_STEP_INTERVAL_MS = 450ms` 步频 1:1 仿真，与 `tools/scripts/verify-artisan-orders.mjs`
 * 同口径——全池 207 关硬门由该脚本实跑承载，本文件只钉代表性关卡防回归）；
 * 持久化/CRDT = `MetaState` + `mergeBeadsMeta`；UI = 真渲染链命令流。
 */

import { describe, it, expect } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  InputManager,
  NullAudioBackend,
  NullAssetProvider,
  RenderModelBuilder,
  Viewport,
  createRng,
  type EventMap,
  type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { LEVELS, levelIdOf, type BeadsLevelRaw } from '../src/config/levels.js';
import {
  CLEAR_PANEL_DELAY_MS,
  CLEAR_COIN_REPLAY_NORMAL,
  FLIGHT_TRAY_TO_BOARD_MS,
  STAR_TIER_K,
  WALL_ROWS,
  tierSecondsFor,
} from '../src/config/tuning.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { MetaState } from '../src/game/meta-state.js';
import { META_SAVE_VERSION, defaultBeadsMeta, normalizeBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { BotDriver } from '../src/bot/driver.js';
import { createBotPolicy } from '../src/bot/registry.js';
import {
  ARTISAN_ORDER_KINDS,
  ARTISAN_SPEED_EXEMPT_UIDS,
  ARTISAN_SPEED_MIN_SEC,
  artisanOrderForLevel,
  artisanSpeedTargetSec,
  clearArtisanOrderLabel,
  evaluateArtisanOrder,
  type ArtisanOrderRunContext,
  type ArtisanOrderSpec,
} from '../src/systems/clear-panel.js';
import { flowComboTierForStreak } from '../src/config/tuning.js';
import { difficultyOf } from '../src/game/difficulty.js';
import { createBeadsHarness, simpleTestLevel, starsLedger } from './helpers.js';
import { buildBeadsFrame, CALM_SETTLE_HINT } from '../src/view/view-model.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning.js';
import { levelDetailBand } from '../src/view/meta-layout.js';
import { createBeadsShell } from '../src/game/beads-shell.js';
import { metaLayout } from '../src/view/meta-view.js';

// ───────────────────────────────────────────── 夹具

const WAVE_SEC = (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.1;

/** 代表性关卡：普通 T0 / T1 / T2 各取首个 + 章末 BOSS（L00009 曼陀罗）。 */
function representativeLevels(): readonly BeadsLevelRaw[] {
  const picked: BeadsLevelRaw[] = [];
  for (const tier of [0, 1, 2]) {
    const hit = LEVELS.find((lv) => difficultyOf(lv).tier === tier);
    if (hit) picked.push(hit);
  }
  const boss = LEVELS.find((lv) => lv.id === 9);
  if (boss) picked.push(boss);
  return picked;
}

/** Scenario 3 夹具：直构 `BeadsGame`（`helpers.ts` 不在白名单，⛔ 改夹具）+ 独立 MetaState。 */
function gameRig(opts: { stars?: number[] } = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const saveKey = 'test.artisan.play';
  const metaKey = 'test.artisan.meta';
  const events: { type: string; payload: unknown }[] = [];
  storage.set(
    saveKey,
    JSON.stringify({
      ...defaultBeadsSave(),
      ...(opts.stars ? { starsByUid: starsLedger(opts.stars, LEVELS.slice(0, 1)) } : {}),
      ...(opts.stars ? { maxUnlockedKey: levelIdOf(LEVELS[0]!) } : {}),
    }),
  );
  const bus = new EventBus<EventMap>();
  (bus as unknown as { on: (t: string, cb: (p: unknown) => void) => void }).on('level:cleared', (p) =>
    events.push({ type: 'level:cleared', payload: p }),
  );
  const input = new InputManager();
  const services: GameServices = {
    events: bus,
    input,
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('artisan-orders-seed'),
    viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const meta = new MetaState({ storage, clock: () => 1_700_000_000_000, metaKey });
  const game = new BeadsGame({
    saveKey,
    levels: [LEVELS[0]!],
    armClockOnStart: true,
    noBootAssembly: true, // 判例 positive-iaa：boot 装配会预置错位珠，fillBoard 夹具要求全空盘
    onArtisanOrderComplete: (uid) => meta.recordArtisanOrder(uid),
    onClearCoins: (stars, isBoss, prevStars) => meta.grantClearCoins(stars, isBoss, prevStars),
  });
  game.init(services);
  const advance = (seconds: number): void => {
    const n = Math.max(1, Math.round(seconds / (1 / 60)));
    for (let i = 0; i < n; i++) {
      input.beginFrame();
      game.update(1 / 60);
      input.endFrame(1 / 60);
    }
  };
  return { game, meta, events, advance };
}

/** 填满整块棋盘（同 clear-panel 判例：不推时钟 ⇒ 通关时 ratio=1 ⇒ 3★、零道具零扩容）。 */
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

/** 与 verify 脚本同口径的 Bot 全程（生产步频 450ms · dt=150ms 精整）。 */
function runBotLevel(lv: BeadsLevelRaw): {
  cleared: boolean;
  ctx: ArtisanOrderRunContext;
  order: ArtisanOrderSpec;
} {
  const h = createBeadsHarness({ seed: 'artisan-verify', levels: [lv] });
  h.game.goToLevel(0);
  const order = artisanOrderForLevel(levelIdOf(lv), lv.time, lv.starTierK, h.game.grid.fillableTotal);
  h.game.setAssist('bot');
  const driver = new BotDriver({ policy: createBotPolicy('greedy-acb') });
  const DT_MS = 150;
  let guard = 0;
  while (h.game.phase === 'playing' && guard++ < 100000) {
    h.advance(DT_MS / 1000, DT_MS / 1000);
    if (h.game.phase !== 'playing') break;
    const ev = driver.tick(DT_MS, h.game);
    if (ev === 'stuck' || ev === 'exhausted') break;
  }
  const cleared = h.game.phase === 'level-clear';
  const snap = h.game.snapshot;
  const used = h.game.powerups.usedThisLevel;
  return {
    cleared,
    order,
    ctx: {
      mode: 'normal',
      prevStars: 3,
      calmMode: false,
      revived: false,
      powerupsUsed: used.windowRestore + used.randomRestore + used.trayRestore,
      trayExpanded: snap.trayExpanded,
      clearElapsed: snap.clearElapsed,
      maxPlaceCombo: snap.clearMaxCombo,
    },
  };
}

const satisfiedCtx = (over: Partial<ArtisanOrderRunContext> = {}): ArtisanOrderRunContext => ({
  mode: 'normal',
  prevStars: 3,
  calmMode: false,
  revived: false,
  powerupsUsed: 0,
  trayExpanded: false,
  clearElapsed: 1,
  maxPlaceCombo: 32,
  ...over,
});

// ───────────────────────────────────────────── Scenario 1 · 确定性派单与判定边界

describe('[WXG-T-1231] Scenario 1 · 确定性派单与 4 类判定边界', () => {
  it('同一 levelId 多次派单完全一致（零 Math.random）；全池 207 关覆盖全部 4 类且豁免关绝不派慢工细活', () => {
    for (const lv of LEVELS) {
      const uid = levelIdOf(lv);
      const a = artisanOrderForLevel(uid, lv.time, lv.starTierK, 731);
      const b = artisanOrderForLevel(uid, lv.time, lv.starTierK, 731);
      expect(b, `${uid} 同关恒定`).toEqual(a);
      expect(ARTISAN_ORDER_KINDS).toContain(a.kind);
      if (ARTISAN_SPEED_EXEMPT_UIDS.has(uid)) {
        expect(a.kind, `${uid} 豁免关绝不派 speed-master`).not.toBe('speed-master');
      }
    }
    const kinds = new Set(LEVELS.map((lv) => artisanOrderForLevel(levelIdOf(lv), lv.time, lv.starTierK, 731).kind));
    expect([...kinds].sort(), '全池 4 类订单零退化单类').toEqual([...ARTISAN_ORDER_KINDS].sort());
  });

  it('fillableTotal < 32（`[WXG-T-1349]` 校准至 FLOW_COMBO_TIERS[1]）绝不派行云流水（候选剔除后仍非空）', () => {
    for (let i = 0; i < 64; i += 1) {
      const order = artisanOrderForLevel(`tiny-${i}`, 100, undefined, 31);
      expect(order.kind, `tiny-${i}`).not.toBe('combo-flow');
    }
    // 候选恒非空：豁免 + 小盘同时命中也不得抛错/返回 undefined。
    const order = artisanOrderForLevel('edge', 100, undefined, 31);
    expect(order.kind).toBeDefined();
    expect(order.title).not.toBe('');
  });

  it('慢工细活目标秒 = max(10, round(T₃ × 0.80))（tierSecondsFor 单一真源）', () => {
    expect(ARTISAN_SPEED_MIN_SEC).toBe(10);
    expect(artisanSpeedTargetSec(100, STAR_TIER_K)).toBe(
      Math.max(ARTISAN_SPEED_MIN_SEC, Math.round(tierSecondsFor(100, 3, STAR_TIER_K) * 0.8)),
    );
    expect(artisanSpeedTargetSec(100, STAR_TIER_K)).toBe(48); // T₃ = 60 ⇒ 48
  });

  it('准入门：prevStars < 3 / calmMode / revived / 非 normal 一律 false（各类约束满足也不放行）', () => {
    const orders = ARTISAN_ORDER_KINDS.map((k) =>
      k === 'speed-master'
        ? artisanOrderForLevel('l1', LEVELS[0]!.time, LEVELS[0]!.starTierK, 731)
        : artisanOrderForLevel(k, LEVELS[0]!.time, LEVELS[0]!.starTierK, 731),
    );
    for (const order of orders) {
      const gates: Partial<ArtisanOrderRunContext>[] = [
        { prevStars: 2 },
        { prevStars: 0 },
        { calmMode: true },
        { revived: true },
        { mode: 'zen' },
        { mode: 'daily' },
        { mode: 'sprint' },
      ];
      for (const gate of gates) {
        expect(evaluateArtisanOrder(order, satisfiedCtx(gate)), `${order.kind} × ${JSON.stringify(gate)}`).toBe(false);
      }
    }
  });

  it('四类约束边界：0 道具 / 不扩容 / ≤ 目标秒（含非有限数）/ 连击达档', () => {
    const speed = artisanOrderForLevel('l1', LEVELS[0]!.time, LEVELS[0]!.starTierK, 731);
    expect(speed.kind).toBe('speed-master'); // l1 现役派单即慢工细活（目标 30s）
    expect(speed.speedTargetSec).toBeDefined();
    expect(evaluateArtisanOrder(speed, satisfiedCtx({ clearElapsed: speed.speedTargetSec! })), '踩线即达成').toBe(true);
    expect(evaluateArtisanOrder(speed, satisfiedCtx({ clearElapsed: speed.speedTargetSec! + 0.01 }))).toBe(false);
    expect(evaluateArtisanOrder(speed, satisfiedCtx({ clearElapsed: Number.NaN }))).toBe(false);
    expect(evaluateArtisanOrder(speed, satisfiedCtx({ clearElapsed: Number.POSITIVE_INFINITY }))).toBe(false);

    const noPowerup: ArtisanOrderSpec = { kind: 'no-powerup', title: '空手成画', desc: '不用道具通关' };
    expect(evaluateArtisanOrder(noPowerup, satisfiedCtx())).toBe(true);
    expect(evaluateArtisanOrder(noPowerup, satisfiedCtx({ powerupsUsed: 1 }))).toBe(false);

    const noExpand: ArtisanOrderSpec = { kind: 'no-expand', title: '小盘巧手', desc: '托盘不扩容通关' };
    expect(evaluateArtisanOrder(noExpand, satisfiedCtx())).toBe(true);
    expect(evaluateArtisanOrder(noExpand, satisfiedCtx({ trayExpanded: true }))).toBe(false);

    const combo: ArtisanOrderSpec = { kind: 'combo-flow', title: '行云流水', desc: '单局连击达32颗' };
    expect(evaluateArtisanOrder(combo, satisfiedCtx()), '32 颗 = 心流 Lv2 判真').toBe(true);
    expect(evaluateArtisanOrder(combo, satisfiedCtx({ maxPlaceCombo: 31 })), '差 1 连不达档').toBe(false);
    expect(flowComboTierForStreak(31)).toBe(1);
  });

  it('结算木牌文案：空标题零命令 / 首通「订单达成」/ 复达「徽记」', () => {
    expect(clearArtisanOrderLabel('', true)).toBe('');
    expect(clearArtisanOrderLabel('', false)).toBe('');
    expect(clearArtisanOrderLabel('慢工细活', true)).toBe('✦ 匠人订单达成 · 慢工细活');
    expect(clearArtisanOrderLabel('慢工细活', false)).toBe('✦ 匠人徽记 · 慢工细活');
  });
});

// ───────────────────────────────────────────── Scenario 2 · Bot 可达（代表性关卡硬回归）

describe('[WXG-T-1231] Scenario 2 · 代表性关卡 Bot 可达（生产引擎 + greedy-acb）', () => {
  const reps = representativeLevels();
  it(`T0/T1/T2/BOSS 各一关经生产 Bot 实证订单可达（共 ${reps.length} 关）`, () => {
    expect(reps.length).toBe(4);
    for (const lv of reps) {
      const { cleared, order, ctx } = runBotLevel(lv);
      expect(cleared, `${levelIdOf(lv)} Bot 必须通关`).toBe(true);
      expect(evaluateArtisanOrder(order, ctx), `${levelIdOf(lv)} 的 ${order.title} 订单可达`).toBe(true);
    }
  });

  it('豁免守卫：现役全可达 ⇒ 豁免集为空，且集合内任何 uid（未来回填）不得派慢工细活', () => {
    expect(ARTISAN_SPEED_EXEMPT_UIDS.size, '2026-12-14 全池实测 207/207 ⇒ 留空').toBe(0);
    for (const uid of ARTISAN_SPEED_EXEMPT_UIDS) {
      expect(artisanOrderForLevel(uid, 100, undefined, 731).kind).not.toBe('speed-master');
    }
  });
});

// ───────────────────────────────────────────── Scenario 3 · 被动触发 / D-5 零发豆 / 事件钩子

describe('[WXG-T-1231] Scenario 3 · 首通不触发 / 3★ 复刷触发 / D-5 零发豆 / 幂等', () => {
  it('首通（prevStars=0）即使 0 道具满星通关也不触发：零徽记、零事件钩子、结算行空白', () => {
    const r = gameRig(); // 星账空 ⇒ prevStars = 0
    const coinsBefore = r.meta.coins;
    fillBoard(r.game);
    r.advance(WAVE_SEC);
    expect(r.game.phase).toBe('level-clear');
    expect(r.game.clearArtisanOrderTitle, '首通不触发').toBe('');
    expect(r.game.clearArtisanOrderFirst).toBe(false);
    expect(r.meta.artisanOrderUids, '⛔ 零徽记').toEqual([]);
    expect(r.meta.hasArtisanOrder('l1')).toBe(false);
    const payload = r.events.at(-1)?.payload as Record<string, unknown>;
    expect(payload['artisanOrderKind'], 'level:cleared 不带匠人键').toBeUndefined();
    expect(payload['artisanOrderFirstComplete']).toBeUndefined();
    expect(r.meta.coins, '首通发豆照常（每档累计 90）').toBeGreaterThan(coinsBefore);
  });

  it('3★ 复刷满足约束 ⇒ 落账 + D-5 零额外发豆 + level:cleared 钩子（首通档）', () => {
    const r = gameRig({ stars: [3] }); // 预置 l1 = 3★
    const coinsBefore = r.meta.coins; // 0
    fillBoard(r.game); // 0 道具 / 不扩容 / 秒清 ⇒ 慢工细活（目标 30s）满足
    r.advance(WAVE_SEC);
    expect(r.game.phase).toBe('level-clear');
    expect(r.game.clearArtisanOrderTitle, 'l1 现役派单 = 慢工细活').toBe('慢工细活');
    expect(r.game.clearArtisanOrderFirst).toBe(true);
    expect(r.meta.hasArtisanOrder('l1')).toBe(true);
    expect(r.meta.artisanOrderUids).toEqual(['l1']);
    const payload = r.events.at(-1)?.payload as Record<string, unknown>;
    expect(payload['artisanOrderKind']).toBe('speed-master');
    expect(payload['artisanOrderFirstComplete']).toBe(true);
    // D-5：钱包增量 = 普通复刷标准腿（CLEAR_COIN_REPLAY_NORMAL），⛔ 零额外匠人发豆。
    expect(r.meta.coins - coinsBefore).toBe(CLEAR_COIN_REPLAY_NORMAL);
    // 快照投影（结算木牌第 4 行数据源）。
    expect(r.game.snapshot.clearArtisanOrderTitle).toBe('慢工细活');
    expect(r.game.snapshot.clearArtisanOrderFirst).toBe(true);
  });

  it('二次复刷幂等：徽记不重复、artisanOrderFirstComplete=false、文案切「匠人徽记」', () => {
    const r = gameRig({ stars: [3] });
    fillBoard(r.game);
    r.advance(WAVE_SEC);
    expect(r.game.clearArtisanOrderFirst).toBe(true);
    expect(r.game.retryLevel(), '重玩进局').toBe(true);
    r.advance(WAVE_SEC); // 让 retry 装配走完
    fillBoard(r.game);
    r.advance(WAVE_SEC);
    expect(r.game.phase).toBe('level-clear');
    expect(r.game.clearArtisanOrderFirst, '复达 = 非首通').toBe(false);
    expect(r.meta.artisanOrderUids, '⛔ 幂等不重复').toEqual(['l1']);
    const payload = r.events.at(-1)?.payload as Record<string, unknown>;
    expect(payload['artisanOrderKind']).toBe('speed-master');
    expect(payload['artisanOrderFirstComplete']).toBe(false);
    expect(clearArtisanOrderLabel(r.game.clearArtisanOrderTitle, r.game.clearArtisanOrderFirst)).toBe(
      '✦ 匠人徽记 · 慢工细活',
    );
  });
});

// ───────────────────────────────────────────── Scenario 4 · 老档降级与 CRDT 并集

describe('[WXG-T-1231] Scenario 4 · BeadsMeta 兼容降级与云并集', () => {
  it('META_SAVE_VERSION 不升版（保持 3）', () => {
    expect(META_SAVE_VERSION).toBe(3);
  });

  it('不含 artisanOrderUids 的老 v3 档 ⇒ 回落 [] 且不丢其他字段', () => {
    const doc = defaultBeadsMeta();
    const legacy: Record<string, unknown> = { ...doc } as unknown as Record<string, unknown>;
    delete legacy['artisanOrderUids'];
    const norm = normalizeBeadsMeta(legacy);
    expect(norm.meta.artisanOrderUids).toEqual([]);
    expect(norm.meta.coins).toBe(doc.coins);
    expect(norm.meta.nickname).toBe(doc.nickname);
    expect(norm.meta.ownedSkinIds).toEqual(doc.ownedSkinIds);
    expect(norm.meta.dailyClearedDate).toBe(doc.dailyClearedDate);
  });

  it('脏档 [123, "", "  ", "L00001", "L00001"] ⇒ 清洗为 ["L00001"]（非字符串/空白丢弃，保序去重）', () => {
    const norm = normalizeBeadsMeta({
      ...defaultBeadsMeta(),
      artisanOrderUids: [123, '', '  ', 'L00001', 'L00001'],
    });
    expect(norm.meta.artisanOrderUids).toEqual(['L00001']);
    expect(norm.changed, '清洗结果须回写').toBe(true);
    const clean = normalizeBeadsMeta({ ...defaultBeadsMeta(), artisanOrderUids: ['L00001'] });
    expect(clean.changed, '完好清单零回写').toBe(false);
  });

  it('mergeBeadsMeta 两设备并集只增不丢（谁更新都含双端徽记）', () => {
    const base = defaultBeadsMeta();
    const local = { ...base, artisanOrderUids: ['L00001'] };
    const remote = { ...base, artisanOrderUids: ['L00002'] };
    const a = mergeBeadsMeta(local, remote, { localUpdatedAt: 100, remoteUpdatedAt: 200 });
    const b = mergeBeadsMeta(local, remote, { localUpdatedAt: 300, remoteUpdatedAt: 100 });
    expect(a.artisanOrderUids).toEqual(['L00001', 'L00002']);
    expect(b.artisanOrderUids).toEqual(['L00001', 'L00002']);
  });

  it('MetaState.recordArtisanOrder：空白 uid 拒绝、幂等零写盘、getter 只读引用', () => {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const meta = new MetaState({
      storage: platform.createStorage(),
      clock: () => 1_700_000_000_000,
      metaKey: 'test.artisan.record',
    });
    expect(meta.recordArtisanOrder('   '), '空白 uid ⇒ false').toBe(false);
    expect(meta.artisanOrderUids).toEqual([]);
    expect(meta.recordArtisanOrder('l1'), '首次 ⇒ true').toBe(true);
    expect(meta.recordArtisanOrder('l1'), '已记录 ⇒ false（幂等零写盘）').toBe(false);
    expect(meta.hasArtisanOrder('l1')).toBe(true);
    expect(meta.hasArtisanOrder('l2')).toBe(false);
    expect(meta.artisanOrderUids).toEqual(['l1']);
  });
});

// ───────────────────────────────────────────── Scenario 5 · 只读 UI 与排他 / 几何 / 缩放

const META_KEY = 'test.artisan.detail.meta';
const PLAY_KEY = 'test.artisan.detail.play';

function detailRig(stars: number[]) {
  const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
  const storage = platform.createStorage();
  storage.set(
    PLAY_KEY,
    JSON.stringify({ ...defaultBeadsSave(), starsByUid: starsLedger(stars), maxUnlockedLevel: 9 }),
  );
  storage.set(META_KEY, JSON.stringify(defaultBeadsMeta()));
  const services: GameServices = {
    events: new EventBus<EventMap>(),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    storage,
    rng: createRng('artisan-detail-seed'),
    viewport: new Viewport(DESIGN_W, DESIGN_H),
    assets: new NullAssetProvider(),
    platform: platform.info,
    rewardedAd: platform.createRewardedAdProvider(),
  };
  const shell = createBeadsShell({ clock: () => 1_700_000_000_000, metaKey: META_KEY, play: { saveKey: PLAY_KEY } });
  shell.init(services);
  return shell;
}

function detailCenter(_shell: ReturnType<typeof detailRig>, slot: number): [number, number] {
  const btn = metaLayout('levels', WALL_ROWS).buttons.find((b) => b.id === 'pick-level' && b.slot === slot)!;
  return [btn.box.x + btn.box.w / 2, btn.box.y + btn.box.h / 2];
}

function openLevels(shell: ReturnType<typeof detailRig>): void {
  const btn = metaLayout('none', WALL_ROWS).buttons.find((b) => b.id === 'open-levels')!;
  expect(shell.tapMeta(btn.box.x + btn.box.w / 2, btn.box.y + btn.box.h / 2), 'Boss 图位 = 选关入口').toBe(true);
  expect(shell.overlay).toBe('levels');
}

type Cmd = {
  kind: string;
  text?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  radius?: number;
  fill?: string;
  stroke?: string;
  font?: string;
};

function renderShell(shell: ReturnType<typeof detailRig>): readonly Cmd[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands as unknown as readonly Cmd[];
}

describe('[WXG-T-1231] Scenario 5 · 详情木牌胶囊（零热区 / 防重叠 / K-186 缩放）', () => {
  it('未满 3★（0 星）开详情 ⇒ detailArtisanOrder undefined、零订单图元', () => {
    const shell = detailRig([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    openLevels(shell);
    const [x, y] = detailCenter(shell, 0);
    expect(shell.tapMeta(x, y)).toBe(true);
    expect(shell.overlay).toBe('level-detail');
    for (let i = 0; i < 40; i += 1) shell.update(1 / 60);
    const cmds = renderShell(shell);
    expect(cmds.some((c) => (c.text ?? '').includes('匠人')), '零订单文案').toBe(false);
    expect(cmds.some((c) => c.kind === 'rect' && c.w === 396 && c.h === 34), '零胶囊几何').toBe(false);
  });

  it('[WXG-T-1344] 演示入口开详情：即使该关已 3★ 也不投匠人订单（提示信息仅正常打关详情显示）', () => {
    const shell = detailRig([0, 0, 0, 0, 0, 0, 0, 0, 3]);
    const demoBtn = metaLayout('none', WALL_ROWS, shell.menuAnchors).buttons.find((b) => b.id === 'bot-demo');
    expect(demoBtn, '主界面已撤除演示入口').toBeUndefined();
    (shell as unknown as { _applyMetaAction(btn: { id: string; box: { x: number; y: number; w: number; h: number } }): boolean })
      ._applyMetaAction({ id: 'bot-demo', box: { x: 0, y: 0, w: 0, h: 0 } });
    expect(shell.overlay, '演示入口先进选关').toBe('levels');
    const [x, y] = detailCenter(shell, 8);
    expect(shell.tapMeta(x, y)).toBe(true);
    expect(shell.overlay).toBe('level-detail');
    for (let i = 0; i < 40; i += 1) shell.update(1 / 60);
    const cmds = renderShell(shell);
    expect(cmds.some((c) => (c.text ?? '').includes('匠人')), '演示详情零订单文案').toBe(false);
    expect(cmds.some((c) => c.kind === 'rect' && c.w === 396 && c.h === 34), '演示详情零胶囊几何').toBe(false);
  });

  it('已 3★ 开详情 ⇒ 胶囊恰一条：未达成暖木 / 已达成烫金，几何严格落在净空带内且不越橱窗内腔', () => {
    // 未达成（徽记空）
    const shell = detailRig([0, 0, 0, 0, 0, 0, 0, 0, 3]);
    openLevels(shell);
    const [x, y] = detailCenter(shell, 8);
    expect(shell.tapMeta(x, y)).toBe(true);
    for (let i = 0; i < 40; i += 1) shell.update(1 / 60);
    const band = levelDetailBand();
    const orderCy = band.showcaseY + 193;
    const cmds = renderShell(shell);
    // 期望文案走生产派单原语（同 shell 投影口径：fillableTotal = difficultyOf().n）。
    const l9 = LEVELS[8]!;
    const l9Order = artisanOrderForLevel(levelIdOf(l9), l9.time, l9.starTierK, difficultyOf(l9).n);
    const texts = cmds.filter((c) => c.kind === 'text' && (c.text ?? '').includes('匠人'));
    expect(texts.length, '恰一条订单文案').toBe(1);
    expect(texts[0]!.text).toBe(`匠人订单 · ${l9Order.title}（${l9Order.desc}）`);
    const capsule = cmds.filter((c) => c.kind === 'rect' && c.w === 396 && c.h === 34);
    expect(capsule.length, '胶囊恰一条（396×34 静息几何）').toBe(1);
    expect(capsule[0]!.y, '胶囊中线 = showcaseY + 193（净空带正中）').toBe(orderCy - 17);
    expect(capsule[0]!.fill, '未达成 = 暖木底（withAlpha(woodEdge, 0.16)）').toBe('rgba(94,59,30,0.16)');
    // 防重叠：胶囊在星行顶缘（starsTop）与珠面底缘（trayY）之间的净空带，上下各 ≥13；横向半宽 198 ≤ 211。
    expect(capsule[0]!.y! - band.starsTop, '距星行顶缘净空 ≥13').toBeGreaterThanOrEqual(13);
    expect(band.trayY - (capsule[0]!.y! + 34), '距珠面底缘（托盘线）净空 ≥13').toBeGreaterThanOrEqual(13);
    expect(Math.abs(capsule[0]!.x! + 198 - band.cx), '水平居中于橱窗轴').toBeLessThanOrEqual(0.5);

    // 已达成（预置徽记 l9）⇒ 烫金双态 + 徽记文案
    const done = detailRig([0, 0, 0, 0, 0, 0, 0, 0, 3]);
    done.meta!.recordArtisanOrder('l9');
    openLevels(done);
    const [dx, dy] = detailCenter(done, 8);
    expect(done.tapMeta(dx, dy)).toBe(true);
    for (let i = 0; i < 40; i += 1) done.update(1 / 60);
    const doneCmds = renderShell(done);
    const doneTexts = doneCmds.filter((c) => c.kind === 'text' && (c.text ?? '').includes('匠人'));
    expect(doneTexts.length).toBe(1);
    expect(doneTexts[0]!.text).toBe(`✦ 匠人徽记 · ${l9Order.title}`);
    const gold = doneCmds.filter((c) => c.kind === 'rect' && c.w === 396 && c.h === 34);
    expect(gold[0]!.fill, '已达成 = 烫金底（goldAccent 22%）。').toContain('rgba(');
    expect(gold[0]!.stroke, '已达成 = 烫金描边').toContain('#'); // WOOD_CONTROL_INK.goldAccent
    expect(gold[0]!.radius, '圆角 17 过 frameLen（静息 = 原值）').toBe(17);
  });

  it('opening（scale ≠ 1）缩放帧：胶囊随 frame* 同比缩放（K-186 两态对拍）', () => {
    const shell = detailRig([0, 0, 0, 0, 0, 0, 0, 0, 3]);
    openLevels(shell);
    const [x, y] = detailCenter(shell, 8);
    shell.tapMeta(x, y);
    // 只推 ~半程：动效中段 scale ≠ 1。
    for (let i = 0; i < 6; i += 1) shell.update(1 / 60);
    const mid = renderShell(shell);
    const midCapsule = mid.find((c) => c.kind === 'rect' && c.w !== undefined && c.h !== undefined && Math.abs(c.w / c.h - 396 / 34) < 0.02);
    expect(midCapsule, '缩放帧胶囊在场').toBeDefined();
    expect(midCapsule!.w, '缩放帧宽 ≠ 静息 396（确有整体缩放）').not.toBe(396);
    const scale = midCapsule!.w! / 396;
    expect(midCapsule!.h!, '高同比').toBeCloseTo(34 * scale, 5);
    expect(midCapsule!.radius!, '圆角同比（K-186：缩放帧不得漏裸常量）').toBeCloseTo(17 * scale, 5);
    const midText = mid.find((c) => c.kind === 'text' && (c.text ?? '').includes('匠人'));
    expect(midText, '缩放帧文案在场').toBeDefined();
    // frameFont 会量化到 0.1px（如 22.3px）⇒ 数值容差对拍（⛔ 逐字相等）。
    const fontSize = Number.parseFloat(/([\d.]+)px/.exec(midText!.font ?? '')?.[1] ?? 'NaN');
    expect(fontSize, '字号同比缩放').toBeCloseTo(22 * scale, 1);
  });
});

// ─────────────────────────────── Scenario 5（后半）· 结算木牌第 4 行四级排他

function renderClear(patch: Record<string, unknown>): readonly Cmd[] {
  const h = createBeadsHarness({ levels: [simpleTestLevel()] });
  const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  builder.begin();
  buildBeadsFrame(builder, {
    ...h.game.snapshot,
    clearPanelVisible: true, // 入口 gate（view-model.ts:832）⇒ 裸快照 false 时整面板零渲染
    clearPanelModalState: 'open',
    clearPanelProgress: 1,
    // hint 行整块挂在 critLevel = finishLevels[levelIndex] 下（view-model.ts:947→983）：
    // 裸 harness 快照 finishLevels 为空 ⇒ 该行零渲染；补首关 + 999s 使「再快N秒」gap > 0。
    finishLevels: [LEVELS[0]!],
    levelIndex: 0,
    clearElapsed: 999,
    ...patch,
  }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands as unknown as readonly Cmd[];
}

const hintYText = (cmds: readonly Cmd[]): string => {
  const layout = clearPanelLayout({ lastLevel: false });
  const hits = cmds.filter((c) => c.kind === 'text' && c.y === layout.hintY);
  expect(hits.length, '第 4 行恰一条（排他）').toBeLessThanOrEqual(1);
  return hits[0]?.text ?? '';
};

describe('[WXG-T-1231] Scenario 5（后半）· 结算木牌第 4 行四级排他', () => {
  it('从容一局优先级最高：calmMode + 订单达成同帧 ⇒ 只印从容提示', () => {
    const cmds = renderClear({ mode: 'normal', calmMode: true, clearArtisanOrderTitle: '慢工细活', clearArtisanOrderFirst: true, clearStars: 3, clearMaxCombo: 9, revived: false });
    expect(hintYText(cmds)).toBe(CALM_SETTLE_HINT);
  });

  it('订单达成压过差距提示与连击小字（复刷未满 3★ 但满足订单）', () => {
    const cmds = renderClear({ mode: 'normal', calmMode: false, clearArtisanOrderTitle: '行云流水', clearArtisanOrderFirst: true, clearStars: 1, clearMaxCombo: 5, revived: false });
    expect(hintYText(cmds)).toBe('✦ 匠人订单达成 · 行云流水');
  });

  it('复达（firstComplete=false）⇒ 印「匠人徽记」', () => {
    const cmds = renderClear({ mode: 'normal', calmMode: false, clearArtisanOrderTitle: '行云流水', clearArtisanOrderFirst: false, clearStars: 3, clearMaxCombo: 9, revived: false });
    expect(hintYText(cmds)).toBe('✦ 匠人徽记 · 行云流水');
  });

  it('未达成订单（标题空）⇒ 三级排他不变：从容 > 再快N秒 > 连击小字（心流阈值 32/55/85）', () => {
    const calm = renderClear({ mode: 'normal', calmMode: true, clearArtisanOrderTitle: '', clearStars: 1, clearMaxCombo: 32, revived: false });
    expect(hintYText(calm)).toBe(CALM_SETTLE_HINT);
    const gap = renderClear({ mode: 'normal', calmMode: false, clearArtisanOrderTitle: '', clearStars: 1, clearMaxCombo: 32, revived: false });
    expect(hintYText(gap)).toMatch(/^再快.+可得2★$/);
    const combo = renderClear({ mode: 'normal', calmMode: false, clearArtisanOrderTitle: '', clearStars: 3, clearMaxCombo: 32, revived: false });
    expect(hintYText(combo)).toBe('一气呵成 ×32');
    // `[WXG-T-1317]` 逐颗计数新阈值 `< 32`（tier 1）⇒ 零第 4 行连击字。
    const none = renderClear({ mode: 'normal', calmMode: false, clearArtisanOrderTitle: '', clearStars: 3, clearMaxCombo: 31, revived: false });
    expect(hintYText(none), '低档连击 ⇒ 零命令').toBe('');
  });
});

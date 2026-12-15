/**
 * [WXG-T-1190] 每日同图挑战 + 7 日连胜奖励 + 好友榜（TODO-MT-04）单测
 * （判据 = spec.md §6 Scenarios 1–6；Scenario 7 归门禁自证，不在本文件）。
 *
 * 反假绿纪律（K-089）：断言一律具体值 / 逐字节串（存档、崩溃快照、录像 JSON、帧文本），
 * 实现回退（选图哈希、连胜周期、v2→v3 迁移链、daily 独占分支、零污染、单键上报协议）
 * 任一腿退色即红。
 * K-245：跨帧对比每次重取 `game.snapshot` / `_metaViewData()` 派生读数（⚠ `_viewData.daily`
 * 与 `_dailyCache` 是**就地覆写的复用对象**，引用恒定 ⇒ 只取字段原值，⛔ 持旧引用比对象）；
 * 基线一律深拷或字节化（`JSON.stringify` / `storage.get` 原文）。
 *
 * 壳层 rig / BeadsGame 装配 / 事件计数 / 快照对拍手法同构借用 `zen-mode.test.ts`（mt-03 先例）。
 */
import { describe, expect, it } from 'vitest';
import {
  AudioScheduler, EventBus, InputManager, MockOpenDataProvider, NullAssetProvider, NullAudioBackend,
  RenderModelBuilder, Viewport, createRng,
  type EventMap, type GameServices, type RewardedAdProvider,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  WechatMiniGameDriver, type WxApi,
} from '../../../packages/framework/src/platform/minigame/drivers/wechat.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import {
  META_MIGRATIONS, META_SAVE_VERSION, defaultBeadsMeta, normalizeBeadsMeta, type BeadsMeta,
} from '../src/game/meta-save-schema.js';
import { MetaState } from '../src/game/meta-state.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { CRASH_KEY } from '../src/game/crash-snapshot.js';
import { LEVELS, levelIdentityKeys, type BeadsLevelRaw } from '../src/config/levels.js';
import {
  CLEAR_PANEL_DELAY_MS, DESIGN_H, DESIGN_W, FLIGHT_TRAY_TO_BOARD_MS, SETTLE_SCORE_MAX, WALL_ROWS,
} from '../src/config/tuning.js';
import {
  DAILY_CHALLENGE_BASE_COINS, DAILY_MENU_BTN, DAILY_POOL_MAX_TIER, DAILY_STREAK_CYCLE_DAYS,
} from '../src/config/tuning/daily-challenge.js';
import {
  computeDailyClearProgress, dailyMilestoneBonus, effectiveDailyStreak, fnv1a32,
  isConsecutiveDateKey, parseDateKeyYmd, pickDailyLevelIndex, prevDateKey,
} from '../src/systems/daily-challenge.js';
import { difficultyOf } from '../src/game/difficulty.js';
import { metaLayout, hitTestMeta, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { anchoredGeo } from '../src/view/meta-layout.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { failConfirmLayout } from '../src/systems/fail-panel.js';
import { simpleTestLevel } from './helpers.js';

const SAVE = 'test.dc.save';
const META = 'test.dc.meta';
/** 本地正午锚（⛔ 依赖测试机时区）：`dateKey()` 本地口径 ⇒ 任何 TZ 都落 `'2026-12-6'`。 */
const DAY_NOON = new Date(2026, 11, 6, 12, 0, 0).getTime();
const KEY_1206 = '2026-12-6';
const DAY_MS = 86_400_000;
const TRACKED = ['level:cleared', 'level:failed', 'timer:urgent', 'haptic:trigger', 'powerup:used', 'tray:expanded'];

/** 六关定制表（id 90–95 ⇒ uid L00090…L00095，全 tier 0 入池）。 */
const D6: readonly BeadsLevelRaw[] = [0, 1, 2, 3, 4, 5].map((i) => simpleTestLevel({ id: 90 + i }));
const DK = levelIdentityKeys(D6);
/** 每日选图下标（实现即真源；S1 另测其正确性，本处只作布景）。 */
const DAILY_IDX = pickDailyLevelIndex(KEY_1206, D6);

/** 合成关：`colors` 色 ⇒ 色数硬定档（4–5→0 / 6–8→1 / 9–12→2 / 13–16→3）。 */
function tierLevel(id: number, colors: number): BeadsLevelRaw {
  const chars = '123456789ABCDEFG'.slice(0, colors);
  return simpleTestLevel({ id, cols: colors, rows: 4, pattern: [chars, chars, chars, chars] });
}
/** 9 池内（tier 0/1/2 混合）+ 2 超难（tier 3）——30 日链用（⛔ 全量 LEVELS×30 次 `difficultyOf` 重算）。 */
const MIX: readonly BeadsLevelRaw[] = [
  ...[0, 1, 2].flatMap((m) => [tierLevel(300 + m * 3, 4), tierLevel(301 + m * 3, 6), tierLevel(302 + m * 3, 9)]),
  tierLevel(312, 13),
  tierLevel(313, 14),
];
/** 全 tier>2 表（池空回落腿）。 */
const SUPER: readonly BeadsLevelRaw[] = [tierLevel(320, 13), tierLevel(321, 13), tierLevel(322, 14)];

function nextKey(key: string): string {
  const ymd = parseDateKeyYmd(key)!;
  const d = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + 1));
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

interface DailyRigOpts {
  levels?: readonly BeadsLevelRaw[];
  metaOverrides?: Record<string, unknown>;
  /** 可变壁钟（S5 跨午夜注入）；缺省恒 `DAY_NOON`。 */
  now?: { value: number };
  /** [T-Fix-01] 开放数据域宿主注入（含 hasAuth/requestAuth 授权面）；缺省无榜宿主。 */
  openData?: GameServices['openData'];
}

/** 壳层 rig（同构 `zen-mode.test.ts::zenRig`）+ social spy + 崩溃快照写计数。 */
function dailyRig(saveOverrides: Record<string, unknown> = {}, opts: DailyRigOpts = {}) {
  const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
  const storage = platform.createStorage();
  const crashWrites = { count: 0 };
  const origSet = storage.set.bind(storage);
  storage.set = (k: string, v: string): void => {
    if (k === CRASH_KEY) crashWrites.count += 1;
    origSet(k, v);
  };
  const events = new EventBus<EventMap>();
  const adCalls = { show: 0, load: 0 };
  const rewardedAd: RewardedAdProvider = {
    load() { adCalls.load += 1; },
    isReady() { return false; },
    show() { adCalls.show += 1; },
    onRewarded() { return () => {}; },
    onClose() { return () => {}; },
    onError() { return () => {}; },
    destroy() {},
  };
  const submitCalls: Array<[string, string, number]> = [];
  const clock = opts.now ?? { value: DAY_NOON };
  const services: GameServices = {
    events, input: new InputManager(), storage,
    audio: new AudioScheduler(new NullAudioBackend()),
    rng: createRng('daily-test'), viewport: new Viewport(750, 1334),
    assets: new NullAssetProvider(), platform: platform.info,
    rewardedAd,
    capabilities: {
      social: {
        submitRankScore: (board: string, key: string, score: number) => {
          submitCalls.push([board, key, score]);
          return Promise.resolve(true);
        },
      },
    } as unknown as GameServices['capabilities'],
    // [T-Fix-01] 授权闸门腿注入（缺省 undefined ⇒ 无 provider，直开路径回归不变）。
    openData: opts.openData,
  };
  storage.set(SAVE, JSON.stringify({
    ...defaultBeadsSave(), runs: 4, onboarded: true,
    maxUnlockedKey: DK[5], lastPlayedKey: DK[4], ...saveOverrides,
  }));
  storage.set(META, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8, coins: 100, ...opts.metaOverrides }));
  const shell = new BeadsShell({
    clock: () => clock.value, initialScreen: 'menu', metaKey: META,
    play: { saveKey: SAVE, levels: opts.levels ?? D6, noBootAssembly: true },
  });
  shell.init(services);
  const counts: Record<string, number> = {};
  const haptics: Array<Record<string, unknown>> = [];
  for (const type of TRACKED) {
    counts[type] = 0;
    events.on(type, (payload: unknown) => {
      counts[type]! += 1;
      if (type === 'haptic:trigger') haptics.push(payload as Record<string, unknown>);
    });
  }
  return { shell, services, storage, events, adCalls, submitCalls, counts, haptics, crashWrites, clock };
}

type DailyRig = ReturnType<typeof dailyRig>;

function view(shell: BeadsShell): Record<string, unknown> {
  return (shell as unknown as { _metaViewData(): Record<string, unknown> })._metaViewData();
}

function pointFor(shell: BeadsShell, overlay: MetaOverlay, id: MetaAction, slot?: number) {
  const b = metaLayout(overlay, WALL_ROWS, shell.menuAnchors)
    .buttons.find((v) => v.id === id && (slot === undefined || v.slot === slot))!;
  return { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 };
}

function frameTexts(shell: BeadsShell): string[] {
  const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
  b.begin();
  shell.buildRenderModel(b);
  return b.end().commands.filter((c) => c.kind === 'text').map((c) => (c as { text: string }).text);
}

function clearPanelCenter(mode: 'daily', id: 'next' | 'retry' | 'menu') {
  const b = clearPanelLayout({ lastLevel: false, mode }).buttons.find((v) => v.id === id)!;
  return { x: (b.rect.xMin + b.rect.xMax) / 2, y: (b.rect.yMin + b.rect.yMax) / 2 };
}

function advanceFrames(shell: BeadsShell, seconds: number, step = 1 / 60): void {
  const n = Math.max(1, Math.round(seconds / step));
  for (let i = 0; i < n; i += 1) shell.update(step);
}

/** 逐格 give→select→tap 拼满当前盘（同 zen-mode S4 手法）。 */
function fillBoard(game: BeadsGame): void {
  const grid = game.grid;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      if (!grid.isFillable(row, col)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(row, col));
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(game.selectTraySlot(slot)).toBe(true);
      expect(game.tapGridCell(row, col)).toBe(true);
    }
  }
}

/** 放 `count` 颗珠造现场（不整关拼完）。 */
function placeBeads(game: BeadsGame, count: number): void {
  const grid = game.grid;
  let placed = 0;
  for (let row = 0; row < grid.rows && placed < count; row += 1) {
    for (let col = 0; col < grid.cols && placed < count; col += 1) {
      if (!grid.isFillable(row, col)) continue;
      const slot = game.giveTrayBead(grid.requiredColor(row, col));
      expect(game.selectTraySlot(slot)).toBe(true);
      expect(game.tapGridCell(row, col)).toBe(true);
      placed += 1;
    }
  }
  expect(placed).toBe(count);
}

/** 菜单 → 每日弹窗 → 开始挑战（0 心亦放行）。 */
function enterDaily(r: DailyRig): void {
  const p = pointFor(r.shell, 'none', 'open-daily');
  expect(r.shell.tapMeta(p.x, p.y)).toBe(true);
  expect(r.shell.overlay).toBe('daily');
  const q = pointFor(r.shell, 'daily', 'daily-start');
  expect(r.shell.tapMeta(q.x, q.y)).toBe(true);
  expect(r.shell.play.mode).toBe('daily');
}

function boxesOverlap(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// ═════════════════════════════════ Scenario 1 · 确定性选图 ═════════════════════════════════

describe('WXG-T-1190 Scenario 1 · 确定性同图与防连日重复', () => {
  it('fnv1a32 已知向量锁死（标准 FNV-1a 32 位 + 每日盐前缀实测值，防算法漂移）', () => {
    expect(fnv1a32('')).toBe(2166136261);
    expect(fnv1a32('a')).toBe(3826002220);
    expect(fnv1a32('foobar')).toBe(3214735720);
    expect(fnv1a32('beads-daily-v1:2026-12-6')).toBe(2415309859);
    expect(Number.isInteger(fnv1a32('x')) && fnv1a32('x') >= 0).toBe(true);
  });

  it('同日两次调用恒等（真表 LEVELS 与定制表各测），跨日可不同', () => {
    expect(pickDailyLevelIndex(KEY_1206, LEVELS)).toBe(pickDailyLevelIndex(KEY_1206, LEVELS));
    expect(pickDailyLevelIndex(KEY_1206, D6)).toBe(pickDailyLevelIndex(KEY_1206, D6));
    // [T-Fix-04] 真补零对照（⛔ 同串自比假绿，K-089）：归一化后 `YYYY-MM-DD` ≡ `YYYY-M-D`。
    expect(pickDailyLevelIndex('2026-12-06', D6)).toBe(pickDailyLevelIndex(KEY_1206, D6));
    expect(pickDailyLevelIndex('2026-02-05', LEVELS)).toBe(pickDailyLevelIndex('2026-2-5', LEVELS));
    expect(difficultyOf(LEVELS[pickDailyLevelIndex(KEY_1206, LEVELS)]!).tier).toBeLessThanOrEqual(DAILY_POOL_MAX_TIER);
  });

  it('连续 30 日逐日（跨月 + 闰日 2028-2-29）：全部结果 tier ≤ 2、同日恒等、下标合法', () => {
    let key = '2028-2-14';
    let sawLeap = false;
    for (let d = 0; d < 30; d += 1) {
      if (key === '2028-2-29') sawLeap = true;
      const idx = pickDailyLevelIndex(key, MIX);
      expect(pickDailyLevelIndex(key, MIX)).toBe(idx);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(MIX.length);
      expect(difficultyOf(MIX[idx]!).tier).toBeLessThanOrEqual(DAILY_POOL_MAX_TIER);
      key = nextKey(key);
    }
    expect(sawLeap).toBe(true); // 链确实覆盖闰日（布景有牙）
    // 真表短窗（3 日）零重复 + 入池（本版关表数据下成立，作回归钉）。
    const a = pickDailyLevelIndex('2026-12-5', LEVELS);
    const b = pickDailyLevelIndex(KEY_1206, LEVELS);
    const c = pickDailyLevelIndex('2026-12-7', LEVELS);
    expect(b).not.toBe(a);
    expect(c).not.toBe(b);
    expect(difficultyOf(LEVELS[a]!).tier).toBeLessThanOrEqual(DAILY_POOL_MAX_TIER);
    expect(difficultyOf(LEVELS[c]!).tier).toBeLessThanOrEqual(DAILY_POOL_MAX_TIER);
  });

  // `[WXG-T-1190]` 用户 2026-12-06 裁定：移位判据改为**昨日最终选图**（非昨日 rawIdx）——
  // 原 spec §3.2 逐字实现存在三日碰撞链反例（MIX 池长 9）：raw(2-18)=raw(2-17)=0 ⇒ 2-18 移槽 1；
  // raw(2-19)=1 未与 2-18 的 raw 相撞 ⇒ 不移位 ⇒ 2-18/2-19 同槽。修后严格零重复（深度 7 封顶）。
  it('相邻两日零重复：昨日已移位的碰撞链不再撞车（2026-12-06 裁定腿）', () => {
    const prev = pickDailyLevelIndex('2028-2-18', MIX);
    const today = pickDailyLevelIndex('2028-2-19', MIX);
    expect(today).not.toBe(prev); // 实测两者均为 1
  });

  it('池空回落：全 tier>2 关表仍返回合法下标；单元素池恒 0', () => {
    for (const lv of SUPER) expect(difficultyOf(lv).tier).toBeGreaterThan(DAILY_POOL_MAX_TIER);
    for (const key of ['2026-12-6', '2026-12-7', '2028-2-29']) {
      const idx = pickDailyLevelIndex(key, SUPER);
      expect(Number.isInteger(idx)).toBe(true);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(SUPER.length);
    }
    const ONE = [tierLevel(330, 4)];
    expect(pickDailyLevelIndex('2026-12-6', ONE)).toBe(0);
    expect(pickDailyLevelIndex('2026-12-7', ONE)).toBe(0);
    expect(pickDailyLevelIndex('2026-12-6', [])).toBe(0); // 空表防御腿
  });

  it('parseDateKeyYmd：越位/非法 ⇒ null；补零变体归一；闰年 2 月有牙（K-177 UTC 回比）', () => {
    expect(parseDateKeyYmd('2026-2-30')).toBeNull(); // Date.parse 会滚到 3-2，回比必须拦截
    expect(parseDateKeyYmd('2026-13-1')).toBeNull();
    expect(parseDateKeyYmd('abc')).toBeNull();
    expect(parseDateKeyYmd('')).toBeNull();
    expect(parseDateKeyYmd('2026-12-0')).toBeNull();
    expect(parseDateKeyYmd('2026-12-32')).toBeNull();
    expect(parseDateKeyYmd('2027-2-29')).toBeNull(); // 非闰年
    expect(parseDateKeyYmd('2026-02-03')).toEqual({ year: 2026, month: 2, day: 3 }); // 补零合法且归一
    expect(parseDateKeyYmd('2028-2-29')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseDateKeyYmd(KEY_1206)).toEqual({ year: 2026, month: 12, day: 6 });
  });

  it('prevDateKey / isConsecutiveDateKey：跨月、跨年、闰日、补零与非法输入', () => {
    expect(prevDateKey(KEY_1206)).toBe('2026-12-5');
    expect(prevDateKey('2026-3-1')).toBe('2026-2-28');
    expect(prevDateKey('2028-3-1')).toBe('2028-2-29');
    expect(prevDateKey('2026-1-1')).toBe('2025-12-31');
    expect(prevDateKey('garbage')).toBeNull();
    expect(isConsecutiveDateKey('2026-12-6', '2026-12-7')).toBe(true);
    expect(isConsecutiveDateKey('2026-12-06', '2026-12-7')).toBe(true); // 补零归一同判
    expect(isConsecutiveDateKey('2025-12-31', '2026-1-1')).toBe(true);
    expect(isConsecutiveDateKey('2026-12-6', '2026-12-8')).toBe(false);
    expect(isConsecutiveDateKey('2026-12-7', '2026-12-6')).toBe(false);
    expect(isConsecutiveDateKey('', '2026-12-1')).toBe(false);
  });

  it('effectiveDailyStreak / dailyMilestoneBonus 纯函数判据', () => {
    expect(effectiveDailyStreak('2026-12-6', 5, '2026-12-6')).toBe(5); // 今日已通
    expect(effectiveDailyStreak('2026-12-6', 5, '2026-12-7')).toBe(5); // 昨日连续
    expect(effectiveDailyStreak('2026-12-6', 5, '2026-12-8')).toBe(0); // 断签
    expect(effectiveDailyStreak('', 5, '2026-12-8')).toBe(0);
    expect(effectiveDailyStreak('2026-12-6', 0, '2026-12-6')).toBe(0);
    expect(dailyMilestoneBonus(3)).toBe(30);
    expect(dailyMilestoneBonus(7)).toBe(80);
    expect(dailyMilestoneBonus(1)).toBe(0);
    expect(dailyMilestoneBonus(8)).toBe(0);
    expect(dailyMilestoneBonus(0)).toBe(0);
  });
});

// ═════════════════════════════════ Scenario 2 · 连胜/发豆/迁移/云合并 ═════════════════════════════════

describe('WXG-T-1190 Scenario 2 · 7 日连胜周期、同日复刷、Meta v2→v3 与云合并', () => {
  it('computeDailyClearProgress 连续 8 天：1/2/4/5/6/8 天 30 豆、3 天 60、7 天 110、第 8 天 cycleDay=1', () => {
    let prev = { clearedDate: '', streak: 0, bestScore: 0 };
    const expectDay = [30, 30, 60, 30, 30, 30, 110, 30];
    let key = '2026-12-1';
    for (let d = 0; d < 8; d += 1) {
      const out = computeDailyClearProgress(prev, key, 500 + d);
      expect(out.firstClearToday).toBe(true);
      expect(out.streak).toBe(d + 1);
      expect(out.cycleDay).toBe(((d + 1 - 1) % DAILY_STREAK_CYCLE_DAYS) + 1);
      expect(out.totalCoins).toBe(expectDay[d]);
      expect(out.bestScore).toBe(500 + d);
      expect(out.isNewBest).toBe(true);
      prev = { clearedDate: out.clearedDate, streak: out.streak, bestScore: out.bestScore };
      key = nextKey(key);
    }
    expect(prev.streak).toBe(8); // 第 8 天回滚 cycleDay=1 但连胜天数继续累加
  });

  it('同日复刷：高分/低分均 0 豆、streak 不变、bestScore=max、isNewBest 正确；非法键零副作用', () => {
    const prev = { clearedDate: '2026-12-6', streak: 3, bestScore: 1000 };
    const hi = computeDailyClearProgress(prev, '2026-12-6', 1500);
    expect(hi.totalCoins).toBe(0);
    expect(hi.streak).toBe(3);
    expect(hi.bestScore).toBe(1500);
    expect(hi.isNewBest).toBe(true);
    expect(hi.firstClearToday).toBe(false);
    expect(hi.cycleDay).toBe(3);
    const lo = computeDailyClearProgress(prev, '2026-12-6', 800);
    expect(lo.totalCoins).toBe(0);
    expect(lo.bestScore).toBe(1000); // max 不回退
    expect(lo.isNewBest).toBe(false);
    const bad = computeDailyClearProgress(prev, '2026-2-30', 9999);
    expect(bad).toEqual({ ...prev, firstClearToday: false, cycleDay: 0, totalCoins: 0, isNewBest: false });
    const zero = computeDailyClearProgress({ clearedDate: '', streak: 0, bestScore: 0 }, '2026-12-6', -5);
    expect(zero.bestScore).toBe(0); // 负分钳 0
    expect(zero.isNewBest).toBe(false);
    expect(zero.totalCoins).toBe(DAILY_CHALLENGE_BASE_COINS);
  });

  it('断签 1 天再通 ⇒ streak=1、cycleDay=1、基础豆 30', () => {
    const out = computeDailyClearProgress({ clearedDate: '2026-12-6', streak: 7, bestScore: 2000 }, '2026-12-8', 300);
    expect(out.streak).toBe(1);
    expect(out.cycleDay).toBe(1);
    expect(out.totalCoins).toBe(30);
    expect(out.bestScore).toBe(300); // 跨日首通重置当日分
    expect(out.firstClearToday).toBe(true);
  });

  it('MetaState.recordDailyClear 端到端：发豆/事件/落盘三字段/跨日 getter 归零', () => {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    storage.set(META, JSON.stringify({ ...defaultBeadsMeta(), coins: 0, staminaCur: 8 }));
    const wallet: Array<Record<string, unknown>> = [];
    const clock = { value: DAY_NOON };
    const meta = new MetaState({
      storage, clock: () => clock.value, metaKey: META,
      emit: (type, payload) => { if (type === 'wallet:changed') wallet.push(payload as Record<string, unknown>); },
    });
    expect(meta.dailyClearedToday).toBe(false);
    expect(meta.dailyStreak).toBe(0);
    const o1 = meta.recordDailyClear(KEY_1206, 1000);
    expect(o1.totalCoins).toBe(30);
    expect(meta.coins).toBe(30);
    expect(wallet).toHaveLength(1);
    expect(meta.dailyClearedToday).toBe(true);
    expect(meta.dailyStreak).toBe(1);
    expect(meta.dailyCycleDay).toBe(1);
    expect(meta.dailyBestScoreToday).toBe(1000);
    const o2 = meta.recordDailyClear(KEY_1206, 1500); // 同日高分：0 豆、不重发事件
    expect(o2.totalCoins).toBe(0);
    expect(o2.isNewBest).toBe(true);
    expect(meta.coins).toBe(30);
    expect(wallet).toHaveLength(1);
    const o3 = meta.recordDailyClear(KEY_1206, 1200); // 同日低分
    expect(o3.isNewBest).toBe(false);
    expect(meta.dailyBestScoreToday).toBe(1500);
    // 落盘三字段（原始 JSON 对拍）。
    const doc = JSON.parse(storage.get(META)!) as BeadsMeta;
    expect(doc.version).toBe(3);
    expect(doc.dailyClearedDate).toBe(KEY_1206);
    expect(doc.dailyStreak).toBe(1);
    expect(doc.dailyBestScore).toBe(1500);
    expect(doc.coins).toBe(30);
    // 跨日（断签 2 天）⇒ 只读投影归零。
    clock.value = DAY_NOON + 2 * DAY_MS;
    expect(meta.dailyClearedToday).toBe(false);
    expect(meta.dailyStreak).toBe(0);
    expect(meta.dailyCycleDay).toBe(0);
    expect(meta.dailyBestScoreToday).toBe(0);
    const o4 = meta.recordDailyClear('2026-12-8', 800);
    expect(o4.streak).toBe(1); // 断签再通
    expect(meta.coins).toBe(60);
    expect(wallet).toHaveLength(2);
  });

  it('v1 老档 ⇒ 链式迁移 version=3 + 三每日字段缺省；v2 档 ⇒ 补三字段且旧字段无损', () => {
    expect(META_SAVE_VERSION).toBe(3);
    expect(META_MIGRATIONS[1]!({ version: 1 })).toMatchObject({
      powerupFreeUsedWindow: false, powerupFreeUsedRandom: false, powerupFreeUsedTray: false, version: 2,
    });
    expect(META_MIGRATIONS[2]!({ version: 2 })).toMatchObject({
      dailyClearedDate: '', dailyStreak: 0, dailyBestScore: 0, version: 3,
    });
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const v1 = { ...defaultBeadsMeta(), version: 1, coins: 77, staminaCur: 5 } as Record<string, unknown>;
    for (const k of ['powerupFreeUsedWindow', 'powerupFreeUsedRandom', 'powerupFreeUsedTray',
      'dailyClearedDate', 'dailyStreak', 'dailyBestScore']) delete v1[k];
    const st1 = platform.createStorage();
    st1.set(META, JSON.stringify(v1));
    const m1 = new MetaState({ storage: st1, clock: () => DAY_NOON, metaKey: META });
    expect(m1.saveManager.data.version).toBe(3);
    expect(m1.coins).toBe(77); // 无损迁移
    expect(m1.stamina).toBe(5);
    expect(m1.dailyClearedDate).toBe('');
    expect(m1.dailyStreak).toBe(0);
    expect(m1.dailyBestScoreToday).toBe(0);
    expect(m1.powerupFreeUsed).toEqual({ window: false, random: false, tray: false });
    const v2 = { ...defaultBeadsMeta(), version: 2, powerupFreeUsedWindow: true } as Record<string, unknown>;
    for (const k of ['dailyClearedDate', 'dailyStreak', 'dailyBestScore']) delete v2[k];
    const st2 = platform.createStorage();
    st2.set(META, JSON.stringify(v2));
    const m2 = new MetaState({ storage: st2, clock: () => DAY_NOON, metaKey: META });
    expect(m2.saveManager.data.version).toBe(3);
    expect(m2.saveManager.data.powerupFreeUsedWindow).toBe(true);
    expect(m2.saveManager.data.dailyClearedDate).toBe('');
    expect(m2.saveManager.data.dailyStreak).toBe(0);
    expect(m2.saveManager.data.dailyBestScore).toBe(0);
  });

  it('normalizeBeadsMeta 脏字段降级：空日期强制清零、bestScore 钳 [0, SETTLE_SCORE_MAX]、取整', () => {
    const a = normalizeBeadsMeta({ ...defaultBeadsMeta(), dailyClearedDate: '', dailyStreak: 5, dailyBestScore: 999 });
    expect(a.meta.dailyStreak).toBe(0);
    expect(a.meta.dailyBestScore).toBe(0);
    expect(a.changed).toBe(true);
    const b = normalizeBeadsMeta({ ...defaultBeadsMeta(), dailyClearedDate: KEY_1206, dailyBestScore: SETTLE_SCORE_MAX + 500 });
    expect(b.meta.dailyBestScore).toBe(SETTLE_SCORE_MAX);
    expect(b.changed).toBe(true);
    const c = normalizeBeadsMeta({ ...defaultBeadsMeta(), dailyClearedDate: KEY_1206, dailyStreak: 3.7, dailyBestScore: -4 });
    expect(c.meta.dailyStreak).toBe(3);
    expect(c.meta.dailyBestScore).toBe(0);
    const clean = normalizeBeadsMeta(defaultBeadsMeta());
    expect(clean.changed).toBe(false);
  });

  it('mergeBeadsMeta 每日三字段：同日取 max、跨日采新侧、单边空档取有值侧', () => {
    const base = defaultBeadsMeta();
    const same = mergeBeadsMeta(
      { ...base, dailyClearedDate: KEY_1206, dailyStreak: 3, dailyBestScore: 1000 },
      { ...base, dailyClearedDate: KEY_1206, dailyStreak: 5, dailyBestScore: 900 },
    );
    expect(same.dailyClearedDate).toBe(KEY_1206);
    expect(same.dailyStreak).toBe(5);
    expect(same.dailyBestScore).toBe(1000);
    const remoteNewer = mergeBeadsMeta(
      { ...base, dailyClearedDate: '2026-12-5', dailyStreak: 6, dailyBestScore: 3000 },
      { ...base, dailyClearedDate: KEY_1206, dailyStreak: 1, dailyBestScore: 500 },
    );
    expect(remoteNewer.dailyClearedDate).toBe(KEY_1206);
    expect(remoteNewer.dailyStreak).toBe(1); // 跨日采新侧，旧日值不混入
    expect(remoteNewer.dailyBestScore).toBe(500);
    const localNewer = mergeBeadsMeta(
      { ...base, dailyClearedDate: KEY_1206, dailyStreak: 2, dailyBestScore: 800 },
      { ...base, dailyClearedDate: '2026-12-4', dailyStreak: 7, dailyBestScore: 4000 },
    );
    expect(localNewer.dailyClearedDate).toBe(KEY_1206);
    expect(localNewer.dailyStreak).toBe(2);
    expect(localNewer.dailyBestScore).toBe(800);
    const oneSide = mergeBeadsMeta(base, { ...base, dailyClearedDate: KEY_1206, dailyStreak: 4, dailyBestScore: 1200 });
    expect(oneSide.dailyClearedDate).toBe(KEY_1206);
    expect(oneSide.dailyStreak).toBe(4);
    expect(oneSide.dailyBestScore).toBe(1200);
  });
});

// ═════════════════════════════════ Scenario 3 · 主菜单入口 ═════════════════════════════════

describe('WXG-T-1190 Scenario 3 · 主菜单「每日」纸钮、红点与 0 心进关', () => {
  it('12 枚菜单钮（含 open-daily / open-announcements）两两热区零重叠；dailyBox 140×88、x=586、y=galleryBox.yMax+8、热区=视觉', () => {
    const r = dailyRig();
    const layout = metaLayout('none', WALL_ROWS, r.shell.menuAnchors);
    // `[WXG-T-1265]` 主菜单 +「公告」纸钮（11→12，与 daily 左右镜像 x=24，零重叠）。
    expect(layout.buttons).toHaveLength(12);
    expect(layout.buttons.map((b) => b.id)).toContain('open-daily');
    for (let i = 0; i < layout.buttons.length; i += 1) {
      for (let j = i + 1; j < layout.buttons.length; j += 1) {
        expect(boxesOverlap(layout.buttons[i]!.box, layout.buttons[j]!.box),
          `菜单钮重叠 ${layout.buttons[i]!.id} × ${layout.buttons[j]!.id}`).toBe(false);
      }
    }
    const g = anchoredGeo(r.shell.menuAnchors!);
    expect(DAILY_MENU_BTN.x).toBe(586);
    expect(g.dailyBox.w).toBe(140);
    expect(g.dailyBox.h).toBe(88);
    expect(g.dailyBox.x).toBe(586);
    expect(g.dailyBox.y).toBe(g.galleryBox.y + g.galleryBox.h + 8);
    expect(g.dailyHit).toBe(g.dailyBox); // 热区与视觉同对象
    r.shell.dispose();
  });

  it('每日弹窗热区表：底双钮 216×88 间距 24、除模版 ✕ 牌外溢腿外两两零重叠', () => {
    // `[WXG-T-1220 包 2 · Task 4.1]` 钮行切 `tall` 模版 `DIALOG_BUTTON_ROW.two`（`216×76` 距 24、热区 88）。
    const btns = metaLayout('daily').buttons;
    const rank = btns.find((b) => b.id === 'daily-open-rank')!;
    const start = btns.find((b) => b.id === 'daily-start')!;
    expect(rank.box.w).toBe(216);
    expect(start.box.w).toBe(216);
    expect(rank.box.h).toBe(88);
    expect(start.box.h).toBe(88);
    expect(rank.box.x).toBe(147); // 牌居中 84.5 + (581-456)/2
    expect(start.box.x - (rank.box.x + rank.box.w)).toBe(24);
    for (let i = 0; i < btns.length; i += 1) {
      for (let j = i + 1; j < btns.length; j += 1) {
        const a = btns[i]!;
        const b = btns[j]!;
        if (!boxesOverlap(a.box, b.box)) continue;
        // 唯一合法相交：模版 ✕ 热区（88² 同心外扩、`closeInsetRight 40 < 44`）在牌右缘外溢 4px
        // × `dismissBand` 右侧带。两者语义同为「关每日弹窗」⇒ 无歧义；且交点必须按 `dailyLayout`
        // 的 push 序落 `close-daily`（⛔ 死区 / ⛔ 落到别的弹窗动作）。
        expect(`${a.id}×${b.id}`, '弹窗钮重叠对只允许 close-daily × dismiss-daily')
          .toBe('close-daily×dismiss-daily');
        const ix = Math.max(a.box.x, b.box.x);
        const ix2 = Math.min(a.box.x + a.box.w, b.box.x + b.box.w);
        const iy = Math.max(a.box.y, b.box.y);
        const iy2 = Math.min(a.box.y + a.box.h, b.box.y + b.box.h);
        expect(hitTestMeta('daily', (ix + ix2) / 2, (iy + iy2) / 2)?.id).toBe('close-daily');
      }
    }
  });

  it('0 心点 open-daily ⇒ 弹窗开；daily-start ⇒ mode=daily 零扣心零广告', () => {
    const r = dailyRig({}, { metaOverrides: { staminaCur: 0 } });
    const shell = r.shell;
    expect(shell.meta!.stamina).toBe(0);
    const p = pointFor(shell, 'none', 'open-daily');
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    expect(shell.overlay).toBe('daily');
    expect(shell.screen).toBe('menu'); // 弹窗未切屏
    const q = pointFor(shell, 'daily', 'daily-start');
    expect(shell.tapMeta(q.x, q.y)).toBe(true);
    expect(shell.screen).toBe('play');
    expect(shell.play.mode).toBe('daily');
    expect(shell.play.phase).toBe('playing');
    expect(shell.play.levelIndex).toBe(DAILY_IDX);
    expect(shell.meta!.stamina).toBe(0);
    expect(r.adCalls.show).toBe(0);
    expect(r.adCalls.load).toBe(0);
    shell.dispose();
  });

  it('红点判据投影：未通日 clearedToday=false 全字段齐；已通日 true 且带连胜/当日分', () => {
    const r = dailyRig();
    const v = view(r.shell).daily as Record<string, unknown>;
    expect(v).not.toBeNull();
    expect(v.dateKey).toBe(KEY_1206);
    expect(v.dateLabel).toBe('2026年12月6日');
    expect(v.levelIndex).toBe(DAILY_IDX);
    expect(v.clearedToday).toBe(false); // 红点条件
    expect(v.streak).toBe(0);
    expect(v.bestScore).toBe(0);
    expect(typeof v.difficultyLabel).toBe('string');
    r.shell.dispose();
    const r2 = dailyRig({}, {
      metaOverrides: { dailyClearedDate: KEY_1206, dailyStreak: 2, dailyBestScore: 900 },
    });
    const v2 = view(r2.shell).daily as Record<string, unknown>;
    expect(v2.clearedToday).toBe(true); // 红点消隐条件
    expect(v2.streak).toBe(2);
    expect(v2.cycleDay).toBe(2);
    expect(v2.bestScore).toBe(900);
    r2.shell.dispose();
  });
});

// ═════════════════════════════════ Scenario 4 · 对局零污染 ═════════════════════════════════

describe('WXG-T-1190 Scenario 4 · 公平 1★ 时钟、1400ms 烫熨与零主线污染', () => {
  it('通关腿：tier=1 恒 1.00× 时钟、烫熨面板、仅当日新高上报；星/分/首通/录像/崩溃快照/存档逐字节不变', () => {
    const r = dailyRig({
      // `[WXG-T-1288]` 主钮改「解锁范围内第一个 0 星关」⇒ 档需真实：前沿之前各关必有星
      // （旧档只给 L5 星、L1–L4 空 ⇒ 前沿误落 L1）。L5 星账撤下 ⇒ 普通腿通关 L5 = 前沿关，
      // 与原判据「进入 lastPlayed=L5」同落位；基线均在普通腿之后捕获，逐字节对拍不受影响。
      starsByUid: { [DK[0]!]: 3, [DK[1]!]: 3, [DK[2]!]: 3, [DK[3]!]: 3, [DK[DAILY_IDX]!]: 3 },
      firstClearByUid: { [DK[4]!]: { elapsedMs: 84320, stars: 3, clearedAtMs: DAY_NOON } },
      settleBestByUid: { [DK[4]!]: 500 },
    }, { metaOverrides: { staminaCur: 8, coins: 100 } });
    const shell = r.shell;
    const game = shell.play;
    // 普通关现场①：通关 L5 ⇒ 录像定稿；现场②：残局 + 后台暂停 ⇒ 崩溃快照落盘。
    expect(shell.startGame()).toBe(true);
    advanceFrames(shell, 1 / 60);
    fillBoard(game);
    expect(game.phase).toBe('level-clear');
    advanceFrames(shell, 0.2);
    expect(shell.replayRecorder.lastRecording).not.toBeNull();
    expect(game.retryLevel()).toBe(true);
    advanceFrames(shell, 1 / 60);
    placeBeads(game, 2);
    shell.onPause();
    expect(game.phase).toBe('paused');
    // 基线（K-245：全部字节化 / 深拷 / 原值）。
    const saveRaw = r.storage.get(SAVE);
    const crashRaw = r.storage.get(CRASH_KEY);
    expect(crashRaw).not.toBeNull();
    const coins = shell.meta!.coins;
    const stamina = shell.meta!.stamina;
    expect(stamina).toBe(6); // 普通腿扣 2 心：startGame -1 + 普通关 retryLevel 闸门 -1（daily 腿必须证明不再扣）
    const starsCopy = Array.from(game.starsByLevelRaw);
    const firstCopy = JSON.stringify(game.firstClearForLevel(4));
    const settle4 = game.settleBestForLevel(4);
    const maxUnlocked = game.maxUnlockedLevel;
    const recCopy = JSON.stringify(shell.replayRecorder.lastRecording);
    const clearedBefore = r.counts['level:cleared']!;
    expect(clearedBefore).toBe(1); // 普通关那一腿确实发过（防静默基线）
    const submitBefore = r.submitCalls.length;
    const crashWritesBefore = r.crashWrites.count;
    // 菜单 → 每日弹窗 → 开始挑战。
    shell.showMenu();
    enterDaily(r);
    expect(game.levelIndex).toBe(DAILY_IDX);
    expect(game.dailyDateKey).toBe(KEY_1206);
    expect((game as unknown as { _tierThisLevel: number })._tierThisLevel).toBe(1);
    expect(game.snapshot.timeTotal).toBe(D6[DAILY_IDX]!.time); // 恒 1.00×（该关主线 3★ ⇒ 普通档会漂 0.70×）
    fillBoard(game);
    expect(game.phase).toBe('level-clear');
    // 1400ms 烫熨：末珠触底点火门后 waveProgress>0 → ironFused → 面板开。
    advanceFrames(shell, FLIGHT_TRAY_TO_BOARD_MS / 1000 + 0.15);
    expect(game.snapshot.waveProgress).toBeGreaterThan(0);
    advanceFrames(shell, (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.6);
    expect(game.snapshot.ironFused).toBe(true);
    expect(game.snapshot.clearPanelVisible).toBe(true);
    const snap = game.snapshot; // K-245：本帧重取
    expect(snap.mode).toBe('daily');
    expect(snap.clearCoins).toBe(30);
    expect(snap.clearStars).toBeGreaterThanOrEqual(1);
    expect(snap.clearStars).toBeLessThanOrEqual(3);
    expect(snap.clearReplayAvailable).toBe(false); // 普通关有录像也不露回放钮
    expect(snap.score).toBeGreaterThan(0); // daily 复用 score 槽投影品质分
    const texts = frameTexts(shell);
    expect(texts).toContain('每日通关');
    expect(texts).toContain('好友榜');
    expect(texts).toContain('冲高分');
    expect(texts).toContain('回主界面');
    expect(texts).not.toContain('过关'); // 普通标题回退即红
    expect(texts.some((t) => t.startsWith('+30 豆'))).toBe(true);
    // 上报：仅当日新高 ⇒ 恰一次 ('daily', key, score)。
    const dailySubmits = r.submitCalls.slice(submitBefore).filter((c) => c[0] === 'daily');
    expect(dailySubmits).toEqual([['daily', KEY_1206, snap.score]]);
    // 零污染对拍（K-245：逐项重取）。
    expect(r.counts['level:cleared']).toBe(clearedBefore);
    expect(r.counts['level:failed']).toBe(0);
    expect(r.storage.get(SAVE)).toBe(saveRaw);
    expect(r.storage.get(CRASH_KEY)).toBe(crashRaw);
    expect(r.crashWrites.count).toBe(crashWritesBefore); // 每日期零崩溃快照写入
    expect(shell.meta!.coins).toBe(coins + 30); // 唯一合法增量 = 每日首通豆
    expect(shell.meta!.stamina).toBe(stamina);
    expect(Array.from(game.starsByLevelRaw)).toEqual(starsCopy);
    expect(JSON.stringify(game.firstClearForLevel(4))).toBe(firstCopy);
    expect(game.settleBestForLevel(4)).toBe(settle4);
    expect(game.maxUnlockedLevel).toBe(maxUnlocked);
    expect(JSON.stringify(shell.replayRecorder.lastRecording)).toBe(recCopy);
    // 结算「好友榜」钮 ⇒ daily 榜 + 开局日期键（spec §6 S6 结算腿）。
    const nb = clearPanelCenter('daily', 'next');
    expect(game.tapDesign(nb.x, nb.y)).toBe(true);
    expect(game.rankOpen).toBe(true);
    const rp = (game as unknown as { _rankPanel: { board: string; key: string } })._rankPanel;
    expect(rp.board).toBe('daily');
    expect(rp.key).toBe(KEY_1206);
    game.closeRank();
    advanceFrames(shell, 0.6); // 榜单淡出走完，避免残影吞掉结算面板点击
    expect(game.rankOpen).toBe(false);
    // 「冲高分」⇒ 免体力同关重开；烧 30s 再拼完 ⇒ 低分复刷 0 豆、不再上报。
    const rb = clearPanelCenter('daily', 'retry');
    expect(game.tapDesign(rb.x, rb.y)).toBe(true);
    expect(game.phase).toBe('playing');
    expect(game.mode).toBe('daily');
    expect(shell.meta!.stamina).toBe(stamina);
    advanceFrames(shell, 30);
    fillBoard(game);
    advanceFrames(shell, (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.7);
    expect(game.snapshot.clearPanelVisible).toBe(true);
    expect(game.snapshot.clearCoins).toBe(0); // 同日复刷不重发
    expect(r.submitCalls.slice(submitBefore).filter((c) => c[0] === 'daily')).toHaveLength(1);
    expect(shell.meta!.coins).toBe(coins + 30);
    expect(r.storage.get(SAVE)).toBe(saveRaw);
    expect(r.storage.get(CRASH_KEY)).toBe(crashRaw);
    // 「回主界面」⇒ 先弹退出确认；取消保持结算，确定放弃后菜单 + mode 还原 + 主线游标 L5 + 日期键清空。
    const mb = clearPanelCenter('daily', 'menu');
    expect(game.tapDesign(mb.x, mb.y)).toBe(true);
    expect(shell.screen).toBe('play');
    expect(game.phase).toBe('level-clear');
    expect(game.snapshot.failConfirming).toBe(true);
    const yesRect = failConfirmLayout().buttons.find((b) => b.id === 'confirm-yes')!.rect;
    expect(game.tapDesign((yesRect.xMin + yesRect.xMax) / 2, (yesRect.yMin + yesRect.yMax) / 2)).toBe(true);
    expect(shell.screen).toBe('menu');
    expect(game.mode).toBe('normal');
    expect(game.levelIndex).toBe(4);
    expect(game.dailyDateKey).toBe('');
    expect((view(shell).daily as Record<string, unknown>).clearedToday).toBe(true); // 红点消隐
    shell.dispose();
  });

  it('超时腿：恒 1★ 时钟耗尽 ⇒ 零 level:failed、warning 触觉、免体力重玩不清普通关残局', () => {
    const r = dailyRig({ starsByUid: { [DK[4]!]: 3, [DK[DAILY_IDX]!]: 3 } }, {
      metaOverrides: { staminaCur: 0 },
    });
    const shell = r.shell;
    const game = shell.play;
    const crashPreset = JSON.stringify({ version: 1, preset: 'normal-run-residue' });
    r.storage.set(CRASH_KEY, crashPreset);
    const crashWritesAfterPreset = r.crashWrites.count;
    const saveRaw = r.storage.get(SAVE);
    enterDaily(r);
    expect(shell.meta!.stamina).toBe(0);
    expect(game.snapshot.timeTotal).toBe(D6[DAILY_IDX]!.time);
    placeBeads(game, 1);
    // 起闸：生产置位点 = 取回/换色/求解（托盘直放不置位，core-loop.test.ts:192 同款直写先例）。
    (game as unknown as { _clockArmed: boolean })._clockArmed = true;
    advanceFrames(shell, D6[DAILY_IDX]!.time + 5);
    expect(game.phase).toBe('game-over');
    expect(r.counts['level:failed']).toBe(0);
    expect(r.counts['level:cleared']).toBe(0);
    expect(r.haptics.some((h) => h.kind === 'warning')).toBe(true);
    // 免体力重玩（0 心放行）且不清普通关崩溃快照。
    expect(game.retryLevel()).toBe(true);
    expect(game.phase).toBe('playing');
    expect(game.mode).toBe('daily');
    expect(shell.meta!.stamina).toBe(0);
    expect(r.storage.get(CRASH_KEY)).toBe(crashPreset);
    expect(r.crashWrites.count).toBe(crashWritesAfterPreset);
    expect(r.storage.get(SAVE)).toBe(saveRaw); // 超时/重玩全程零主线存档写入
    shell.showMenu();
    expect(game.mode).toBe('normal');
    expect(game.levelIndex).toBe(4);
    shell.dispose();
  });
});

// ═════════════════════════════════ Scenario 5 · 跨午夜边界 ═════════════════════════════════

describe('WXG-T-1190 Scenario 5 · 跨午夜开局键锁定', () => {
  it('23:58 开局、00:02 通关 ⇒ 记账/上报均按开局 2026-12-6 入账', () => {
    const clock = { value: new Date(2026, 11, 6, 23, 58, 0).getTime() };
    const r = dailyRig({ starsByUid: { [DK[DAILY_IDX]!]: 3 } }, {
      now: clock, metaOverrides: { staminaCur: 5 },
    });
    const shell = r.shell;
    const game = shell.play;
    enterDaily(r);
    expect(game.dailyDateKey).toBe('2026-12-6');
    // 拨到次日 00:02：壳层今日键已翻日，对局仍持开局键。
    clock.value = new Date(2026, 11, 7, 0, 2, 0).getTime();
    expect(shell.meta!.todayDateKey).toBe('2026-12-7');
    advanceFrames(shell, 1 / 60);
    expect(game.dailyDateKey).toBe('2026-12-6');
    fillBoard(game);
    advanceFrames(shell, (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.7);
    expect(game.snapshot.clearPanelVisible).toBe(true);
    expect(r.submitCalls).toEqual([['daily', '2026-12-6', game.snapshot.score]]);
    expect(shell.meta!.dailyClearedDate).toBe('2026-12-6'); // 连胜/发豆按开局键入账
    expect(shell.meta!.coins).toBe(130); // 100 + 30
    expect(shell.meta!.dailyClearedToday).toBe(false); // 次日视角：昨日已通、今日未通
    shell.dispose();
  });
});

// ═════════════════════════════════ Scenario 6 · 协议面 ═════════════════════════════════

describe('WXG-T-1190 Scenario 6 · 单键上报协议与每日弹窗跳榜链路', () => {
  it('wechat 驱动 submitRankScore：合法 daily 写单键 beads_daily_score="<key>:<round(score)>"', async () => {
    const kv: Array<{ key: string; value: string }> = [];
    const wx = {
      setUserCloudStorage: (o: { KVDataList: Array<{ key: string; value: string }>; success?: () => void }) => {
        kv.push(...o.KVDataList);
        o.success?.();
      },
    } as unknown as WxApi;
    const driver = new WechatMiniGameDriver(wx);
    await expect(driver.submitRankScore('daily', KEY_1206, 1234.6)).resolves.toBe(true);
    expect(kv).toEqual([{ key: 'beads_daily_score', value: '2026-12-6:1235' }]);
    await expect(driver.submitRankScore('daily', '2026-12-6', 0)).resolves.toBe(true);
    expect(kv[1]).toEqual({ key: 'beads_daily_score', value: '2026-12-6:0' }); // 0 分合法（非负有限）
  });

  it('非法入参 ⇒ false 且零写入（key 空/含冒号、score 负/NaN/Infinity）；settle-total 行为回归不变', async () => {
    const kv: Array<{ key: string; value: string }> = [];
    const wx = {
      setUserCloudStorage: (o: { KVDataList: Array<{ key: string; value: string }>; success?: () => void }) => {
        kv.push(...o.KVDataList);
        o.success?.();
      },
    } as unknown as WxApi;
    const driver = new WechatMiniGameDriver(wx);
    await expect(driver.submitRankScore('daily', '', 100)).resolves.toBe(false);
    await expect(driver.submitRankScore('daily', '2026:12:6', 100)).resolves.toBe(false);
    await expect(driver.submitRankScore('daily', KEY_1206, -1)).resolves.toBe(false);
    await expect(driver.submitRankScore('daily', KEY_1206, Number.NaN)).resolves.toBe(false);
    await expect(driver.submitRankScore('daily', KEY_1206, Number.POSITIVE_INFINITY)).resolves.toBe(false);
    expect(kv).toHaveLength(0);
    // settle-total 旧判据回归（minigame-drivers.test.ts 同值）。
    await expect(driver.submitRankScore('settle-total', '', 4200)).resolves.toBe(true);
    expect(kv).toEqual([{ key: 'beads_settle_total', value: '4200' }]);
    await expect(driver.submitRankScore('settle', 'L00090', 300)).resolves.toBe(false); // 逐关榜仍拒
    expect(kv).toHaveLength(1);
    // 宿主无 setUserCloudStorage / 抛错 ⇒ false 零副作用。
    await expect(new WechatMiniGameDriver({} as WxApi).submitRankScore('daily', KEY_1206, 5)).resolves.toBe(false);
    const boom = { setUserCloudStorage: () => { throw new Error('wx fail'); } } as unknown as WxApi;
    await expect(new WechatMiniGameDriver(boom).submitRankScore('daily', KEY_1206, 5)).resolves.toBe(false);
  });

  it('壳层链路：daily-open-rank 先关每日弹窗再 openRank("daily", 当日键)（防遮挡）', () => {
    const r = dailyRig();
    const shell = r.shell;
    const game = shell.play;
    const p = pointFor(shell, 'none', 'open-daily');
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    expect(shell.overlay).toBe('daily');
    const q = pointFor(shell, 'daily', 'daily-open-rank');
    expect(shell.tapMeta(q.x, q.y)).toBe(true);
    expect(shell.overlay).toBe('none'); // 弹窗先关
    expect(shell.screen).toBe('menu');
    expect(game.rankOpen).toBe(true);
    const rp = (game as unknown as { _rankPanel: { board: string; key: string } })._rankPanel;
    expect(rp.board).toBe('daily');
    expect(rp.key).toBe(KEY_1206);
    // close-daily 腿：重开弹窗后点 ✕ ⇒ 关窗零榜。
    game.closeRank();
    advanceFrames(shell, 0.6); // 关窗淡出走完（visible 才落 false）
    expect(game.rankOpen).toBe(false);
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    const x = pointFor(shell, 'daily', 'close-daily');
    expect(shell.tapMeta(x.x, x.y)).toBe(true);
    expect(shell.overlay).toBe('none');
    expect(game.rankOpen).toBe(false);
    shell.dispose();
  });

  // [T-Fix-01] 每日结算「好友榜」必须走 openRank 完整授权闸门（ADR-0035 §3.4 Q2）。
  it('结算「好友榜」授权闸门：拒绝 ⇒ no-auth 零 init/query；通过 ⇒ 正常开 daily 榜', async () => {
    const flush = () => new Promise<void>((res) => setTimeout(res, 0));
    const authRig = (granted: boolean) => {
      const mock = new MockOpenDataProvider({ rows: 3 });
      const calls = { has: 0, request: 0 };
      const provider = {
        send: (m: Parameters<typeof mock.send>[0]) => mock.send(m),
        onMessage: (cb: Parameters<typeof mock.onMessage>[0]) => mock.onMessage(cb),
        destroy: () => mock.destroy(),
        hasAuth: async () => { calls.has += 1; return false; }, // 未授权 ⇒ 触发 requestAuth
        requestAuth: async () => { calls.request += 1; return granted; },
      };
      const r = dailyRig({}, { openData: provider });
      enterDaily(r);
      fillBoard(r.shell.play);
      advanceFrames(r.shell, (CLEAR_PANEL_DELAY_MS + FLIGHT_TRAY_TO_BOARD_MS) / 1000 + 0.7);
      expect(r.shell.play.snapshot.clearPanelVisible).toBe(true);
      return { r, mock, calls };
    };
    // 拒绝腿：no-auth、零 init/rank:query（真机误落空画布的回归位）。
    const deny = authRig(false);
    const nb = clearPanelCenter('daily', 'next');
    expect(deny.r.shell.play.tapDesign(nb.x, nb.y)).toBe(true);
    await flush();
    await flush();
    const rp = (deny.r.shell.play as unknown as { _rankPanel: { state: string; board: string } })._rankPanel;
    expect(rp.state).toBe('no-auth');
    expect(deny.calls.request).toBe(1);
    expect(deny.mock.sent.filter((m) => m.type === 'init' || m.type === 'rank:query')).toHaveLength(0);
    deny.r.shell.dispose();
    // 通过腿：正常开 daily 榜（init.board='daily' + query.key=开局键）。
    const pass = authRig(true);
    const nb2 = clearPanelCenter('daily', 'next');
    expect(pass.r.shell.play.tapDesign(nb2.x, nb2.y)).toBe(true);
    await flush();
    await flush();
    const rp2 = (pass.r.shell.play as unknown as { _rankPanel: { state: string; board: string; key: string } })._rankPanel;
    expect(rp2.board).toBe('daily');
    expect(rp2.key).toBe(KEY_1206);
    const inits = pass.mock.sent.filter((m) => m.type === 'init') as Array<{ board: string }>;
    expect(inits[inits.length - 1]!.board).toBe('daily');
    expect(pass.mock.sent.some((m) => m.type === 'rank:query')).toBe(true);
    pass.r.shell.dispose();
  });

  // [T-Fix-03] 首帧前直点主菜单「好友榜」⇒ open-rank 已同步当日键；局内键优先级：开局快照 > 壳层键。
  it('首帧前 open-rank 切 tab-daily ⇒ key=当日键非空串；每日局内回落开局快照', () => {
    const r = dailyRig();
    const shell = r.shell;
    const game = shell.play;
    // ⛔ 不调 buildRenderModel / advanceFrames —— 首帧前现场。
    const p = pointFor(shell, 'none', 'open-rank');
    expect(shell.tapMeta(p.x, p.y)).toBe(true);
    expect(game.rankOpen).toBe(true);
    const rp = (game as unknown as { _rankPanel: { board: string; key: string; tap(a: string): void; state: string } })._rankPanel;
    rp.tap('tab-daily');
    expect(rp.board).toBe('daily');
    expect(rp.key).toBe(KEY_1206); // 修复前 = ''（_menuDailyDateKey 未同步）
    game.closeRank();
    // 局内优先级腿：每日局已开（开局快照=KEY_1206）、壳层键为陈旧次日 ⇒ Tab 键取快照非壳层键。
    enterDaily(r);
    (game as unknown as { _menuDailyDateKey: string | null })._menuDailyDateKey = '2026-12-8';
    game.openRank('settle-total', '');
    const rp2 = (game as unknown as { _rankPanel: { board: string; key: string; tap(a: string): void } })._rankPanel;
    rp2.tap('tab-daily');
    expect(rp2.key).toBe(KEY_1206); // 开局快照优先（spec §6 S5 同口径；修复前取陈旧壳层键）
    game.closeRank();
    shell.dispose();
  });
});

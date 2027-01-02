/**
 * `[WXG-T-1351 · spec §2.2 / §2.6 / §6-7]` 渐进功能开启矩阵、单槽通知队列、
 * 局内首次引导互斥门与宿主接线（只读快照 / 引导门 / 晋升音效与埋点）。
 */
import { describe, it, expect, vi } from 'vitest';
import { EventBus, type EventMap, type GameServices, type Storage } from '@wxgame/framework';
import {
  IN_RUN_GUIDE_IDS,
  InRunGuideGate,
  MetaNoticeQueue,
  guideLevelOf,
  resolveProgressiveUnlock,
  type MetaNotice,
  type ProgressiveUnlockFacts,
} from '../src/systems/progressive-unlock.js';
import { AnalyticsFeature } from '../src/features/analytics-feature.js';
import {
  AUDIO_CLIP_APPRENTICE_RANKUP,
  CLEAR_COIN_FIRST,
  CLEAR_COIN_FIRST_BOSS,
  CLEAR_COIN_FIRST_BY_ARC,
  CLEAR_COIN_REPLAY_NORMAL,
  STAMINA_MAX,
  STAMINA_REGEN_MIN_MS,
  firstClearCoinTable,
} from '../src/config/tuning.js';
import {
  buildDailyPrepViewData,
  pickDailyPrepTasks,
  type StampEvalFacts,
} from '../src/systems/daily-challenge.js';
import { MetaState } from '../src/game/meta-state.js';
import {
  META_SAVE_VERSION,
  defaultBeadsMeta,
  normalizeBeadsMeta,
} from '../src/game/meta-save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const BASE_FACTS: ProgressiveUnlockFacts = {
  clearedCount: 0,
  firstThreeArcsStars: 0,
  coins: 0,
  hasFailedInArc0Opening: false,
  usedPowerupCount: 0,
  isNextDayLogin: false,
  clearedArc0Boss: false,
  clearedArc2Boss: false,
};

function facts(patch: Partial<ProgressiveUnlockFacts> = {}): ProgressiveUnlockFacts {
  return { ...BASE_FACTS, ...patch };
}

describe('[WXG-T-1351 · spec §2.2] resolveProgressiveUnlock 渐进开启矩阵', () => {
  it('新号：仅 start / openSettings 恒开；展厅在学徒页、道具栏隐藏', () => {
    expect(resolveProgressiveUnlock(facts())).toEqual({
      start: true,
      openSettings: true,
      openGallery: false,
      galleryRightTab: 'apprentice',
      openSignin: false,
      catPet: false,
      openSkins: false,
      clearSkinsBannerEligible: false,
      carouselAndLevels: false,
      botDemo: false,
      powerupBarVisible: false,
      openRank: false,
      dailyPrepTabVisible: false,
      openDaily: false,
      stampsUnlocked: false,
      s12HandedOff: false,
    });
  });

  it('clearedCount 阈值：1/2/4/5/7/9/27 逐级开放且不提前', () => {
    const at1 = resolveProgressiveUnlock(facts({ clearedCount: 1 }));
    // `[2026-12-26]` L01 先开 7 日签到，L02 再开展厅。
    expect(at1.openSignin).toBe(true);
    expect(at1.openGallery).toBe(false);
    expect(at1.galleryRightTab).toBe('apprentice');
    // `[WXG-T-1517]` 道具栏前移至 L02（通关 L01 即开）。
    expect(at1.powerupBarVisible).toBe(true);

    const at2 = resolveProgressiveUnlock(facts({ clearedCount: 2 }));
    expect(at2.openGallery).toBe(true);
    expect(at2.openSignin).toBe(true);
    expect(at2.catPet).toBe(true);
    expect(at2.openSkins).toBe(false);

    const at4 = resolveProgressiveUnlock(facts({ clearedCount: 4 }));
    expect(at4.openSkins).toBe(true); // v4.6 防空跑：通关到 4 即开皮肤
    expect(at4.clearSkinsBannerEligible).toBe(false); // 横幅严格看豆
    expect(at4.carouselAndLevels).toBe(true);
    expect(at4.botDemo).toBe(true);
    expect(at4.powerupBarVisible).toBe(true);
    expect(at4.openRank).toBe(false);
    expect(at4.dailyPrepTabVisible).toBe(false);

    const at7 = resolveProgressiveUnlock(facts({ clearedCount: 7 }));
    expect(at7.dailyPrepTabVisible).toBe(true);
    expect(at7.openDaily).toBe(false);

    const at9 = resolveProgressiveUnlock(facts({ clearedCount: 9 }));
    expect(at9.openDaily).toBe(true);
    expect(at9.stampsUnlocked).toBe(true);
    expect(at9.galleryRightTab).toBe('stamps');
    expect(at9.s12HandedOff).toBe(false);

    const at27 = resolveProgressiveUnlock(facts({ clearedCount: 27 }));
    expect(at27.s12HandedOff).toBe(true);
  });

  it('星数 / 豆 / 首败 / 道具 / 次日登录 / 章 Boss 旁路', () => {
    expect(resolveProgressiveUnlock(facts({ firstThreeArcsStars: 12 })).openRank).toBe(true);
    expect(resolveProgressiveUnlock(facts({ firstThreeArcsStars: 11 })).openRank).toBe(false);

    const rich = resolveProgressiveUnlock(facts({ coins: 150 }));
    expect(rich.openSkins).toBe(true);
    expect(rich.clearSkinsBannerEligible).toBe(true);
    expect(rich.carouselAndLevels).toBe(false); // 豆不替代通关门槛
    expect(resolveProgressiveUnlock(facts({ coins: 149 })).clearSkinsBannerEligible).toBe(false);

    const failed = resolveProgressiveUnlock(facts({ hasFailedInArc0Opening: true }));
    expect(failed.botDemo).toBe(true);
    expect(failed.powerupBarVisible).toBe(false); // L01 首败仍保持隐藏

    expect(resolveProgressiveUnlock(facts({ usedPowerupCount: 1 })).powerupBarVisible).toBe(true);
    expect(resolveProgressiveUnlock(facts({ isNextDayLogin: true })).dailyPrepTabVisible).toBe(true);

    const arc0Boss = resolveProgressiveUnlock(facts({ clearedArc0Boss: true }));
    expect(arc0Boss.openDaily).toBe(true);
    expect(arc0Boss.stampsUnlocked).toBe(true);
    expect(arc0Boss.galleryRightTab).toBe('stamps');

    const arc2Boss = resolveProgressiveUnlock(facts({ clearedArc2Boss: true }));
    expect(arc2Boss.s12HandedOff).toBe(true);
  });

  it('老档与测试夹具兼容铁律：legacyFullUnlock 或 clearedCount >= 9 ⇒ 全入口默认全解锁', () => {
    const legacy = resolveProgressiveUnlock(facts({
      legacyFullUnlock: true,
      coins: 0,
      clearedCount: 0,
    }));
    expect(legacy).toEqual({
      start: true,
      openSettings: true,
      openGallery: true,
      galleryRightTab: 'stamps',
      openSignin: true,
      catPet: true,
      openSkins: true,
      clearSkinsBannerEligible: false, // coins >= 150 严格判据仍生效
      carouselAndLevels: true,
      botDemo: true,
      powerupBarVisible: true,
      openRank: true,
      dailyPrepTabVisible: true,
      openDaily: true,
      stampsUnlocked: true,
      s12HandedOff: false,
    });
    // 老档 9 关：默认全解锁但不自动交棒 S12（需 27 关 / A02 Boss）
    const nine = resolveProgressiveUnlock(facts({ clearedCount: 9 }));
    expect(nine.powerupBarVisible).toBe(true);
    expect(nine.galleryRightTab).toBe('stamps');
    expect(nine.stampsUnlocked).toBe(true);
    expect(nine.s12HandedOff).toBe(false);
    expect(resolveProgressiveUnlock(facts({ legacyFullUnlock: true, clearedCount: 27 })).s12HandedOff).toBe(true);
  });
});

describe('[WXG-T-1351 · spec §2.2] MetaNoticeQueue 单槽优先级队列', () => {
  const notice = (id: string, kind: MetaNotice['kind']): MetaNotice => ({ id, kind });

  it('优先级 feature_unlock > s12_stamp_banner > powerup_first_gift；每次只弹最高 1 条', () => {
    const q = new MetaNoticeQueue();
    expect(q.peek()).toBeNull();
    expect(q.dequeue()).toBeNull();
    expect(q.enqueue(notice('gift-1', 'powerup_first_gift'))).toBe(true);
    expect(q.enqueue(notice('stamp-1', 's12_stamp_banner'))).toBe(true);
    expect(q.enqueue(notice('unlock-1', 'feature_unlock'))).toBe(true);
    expect(q.size).toBe(3);
    expect(q.peek()?.id).toBe('unlock-1');
    expect(q.dequeue()?.id).toBe('unlock-1');
    expect(q.dequeue()?.id).toBe('stamp-1');
    expect(q.dequeue()?.id).toBe('gift-1');
    expect(q.dequeue()).toBeNull();
    expect(q.size).toBe(0);
  });

  it('同优先级 FIFO；同 id 幂等去重；非法条目零副作用', () => {
    const q = new MetaNoticeQueue<MetaNotice>();
    expect(q.enqueue(notice('a', 'feature_unlock'))).toBe(true);
    expect(q.enqueue(notice('b', 'feature_unlock'))).toBe(true);
    expect(q.enqueue(notice('a', 'feature_unlock'))).toBe(false); // 同 id 重复
    expect(q.enqueue(notice('', 'feature_unlock'))).toBe(false);
    expect(q.enqueue({ id: 'bad', kind: 'nope' as MetaNotice['kind'] })).toBe(false);
    expect(q.enqueue(null as unknown as MetaNotice)).toBe(false);
    expect(q.size).toBe(2);
    expect(q.dequeue()?.id).toBe('a');
    expect(q.dequeue()?.id).toBe('b');
  });

  it('clear 清空待弹队列但保留已入队 id 去重档（防重复播报）', () => {
    const q = new MetaNoticeQueue();
    expect(q.enqueue(notice('unlock-1', 'feature_unlock'))).toBe(true);
    expect(q.enqueue(notice('stamp-1', 's12_stamp_banner'))).toBe(true);
    q.clear();
    expect(q.size).toBe(0);
    expect(q.peek()).toBeNull();
    expect(q.enqueue(notice('unlock-1', 'feature_unlock'))).toBe(false);
    expect(q.enqueue(notice('feature-2', 'feature_unlock'))).toBe(true);
    expect(q.size).toBe(1);
  });
});

describe('[WXG-T-1351 · spec §2.2 / §6-7] InRunGuideGate 互斥与节流', () => {
  it('IN_RUN_GUIDE_IDS 六类位索引与等级映射完整', () => {
    expect([...IN_RUN_GUIDE_IDS]).toEqual([
      'tray_batch_pair',
      'large_board_zoom',
      'blocked_zero_empty',
      'flow_combo_lv2',
      'urgent_with_hourglass',
      'tray_near_full',
    ]);
    expect(IN_RUN_GUIDE_IDS.tray_batch_pair).toBe(0);
    expect(IN_RUN_GUIDE_IDS.large_board_zoom).toBe(1);
    expect(IN_RUN_GUIDE_IDS.blocked_zero_empty).toBe(2);
    expect(IN_RUN_GUIDE_IDS.flow_combo_lv2).toBe(3);
    expect(IN_RUN_GUIDE_IDS.urgent_with_hourglass).toBe(4);
    expect(IN_RUN_GUIDE_IDS.tray_near_full).toBe(5);
    expect(guideLevelOf('tray_batch_pair')).toBe('normal');
    expect(guideLevelOf('large_board_zoom')).toBe('normal');
    expect(guideLevelOf('flow_combo_lv2')).toBe('normal');
    expect(guideLevelOf('blocked_zero_empty')).toBe('emergency');
    expect(guideLevelOf('urgent_with_hourglass')).toBe('emergency');
    expect(guideLevelOf('tray_near_full')).toBe('emergency');
    expect(guideLevelOf(0)).toBe('normal');
    expect(guideLevelOf(5)).toBe('emergency');
    expect(guideLevelOf(-1)).toBeNull();
    expect(guideLevelOf(6)).toBeNull();
    expect(guideLevelOf(1.5)).toBeNull();
    expect(guideLevelOf('nope' as never)).toBeNull();
  });

  it('普通泡间隔 >= 10000ms；边界 9999 拦截 / 10000 放行；单次弹出即置位 seen 掩码', () => {
    const gate = new InRunGuideGate();
    expect(gate.tryTrigger('tray_batch_pair', 0)).toBe(true);
    expect(gate.activeGuideId).toBe(0);
    expect(gate.activeLevel).toBe('normal');
    expect(gate.seenGuideMask).toBe(1 << 0);
    expect(gate.isSeen('tray_batch_pair')).toBe(true);
    expect(gate.dismiss()).toBe(true);
    expect(gate.activeGuideId).toBe(-1);
    expect(gate.tryTrigger('large_board_zoom', 9999)).toBe(false);
    expect(gate.isSeen('large_board_zoom')).toBe(false);
    expect(gate.tryTrigger('large_board_zoom', 10000)).toBe(true);
    expect(gate.seenGuideMask).toBe((1 << 0) | (1 << 1));
  });

  it('单局最多 2 条普通泡：第 3 条即使间隔足够也被拦截', () => {
    const gate = new InRunGuideGate();
    expect(gate.tryTrigger('tray_batch_pair', 0)).toBe(true);
    gate.dismiss();
    expect(gate.tryTrigger('large_board_zoom', 10000)).toBe(true);
    gate.dismiss();
    expect(gate.normalShownThisRun).toBe(2);
    expect(gate.canShow('flow_combo_lv2', 100000)).toBe(false);
    expect(gate.tryTrigger('flow_combo_lv2', 100000)).toBe(false);
    expect(gate.seenGuideMask & (1 << 3)).toBe(0);
  });

  it('同屏最多 1 条：普通泡未关拦截下一条；仅急救泡可打断当前普通泡；急救泡不可被普通泡打断', () => {
    const gate = new InRunGuideGate();
    expect(gate.tryTrigger('tray_batch_pair', 0)).toBe(true);
    expect(gate.tryTrigger('large_board_zoom', 20000)).toBe(false); // 普通泡在屏（同屏排他+黑名单外）
    expect(gate.activeGuideId).toBe(0);
    // 急救泡打断普通泡
    expect(gate.tryTrigger('tray_near_full', 10)).toBe(true);
    expect(gate.activeGuideId).toBe(5);
    expect(gate.activeLevel).toBe('emergency');
    // 急救泡在屏：任何泡（含另一急救泡）均拦截
    expect(gate.tryTrigger('blocked_zero_empty', 20)).toBe(false);
    expect(gate.canShow('flow_combo_lv2', 30000)).toBe(false);
    expect(gate.dismiss()).toBe(true);
    expect(gate.dismiss()).toBe(false);
    // 急救泡不占普通泡配额/间隔
    expect(gate.normalShownThisRun).toBe(1);
    expect(gate.tryTrigger('large_board_zoom', 10000)).toBe(true);
  });

  it('resetRun / startRun 复位同屏与单局计数但不清 seenGuideMask；新局普通间隔重新起算', () => {
    const gate = new InRunGuideGate();
    expect(gate.tryTrigger('tray_batch_pair', 0)).toBe(true);
    gate.dismiss();
    expect(gate.tryTrigger('large_board_zoom', 10000)).toBe(true);
    gate.dismiss();
    expect(gate.canShow('flow_combo_lv2', 50000)).toBe(false); // 达单局上限 2
    gate.startRun(0);
    expect(gate.normalShownThisRun).toBe(0);
    expect(gate.isSeen('tray_batch_pair')).toBe(true); // 已见位保留（全账号一次）
    expect(gate.tryTrigger('tray_batch_pair', 0)).toBe(false);
    expect(gate.tryTrigger('flow_combo_lv2', 50000)).toBe(true); // 新局可弹（间隔锚清空）
  });

  it('setSeenGuideMask 同步账号已见位；非有限 nowMs / 非法 id 一律 false 且零副作用', () => {
    const gate = new InRunGuideGate();
    gate.setSeenGuideMask((1 << 0) | (1 << 5));
    expect(gate.seenGuideMask).toBe((1 << 0) | (1 << 5));
    expect(gate.isSeen(0)).toBe(true);
    expect(gate.isSeen('tray_near_full')).toBe(true);
    expect(gate.isSeen('large_board_zoom')).toBe(false);
    expect(gate.tryTrigger('tray_batch_pair', 100000)).toBe(false);
    expect(gate.tryTrigger('tray_near_full', 100000)).toBe(false);
    expect(gate.tryTrigger(99 as never, 100000)).toBe(false);
    expect(gate.tryTrigger('nope' as never, 100000)).toBe(false);
    expect(gate.tryTrigger('large_board_zoom', Number.NaN)).toBe(false);
    expect(gate.tryTrigger('large_board_zoom', Number.POSITIVE_INFINITY)).toBe(false);
    expect(gate.seenGuideMask).toBe((1 << 0) | (1 << 5));
    expect(gate.activeGuideId).toBe(-1);
  });

  it('别名 request / trigger / requestGuide / dismissActive 与主入口同口径', () => {
    const gate = new InRunGuideGate();
    expect(gate.request('tray_batch_pair', 0)).toBe(true);
    expect(gate.dismissActive()).toBe(true);
    expect(gate.trigger('large_board_zoom', 10000)).toBe(true);
    expect(gate.dismissActive()).toBe(true);
    expect(gate.requestGuide('blocked_zero_empty', 20000)).toBe(true); // 两条普通泡已满 ⇒ 用急救泡验别名
    expect(gate.activeId).toBe(2);
    expect(gate.dismissActive()).toBe(true);
  });
});

describe('[WXG-T-1351 · spec §2.6] 宿主接线（只读快照 / 引导门 / 晋升音效与埋点）', () => {
  function mkGame(saveKey: string) {
    return createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel({ id: 90 })],
      saveKey: `wxgame.beads.test.${saveKey}`,
    });
  }

  it('快照只读投影字段默认值与 setter 生效（apprenticeRank / activeInRunGuideId / powerupBarVisible）', () => {
    const h = mkGame('pu-snapshot');
    const game = h.game;
    h.advance(1 / 60);
    expect(game.snapshot.apprenticeRank).toBe(0);
    expect(game.snapshot.activeInRunGuideId).toBe(-1);
    expect(game.snapshot.powerupBarVisible).toBe(true);

    game.setApprenticeRank(3);
    expect(game.apprenticeRank).toBe(3);
    game.setPowerupBarVisible(false);
    h.advance(1 / 60);
    expect(game.snapshot.apprenticeRank).toBe(3);
    expect(game.snapshot.powerupBarVisible).toBe(false);

    game.setApprenticeRank(99); // 钳 0..4
    expect(game.apprenticeRank).toBe(4);
    game.setApprenticeRank(-5);
    expect(game.apprenticeRank).toBe(0);
    game.setApprenticeRank(Number.NaN);
    expect(game.apprenticeRank).toBe(0);
  });

  it('applyApprenticeFlowModifiers 按阶位注入本局修饰器（提前毕业不提前开定心印）', () => {
    const h = mkGame('pu-flow');
    const game = h.game;
    const internals = game as unknown as {
      _flowModifiers: {
        idleDelayMs: number;
        selectedIdleDelayMs: number;
        locateEnabled: boolean;
        locateCooldownMs: number;
        openingHintDelayMs: number | null;
        hintStyleTier: string;
      };
    };
    game.applyApprenticeFlowModifiers(2, false);
    expect(game.apprenticeRank).toBe(2);
    expect(internals._flowModifiers.locateEnabled).toBe(true);
    expect(internals._flowModifiers.locateCooldownMs).toBe(7000);
    expect(internals._flowModifiers.openingHintDelayMs).toBeNull();

    game.applyApprenticeFlowModifiers(4, true, false); // 提前毕业未交棒
    expect(internals._flowModifiers.openingHintDelayMs).toBeNull();
    expect(internals._flowModifiers.hintStyleTier).toBe('B');
    expect(internals._flowModifiers.idleDelayMs).toBe(4500);

    game.applyApprenticeFlowModifiers(4, true, true); // 已交棒且佩戴定心印
    expect(internals._flowModifiers.openingHintDelayMs).toBe(2000);
    expect(game.snapshot.apprenticeRank).toBe(4);
  });

  it('tryInRunGuide / dismissInRunGuide：确定性运行钟门控 + 广播 in_run_guide + 快照投影', () => {
    const h = mkGame('pu-guide');
    const game = h.game;
    const emitted: Array<Record<string, unknown>> = [];
    h.services.events.on('in_run_guide', (payload) => { emitted.push(payload as Record<string, unknown>); });

    expect(game.tryInRunGuide(IN_RUN_GUIDE_IDS.tray_batch_pair)).toBe(true);
    h.advance(1 / 60);
    expect(game.activeInRunGuideId).toBe(0);
    expect(game.snapshot.activeInRunGuideId).toBe(0);
    expect(game.seenGuideMask).toBe(1 << 0);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({ guideId: 0, level: 'normal', mode: 'normal' });

    expect(game.dismissInRunGuide()).toBe(true);
    expect(game.dismissInRunGuide()).toBe(false);
    h.advance(1 / 60);
    expect(game.snapshot.activeInRunGuideId).toBe(-1);

    // 运行钟尚不足 10000ms ⇒ 普通泡被间隔门拦截
    expect(game.tryInRunGuide(IN_RUN_GUIDE_IDS.large_board_zoom)).toBe(false);
    expect(emitted).toHaveLength(1);

    // 急救泡可打断：新局先弹普通泡，再弹急救泡
    game.goToLevel(0);
    h.advance(1 / 60);
    expect(game.tryInRunGuide('large_board_zoom')).toBe(true);
    expect(game.tryInRunGuide('tray_near_full')).toBe(true); // 急救打断普通
    expect(game.activeInRunGuideId).toBe(5);
    expect(emitted[emitted.length - 1]).toMatchObject({ guideId: 5, level: 'emergency', mode: 'normal' });

    // 读档/云合并注入已见掩码
    game.setSeenGuideMask((1 << 0) | (1 << 5));
    expect(game.seenGuideMask).toBe((1 << 0) | (1 << 5));
  });

  it('apprentice:rankup 事件 → AUDIO_CLIP_APPRENTICE_RANKUP（effects-dispatch 接线）', () => {
    const h = mkGame('pu-rankup-audio');
    h.services.audio.flush(0);
    h.audio.played.length = 0;
    h.services.events.emit('apprentice:rankup', { fromRank: 0, toRank: 1, level: 1 });
    h.services.audio.flush(1 / 60);
    expect(h.audio.played).toContain(AUDIO_CLIP_APPRENTICE_RANKUP);
  });

  it('AnalyticsFeature 透传 apprentice_rank_up 至 AnalyticsPort（扁平基元过滤 + dispose 退订）', () => {
    const events = new EventBus<EventMap>();
    const track = vi.fn();
    const services = {
      events,
      capabilities: { analytics: { track, reportError: vi.fn() } },
    } as unknown as GameServices;
    const feature = new AnalyticsFeature();
    feature.init({ services, shrinkBakeCache: () => {} });

    events.emit('apprentice_rank_up', {
      fromRank: 0,
      toRank: 1,
      levelId: 'L00001',
      early: false,
      dropped: undefined,
      nested: { x: 1 },
    });
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('apprentice_rank_up', {
      fromRank: 0,
      toRank: 1,
      levelId: 'L00001',
      early: false,
    });

    feature.dispose();
    events.emit('apprentice_rank_up', { fromRank: 1, toRank: 2 });
    expect(track).toHaveBeenCalledTimes(1);
  });
});

// ─────────────── 盲审返工队列 `[WXG-T-1351 · T-Fix-04]`（spec §6-4 / §6-6 / §2.6）───────────────

function memStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get: (k: string) => map.get(k) ?? null,
    set: (k: string, v: string) => { map.set(k, v); },
    remove: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
    keys: () => Array.from(map.keys()),
  };
}

function metaRig(startMs = new Date(2026, 11, 18, 10, 0, 0).getTime(), key = 'test.t1351.meta') {
  let now = startMs;
  const events: { type: string; payload: unknown }[] = [];
  const meta = new MetaState({
    storage: memStorage(),
    clock: () => now,
    emit: (type, payload) => events.push({ type, payload }),
    metaKey: key,
  });
  return {
    meta,
    events,
    advance: (ms: number) => { now += ms; },
    now: () => now,
  };
}

describe('[WXG-T-1351 · T-Fix-04 §6-4] 前 3 章梯次首通豆', () => {
  it('CLEAR_COIN_FIRST_BY_ARC / firstClearCoinTable 四档表与 A03+ 回退', () => {
    expect(CLEAR_COIN_FIRST_BY_ARC).toEqual([
      [[10, 15, 20], [20, 30, 40]],
      [[15, 20, 25], [30, 40, 50]],
      [[15, 25, 35], [30, 50, 70]],
    ]);
    expect(firstClearCoinTable(0, false)).toEqual([10, 15, 20]);
    expect(firstClearCoinTable(0, true)).toEqual([20, 30, 40]);
    expect(firstClearCoinTable(1, false)).toEqual([15, 20, 25]);
    expect(firstClearCoinTable(1, true)).toEqual([30, 40, 50]);
    expect(firstClearCoinTable(2, false)).toEqual([15, 25, 35]);
    expect(firstClearCoinTable(2, true)).toEqual([30, 50, 70]);
    expect(firstClearCoinTable(3, false)).toEqual(CLEAR_COIN_FIRST);
    expect(firstClearCoinTable(3, true)).toEqual(CLEAR_COIN_FIRST_BOSS);
    expect(firstClearCoinTable(undefined, false)).toEqual(CLEAR_COIN_FIRST);
    expect(firstClearCoinTable(undefined, true)).toEqual(CLEAR_COIN_FIRST_BOSS);
    expect(firstClearCoinTable(-1, false)).toEqual(CLEAR_COIN_FIRST);
  });

  it('MetaState.grantClearCoins(..., arcIndex)：逐档发放与 A00/A01/A02/A03+ 总额', () => {
    // A00 普通 10/15/20
    const a = metaRig();
    expect(a.meta.grantClearCoins(1, false, 0, 0).coins).toBe(10);
    expect(a.meta.grantClearCoins(2, false, 1, 0).coins).toBe(15);
    expect(a.meta.grantClearCoins(3, false, 2, 0).coins).toBe(20);
    expect(a.meta.coins).toBe(45);
    // A00 Boss 20/30/40
    expect(metaRig().meta.grantClearCoins(3, true, 0, 0).coins).toBe(90);
    // A01 / A02 / A03+ / 缺省
    expect(metaRig().meta.grantClearCoins(3, false, 0, 1).coins).toBe(60); // 15+20+25
    expect(metaRig().meta.grantClearCoins(3, false, 0, 2).coins).toBe(75); // 15+25+35
    expect(metaRig().meta.grantClearCoins(3, false, 0, 3).coins).toBe(90);
    expect(metaRig().meta.grantClearCoins(3, false, 0).coins).toBe(90);
    expect(metaRig().meta.grantClearCoins(3, true, 0, 2).coins).toBe(150); // 30+50+70
  });

  it('两路径等价：直接 3★ 与先 1★ 再升 3★ 总额相同（A00 45 / A02 75）', () => {
    const direct = metaRig();
    expect(direct.meta.grantClearCoins(3, false, 0, 0).coins).toBe(45);
    const gradual = metaRig();
    expect(gradual.meta.grantClearCoins(1, false, 0, 0).coins).toBe(10);
    expect(gradual.meta.grantClearCoins(3, false, 1, 0).coins).toBe(35);
    expect(gradual.meta.coins).toBe(direct.meta.coins);

    const d2 = metaRig();
    expect(d2.meta.grantClearCoins(3, false, 0, 2).coins).toBe(75);
    const g2 = metaRig();
    expect(g2.meta.grantClearCoins(1, false, 0, 2).coins).toBe(15);
    expect(g2.meta.grantClearCoins(3, false, 1, 2).coins).toBe(60);
    expect(g2.meta.coins).toBe(d2.meta.coins);
  });

  it('老档 prevStars >= stars：首通差额 = 0（只走复刷豆，绝不倒扣）', () => {
    const a = metaRig();
    const before = a.meta.coins;
    const g = a.meta.grantClearCoins(3, false, 3, 0);
    expect(g.coins).toBe(CLEAR_COIN_REPLAY_NORMAL); // 无首通补发
    expect(g.reason).not.toContain('首通');
    expect(a.meta.coins).toBe(before + CLEAR_COIN_REPLAY_NORMAL);
    expect(a.meta.coins).toBeGreaterThanOrEqual(before);
  });
});

describe('[WXG-T-1351 · T-Fix-04 §6-6] 体力护航与 A00 茶歇', () => {
  it('[2026-12-25] shouldChargeStartStamina：所有关开局一律扣心（取消 L01–L03 免扣）', () => {
    const { meta } = metaRig();
    expect(meta.shouldChargeStartStamina(0)).toBe(true);
    expect(meta.shouldChargeStartStamina(1)).toBe(true);
    expect(meta.shouldChargeStartStamina(2)).toBe(true);
    expect(meta.shouldChargeStartStamina(3)).toBe(true);
    expect(meta.shouldChargeStartStamina(9)).toBe(true);
  });

  it('tryGrantApprenticeTeaBreak：stamina=5 ⇒ 7、6 拒发、非 A00 拒发、幂等一次、事件与落盘', () => {
    const r = metaRig();
    expect(r.meta.spendStamina(3)).toBe(true); // 8 → 5
    expect(r.meta.stamina).toBe(5);
    expect(r.meta.tryGrantApprenticeTeaBreak(false)).toBe(false);
    expect(r.meta.stamina).toBe(5);
    r.events.length = 0;
    expect(r.meta.tryGrantApprenticeTeaBreak(true)).toBe(true);
    expect(r.meta.stamina).toBe(7);
    const changed = r.events.filter((e) => e.type === 'stamina:changed');
    expect(changed).toHaveLength(1);
    expect(changed[0]!.payload).toMatchObject({ cur: 7, max: STAMINA_MAX });
    // 幂等：再次调用（即使再掉到 5）不二次发放
    expect(r.meta.spendStamina(2)).toBe(true); // 7 → 5
    expect(r.meta.tryGrantApprenticeTeaBreak(true)).toBe(false);
    expect(r.meta.stamina).toBe(5);

    const six = metaRig();
    expect(six.meta.spendStamina(2)).toBe(true); // 8 → 6
    expect(six.meta.tryGrantApprenticeTeaBreak(true)).toBe(false);
    expect(six.meta.stamina).toBe(6);
  });

  it('离线 refresh 恢复后 >5 不误发（不白耗一次性茶歇、不覆盖离线恢复）', () => {
    const r = metaRig();
    expect(r.meta.spendStamina(3)).toBe(true); // 8 → 5
    r.advance(STAMINA_REGEN_MIN_MS); // 离线自然恢复 1 心 ⇒ 6
    expect(r.meta.tryGrantApprenticeTeaBreak(true)).toBe(false);
    expect(r.meta.stamina).toBe(6); // 保留离线恢复值，⛔ 倒写成 7
    expect(r.meta.saveManager.data.teaBreakGranted ?? false).toBe(false);
    // 后续再降到 5 时一次性茶歇仍可用
    expect(r.meta.spendStamina(1)).toBe(true);
    expect(r.meta.tryGrantApprenticeTeaBreak(true)).toBe(true);
    expect(r.meta.stamina).toBe(7);
  });

  it('成功发放后 staminaAnchorMs / teaBreakGranted 一并落盘', () => {
    const r = metaRig();
    expect(r.meta.spendStamina(3)).toBe(true);
    expect(r.meta.tryGrantApprenticeTeaBreak(true)).toBe(true);
    const doc = r.meta.saveManager.data;
    expect(doc.staminaCur).toBe(7);
    expect(doc.teaBreakGranted).toBe(true);
    expect(doc.staminaAnchorMs).toBe((r.meta as unknown as { _anchor: number })._anchor);
  });
});

describe('[WXG-T-1351 · T-Fix-04 §6-6] L09 印章延迟门控与 flush', () => {
  const facts: StampEvalFacts = {
    clearedLevels: 1,
    totalStars: 0,
    ownedMatCount: 0,
    ownedBeadStyleCount: 0,
    maxComboTierReached: 0,
    artisanOrderCount: 0,
    hasDailyClear: false,
    catPetTotalDays: 0,
    signinClaims: 0,
    weeklyChestClaims: 0,
  };

  it('L09 前只记事实：不发豆、不解锁；flush 一次性补发，二次调用幂等返回空', () => {
    const r = metaRig();
    const before = r.meta.coins;
    const deferred = r.meta.evaluateStampsWithGate(facts, false);
    expect(deferred).toEqual({ newlyUnlocked: [], rewardCoins: 0 });
    expect(r.meta.unlockedStampIds).toEqual([]);
    expect(r.meta.coins).toBe(before);

    const flushed = r.meta.flushDeferredStamps();
    expect(flushed).toEqual(['first_clear']);
    expect(r.meta.unlockedStampIds).toEqual(['first_clear']);
    expect(r.meta.coins).toBeGreaterThan(before);
    const afterFirst = r.meta.coins;

    expect(r.meta.flushDeferredStamps()).toEqual([]); // 幂等
    expect(r.meta.coins).toBe(afterFirst);
  });

  it('stampsUnlocked=true 直接放行并消费暂存事实', () => {
    const r = metaRig();
    const res = r.meta.evaluateStampsWithGate(facts, true);
    expect(res.newlyUnlocked).toEqual(['first_clear']);
    expect(res.rewardCoins).toBeGreaterThan(0);
    expect(r.meta.unlockedStampIds).toEqual(['first_clear']);
    expect(r.meta.flushDeferredStamps()).toEqual([]);
  });
});

describe('[WXG-T-1351 · T-Fix-04 §6-6] DailyPrepUnlockFilter 备料单解锁过滤', () => {
  const KEY = '2026-12-26'; // 洗牌序：zen_1, artisan_1, daily_1, 3star_1, clear_2, ...

  it('缺省 / 全开 filter 逐字节等价现网', () => {
    expect(pickDailyPrepTasks(KEY, -1, undefined)).toEqual(pickDailyPrepTasks(KEY));
    expect(pickDailyPrepTasks(KEY, 1, {})).toEqual(pickDailyPrepTasks(KEY, 1));
    const base = pickDailyPrepTasks(KEY);
    expect(base.map((t) => t.id)).toEqual(['prep_zen_1', 'prep_artisan_1', 'prep_daily_1']);
    expect(pickDailyPrepTasks(KEY, -1, { dailyUnlocked: true, threeStarCount: 3 })).toEqual(base);
  });

  it('dailyUnlocked:false 剔除 prep_daily_1；threeStarCount<3 剔除 prep_artisan_1；双过滤顺延', () => {
    expect(pickDailyPrepTasks(KEY, -1, { dailyUnlocked: false }).map((t) => t.id)).toEqual([
      'prep_zen_1', 'prep_artisan_1', 'prep_3star_1',
    ]);
    expect(pickDailyPrepTasks(KEY, -1, { threeStarCount: 2 }).map((t) => t.id)).toEqual([
      'prep_zen_1', 'prep_daily_1', 'prep_3star_1',
    ]);
    expect(pickDailyPrepTasks(KEY, -1, { dailyUnlocked: false, threeStarCount: 0 }).map((t) => t.id)).toEqual([
      'prep_zen_1', 'prep_3star_1', 'prep_clear_2',
    ]);
  });

  it('换槽取过滤后第 4 条（确定性且不重复）', () => {
    const filter = { dailyUnlocked: false };
    const swapped = pickDailyPrepTasks(KEY, 2, filter);
    expect(swapped.map((t) => t.id)).toEqual(['prep_zen_1', 'prep_artisan_1', 'prep_clear_2']);
    expect(new Set(swapped.map((t) => t.id)).size).toBe(3);
    expect(swapped.map((t) => t.id)).not.toContain('prep_daily_1');
    expect(pickDailyPrepTasks(KEY, 2, filter)).toEqual(swapped);
  });

  it('buildDailyPrepViewData / MetaState.getDailyPrepViewData 透传 filter', () => {
    const filter = { dailyUnlocked: false, threeStarCount: 0 };
    const view = buildDailyPrepViewData(KEY, [0, 0, 0], [false, false, false], -1, 0, true, filter);
    expect(view.tasks.map((t) => t.id)).toEqual(['prep_zen_1', 'prep_3star_1', 'prep_clear_2']);
    expect(view.canSwapTaskAd).toBe(true);

    const r = metaRig(new Date(2026, 11, 26, 10, 0, 0).getTime());
    const metaView = r.meta.getDailyPrepViewData(true, filter);
    expect(metaView.tasks.map((t) => t.id)).toEqual(['prep_zen_1', 'prep_3star_1', 'prep_clear_2']);
    const plainView = r.meta.getDailyPrepViewData(true);
    expect(plainView.tasks.map((t) => t.id)).toEqual(['prep_zen_1', 'prep_artisan_1', 'prep_daily_1']);
  });
});

describe('[WXG-T-1351 · T-Fix-04 §2.6] 5 可选字段 normalize 与 CRDT 合并', () => {
  it('老档缺失回落默认（不升 META_SAVE_VERSION）', () => {
    const { meta } = normalizeBeadsMeta({});
    expect(meta.version).toBe(META_SAVE_VERSION);
    expect(META_SAVE_VERSION).toBe(3);
    expect(meta.apprenticeRank).toBeUndefined();
    expect(meta.teaBreakGranted).toBe(false);
    expect(meta.seenGuideMask).toBe(0);
    expect(meta.seenNoticeMask).toBe(0);
    expect(meta.firstGiftMask).toBe(0);
    expect(normalizeBeadsMeta(defaultBeadsMeta()).changed).toBe(false);
  });

  it('脏值逐字段钳位', () => {
    const dirty = normalizeBeadsMeta({
      ...defaultBeadsMeta(),
      apprenticeRank: 9,
      teaBreakGranted: 'yes',
      seenGuideMask: -5,
      seenNoticeMask: 3.9,
      firstGiftMask: 'x',
    }).meta;
    expect(dirty.apprenticeRank).toBe(4);
    expect(dirty.teaBreakGranted).toBe(false);
    expect(dirty.seenGuideMask).toBe(0);
    expect(dirty.seenNoticeMask).toBe(3);
    expect(dirty.firstGiftMask).toBe(0);
    expect(normalizeBeadsMeta({ ...defaultBeadsMeta(), apprenticeRank: -3 }).meta.apprenticeRank).toBe(0);
    expect(normalizeBeadsMeta({ ...defaultBeadsMeta(), apprenticeRank: 2.7 }).meta.apprenticeRank).toBe(2);
    expect(normalizeBeadsMeta({ ...defaultBeadsMeta(), apprenticeRank: Number.NaN }).meta.apprenticeRank).toBeUndefined();
  });

  it('mergeBeadsMeta CRDT：阶位 max / 茶歇 || / 位掩码按位 |', () => {
    const a = {
      ...defaultBeadsMeta(),
      apprenticeRank: 1 as const,
      teaBreakGranted: false,
      seenGuideMask: 1 << 0,
      seenNoticeMask: 1 << 1,
      firstGiftMask: 1 << 2,
    };
    const b = {
      ...defaultBeadsMeta(),
      apprenticeRank: 3 as const,
      teaBreakGranted: true,
      seenGuideMask: 1 << 1,
      seenNoticeMask: 1 << 0,
      firstGiftMask: 1 << 3,
    };
    const merged = mergeBeadsMeta(a, b);
    expect(merged.apprenticeRank).toBe(3);
    expect(merged.teaBreakGranted).toBe(true);
    expect(merged.seenGuideMask).toBe((1 << 0) | (1 << 1));
    expect(merged.seenNoticeMask).toBe((1 << 0) | (1 << 1));
    expect(merged.firstGiftMask).toBe((1 << 2) | (1 << 3));
    // 双侧均未落档 ⇒ 仍 undefined；单侧落档 ⇒ 取该侧
    const none = mergeBeadsMeta(defaultBeadsMeta(), defaultBeadsMeta());
    expect(none.apprenticeRank).toBeUndefined();
    const one = mergeBeadsMeta(
      { ...defaultBeadsMeta(), apprenticeRank: undefined },
      { ...defaultBeadsMeta(), apprenticeRank: 2 as const },
    );
    expect(one.apprenticeRank).toBe(2);
  });
});

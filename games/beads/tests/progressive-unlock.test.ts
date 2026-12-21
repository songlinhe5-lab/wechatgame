/**
 * `[WXG-T-1351 · spec §2.2 / §2.6 / §6-7]` 渐进功能开启矩阵、单槽通知队列、
 * 局内首次引导互斥门与宿主接线（只读快照 / 引导门 / 晋升音效与埋点）。
 */
import { describe, it, expect, vi } from 'vitest';
import { EventBus, type EventMap, type GameServices } from '@wxgame/framework';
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
import { AUDIO_CLIP_APPRENTICE_RANKUP } from '../src/config/tuning.js';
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
    expect(at1.openGallery).toBe(true);
    expect(at1.galleryRightTab).toBe('apprentice');
    expect(at1.openSignin).toBe(false);

    const at2 = resolveProgressiveUnlock(facts({ clearedCount: 2 }));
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
    expect(failed.powerupBarVisible).toBe(false); // L01–L03 首败仍保持隐藏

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

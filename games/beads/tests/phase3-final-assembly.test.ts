/**
 * `[WXG-T-1335 · P3-C4]` 阶段 3 终装总收口测试（spec §6 三场景）。
 *
 * 只验**壳层接线**：装扮馆 8 款双页购买闭环 / 音振-mask 表齐备 / 纪念卡带入、
 * 主菜单摸猫 + 设置双套 + 海报 shopCat + 对局隐藏、备料单 8 事件 + 换单广告
 * 正负守卫 + 周宝箱、16 印章自动解锁闭环与未读红点、无 `meta` 宿主降级。
 * 数值语义正本在 `meta-state.test.ts` / `shop-cat-core.test.ts` / 印章单测，此处不重复。
 */

import { describe, expect, it } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    Viewport,
    createRng,
    RenderModelBuilder,
    type EventMap,
    type GameServices,
    type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { whitelistedTintStyles } from '../src/view/bead-tint-mask.js';
import {
    isToggleAction,
    settingsContentViewport,
    settingsScrollMax,
    settingsToggleHitBox,
} from '../src/view/settings-content.js';
import { BEAD_MATERIAL_FEEDBACK_TABLE } from '../src/config/bead-material-feedback.js';
import { skinHallStyleIds } from '../src/config/bead-styles/registry.js';
import { BEAD_STYLE_PRICES_COINS, DESIGN_H, DESIGN_W, WALL_ROWS } from '../src/config/tuning.js';
import { SHOP_CAT_TEXTURES } from '../src/config/tuning/menu.js';
import { CRAFT_STAMPS, type DailyPrepTaskKind } from '../src/config/tuning/daily-challenge.js';
import { pickDailyPrepTasks } from '../src/systems/daily-challenge.js';
import { LEVELS } from '../src/config/levels.js';

const START = 1_700_000_000_000;
const META_KEY = 'test.p3final.meta';
const PLAY_KEY = 'test.p3final.play';
const AMBER = 'amber-beeswax';

interface Rig {
    readonly shell: BeadsShell;
    readonly services: GameServices;
    readonly storage: Storage;
    readonly iaa: { type: string; payload: unknown }[];
}

function rig(opts: { seedMeta?: Partial<ReturnType<typeof defaultBeadsMeta>>; metaKey?: string } = {}): Rig {
    let now = START;
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    const events = new EventBus<EventMap>();
    const services: GameServices = {
        events,
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('p3final-seed'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const metaKey = opts.metaKey ?? META_KEY;
    if (opts.seedMeta) {
        storage.set(metaKey, JSON.stringify({ ...defaultBeadsMeta(), ...opts.seedMeta }));
    }
    const iaa: { type: string; payload: unknown }[] = [];
    // `emitIaaFunnel` 事件名 = `iaa:<stage>`（click / rewarded / dismissed / error）。
    for (const phase of ['click', 'rewarded', 'dismissed', 'error']) {
        (events as unknown as { on: (t: string, cb: (p: unknown) => void) => void }).on(`iaa:${phase}`, (p) =>
            iaa.push({ type: `iaa:${phase}`, payload: p }),
        );
    }
    const shell = createBeadsShell({
        clock: () => now,
        metaKey,
        play: { saveKey: PLAY_KEY },
        initialScreen: 'menu',
    });
    shell.init(services);
    return { shell, services, storage, iaa };
}

function view(shell: BeadsShell): Record<string, unknown> {
    return (shell as unknown as { _metaViewData(): Record<string, unknown> })._metaViewData();
}

/** 壳层命中腿私有态（`_hitMetaGated` 同源入参；测试取点 ⛔ 另起炉灶）。 */
interface ShellInternals {
    _viewData: { skinConfirmMode?: 'buy' | 'equip' | 'buy-mat' };
    _debugAllowed: boolean;
    _skinsTab: 'bead-style' | 'table-mat';
    _skinsPage: number;
    _signinTab?: 'calendar' | 'daily-prep';
    _dailyPrepCache: { canSwapTaskAd: boolean; tasks: { claimed: boolean; completed: boolean }[] } | null;
    _galleryTab?: 'wall' | 'stamps';
    _stampsPage: number;
    _stampsCache: { totalCount: number } | null;
}

/** 与壳层 `_hitMetaGated` 逐参同源的当前 overlay 布局。 */
function shellLayout(shell: BeadsShell, overlay: MetaOverlay) {
    const s = shell as unknown as ShellInternals;
    const prep = s._dailyPrepCache;
    const canSwap = prep?.canSwapTaskAd === true;
    let mask = 0;
    if (prep !== null && prep !== undefined && canSwap) {
        for (let i = 0; i < prep.tasks.length && i < 3; i += 1) {
            const t = prep.tasks[i]!;
            if (!t.claimed && !t.completed) mask |= 1 << i;
        }
    }
    return metaLayout(
        overlay, WALL_ROWS, shell.menuAnchors, s._debugAllowed,
        s._viewData.skinConfirmMode ?? 'buy', s._skinsTab, s._skinsPage, s._signinTab,
        canSwap, s._galleryTab, s._stampsPage, s._stampsCache?.totalCount ?? 16, mask,
    );
}

/** 当前壳层态下钮的屏上中心；设置超窗行自动上滚（绘制 = box + scroll，命中 = 点 − scroll）。 */
function metaPoint(shell: BeadsShell, overlay: MetaOverlay, id: MetaAction, slot?: number): { x: number; y: number } {
    const b = shellLayout(shell, overlay).buttons.find(
        (btn) => btn.id === id && (slot === undefined || btn.slot === slot),
    )!;
    const box = isToggleAction(id) ? settingsToggleHitBox(b.box) : b.box;
    const cy = box.y + box.h / 2;
    if (overlay === 'settings') {
        const vp = settingsContentViewport();
        const scroll = Math.max(0, Math.min(settingsScrollMax((shell as unknown as ShellInternals)._debugAllowed), vp.y + vp.h / 2 - cy));
        shell.setSettingsScroll(scroll);
        return { x: box.x + box.w / 2, y: cy + scroll };
    }
    return { x: box.x + box.w / 2, y: cy };
}

/** 临时改 play 门面 `mode` 只读 getter（类原型访问器 ⇒ 写实例影子属性，finally 删除回退原型腿）。 */
function withMode(shell: BeadsShell, mode: string, fn: () => void): void {
    const play = shell.play as unknown as Record<string, unknown>;
    Object.defineProperty(play, 'mode', { configurable: true, get: () => mode });
    try {
        fn();
    } finally {
        delete play['mode'];
    }
}

function openPrepTab(r: Rig): void {
    expect(r.shell.tapMeta(...center(r, 'none', 'open-signin'))).toBe(true);
    const tab = metaPoint(r.shell, 'signin', 'signin-tab-prep');
    expect(r.shell.tapMeta(tab.x, tab.y)).toBe(true);
}

function center(r: Rig, overlay: MetaOverlay, id: MetaAction): [number, number] {
    const p = metaPoint(r.shell, overlay, id);
    return [p.x, p.y];
}

function settledFrame(shell: BeadsShell) {
    shell.update(0.25);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    shell.buildRenderModel(b);
    return b.end().commands;
}

// ══════════════ Scenario A · 8 款珠面双页购买闭环 + 音振/mask + 纪念卡带入 ══════════════

describe('WXG-T-1335 P3-C4 · 8 款匠艺珠面终装', () => {
    it('音振表与 TintMask 白名单 8/8 覆盖注册表', () => {
        const ids = skinHallStyleIds();
        expect(ids).toHaveLength(8);
        for (const id of ids) {
            expect(BEAD_MATERIAL_FEEDBACK_TABLE[id], `音振档案 ${id}`).toBeDefined();
            expect(whitelistedTintStyles(), `mask ${id}`).toContain(id);
        }
        expect(CRAFT_STAMPS).toHaveLength(16);
    });

    it('装扮馆第 2 页买断 amber-beeswax：精确扣 1200 + bead_collector_2 印章豆并穿戴，纪念卡带入', () => {
        const price = BEAD_STYLE_PRICES_COINS[AMBER]!;
        expect(price).toBe(1200);
        const r = rig({ seedMeta: { coins: 2000 } });
        const shell = r.shell;
        const m = shell.meta!;
        expect(shell.tapMeta(...center(r, 'none', 'open-skins'))).toBe(true);
        // 珠面页签第 0 页 ⇒ 下一页（8 款 = 2 页，`§3.3`）。
        const next = metaPoint(shell, 'skins', 'skins-page-next');
        expect(shell.tapMeta(next.x, next.y)).toBe(true);
        const page1 = shellLayout(shell, 'skins');
        expect(page1.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot)).toEqual([4, 5, 6, 7]);
        const amberCard = page1.buttons.find((b) => b.id === 'skin-tap' && b.slot === 7)!;
        expect(shell.tapMeta(amberCard.box.x + amberCard.box.w / 2, amberCard.box.y + amberCard.box.h / 2)).toBe(true);
        expect(shell.overlay).toBe('skin-confirm');
        const ok = metaPoint(shell, 'skin-confirm', 'skin-confirm-ok');
        expect(shell.tapMeta(ok.x, ok.y)).toBe(true);
        // 扣款 1200 + 拥有 2 款珠面解锁 bead_collector_2（+30，`§3.6` 购买成功腿闭环）。
        expect(m.coins).toBe(2000 - 1200 + 30);
        expect(m.ownsBeadStyle(AMBER)).toBe(true);
        expect(shell.play.beadStyle).toBe(AMBER);
        // 纪念卡带入已穿戴新珠面（`_openGallery` ⇒ `play.beadStyle`）；确认成功腿收弹窗回装扮馆。
        const close = metaPoint(shell, 'skins', 'close-skins');
        expect(shell.tapMeta(close.x, close.y)).toBe(true);
        expect(shell.tapMeta(...center(r, 'none', 'open-gallery'))).toBe(true);
        expect(view(shell).galleryPreviewStyle).toBe(AMBER);
        shell.dispose();
    });
});

// ══════════════ Scenario B · 咪豆：摸猫 / 双套 / 海报 / 对局隐藏 ══════════════

describe('WXG-T-1335 P3-C4 · 镇店咪豆总装', () => {
    it('首摸 +5 豆并解锁 cat_first_pet（+20）、同日二摸零副作用；设置页切双套落档', () => {
        const r = rig({ seedMeta: { coins: 0 } });
        const shell = r.shell;
        const m = shell.meta!;
        const pet = metaPoint(shell, 'none', 'cat-pet');
        expect(shell.tapMeta(pet.x, pet.y)).toBe(true);
        expect(m.coins).toBe(5 + 20);
        expect(m.catPetTotalDays).toBe(1);
        expect(m.unlockedStampIds).toContain('cat_first_pet');
        expect(shell.tapMeta(pet.x, pet.y)).toBe(true); // 热区恒可点，但
        expect(m.coins).toBe(5 + 20); // 同日二摸 ⇒ 零加豆
        expect(m.catPetTotalDays).toBe(1);

        // 菜单态投影可见 + 默认双套。
        const vm = view(shell);
        expect((vm.shopCat as { visible?: boolean }).visible).toBe(true);
        expect(vm.catStyleSet).toBe('style2');

        // 设置页 cycle-cat-style ⇒ 落档 style5 并投影。
        expect(shell.tapMeta(...center(r, 'none', 'open-settings'))).toBe(true);
        const cyc = metaPoint(shell, 'settings', 'cycle-cat-style');
        expect(shell.tapMeta(cyc.x, cyc.y)).toBe(true);
        expect(m.catStyleSet).toBe('style5');
        expect(view(shell).catStyleSet).toBe('style5');
        shell.dispose();
    });

    it('海报模型带 celebrate 咪豆（styleSet 取存档）；对局/暂停态隐藏且 0 猫纹理绘制', () => {
        const r = rig({ seedMeta: { coins: 0 } });
        const shell = r.shell;
        const poster = (shell as unknown as {
            _posterModel(level: unknown, index: number, chapterTitle: string, beadStyle: string): { shopCat?: { visible: boolean; pose: string; styleSet?: string } };
        })._posterModel(LEVELS[0], 1, '初始集', 'matte');
        expect(poster.shopCat).toMatchObject({ visible: true, pose: 'celebrate', styleSet: 'style2' });

        expect(shell.startGame()).toBe(true);
        shell.update(0.05);
        expect((view(shell).shopCat as { visible?: boolean }).visible).toBe(false);
        const catTex = new Set<string>(Object.values(SHOP_CAT_TEXTURES));
        const blits = settledFrame(shell).filter((c) => c.kind === 'blit') as { textureId: string }[];
        expect(blits.some((c) => catTex.has(c.textureId))).toBe(false);
        // 暂停态（系统挂起腿同源 API）：catPhase 仍非 menu ⇒ 隐藏不恢复。
        shell.play.onPause();
        expect(shell.play.phase).toBe('paused');
        shell.update(0.05);
        expect((view(shell).shopCat as { visible?: boolean }).visible).toBe(false);
        shell.dispose();
    });
});

// ══════════════ Scenario C · 备料单事件 / 换单守卫 / 周宝箱 + 印章红点 ══════════════

const PREP_KINDS: readonly DailyPrepTaskKind[] = [
    'clear_level', 'clear_3star', 'combo_lv2', 'place_beads', 'pet_cat', 'daily_clear', 'zen_clear', 'artisan_order',
];

describe('WXG-T-1335 P3-C4 · 备料单与印章闭环', () => {
    it('壳层事件腿推进备料单：level:cleared 达标四事件、bead:placed 落豆、非普通过关零推进', () => {
        const r = rig();
        const shell = r.shell;
        const m = shell.meta!;
        const today = m.todayDateKey;
        const tasks = pickDailyPrepTasks(today, -1);
        const emit = (type: string, payload?: unknown) =>
            (r.services.events as unknown as { emit: (t: string, p?: unknown) => void }).emit(type, payload);

        const before = m.getDailyPrepViewData(true);
        emit('level:cleared', { stars: 3, maxComboTier: 2, artisanOrderKind: 'pattern' });
        const after = m.getDailyPrepViewData(true);
        for (let slot = 0; slot < 3; slot += 1) {
            const kind = tasks[slot]!.kind;
            const grew = after.tasks[slot]!.progress - before.tasks[slot]!.progress;
            if (kind === 'clear_level') expect(grew, 'clear_level 恒 +1').toBe(1);
            else expect(grew, `${kind} 达标才推进`).toBe(kind === 'clear_3star' || kind === 'combo_lv2' || kind === 'artisan_order' ? 1 : 0);
        }
        // mode 门：每日/禅意通关不发本事件已由 play 侧独占，壳层双保险 = 非 normal 早退。
        const pGate = m.getDailyPrepViewData(true).tasks.map((t) => t.progress);
        withMode(shell, 'daily', () =>
            emit('level:cleared', { stars: 3, maxComboTier: 2, artisanOrderKind: 'pattern' }),
        );
        expect(m.getDailyPrepViewData(true).tasks.map((t) => t.progress)).toEqual(pGate);

        const p0 = m.getDailyPrepViewData(true).tasks.map((t) => t.progress);
        emit('bead:placed', {});
        const p1 = m.getDailyPrepViewData(true).tasks.map((t) => t.progress);
        const beadSlot = tasks.findIndex((t) => t.kind === 'place_beads');
        expect(p1[beadSlot < 0 ? 0 : beadSlot]! - p0[beadSlot < 0 ? 0 : beadSlot]!).toBe(beadSlot < 0 ? 0 : 1);

        // 8 类事件在 meta 面全部可达（池抽选按日 3 类，谓词逐类直测）。
        for (const kind of PREP_KINDS) {
            expect(typeof m.recordDailyPrepEvent(kind), kind).toBe('boolean');
        }
        shell.dispose();
    });

    it('换任务广告：正腿看完换单且日限收口；已领槽零热区；广告位未配置零拉起', () => {
        const r = rig();
        const shell = r.shell;
        openPrepTab(r);
        const cache = (shell as unknown as { _dailyPrepCache: { canSwapTaskAd: boolean; tasks: { id: string }[] } })._dailyPrepCache!;
        expect(cache.canSwapTaskAd).toBe(true);
        const oldId = cache.tasks[0]!.id;
        const swap = metaPoint(shell, 'signin', 'daily-prep-swap', 0);
        expect(shell.tapMeta(swap.x, swap.y)).toBe(true);
        expect(r.iaa.some((e) => e.type === 'iaa:click')).toBe(true);
        const ad = r.services.rewardedAd as unknown as { showing: boolean; settle(o: 'complete'): void };
        expect(ad.showing).toBe(true);
        ad.settle('complete');
        const swapped = (shell as unknown as { _dailyPrepCache: { canSwapTaskAd: boolean; tasks: { id: string }[] } })._dailyPrepCache!;
        expect(swapped.tasks[0]!.id).not.toBe(oldId);
        expect(swapped.canSwapTaskAd).toBe(false); // 日限 1 次已用
        shell.dispose();
    });

    it('已达标槽领奖发豆；领后 swap 位掩码清零热区', () => {
        const r = rig({ seedMeta: { coins: 0 } });
        const shell = r.shell;
        const m = shell.meta!;
        const refresh = () => (shell as unknown as { _refreshDailyPrep(): void })._refreshDailyPrep();
        openPrepTab(r);
        // `_refreshDailyPrep` 整体替换 cache 引用 ⇒ 取读段⛔ 旧捕获对象。
        const cache = () => (shell as unknown as { _dailyPrepCache: { tasks: { id: string; progress: number; target: number }[] } })._dailyPrepCache!;
        const tasks = pickDailyPrepTasks(m.todayDateKey, -1);
        for (let slot = 0; slot < 3; slot += 1) {
            const k = tasks[slot]!.kind;
            for (let i = 0; i < tasks[slot]!.target; i += 1) m.recordDailyPrepEvent(k, 1);
            refresh();
            expect(cache().tasks[slot]!.progress).toBe(cache().tasks[slot]!.target);
            const claim = metaPoint(shell, 'signin', 'daily-prep-claim', slot);
            expect(shell.tapMeta(claim.x, claim.y)).toBe(true);
        }
        expect(m.coins).toBeGreaterThanOrEqual(20 * 3);
        // 三槽全领 ⇒ 壳层掩码 0 ⇒ 零 swap 热区（命中腿同源布局，⛔ 另起炉灶）。
        refresh();
        expect(shellLayout(shell, 'signin').buttons.some((b) => b.id === 'daily-prep-swap')).toBe(false);
        shell.dispose();
    });

    it('周宝箱：seed 满步进 ⇒ 领 100 豆并归零；未满 ⇒ 领取腿 false 零副作用', () => {
        const r = rig({ seedMeta: { coins: 0, dailyPrepWeeklyStep: 7 } });
        const shell = r.shell;
        const m = shell.meta!;
        openPrepTab(r);
        const chest = metaPoint(shell, 'signin', 'daily-prep-chest');
        expect(shell.tapMeta(chest.x, chest.y)).toBe(true);
        // 宝箱 100 + prep_chest_1 印章闭环 +40（`§3.6`）。
        expect(m.coins).toBe(100 + 40);
        expect(m.unlockedStampIds).toContain('prep_chest_1');
        expect(m.saveManager.data.dailyPrepWeeklyStep).toBe(0);
        expect(shell.tapMeta(chest.x, chest.y)).toBe(false); // 步进未满 ⇒ 零发豆
        shell.dispose();
    });

    it('16 印章：解锁投影 + 未读红点进页签清档 + 翻页钳位；广告位未配置 ⇒ canSwapTaskAd 关死', () => {
        const r = rig({ seedMeta: { coins: 0 } });
        const shell = r.shell;
        const m = shell.meta!;
        // 无成就基线。
        expect(shell.tapMeta(...center(r, 'none', 'open-gallery'))).toBe(true);
        let sv = view(shell).stamps as { unlockedCount: number; totalCount: number; hasUnread: boolean };
        expect(sv).toMatchObject({ unlockedCount: 0, totalCount: 16, hasUnread: false });
        // 首摸解锁 cat_first_pet（回菜单摸猫 ⇒ 事件腿 refreshStamps）。
        const close = metaPoint(shell, 'gallery', 'close-gallery');
        expect(shell.tapMeta(close.x, close.y)).toBe(true);
        const pet = metaPoint(shell, 'none', 'cat-pet');
        expect(shell.tapMeta(pet.x, pet.y)).toBe(true);
        expect(m.unlockedStampIds).toContain('cat_first_pet');
        expect(m.hasUnreadStamps).toBe(true);
        expect(shell.tapMeta(...center(r, 'none', 'open-gallery'))).toBe(true);
        sv = view(shell).stamps as typeof sv;
        expect(sv).toMatchObject({ unlockedCount: 1, hasUnread: true });
        // 切印章页签：本轮投影保留红点（⛔ 闪退），存档侧已清。
        const tab = metaPoint(shell, 'gallery', 'gallery-tab-stamps');
        expect(shell.tapMeta(tab.x, tab.y)).toBe(true);
        expect(m.hasUnreadStamps).toBe(false);
        // 翻页钳位：16 枚 = 2 页，next 越界钳 1，prev 回 0（取点走壳层实时 stampsPage）。
        const nx = metaPoint(shell, 'gallery', 'stamps-page-next');
        expect(shell.tapMeta(nx.x, nx.y)).toBe(true);
        expect(view(shell).stampsPage).toBe(1);
        expect(shell.tapMeta(nx.x, nx.y)).toBe(true);
        expect(view(shell).stampsPage).toBe(1); // 末页钳位
        const pv = metaPoint(shell, 'gallery', 'stamps-page-prev');
        expect(shell.tapMeta(pv.x, pv.y)).toBe(true);
        expect(view(shell).stampsPage).toBe(0);
        shell.dispose();

        // 广告位未配置宿主 ⇒ 备料单换单总门关死（无假入口）。
        const r2 = rig();
        (r2.services as unknown as { rewardedAdAvailable?: boolean }).rewardedAdAvailable = false;
        openPrepTab(r2);
        const c2 = (r2.shell as unknown as { _dailyPrepCache: { canSwapTaskAd: boolean } })._dailyPrepCache!;
        expect(c2.canSwapTaskAd).toBe(false);
        expect(shellLayout(r2.shell, 'signin').buttons.some((b) => b.id === 'daily-prep-swap')).toBe(false);
        r2.shell.dispose();
    });

    it('daily_first 印章按「曾通关」口径：过去日期首通也解锁（⛔ 当日口径，盲审 P2-1）', () => {
        const r = rig({ seedMeta: { coins: 0 } });
        const shell = r.shell;
        const m = shell.meta!;
        // 跨午夜/老玩家态：首通落在非今日 ⇒ dailyClearedToday=false 但日期键非空。
        m.recordDailyClear('2000-01-01', 100);
        expect(m.dailyClearedToday).toBe(false);
        (shell as unknown as { _evaluateAndUnlockStamps: () => void })._evaluateAndUnlockStamps();
        expect(m.unlockedStampIds).toContain('daily_first');
        shell.dispose();
    });
});

// ══════════════ Scenario D · 无 meta 宿主降级 ══════════════

describe('WXG-T-1335 P3-C4 · 无 meta 宿主降级', () => {
    it('meta 置空 ⇒ update / 投影 / 咪豆与备料单点击零抛错，咪豆投影走缺省腿', () => {
        const r = rig();
        const shell = r.shell;
        (shell as unknown as { meta: unknown }).meta = null;
        expect(() => {
            shell.update(0.05);
            const v = view(shell);
            // FSM 独立于 meta ⇒ 菜单态仍投影，但领豆资格/装扮走缺省腿（⛔ 读空档抛错）。
            const cat = v.shopCat as { visible: boolean; canPetRewardToday: boolean; accessoryId: string | null };
            expect(cat.visible).toBe(true);
            expect(cat.canPetRewardToday).toBe(true);
            expect(cat.accessoryId).toBeNull();
            expect(v.catStyleSet).toBe('style2'); // SHOP_CAT_DEFAULT_STYLE_SET 缺省档
            expect(v.dailyPrep).toBeUndefined();
            expect(v.stamps).toBeUndefined();
            const pet = metaPoint(shell, 'none', 'cat-pet');
            expect(shell.tapMeta(pet.x, pet.y)).toBe(false); // !m 守卫 ⇒ 零副作用
            shell.tapMeta(...center(r, 'none', 'open-settings'));
            const cyc = metaPoint(shell, 'settings', 'cycle-cat-style');
            expect(shell.tapMeta(cyc.x, cyc.y)).toBe(false);
            const closeSet = metaPoint(shell, 'settings', 'close-settings');
            expect(shell.tapMeta(closeSet.x, closeSet.y)).toBe(true); // 回菜单再开签到（⛔ 叠窗取点）
            shell.tapMeta(...center(r, 'none', 'open-signin'));
            const tab = metaPoint(shell, 'signin', 'signin-tab-prep');
            expect(shell.tapMeta(tab.x, tab.y)).toBe(true); // 页签纯 UI 瞬态，不依赖 meta
            // cache null ⇒ 零 swap 热区（⛔ 幽灵入口），盲点零抛错。
            expect(shellLayout(shell, 'signin').buttons.some((b) => b.id === 'daily-prep-swap')).toBe(false);
            shell.update(0.05);
            settledFrame(shell);
        }).not.toThrow();
        shell.dispose();
    });
});

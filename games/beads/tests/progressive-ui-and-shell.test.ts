/**
 * `[WXG-T-1360 · spec §6]` 渐进 UI + 学徒成长轨 + 壳层总装专项测试。
 *
 * 覆盖：
 *  1. 渐进开启矩阵与五帧菜单命令流（L01 / L02 / L03 / L05 / L09） + 隐藏位静物占位；
 *  2. 隐藏入口点击吞掉（零路由 / 零音效 / 零事件） + 静物占位几何；
 *  3. 回厅单槽通知优先级 / 同屏最多 1 条 / `seenNoticeMask` 持久化；
 *  4. 展厅双页签（工坊研习 / 手艺印章） + L09 一次性过渡泡；
 *  5. 签到兼容门（`dailyPrepTabVisible`）与备料单解锁过滤；
 *  6. 结算文案 / 两快捷钮显隐（coins >= 150 严格阈值）/ 分享降级；
 *  7. 学徒晋升：写档 + `sfx_apprentice_rankup` + `apprentice_rank_up` 埋点；
 *  8. 旧开关（默认 `progressiveUnlock: false`）legacyFullUnlock 零漂移；
 *  9. 体力免扣（L01–L03）/ 茶歇 / 道具栏 / 局内引导门注入；
 * 10. `[WXG-T-1364]` 云 `boot.sync` 回灌**进度文档**后渐进矩阵必须重算（真机 V4-06 缺陷）。
 */
import { describe, it, expect } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    Viewport,
    createRng,
    RenderModelBuilder,
    type DrawCommand,
    type EventMap,
    type GameServices,
    type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { ARCS } from '../src/config/arcs.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import { DESIGN_H, DESIGN_W, STAMINA_MAX, STAMINA_START_COST, WALL_ROWS } from '../src/config/tuning.js';
import { menuAnchors } from '../src/config/tuning/menu-wall.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { anchoredGeo } from '../src/view/meta-layout.js';
import { drawCatPawSpotlightBubble, pawBubbleDirFor } from '../src/view/progressive-ui.js';
import type { MetaViewData } from '../src/view/meta-types.js';
import {
    clearApprenticeUnlockText,
    clearNextTeaserText,
    clearPanelLabel,
    clearPanelLayout,
    hitClearPanel,
} from '../src/systems/clear-panel.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { CLEAR_ROLL_MS } from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const START = 1_700_000_000_000;
const META_KEY = 'test.progressive.meta';
const PLAY_KEY = 'test.progressive.play';

interface Rig {
    readonly shell: BeadsShell;
    readonly storage: Storage;
    readonly audio: NullAudioBackend;
    readonly scheduler: AudioScheduler;
    readonly input: InputManager;
    readonly events: EventBus<EventMap>;
    readonly shares: unknown[];
    setNow(now: number): void;
}

function starSave(cleared: number, stars = 1): string {
    const keys = levelIdentityKeys(LEVELS);
    const starsByUid: Record<string, number> = {};
    for (let i = 0; i < Math.min(cleared, keys.length); i += 1) {
        const key = keys[i];
        if (key) starsByUid[key] = stars;
    }
    return JSON.stringify({
        ...defaultBeadsSave(),
        starsByUid,
        maxUnlockedKey: keys[Math.min(cleared, keys.length - 1)] ?? '',
        lastPlayedKey: keys[0] ?? '',
    });
}

function rig(opts: {
    cleared?: number;
    stars?: number;
    progressive?: boolean;
    initialScreen?: 'menu' | 'play';
    seedMeta?: Partial<ReturnType<typeof defaultBeadsMeta>>;
    /** `[WXG-T-1364]` 注入云端口（模拟 `boot.sync` 远端回灌）；缺省 = 无云（离线态）。 */
    cloud?: unknown;
} = {}): Rig {
    let now = START;
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    const events = new EventBus<EventMap>();
    const input = new InputManager();
    const audio = new NullAudioBackend();
    const scheduler = new AudioScheduler(audio);
    const shares: unknown[] = [];
    const services: GameServices = {
        events,
        input,
        audio: scheduler,
        storage,
        rng: createRng('progressive-shell-test'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
        share: (payload) => shares.push(payload),
        // `[WXG-T-1364]` 仅在传入云端口时挂 capabilities（其余夹具零变化）。
        ...(opts.cloud
            ? { capabilities: { ads: {}, social: {}, lifecycle: {}, cloud: opts.cloud } as never }
            : {}),
    };
    storage.set(
        META_KEY,
        JSON.stringify({
            ...defaultBeadsMeta(),
            staminaAnchorMs: START,
            ...(opts.seedMeta ?? {}),
        }),
    );
    storage.set(PLAY_KEY, starSave(opts.cleared ?? 0, opts.stars ?? 1));
    const shell = createBeadsShell({
        clock: () => now,
        metaKey: META_KEY,
        play: { saveKey: PLAY_KEY },
        initialScreen: opts.initialScreen ?? 'menu',
        ...(opts.progressive === false ? {} : { progressiveUnlock: true }),
    });
    shell.init(services);
    return {
        shell,
        storage,
        audio,
        scheduler,
        input,
        events,
        shares,
        setNow: (v: number) => {
            now = v;
        },
    };
}

function viewDataOf(shell: BeadsShell): MetaViewData {
    return (shell as unknown as { _metaViewData(): MetaViewData })._metaViewData();
}

function renderModelOf(shell: BeadsShell): ReturnType<RenderModelBuilder['end']> {
    shell.update(0.25);
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    return builder.end();
}

function renderTexts(shell: BeadsShell): string[] {
    // 弹窗入场补间 200ms：首帧 alpha=0 不画内容（同 skins-dual-tab / replay-page 单测口径）。
    shell.update(0.25);
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    const model = builder.end();
    const out: string[] = [];
    for (const cmd of model.commands) {
        if (cmd.kind === 'text') out.push(cmd.text);
    }
    return out;
}

function centerOf(
    overlay: MetaOverlay,
    id: MetaAction,
    opts: {
        slot?: number;
        galleryTab?: 'wall' | 'stamps';
        signinTab?: 'calendar' | 'daily-prep' | null;
    } = {},
): { x: number; y: number } {
    const signinTab = opts.signinTab === null
        ? undefined
        : (opts.signinTab ?? 'calendar');
    const btn = metaLayout(
        overlay,
        WALL_ROWS,
        undefined,
        true,
        'buy',
        'bead-style',
        0,
        signinTab,
        false,
        opts.galleryTab ?? 'wall',
    ).buttons.find(
        (b) => b.id === id && (opts.slot === undefined || b.slot === opts.slot),
    )!;
    return { x: btn.box.x + btn.box.w / 2, y: btn.box.y + btn.box.h / 2 };
}

function rectsOverlap(
    a: { xMin: number; xMax: number; yMin: number; yMax: number },
    b: { xMin: number; xMax: number; yMin: number; yMax: number },
): boolean {
    return a.xMin < b.xMax && a.xMax > b.xMin && a.yMin < b.yMax && a.yMax > b.yMin;
}

describe('WXG-T-1360 §6-1 渐进开启矩阵与五帧命令流', () => {
    it('L01/L02/L03/L05/L09 逐帧可见入口与静物占位', () => {
        const expectations: { cleared: number; gallery: boolean; signin: boolean; demo: boolean; daily: boolean; rank: boolean; skins: boolean }[] = [
            { cleared: 0, gallery: false, signin: false, demo: false, daily: false, rank: false, skins: false },
            { cleared: 1, gallery: false, signin: true, demo: false, daily: false, rank: false, skins: false },
            { cleared: 2, gallery: true, signin: true, demo: false, daily: false, rank: false, skins: false },
            { cleared: 3, gallery: true, signin: true, demo: false, daily: false, rank: false, skins: false },
            { cleared: 5, gallery: true, signin: true, demo: true, daily: false, rank: true, skins: true },
            { cleared: 9, gallery: true, signin: true, demo: true, daily: true, rank: true, skins: true },
        ];
        for (const e of expectations) {
            const r = rig({ cleared: e.cleared });
            const vd = viewDataOf(r.shell);
            expect(vd.progressiveUnlock).toBe(true);
            const f = vd.unlockFlags!;
            expect(f.openGallery).toBe(e.gallery);
            expect(f.openSignin).toBe(e.signin);
            expect(f.botDemo).toBe(e.demo);
            expect(f.openDaily).toBe(e.daily);
            expect(f.openRank).toBe(e.rank);
            expect(f.openSkins).toBe(e.skins);
            expect(f.carouselAndLevels).toBe(e.cleared >= 4);
            expect(f.stampsUnlocked).toBe(e.cleared >= 9);
            const texts = renderTexts(r.shell);
            expect(texts.includes(COPY_TOKENS.btn_gallery_label)).toBe(false); // 圆钮 + 图标（无文字）
            expect(texts.includes(COPY_TOKENS.btn_bot_demo_label)).toBe(false);
            // `[2026-12-30]` 每日钮改圆钮 + 图标（无文字）⇒ 恒不出「每日」字样；可见性由 btnCircle 落点断言。
            expect(texts.includes(COPY_TOKENS.btn_daily_label)).toBe(false);
            const dg = anchoredGeo(r.shell.menuAnchors!);
            // 单色深棕五角星 polygon（`plateTitleInk`）落于 dailyBox 内 ⇔ 每日钮可见（与位图腿是否就绪无关）。
            const vt = renderModelOf(r.shell);
            let star = false;
            for (const c of vt.commands) {
                if (c.kind !== 'polygon' || c.fill !== DEFAULT_PALETTE.plateTitleInk) continue;
                const px = vt.vertices[c.offset]!;
                const py = vt.vertices[c.offset + 1]!;
                if (px >= dg.dailyBox.x && px <= dg.dailyBox.x + dg.dailyBox.w && py >= dg.dailyBox.y && py <= dg.dailyBox.y + dg.dailyBox.h) star = true;
            }
            expect(star).toBe(e.daily);
        }
    });

    it('隐藏入口位置绘制暖木静物占位（圆命令落于 galleryBox 内）', () => {
        const r = rig({ cleared: 0 });
        const geo = anchoredGeo(r.shell.menuAnchors!);
        const g = geo.galleryBox;
        const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        builder.begin();
        r.shell.buildRenderModel(builder);
        const model = builder.end();
        const hit = model.commands.some((cmd) => {
            if (cmd.kind !== 'circle') return false;
            const cx = cmd.x;
            const cy = cmd.y;
            return Math.abs(cx - (g.x + g.w / 2)) <= g.w / 2 && Math.abs(cy - (g.y + g.h / 2)) <= g.h / 2;
        });
        expect(hit).toBe(true);
    });

    it('`[2026-12-25]` L01 橱窗恒有 A00 boss 展品与木牌，右箭头 `›` 首帧即在、点翻页有滑动动画', () => {
        const frame = (cleared: number): { kinds: Record<string, number>; texts: string[] } => {
            const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            builder.begin();
            rig({ cleared }).shell.buildRenderModel(builder);
            const kinds: Record<string, number> = {};
            const texts: string[] = [];
            for (const cmd of builder.end().commands) {
                kinds[cmd.kind] = (kinds[cmd.kind] ?? 0) + 1;
                if (cmd.kind === 'text') texts.push(cmd.text);
            }
            return { kinds, texts };
        };
        const l01 = frame(0);
        // 展品腿：玻璃裁切（静物占位从不发 `clip`）+ 珠面本体（`polygon` = 珠体与底块）。
        expect(l01.kinds.clip ?? 0).toBeGreaterThan(0);
        expect(l01.kinds.polygon ?? 0).toBeGreaterThan(100);
        // 木牌腿：A00 大关名 + 陈列关关序（只由 `drawPlateTitle` 产出）。
        expect(l01.texts).toContain(ARCS[0]!.title);
        expect(l01.texts).toContain('第 1 关');
        // 导航腿：首帧（第 1 页）右箭头 `›` 必须在；左箭头 `‹` 因到首边界隐藏。
        expect(l01.texts).toContain('›');
        expect(l01.texts).not.toContain('‹');
        expect(frame(5).texts).toContain('›');
        // L01 点右箭头可翻页，且第一帧起就有滑动进度 `carouselT > 0`（左右滑动动效）。
        const r = rig({ cleared: 0 });
        const next = centerOf('none', 'carousel-next');
        expect(r.shell.tapMeta(next.x, next.y)).toBe(true);
        r.setNow(START + 16);
        r.shell.update(0.016);
        const vd = viewDataOf(r.shell);
        expect(vd.carouselT ?? 0).toBeGreaterThan(0);
        expect(Math.abs(vd.carouselDx ?? 0)).toBeGreaterThan(0);
    });
});

describe('WXG-T-1360 §6-2 隐藏入口点击吞掉', () => {
    it('未解锁按钮点击返回 false：零路由 / 零音效 / 零覆盖层', () => {
        const r = rig({ cleared: 0 });
        const geo = anchoredGeo(r.shell.menuAnchors!);
        const targets = [geo.galleryBox, geo.mailHit, geo.skinsHit, geo.demoBox, geo.rankHit, geo.dailyBox];
        for (const box of targets) {
            r.scheduler.flush(1 / 60);
            const before = r.audio.played.length;
            const hit = r.shell.tapMeta(box.x + box.w / 2, box.y + box.h / 2);
            r.scheduler.flush(1 / 60);
            expect(hit).toBe(false);
            expect(r.shell.overlay).toBe('none');
            expect(r.shell.screen).toBe('menu');
            expect(r.audio.played.length).toBe(before);
        }
    });

    it('[2026-12-25] L01 点橱窗放行进选关页，且可选关进详情（公告钮移至右上角后用户令）', () => {
        const r = rig({ cleared: 0 });
        const geo = anchoredGeo(r.shell.menuAnchors!);
        const sf = geo.showcaseFrameBox;
        expect(r.shell.tapMeta(sf.x + sf.w / 2, sf.y + sf.h / 2)).toBe(true);
        expect(r.shell.overlay).toBe('levels');
        const pick = centerOf('levels', 'pick-level', { slot: 0 });
        expect(r.shell.tapMeta(pick.x, pick.y)).toBe(true);
        expect(r.shell.overlay).toBe('level-detail');
    });

    it('T-Fix-02 真 InputManager 点击空白关闭回厅通知并写回 seenNoticeMask', () => {
        const r = rig({ cleared: 9 });
        expect(viewDataOf(r.shell).activeMetaNotice).not.toBeNull();
        const step = 1 / 60;
        r.input.beginFrame();
        r.input.push({ id: 1, x: 2, y: 2, phase: 'down', time: 0 });
        r.shell.update(step);
        r.input.endFrame(step);
        r.input.beginFrame();
        r.input.push({ id: 1, x: 2, y: 2, phase: 'up', time: 0 });
        r.shell.update(step);
        r.input.endFrame(step);
        // 第 1 次点击关闭「签到已开启」并写回 seenNoticeMask，同时接力弹出第 2 条「展厅已开启」。
        expect(r.shell.meta!.seenNoticeMask & (1 << 1)).not.toBe(0);
        expect(viewDataOf(r.shell).activeMetaNotice?.id).toBe('unlock:open-gallery');
        // 第 2 次点击关闭第 2 条后不再自动弹第 3 条。
        r.input.beginFrame();
        r.input.push({ id: 2, x: 2, y: 2, phase: 'down', time: 0.1 });
        r.shell.update(step);
        r.input.endFrame(step);
        r.input.beginFrame();
        r.input.push({ id: 2, x: 2, y: 2, phase: 'up', time: 0.1 });
        r.shell.update(step);
        r.input.endFrame(step);
        expect(viewDataOf(r.shell).activeMetaNotice).toBeNull();
    });

    it('T-Fix-02 工坊研习页印章翻页幽灵热区被吞（点击返回 false 且页码不变）', () => {
        const r = rig({ cleared: 2 });
        const g = anchoredGeo(r.shell.menuAnchors!);
        expect(r.shell.tapMeta(g.galleryBox.x + g.galleryBox.w / 2, g.galleryBox.y + g.galleryBox.h / 2)).toBe(true);
        const tab = centerOf('gallery', 'gallery-tab-stamps');
        expect(r.shell.tapMeta(tab.x, tab.y)).toBe(true);
        expect(viewDataOf(r.shell).galleryRightTab).toBe('apprentice');
        const pager = centerOf('gallery', 'stamps-page-next', { galleryTab: 'stamps' });
        expect(r.shell.tapMeta(pager.x, pager.y)).toBe(false);
        expect(viewDataOf(r.shell).stampsPage).toBe(0);
    });
});

describe('WXG-T-1360 §6-3 回厅单槽通知队列', () => {
    it('同屏最多 1 条、文案 ≤12 字；关闭后写 seenNoticeMask 且重开不重复', () => {
        const r = rig({ cleared: 9 });
        const vd = viewDataOf(r.shell);
        expect(vd.activeMetaNotice).not.toBeNull();
        expect(vd.activeMetaNotice!.kind).toBe('feature_unlock');
        expect(vd.activeMetaNotice!.text.length).toBeLessThanOrEqual(12);
        const texts = renderTexts(r.shell);
        const noticeTexts = ['展厅已开启', '签到已开启', '装扮馆已开启', '看演示已开启', '好友榜已开启', '每日挑战已开启', '手艺印章开张啦', '道具首赠已到'];
        expect(texts.filter((t) => noticeTexts.includes(t)).length).toBe(1);
        const firstId = vd.activeMetaNotice!.id;
        // 空白处点击 = 关闭第 1 条气泡并接力弹出第 2 条（方案 A：单次回厅上限连弹 2 条）
        expect(r.shell.tapMeta(2, 2)).toBe(false);
        expect(r.shell.meta!.seenNoticeMask & (1 << 1)).not.toBe(0);
        const secondNotice = viewDataOf(r.shell).activeMetaNotice;
        expect(secondNotice).not.toBeNull();
        expect(secondNotice!.id).not.toBe(firstId);
        // 再次点击关闭第 2 条后不再自动弹第 3 条
        expect(r.shell.tapMeta(2, 2)).toBe(false);
        expect(viewDataOf(r.shell).activeMetaNotice).toBeNull();

        // 重开同一存档：已见位掩码生效，不再弹同一条
        const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
        const storage = platform.createStorage();
        for (const key of [META_KEY, PLAY_KEY]) {
            const raw = r.storage.get(key);
            if (raw !== null) storage.set(key, raw);
        }
        const events = new EventBus<EventMap>();
        const services: GameServices = {
            events,
            input: new InputManager(),
            audio: new AudioScheduler(new NullAudioBackend()),
            storage,
            rng: createRng('progressive-shell-test-2'),
            viewport: new Viewport(750, 1334),
            assets: new NullAssetProvider(),
            platform: platform.info,
            rewardedAd: platform.createRewardedAdProvider(),
        };
        const reopened = createBeadsShell({
            clock: () => START + 1000,
            metaKey: META_KEY,
            play: { saveKey: PLAY_KEY },
            initialScreen: 'menu',
            progressiveUnlock: true,
        });
        reopened.init(services);
        const vd2 = viewDataOf(reopened);
        expect(vd2.activeMetaNotice).not.toBeNull();
        expect(vd2.activeMetaNotice!.id).not.toBe(firstId);
        expect(vd2.activeMetaNotice!.text.length).toBeLessThanOrEqual(12);
    });
});

describe('WXG-T-1360 §6-4 展厅双页签与 L09 过渡泡', () => {
    it('L02 后右页签为工坊研习，绘制称号与下一目标', () => {
        const r = rig({ cleared: 2 });
        const g = anchoredGeo(r.shell.menuAnchors!);
        expect(r.shell.tapMeta(g.galleryBox.x + g.galleryBox.w / 2, g.galleryBox.y + g.galleryBox.h / 2)).toBe(true);
        expect(r.shell.overlay).toBe('gallery');
        const tab = centerOf('gallery', 'gallery-tab-stamps');
        expect(r.shell.tapMeta(tab.x, tab.y)).toBe(true);
        const texts = renderTexts(r.shell);
        expect(texts.some((t) => t.includes('工坊研习'))).toBe(true);
        expect(texts.some((t) => t.includes('入门学徒'))).toBe(true);
        expect(texts.some((t) => t.includes('下一阶'))).toBe(true);
    });

    it('L09 后右页签切手艺印章 + 一次性过渡泡 + 学徒短签', () => {
        const r = rig({ cleared: 9 });
        const g = anchoredGeo(r.shell.menuAnchors!);
        expect(r.shell.tapMeta(g.galleryBox.x + g.galleryBox.w / 2, g.galleryBox.y + g.galleryBox.h / 2)).toBe(true);
        const tab = centerOf('gallery', 'gallery-tab-stamps');
        expect(r.shell.tapMeta(tab.x, tab.y)).toBe(true);
        expect(viewDataOf(r.shell).showL09StampsTransitionBubble).toBe(true);
        const texts = renderTexts(r.shell);
        expect(texts.some((t) => t.includes('手艺印章开张啦'))).toBe(true);
        expect(texts.some((t) => t.includes('学徒 2 阶'))).toBe(true);
        expect(r.shell.meta!.seenNoticeMask & (1 << 8)).not.toBe(0);

        // 切回展墙再切回印章页：过渡泡已阅，不再出现
        const wall = centerOf('gallery', 'gallery-tab-wall');
        expect(r.shell.tapMeta(wall.x, wall.y)).toBe(true);
        expect(r.shell.tapMeta(tab.x, tab.y)).toBe(true);
        expect(viewDataOf(r.shell).showL09StampsTransitionBubble).toBe(false);
        expect(renderTexts(r.shell).some((t) => t.includes('手艺印章开张啦'))).toBe(false);
    });
});

describe('WXG-T-1360 §6-5 签到兼容门与备料单过滤', () => {
    it('cleared 5 时备料单页签隐藏（signinTab/dailyPrep 均为 undefined）', () => {
        const r = rig({ cleared: 5 });
        expect(viewDataOf(r.shell).unlockFlags!.dailyPrepTabVisible).toBe(false);
        const g = anchoredGeo(r.shell.menuAnchors!);
        expect(r.shell.tapMeta(g.mailHit.x + g.mailHit.w / 2, g.mailHit.y + g.mailHit.h / 2)).toBe(true);
        const vd = viewDataOf(r.shell);
        expect(vd.signinTab).toBeUndefined();
        expect(vd.dailyPrep).toBeUndefined();
    });

    it('cleared 7 时备料单可见，且未开每日 / 3★ 不足时过滤对应任务', () => {
        const r = rig({ cleared: 7 });
        expect(viewDataOf(r.shell).unlockFlags!.dailyPrepTabVisible).toBe(true);
        const g = anchoredGeo(r.shell.menuAnchors!);
        expect(r.shell.tapMeta(g.mailHit.x + g.mailHit.w / 2, g.mailHit.y + g.mailHit.h / 2)).toBe(true);
        const prep = centerOf('signin', 'signin-tab-prep');
        expect(r.shell.tapMeta(prep.x, prep.y)).toBe(true);
        const vd = viewDataOf(r.shell);
        expect(vd.signinTab).toBe('daily-prep');
        expect(vd.dailyPrep).toBeDefined();
        const ids = (vd.dailyPrep?.tasks ?? []).map((t) => t.id);
        expect(ids.includes('prep_daily_1')).toBe(false);
        expect(ids.includes('prep_artisan_1')).toBe(false);
    });

    it('T-Fix-01 cleared 5 单页日历：领取 / 关闭热区与绘制同源', () => {
        const r = rig({ cleared: 5 });
        const g = anchoredGeo(r.shell.menuAnchors!);
        expect(r.shell.tapMeta(g.mailHit.x + g.mailHit.w / 2, g.mailHit.y + g.mailHit.h / 2)).toBe(true);
        expect(r.shell.overlay).toBe('signin');
        const claim = centerOf('signin', 'claim', { signinTab: null });
        expect(r.shell.tapMeta(claim.x, claim.y)).toBe(true);
        expect(r.shell.meta!.saveManager.data.signinClaims).toBe(1);
        const close = centerOf('signin', 'close-signin', { signinTab: null });
        expect(r.shell.tapMeta(close.x, close.y)).toBe(true);
        expect(r.shell.overlay).toBe('none');
    });
});

describe('WXG-T-1360 §6-6 结算文案与快捷钮', () => {
    it('L01–L08 下关预告文案边界', () => {
        expect(clearNextTeaserText(1, false)).toBe('下一关：第 2 关');
        expect(clearNextTeaserText(8, false)).toBe('下一关：初见集终章');
        expect(clearNextTeaserText(9, false)).toBe('');
        expect(clearNextTeaserText(3, true)).toBe('');
    });

    it('学徒晋升 / 出师 / 新章文案', () => {
        expect(clearApprenticeUnlockText(0, 1, false, 0)).toBe('学徒 1 阶 · 残局提示延长至 6 颗');
        expect(clearApprenticeUnlockText(2, 3, false, 1)).toBe('学徒 3 阶 · 寻珠更快 · 中盘更从容');
        expect(clearApprenticeUnlockText(3, 4, true, 2)).toBe('学徒出师 · 定心印已交棒');
        expect(clearApprenticeUnlockText(4, 4, true, 3)).toBe('新章启程 · 学徒手艺继续');
        expect(clearApprenticeUnlockText(2, 2, false, 1)).toBe('');
    });

    it('两快捷钮文案与命中门（默认不画不可点）', () => {
        expect(clearPanelLabel('open-skins-shortcut', false)).toBe('去装扮');
        expect(clearPanelLabel('share-postcard', false)).toBe('寄明信片');
        const layout = clearPanelLayout({
            lastLevel: false,
            showReplay: false,
            showDoubleCoins: true,
            showSkinsShortcut: true,
            showPostcardShare: true,
        });
        expect(layout.skinsShortcutRect).toBeDefined();
        expect(layout.postcardShareRect).toBeDefined();
        const sr = layout.skinsShortcutRect!;
        const pr = layout.postcardShareRect!;
        const scx = (sr.xMin + sr.xMax) / 2;
        const scy = (sr.yMin + sr.yMax) / 2;
        const pcx = (pr.xMin + pr.xMax) / 2;
        const pcy = (pr.yMin + pr.yMax) / 2;
        expect(hitClearPanel(scx, scy, { lastLevel: false })).toBeNull();
        expect(hitClearPanel(scx, scy, { lastLevel: false, showSkinsShortcut: true })).toBe('open-skins-shortcut');
        expect(hitClearPanel(pcx, pcy, { lastLevel: false, showPostcardShare: true })).toBe('share-postcard');
        // 旧索引 4 = double-coins 不漂移
        expect(layout.buttons[4]!.id).toBe('double-coins');
    });

    it('coins >= 150 严格阈值控制「去装扮」；晋升触发写档 + 音效 + 埋点', () => {
        const r149 = rig({ cleared: 1, seedMeta: { coins: 149 } });
        const play149 = r149.shell.play as unknown as {
            _onClear: () => void;
        };
        void play149;
        (r149.shell as unknown as { _onProgressiveClear(): void })._onProgressiveClear();
        const p149 = r149.shell.play as unknown as { _clearSkinsShortcutVisible: boolean };
        expect(p149._clearSkinsShortcutVisible).toBe(false);

        const r150 = rig({ cleared: 1, seedMeta: { coins: 150 } });
        const rankEvents: unknown[] = [];
        (r150.events as unknown as { on: (t: string, cb: (p: unknown) => void) => void }).on(
            'apprentice_rank_up',
            (p) => rankEvents.push(p),
        );
        r150.scheduler.flush(1 / 60);
        r150.audio.played.length = 0;
        (r150.shell as unknown as { _onProgressiveClear(): void })._onProgressiveClear();
        r150.scheduler.flush(1 / 60);
        const p150 = r150.shell.play as unknown as {
            _clearSkinsShortcutVisible: boolean;
            _clearApprenticeUnlockLine: string;
            _clearNextTeaserLine: string;
        };
        expect(p150._clearSkinsShortcutVisible).toBe(true);
        expect(p150._clearApprenticeUnlockLine).toBe('学徒 1 阶 · 残局提示延长至 6 颗');
        expect(p150._clearNextTeaserLine).toBe('下一关：第 2 关');
        expect(r150.shell.meta!.apprenticeRank).toBe(1);
        expect(r150.audio.played).toContain('sfx_apprentice_rankup');
        expect(rankEvents.length).toBe(1);
        expect(rankEvents[0]).toMatchObject({ fromRank: 0, toRank: 1 });
    });

    it('寄明信片复用海报导出 + 分享派发', () => {
        const r = rig({ cleared: 1 });
        (r.shell as unknown as { _shareClearPostcard(): void })._shareClearPostcard();
        expect(r.shares.length).toBe(1);
        expect((r.shares[0] as { query: string }).query.startsWith('from=poster&level=')).toBe(true);
    });
});

describe('WXG-T-1360 §6-7 旧开关零漂移（默认 progressiveUnlock=false）', () => {
    it('legacyFullUnlock：12 钮全开、右页签 stamps、无通知 / 无静物 / 不吞点击', () => {
        const r = rig({ cleared: 0, progressive: false });
        const vd = viewDataOf(r.shell);
        expect(vd.progressiveUnlock).toBe(false);
        expect(vd.unlockFlags).toBeUndefined();
        expect(vd.activeMetaNotice).toBeNull();
        expect(vd.galleryRightTab).toBe('stamps');
        expect(vd.apprenticeStudy).toBeNull();
        const texts = renderTexts(r.shell);
        // `[2026-12-26]` 展厅已改为圆钮 + 图标（无文字标签）。
        expect(texts.includes(COPY_TOKENS.btn_bot_demo_label)).toBe(false);
        expect(texts.includes(COPY_TOKENS.btn_daily_label)).toBe(false); // `[2026-12-30]` 每日亦改圆钮 + 图标
        const g = anchoredGeo(r.shell.menuAnchors!);
        expect(r.shell.tapMeta(g.galleryBox.x + g.galleryBox.w / 2, g.galleryBox.y + g.galleryBox.h / 2)).toBe(true);
        expect(r.shell.overlay).toBe('gallery');
        const play = r.shell.play as unknown as { _powerupBarVisible: boolean; _inRunGuidesEnabled: boolean };
        expect(play._powerupBarVisible).toBe(true);
        expect(play._inRunGuidesEnabled).toBe(false);
    });
});

describe('WXG-T-1360 §6-8 体力扣心 / 茶歇 / 道具栏 / 局内引导', () => {
    it('[2026-12-25] L01 起所有关开局一律扣 1 心（取消免扣），放弃回主界面菜单心数同步已扣', () => {
        const r = rig({ cleared: 0 });
        expect(r.shell.meta!.stamina).toBe(STAMINA_MAX);
        expect(r.shell.startGame()).toBe(true);
        expect(r.shell.screen).toBe('play');
        expect(r.shell.meta!.stamina).toBe(STAMINA_MAX - STAMINA_START_COST);
        // 局内暂停 → 回主界面放弃本局：菜单视图心数必须显示已扣。
        r.shell.play.onPause();
        r.shell.showMenu();
        expect(r.shell.screen).toBe('menu');
        expect(r.shell.meta!.stamina).toBe(STAMINA_MAX - STAMINA_START_COST);
        expect(viewDataOf(r.shell).stamina).toBe(STAMINA_MAX - STAMINA_START_COST);

        const r4 = rig({ cleared: 4 });
        const start = r4.shell.meta!.stamina;
        expect((r4.shell as unknown as { _startLevel(i: number): boolean })._startLevel(4)).toBe(true);
        expect(r4.shell.meta!.stamina).toBe(start - STAMINA_START_COST);
    });

    it('A00 低体力一次性茶歇 +2 心（仅一次）', () => {
        const r = rig({ cleared: 0, seedMeta: { staminaCur: 3, staminaAnchorMs: START } });
        expect(r.shell.startGame()).toBe(true);
        // 茶歇 +2 ⇒ 5，再按新局开局扣 1 心 ⇒ 4。
        expect(r.shell.meta!.stamina).toBe(4);
        expect(r.shell.meta!.saveManager.data.teaBreakGranted).toBe(true);
    });

    it('道具栏按 cleared>=1（L02 起）显隐且过关即同步；引导门开启并注入 seenGuideMask', () => {
        const r0 = rig({ cleared: 0 });
        const p0 = r0.shell.play as unknown as { _powerupBarVisible: boolean; _inRunGuidesEnabled: boolean; seenGuideMask: number };
        expect(p0._powerupBarVisible).toBe(false);
        expect(p0._inRunGuidesEnabled).toBe(true);
        expect(p0.seenGuideMask).toBe(0);

        const r1 = rig({ cleared: 1, seedMeta: { seenGuideMask: 5 } });
        const p1 = r1.shell.play as unknown as { _powerupBarVisible: boolean; seenGuideMask: number };
        expect(p1._powerupBarVisible).toBe(true);
        expect(p1.seenGuideMask).toBe(5);

        // `[WXG-T-1517]` 模拟 L01 结算（未回主菜单、直接切到 unlocked 态）调用 onProgressiveClear 即同步开启道具栏。
        const p0Mut = r0.shell.play as unknown as { _powerupBarVisible: boolean; _starsByLevel: number[] };
        p0Mut._starsByLevel[0] = 1;
        (r0.shell as unknown as { _onProgressiveClear(): void })._onProgressiveClear();
        expect(p0Mut._powerupBarVisible).toBe(true);
    });

    it('局内引导事件回写 seenGuideMask 存档', () => {
        const r = rig({ cleared: 4 });
        const events = r.events as unknown as { emit: (t: string, p: unknown) => void };
        const play = r.shell.play as unknown as { setSeenGuideMask(mask: number): void; seenGuideMask: number };
        play.setSeenGuideMask(3);
        events.emit('in_run_guide', { id: 0 });
        expect(r.shell.meta!.seenGuideMask).toBe(3);
    });
});

describe('WXG-T-1360 Review Fix Queue T-Fix-03/04/05', () => {
    it('T-Fix-03 两快捷钮落顶部三星两侧净空带：与星簇 / 其它热区零交集', () => {
        const layout = clearPanelLayout({
            lastLevel: false,
            showSkinsShortcut: true,
            showPostcardShare: true,
        });
        const sr = layout.skinsShortcutRect!;
        const pr = layout.postcardShareRect!;
        expect(sr.xMax).toBeLessThanOrEqual(layout.starX[0]! - 22);
        expect(pr.xMin).toBeGreaterThanOrEqual(layout.starX[2]! + 22);
        expect(rectsOverlap(sr, pr)).toBe(false);
        expect(rectsOverlap(sr, layout.newBestBadge)).toBe(false);
        expect(rectsOverlap(pr, layout.newBestBadge)).toBe(false);
        for (const btn of layout.buttons) {
            if (btn.id === 'open-skins-shortcut' || btn.id === 'share-postcard') continue;
            expect(rectsOverlap(sr, btn.rect), `skins vs ${btn.id}`).toBe(false);
            expect(rectsOverlap(pr, btn.rect), `postcard vs ${btn.id}`).toBe(false);
        }
    });

    it('T-Fix-03 结算 hintY / comboBonusY 同槽互斥：同 Y 至多 1 条文本', () => {
        const h = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel({ id: 301 })],
            saveKey: 'test.progressive.clear.view',
        });
        const layout = clearPanelLayout({ lastLevel: false, showReplay: false, showDoubleCoins: true });
        const base = {
            ...h.game.snapshot,
            clearPanelVisible: true,
            clearPanelModalState: 'open' as const,
            clearPanelProgress: 1,
            clearPanelAgeMs: CLEAR_ROLL_MS,
        };
        const renderTextsAt = (patch: Record<string, unknown>): { hint: string[]; combo: string[] } => {
            const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
            b.begin();
            buildBeadsFrame(b, { ...base, ...patch } as typeof base, DEFAULT_PALETTE, DEMO_BEAD_INKS);
            const cmds = b.end().commands.filter(
                (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text',
            );
            return {
                hint: cmds.filter((c) => Math.abs(c.y - layout.hintY) <= 3).map((c) => c.text),
                combo: cmds.filter((c) => Math.abs(c.y - layout.comboBonusY) <= 3).map((c) => c.text),
            };
        };
        const both = renderTextsAt({
            calmMode: true,
            clearApprenticeUnlockLine: '学徒 1 阶 · 残局提示延长至 6 颗',
            clearComboBonusSec: 0,
            clearNextTeaserLine: '下一关：第 2 关',
        });
        expect(both.hint.length).toBe(1);
        expect(both.hint[0]).toBe('学徒 1 阶 · 残局提示延长至 6 颗');
        // [2026-12-25 方案 A] 过关弹窗已移除「下一关：…」预告行，仅保留实际到账的连击奖励行。
        expect(both.combo.length).toBe(0);

        const comboWins = renderTextsAt({
            calmMode: false,
            clearApprenticeUnlockLine: '',
            clearComboBonusSec: 5,
            clearNextTeaserLine: '下一关：第 2 关',
        });
        expect(comboWins.combo.length).toBe(1);
        expect(comboWins.combo[0]).not.toBe('下一关：第 2 关');
    });

    it('T-Fix-04 isNewBest 收紧：1★/2★ 首通 false；Boss 或 3★ 新纪录 true', () => {
        const r = rig({ cleared: 0 });
        const p = r.shell.play as unknown as {
            _lastStars: number;
            _lastSettleScore: number;
            _clearScorePrevBest: number;
            _clearPostcardShareVisible: boolean;
            _levelIndex: number;
        };
        const clear = (): void => {
            (r.shell as unknown as { _onProgressiveClear(): void })._onProgressiveClear();
        };
        p._levelIndex = 0;
        p._lastStars = 1;
        p._lastSettleScore = 1000;
        p._clearScorePrevBest = 0;
        clear();
        expect(p._clearPostcardShareVisible).toBe(false);

        p._lastStars = 2;
        p._lastSettleScore = 1000;
        p._clearScorePrevBest = 0;
        clear();
        expect(p._clearPostcardShareVisible).toBe(false);

        p._lastStars = 3;
        p._lastSettleScore = 5000;
        p._clearScorePrevBest = 1000;
        clear();
        expect(p._clearPostcardShareVisible).toBe(true);

        p._lastStars = 3;
        p._lastSettleScore = 1000;
        p._clearScorePrevBest = 1000;
        clear();
        expect(p._clearPostcardShareVisible).toBe(false);

        // Boss（L09，索引 8）1★ 首通也发明信片
        p._levelIndex = 8;
        p._lastStars = 1;
        p._lastSettleScore = 500;
        p._clearScorePrevBest = 0;
        clear();
        expect(p._clearPostcardShareVisible).toBe(true);
    });

    it('T-Fix-05 A00 梯次首通豆：progressive 10/25/45 vs legacy 20/50/90', () => {
        type CoinCb = (stars: number, isBoss: boolean, prevStars: number) => { coins: number } | undefined;
        const r = rig({ cleared: 0 });
        const cb = (r.shell.play as unknown as { _onClearCoins?: CoinCb })._onClearCoins!;
        expect(cb(1, false, 0)?.coins).toBe(10);
        expect(cb(2, false, 0)?.coins).toBe(25);
        expect(cb(3, false, 0)?.coins).toBe(45);

        const legacy = rig({ cleared: 0, progressive: false });
        const lcb = (legacy.shell.play as unknown as { _onClearCoins?: CoinCb })._onClearCoins!;
        expect(lcb(1, false, 0)?.coins).toBe(20);
        expect(lcb(2, false, 0)?.coins).toBe(50);
        expect(lcb(3, false, 0)?.coins).toBe(90);
    });

    it('T-Fix-05 L09 开启：flushDeferredStamps 追溯解锁 + s12_stamp_banner 入队', () => {
        const r = rig({ cleared: 8 });
        const shell = r.shell;
        (shell as unknown as { _evaluateAndUnlockStamps(): void })._evaluateAndUnlockStamps();
        expect(shell.meta!.unlockedStampIds.length).toBe(0);

        // 模拟 L09 通关：星账补 L09（索引 8）3★
        const stars = shell.play.starsByLevelRaw as number[];
        stars[8] = 3;
        (shell as unknown as { _evaluateAndUnlockStamps(): void })._evaluateAndUnlockStamps();
        expect(shell.meta!.unlockedStampIds).toContain('first_clear');

        const q = (shell as unknown as { _noticeQueue: { size: number; dequeue(): { id: string } | null } })._noticeQueue;
        const active = (shell as unknown as { _noticeActive: { id: string } | null })._noticeActive;
        const ids: string[] = [];
        if (active) ids.push(active.id);
        while (q.size > 0) {
            const n = q.dequeue();
            if (n) ids.push(n.id);
        }
        expect(ids).toContain('s12:stamp-banner');
    });
});

// ─────────────────── `[WXG-T-1364]` 云回灌进度后矩阵重算（真机 V4-06） ───────────────────

/** 让 fire-and-forget 的 `syncOnBoot()` 回调链落地（同 `cloud-capabilities-wiring` 口径）。 */
async function flushCloud(): Promise<void> {
    for (let i = 0; i < 24; i += 1) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 24; i += 1) await Promise.resolve();
}

/**
 * 最小 `boot.sync` 云端口：远端**只有进度文档**有档（meta 腿返回 `null` ⇒ `remote-missing`
 * 不触发 `onMetaApplied`），把「进度腿回灌」与「meta 腿回灌」彻底解耦，用于钉住
 * `[WXG-T-1364]` 的单腿漏刷。
 */
function bootSyncCloud(progressCleared: number): unknown {
    const keys = levelIdentityKeys(LEVELS);
    const starsByUid: Record<string, number> = {};
    for (let i = 0; i < Math.min(progressCleared, keys.length); i += 1) starsByUid[keys[i]!] = 1;
    const session = { uid: 'u-1364', channel: 'wechat', serverTimeMs: START, isGuest: false };
    const docs = {
        'player_progress::beads_save': {
            data: {
                ...defaultBeadsSave(),
                starsByUid,
                maxUnlockedKey: keys[Math.min(progressCleared, keys.length) - 1] ?? '',
                lastPlayedKey: keys[0] ?? '',
            },
            updatedAt: START + 60_000,
            revision: 'r-remote-1',
        },
        'player_meta::beads_meta': null,
    };
    return {
        isAvailable: () => true,
        ensureSession: async () => session,
        getServerTime: async () => START,
        loadDoc: async () => null,
        saveDoc: async () => true,
        invoke: async (action: string) =>
            action === 'boot.sync' ? { ok: true, data: { session, docs } } : { ok: true, data: {} },
        fetchRemoteConfig: async () => ({}),
        fetchAnnouncements: async () => [],
    };
}

describe('WXG-T-1364 云回灌进度后渐进矩阵重算（真机 V4-06 缺陷）', () => {
    it('本地空档 + 云端仅进度文档有档 ⇒ 回灌后导航腿随真实进度展开', async () => {
        const r = rig({ cleared: 0, cloud: bootSyncCloud(5) });
        r.shell.update(0.25);
        // 回灌落地前 = 清档 L01：矩阵全收（橱窗展品恒画另案，见 §1363 用例）。
        expect(viewDataOf(r.shell).unlockFlags?.carouselAndLevels).toBe(false);
        await flushCloud();
        // `clearedCount` 唯一真源是进度文档的 `starsByLevelRaw` ⇒ 进度腿落地必须重算。
        expect(viewDataOf(r.shell).unlockFlags?.carouselAndLevels).toBe(true);
    });
});

describe('试玩全开（toggle-debug-playtest）联动主界面按钮全开', () => {
    it('开启试玩全开立即解锁全部渐进主界面按钮且不污染通知状态，关闭后恢复真实进度', () => {
        const r = rig({ cleared: 0 });
        const geo = anchoredGeo(r.shell.menuAnchors!);
        const before = viewDataOf(r.shell).unlockFlags!;
        expect(before.openGallery).toBe(false);
        expect(before.openSignin).toBe(false);
        expect(before.openSkins).toBe(false);
        expect(before.openRank).toBe(false);
        expect(before.openDaily).toBe(false);
        expect(before.catPet).toBe(false);
        expect(before.botDemo).toBe(false);

        r.shell.play.applySettingsAction('toggle-debug-playtest');
        const unlocked = viewDataOf(r.shell);
        const f = unlocked.unlockFlags!;
        expect(unlocked.debugPlaytest).toBe(true);
        expect(f.openGallery).toBe(true);
        expect(f.openSignin).toBe(true);
        expect(f.openSkins).toBe(true);
        expect(f.openRank).toBe(true);
        expect(f.openDaily).toBe(true);
        expect(f.catPet).toBe(true);
        expect(f.botDemo).toBe(true);
        expect(f.carouselAndLevels).toBe(true);
        expect(f.dailyPrepTabVisible).toBe(true);
        expect(f.powerupBarVisible).toBe(true);
        expect(f.stampsUnlocked).toBe(true);
        expect(unlocked.activeMetaNotice).toBeNull();
        expect(r.shell.meta!.seenNoticeMask).toBe(0);
        expect(r.shell.tapMeta(geo.galleryBox.x + geo.galleryBox.w / 2, geo.galleryBox.y + geo.galleryBox.h / 2)).toBe(true);
        expect(r.shell.overlay).toBe('gallery');

        r.shell.showMenu();
        r.shell.play.applySettingsAction('toggle-debug-playtest');
        const restored = viewDataOf(r.shell).unlockFlags!;
        expect(restored.openGallery).toBe(false);
        expect(restored.openSignin).toBe(false);
        expect(restored.openSkins).toBe(false);
        expect(restored.openDaily).toBe(false);
    });

    it('通过设置开关打开试玩全开增加 10000 豆子，关闭时不重复加豆', () => {
        const r = rig({ cleared: 0, seedMeta: { coins: 50 } });
        const forward = (r.shell as unknown as { _forwardSettingsAction(a: MetaAction): void })._forwardSettingsAction.bind(r.shell);
        expect(r.shell.meta!.coins).toBe(50);

        forward('toggle-debug-playtest');
        expect(r.shell.play.debugPlaytest).toBe(true);
        expect(r.shell.meta!.coins).toBe(10050);
        expect(viewDataOf(r.shell).coins).toBe(10050);

        forward('toggle-debug-playtest');
        expect(r.shell.play.debugPlaytest).toBe(false);
        expect(r.shell.meta!.coins).toBe(10050);
    });
});

describe('2026-12-30 每日挑战气泡双向避让资源条', () => {
    const AVOID_PAD = 8;

    function renderBubble(H: number, safeTopDp: number, capsuleBottomDp: number) {
        const anchors = menuAnchors({
            safeTopDp,
            capsuleBottomDp,
            safeBottomDp: 0,
            windowWidthDp: 375,
            designHeight: H,
        });
        const g = anchoredGeo(anchors);
        const builder = new RenderModelBuilder(DESIGN_W, H);
        builder.begin();
        drawCatPawSpotlightBubble(
            builder,
            g.dailyBox,
            '每日挑战已开启',
            DEFAULT_PALETTE,
            true,
            pawBubbleDirFor(g.dailyBox),
            g.barBox,
        );
        const model = builder.end();
        const bubble = model.commands.find((c) => c.kind === 'rect' && c.radius === 24);
        const arrow = model.commands.find((c) => c.kind === 'polygon');
        expect(bubble && bubble.kind === 'rect').toBe(true);
        expect(arrow && arrow.kind === 'polygon').toBe(true);
        const br = bubble as { x: number; y: number; w: number; h: number };
        const tipY = model.vertices[(arrow as { offset: number }).offset + 5]!;
        return { g, br, tipY };
    }

    it('长屏有安全区（H=1700）：气泡向下避让资源条，零重叠且尾针指向每日钮', () => {
        const { g, br, tipY } = renderBubble(1700, 55, 87);
        const bubbleBox = { xMin: br.x, xMax: br.x + br.w, yMin: br.y, yMax: br.y + br.h };
        const avoidBox = {
            xMin: g.barBox.x - AVOID_PAD,
            xMax: g.barBox.x + g.barBox.w + AVOID_PAD,
            yMin: g.barBox.y - AVOID_PAD,
            yMax: g.barBox.y + g.barBox.h + AVOID_PAD,
        };
        expect(rectsOverlap(bubbleBox, avoidBox)).toBe(false);
        expect(br.y + br.h).toBeLessThanOrEqual(avoidBox.yMin);
        expect(br.y).toBeGreaterThanOrEqual(8);
        expect(tipY).toBeGreaterThanOrEqual(g.dailyBox.y);
        expect(tipY).toBeLessThanOrEqual(g.dailyBox.y + g.dailyBox.h);
    });

    it('长屏无安全区（H=1700, st=0, cap=0）：气泡向上避让资源条，零重叠且尾针指向每日钮', () => {
        const { g, br, tipY } = renderBubble(1700, 0, 0);
        const bubbleBox = { xMin: br.x, xMax: br.x + br.w, yMin: br.y, yMax: br.y + br.h };
        const avoidBox = {
            xMin: g.barBox.x - AVOID_PAD,
            xMax: g.barBox.x + g.barBox.w + AVOID_PAD,
            yMin: g.barBox.y - AVOID_PAD,
            yMax: g.barBox.y + g.barBox.h + AVOID_PAD,
        };
        expect(rectsOverlap(bubbleBox, avoidBox)).toBe(false);
        expect(br.y).toBeGreaterThanOrEqual(avoidBox.yMax);
        expect(br.y + br.h).toBeLessThanOrEqual(DESIGN_H - 8);
        expect(tipY).toBeGreaterThanOrEqual(g.dailyBox.y);
        expect(tipY).toBeLessThanOrEqual(g.dailyBox.y + g.dailyBox.h);
    });
});

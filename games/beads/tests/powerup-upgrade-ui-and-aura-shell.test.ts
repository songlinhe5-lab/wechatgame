/**
 * WXG-T-1362（`beads-v4-powerup-upgrade-ui-and-aura-shell` · Wave 5-B）专项单测。
 * 覆盖 tasks.md T6 的 7 大场景：
 *  1. 门关默认：装扮馆恒 3 页签、无 `skins-tab-powerup` 热区、`powerup-upgrade` 回落珠面、
 *     过关零灵光结算；
 *  2. 门开 4 页签：`skins4TabBoxes` 几何同源、道具页四卡（名称/Lv1 角标/短句/升级价）、零 pager；
 *  3. 升级确认与交易：2 钮 `upgrade-powerup` 确认页文案/行距、取消零扣款、余额不足不关窗、
 *     Lv1→2→3 扣款 400/800、满阶 Toast 不弹窗、卡片回渲染 `已满阶`；
 *  4. `layoutCacheKey`：门维度进入键公式、`LAYOUT_KEY_SPAN` 上界、越界钳位、同参同引用；
 *  5. 盘缘唯一优先级栈：毕业灵光 8 条 halo rect 差分与 α 呼吸 [0.10,0.22]、D1 静态 0.14、
 *     M2/U1/Fever/Burst 任一命中 ⇒ 与未毕业逐字节相等；
 *  6. 道具卡 Lv 角标：`powerupBadge` 容器内 goldAccent 胶囊 + `LvX` 文本、Lv1 零绘制；
 *  7. 灵光总装：openingTag 两档文案、壳层充能/武装/毕业赏豆 Toast、云合并刷新 play、
 *     非 normal 零结算。
 */
import { describe, expect, it, vi } from 'vitest';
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
    type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { BeadsGame } from '../src/game/beads-game.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { LAYOUT_KEY_SPAN, layoutCacheKey } from '../src/view/meta-layout.js';
import type { GalleryModalTab, SigninModalTab, SkinConfirmMode, SkinsTabKind } from '../src/view/meta-types.js';
import { computeDialogLayout } from '../src/view/dialog-template.js';
import {
    ALL_POWERUP_TYPES,
    DEFAULT_TUNING,
    DESIGN_H,
    DESIGN_W,
    FLOW_AURA_CHARGE_REQUIRED,
    FLOW_AURA_DAILY_COIN_CAP,
    FLOW_AURA_GRADUATED_COINS,
    POWERUP_BADGE_INSET,
    POWERUP_BADGE_SIZE,
    WALL_ROWS,
    powerupCardRects,
} from '../src/config/tuning.js';
import { ALL_POWERUP_LABELS } from '../src/systems/powerups.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { skinCardBoxesFor, skins4TabBoxes, skinsTotalPages } from '../src/view/skins-geometry.js';
import { createSnapshot, type BeadsSnapshot } from '../src/game/state.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { defaultFlowAuraState, settleFlowAuraOnClear } from '../src/systems/flow-aura.js';
import { simpleTestLevel } from './helpers.js';

const NOW = 1796524800000;
// `skins-geometry.ts` 模块私有常数（门关不可见，此处同源硬编码，与实现一致）
const TAB_TOP_PAD = 8;
const TAB_H = 56;
const TAB4_GAP = 8;
// `play-page.ts` 模块私有呼吸常数（同源硬编码）
const AURA_RIM_PERIOD = 2400;

type TextCmd = Extract<DrawCommand, { kind: 'text' }>;
type RectCmd = Extract<DrawCommand, { kind: 'rect' }>;
type ContainerCmd = Extract<DrawCommand, { kind: 'container' }>;

const textsOf = (cmds: readonly DrawCommand[]): string[] => cmds
    .filter((c): c is TextCmd => c.kind === 'text')
    .map((c) => c.text);

const rectsOf = (cmds: readonly DrawCommand[]): RectCmd[] => cmds
    .filter((c): c is RectCmd => c.kind === 'rect');

const sig = (cmds: readonly DrawCommand[]): string => JSON.stringify(cmds);

interface Rig {
    readonly shell: BeadsShell;
    readonly storage: Storage;
    readonly events: EventBus<EventMap>;
}

function rig(opts: {
    seedMeta?: Partial<ReturnType<typeof defaultBeadsMeta>>;
    powerupUpgradeEnabled?: boolean;
    cloud?: unknown;
} = {}): Rig {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    const events = new EventBus<EventMap>();
    const services: GameServices = {
        events,
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('wxg-t-1362-seed'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
        ...(opts.cloud === undefined
            ? {}
            : { capabilities: { cloud: opts.cloud } as unknown as GameServices['capabilities'] }),
    };
    storage.set('t1362.save', JSON.stringify(defaultBeadsSave()));
    storage.set('t1362.meta', JSON.stringify({ ...defaultBeadsMeta(), ...(opts.seedMeta ?? {}) }));
    const shell = createBeadsShell({
        clock: () => NOW,
        metaKey: 't1362.meta',
        play: { saveKey: 't1362.save' },
        initialScreen: 'menu',
        powerupUpgradeEnabled: opts.powerupUpgradeEnabled === true,
    });
    shell.init(services);
    return { shell, storage, events };
}

function emit(shell: BeadsShell, type: string, payload?: unknown): void {
    (shell as unknown as {
        _services: { events: { emit: (t: string, p?: unknown) => void } };
    })._services.events.emit(type, payload);
}

/** 装扮馆/确认窗热区取点（与壳层 `_hitMetaGated` 同参：第 14 参 = 门开关）。 */
function pointFor(
    shell: BeadsShell,
    overlay: MetaOverlay,
    id: MetaAction,
    slot?: number,
    mode: SkinConfirmMode = 'buy',
    tab: SkinsTabKind = 'bead-style',
    page = 0,
): { x: number; y: number } {
    const buttons = metaLayout(
        overlay, WALL_ROWS, shell.menuAnchors, true, mode, tab, page,
        undefined, false, undefined, 0, 16, 7, shellPowerupGate(shell),
    ).buttons;
    const found = buttons.find((btn) => btn.id === id && (slot === undefined || btn.slot === slot));
    if (!found) throw new Error(`button not found: ${overlay}/${id}/${slot ?? ''}`);
    return { x: found.box.x + found.box.w / 2, y: found.box.y + found.box.h / 2 };
}

function shellPowerupGate(shell: BeadsShell): boolean {
    return (shell as unknown as { _powerupUpgradeEnabled: boolean })._powerupUpgradeEnabled === true;
}

function frame(shell: BeadsShell): readonly DrawCommand[] {
    shell.update(0.25);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    shell.buildRenderModel(b);
    return b.end().commands;
}

function settledFrame(shell: BeadsShell, maxRounds = 12): readonly DrawCommand[] {
    let prev: string | null = null;
    let cmds: readonly DrawCommand[] = [];
    for (let i = 0; i < maxRounds; i += 1) {
        cmds = frame(shell);
        const s = cmds.map((c) => {
            if (c.kind === 'rect' || c.kind === 'blit') return `${c.x},${c.y},${c.w},${c.h}`;
            if (c.kind === 'text' || c.kind === 'circle') return `${c.x},${c.y}`;
            return '';
        }).join('|');
        if (prev !== null && s === prev) break;
        prev = s;
    }
    return cmds;
}

function openSkins(shell: BeadsShell): void {
    const entry = pointFor(shell, 'none', 'open-skins');
    expect(shell.tapMeta(entry.x, entry.y), 'open-skins').toBe(true);
    expect(shell.overlay).toBe('skins');
    shell.update(0.25);
}

function gotoPowerupTab(shell: BeadsShell): void {
    openSkins(shell);
    const p = pointFor(shell, 'skins', 'skins-tab-powerup', undefined, 'buy', 'powerup-upgrade');
    expect(shell.tapMeta(p.x, p.y), 'skins-tab-powerup').toBe(true);
    expect(shell.overlay).toBe('skins');
}

// ─────────────────────────────────────────────────────────────── 场景 1：门关默认

describe('WXG-T-1362 场景 1：门关默认 = 3 页签装扮馆 + 零灵光结算', () => {
    it('开装扮馆仅 珠面/台面垫/光效托盘 三页签；layout 无 skins-tab-powerup 热区', () => {
        const r = rig();
        openSkins(r.shell);
        const texts = textsOf(settledFrame(r.shell));
        expect(texts).toContain('珠面');
        expect(texts).toContain('台面垫');
        expect(texts).toContain('光效托盘');
        expect(texts).not.toContain('道具');
        const ids = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true).buttons
            .map((b) => b.id);
        expect(ids).not.toContain('skins-tab-powerup');
        // 门关无第 4 页签热区：按门开几何取第 4 盒中心点下去 ⇒ 不会进道具页（三盒布局较宽，落点归 vfx）
        const gateOnPoint = centerOf(skins4TabBoxes(computeDialogLayout('tall', 0, true).content)[3]!);
        expect(r.shell.tapMeta(gateOnPoint.x, gateOnPoint.y)).toBe(true);
        expect(r.shell.overlay).toBe('skins');
        expect(textsOf(settledFrame(r.shell)).some((t) => t === '升级 400 豆')).toBe(false);
        const hitId = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true).buttons
            .find((b) => gateOnPoint.x >= b.box.x && gateOnPoint.x <= b.box.x + b.box.w
                && gateOnPoint.y >= b.box.y && gateOnPoint.y <= b.box.y + b.box.h)!.id;
        expect(hitId).toBe('skins-tab-vfx');
    });

    it('metaLayout(tab=powerup-upgrade, 门关) 回落 bead-style：卡片热区逐 box 相同', () => {
        const drop = metaLayout(
            'skins', WALL_ROWS, undefined, true, 'buy', 'powerup-upgrade', 0,
            undefined, false, undefined, 0, 16, 7, false,
        );
        const bead = metaLayout(
            'skins', WALL_ROWS, undefined, true, 'buy', 'bead-style', 0,
            undefined, false, undefined, 0, 16, 7, false,
        );
        expect(drop).toEqual(bead);
        const cards = drop.buttons.filter((b) => b.id === 'skin-tap');
        const content = computeDialogLayout('tall', 0, true).content;
        const expected = skinCardBoxesFor(content, 'bead-style', 0);
        expect(cards.length).toBe(expected.length);
        for (let i = 0; i < cards.length; i += 1) {
            expect(cards[i]!.box).toEqual(expected[i]);
        }
    });

    it('门关过关：flowAuraState 原样、play 不激活、零「灵光」Toast', () => {
        const r = rig();
        const before = JSON.stringify(r.shell.meta!.flowAuraState);
        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        const cmds1 = frame(r.shell);
        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        const cmds2 = frame(r.shell);
        expect(JSON.stringify(r.shell.meta!.flowAuraState)).toBe(before);
        expect(JSON.parse(before)).toEqual(JSON.parse(JSON.stringify(defaultFlowAuraState())));
        expect(r.shell.play.flowAuraActive).toBe(false);
        expect(textsOf(cmds1).some((t) => t.includes('灵光'))).toBe(false);
        expect(textsOf(cmds2).some((t) => t.includes('灵光'))).toBe(false);
    });
});

// ─────────────────────────────────────────────────────────────── 场景 2：门开 4 页签与道具页

function centerOf(box: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

describe('WXG-T-1362 场景 2：门开 4 页签 + 道具升级页渲染契约', () => {
    it('skins4TabBoxes 几何：4 盒等宽 gap=8 贴 content 底缘零重叠；既有 3/2 页签函数不动', () => {
        const content = computeDialogLayout('tall', 0, true).content;
        const boxes = skins4TabBoxes(content);
        expect(boxes.length).toBe(4);
        const expectedW = (content.w - TAB4_GAP * 3) / 4;
        for (const b of boxes) {
            expect(b.h).toBe(TAB_H);
            expect(Math.abs(b.w - expectedW) < 1e-9).toBe(true);
            expect(b.y).toBe(content.y + content.h - TAB_TOP_PAD - TAB_H);
        }
        for (let i = 1; i < boxes.length; i += 1) {
            expect(boxes[i]!.x).toBeGreaterThan(boxes[i - 1]!.x + boxes[i - 1]!.w - 1e-9);
        }
        expect(Math.abs(boxes[3]!.x + boxes[3]!.w - (content.x + content.w)) < 1e-9).toBe(true);
    });

    it('layout 4 页签热区与 skins4TabBoxes 同源；道具页 totalPages=1 零 pager', () => {
        const r = rig({ powerupUpgradeEnabled: true });
        const layout = metaLayout(
            'skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'bead-style', 0,
            undefined, false, undefined, 0, 16, 7, true,
        );
        const ids = layout.buttons.map((b) => b.id);
        expect(ids).toContain('skins-tab-bead');
        expect(ids).toContain('skins-tab-mat');
        expect(ids).toContain('skins-tab-vfx');
        expect(ids).toContain('skins-tab-powerup');
        const content = computeDialogLayout('tall', 0, true).content;
        const tabBoxes = skins4TabBoxes(content);
        for (let i = 0; i < 4; i += 1) {
            const btn = layout.buttons.find((b) => b.id === ['skins-tab-bead', 'skins-tab-mat', 'skins-tab-vfx', 'skins-tab-powerup'][i])!;
            expect(btn.box).toEqual(tabBoxes[i]);
        }
        expect(skinsTotalPages('powerup-upgrade')).toBe(1);
    });

    it('切道具页：四卡名称/Lv1/短句/升级价全渲染；不含「光效托盘」；skin-tap slot 0..3 无 pager', () => {
        const r = rig({ powerupUpgradeEnabled: true });
        gotoPowerupTab(r.shell);
        const cmds = settledFrame(r.shell);
        const texts = textsOf(cmds);
        expect(texts).toContain('珠面');
        expect(texts).toContain('台面垫');
        expect(texts).toContain('光效');
        expect(texts).toContain('道具');
        expect(texts).not.toContain('光效托盘');
        for (const type of ALL_POWERUP_TYPES) {
            expect(texts).toContain(ALL_POWERUP_LABELS[type]);
        }
        expect(texts.filter((t) => t === 'Lv1').length).toBe(4);
        expect(texts).toContain('6×6 密集窗');
        expect(texts).toContain('随机归 16 颗');
        expect(texts).toContain('清托盘+避选色');
        expect(texts).toContain('冻结 15–30 秒');
        expect(texts).toContain('买150 · 升400');
        expect(texts).toContain('买80 · 升250');
        expect(texts).toContain('买60 · 升200');
        expect(texts.filter((t) => t === '库 0/3').length).toBe(4);
        const layout = metaLayout(
            'skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'powerup-upgrade', 0,
            undefined, false, undefined, 0, 16, 7, true,
        );
        const slots = layout.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot);
        expect(slots).toEqual([0, 1, 2, 3]);
        expect(layout.buttons.some((b) => b.id === 'skins-page-prev' || b.id === 'skins-page-next')).toBe(false);
        // 4 卡热区与 skinCardBoxesFor('powerup-upgrade', 0) 同源
        const boxes = skinCardBoxesFor(computeDialogLayout('tall', 0, true).content, 'powerup-upgrade', 0);
        expect(layout.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.box)).toEqual(boxes);
    });

    // `[T-Fix-01]` 真机同容器 `BlitLayerUI > Graphics` ⇒ 胶囊压在图标内部会被位图吞掉底框。
    it('四卡 LvX 暖金胶囊位于图标右缘外侧净空（零重叠）且不出卡内右界', () => {
        const r = rig({ powerupUpgradeEnabled: true });
        gotoPowerupTab(r.shell);
        const cmds = settledFrame(r.shell);
        const rects = rectsOf(cmds);
        const goldFill = String(WOOD_CONTROL_INK.goldAccent);
        const insetFill = String(WOOD_CONTROL_INK.walnutInset);
        const boxes = skinCardBoxesFor(computeDialogLayout('tall', 0, true).content, 'powerup-upgrade', 0);
        expect(boxes.length).toBe(4);
        const inCard = (c: RectCmd, card: { x: number; y: number; w: number; h: number }): boolean =>
            c.x >= card.x && c.y >= card.y && c.x + c.w <= card.x + card.w && c.y + c.h <= card.y + card.h;
        for (const card of boxes) {
            const icon = rects.find((c) => c.fill === insetFill && c.w === 64 && c.h === 64 && inCard(c, card));
            expect(icon, `icon rect of card@${card.x},${card.y}`).toBeDefined();
            const badge = rects.find((c) => c.fill === goldFill && c.w === 44 && c.h === 24 && inCard(c, card));
            expect(badge, `badge rect of card@${card.x},${card.y}`).toBeDefined();
            // 零重叠：胶囊左缘落图标右缘之外（留 8 净空），不再压在 64×64 图标内部
            expect(badge!.x - (icon!.x + icon!.w)).toBeCloseTo(8, 6);
            // 垂直居中于图标中线（改为右侧独立净空位）
            expect(badge!.y + badge!.h / 2).toBeCloseTo(icon!.y + icon!.h / 2, 6);
            // 不出卡内右界（与卡片描边保留 14 安全距）
            expect(card.x + card.w - (badge!.x + badge!.w)).toBeGreaterThanOrEqual(14);
        }
        // 四张卡各一条 Lv1 文本，与胶囊逐卡同源
        expect(textsOf(cmds).filter((t) => t === 'Lv1').length).toBe(4);
    });
});

// ─────────────────────────────────────────────────────────────── 场景 3：升级确认与交易

describe('WXG-T-1362 场景 3：upgrade-powerup 确认页与扣款交易', () => {
    it('点道具卡弹 3 钮双通道弹窗：取消/买1件/升Lv2 ids、文案与行距、零试用/零折券；取消零扣款回 skins', () => {
        const r = rig({ powerupUpgradeEnabled: true, seedMeta: { coins: 1200, stampDiscountTickets: 3 } });
        gotoPowerupTab(r.shell);
        const tap = pointFor(r.shell, 'skins', 'skin-tap', 0, 'buy', 'powerup-upgrade');
        expect(r.shell.tapMeta(tap.x, tap.y)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');
        const layout = metaLayout(
            'skin-confirm', WALL_ROWS, r.shell.menuAnchors, true, 'upgrade-powerup', 'powerup-upgrade', 0,
            undefined, false, undefined, 0, 16, 7, true,
        );
        const confirmIds = layout.buttons
            .filter((b) => b.id === 'skin-confirm-cancel' || b.id === 'skin-confirm-buy-powerup' || b.id === 'skin-confirm-ok' || b.id === 'skin-confirm-trial')
            .map((b) => b.id);
        expect(confirmIds).toEqual(['skin-confirm-cancel', 'skin-confirm-buy-powerup', 'skin-confirm-ok']);
        // 与 'buy' 档（3 钮含试用）热区不同源
        const buyLayout = metaLayout(
            'skin-confirm', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'powerup-upgrade', 0,
            undefined, false, undefined, 0, 16, 7, true,
        );
        expect(buyLayout.buttons.some((b) => b.id === 'skin-confirm-trial')).toBe(true);

        const cmds = settledFrame(r.shell);
        const texts = textsOf(cmds);
        expect(texts).toContain('工坊道具');
        expect(texts).toContain('熨贴片 Lv1 → Lv2');
        expect(texts).toContain('当前：6×6 密集窗');
        expect(texts).toContain('下阶：6×7 加权窗');
        expect(texts).toContain('库存 0/3（总 0/8）');
        expect(texts).toContain('当前余额 1200 豆');
        expect(texts).toContain('取消');
        expect(texts).toContain('买1件 150豆');
        expect(texts).toContain('升Lv2 400豆');
        expect(texts.some((t) => t.includes('试用'))).toBe(false);
        expect(texts.some((t) => t.includes('9 折'))).toBe(false);
        expect(texts.some((t) => t.includes('良工'))).toBe(false);
        // 五行正文 y 严格递减（设计系自上而下）且两两间距 ≥ 20
        const rowTexts = ['熨贴片 Lv1 → Lv2', '当前：6×6 密集窗', '下阶：6×7 加权窗', '库存 0/3（总 0/8）', '当前余额 1200 豆'];
        const ys = rowTexts.map((want) => (cmds as TextCmd[]).filter((c) => c.kind === 'text' && c.text === want)[0]!.y);
        for (let i = 1; i < ys.length; i += 1) {
            expect(ys[i - 1]! - ys[i]!).toBeGreaterThanOrEqual(20);
        }

        const cancel = pointFor(r.shell, 'skin-confirm', 'skin-confirm-cancel', undefined, 'upgrade-powerup', 'powerup-upgrade');
        expect(r.shell.tapMeta(cancel.x, cancel.y)).toBe(true);
        expect(r.shell.meta!.coins).toBe(1200);
        expect(r.shell.meta!.powerupLevel('windowRestore')).toBe(1);
        expect(r.shell.overlay).toBe('skins');
    });

    it('余额不足：ok 返 false 不关窗、零扣款零升级、精确差额 warning Toast', () => {
        const r = rig({ powerupUpgradeEnabled: true, seedMeta: { coins: 399 } });
        gotoPowerupTab(r.shell);
        const tap = pointFor(r.shell, 'skins', 'skin-tap', 0, 'buy', 'powerup-upgrade');
        expect(r.shell.tapMeta(tap.x, tap.y)).toBe(true);
        const ok = pointFor(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'upgrade-powerup', 'powerup-upgrade');
        expect(r.shell.tapMeta(ok.x, ok.y)).toBe(false);
        expect(r.shell.overlay).toBe('skin-confirm');
        expect(r.shell.meta!.coins).toBe(399);
        expect(r.shell.meta!.powerupLevel('windowRestore')).toBe(1);
        expect(r.shell.play.powerupLevels.windowRestore).toBe(1);
        expect(textsOf(frame(r.shell))).toContain('豆子不足，还差 1 豆');
    });

    it('成功链：Lv1→2 扣 400 回 skins + Toast；Lv2→3 扣 700；满阶点卡仍可弹双通道窗囤货', () => {
        const r = rig({ powerupUpgradeEnabled: true, seedMeta: { coins: 1100 } });
        gotoPowerupTab(r.shell);
        const tap = () => pointFor(r.shell, 'skins', 'skin-tap', 0, 'buy', 'powerup-upgrade');
        const ok = () => pointFor(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'upgrade-powerup', 'powerup-upgrade');
        expect(r.shell.tapMeta(tap().x, tap().y)).toBe(true);
        frame(r.shell);
        expect(r.shell.tapMeta(ok().x, ok().y)).toBe(true);
        expect(r.shell.meta!.coins).toBe(700);
        expect(r.shell.meta!.powerupLevel('windowRestore')).toBe(2);
        expect(r.shell.play.powerupLevels.windowRestore).toBe(2);
        expect(r.shell.overlay).toBe('skins');
        expect(textsOf(frame(r.shell))).toContain('已升至 Lv2');

        // Lv2 → Lv3：确认页读数换档（按型 700 豆）
        expect(r.shell.tapMeta(tap().x, tap().y)).toBe(true);
        const texts = textsOf(settledFrame(r.shell));
        expect(texts).toContain('熨贴片 Lv2 → Lv3');
        expect(texts).toContain('升Lv3 700豆');
        expect(texts).toContain('当前余额 700 豆');
        expect(r.shell.tapMeta(ok().x, ok().y)).toBe(true);
        expect(r.shell.meta!.coins).toBe(0);
        expect(r.shell.meta!.powerupLevel('windowRestore')).toBe(3);
        expect(r.shell.play.powerupLevels.windowRestore).toBe(3);
        expect(textsOf(frame(r.shell))).toContain('已升至 Lv3');

        // 满阶：点卡正常开窗（槽 2 已满阶禁用、槽 1 买1件仍可显示）
        frame(r.shell);
        expect(r.shell.tapMeta(tap().x, tap().y)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');
        const maxTexts = textsOf(settledFrame(r.shell));
        expect(maxTexts).toContain('已满阶');
        expect(maxTexts).toContain('已满阶，可继续囤货');
        expect(maxTexts).toContain('买1件 150豆');
    });
});

// ─────────────────────────────────────────────────────────────── 场景 4：layoutCacheKey

describe('WXG-T-1362 场景 4：layoutCacheKey 门维度与钳位', () => {
    const CONFIRM_MODES: SkinConfirmMode[] = ['buy', 'equip', 'buy-mat', 'buy-vfx', 'upgrade-powerup'];
    const SKINS_TABS: SkinsTabKind[] = ['bead-style', 'table-mat', 'vfx-tray', 'powerup-upgrade'];
    const PAGES = [0, 1, 2, 3, 62, 63];
    const SIGNIN: (SigninModalTab | undefined)[] = [undefined, 'calendar', 'daily-prep'];
    const GALLERY: (GalleryModalTab | undefined)[] = [undefined, 'wall', 'stamps'];
    const SWAPS: Array<[boolean, number]> = [[false, 0], [true, 0], [true, 1], [true, 2], [true, 3], [true, 4], [true, 5], [true, 6], [true, 7]];
    const STAMPS: Array<[number, number]> = [[0, 16], [1, 32], [15, 255], [2, 16]];

    it('LAYOUT_KEY_SPAN = 2×5×4×64×3×9×3×256×256 且 < MAX_SAFE_INTEGER', () => {
        expect(LAYOUT_KEY_SPAN).toBe(2 * 5 * 4 * 64 * 3 * 9 * 3 * 256 * 256);
        expect(LAYOUT_KEY_SPAN).toBe(13_589_544_960);
        expect(LAYOUT_KEY_SPAN).toBeLessThan(Number.MAX_SAFE_INTEGER);
    });

    it('全维枚举：键两两唯一、非负整数、< LAYOUT_KEY_SPAN', () => {
        const seen = new Set<number>();
        let n = 0;
        for (const gate of [false, true]) {
            for (const mode of CONFIRM_MODES) {
                for (const tab of SKINS_TABS) {
                    for (const page of PAGES) {
                        for (const signin of SIGNIN) {
                            for (const swap of SWAPS) {
                                for (const gallery of GALLERY) {
                                    for (const [sp, st] of STAMPS) {
                                        const k = layoutCacheKey(mode, tab, page, signin, swap[0], swap[1], gallery, sp, st, gate);
                                        expect(Number.isInteger(k)).toBe(true);
                                        expect(k).toBeGreaterThanOrEqual(0);
                                        expect(k).toBeLessThan(LAYOUT_KEY_SPAN);
                                        expect(seen.has(k), `dup key ${k}`).toBe(false);
                                        seen.add(k);
                                        n += 1;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        expect(n).toBe(2 * 5 * 4 * 6 * 3 * 9 * 3 * 4);
        expect(seen.size).toBe(n);
    });

    it('门开关 / mode / tab 各自独立成键；越界钳位 page 1000→63 / -5→0 / stamps 999→255', () => {
        const base = layoutCacheKey('buy', 'bead-style', 0, undefined, false, 0, undefined, 0, 16, false);
        expect(layoutCacheKey('buy', 'bead-style', 0, undefined, false, 0, undefined, 0, 16, true)).not.toBe(base);
        expect(layoutCacheKey('upgrade-powerup', 'bead-style', 0, undefined, false, 0, undefined, 0, 16, false)).not.toBe(base);
        expect(layoutCacheKey('buy', 'powerup-upgrade', 0, undefined, false, 0, undefined, 0, 16, false)).not.toBe(base);
        expect(layoutCacheKey('buy', 'bead-style', 1000, undefined, false, 0, undefined, 0, 16, false))
            .toBe(layoutCacheKey('buy', 'bead-style', 63, undefined, false, 0, undefined, 0, 16, false));
        expect(layoutCacheKey('buy', 'bead-style', -5, undefined, false, 0, undefined, 0, 16, false))
            .toBe(base);
        expect(layoutCacheKey('buy', 'bead-style', 0, undefined, false, 0, 'stamps', 999, 16, false))
            .toBe(layoutCacheKey('buy', 'bead-style', 0, undefined, false, 0, 'stamps', 255, 16, false));
    });

    it('metaLayout 同参命中缓存返回同引用；门开/关返回不同布局', () => {
        const args = ['skins', WALL_ROWS, undefined, true, 'buy', 'powerup-upgrade', 0,
            undefined, false, undefined, 0, 16, 7] as const;
        const off = metaLayout(args[0], args[1], args[2], args[3], args[4], args[5], args[6], args[7], args[8], args[9], args[10], args[11], args[12], false);
        const off2 = metaLayout(args[0], args[1], args[2], args[3], args[4], args[5], args[6], args[7], args[8], args[9], args[10], args[11], args[12], false);
        const on = metaLayout(args[0], args[1], args[2], args[3], args[4], args[5], args[6], args[7], args[8], args[9], args[10], args[11], args[12], true);
        expect(off2).toBe(off);
        expect(on).not.toBe(off);
        expect(on.buttons.some((b) => b.id === 'skins-tab-powerup')).toBe(true);
    });
});

// ─────────────────────────────────────────────────────────────── 场景 5：盘缘唯一优先级栈 × 毕业灵光光韵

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

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, false);
    return b.end().commands;
}

const GOLD = WOOD_CONTROL_INK.goldAccent;

/** 取两帧差集中 fill 命中给定 rgba 前缀的 rect 集。 */
function haloRects(cmds: readonly DrawCommand[], fills: string[]): RectCmd[] {
    return rectsOf(cmds).filter((c) => typeof c.fill === 'string' && fills.indexOf(c.fill) >= 0);
}

describe('WXG-T-1362 场景 5：毕业灵光盘框光韵（第 5 位栈）', () => {
    it('未毕业↔毕业差分恰 8 条 halo rect（内层 α + 外层 α×0.6 各 4 条）且几何同源', () => {
        const PE = 0.6; // sin(π/2)=1 ⇒ α = 0.16+0.06 = 0.22
        const alpha = 0.16 + 0.06 * Math.sin((PE * 1000 / AURA_RIM_PERIOD) * Math.PI * 2);
        const innerFill = withAlpha(GOLD, alpha);
        const outerFill = withAlpha(GOLD, alpha * 0.6);
        const off = renderSnap(makeSnap({ phaseElapsed: PE, flowAuraGraduated: false }));
        const on = renderSnap(makeSnap({ phaseElapsed: PE, flowAuraGraduated: true }));
        // 基线零 aura halo：未毕业侧不存在这两组 α 的 goldAccent rect
        expect(haloRects(off, [innerFill, outerFill]).length).toBe(0);
        const added = rectsOf(on).filter((c) => typeof c.fill === 'string' && (c.fill === innerFill || c.fill === outerFill));
        const before = new Set(rectsOf(off).map((c) => `${c.x},${c.y},${c.w},${c.h},${c.fill}`));
        const diff = added.filter((c) => !before.has(`${c.x},${c.y},${c.w},${c.h},${c.fill}`));
        expect(diff.length).toBe(8);
        // 几何单源（drawBoardHalo）：盘面 rect x0=100/x1=336/yB=464/yT=700，w=14；
        // 内层 outset=0 ⇒ 下条 y=450，左右条 y=464 h=236；外层 outset=16 ⇒ 再外扩到 x=70 / y=434
        const inner = diff.filter((c) => c.fill === innerFill);
        const outer = diff.filter((c) => c.fill === outerFill);
        expect(inner.length).toBe(4);
        expect(outer.length).toBe(4);
        const geom = (cs: RectCmd[]): string[] => cs
            .map((c) => `${c.x},${c.y},${c.w},${c.h}`)
            .sort();
        expect(geom(inner)).toEqual([
            '336,464,14,236', '86,450,264,14', '86,464,14,236', '86,700,264,14',
        ]);
        expect(geom(outer)).toEqual([
            '352,448,14,268', '70,434,296,14', '70,448,14,268', '70,716,296,14',
        ]);
    });

    it('α 呼吸 2400ms 周期 ∈ [0.10,0.22] 并触及两端；D1 静态 0.14', () => {
        const alphaAt = (pe: number): number => {
            const off = renderSnap(makeSnap({ phaseElapsed: pe, flowAuraGraduated: false }));
            const on = renderSnap(makeSnap({ phaseElapsed: pe, flowAuraGraduated: true }));
            const before = new Set(rectsOf(off).map((c) => `${c.x},${c.y},${c.w},${c.h},${c.fill}`));
            const added = rectsOf(on).filter((c) => c.kind === 'rect' && !before.has(`${c.x},${c.y},${c.w},${c.h},${c.fill}`));
            expect(added.length).toBe(8);
            const inner = added.filter((c) => c.y === 700 || (c.x === 100 && c.y !== 700 && c.w === 14));
            const target = inner.length > 0 ? inner[0]! : added[0]!;
            const m = /^rgba\(\d+,\d+,\d+,([\d.]+)\)$/.exec(String(target.fill));
            return Number(m![1]);
        };
        expect(Math.abs(alphaAt(0.6) - 0.22) < 1e-9).toBe(true);
        expect(Math.abs(alphaAt(1.8) - 0.1) < 1e-9).toBe(true);
        let lo = Infinity;
        let hi = -Infinity;
        for (let pe = 0; pe <= 2.4; pe += 0.1) {
            const a = alphaAt(Math.round(pe * 10) / 10);
            expect(a).toBeGreaterThanOrEqual(0.1 - 1e-9);
            expect(a).toBeLessThanOrEqual(0.22 + 1e-9);
            lo = Math.min(lo, a);
            hi = Math.max(hi, a);
        }
        expect(Math.abs(lo - 0.1) < 1e-9).toBe(true);
        expect(Math.abs(hi - 0.22) < 1e-9).toBe(true);
        // D1：reduceMotion ⇒ 静态 0.14（无呼吸）
        const rmOff = renderSnap(makeSnap({ reduceMotion: true, phaseElapsed: 0.6, flowAuraGraduated: false }));
        const rmOn = renderSnap(makeSnap({ reduceMotion: true, phaseElapsed: 0.6, flowAuraGraduated: true }));
        const rmAdded = haloRects(rmOn, [withAlpha(GOLD, 0.14), withAlpha(GOLD, 0.14 * 0.6)]);
        const beforeRm = new Set(rectsOf(rmOff).map((c) => `${c.x},${c.y},${c.w},${c.h},${c.fill}`));
        expect(rmAdded.filter((c) => !beforeRm.has(`${c.x},${c.y},${c.w},${c.h},${c.fill}`)).length).toBe(8);
        // 静态态与 phaseElapsed 无关（呼吸冻结）
        expect(sig(rmOn)).toBe(sig(renderSnap(makeSnap({ reduceMotion: true, phaseElapsed: 1.8, flowAuraGraduated: true }))));
    });

    it('M2/U1/Fever/Burst 任一命中 ⇒ 毕业与未毕业逐字节相等（单通道互斥）', () => {
        const legs: Array<[string, Partial<BeadsSnapshot>]> = [
            ['M2', { hourglassFreezeRemainingSec: 1.5 }],
            ['U1', { urgentVisual: true }],
            ['Fever', { flowComboTier: 4, flowComboWindowRatio: 0.6 }],
            ['Burst', { comboVfxKind: 'burst', comboVfxProgress: 0.5, comboVfxRow: 1, comboVfxCol: 1 }],
        ];
        for (const [name, patch] of legs) {
            const off = renderSnap(makeSnap({ ...patch, flowAuraGraduated: false }));
            const on = renderSnap(makeSnap({ ...patch, flowAuraGraduated: true }));
            expect(sig(on), name).toBe(sig(off));
        }
    });
});

// ─────────────────────────────────────────────────────────────── 场景 6：道具卡 Lv 角标

interface Seg { start: number; end: number }

function containerSegments(cmds: readonly DrawCommand[], id: string): Seg[] {
    const segs: Seg[] = [];
    let open = -1;
    for (let i = 0; i < cmds.length; i += 1) {
        const c = cmds[i]!;
        if (c.kind === 'container' && (c as ContainerCmd).id === id) open = i;
        else if (c.kind === 'containerEnd' && open >= 0) {
            segs.push({ start: open, end: i });
            open = -1;
        }
    }
    return segs;
}

describe('WXG-T-1362 场景 6：drawPowerupBand 的 Lv2/Lv3 左上角标', () => {
    it('lv>=2 才绘制：2×Lv2 + 1×Lv3 容器内 goldAccent 胶囊 + 文本坐标同源；Lv1 零绘制', () => {
        const snap = makeSnap({
            hourglassSlotEnabled: true,
            powerupBarVisible: true,
            powerupInventoryMode: true,
            powerupLevels: { windowRestore: 2, randomRestore: 3, trayRestore: 1, hourglass: 2 },
            powerupInventory: { windowRestore: 1, randomRestore: 2, trayRestore: 3, hourglass: 1 },
        });
        const cmds = renderSnap(snap);
        const texts = textsOf(cmds);
        expect(texts.filter((t) => t === 'Lv2').length).toBe(2);
        expect(texts.filter((t) => t === 'Lv3').length).toBe(1);
        expect(texts.some((t) => t === 'Lv1')).toBe(false);

        const goldFill = String(WOOD_CONTROL_INK.goldAccent);
        const badgeSegs = containerSegments(cmds, 'powerupBadge').filter((s) => rectsOf(cmds.slice(s.start, s.end))
            .some((c) => c.fill === goldFill));
        expect(badgeSegs.length).toBe(3);
        const rects4 = powerupCardRects(true);
        const lvBadgeW = 44;
        const expected = [
            { rect: rects4[0]!, label: 'Lv2' },
            { rect: rects4[1]!, label: 'Lv3' },
            { rect: rects4[3]!, label: 'Lv2' },
        ];
        for (let i = 0; i < expected.length; i += 1) {
            const { rect, label } = expected[i]!;
            const bx = rect.x + POWERUP_BADGE_INSET + 4;
            const by = rect.bottom + rect.h - POWERUP_BADGE_INSET - 4 - POWERUP_BADGE_SIZE;
            const seg = badgeSegs.find((s) => rectsOf(cmds.slice(s.start, s.end))
                .some((c) => c.fill === goldFill && c.x === bx))!;
            expect(seg, `badge seg for ${label}`).toBeDefined();
            const innerRects = rectsOf(cmds.slice(seg.start, seg.end)).filter((c) => c.fill === goldFill);
            expect(innerRects.length, label).toBe(1);
            expect(innerRects[0]!.x).toBe(bx);
            expect(innerRects[0]!.y).toBe(by);
            expect(innerRects[0]!.w).toBe(lvBadgeW);
            expect(innerRects[0]!.h).toBe(POWERUP_BADGE_SIZE);
            const txt = (cmds.slice(seg.start, seg.end) as TextCmd[])
                .find((c) => c.kind === 'text' && c.text === label);
            expect(txt, `Lv text in badge seg ${i}`).toBeDefined();
            expect(txt!.x).toBe(bx + lvBadgeW / 2);
            expect(txt!.y).toBe(by + POWERUP_BADGE_SIZE / 2);
        }
        // trayRestore（slot 2，Lv1）槽位无 goldAccent 角标
        const trayRect = rects4[2]!;
        const inTray = badgeSegs.some((s) => rectsOf(cmds.slice(s.start, s.end))
            .some((c) => c.fill === goldFill && c.x >= trayRect.x && c.x < trayRect.x + trayRect.w));
        expect(inTray).toBe(false);
    });

    it('默认全 Lv1：零 Lv 文本、零 goldAccent 胶囊角标', () => {
        const snap = makeSnap({
            hourglassSlotEnabled: true,
            powerupBarVisible: true,
            powerupInventoryMode: true,
            powerupInventory: { windowRestore: 1, randomRestore: 1, trayRestore: 1, hourglass: 1 },
        });
        const cmds = renderSnap(snap);
        expect(textsOf(cmds).some((t) => t.startsWith('Lv'))).toBe(false);
        const goldFill = String(WOOD_CONTROL_INK.goldAccent);
        const badgeSegs = containerSegments(cmds, 'powerupBadge').filter((s) => rectsOf(cmds.slice(s.start, s.end))
            .some((c) => c.fill === goldFill));
        expect(badgeSegs.length).toBe(0);
    });
});

// ─────────────────────────────────────────────────────────────── 场景 7：灵光总装（openingTag / 结算 / 云合并 / 非 normal）

function gameRig(): BeadsGame {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const services: GameServices = {
        events: new EventBus<EventMap>(),
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage: platform.createStorage(),
        rng: createRng('wxg-t-1362-game'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const game = new BeadsGame({
        levels: [simpleTestLevel()],
        noBootAssembly: true,
        armClockOnStart: true,
        hourglassSlotEnabled: true,
    });
    game.init(services);
    return game;
}

describe('WXG-T-1362 场景 7a：开局小标两档文案', () => {
    it('normal + 灵光激活：未毕业「手感升阶」/ 毕业「赏豆加持」；未激活零灵光小标', () => {
        const g = gameRig();
        g.setPowerupLevels({ windowRestore: 2 });
        g.setFlowAuraActive(true);
        expect(g.flowAuraActive).toBe(true);
        g.applyApprenticeFlowModifiers(3, false);
        g.goToLevel(0);
        expect(g.mode).toBe('normal');
        expect(g.snapshot.flowComboTier).toBeGreaterThanOrEqual(0); // 快照可读（基线探针）
        expect(g.snapshot.openingTagText).toBe('灵光心流 · 手感升阶');
        g.setApprenticeRank(4);
        g.goToLevel(0);
        expect(g.snapshot.openingTagText).toBe('灵光心流 · 赏豆加持');
        // 未激活 ⇒ 回落学徒档文案（非灵光）
        g.setFlowAuraActive(false);
        g.goToLevel(0);
        expect(g.snapshot.openingTagText.includes('灵光')).toBe(false);
    });
});

describe('WXG-T-1362 场景 7b：门开壳层充能/武装/毕业赏豆', () => {
    it('两次达标通关充能→ armedNow Toast；毕业第三次消耗 +10 豆', () => {
        expect(FLOW_AURA_CHARGE_REQUIRED).toBe(2);
        expect(FLOW_AURA_GRADUATED_COINS).toBe(10);
        expect(FLOW_AURA_DAILY_COIN_CAP).toBe(30);
        const r = rig({ powerupUpgradeEnabled: true });
        const m = r.shell.meta!;
        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        expect(m.flowAuraState.charge).toBe(1);
        expect(m.flowAuraState.armed).toBe(false);
        expect(textsOf(frame(r.shell)).some((t) => t.includes('灵光'))).toBe(false);

        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        expect(m.flowAuraState.armed).toBe(true);
        expect(m.flowAuraState.charge).toBe(0);
        expect(r.shell.play.flowAuraActive).toBe(true);
        expect(textsOf(frame(r.shell))).toContain('灵光充能满 · 下局生效');

        // 毕业：第三次过关 = 消耗 + 赏豆 10（印章腿可能另发豆 ⇒ delta 断言）
        r.shell.play.setApprenticeRank(4);
        const coinsBefore = m.coins;
        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        expect(m.coins - coinsBefore).toBe(FLOW_AURA_GRADUATED_COINS);
        expect(m.flowAuraState.armed).toBe(false);
        expect(m.flowAuraState.coinDate).toBe(m.todayDateKey);
        expect(m.flowAuraState.coinsToday).toBe(FLOW_AURA_GRADUATED_COINS);
        expect(r.shell.play.flowAuraActive).toBe(false);
        expect(textsOf(frame(r.shell))).toContain('灵光心流 +10 豆');
    });
});

describe('WXG-T-1362 场景 7c：云合并刷新 play', () => {
    it('远端 meta（levels 2/3 + armed）合并后 setPowerupLevels/setFlowAuraActive 即刻生效', async () => {
        const remoteMeta = {
            ...defaultBeadsMeta(),
            coins: 500,
            powerupLevels: { windowRestore: 2, randomRestore: 3, trayRestore: 1, hourglass: 1 },
            flowAuraArmed: true,
        };
        const cloud = {
            isAvailable: () => true,
            ensureSession: async () => ({ uid: 'u-t1362', channel: 'node', serverTimeMs: NOW, isGuest: false }),
            loadDoc: async (collection: string, key: string) => (collection === 'player_meta' && key === 'beads_meta'
                ? { data: JSON.parse(JSON.stringify(remoteMeta)), updatedAt: NOW + 1000, revision: 'r1' }
                : null),
            saveDoc: async () => true,
        };
        const r = rig({ powerupUpgradeEnabled: true, cloud });
        // 把门开冷启注入后的 play 态拨回默认，验证刷新确实由 onMetaApplied 驱动
        r.shell.play.setPowerupLevels({});
        r.shell.play.setFlowAuraActive(false);
        await vi.waitFor(() => {
            expect(r.shell.play.powerupLevels.windowRestore).toBe(2);
            expect(r.shell.play.powerupLevels.randomRestore).toBe(3);
            expect(r.shell.play.flowAuraActive).toBe(true);
        }, { timeout: 2000, interval: 10 });
        expect(r.shell.meta!.powerupLevel('windowRestore')).toBe(2);
        expect(r.shell.meta!.flowAuraState.armed).toBe(true);
    });
});

describe('WXG-T-1362 场景 7d：非 normal 零结算', () => {
    it('daily/sprint 过关：flowAura 字段原样、零「灵光」Toast；纯函数非 normal 原样返回', () => {
        const r = rig({ powerupUpgradeEnabled: true });
        const m = r.shell.meta!;
        r.shell.play.startDailyLevel(0, '2026-12-22');
        const before = JSON.stringify(m.flowAuraState);
        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        const cmds = frame(r.shell);
        expect(JSON.stringify(m.flowAuraState)).toBe(before);
        expect(r.shell.play.flowAuraActive).toBe(false);
        expect(textsOf(cmds).some((t) => t.includes('灵光'))).toBe(false);

        r.shell.play.startSprint();
        emit(r.shell, 'level:cleared', { firstClear: false, maxComboTier: 2 });
        expect(JSON.stringify(m.flowAuraState)).toBe(before);

        const s = defaultFlowAuraState();
        const out = settleFlowAuraOnClear(s, {
            mode: 'daily', maxComboTier: 4, wasAuraActive: false, isGraduated: false, today: m.todayDateKey,
        });
        expect(out.state).toEqual(defaultFlowAuraState());
        expect(out.bonusCoins).toBe(0);
        expect(out.armedNow).toBe(false);
    });
});



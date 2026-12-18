/**
 * `[WXG-T-1331]` Beads Phase 3 装扮馆双页签（珠面 / 台面垫）× 2×2 分页 + 台面垫买断/穿戴接线验收
 * （spec `beads-phase3-skins-dual-tab-ui §6`）。
 *
 * 覆盖：
 * - 正常：默认珠面第 0 页无分页器；切台面垫第 1 页 4 张 / 第 2 页 3 张；点 `gingham-linen`
 *   弹 2 钮 `'buy-mat'` 确认（零试用钮/零试用提示行/零试用曝光）；确认精确扣 600 豆并穿戴；
 * - 边界：页码恒钳 `[0, totalPages - 1]`；第 2 页无第 4 槽幽灵热区；`'buy-mat'` 无试用中槽
 *   幽灵热区；重开装扮馆复位 `'bead-style'` 第 0 页；
 * - 异常：余额差 1 豆确认返 `false`、零扣款/零写档、弹窗保留且取消可点；当前已穿戴台面垫
 *   零弹窗返 `true`；已拥有未穿戴走 `'equip'` 二钮确认；
 * - 契约：§3.2 几何坐标、零裸 hex（源码逻辑段 + 渲染色取皮肤令牌）、K-186 补间缩放同轴换算。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
    type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import type { SkinConfirmMode, SkinsTabKind } from '../src/view/meta-types.js';
import {
    DESIGN_H,
    DESIGN_W,
    SKIN_PRICES_COINS,
    SKINS_CARD_H,
    TOUCH_MIN,
    WALL_ROWS,
    beadStyleLabel,
} from '../src/config/tuning.js';
import { DEFAULT_SKIN_ID, registeredSkins } from '../src/config/skins/registry.js';
import { DEFAULT_BEAD_STYLE_ID } from '../src/config/bead-styles/registry.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { drawWoodDualTabs, drawWoodPager } from '../src/view/wood-controls.js';
import { drawTableMatCard } from '../src/view/skins-content.js';
import {
    SKINS_PAGE_SIZE,
    skinCardBoxesFor,
    skinsPagerBoxes,
    skinsTabBoxes,
    skinsTotalPages,
} from '../src/view/skins-geometry.js';
import { computeDialogLayout, dialogFrameGeometry, sampleDialogMotion } from '../src/view/dialog-template.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../src/view/modal-frame.js';

const NOW = 1796524800000;
const SAVE_KEY = 'test.skins-dual-tab.save';
const META_KEY = 'test.skins-dual-tab.meta';

interface Rig {
    readonly shell: BeadsShell;
    readonly storage: Storage;
    readonly iaa: { type: string; payload: unknown }[];
}

function rig(opts: {
    seedMeta?: Partial<ReturnType<typeof defaultBeadsMeta>>;
    saveSkinId?: string;
} = {}): Rig {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = platform.createStorage();
    const events = new EventBus<EventMap>();
    const input = new InputManager();
    const services: GameServices = {
        events,
        input,
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('skins-dual-tab-test'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const save = defaultBeadsSave();
    const saveDoc = opts.saveSkinId === undefined
        ? save
        : { ...save, settings: { ...save.settings, skinId: opts.saveSkinId } };
    storage.set(SAVE_KEY, JSON.stringify(saveDoc));
    storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), ...(opts.seedMeta ?? {}) }));

    const iaa: { type: string; payload: unknown }[] = [];
    (events as unknown as { on: (t: string, cb: (p: unknown) => void) => void }).on(
        'iaa:offer',
        (payload) => iaa.push({ type: 'iaa:offer', payload }),
    );
    const shell = createBeadsShell({
        clock: () => NOW,
        metaKey: META_KEY,
        play: { saveKey: SAVE_KEY },
        initialScreen: 'menu',
    });
    shell.init(services);
    return { shell, storage, iaa };
}

function centerOfBox(box: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

function pointFor(
    shell: BeadsShell,
    overlay: MetaOverlay,
    id: MetaAction,
    slot?: number,
    mode: SkinConfirmMode = 'buy',
    tab: SkinsTabKind = 'bead-style',
    page = 0,
): { x: number; y: number } {
    const found = metaLayout(overlay, WALL_ROWS, shell.menuAnchors, true, mode, tab, page).buttons.find(
        (btn) => btn.id === id && (slot === undefined || btn.slot === slot),
    );
    if (!found) throw new Error(`button not found: ${overlay}/${id}/${slot ?? ''}`);
    return centerOfBox(found.box);
}

function frame(shell: BeadsShell): readonly DrawCommand[] {
    shell.update(0.25);
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    shell.buildRenderModel(b);
    return b.end().commands;
}

/** 推进至 Q 弹稳态（scale = 1）后取指令流（几何/文案断言须在恒等帧）。 */
function settledFrame(shell: BeadsShell, maxRounds = 12): readonly DrawCommand[] {
    const signature = (cs: readonly DrawCommand[]) => cs.map((c) => {
        if (c.kind === 'rect' || c.kind === 'blit') return `${c.x},${c.y},${c.w},${c.h}`;
        if (c.kind === 'text' || c.kind === 'circle') return `${c.x},${c.y}`;
        return '';
    }).join('|');
    let prev: string | null = null;
    let cmds: readonly DrawCommand[] = [];
    for (let i = 0; i < maxRounds; i += 1) {
        cmds = frame(shell);
        const sig = signature(cmds);
        if (prev !== null && sig === prev) break;
        prev = sig;
    }
    return cmds;
}

const textsOf = (cmds: readonly DrawCommand[]): string[] => cmds
    .filter((c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text')
    .map((c) => c.text);

type RectCmd = Extract<DrawCommand, { kind: 'rect' }>;
const rectsOf = (cmds: readonly DrawCommand[]): RectCmd[] => cmds
    .filter((c): c is RectCmd => c.kind === 'rect');

function openSkins(shell: BeadsShell): void {
    const entry = pointFor(shell, 'none', 'open-skins');
    expect(shell.tapMeta(entry.x, entry.y), 'open-skins').toBe(true);
    expect(shell.overlay).toBe('skins');
    shell.update(0.25);
}

function tapButton(
    shell: BeadsShell,
    overlay: MetaOverlay,
    id: MetaAction,
    slot?: number,
    mode: SkinConfirmMode = 'buy',
    tab: SkinsTabKind = 'bead-style',
    page = 0,
): boolean {
    const p = pointFor(shell, overlay, id, slot, mode, tab, page);
    return shell.tapMeta(p.x, p.y);
}

// ────────────────────────────────────────────── 契约 · §3.2 几何

describe('WXG-T-1331 §3.2 装扮馆双页签 / 2×2 分页几何', () => {
    it('页签 / 卡区 / 分页器坐标与 page 数符合冻结规格', () => {
        const content = computeDialogLayout('tall', 0, true).content;
        expect(content.w).toBe(509);
        expect(content.h).toBe(794);
        expect(content.y + content.h).toBe(993);

        expect(SKINS_PAGE_SIZE).toBe(4);
        // `[WXG-T-1335 §3.3]` 匠艺珠面注册后 8 款 ⇒ 珠面 4/页 × 2 页。
        expect(skinsTotalPages('bead-style')).toBe(2);
        expect(skinsTotalPages('table-mat')).toBe(2);

        const tabs = skinsTabBoxes(content);
        expect(tabs[0].w).toBeCloseTo((509 - 12) / 2, 9);
        expect(tabs[1].w).toBeCloseTo((509 - 12) / 2, 9);
        expect(tabs[0].x).toBe(content.x);
        expect(tabs[1].x).toBeCloseTo(tabs[0].x + tabs[0].w + 12, 9);
        expect(tabs[0].y).toBe(content.y + content.h - 8 - 56);
        expect(tabs[0].h).toBe(56);
        expect(tabs[1].y).toBe(tabs[0].y);

        const beadCards = skinCardBoxesFor(content, 'bead-style', 0);
        expect(beadCards).toHaveLength(4);
        expect(beadCards[0]!.w).toBeCloseTo((509 - 20) / 2, 9);
        expect(beadCards[0]!.h).toBe(SKINS_CARD_H);
        expect(beadCards[0]!.y).toBe(665);
        expect(beadCards[0]!.y + beadCards[0]!.h).toBe(905);
        expect(beadCards[1]!.x).toBeCloseTo(beadCards[0]!.x + beadCards[0]!.w + 20, 9);
        expect(beadCards[1]!.y).toBe(beadCards[0]!.y);
        expect(beadCards[2]!.y).toBe(405);
        expect(beadCards[3]!.y).toBe(405);

        const matPage0 = skinCardBoxesFor(content, 'table-mat', 0);
        expect(matPage0).toHaveLength(4);
        const matPage1 = skinCardBoxesFor(content, 'table-mat', 1);
        expect(matPage1).toHaveLength(3);
        expect(matPage1[2]!.y).toBe(405);

        const pager = skinsPagerBoxes(content);
        expect(pager.prev.w).toBe(TOUCH_MIN);
        expect(pager.prev.h).toBe(TOUCH_MIN);
        expect(pager.next.w).toBe(TOUCH_MIN);
        expect(pager.next.h).toBe(TOUCH_MIN);
        expect(pager.prev.y).toBe(content.y + 82);
        expect(pager.next.y).toBe(pager.prev.y);
        const cx = content.x + content.w / 2;
        expect(pager.labelCx).toBe(cx);
        expect(pager.labelCy).toBe(pager.prev.y + TOUCH_MIN / 2);
        expect(pager.prev.x).toBeLessThan(pager.next.x);
        expect(pager.prev.x + pager.prev.w).toBeLessThan(cx);
        expect(cx).toBeLessThan(pager.next.x);
        expect(pager.labelCx - (pager.prev.x + pager.prev.w)).toBeCloseTo(pager.next.x - pager.labelCx, 9);
        // 分页器底缘距 content 底 82（pagerY = content.y + 82），不越 content 盒。
        expect(pager.prev.y).toBeGreaterThan(content.y);
    });
});

// ────────────────────────────────────────────── Scenario 1 · 正常主路径

describe('WXG-T-1331 Scenario 1 —— 双页签切换、分页与台面垫买断穿戴', () => {
    it('默认珠面 2 页（[WXG-T-1335] 8 款）→ 台面垫 2 页 → 买断 gingham-linen 精确扣 600 豆并穿戴', () => {
        const price = SKIN_PRICES_COINS['gingham-linen']!;
        expect(price).toBe(600);
        const ginghamIndex = registeredSkins().findIndex((s) => s.id === 'gingham-linen');
        expect(ginghamIndex).toBe(6);

        const r = rig({ seedMeta: { coins: 1000 } });
        openSkins(r.shell);

        // 默认 = 'bead-style' 第 0 页：4 张卡；`[WXG-T-1335]` 8 款后共 2 页 ⇒ 分页器与页码在册。
        const beadLayout = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors);
        const beadCards = beadLayout.buttons.filter((b) => b.id === 'skin-tap');
        expect(beadCards).toHaveLength(4);
        expect(beadCards.map((b) => b.slot)).toEqual([0, 1, 2, 3]);
        expect(beadLayout.buttons.some((b) => b.id === 'skins-page-prev' || b.id === 'skins-page-next')).toBe(true);
        const beadTexts = textsOf(settledFrame(r.shell));
        expect(beadTexts).toContain('珠面');
        expect(beadTexts).toContain('台面垫');
        expect(beadTexts).toContain('1/2');
        expect(beadTexts).not.toContain('2/2');
        expect(beadTexts).not.toContain('1/1');

        // 切至台面垫：第 0 页 4 张卡（全局 slot 0..3）、双页签下方出现分页器。
        expect(tapButton(r.shell, 'skins', 'skins-tab-mat')).toBe(true);
        const mat0 = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'table-mat', 0);
        const mat0Cards = mat0.buttons.filter((b) => b.id === 'skin-tap');
        expect(mat0Cards.map((b) => b.slot)).toEqual([0, 1, 2, 3]);
        expect(mat0.buttons.some((b) => b.id === 'skins-page-prev')).toBe(true);
        expect(mat0.buttons.some((b) => b.id === 'skins-page-next')).toBe(true);
        const mat0Frame = settledFrame(r.shell);
        const mat0Texts = textsOf(mat0Frame);
        expect(mat0Texts).toContain('1/2');
        expect(mat0Texts).toContain(registeredSkins()[0]!.label);
        expect(mat0Texts).toContain(registeredSkins()[3]!.label);
        expect(mat0Texts).not.toContain(registeredSkins()[4]!.label);
        // 台面垫色板卡色值取皮肤令牌（非裸 hex）：底 / 框 / 槽 / 槽框。
        const mat0Rects = rectsOf(mat0Frame);
        for (let i = 0; i < 4; i += 1) {
            const tokens = registeredSkins()[i]!.tokens;
            expect(mat0Rects.some((c) => c.fill === tokens.background && c.stroke === tokens.panelBorder)).toBe(true);
            expect(mat0Rects.some((c) => c.fill === tokens.slot && c.stroke === tokens.slotBorder)).toBe(true);
        }

        // 翻至第 2 页：3 张卡（全局 slot 4..6），无第 4 槽位。
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'table-mat', 0)).toBe(true);
        const mat1 = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'table-mat', 1);
        const mat1Cards = mat1.buttons.filter((b) => b.id === 'skin-tap');
        expect(mat1Cards.map((b) => b.slot)).toEqual([4, 5, 6]);
        const mat1Texts = textsOf(settledFrame(r.shell));
        expect(mat1Texts).toContain('2/2');
        expect(mat1Texts).toContain('格纹棉麻浅垫');

        // 点 gingham-linen（slot 6）→ 2 钮 'buy-mat' 确认框（无试用钮 / 零试用提示行 / 零试用曝光）。
        expect(tapButton(r.shell, 'skins', 'skin-tap', 6, 'buy', 'table-mat', 1)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');
        expect(r.iaa.some((e) => (e.payload as { placement?: string }).placement === 'material-trial')).toBe(false);
        const confirmLayout = metaLayout('skin-confirm', WALL_ROWS, r.shell.menuAnchors, true, 'buy-mat');
        expect(confirmLayout.buttons.map((b) => b.id)).toEqual(['skin-confirm-cancel', 'skin-confirm-ok']);
        expect(confirmLayout.buttons.some((b) => b.id === 'skin-confirm-trial')).toBe(false);
        const confirmTexts = textsOf(settledFrame(r.shell));
        expect(confirmTexts).toContain('确认解锁');
        expect(confirmTexts).toContain('格纹棉麻浅垫');
        expect(confirmTexts).toContain(`确定消耗 ${price} 豆子解锁该台面垫吗？`);
        expect(confirmTexts).toContain('确认购买');
        expect(confirmTexts).not.toContain('试用1局');
        expect(confirmTexts.some((t) => t.includes('免费试用'))).toBe(false);
        // 确认框放大托盘同样取目标皮肤令牌。
        const ginghamTokens = registeredSkins()[ginghamIndex]!.tokens;
        const confirmRects = rectsOf(settledFrame(r.shell));
        expect(confirmRects.some((c) => c.fill === ginghamTokens.background && c.stroke === ginghamTokens.panelBorder)).toBe(true);

        // 确认购买：精确扣 600 豆、落档拥有、穿戴并回落到 skins 叠层；
        // `[WXG-T-1335 §3.6]` 拥有台面垫达 2 款 ⇒ first_mat 印章同步解锁 +20 豆。
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-mat')).toBe(true);
        expect(r.shell.meta!.coins).toBe(1000 - price + 20);
        expect(r.shell.meta!.ownsSkin('gingham-linen')).toBe(true);
        expect(r.shell.play.skinId).toBe('gingham-linen');
        expect(r.shell.overlay).toBe('skins');
        r.shell.dispose();
    });
});

// ────────────────────────────────────────────── Scenario 2 · 边界 / 空状态 / 越界输入

describe('WXG-T-1331 Scenario 2 —— 页码钳位、零幽灵热区与重开复位', () => {
    it('首页点 prev / 末页点 next 恒钳 [0, totalPages - 1]；重开装扮馆复位珠面第 0 页', () => {
        const r = rig({ seedMeta: { coins: 0 } });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-mat')).toBe(true);

        // 首页 prev：仍停第 0 页（1/2、slot 0..3）。
        expect(tapButton(r.shell, 'skins', 'skins-page-prev', undefined, 'buy', 'table-mat', 0)).toBe(true);
        expect(textsOf(settledFrame(r.shell))).toContain('1/2');
        expect(
            metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'table-mat', 0)
                .buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot),
        ).toEqual([0, 1, 2, 3]);

        // next 一次到末页（2/2、slot 4..6）；末页再 next 仍停末页。
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'table-mat', 0)).toBe(true);
        expect(textsOf(settledFrame(r.shell))).toContain('2/2');
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'table-mat', 1)).toBe(true);
        expect(textsOf(settledFrame(r.shell))).toContain('2/2');
        const mat1 = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'table-mat', 1);
        expect(mat1.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot)).toEqual([4, 5, 6]);

        // 末页 prev 回首页。
        expect(tapButton(r.shell, 'skins', 'skins-page-prev', undefined, 'buy', 'table-mat', 1)).toBe(true);
        expect(textsOf(settledFrame(r.shell))).toContain('1/2');

        // 翻到末页后关闭再重开：复位 'bead-style' 第 0 页（`[WXG-T-1335]` 8 款 ⇒ 分页器回 1/2、无台面垫卡名）。
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'table-mat', 0)).toBe(true);
        expect(textsOf(settledFrame(r.shell))).toContain('2/2');
        expect(tapButton(r.shell, 'skins', 'close-skins', undefined, 'buy', 'table-mat', 1)).toBe(true);
        expect(r.shell.overlay).toBe('none');
        openSkins(r.shell);
        const reopened = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors);
        expect(reopened.buttons.filter((b) => b.id === 'skin-tap').map((b) => b.slot)).toEqual([0, 1, 2, 3]);
        expect(reopened.buttons.some((b) => b.id === 'skins-page-prev' || b.id === 'skins-page-next')).toBe(true);
        const reopenedTexts = textsOf(settledFrame(r.shell));
        expect(reopenedTexts).toContain('1/2');
        expect(reopenedTexts).not.toContain('2/2');
        expect(reopenedTexts).not.toContain('1/1');
        expect(reopenedTexts).toContain(beadStyleLabel(DEFAULT_BEAD_STYLE_ID));
        expect(reopenedTexts).not.toContain('浅樱亚麻');
        r.shell.dispose();
    });

    it('第 2 页仅 3 个 skin-tap 热区（无第 4 槽幽灵）；buy-mat 仅 2 钮热区（无试用中槽幽灵）', () => {
        const r = rig({ seedMeta: { coins: 0 } });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-mat')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'table-mat', 0)).toBe(true);

        const page0Cards = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'table-mat', 0)
            .buttons.filter((b) => b.id === 'skin-tap');
        const page1 = metaLayout('skins', WALL_ROWS, r.shell.menuAnchors, true, 'buy', 'table-mat', 1);
        const page1Cards = page1.buttons.filter((b) => b.id === 'skin-tap');
        expect(page1Cards).toHaveLength(3);
        expect(page1.buttons.some((b) => b.id === 'skin-tap' && b.slot === 7)).toBe(false);

        // 第 2 页第 4 槽（= 第 0 页第 4 张卡坐标）无热区：点之零命中、零状态变化。
        const ghost = centerOfBox(page0Cards[3]!.box);
        expect(r.shell.tapMeta(ghost.x, ghost.y)).toBe(false);
        expect(r.shell.overlay).toBe('skins');

        // 点第 2 页首卡（slot 4 = walnut-light）→ buy-mat 二钮确认框。
        const c4 = centerOfBox(page1Cards[0]!.box);
        expect(r.shell.tapMeta(c4.x, c4.y)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');
        const confirmBuyMat = metaLayout('skin-confirm', WALL_ROWS, r.shell.menuAnchors, true, 'buy-mat');
        expect(confirmBuyMat.buttons).toHaveLength(2);
        expect(confirmBuyMat.buttons.map((b) => b.id)).toEqual(['skin-confirm-cancel', 'skin-confirm-ok']);

        // 原珠面 buy 三钮布局的「试用中槽」中心坐标在 buy-mat 下落在两钮之间 ⇒ 无幽灵命中。
        const trialSlot = computeDialogLayout('medium', 3, false).buttons[1]!.hit;
        const trialPt = centerOfBox(trialSlot);
        expect(r.shell.tapMeta(trialPt.x, trialPt.y)).toBe(false);
        expect(r.shell.overlay).toBe('skin-confirm');
        expect(r.shell.meta!.coins).toBe(0);
        expect(r.shell.meta!.ownsSkin(registeredSkins()[4]!.id)).toBe(false);
        r.shell.dispose();
    });
});

// ────────────────────────────────────────────── Scenario 3 · 异常 / 不兼容状态

describe('WXG-T-1331 Scenario 3 —— 余额不足、已穿戴零弹窗与 equip 二钮确认', () => {
    it('余额差 1 豆：确认返 false、零扣款/零写档、弹窗保留且取消可点', () => {
        const price = SKIN_PRICES_COINS['gingham-linen']!;
        const r = rig({ seedMeta: { coins: price - 1 } });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-mat')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'table-mat', 0)).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 6, 'buy', 'table-mat', 1)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');

        const metaBefore = r.storage.get(META_KEY);
        const saveBefore = r.storage.get(SAVE_KEY);
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'buy-mat')).toBe(false);
        expect(r.shell.meta!.coins).toBe(price - 1);
        expect(r.shell.meta!.ownsSkin('gingham-linen')).toBe(false);
        expect(r.shell.play.skinId).toBe(DEFAULT_SKIN_ID);
        expect(r.shell.overlay).toBe('skin-confirm');
        expect(r.storage.get(META_KEY)).toBe(metaBefore);
        expect(r.storage.get(SAVE_KEY)).toBe(saveBefore);
        // 保持弹窗：确认框仍在且可取消。
        const keptTexts = textsOf(settledFrame(r.shell));
        expect(keptTexts).toContain('确认解锁');
        expect(keptTexts).toContain('确认购买');
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-cancel', undefined, 'buy-mat')).toBe(true);
        expect(r.shell.overlay).toBe('skins');
        expect(r.shell.play.skinId).toBe(DEFAULT_SKIN_ID);
        r.shell.dispose();
    });

    it('点当前已穿戴台面垫卡：返 true、零弹窗、零写档', () => {
        const r = rig({
            saveSkinId: 'gingham-linen',
            seedMeta: { coins: 0, ownedSkinIds: [DEFAULT_SKIN_ID, 'gingham-linen'] },
        });
        expect(r.shell.play.skinId).toBe('gingham-linen');
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-mat')).toBe(true);
        expect(tapButton(r.shell, 'skins', 'skins-page-next', undefined, 'buy', 'table-mat', 0)).toBe(true);
        const saveBefore = r.storage.get(SAVE_KEY);
        const metaBefore = r.storage.get(META_KEY);
        expect(tapButton(r.shell, 'skins', 'skin-tap', 6, 'buy', 'table-mat', 1)).toBe(true);
        expect(r.shell.overlay).toBe('skins');
        expect(r.shell.play.skinId).toBe('gingham-linen');
        expect(r.storage.get(SAVE_KEY)).toBe(saveBefore);
        expect(r.storage.get(META_KEY)).toBe(metaBefore);
        expect(textsOf(settledFrame(r.shell))).toContain('穿戴中');
        expect(r.iaa).toHaveLength(0);
        r.shell.dispose();
    });

    it('已拥有未穿戴台面垫：弹 equip 二钮确认（无试用钮），确认穿戴且零扣款', () => {
        const r = rig({
            seedMeta: { coins: 0, ownedSkinIds: [DEFAULT_SKIN_ID, 'sakura-linen'] },
        });
        openSkins(r.shell);
        expect(tapButton(r.shell, 'skins', 'skins-tab-mat')).toBe(true);
        // 第 0 页 slot 2 = sakura-linen（已拥有未穿戴）。
        expect(tapButton(r.shell, 'skins', 'skin-tap', 2, 'buy', 'table-mat', 0)).toBe(true);
        expect(r.shell.overlay).toBe('skin-confirm');
        const equipLayout = metaLayout('skin-confirm', WALL_ROWS, r.shell.menuAnchors, true, 'equip');
        expect(equipLayout.buttons.map((b) => b.id)).toEqual(['skin-confirm-cancel', 'skin-confirm-ok']);
        const texts = textsOf(settledFrame(r.shell));
        expect(texts).toContain('确认穿戴');
        expect(texts).toContain('浅樱亚麻');
        expect(texts).toContain('确定切换穿戴该台面垫吗？');
        expect(texts).not.toContain('试用1局');
        expect(r.iaa).toHaveLength(0);
        expect(tapButton(r.shell, 'skin-confirm', 'skin-confirm-ok', undefined, 'equip')).toBe(true);
        expect(r.shell.play.skinId).toBe('sakura-linen');
        // 零扣款；`[WXG-T-1335 §3.6]` 购买/穿戴成功腿印章评估 ⇒ 拥有 2 款台面垫解锁 first_mat +20 豆（非扣款）。
        expect(r.shell.meta!.coins).toBe(20);
        expect(r.shell.overlay).toBe('skins');
        r.shell.dispose();
    });
});

// ────────────────────────────────────────────── 色值 / K-186 缩放

function drawCommands(draw: (builder: RenderModelBuilder) => void): readonly DrawCommand[] {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    draw(b);
    return b.end().commands;
}

function expectK186(idle: readonly DrawCommand[], anim: readonly DrawCommand[], geo: ModalFrameGeometry, label: string): void {
    expect(anim.length, label).toBe(idle.length);
    // 容差覆盖共用按钮内部固定小偏移（与既有弹窗 K-186 判例同口径，放宽到 32×|1−s|）。
    const tol = 32 * Math.abs(1 - geo.scale) + 1e-9;
    const near = (got: number, want: number, name: string) => {
        expect(Math.abs(got - want), name).toBeLessThanOrEqual(tol);
    };
    for (let i = 0; i < idle.length; i += 1) {
        const a = anim[i]!;
        const b = idle[i]!;
        expect(a.kind, `${label}#${i}`).toBe(b.kind);
        if (a.kind === 'rect' || a.kind === 'blit') {
            const bb = b as Extract<DrawCommand, { kind: 'rect' | 'blit' }>;
            expect(a.w, `${label}#${i} w > 0`).toBeGreaterThan(0);
            expect(a.h, `${label}#${i} h > 0`).toBeGreaterThan(0);
            near(a.x, frameX(geo, bb.x), `${label}#${i} x`);
            near(a.y, frameY(geo, bb.y), `${label}#${i} y`);
            near(a.w, frameLen(geo, bb.w), `${label}#${i} w`);
            near(a.h, frameLen(geo, bb.h), `${label}#${i} h`);
        } else if (a.kind === 'text') {
            const bb = b as Extract<DrawCommand, { kind: 'text' }>;
            near(a.x, frameX(geo, bb.x), `${label}#${i} text.x`);
            near(a.y, frameY(geo, bb.y), `${label}#${i} text.y`);
            expect(a.font).toBe(frameFont(geo, bb.font ?? ''));
        } else if (a.kind === 'circle') {
            const bb = b as Extract<DrawCommand, { kind: 'circle' }>;
            near(a.x, frameX(geo, bb.x), `${label}#${i} circle.x`);
            near(a.y, frameY(geo, bb.y), `${label}#${i} circle.y`);
            near(a.r, frameLen(geo, bb.r), `${label}#${i} circle.r`);
        } else if (a.kind === 'line') {
            const bb = b as Extract<DrawCommand, { kind: 'line' }>;
            near(a.x1, frameX(geo, bb.x1), `${label}#${i} line.x1`);
            near(a.y1, frameY(geo, bb.y1), `${label}#${i} line.y1`);
            near(a.x2, frameX(geo, bb.x2), `${label}#${i} line.x2`);
            near(a.y2, frameY(geo, bb.y2), `${label}#${i} line.y2`);
        }
    }
}

describe('WXG-T-1331 零裸 hex 与 K-186 缩放', () => {
    it('新增/修改视图源码（去注释）不含裸 hex 字面量', () => {
        const files = ['wood-controls.ts', 'skins-content.ts', 'skins-geometry.ts'];
        for (const file of files) {
            const src = readFileSync(fileURLToPath(new URL(`../src/view/${file}`, import.meta.url)), 'utf8')
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .replace(/\/\/[^\n]*/g, '');
            expect(src, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        }
    });

    it('页签 / 分页器 / 台面垫卡在补间缩放下满足 a = c + (b − c)·s', () => {
        const tall = computeDialogLayout('tall', 0, true);
        const content = tall.content;
        const tabs = skinsTabBoxes(content);
        const pager = skinsPagerBoxes(content);
        const card = skinCardBoxesFor(content, 'table-mat', 0)[0]!;
        const s = sampleDialogMotion('opening', 0.5, false).scale;
        expect(s).not.toBe(1);
        const geo = dialogFrameGeometry(tall.plate, s);

        const tabIdle = drawCommands((b) => drawWoodDualTabs(
            b, tabs[0], tabs[1], '珠面', '台面垫', 'right', 'left', false,
        ));
        const tabAnim = drawCommands((b) => drawWoodDualTabs(
            b, tabs[0], tabs[1], '珠面', '台面垫', 'right', 'left', false, geo,
        ));
        expectK186(tabIdle, tabAnim, geo, 'drawWoodDualTabs');

        const pagerIdle = drawCommands((b) => drawWoodPager(
            b, pager.prev, pager.next, pager.labelCx, pager.labelCy, 0, 2, null, false,
        ));
        const pagerAnim = drawCommands((b) => drawWoodPager(
            b, pager.prev, pager.next, pager.labelCx, pager.labelCy, 0, 2, null, false, geo,
        ));
        expectK186(pagerIdle, pagerAnim, geo, 'drawWoodPager');

        const cardIdle = drawCommands((b) => drawTableMatCard(
            b, card, 2, '', DEFAULT_BEAD_STYLE_ID, false, false,
        ));
        const cardAnim = drawCommands((b) => drawTableMatCard(
            b, card, 2, '', DEFAULT_BEAD_STYLE_ID, false, false, geo,
        ));
        expectK186(cardIdle, cardAnim, geo, 'drawTableMatCard');

        // 激活页签色来自 WOOD_CONTROL_INK（零裸 hex 的渲染面佐证）。
        const fills = new Set([...rectsOf(tabIdle)].map((r) => r.fill));
        expect(fills.has(WOOD_CONTROL_INK.amberTabTop)).toBe(true);
        expect(fills.has(WOOD_CONTROL_INK.cancelBg)).toBe(true);
    });
});

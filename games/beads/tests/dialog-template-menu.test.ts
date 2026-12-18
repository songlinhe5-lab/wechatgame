/**
 * `[WXG-T-1220]` 包 2 —— 菜单侧 11 弹窗统一走 `DialogTemplate` 的回归门（spec §6 Scenario 1–4）。
 *
 * 覆盖（⛔ 不重复 `dialog-center.test.ts` 的居中收口、`modal-scrim-layer.test.ts` 的层序根因）：
 *  - **S1** 静态门：8 个菜单视图全量含 `drawDialogTemplate(`，去注释后零残留外壳四件套直调；
 *    渲染腿：标题暖杏金 64px 落 `titleCenter`、底板 = 预设尺寸且严格居中、底钮行 76 高；
 *    选关唯一出口（底钮已撤）、签到右上叉 + 牌外关闭可达。
 *  - **S2** 绘制与命中同源（§20-4）：11 弹窗的 ✕ / 底钮热区 = `computeDialogLayout` **同一引用**；
 *    高屏 `750×1625` 点木牌上方空白命中 `dismiss-*`（`[T-Fix-03]` 回归 + 静态 `DESIGN_H` 负高反向自证）。
 *  - **S3** 遮罩与动效：10 路由统一深蓝灰 `DIALOG_SCRIM`（settings `light` / 其余 `normal`），
 *    入场中途按 `scrimAlphaMul` 渐变并归属平级前置 `{name}:scrim`；好友榜前置 `rank:scrim` 且零内联遮罩；
 *    选关补间帧另钉「九格整只搬运」（⛔ 截断临时格 ⇒ 珠面 / 饰层腿整片消失）；
 *    `reduceMotion` ⇒ 零缩放；`checkUiContainerOrder` 零报错。
 *  - **S4** 边界：`skin-confirm` buy/equip 换档无幽灵热区；测试后门直压栈回退 `'open'/1` 稳态；未开榜零 `rank*` 容器。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    RenderModelBuilder,
    Viewport,
    checkUiContainerOrder,
    createRng,
    type DrawCommand,
    type EventMap,
    type GameServices,
    type RectCommand,
    type TextCommand,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { DESIGN_H, DESIGN_W, TOUCH_MIN, UI_CONTAINER, WALL_ROWS, liveDesignHeight } from '../src/config/tuning.js';
import {
    DIALOG_BUTTON_ROW,
    DIALOG_PRESETS,
    DIALOG_SCRIM,
    computeDialogLayout,
    type DialogSize,
} from '../src/config/tuning/dialog.js';
import { RANK_PANEL_TITLE, rankPanelLayout } from '../src/systems/rank-panel.js';
import { hitTestMeta, metaLayout } from '../src/view/meta-view.js';
import type { MetaOverlay } from '../src/view/meta-types.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { UI_FONT, scrimFill } from '../src/view/ui-theme.js';

const PLAY_KEY = 'test.t1220-menu.play';
const META_KEY = 'test.t1220-menu.meta';
const SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');
/** 高屏档（L-A 畅享 90 Pro Max 实读）⇒ 宽恒定版式设计高 1625。 */
const TALL_DP = { w: 1128, h: 2444 };
const BASE_DP = { w: 750, h: 1334 };
const KEYS = levelIdentityKeys(LEVELS);

/** 一档弹窗的契约行（`size`/`count` = 模版入参；`btnIds` = 底钮行 id，与槽序同序）。 */
interface DialogCase {
    readonly overlay: MetaOverlay;
    readonly size: DialogSize;
    readonly count: 0 | 1 | 2 | 3;
    readonly closeId: string | null;
    readonly dismissId: string | null;
    readonly btnIds: readonly string[];
    readonly tier: 'normal' | 'light';
    readonly mode?: 'buy' | 'equip';
    /** 主菜单入口钮 id（有 ⇒ 实链 `tapMeta` 进页）。 */
    readonly entry?: string;
    /** 渲染腿跳过（同一 overlay 的第二档 —— 无自然进页链，只验版面单源）。 */
    readonly skipRender?: boolean;
}

/** 10 条菜单路由 + 好友榜（`rank` 走 `rankPanelLayout`，另列 S2 断言）。 */
const CASES: readonly DialogCase[] = [
    { overlay: 'levels', size: 'tall', count: 0, closeId: 'close-levels', dismissId: 'dismiss-levels', btnIds: [], tier: 'normal', entry: 'open-levels' },
    { overlay: 'settings', size: 'tall', count: 0, closeId: 'close-settings', dismissId: 'dismiss-settings', btnIds: [], tier: 'light', entry: 'open-settings' },
    { overlay: 'skins', size: 'tall', count: 0, closeId: 'close-skins', dismissId: 'dismiss-skins', btnIds: [], tier: 'normal', entry: 'open-skins' },
    { overlay: 'daily', size: 'tall', count: 2, closeId: 'close-daily', dismissId: 'dismiss-daily', btnIds: ['daily-open-rank', 'daily-start'], tier: 'normal', entry: 'open-daily' },
    { overlay: 'gallery', size: 'tall', count: 0, closeId: 'close-gallery', dismissId: 'dismiss-gallery', btnIds: [], tier: 'normal', entry: 'open-gallery' },
    { overlay: 'gallery-card', size: 'tall', count: 2, closeId: 'close-gallery-card', dismissId: 'dismiss-gallery-card', btnIds: ['gallery-start-zen', 'gallery-share-poster'], tier: 'normal' },
    { overlay: 'level-detail', size: 'tall', count: 0, closeId: 'close-detail', dismissId: 'dismiss-detail', btnIds: [], tier: 'normal' },
    { overlay: 'signin', size: 'tall', count: 1, closeId: 'close-signin', dismissId: 'dismiss-signin', btnIds: ['claim'], tier: 'normal', entry: 'open-signin' },
    { overlay: 'skin-confirm', size: 'medium', count: 3, closeId: null, dismissId: null, btnIds: ['skin-confirm-cancel', 'skin-confirm-trial', 'skin-confirm-ok'], tier: 'normal', mode: 'buy' },
    { overlay: 'skin-confirm', size: 'medium', count: 2, closeId: null, dismissId: null, btnIds: ['skin-confirm-cancel', 'skin-confirm-ok'], tier: 'normal', mode: 'equip', skipRender: true },
    { overlay: 'stamina-empty', size: 'medium', count: 2, closeId: null, dismissId: null, btnIds: ['stamina-refill-cancel', 'stamina-refill-ok'], tier: 'normal' },
];

function rig(dp: { w: number; h: number } = BASE_DP, opts: { reduceMotion?: boolean } = {}): BeadsShell {
    const platform = new NodePlatform({ width: dp.w, height: dp.h, pixelRatio: 2 });
    const storage = platform.createStorage();
    storage.set(PLAY_KEY, JSON.stringify({
        ...defaultBeadsSave(),
        onboarded: true,
        maxUnlockedKey: KEYS[8],
        starsByUid: { [KEYS[0]!]: 3, [KEYS[1]!]: 2 },
        settings: { ...defaultBeadsSave().settings, reduceMotion: opts.reduceMotion === true },
    }));
    storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8 }));
    const viewport = new Viewport(DESIGN_W, DESIGN_H, true);
    viewport.resize(dp.w, dp.h);
    const services: GameServices = {
        events: new EventBus<EventMap>(),
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('t1220-menu'),
        viewport,
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const shell = createBeadsShell({ clock: () => 1_000, metaKey: META_KEY, play: { saveKey: PLAY_KEY } });
    shell.init(services);
    return shell;
}

function frameOf(shell: BeadsShell): readonly DrawCommand[] {
    const builder = new RenderModelBuilder(DESIGN_W, liveDesignHeight());
    builder.begin();
    shell.buildRenderModel(builder);
    return builder.end().commands;
}

/** 点热区中心（实链：菜单入口 / 页内钮；`slot` = 同款多颗钮的第 N 颗）。 */
function tap(shell: BeadsShell, overlay: MetaOverlay, id: string, slot?: number, mode?: 'buy' | 'equip'): void {
    const b = metaLayout(overlay, WALL_ROWS, shell.menuAnchors, true, mode ?? 'buy').buttons.find(
        (v) => v.id === id && (slot === undefined || v.slot === slot),
    );
    expect(b, `热区 ${id} 在册`).toBeDefined();
    const box = b!.box;
    expect(shell.tapMeta(box.x + box.w / 2, box.y + box.h / 2), `点 ${id} 被受理`).toBe(true);
    shell.update(0.25);
}

/** 进页（有主菜单入口的走实链；叠层页经其父页；无自然入口的走后门）。 */
function open(shell: BeadsShell, c: DialogCase): void {
    if (c.entry !== undefined) {
        tap(shell, 'none', c.entry);
        expect(shell.overlay, `${c.overlay} 已开`).toBe(c.overlay);
        return;
    }
    switch (c.overlay) {
        case 'level-detail':
            tap(shell, 'none', 'open-levels');
            tap(shell, 'levels', 'pick-level', 0);
            break;
        case 'gallery-card':
            tap(shell, 'none', 'open-gallery');
            tap(shell, 'gallery', 'gallery-pick', 1);
            break;
        case 'skin-confirm':
            tap(shell, 'none', 'open-skins');
            tap(shell, 'skins', 'skin-tap', c.mode === 'equip' ? 0 : 1);
            break;
        default:
            // `stamina-empty` 需 0 心 + 进关链，本包零改动 ⇒ 走后门只验模版腿。
            (shell as unknown as { _phase: { openModal(name: MetaOverlay): void } })._phase.openModal(c.overlay);
            shell.update(0.25);
            break;
    }
    expect(shell.overlay, `${c.overlay} 已开`).toBe(c.overlay);
}

/** 容器 `[begin, end)` 内的命令切片。 */
function inContainer(cmds: readonly DrawCommand[], id: string): readonly DrawCommand[] {
    const begin = cmds.findIndex((c) => c.kind === 'container' && c.id === id);
    expect(begin, `容器 ${id} 在册`).toBeGreaterThan(-1);
    const end = cmds.findIndex((c, i) => i > begin && c.kind === 'containerEnd');
    return cmds.slice(begin + 1, end);
}

/** 去注释源码（静态门只判**代码**残留，注释里的退役说明不算）。 */
function codeOnly(rel: string): string {
    return readFileSync(resolve(SRC_DIR, rel), 'utf8')
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .map((line) => line.replace(/\/\/.*$/, ''))
        .join('\n');
}

// ══════════════════════════ Scenario 1 · 静态门（源码零残留直调）

describe('WXG-T-1220 S1 · 菜单侧全量切入 DialogTemplate（静态门）', () => {
    const MENU_VIEWS = [
        'view/level-select-view.ts',
        'view/meta-level-detail-page.ts',
        'view/meta-settings-page.ts',
        'view/skins-content.ts',
        'view/signin-content.ts',
        'view/gallery-view.ts',
        'view/daily-challenge-view.ts',
        'view/rank-view.ts',
    ];
    const KIT = ['drawDialogPlate(', 'drawDialogTitle(', 'drawDialogClose(', 'drawDialogActionButton('];

    it('8 个菜单视图全部经 drawDialogTemplate，且零残留外壳四件套直调', () => {
        for (const rel of MENU_VIEWS) {
            const code = codeOnly(rel);
            expect(code, `${rel} 走模版`).toContain('drawDialogTemplate(');
            for (const fn of KIT) {
                expect(code, `${rel} 残留 ${fn}`).not.toContain(fn);
            }
        }
    });

    it('选关弹窗唯一出口 = 模版右上 ✕（稿面底部烘焙「关闭」钮及其热区已撤）', () => {
        const ids = metaLayout('levels', WALL_ROWS, rig().menuAnchors).buttons.map((b) => b.id);
        expect(ids.filter((id) => id === 'close-levels'), '✕ 出口唯一').toHaveLength(1);
        expect(ids.filter((id) => id === 'dismiss-levels'), '牌外四带').toHaveLength(4);
        expect(ids.some((id) => /levels?-close$|close-levels-bottom/.test(id)), '无历史底钮 id 残留').toBe(false);
    });
});

// ══════════════════════════ Scenario 2 · 绘制与命中同源 + 高屏

describe('WXG-T-1220 S2 · 绘制与命中同源（11 弹窗表驱动）', () => {
    const shell = rig(BASE_DP);
    const anchors = shell.menuAnchors;

    it.each(CASES.map((c, i) => [i, c] as const))(
        'case %i：✕ / 底钮热区 = computeDialogLayout 同一引用（§20-4）',
        (_i, c) => {
            const hasClose = c.closeId !== null;
            const layout = metaLayout(c.overlay, WALL_ROWS, anchors, true, c.mode ?? 'buy', 'bead-style', 0, c.overlay === 'signin' ? 'calendar' : undefined);
            const dlg = computeDialogLayout(c.size, c.count, hasClose);
            if (hasClose) {
                expect(layout.buttons.some((b) => b.id === c.closeId && b.box === dlg.closeHit), '✕ 同引用').toBe(true);
            } else {
                expect(dlg.closeHit).toBeNull();
            }
            for (let i = 0; i < c.btnIds.length; i += 1) {
                expect(
                    layout.buttons.some((b) => b.id === c.btnIds[i] && b.box === dlg.buttons[i]!.hit),
                    `底钮槽 ${i}（${c.btnIds[i]}）同引用`,
                ).toBe(true);
            }
            if (c.dismissId !== null) {
                expect(layout.buttons.filter((b) => b.id === c.dismissId), '牌外四带').toHaveLength(4);
            } else {
                expect(layout.buttons.filter((b) => b.id.startsWith('dismiss-')), 'B类禁遮罩关闭').toHaveLength(0);
            }
            // 钮行契约：视觉恒 76 高、宽度按 1/2/3 钮档、热区同心外扩到最小触控档。
            const rowW = c.count === 1 ? DIALOG_BUTTON_ROW.one.w
                : c.count === 2 ? DIALOG_BUTTON_ROW.two.w
                    : c.count === 3 ? DIALOG_BUTTON_ROW.three.w : 0;
            for (const slot of dlg.buttons) {
                expect(slot.visual.h, '视觉钮高').toBe(DIALOG_BUTTON_ROW.btnH);
                expect(slot.visual.w, '视觉钮宽按档').toBe(rowW);
                expect(slot.hit.h, '热区高 ≥ 最小触控').toBeGreaterThanOrEqual(TOUCH_MIN);
                expect(slot.hit.x + slot.hit.w / 2, '热区同心 x').toBeCloseTo(slot.visual.x + slot.visual.w / 2, 9);
                expect(slot.hit.y + slot.hit.h / 2, '热区同心 y').toBeCloseTo(slot.visual.y + slot.visual.h / 2, 9);
            }
        },
    );

    it('好友榜面板热区 = tall 0钮/2钮模版同值（systems 侧换算副本零漂移）', () => {
        const dlg = computeDialogLayout('tall', 0, true);
        const layout = rankPanelLayout(false, true);
        const close = layout.buttons.find((b) => b.id === 'close')!;
        expect(layout.buttons.some((b) => b.id === 'back')).toBe(false);
        expect(close.rect.xMax - close.rect.xMin, '✕ 热区 = closeHit').toBe(dlg.closeHit!.w);
        expect(close.rect.yMax - close.rect.yMin).toBe(dlg.closeHit!.h);
    });

    it('签到：点右上叉与点牌外均正确关闭（命中链可达）', () => {
        const s = rig(BASE_DP);
        open(s, CASES.find((c) => c.overlay === 'signin')!);
        const dlg = computeDialogLayout('medium', 1, true);
        const hit = hitTestMeta('signin', dlg.closeHit!.x + 10, dlg.closeHit!.y + 10, s.menuAnchors);
        expect(hit?.id, '右上叉热区').toBe('close-signin');
        expect(hitTestMeta('signin', dlg.plate.x / 2, dlg.plate.y + dlg.plate.h / 2, s.menuAnchors)?.id, '牌外左带').toBe('dismiss-signin');
    });

    it('高屏 750×1625：点木牌上方空白命中 dismiss-*（[T-Fix-03] 回归）', () => {
        const tall = rig(TALL_DP);
        expect(liveDesignHeight(), '高屏档设计高').toBeGreaterThan(DESIGN_H);
        for (const c of CASES) {
            if (c.dismissId === null) continue;
            const dlg = computeDialogLayout(c.size, c.count, true);
            const topH = liveDesignHeight() - dlg.plate.y - dlg.plate.h;
            expect(topH, `${c.overlay} 牌顶之上可点域为正`).toBeGreaterThan(0);
            const hit = hitTestMeta(
                c.overlay, DESIGN_W / 2, dlg.plate.y + dlg.plate.h + topH / 2, tall.menuAnchors, 0, true, c.mode ?? 'buy',
                'bead-style', 0, c.overlay === 'signin' ? 'calendar' : undefined,
            );
            expect(hit?.id, `${c.overlay} 牌上方命中牌外带`).toBe(c.dismissId);
            // 反向自证：tall 档若仍用静态 `DESIGN_H` 求顶带高 ⇒ 负高（带消失 = 原 bug）。
            if (c.size === 'tall') {
                expect(DESIGN_H - dlg.plate.y - dlg.plate.h, '静态 DESIGN_H 会算出负高').toBeLessThan(0);
            }
        }
    });
});

// ══════════════════════════ Scenario 1/3 · 渲染腿

describe('WXG-T-1220 S3 · 模版渲染腿（标题 / 底板 / 钮行）', () => {
    it.each(CASES.filter((c) => !c.skipRender).map((c, i) => [i, c] as const))('case %i（%s）：标题暖杏金 64px + 底板严格居中', (
        _i,
        c,
    ) => {
        const s = rig(BASE_DP);
        open(s, c);
        const cmds = frameOf(s);
        const body = inContainer(cmds, c.overlay);
        const dlg = computeDialogLayout(c.size, c.count, true);
        const preset = DIALOG_PRESETS[c.size];
        const title = body.find(
            (cmd) => cmd.kind === 'text' && (cmd as TextCommand).font === UI_FONT.detailTitle,
        ) as TextCommand | undefined;
        expect(title, '标题走模版缺省字体腿').toBeDefined();
        expect(title!.fill, '标题字色 = 暖杏金单源').toBe(DEFAULT_PALETTE.clearTitleInk);
        expect(title!.x, '标题 cx = 模版 titleCenter').toBeCloseTo(dlg.titleCenter.cx, 6);
        expect(title!.y, '标题 cy = 模版 titleCenter').toBeCloseTo(dlg.titleCenter.cy, 6);
        const plate = body.find(
            (cmd) => cmd.kind === 'rect' && (cmd as RectCommand).fill === DEFAULT_PALETTE.panel
                && (cmd as RectCommand).radius === UI_CONTAINER.radiusPanel,
        ) as RectCommand | undefined;
        expect(plate, '底板（缺图腿纸面板）在册').toBeDefined();
        expect(plate!.w, '底板宽 = 预设').toBe(preset.w);
        expect(plate!.h, '底板高 = 预设').toBe(preset.h);
        expect(plate!.x + plate!.w / 2, '底板水平居中').toBeCloseTo(DESIGN_W / 2, 6);
        expect(plate!.y + plate!.h / 2, '底板垂直居中 = 实际屏心').toBeCloseTo(liveDesignHeight() / 2, 6);
        const rowW = c.count === 1 ? DIALOG_BUTTON_ROW.one.w
            : c.count === 2 ? DIALOG_BUTTON_ROW.two.w
                : c.count === 3 ? DIALOG_BUTTON_ROW.three.w : 0;
        expect(
            body.filter((cmd) => cmd.kind === 'rect' && (cmd as RectCommand).h === DIALOG_BUTTON_ROW.btnH
                && (cmd as RectCommand).w === rowW).length,
            '底钮行按档渲染',
        ).toBeGreaterThanOrEqual(c.count);
        expect(checkUiContainerOrder(cmds), '容器结构良构（DEC-8①）').toEqual([]);
    });
});

// ══════════════════════════ Scenario 3 · 遮罩 / 动效 / reduceMotion

describe('WXG-T-1220 S3 · 深蓝灰遮罩与 Q 弹动效', () => {
    it('10 条菜单路由：稳态 = 档值深蓝灰且归属平级前置 {name}:scrim', () => {
        for (const c of CASES.filter((v) => !v.skipRender)) {
            const tier = c.tier === 'light' ? DIALOG_SCRIM.alpha.light : DIALOG_SCRIM.alpha.normal;
            const s = rig(BASE_DP);
            open(s, c);
            const scrim = inContainer(frameOf(s), `${c.overlay}:scrim`);
            expect(
                scrim.some((cmd) => cmd.kind === 'rect' && cmd.fill === scrimFill(DIALOG_SCRIM.rgb, tier)),
                `${c.overlay} 稳态 = ${c.tier} 档深蓝灰`,
            ).toBe(true);
        }
    });

    it('入场中途帧：遮罩按 scrimAlphaMul 渐变（>0 且 < 档值），容器仍前置', () => {
        for (const c of CASES.filter((v) => v.entry !== undefined)) {
            const tier = c.tier === 'light' ? DIALOG_SCRIM.alpha.light : DIALOG_SCRIM.alpha.normal;
            const s = rig(BASE_DP);
            tapEntryMid(s, c.entry!);
            expect(s.overlay, `${c.overlay} 已开`).toBe(c.overlay);
            const cmds = frameOf(s);
            const at = cmds.findIndex((cmd) => cmd.kind === 'container' && cmd.id === `${c.overlay}:scrim`);
            expect(at, `${c.overlay} 补间中 scrim 容器在册`).toBeGreaterThan(-1);
            const fill = (cmds[at + 1] as RectCommand).fill!;
            expect(fill, `${c.overlay} 遮罩色恒为深蓝灰 rgb`).toMatch(/^rgba\(42,46,67,/);
            const alpha = Number(/^rgba\([^,]+,[^,]+,[^,]+,([\d.]+)\)$/.exec(fill)![1]);
            expect(alpha, `${c.overlay} 入场遮罩已起渐`).toBeGreaterThan(0);
            expect(alpha, `${c.overlay} 入场遮罩未到位`).toBeLessThan(tier);
        }
    });

    it('reduceMotion ⇒ 零缩放（底板宽 = 预设宽，无 0.86 起跳残留）', () => {
        const s = rig(BASE_DP, { reduceMotion: true });
        expect(s.play.reduceMotion, '开关经存档链路生效').toBe(true);
        tap(s, 'none', 'open-signin');
        const body = inContainer(frameOf(s), 'signin');
        const plate = body.find(
            (cmd) => cmd.kind === 'rect' && (cmd as RectCommand).fill === DEFAULT_PALETTE.panel,
        ) as RectCommand | undefined;
        expect(plate, '静息帧底板在册').toBeDefined();
        expect(plate!.w, 'reduceMotion 零缩放').toBe(DIALOG_PRESETS.medium.w);
    });

    it('Q 弹补间帧 ⇒ 全内容同比缩放（K-186：底板 / 标题 / 字号共用同一缩放因子）', () => {
        const s = rig(BASE_DP);
        tapEntryMid(s, 'open-settings');
        const body = inContainer(frameOf(s), 'settings');
        const dlg = computeDialogLayout('tall', 0, true);
        const plate = body.find(
            (cmd) => cmd.kind === 'rect' && (cmd as RectCommand).fill === DEFAULT_PALETTE.panel
                && (cmd as RectCommand).radius === UI_CONTAINER.radiusPanel,
        ) as RectCommand | undefined;
        expect(plate, '补间帧底板在册').toBeDefined();
        const scale = plate!.w / dlg.plate.w;
        expect(scale, '补间中确在缩放（⛔ 恒 1 ⇒ 对拍失效）').toBeLessThan(0.999);
        expect(scale, '补间起跳不低于 0.86 端值').toBeGreaterThanOrEqual(0.86);
        const title = body.find((cmd) => cmd.kind === 'text') as TextCommand | undefined;
        expect(title, '补间帧标题在册').toBeDefined();
        const cx = dlg.plate.x + dlg.plate.w / 2;
        expect(title!.x, '标题绕板心同比').toBeCloseTo(cx + (dlg.titleCenter.cx - cx) * scale, 6);
        const px = Number(/(\d+(?:\.\d+)?)px/.exec(title!.font!)![1]);
        const basePx = Number(/(\d+(?:\.\d+)?)px/.exec(UI_FONT.detailTitle)![1]);
        expect(px, '字号随板同比（⛔ 面板缩了字不缩）').toBe(Math.round(basePx * scale * 10) / 10);
        expect(px, '补间中字号必小于静息字号').toBeLessThan(basePx);
    });

    it('选关补间帧 ⇒ 九格整只搬运不截断（珠面 / 饰层腿不得因临时格缺字段而消失）', () => {
        const mid = rig(BASE_DP);
        tapEntryMid(mid, 'open-levels');
        const settled = rig(BASE_DP);
        tap(settled, 'none', 'open-levels');
        const midBody = inContainer(frameOf(mid), 'levels');
        const settledBody = inContainer(frameOf(settled), 'levels');
        const plate = midBody.find(
            (cmd) => cmd.kind === 'rect' && (cmd as RectCommand).fill === DEFAULT_PALETTE.panel,
        ) as RectCommand | undefined;
        expect(plate, '补间帧底板在册').toBeDefined();
        expect(plate!.w / DIALOG_PRESETS.tall.w, '确在缩放补间帧（⛔ 恒 1 ⇒ 对拍失效）').not.toBe(1);
        expect(midBody.length, '补间帧与静息帧同命令数（⛔ 内容整片截断）').toBe(settledBody.length);
        expect(
            midBody.filter((cmd) => cmd.kind === 'polygon').length,
            '珠面多边形腿与静息帧同数',
        ).toBe(settledBody.filter((cmd) => cmd.kind === 'polygon').length);
    });
});

function tapEntryMid(shell: BeadsShell, entry: string): void {
    const b = metaLayout('none', WALL_ROWS, shell.menuAnchors).buttons.find((v) => v.id === entry)!;
    expect(shell.tapMeta(b.box.x + b.box.w / 2, b.box.y + b.box.h / 2)).toBe(true);
    shell.update(1 / 60);
}

// ══════════════════════════ Scenario 3/4 · 好友榜与边界

describe('WXG-T-1220 S4 · 好友榜遮罩容器与边界态', () => {
    it('菜单侧好友榜：平级前置 rank:scrim + rank 两容器，容器内零内联遮罩', () => {
        const s = rig(BASE_DP);
        tap(s, 'none', 'open-rank');
        const cmds = frameOf(s);
        const ids = cmds.filter((c) => c.kind === 'container').map((c) => (c as { id: string }).id);
        expect(ids, '遮罩与面板各自成容器（DEC-8① 禁嵌套）').toEqual(['rank:scrim', 'rank']);
        const body = inContainer(cmds, 'rank');
        expect(
            body.some((cmd) => cmd.kind === 'rect' && typeof cmd.fill === 'string' && cmd.fill.startsWith('rgba(42,46,67')),
            '面板容器内不得再发内联遮罩',
        ).toBe(false);
        expect(
            (inContainer(cmds, 'rank:scrim')[0] as RectCommand).fill,
            '遮罩色 = 模版深蓝灰档',
        ).toBe(scrimFill(DIALOG_SCRIM.rgb, DIALOG_SCRIM.alpha.normal));
    });

    it('未开榜 ⇒ 零 rank* 容器（visible=false 早退）', () => {
        const cmds = frameOf(rig(BASE_DP));
        expect(
            cmds.filter((c) => c.kind === 'container' && (c as { id: string }).id.startsWith('rank')),
        ).toEqual([]);
    });

    it('skin-confirm 换档：equip 仅 2 热区，原 buy 中槽不保留幽灵热区', () => {
        const s = rig(BASE_DP);
        const anchors = s.menuAnchors;
        const buy = metaLayout('skin-confirm', WALL_ROWS, anchors, true, 'buy');
        const equip = metaLayout('skin-confirm', WALL_ROWS, anchors, true, 'equip');
        const buyMid = computeDialogLayout('medium', 3, false).buttons[1]!.hit;
        const equipIds = equip.buttons.map((b) => b.id);
        expect(equipIds.filter((id) => id === 'skin-confirm-ok'), 'equip 确认钮唯一').toHaveLength(1);
        expect(equipIds, 'equip 无试用钮').not.toContain('skin-confirm-trial');
        expect(equip.buttons.some((b) => b.box === buyMid), 'buy 中槽热区不残留').toBe(false);
        expect(buy.buttons.some((b) => b.box === buyMid), 'buy 中槽热区在册').toBe(true);
        const rowW = DIALOG_BUTTON_ROW.three.w;
        const three = buy.buttons.filter((b) => b.box.w === rowW).map((b) => b.box);
        expect(three, 'buy 三钮互不重叠').toHaveLength(3);
        for (let i = 1; i < three.length; i += 1) {
            expect(three[i]!.x >= three[i - 1]!.x + three[i - 1]!.w, '相邻钮热区零重叠').toBe(true);
        }
    });

    it('测试后门直压栈（绕过 tapMeta）⇒ 回退 open/1 稳态渲染，不画空', () => {
        const s = rig(BASE_DP);
        (s as unknown as { _phase: { openModal(name: MetaOverlay): void } })._phase.openModal('signin');
        const cmds = frameOf(s);
        const body = inContainer(cmds, 'signin');
        expect(body.some((cmd) => cmd.kind === 'text' && cmd.fill === DEFAULT_PALETTE.clearTitleInk), '标题在册').toBe(true);
        expect(
            body.some((cmd) => cmd.kind === 'rect' && (cmd as RectCommand).w === DIALOG_PRESETS.medium.w),
            '底板按稳态尺寸在册',
        ).toBe(true);
        expect(inContainer(cmds, 'signin:scrim').length, '遮罩满浓度（乘子兜底 1）').toBeGreaterThan(0);
    });

    it('好友榜标题走模版缺省腿（暖杏金 64px，与其余 10 弹窗同色同字）', () => {
        const s = rig(BASE_DP);
        tap(s, 'none', 'open-rank');
        const title = inContainer(frameOf(s), 'rank').find(
            (cmd) => cmd.kind === 'text' && cmd.text === RANK_PANEL_TITLE,
        ) as TextCommand | undefined;
        expect(title, '好友榜标题在册').toBeDefined();
        expect(title!.fill).toBe(DEFAULT_PALETTE.clearTitleInk);
        expect(title!.font).toBe(UI_FONT.detailTitle);
    });
});

/**
 * 对话框垂直居中收口（WXG-T-323）—— 用户裁定：对话框中心 = **手机中心**。
 *
 * 根因：`dynamicHeight` 档把设计高逐机算到 1334~1630，但六处对话框仍按静态 `DESIGN_H`
 * 居中 ⇒ 高屏机整块偏下 `(H−1334)/2`。收口点 = `tuning.setLiveDesignHeight` /
 * `dialogShiftY`（由 `BeadsShell.init` 与菜单链锚同点写入，绘制面与命中面共用同一算式）。
 *
 * 本文件只钉**高屏档**（畅享 90 Pro Max 1128×2444 ⇒ 设计高 1625）；基准档 1334 位移恒 0，
 * 零漂移由金样本十态夹具 + 既有套件守 ⇒ ⛔ 不在本文件重复断言 1334 数值。
 *
 * 末尾另挂一节【WXG-T-324/325】菜单弹窗透出底页的帧构成腿（用户真机报「主界面设置页面，没有
 * 半透」→ 同机再报「层级错乱」）——当前 `skip`，解开前置 = ADR-0033 容器层落地。
 */

import { describe, it, expect } from 'vitest';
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
import {
    CLEAR_PANEL_SIZE,
    CLEAR_PANEL_TOP_DOWN,
    DESIGN_H,
    DESIGN_W,
    UI_CONTAINER,
    WALL_ROWS,
    dialogShiftY,
    liveDesignHeight,
} from '../src/config/tuning.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { RANK_BUTTON_BACK, RANK_PANEL_SUBTITLE_TOTAL, RANK_PANEL_TITLE, RANK_SUBTITLE_SEP, rankPanelLayout, rankStatusText } from '../src/systems/rank-panel.js';
import { clearPanelLayout } from '../src/systems/clear-panel.js';
import { failPanelLayout } from '../src/systems/fail-panel.js';
import { sprintSettleLayout } from '../src/systems/sprint-settle.js';
import { metaLayout } from '../src/view/meta-view.js';
import { levelDetailPlate } from '../src/view/meta-layout.js';
import { frameFont, frameLen, frameX, frameY } from '../src/view/modal-frame.js';
import { UI_FONT, scrimFill } from '../src/view/ui-theme.js';
import { DIALOG_SCRIM } from '../src/config/tuning/dialog.js';
import type { PanelRect } from '../src/systems/pause-panel.js';

const PLAY_KEY = 'test.dialog-center.play';
const META_KEY = 'test.dialog-center.meta';

/** L-A 畅享 90 Pro Max 实读屏幅（dp）⇒ 宽恒定版式下动态档设计高 1625。 */
const SCREEN_W_DP = 1128;
const SCREEN_H_DP = 2444;
const TALL_H = Math.round((DESIGN_W * SCREEN_H_DP) / SCREEN_W_DP);

function center(plate: PanelRect): number {
    return (plate.yMin + plate.yMax) / 2;
}

/** 居中判据：面板中心与实际屏中心（H/2）相距 ≤ 0.5 设计 px（奇数多出量的整数化余量）。 */
function expectScreenCenter(label: string, got: number): void {
    expect(Math.abs(got - TALL_H / 2), label).toBeLessThanOrEqual(0.5);
}

/** 取一帧全量指令流（高屏档 builder 与 viewport 同源 = 实际设计高）。 */
function frameOf(shell: BeadsShell): readonly DrawCommand[] {
    const builder = new RenderModelBuilder(DESIGN_W, liveDesignHeight());
    builder.begin();
    shell.buildRenderModel(builder);
    return builder.end().commands;
}

function openSettings(shell: BeadsShell): void {
    const entry = metaLayout('none', WALL_ROWS, shell.menuAnchors).buttons.find(
        (b) => b.id === 'open-settings',
    )!;
    const c = entry.box;
    expect(shell.tapMeta(c.x + c.w / 2, c.y + c.h / 2)).toBe(true);
    expect(shell.overlay).toBe('settings');
    // `[WXG-T-1220]` 推进 Q 弹弹入走完（250ms > enterMs 200ms）⇒ 遮罩乘子到满浓度。
    shell.update(0.25);
}

function rig(): BeadsShell {
    const platform = new NodePlatform({ width: SCREEN_W_DP, height: SCREEN_H_DP, pixelRatio: 3 });
    const storage = platform.createStorage();
    storage.set(PLAY_KEY, JSON.stringify(defaultBeadsSave()));
    storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8 }));
    const viewport = new Viewport(DESIGN_W, DESIGN_H, /* dynamicHeight */ true);
    viewport.resize(SCREEN_W_DP, SCREEN_H_DP);
    const services: GameServices = {
        events: new EventBus<EventMap>(),
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('dialog-center'),
        viewport,
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const shell = createBeadsShell({
        clock: () => 1_000,
        metaKey: META_KEY,
        play: { saveKey: PLAY_KEY },
    });
    shell.init(services);
    return shell;
}

describe('WXG-T-323 — 对话框中心对齐手机中心（逐机实际设计高）', () => {
    it('shell.init 写入实际设计高 ⇒ 位移 = 顶部多出量之半', () => {
        rig();
        expect(liveDesignHeight()).toBe(TALL_H);
        // 多出量 291 ⇒ 居中位移 146（面板中心从基准 667 移到 813 ≈ 真中心 812.5）
        expect(dialogShiftY()).toBe(146);
    });

    it('局内其余对话框（暂停 / 失败 / 冲刺结算）中心 = 手机中心', () => {
        rig();
        for (const [name, plate] of [
            ['暂停 normal', pausePanelLayout('normal').panel],
            ['暂停 sprint', pausePanelLayout('sprint').panel],
            ['失败（可复活）', failPanelLayout(true).panel],
            ['失败（仅重试）', failPanelLayout(false).panel],
            ['冲刺结算', sprintSettleLayout().panel],
        ] as const) {
            expectScreenCenter(name, center(plate));
        }
    });

    it(`[WXG-T-949] 结算木牌按 Figma 定位（非垂直居中）：中心比屏心高 ${DESIGN_H / 2 - (DESIGN_H - CLEAR_PANEL_TOP_DOWN - CLEAR_PANEL_SIZE.h / 2)}`, () => {
        rig();
        const plate = clearPanelLayout({ lastLevel: false }).panel;
        // Figma 过关结算：牌顶距屏顶 356、牌高 585 ⇒ 中心 685.5（基准档），比屏心 667 高 18.5。
        expect(center(plate) - dialogShiftY()).toBeCloseTo(
            DESIGN_H - CLEAR_PANEL_TOP_DOWN - CLEAR_PANEL_SIZE.h / 2,
            6,
        );
        // 高屏档随 `dialogShiftY` 位移（整数化余 ≤1）。
        expect(Math.abs(center(plate) - TALL_H / 2 - 18.5)).toBeLessThanOrEqual(1);
    });

    it('菜单设置弹窗底板 = 关卡详情木牌（WXG-T-935 共用底板）', () => {
        const shell = rig();
        openSettings(shell);
        // `[WXG-T-1208 · D4]` 缺图腿改 `drawDialogPlate` ⇒ 纸面板（柔投影 rect + 描边面板 rect 同 radius）。
        // 谓词加 `stroke` 只认**面板本体**（投影腿无描边），钉设置弹窗底板 = 木牌 581×1044（底缘距屏底 124 + 逐机位移）。
        const plate = frameOf(shell).find(
            (cmd: DrawCommand): cmd is RectCommand =>
                cmd.kind === 'rect' && cmd.radius === UI_CONTAINER.radiusPanel && cmd.stroke !== undefined,
        );
        expect(plate, '未找到设置弹窗底板 rect').toBeDefined();
        expect(plate!.x).toBe(levelDetailPlate().x);
        expect(plate!.y).toBe(levelDetailPlate().y);
        expect(plate!.w).toBe(levelDetailPlate().w);
        expect(plate!.h).toBe(levelDetailPlate().h);
    });
});

describe('WXG-T-324/325 — 菜单弹窗透出底页（ADR-0033 容器层已落）', () => {
    // `[UI-60 P1 / ADR-0033 DEC-1]` 本组解 skip 的前置已达成：弹窗由**弹窗路由自持绘制**且
    // `UiRoot.draw` 为其包容器边界 ⇒ 真机端遮罩（容器内 Graphics）连同面板文字/位图腿整体
    // 压在底页之上（写死五通道不再决定跨容器序）。真机层序读数仍须设备取证（DEC-8②）。
    it('设置弹窗：遮罩之前必须已画出主菜单图元（底页半透）', () => {
        const shell = rig();
        openSettings(shell);
        const cmds = frameOf(shell);
        // `[WXG-T-1220]` 菜单路由遮罩统一深蓝灰 `DIALOG_SCRIM`（settings = light 0.3 档，浓度值不变）。
        const scrim = scrimFill(DIALOG_SCRIM.rgb, DIALOG_SCRIM.alpha.light);
        const at = cmds.findIndex((cmd) => cmd.kind === 'rect' && cmd.fill === scrim);
        expect(at, '半透遮罩 rect 在册').toBeGreaterThan(-1);
        // 主菜单独有图元（棋盘预览 / 橱窗多边形）必须在遮罩**之前**：弹窗自身不画任何 polygon/circle
        //（修正前 `settings` 整帧 = { rect:13, text:12 }，遮罩下无可透之物 ⇒ 用户报「没有半透」）。
        const underlay = cmds
            .slice(0, at)
            .filter((cmd) => cmd.kind === 'polygon' || cmd.kind === 'circle').length;
        expect(underlay, '遮罩下必须已画出底层主菜单').toBeGreaterThan(100);
    });

    // `[WXG-T-441]` 用户真机再报「对话框图层还是错的」（菜单好友榜：底页「开始游戏」「好友榜」文字
    // 与走马灯橱窗图依旧鲜亮、还压在白板之上）。根因同族但漏了一处：好友榜画在**页面腿**里，
    // 其遮罩走 `Graphics`，而位图腿（`BlitLayerUI`）与文字（`Labels`）排在 `Graphics` 之后 ⇒
    // 在 `MetaView` 里只包页面容器不够，必须让好友榜**自持容器**（`meta-view::MENU_PAGE`）。
    it('菜单好友榜：面板自持容器，底页文字在容器外、面板标题与白板在容器内', () => {
        const shell = rig();
        const entry = metaLayout('none', WALL_ROWS, shell.menuAnchors).buttons.find((b) => b.id === 'open-rank')!;
        const c = entry.box;
        expect(shell.tapMeta(c.x + c.w / 2, c.y + c.h / 2)).toBe(true);
        // `[WXG-T-1220 包 2 · Task 4.2]` 整版切 `drawDialogTemplate` ⇒ `progress = 0` 帧零命令，
        // 推进 Q 弹弹入走完（250ms > enterMs 200ms）后再验层序与容器归属。
        shell.update(0.25);
        const cmds = frameOf(shell);
        const scrim = cmds.findIndex((cmd) => cmd.kind === 'container' && cmd.id === 'rank:scrim');
        const begin = cmds.findIndex((cmd) => cmd.kind === 'container' && cmd.id === 'rank');
        const end = cmds.findIndex((cmd, i) => i > begin && cmd.kind === 'containerEnd');
        expect(scrim, '遮罩平级前置容器 `rank:scrim` 在册').toBeGreaterThan(-1);
        expect(begin, '好友榜容器在册').toBeGreaterThan(scrim);
        expect(end, '容器闭合').toBeGreaterThan(begin);
        // 遮罩已离开面板容器（撤内联腿）⇒ 恰两张平级容器，且遮罩 rect 落在 `rank:scrim` 内。
        expect(cmds.filter((cmd) => cmd.kind === 'container')).toHaveLength(2);
        const scrimRect = cmds.findIndex((cmd, i) =>
            i > scrim && i < begin && cmd.kind === 'rect' &&
            cmd.fill === scrimFill(DIALOG_SCRIM.rgb, DIALOG_SCRIM.alpha.normal));
        expect(scrimRect, '深蓝灰遮罩落 `rank:scrim` 容器内（静息帧满浓度 0.5）').toBeGreaterThan(scrim);
        // 底页 CTA 文案（「开始游戏」）必须留在容器**外**（= 默认五通道，容器整棵压其上）。
        const cta = cmds.findIndex((cmd) => cmd.kind === 'text' && cmd.text === COPY_TOKENS.btn_start_label);
        expect(cta, '底页 CTA 在册').toBeGreaterThan(-1);
        expect(cta).toBeLessThan(begin);
        // 面板标题与纸底板必须在容器**内**：容器自带 Graphics / Blit / Labels 三通道 ⇒ 遮罩压得住底页。
        const title = cmds.findIndex(
            (cmd, i) => i > begin && cmd.kind === 'text' && cmd.text === RANK_PANEL_TITLE,
        );
        expect(title, '面板标题落容器内').toBeGreaterThan(begin);
        expect(title).toBeLessThan(end);
        const plate = cmds.findIndex(
            (cmd, i) =>
                i > begin &&
                cmd.kind === 'rect' &&
                (cmd as RectCommand).radius === UI_CONTAINER.radiusPanel,
        );
        expect(plate, '面板白板落容器内').toBeGreaterThan(begin);
        expect(plate).toBeLessThan(end);
        // 结构门（ADR-0033 DEC-8①）：容器不重叠/不嵌套、begin/end 配对、容器内零 clip。
        expect(checkUiContainerOrder(cmds)).toEqual([]);
    });

    it('设置弹窗：弹窗体自成一段容器，且容器/命令流结构良构（DEC-8①）', () => {
        const shell = rig();
        openSettings(shell);
        const cmds = frameOf(shell);
        const begin = cmds.findIndex((cmd) => cmd.kind === 'container' && cmd.id === 'settings');
        const end = cmds.findIndex((cmd, i) => i > begin && cmd.kind === 'containerEnd');
        expect(begin, '弹窗容器在册').toBeGreaterThan(-1);
        expect(end, '容器闭合').toBeGreaterThan(begin);
        // 遮罩必须落在容器树**内**：容器外（页面命令）不得出现设置弹窗的半透遮罩。
        // `[WXG-T-1029]` 遮罩自 `{overlay}:scrim` 平级前置容器发（T-1028 通道翻转后，
        // 遮罩留在弹窗容器 Graphics 会抬到背板位图之上罩暗弹窗）——仍在容器树内 ⇒ 压得住底页。
        const scrimBegin = cmds.findIndex((cmd) => cmd.kind === 'container' && cmd.id === 'settings:scrim');
        const scrimEnd = cmds.findIndex((cmd, i) => i > scrimBegin && cmd.kind === 'containerEnd');
        const scrim = scrimFill(DIALOG_SCRIM.rgb, DIALOG_SCRIM.alpha.light); // `[WXG-T-1220]` 深蓝灰 light 档
        const at = cmds.findIndex((cmd) => cmd.kind === 'rect' && cmd.fill === scrim);
        expect(scrimBegin, '蒙版容器在册（平级前置）').toBeGreaterThan(-1);
        expect(at).toBeGreaterThan(scrimBegin);
        expect(at).toBeLessThan(scrimEnd);
        // 结构门（ADR-0033 DEC-8①）：真帧命令流必须良构 —— 容器不重叠/不嵌套、begin/end 配对。
        expect(checkUiContainerOrder(cmds)).toEqual([]);
    });
});

/**
 * [WXG-T-339] 设置弹窗「标题压首行」回归守——修前标题中心 957 落进首行钮带 [877,965]（叠 28，
 * 用户真机报「设置标题与第一行按钮重叠」）。本腿读**真实整帧命令流**：标题字面下缘（40px 字 ⇒
 * 中心 −20）对首行（全场最高一排设置项 cell，`h = 138`）顶缘，净空 < 10 即红。
 */
describe('WXG-T-339 — 设置弹窗标题与首行净空', () => {
    it('标题下缘与首行钮顶净空 ≥ 10', () => {
        const shell = rig();
        openSettings(shell);
        const cmds = frameOf(shell);
        // 弹层里唯一「设置」字面 = overlay 标题（按钮标签均带前缀文案，无同名）。
        const title = cmds.find(
            (cmd: DrawCommand): cmd is TextCommand => cmd.kind === 'text' && cmd.text === '设置',
        );
        expect(title, '未找到「设置」标题 text 命令').toBeDefined();
        // 2026-11-14 Figma 同步：设置项 cell 高 138（单列列表，返回钮已删）；最高一排 = 首行 cell 顶缘。
        const bars = cmds.filter(
            (cmd: DrawCommand): cmd is RectCommand => cmd.kind === 'rect' && cmd.h === 138,
        );
        expect(bars.length, 'cell 高 138 的 rect 在册').toBeGreaterThan(0);
        const firstRowTop = Math.max(...bars.map((cmd) => cmd.y + cmd.h));
        expect(title!.y - 20 - firstRowTop).toBeGreaterThanOrEqual(10);
    });
});

/** 面板**静态**边界内、字面在 `wanted` 里的文字（`key` = 字面）⇒ 两态逐条对拍用。 */
function panelTexts(
    cmds: readonly DrawCommand[],
    panel: PanelRect,
    wanted: readonly string[],
): Record<string, TextCommand> {
    const out: Record<string, TextCommand> = {};
    for (const cmd of cmds) {
        if (cmd.kind !== 'text' || !wanted.includes(cmd.text)) continue;
        if (cmd.x < panel.xMin || cmd.x > panel.xMax || cmd.y < panel.yMin || cmd.y > panel.yMax) continue;
        out[cmd.text] = cmd;
    }
    return out;
}

/** 字号串里的 `NNpx` 数值（`frameFont` 只改这一处 ⇒ 对拍用它）。 */
function fontPx(font: string | undefined): number {
    const hit = /(\d+(?:\.\d+)?)px/.exec(font ?? '');
    return hit ? Number(hit[1]) : 0;
}

/**
 * 同帧**木牌宽 / 静止态宽** = 该帧实际缩放（`drawPaperPanel` 腿的 `radiusPanel` 首张 rect 即牌体，
 * 与文字走同一个 `geo`）——独立于动效采样取值 ⇒ 「内容随牌缩放」的断言不是自证。
 */
function plateScaleOf(cmds: readonly DrawCommand[], from: number, plateW: number): number {
    const hit = cmds.find((cmd, i) =>
        i > from && cmd.kind === 'rect' && (cmd as RectCommand).radius === UI_CONTAINER.radiusPanel);
    return hit === undefined ? 1 : (hit as RectCommand).w / plateW;
}

/**
 * `[WXG-T-443]` **固化腿**：对话框内容必须随面板一起伸缩（`modal-frame` 契约，见
 * `ui-architecture-beads.md §4`）。真帧两态对拍 —— 帧 A = 入场**第二帧**（`[WXG-T-1220]` 模版在
 * `progress = 0` 帧零命令 ⇒ 缩放因子由同帧木牌宽反取，⛔ 写死 `PANEL_SCALE_FROM`），
 * 帧 B = 入场走完（`scale = 1`）：同一条文字的位移与字号
 * 必须满足 `a = c + (b − c) × s`、`fontA = fontB × s`（`c` = 面板中心 = 缩放锚点）。
 *
 * 用户报「对话框有伸缩效果，需要里面的文字内容和面板一起伸缩」的实际缺陷：按钮几何已按
 * `geo.scale` 算，但**从静态 layout 取的标题/副标/状态行**不换算 ⇒ 面板缩到 0.9 时文字离锚点不动。
 */
describe('WXG-T-443 — 对话框内容随面板伸缩（ModalFrame 契约）', () => {
    it('换算器 `scale === 1` 恒等：原值 / 原引用（静息帧零漂移）', () => {
        const geo = { cx: 375, cy: 700, x: 39, y: 460, w: 560, h: 480, scale: 1 };
        expect(frameX(geo, 100)).toBe(100);
        expect(frameY(geo, 260)).toBe(260);
        expect(frameLen(geo, 88)).toBe(88);
        // 字号串必须**同引用**（不是相等）：静息帧零分配、金样本 sha 不动。
        expect(frameFont(geo, UI_FONT.panelTitle)).toBe(UI_FONT.panelTitle);
    });

    it('好友榜：面板内每条文字的位移与字号同比缩放（旧行为 = 标题绕锚点不动）', () => {
        const shell = rig();
        const entry = metaLayout('none', WALL_ROWS, shell.menuAnchors).buttons.find((b) => b.id === 'open-rank')!;
        const c = entry.box;
        expect(shell.tapMeta(c.x + c.w / 2, c.y + c.h / 2)).toBe(true);
        // `[WXG-T-1220 包 2 · Task 4.2]` 切模版后 `progress = 0` 帧零命令 ⇒ 帧 A 取入场**第二帧**
        // （补间中、`scale > 0.86`），缩放因子从同帧木牌宽独立取值（⛔ 回读动效采样 ⇒ 防自证）。
        shell.update(1 / 60);
        const view = shell.play.rankView();
        const panel = rankPanelLayout(false).panel;
        // 2026-11-30 定稿：ready 态副标题合并计数（`总榜 · 共 N 位好友上榜`）；其余态状态文案进空态卡。
        const status = rankStatusText(view.state, view.count);
        const subtitle = view.state === 'ready'
            ? `${RANK_PANEL_SUBTITLE_TOTAL}${RANK_SUBTITLE_SEP}${status}`
            : RANK_PANEL_SUBTITLE_TOTAL;
        const wanted = [RANK_PANEL_TITLE, subtitle, ...(view.state === 'ready' ? [] : [status]), RANK_BUTTON_BACK];

        const cmdsA = frameOf(shell);
        const textsA = panelTexts(cmdsA, panel, wanted);
        expect(Object.keys(textsA).sort(), '面板四文在册').toEqual([...wanted].sort());

        for (let i = 0; i < 16; i += 1) shell.update(1 / 60); // 200ms 入场走完 ⇒ scale = 1
        const textsB = panelTexts(frameOf(shell), panel, wanted);

        const s = plateScaleOf(cmdsA, cmdsA.findIndex((cmd) => cmd.kind === 'container' && cmd.id === 'rank'),
            panel.xMax - panel.xMin);
        expect(s, '帧 A 木牌确在补间中（⛔ 恒 1 ⇒ 对拍失效）').toBeLessThan(0.999);
        const cx = (panel.xMin + panel.xMax) / 2;
        const cy = (panel.yMin + panel.yMax) / 2;
        for (const key of wanted) {
            const a = textsA[key]!;
            const b = textsB[key];
            expect(b, `「${key}」两态都在册`).toBeDefined();
            expect(Math.abs(a.x - (cx + (b!.x - cx) * s)), `「${key}」x 同比`).toBeLessThanOrEqual(0.51);
            expect(Math.abs(a.y - (cy + (b!.y - cy) * s)), `「${key}」y 同比`).toBeLessThanOrEqual(0.51);
            expect(fontPx(a.font) / fontPx(b!.font), `「${key}」字号同比`).toBeCloseTo(s, 2);
        }
    });
});

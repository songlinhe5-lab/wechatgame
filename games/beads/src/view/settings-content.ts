/**
 * SettingsContent — 设置内容块（ADR-0032 §4，UI-30）。
 *
 * 菜单设置弹窗的**按钮集 / 档位文案 / 按钮绘制 / 可视窗与滚动几何**单源
 * （`[WXG-T-1220 §3.2-4]` 起锚定 tall 模版 `content` 单源；12 行 = 单列 cell 列表，可滚）。
 * 底板几何 = `config/tuning/dialog.ts::computeDialogLayout`（`meta-layout.ts` 同源消费），
 * 本件只负责菜单档的厚木钮语言（`[WXG-T-938]`）与文案。
 *
 * ⛔ 不持有任何状态：数据由宿主每帧投影（L5）；可视窗 / 行盒由模版 `content` 派生。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { BEAD_SIZE_LABELS, beadStyleLabel, type BeadSizeKind } from '../config/tuning/bead-style.js';
import { SETTINGS_BTN_SLICE } from '../config/tuning/menu-clear.js';
import type { ShopCatStyleSet } from '../config/tuning/menu-shop-cat.js';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';

// `[WXG-T-1220 §3.2-4]` 可视窗基准 = tall 模版 `content`（纯几何件，无 view 依赖 ⇒ L6 无环）。
import { computeDialogLayout } from '../config/tuning/dialog.js';
import { skinLabel } from '../config/skins/registry.js';
import { COPY_TOKENS } from '../config/copy-tokens.js';
import { withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT, pressOffset } from './ui-theme.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { drawButton } from './ui-widgets.js';
import { drawWoodContentFrame, WOOD_CONTENT_TEXT } from './wood-controls.js';
// `[WXG-T-1220]` 弹入弹出期内容同比换算（K-186）；可选 `geo` 缺省恒等帧 ⇒ 旧调用逐字不变。
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';

/** `geo` 缺省的恒等几何帧（`scale === 1` ⇒ 各 `frame*` 走恒等腿，零漂移零分配）。 */
const IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

/**
 * `[WXG-T-434]` E4 幽灵符号开关。v1.8（WXG-T-934）起随暂停面板去设置化迁入菜单设置
 * ⇒ 与其余 10 个设置动作同住 `MENU_ORDER`（菜单 11 钮 = 单列 11 行，末行 Debug）。
 */
export type SettingsAction =
    | 'toggle-bgm'
    | 'toggle-sfx'
    | 'toggle-reduce-motion'
    | 'toggle-large-text'
    | 'toggle-vibrate'
    | 'toggle-debug-info'
    | 'cycle-bead-style'
    | 'cycle-bead-size'
    | 'cycle-skin'
    | 'toggle-debug-guides'
    | 'toggle-debug-playtest'
    | 'toggle-ghost-symbol'
    | 'toggle-smart-auto-select'
    /** `[WXG-T-1265]` 玩家昵称行（整行可点、无开关 ⇒ 拉起宿主文本输入，写入腿归 shell）。 */
    | 'edit-nickname'
    /** `[WXG-T-1335 P3-C4]` 咪豆双套切换行（暖绒三花 / 绘本萌猫循环；写入腿归 shell）。 */
    | 'cycle-cat-style';

/** 宿主投影：设置弹窗与暂停面板的同名字段子集（结构兼容，⛔ 不复制对象）。 */
export interface SettingsContentData {
    readonly bgmMuted: boolean;
    readonly sfxMuted: boolean;
    readonly reduceMotion: boolean;
    readonly largeText: boolean;
    readonly vibrate: boolean;
    readonly debugInfo: boolean;
    readonly debugGuides: boolean;
    readonly debugPlaytest?: boolean;
    /** 宿主环境是否允许暴露调试入口（默认 true；false 时隐藏性能信息与 Debug 项）。 */
    readonly debugAllowed?: boolean;
    /**
     * `[WXG-T-434]` E4 幽灵符号开关。**可选**：缺省 = 关（旧夹具免填；
     * 判读一律用真值判断，⛔ 不写 `=== false`）。
     */
    readonly ghostSymbol?: boolean;
    /**
     * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选开关。**可选**：缺省 = **开**
     * （判读用 `data.smartAutoSelect !== false`，⛔ 不写 `=== true`——旧夹具免填即得默认开）。
     */
    readonly smartAutoSelect?: boolean;
    /**
     * `[WXG-T-1265]` 玩家昵称（清洗后只读投影；**可选**：缺省 / 空串 ⇒ 行提示显「点击设置昵称」，
     * 旧夹具免填）。判读一律真值，⛔ 不写 `=== ''`。
     */
    readonly nickname?: string;
    readonly beadStyle: string;
    readonly beadSize: BeadSizeKind;
    readonly skinId: string;
    /** `[WXG-T-1335 P3-C4]` 当前咪豆双套（`'cycle-cat-style'` 行文案数据源；可选，缺省判读 = 暖绒三花）。 */
    readonly catStyleSet?: ShopCatStyleSet;
    /** 当前按住的钮（只读；无则 `null`）。 */
    readonly pressed?: { readonly id: string } | null;
}

export interface SettingsBox {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

export interface SettingsButton {
    readonly id: SettingsAction;
    readonly box: SettingsBox;
}

/**
 * 内容块**列几何单源**（WXG-T-363）：设置弹窗与装扮馆卡区共读这一套列宽/列间/内缩，
 * ⛔ 第二套列宽（`view/skins-content.ts::skinCardBoxes` 是本件之外唯一的消费者）。
 * 列宽 248 的由来是旧 600×820 纸面板；木牌宽 581 ⇒ 列宽 238.5（⛔ 顺手改 `sideInset` / `colGap`）。
 */
export const SETTINGS_GRID = Object.freeze({
    /** 行首内缩（左右同值 ⇒ 行宽 = plate.w − 2×本值）。Figma cell 509 宽 ⇒ (581−509)/2 = 36。 */
    sideInset: 36,
    /** 列间距（单列后不参与布局，保留给共读的装扮馆卡区列宽公式）。 */
    colGap: 24,
    /** 列数（Figma `设置列表` = 单列 cell）。 */
    cols: 1,
    /** 行距（Figma cell pitch 150 − 高 138）。 */
    rowGap: 12,
    /** 单行 cell 高（Figma `设置项cell` 509×138）。 */
    rowH: 138,
    /**
     * `[WXG-T-1220 §3.2-4]` 可视窗由 tall 模版 `content`（509×794）派生：顶缘下缩
     * `viewTopPad` 留呼吸（⛔ 压标题字面），底部预留 `footerReserve` 给「关于·版本」
     * 页脚（在线导入固定钮画在窗外、不随内容滚）。
     */
    viewTopPad: 8,
    footerReserve: 44,
    /**
     * 版本胶囊中线距木牌底（Figma `版本信息` y 1130..1170 ⇒ 中线 1150，木牌底 1210 ⇒ 60）。
     * 胶囊 300×40 居中，⛔ 不注册热区。
     */
    footerFromBottom: 60,
});

/**
 * 菜单变体顺序：**10 钮 = 单列 10 行**（Figma 设置列表 cell 顺序；Debug 位于末行）。
 * ⚠ 改动顺序会重排设置弹窗的按钮位置与金样本 ⇒ 需同批重抓夹具。
 * `[WXG-T-934]` v1.8：幽灵符号随暂停面板去设置化迁入本表；末行 = Debug（dev/QA 工具）。
 * 2026-11-14：震动前移到大字号之前（Figma 同步）。
 * `[WXG-T-943]` 用户令「设置里面皮肤选项不需要」⇒ `cycle-skin` 行退场（换肤唯一入口 = 顶栏装扮馆）。
 */
const MENU_ORDER: readonly SettingsAction[] = [
    'toggle-bgm',
    'toggle-sfx',
    'toggle-reduce-motion',
    'toggle-vibrate',
    'toggle-large-text',
    'toggle-debug-info',
    'cycle-bead-style',
    'cycle-bead-size',
    'toggle-ghost-symbol',
    'toggle-smart-auto-select',
    // `[WXG-T-1265]` 玩家昵称行（新行索引 10；可视窗 scroll=0 时落在窗外 ⇒ 金样本零漂移）。
    'edit-nickname',
    // `[WXG-T-1335 P3-C4]` 咪豆双套行（索引 11；scroll=0 时落在视窗外 ⇒ 既有金样本零漂移）。
    'cycle-cat-style',
    'toggle-debug-guides',
    'toggle-debug-playtest',
];

/**
 * 设置动作**全集**（= 排布表；保留 `isSettingsAction` 作为 type guard，
 * ⛔ 不得再从暂停面板另开一份排布表）。
 */
const ACTION_SET: ReadonlySet<string> = new Set<string>(MENU_ORDER);
const DEBUG_ACTIONS: ReadonlySet<string> = new Set<string>([
    'toggle-debug-info',
    'toggle-debug-guides',
    'toggle-debug-playtest',
]);

export function isSettingsAction(id: string): id is SettingsAction {
    return ACTION_SET.has(id);
}

/**
 * 菜单版式：按钮从**可视窗上缘**往下排（单列、行距 12）。
 * `[WXG-T-1220 §3.2-4]` 行盒直接取自 {@link settingsContentViewport}（模版 `content` 单源，
 * 不再接 plate 入参）。`includeDebug = false`（release 环境）时略过调试条目且不留空槽。
 */
export function settingsContentButtons(includeDebug = true): SettingsButton[] {
    const vp = settingsContentViewport();
    const rowW = vp.w;
    const rowX = vp.x;
    const topY = vp.y + vp.h - SETTINGS_GRID.rowH;
    const out: SettingsButton[] = [];
    let row = 0;
    for (let i = 0; i < MENU_ORDER.length; i++) {
        const id = MENU_ORDER[i]!;
        if (!includeDebug && DEBUG_ACTIONS.has(id)) continue;
        out.push({
            id,
            box: {
                x: rowX,
                y: topY - row * (SETTINGS_GRID.rowH + SETTINGS_GRID.rowGap),
                w: rowW,
                h: SETTINGS_GRID.rowH,
            },
        });
        row += 1;
    }
    return out;
}

/**
 * `[WXG-T-935]` 中间可视窗（内容裁剪 / 命中 / 滚动同读这一个框）。
 * `[WXG-T-1220 §3.2-4]` 直接以 tall 模版 `content`（509×794）为基准：顶留 8px 呼吸、
 * 底扣页脚 44px ⇒ 窗高 742；同参同引用（dialog 布局层按 `liveDesignHeight()` 缓存）。
 */
export function settingsContentViewport(): SettingsBox {
    const c = computeDialogLayout('tall', 0, true).content;
    return {
        x: c.x,
        y: c.y + SETTINGS_GRID.footerReserve,
        w: c.w,
        h: c.h - SETTINGS_GRID.viewTopPad - SETTINGS_GRID.footerReserve,
    };
}

/** 内容区 cell 纵向总高（行高 + 行距）。 */
export function settingsContentHeight(includeDebug = true): number {
    const visibleCount = includeDebug ? MENU_ORDER.length : MENU_ORDER.length - DEBUG_ACTIONS.size;
    const rows = Math.ceil(visibleCount / SETTINGS_GRID.cols);
    return rows * SETTINGS_GRID.rowH + (rows - 1) * SETTINGS_GRID.rowGap;
}

/** 最大滚动量；内容不超窗 ⇒ 0（此时手势被钳住、滚动条不画）。 */
export function settingsScrollMax(includeDebug = true): number {
    return Math.max(0, settingsContentHeight(includeDebug) - settingsContentViewport().h);
}

/**
 * 档位文案单源（菜单设置弹窗）。
 * 风格 / 尺寸 / 皮肤名走各自注册表（⛔ 不写死款数，U16=甲）。
 */
export function settingsContentLabel(id: SettingsAction, data: SettingsContentData): string {
    switch (id) {
        case 'toggle-bgm':
            return `音乐  ${data.bgmMuted ? '关' : '开'}`;
        case 'toggle-sfx':
            return `音效  ${data.sfxMuted ? '关' : '开'}`;
        case 'toggle-reduce-motion':
            return `减弱动效  ${data.reduceMotion ? '开' : '关'}`;
        case 'toggle-large-text':
            return `大字号  ${data.largeText ? '开' : '关'}`;
        case 'toggle-vibrate':
            return `震动  ${data.vibrate ? '开' : '关'}`;
        case 'toggle-debug-info':
            return `性能信息  ${data.debugInfo ? '开' : '关'}`;
        case 'cycle-bead-style':
            return `珠子风格  ${beadStyleLabel(data.beadStyle)}`;
        case 'cycle-bead-size':
            return `豆子尺寸  ${BEAD_SIZE_LABELS[data.beadSize] ?? data.beadSize}`;
        case 'cycle-skin':
            return `皮肤  ${skinLabel(data.skinId)}`;
        case 'cycle-cat-style':
            return `镇店咪豆  ${data.catStyleSet === 'style5' ? '绘本萌猫' : '暖绒三花'}`;
        case 'toggle-debug-guides':
            return `Debug  ${data.debugGuides ? '开' : '关'}`;
        case 'toggle-debug-playtest':
            return `试玩全开  ${data.debugPlaytest ? '开' : '关'}`;
        case 'toggle-ghost-symbol':
            return `幽灵符号  ${data.ghostSymbol ? '开' : '关'}`;
        case 'toggle-smart-auto-select':
            return `智能续选  ${data.smartAutoSelect !== false ? '开' : '关'}`;
        case 'edit-nickname':
            return `玩家昵称  ${data.nickname !== undefined && data.nickname !== '' ? data.nickname : '点击设置昵称'}`;
    }
}

/**
 * `[WXG-T-938]` 设置钮 normal 态 = **选关页底部「关闭」钮同款厚木高光底板**。
 *
 * 底板 `MENU_TEXTURES.btnSettings` = 从 `ui_level_select_close@2x` 派生的**无字** 9-slice
 * （235×210、capX 70；中段取无字木面横向交叉淡化，脚本
 * `design/ai-workflows/derive-settings-btn-9slice.py`）⇒ 厚边 / 木纹 / 高光与选关关闭钮同源。
 * 文字仍程序化（关闭钮的字烘死在图里，11 个档位文案无法复用）⇒ 米白字压深棕投影。
 * 按下：同几何 + `pressOffset` 位移，再叠一层深棕半透明压暗（源图无按下态）。
 * 缺图腿：① 新底板未就绪 ⇒ 退回已进包的 `MENU_TEXTURES.btnWood` 9-slice（过渡，Cocos 端
 * 在 `.meta`/构建补齐前走这条）；② 连 `btnWood` 也无（无宿主注册表 / 单测）⇒ 程序化木钮。
 */
export function drawSettingsWoodButton(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    font: string,
    pressed = false,
): void {
    if (menuBitmapReady(MENU_TEXTURES.btnSettings)) {
        builder.blit(MENU_TEXTURES.btnSettings, x, y, w, h, {
            fx: nineSliceFx(SETTINGS_BTN_SLICE.capX),
        });
        if (pressed) {
            builder.rect(x, y, w, h, { fill: withAlpha(palette.shadowInk, 0.18), radius: 18 });
        }
        if (text !== '') builder.text(x + w / 2, y + h / 2, text, {
            fill: palette.woodText,
            font,
            align: 'center',
            baseline: 'middle',
            shadow: {
                color: withAlpha(palette.shadowInk, 0.55),
                offsetX: 0,
                offsetY: -2,
                blur: 2,
            },
        });
        return;
    }
    drawButton(builder, palette, x, y, w, h, 'wood', 16, text, font, pressed, false);
}

/**
 * 设置项 cell 的组成（Figma `设置项cell` 语义）：名称 / 提示 / 图标 / 开关。
 * `toggle` = `null` ⇒ 无开关（珠子风格 / 豆子尺寸：值写进提示行）。
 * `[WXG-T-943]` 用户令：Debug / 幽灵符号 / 性能信息**不要第二行**；减弱动效第二行改为作用说明。
 */
export interface SettingsCellParts {
    readonly name: string;
    readonly hint: string;
    readonly toggle: boolean | null;
    readonly icon: 'settingsIconMusic' | 'settingsIconSound' | 'settingsIconMotion' | 'settingsIconVibrate' | null;
}

const ON_OFF = (on: boolean): string => (on ? '开' : '关');

export function settingsCellParts(id: SettingsAction, data: SettingsContentData): SettingsCellParts {
    switch (id) {
        case 'toggle-bgm':
            return { name: '音乐', hint: '启用后，播放应用中的背景音乐', toggle: !data.bgmMuted, icon: 'settingsIconMusic' };
        case 'toggle-sfx':
            return { name: '音效', hint: '启用后，播放应用中的提示音', toggle: !data.sfxMuted, icon: 'settingsIconSound' };
        case 'toggle-reduce-motion':
            return { name: '减弱动效', hint: '启用后，减少界面动效', toggle: data.reduceMotion, icon: 'settingsIconMotion' };
        case 'toggle-vibrate':
            return { name: '震动', hint: '启用后，接收提醒时设备会震动', toggle: data.vibrate, icon: 'settingsIconVibrate' };
        case 'toggle-large-text':
            return { name: '大字号', hint: `当前：${ON_OFF(data.largeText)}`, toggle: data.largeText, icon: null };
        case 'toggle-debug-info':
            return { name: '性能信息', hint: '', toggle: data.debugInfo, icon: null };
        case 'cycle-bead-style':
            return { name: '珠子风格', hint: `当前：${beadStyleLabel(data.beadStyle)}`, toggle: null, icon: null };
        case 'cycle-bead-size':
            return { name: '豆子尺寸', hint: `当前：${BEAD_SIZE_LABELS[data.beadSize] ?? data.beadSize}`, toggle: null, icon: null };
        case 'toggle-ghost-symbol':
            return { name: '幽灵符号', hint: '', toggle: !!data.ghostSymbol, icon: null };
        case 'toggle-smart-auto-select':
            return { name: '智能续选', hint: '落子取回后自动预选下家', toggle: data.smartAutoSelect !== false, icon: null };
        // `[WXG-T-1265]` 玩家昵称行：`toggle = null` ⇒ 整行可点（非开关行，与风格/尺寸同族）。
        case 'edit-nickname':
            return { name: '玩家昵称', hint: data.nickname !== undefined && data.nickname !== '' ? data.nickname : '点击设置昵称', toggle: null, icon: null };
        case 'cycle-skin':
            return { name: '皮肤', hint: `当前：${skinLabel(data.skinId)}`, toggle: null, icon: null };
        // `[WXG-T-1335 P3-C4]` 咪豆双套行：`toggle = null` ⇒ 整行可点（与风格/尺寸同族）。
        case 'cycle-cat-style':
            return { name: '镇店咪豆', hint: data.catStyleSet === 'style5' ? '当前：绘本萌猫' : '当前：暖绒三花', toggle: null, icon: null };
        case 'toggle-debug-guides':
            return { name: 'Debug', hint: '', toggle: data.debugGuides, icon: null };
        case 'toggle-debug-playtest':
            return { name: '试玩全开', hint: '全关解锁 + 宽时间', toggle: !!data.debugPlaytest, icon: null };
    }
}

/** `[WXG-T-943]` 有右侧开关的动作（整行不可点，只有开关热区生效）。 */
const TOGGLE_ACTIONS: ReadonlySet<string> = new Set<string>([
    'toggle-bgm',
    'toggle-sfx',
    'toggle-reduce-motion',
    'toggle-vibrate',
    'toggle-large-text',
    'toggle-debug-info',
    'toggle-ghost-symbol',
    'toggle-smart-auto-select',
    'toggle-debug-guides',
    'toggle-debug-playtest',
]);

export function isToggleAction(id: string): boolean {
    return TOGGLE_ACTIONS.has(id);
}

/**
 * Figma cell 内部几何（相对 cell 左上，单位设计 px）：图标框 (26,28,74×78)、名称 (124,34)、
 * 提示 (124,108)、开关 (371,26,115×65)。
 * `[WXG-T-942]` 图标件补烘 6px 透明边 + 投影（画布 +12）⇒ 图标框同步放大到 74×78 保持图标视觉尺寸。
 * `[WXG-T-943]` 用户令「第二行文字与开关按钮有冲突，开关往上、文字往下」⇒ 开关 33→26、提示 102→108。
 */
const CELL_ICON = { x: 26, y: 28, w: 74, h: 78 } as const;
const CELL_NAME_X = 124;
const CELL_NAME_CY = 60.5; // 名称框 34..87 中线
const CELL_HINT_CY = 108; // 提示行中线（与开关上下错开）
const CELL_TOGGLE = { x: 371, y: 26, w: 115, h: 65 } as const;

/**
 * `[WXG-T-943]` 开关热区：视觉 115×65 扩到 115×88（TOUCH_MIN 地板），中心与视觉开关一致。
 * 有开关的 cell 只有这块热区可点，整行不响应、不亮按下态。
 */
export function settingsToggleHitBox(cell: SettingsBox): SettingsBox {
    const cy = cell.y + cell.h - CELL_TOGGLE.y - CELL_TOGGLE.h / 2;
    const h = Math.max(CELL_TOGGLE.h, 88);
    return { x: cell.x + CELL_TOGGLE.x, y: cy - h / 2, w: CELL_TOGGLE.w, h };
}

/** 图标按框内等比缩放（Figma FIT）。原图尺寸 = 补投影后的 @2x PNG 像素（原尺寸 + 12）。 */
const ICON_SRC: Readonly<Record<NonNullable<SettingsCellParts['icon']>, { w: number; h: number }>> = {
    settingsIconMusic: { w: 109, h: 115 },
    settingsIconSound: { w: 116, h: 105 },
    settingsIconMotion: { w: 114, h: 125 },
    settingsIconVibrate: { w: 125, h: 127 },
};

/**
 * 画一个设置项 cell（Figma `设置项cell`）：木钮底板 + 图标 + 名称 + 提示 + 开关。
 * 位图未就绪的部件各自降级（不画图标 / 程序化开关），不影响文字与热区。
 * `[WXG-T-1220]` `x/y/w/h` 为**静止态设计坐标**；传入 `geo`（弹入弹出帧）⇒ 落笔前全点
 * 经 `frame*` 同比换算（K-186）；缺省恒等帧 ⇒ 命令流与旧实现逐字一致。
 */
export function drawSettingsCell(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    data: SettingsContentData,
    id: SettingsAction,
    x: number,
    y: number,
    w: number,
    h: number,
    pressed: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const parts = settingsCellParts(id, data);
    const hasToggle = parts.toggle !== null;
    // `[WXG-T-943]` 有开关的行整行不亮按下态（只有开关热区可点）；无开关的循环行保持整行按压。
    drawSettingsWoodButton(
        builder, palette,
        frameX(geo, x), frameY(geo, y), frameLen(geo, w), frameLen(geo, h),
        '', frameFont(geo, UI_FONT.button), hasToggle ? false : pressed,
    );
    if (parts.icon !== null) {
        const tex = MENU_TEXTURES[parts.icon];
        if (menuBitmapReady(tex)) {
            const src = ICON_SRC[parts.icon];
            const s = Math.min(CELL_ICON.w / src.w, CELL_ICON.h / src.h);
            const iw = src.w * s;
            const ih = src.h * s;
            const ix = x + CELL_ICON.x + (CELL_ICON.w - iw) / 2;
            const iy = y + h - CELL_ICON.y - CELL_ICON.h + (CELL_ICON.h - ih) / 2;
            builder.blit(tex, frameX(geo, ix), frameY(geo, iy), frameLen(geo, iw), frameLen(geo, ih));
        }
    }
    // `[WXG-T-943]` 用户令「文字和 icon 的阴影效果不够立体」⇒ 名称投影加深 + 右下偏移更大。
    const shadow = { color: withAlpha(palette.shadowInk, 0.95), offsetX: 3, offsetY: -4, blur: 3 };
    builder.text(frameX(geo, x + CELL_NAME_X), frameY(geo, y + h - CELL_NAME_CY), parts.name, {
        fill: palette.woodText,
        font: frameFont(geo, UI_FONT.settingsName),
        align: 'left',
        baseline: 'middle',
        shadow,
    });
    if (parts.hint !== '') {
        builder.text(frameX(geo, x + CELL_NAME_X), frameY(geo, y + h - CELL_HINT_CY), parts.hint, {
            fill: withAlpha(palette.woodText, 0.94),
            font: frameFont(geo, UI_FONT.settingsHint),
            align: 'left',
            baseline: 'middle',
            shadow: { color: withAlpha(palette.shadowInk, 0.8), offsetX: 2, offsetY: -3, blur: 2 },
        });
    }
    if (parts.toggle !== null) drawSettingsToggle(builder, palette, parts.toggle, x, y, h, pressed, geo);
}

/** 开关：位图就绪 ⇒ 开 / 关整图；否则程序化（圆角轨 + 圆钮）。按下只压暗开关本身。 */
function drawSettingsToggle(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    on: boolean,
    x: number,
    y: number,
    h: number,
    pressed: boolean,
    geo: ModalFrameGeometry,
): void {
    const { w, h: th } = CELL_TOGGLE;
    const tx = frameX(geo, x + CELL_TOGGLE.x);
    const ty = frameY(geo, y + h - CELL_TOGGLE.y - th);
    const tw = frameLen(geo, w);
    const tH = frameLen(geo, th);
    const tex = on ? MENU_TEXTURES.settingsToggleOn : MENU_TEXTURES.settingsToggleOff;
    if (menuBitmapReady(tex)) {
        builder.blit(tex, tx, ty, tw, tH);
    } else {
        builder.rect(tx, ty, tw, tH, { fill: on ? palette.success : withAlpha(palette.shadowInk, 0.7), radius: tH / 2 });
        const r = tH / 2 - frameLen(geo, 4);
        const cx = on ? tx + tw - tH / 2 : tx + tH / 2;
        builder.circle(cx, ty + tH / 2, r, { fill: palette.woodText });
    }
    if (pressed) builder.rect(tx, ty, tw, tH, { fill: withAlpha(palette.shadowInk, 0.16), radius: tH / 2 });
}

/**
 * 画内容块（设置项 cell 列表）；非设置动作（关闭 / 在线导入）由调用方自己画。
 *
 * `[WXG-T-935]` `scroll` = 已上滚的设计 px（内容整体上移）；传 `viewport` 时只跳过**完全在窗外**的行
 * ——半露行照常整行画，裁切由调用方发 `builder.clip(viewport)` 承担（`[ADR-0037]` 逐容器裁切）。
 * `[WXG-T-1220]` `geo` = 模版动效帧几何（缺省恒等）；窗外裁剪判定用**静止态**坐标，落笔才换算。
 */
export function drawSettingsContent(
    builder: RenderModelBuilder,
    data: SettingsContentData,
    palette: BeadsPalette,
    buttons: readonly { readonly id: string; readonly box: SettingsBox }[],
    scroll = 0,
    viewport?: SettingsBox,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const vBottom = viewport ? viewport.y : 0;
    const vTop = viewport ? viewport.y + viewport.h : 0;
    for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i]!;
        if (!isSettingsAction(b.id)) continue;
        if (data.debugAllowed === false && DEBUG_ACTIONS.has(b.id)) continue;
        const pressed = data.pressed?.id === b.id;
        // `[WXG-T-943]` 有开关的行整行不响应 ⇒ 既不亮按下态，也不做按下位移；只有开关自身压暗。
        const sink = pressed && !isToggleAction(b.id) ? pressOffset(pressed, data.reduceMotion) : 0;
        // 滚动量 > 0 ⇒ 内容上移（手指上拖 → 露出下方行）；命中换算见 `hitTestMeta` 的 `y - scroll`。
        const y = b.box.y + sink + scroll;
        // 完全在窗外 ⇒ 不落笔（省绘制）；半露行照画，窗外部分由 `clip` 裁掉。
        if (viewport && (y >= vTop || y + b.box.h <= vBottom)) continue;
        drawSettingsCell(builder, palette, data, b.id, b.box.x, y, b.box.w, b.box.h, pressed, geo);
    }
}

/**
 * `[WXG-T-497]` 设置页脚 = 版本号唯一落点（用户 2026-10-29：「版本信息放到设置里 / 关于信息」）。
 * 主菜单屏底那份已随本批删除 ⇒ 全局不再有第二处版本号。
 * 只读信息行：**不注册热区**，也不参与任何开关/循环。
 *
 * `[WXG-T-940]` 用户令「调整字号位置字色，提示内容符合标准版本信息格式」⇒
 * 文案 `版本 vX.Y.Z · 演示版`（`version_label` 原样，发布腿仍会剥后缀）；字号 22（`UI_FONT.cell`，
 * 版本行属元数据、不占正文 E1 档）；字色 `woodText` 90%（`textDim` 在木面仅 ≈1.8:1，实测不可读）；
 * 中线上移到 `footerFromBottom 34` 避开木牌底缘厚边。
 */
export function drawSettingsAbout(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    plate: SettingsBox,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    // 胶囊 300×40（Figma `版本信息 259:134`）：统一用 9s 内容框底 + 居中纯字体（22px）。
    const pw = 300;
    const ph = 40;
    const px = frameX(geo, plate.x + (plate.w - pw) / 2);
    const py = frameY(geo, plate.y + SETTINGS_GRID.footerFromBottom - ph / 2);
    const gw = frameLen(geo, pw);
    const gh = frameLen(geo, ph);
    drawWoodContentFrame(builder, px, py, gw, gh);
    builder.text(px + gw / 2, py + gh / 2, `版本 ${COPY_TOKENS.version_label}`, {
        fill: withAlpha(WOOD_CONTENT_TEXT, 0.92),
        font: frameFont(geo, UI_FONT.cell),
        align: 'center',
        baseline: 'middle',
        shadow: { color: withAlpha(palette.shadowInk, 0.85), offsetX: 0, offsetY: -2, blur: 2 },
    });
}

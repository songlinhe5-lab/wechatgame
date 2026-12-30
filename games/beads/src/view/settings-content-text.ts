/**
 * 设置动作类型 + 档位文案 / cell 组成单源（自 `settings-content.ts` 外移，控行数棘轮）。
 * 纯只读映射：不持有状态、不碰绘制。
 */
import { BEAD_SIZE_LABELS, beadStyleLabel, type BeadSizeKind } from '../config/tuning/bead-style.js';
import type { ShopCatStyleSet } from '../config/tuning/menu-shop-cat.js';
import { skinLabel } from '../config/skins/registry.js';
import type { TableMatVariant } from '../config/skins/mat-variants.js';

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
    | 'cycle-cat-style'
    /** 玩家主动「重置游戏」：整行可点、无开关 ⇒ 弹二次确认窗，确认后清空全部数据并重启。 */
    | 'reset-game';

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
    /** 历史台面垫款型投影字段（仅保留旧档兼容，设置页已退场；可选，缺省 = `'a'`）。 */
    readonly matVariant?: TableMatVariant;
    /** `[WXG-T-1335 P3-C4]` 当前咪豆双套（`'cycle-cat-style'` 行文案数据源；可选，缺省判读 = 暖绒三花）。 */
    readonly catStyleSet?: ShopCatStyleSet;
    /** 当前按住的钮（只读；无则 `null`）。 */
    readonly pressed?: { readonly id: string } | null;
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
        case 'reset-game':
            return '重置游戏';
    }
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
            return { name: '试玩全开', hint: '全关 + 按钮全开 + 10000豆 + 宽时间', toggle: !!data.debugPlaytest, icon: null };
        case 'reset-game':
            return { name: '重置游戏', hint: '清空全部进度与设置，从头再来', toggle: null, icon: null };
    }
}

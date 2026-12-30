/**
 * 皮肤注册表（EP12-S8 · WXG-T-268 批 2；架构真源 = `games/beads/design/art/proposals/skin-system/arch.md` D1/D5
 * + `epics-beads-ep12.md` S8）。
 * ─────────────────────────────────────────────────────────────────────────────
 * **本表 = 玩家可选皮肤池的唯一真源**（判例 = `view/bead-styles/registry.ts` 同构）：
 * 注册即可见（`registeredSkins()` 同时服务设置钮计数与循环序）；**注册序 = 循环序 =
 * 池序**（S9 §8-15 判例），⛔ 随手 append 会改玩家可见循环序。
 *
 * **默认肤 = 注册序首位**（用户 2026-10-07 裁定 1：暖纸即默认）⇒ `DEFAULT_SKIN` 直引
 * 注册项本身（同 `DEFAULT_BEAD_STYLE` 判例：不存在「默认档掉出池而静默回退」的形态）。
 *
 * **皮肤 = 纯数据包**（arch.md D1 方案 A）：hex / 字符串字段，⛔ 不携带代码分支
 * （方案 C 已弃）；模块级 `Object.freeze`（⛔ 运行时 `Object.assign(DEFAULT_PALETTE, …)`
 * 全局突变禁令，L5 只读快照纪律）。作用域 = **UI 令牌族**（`tokens`）；珠色基色、
 * 几何、动效参数**不入肤**（arch.md D4 / §1.9.7①；本批 endpointCoeffs 通道不开放，
 * 归 T-267 批 2）。珠面与格面美术不动（EP12 范围铁律）⇒ 换肤生效帧内珠体族输出零变更。
 *
 * **运行时切换**（arch.md D5）：设置页 `cycle-skin` 选择器钮 → 写 `settings.skinId` →
 * 渲染链换 `palette` 实例引用；下一帧生效、零过渡（⛔ 不引入插值，styleId 先例）。
 * 未注册 id 的最后防线 = `skinById(id) ?? DEFAULT_SKIN`（读档层 `normalizeSettings`
 * 已逐字段降级，本防线由测试钉住，同 `styleById` 回落判例）。
 */
import { COOL_VIOLET_SKIN } from './cool-violet.js';
import { WARM_PAPER_SKIN } from './warm-paper.js';
import { DEFAULT_PALETTE, type BeadsPalette } from '../../view/palette.js';

/**
 * `[WXG-T-1330]` 静底台面键白名单（`worldview-bible §4.2` 低饱和静底红线；饱和度机械门禁口径见 spec §3.3）。
 * 新增台面垫只允许覆写本 9 枚键，其余 UI 令牌继承 {@link DEFAULT_PALETTE}。
 */
export const SKIN_SURFACE_TOKEN_KEYS = Object.freeze([
    'background',
    'panel',
    'panelBorder',
    'slot',
    'slotBorder',
    'slotDashed',
    'cardPressed',
    'cardDisabled',
    'cardDisabledBorder',
] as const);

/** `[WXG-T-1330]` 台面垫静底 HSV 饱和度上限（`S_hsv <= 0.12`）。 */
export const TABLE_MAT_MAX_HSV_SATURATION = 0.12;
/**
 * `[WXG-T-1330]` 台面垫静底 HSV 明度下限（`V >= 0.78`）。
 * 用户 2026-12-18 拍板：spec.md §3.2 已锁定 hex 中三枚 `slotDashed` 的 V 为 0.7882–0.7961，
 * 与 §3.3 原 `0.80` 冲突 ⇒ 放宽下限到 0.78（hex 与饱和度 ≤ 0.12 红线均不改；spec.md 待规划端同步）。
 */
export const TABLE_MAT_MIN_HSV_VALUE = 0.78;

/**
 * `[WXG-T-1446]` 台面垫程序化桌面质感标识（纯数据枚举，零逻辑分支；
 * 绘制实现见 `view/table-mat-surface.ts::drawTableMatSurface`，全部 `back: true` 落珠面下）。
 */
export type TableMatPattern =
    | 'none'
    | 'studio-grid'
    | 'sakura-linen'
    | 'celadon-weave'
    | 'walnut-plank'
    | 'winter-fleece'
    | 'gingham';

/**
 * 皮肤包数据结构（arch.md D1 字段表映射；本批只落地已裁字段——
 * `endpointCoeffs` / `beadStyleDefault` / `inkMap` 均未开放，**不预留**，
 * 与 bead-styles「未注册风格不得预留 styleId」同纪律）。
 */
/**
 * L2 灰阶底纹运行时乘法染色令牌（每套主题仅填此 7 枚色表，无需逐主题重绘全套位图；
 * 不改动 `palette.ts` 59 枚色表锁）。全部经 WCAG 2.1 AA（≥4.5:1）机械门禁校验。
 */
export interface SkinUiTintTokens {
    /** 托盘外框 / 道具卡外框 / 顶栏计时木牌乘法色。 */
    readonly woodFrameTint: string;
    /** 托盘内槽 / 内容框底面乘法色。 */
    readonly woodWellTint: string;
    /** 确认主钮 / 设置木钮 / 结算主钮乘法色。 */
    readonly btnConfirmTint: string;
    /** 取消次钮 / 结算次钮乘法色。 */
    readonly btnCancelTint: string;
    /** 道具卡亚麻内底 / 提示气泡乘法色。 */
    readonly woodLinenTint: string;
    /** 深色木面与主钮上的浅字色。 */
    readonly tintLightText: string;
    /** 浅色次钮与亚麻卡心上的深字色。 */
    readonly tintDarkText: string;
    /** `[WXG-T-1472]` 完成度进度条亮色填充与末端小珠色。 */
    readonly progressFillTint: string;
}

export interface BeadsSkin {
    /** 皮肤 id（持久化于 `settings.skinId`；studio 导出链 `levelDraft.skin` 引用同键）。 */
    readonly id: string;
    /** 玩家侧名（设置钮文案单源，⛔ 文案不写死款数——S9 §8-14 U16=甲判例）。 */
    readonly label: string;
    /** 桌面材质程序化纹理类型（默认暖纸为 `'none'`，保证历史金样零漂移）。 */
    readonly pattern: TableMatPattern;
    /** `[WXG-T-1453]` 台面垫氛围短句（10–14 字，确认页展示，纯表现字段）。 */
    readonly tagline: string;
    /** `[WXG-T-1453]` 海报画芯专属印章短语（4 字；默认暖纸为 `''` 零绘制）。 */
    readonly posterStamp: string;
    /** UI 令牌整实例（渲染链唯一消费面 = 现有 `BeadsPalette` 形参通道，不造第二套）。 */
    readonly tokens: BeadsPalette;
    /** L2 灰阶底纹乘法染色令牌与配套对比度锁定字色。 */
    readonly uiTint: SkinUiTintTokens;
}

// ─────────────── [WXG-T-1330 / WXG-T-1446] 5 款低饱和台面垫（仅覆写 9 枚静底键）───────────────

const SAKURA_LINEN_TOKENS: BeadsPalette = Object.freeze({
    ...DEFAULT_PALETTE,
    background: '#F7E3EA',
    panel: '#FDF5F7',
    panelBorder: '#EAD5DC',
    slot: '#FAF0F3',
    slotBorder: '#E3CCD4',
    slotDashed: '#D6BFC7',
    cardPressed: '#FAF0F3',
    cardDisabled: '#FAF0F3',
    cardDisabledBorder: '#EAD5DC',
});
const SAKURA_LINEN_UI_TINT: SkinUiTintTokens = Object.freeze({
    woodFrameTint: '#9B606B',
    woodWellTint: '#6E3F49',
    btnConfirmTint: '#A35666',
    btnCancelTint: '#FCF3F5',
    woodLinenTint: '#F6E6EB',
    tintLightText: '#FFF8F9',
    tintDarkText: '#4A232C',
    progressFillTint: '#F7B0C0',
});
export const SAKURA_LINEN_SKIN: BeadsSkin = Object.freeze({
    id: 'sakura-linen',
    label: '樱窗日光',
    pattern: 'sakura-linen',
    tagline: '午后窗光落樱，甜暖治愈手作台',
    posterStamp: '樱窗日光',
    tokens: SAKURA_LINEN_TOKENS,
    uiTint: SAKURA_LINEN_UI_TINT,
});

const CELADON_CLOTH_TOKENS: BeadsPalette = Object.freeze({
    ...DEFAULT_PALETTE,
    background: '#DCEFD9',
    panel: '#F3FAF2',
    panelBorder: '#CAE0C7',
    slot: '#EAF5E8',
    slotBorder: '#C3D9C0',
    slotDashed: '#B7CCB4',
    cardPressed: '#EAF5E8',
    cardDisabled: '#EAF5E8',
    cardDisabledBorder: '#CAE0C7',
});
const CELADON_CLOTH_UI_TINT: SkinUiTintTokens = Object.freeze({
    woodFrameTint: '#4D7B59',
    woodWellTint: '#32573C',
    btnConfirmTint: '#41764F',
    btnCancelTint: '#F2FAF3',
    woodLinenTint: '#E2F1E3',
    tintLightText: '#F5FFF6',
    tintDarkText: '#1D3B24',
    progressFillTint: '#9ED48A',
});
export const CELADON_CLOTH_SKIN: BeadsSkin = Object.freeze({
    id: 'celadon-cloth',
    label: '林间晴光',
    pattern: 'celadon-weave',
    tagline: '树影斑驳细麻，清新护眼午后桌',
    posterStamp: '林间晴光',
    tokens: CELADON_CLOTH_TOKENS,
    uiTint: CELADON_CLOTH_UI_TINT,
});

const WALNUT_LIGHT_TOKENS: BeadsPalette = Object.freeze({
    ...DEFAULT_PALETTE,
    background: '#DED4C6',
    panel: '#F9F4EC',
    panelBorder: '#D6CCC0',
    slot: '#F2EAE0',
    slotBorder: '#D0C6B8',
    slotDashed: '#CCC2B5',
    cardPressed: '#F2EAE0',
    cardDisabled: '#F2EAE0',
    cardDisabledBorder: '#D6CCC0',
});
const WALNUT_LIGHT_UI_TINT: SkinUiTintTokens = Object.freeze({
    woodFrameTint: '#6E4932',
    woodWellTint: '#472D1D',
    btnConfirmTint: '#7A4C2E',
    btnCancelTint: '#F3ECE2',
    woodLinenTint: '#EAE0D1',
    tintLightText: '#FFF7EB',
    tintDarkText: '#361E0F',
    progressFillTint: '#F0C37B',
});
export const WALNUT_LIGHT_SKIN: BeadsSkin = Object.freeze({
    id: 'walnut-light',
    label: '胡桃浅木垫',
    pattern: 'walnut-plank',
    tagline: '温润胡桃浅木，经典工坊质感',
    posterStamp: '木艺珍藏',
    tokens: WALNUT_LIGHT_TOKENS,
    uiTint: WALNUT_LIGHT_UI_TINT,
});

const WINTER_FLEECE_TOKENS: BeadsPalette = Object.freeze({
    ...DEFAULT_PALETTE,
    background: '#E2E4EC',
    panel: '#F5F6F9',
    panelBorder: '#D2D5E0',
    slot: '#EEF0F5',
    slotBorder: '#C9CBD6',
    slotDashed: '#BABDC9',
    cardPressed: '#EEF0F5',
    cardDisabled: '#EEF0F5',
    cardDisabledBorder: '#D2D5E0',
});
const WINTER_FLEECE_UI_TINT: SkinUiTintTokens = Object.freeze({
    woodFrameTint: '#5B6278',
    woodWellTint: '#3D4254',
    btnConfirmTint: '#566080',
    btnCancelTint: '#F2F4F8',
    woodLinenTint: '#E6E9F0',
    tintLightText: '#F7F9FC',
    tintDarkText: '#262B3A',
    progressFillTint: '#B8C4E8',
});
export const WINTER_FLEECE_SKIN: BeadsSkin = Object.freeze({
    id: 'winter-fleece',
    label: '冬夜暖绒灰',
    pattern: 'winter-fleece',
    tagline: '冬夜暖绒柔灰，静谧手作时光',
    posterStamp: '冬夜暖作',
    tokens: WINTER_FLEECE_TOKENS,
    uiTint: WINTER_FLEECE_UI_TINT,
});

const GINGHAM_LINEN_TOKENS: BeadsPalette = Object.freeze({
    ...DEFAULT_PALETTE,
    background: '#F2EEE5',
    panel: '#FAF8F2',
    panelBorder: '#E3DDD0',
    slot: '#F6F3EC',
    slotBorder: '#D9D2C4',
    slotDashed: '#CBC3B4',
    cardPressed: '#F6F3EC',
    cardDisabled: '#F6F3EC',
    cardDisabledBorder: '#E3DDD0',
});
const GINGHAM_LINEN_UI_TINT: SkinUiTintTokens = Object.freeze({
    woodFrameTint: '#8C6B4A',
    woodWellTint: '#5E442C',
    btnConfirmTint: '#8F643A',
    btnCancelTint: '#F8F5EE',
    woodLinenTint: '#EFEAE0',
    tintLightText: '#FFFBF2',
    tintDarkText: '#3E2A16',
    progressFillTint: '#F2C883',
});
export const GINGHAM_LINEN_SKIN: BeadsSkin = Object.freeze({
    id: 'gingham-linen',
    label: '格纹棉麻浅垫',
    pattern: 'gingham',
    tagline: '素雅格纹棉麻，清新田园桌布',
    posterStamp: '格纹手作',
    tokens: GINGHAM_LINEN_TOKENS,
    uiTint: GINGHAM_LINEN_UI_TINT,
});

/** `[WXG-T-1453]` 一期活跃注册池（单页 2×2；首位 = 默认肤，顺序冻结）。 */
const REGISTRY: readonly BeadsSkin[] = Object.freeze([
    WARM_PAPER_SKIN,
    COOL_VIOLET_SKIN,
    SAKURA_LINEN_SKIN,
    CELADON_CLOTH_SKIN,
]);

/** `[WXG-T-1453]` 全量已知皮肤（含二期预留 3 款，供 `BY_ID` 爷爷条款与 HSV 门禁使用）。 */
const ALL_SKINS: readonly BeadsSkin[] = Object.freeze([
    WARM_PAPER_SKIN,
    COOL_VIOLET_SKIN,
    SAKURA_LINEN_SKIN,
    CELADON_CLOTH_SKIN,
    WALNUT_LIGHT_SKIN,
    WINTER_FLEECE_SKIN,
    GINGHAM_LINEN_SKIN,
]);

const BY_ID: ReadonlyMap<string, BeadsSkin> = new Map(ALL_SKINS.map((s) => [s.id, s]));

/** 默认肤（直引注册项本身，不查表）。 */
export const DEFAULT_SKIN: BeadsSkin = WARM_PAPER_SKIN;
/** 默认肤 id 对外别名（存档层 / snapshot 初值用，⛔ 不得另写字面量）。 */
export const DEFAULT_SKIN_ID = WARM_PAPER_SKIN.id;

/** 一期活跃已注册皮肤（返回冻结数组，禁运行时增删）。 */
export function registeredSkins(): readonly BeadsSkin[] {
    return REGISTRY;
}

/** `[WXG-T-1453]` 全量已知皮肤（含二期预留 3 款，供 HSV 门禁与爷爷条款单测使用）。 */
export function allKnownSkins(): readonly BeadsSkin[] {
    return ALL_SKINS;
}

/** 一期活跃已注册 skinId 列表（设置钮计数 = `S9§8-19` 同形状：注册数 ≤ 1 ⇒ 钮不呈现）。 */
export function registeredSkinIds(): readonly string[] {
    return REGISTRY.map((s) => s.id);
}

/** 按 id 取皮肤（含二期预留爷爷条款）；未注册 ⇒ undefined（调用方负责降级，⛔ 不得静默回退他档）。 */
export function skinById(id: string): BeadsSkin | undefined {
    return BY_ID.get(id);
}

/** id → 玩家侧名；未注册 id 回落 id 本身（同 `beadStyleLabel` 判例，⛔ 不回落默认档名）。 */
export function skinLabel(id: string): string {
    return BY_ID.get(id)?.label ?? id;
}

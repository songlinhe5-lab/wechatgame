/**
 * 程序化 `VfxTheme` 光效主题与托盘皮肤注册表（`[WXG-T-1357]` Wave 4 · spec §2.1）。
 * ─────────────────────────────────────────────────────────────────────────────
 * **本表 = 玩家可选光效/托盘主题池的唯一真源**（同 `skins/registry.ts` / `bead-styles/registry.ts` 判例）：
 * 注册即可见；**注册序 = 池序**，⛔ 随手 append 会改装扮馆分页序。
 *
 * **纯数据包 + 0 PNG**：全部色值住本文件（唯一允许裸 hex 的数据表），对局渲染层只读本表；
 * `classic` 命中 `isClassic === true` 时 100% 走现网原分支（零漂移），本表色值仅供装扮馆预览卡。
 *
 * **静态红线**（由 `tests/vfx-theme-and-tray-skins.test.ts` 机械守）：内槽 `S_hsv ≤ 0.12`、
 * 光效主色 `S_hsv ≤ 0.60`、`CR(ink, trayInnerWell) ≥ 4.5:1`。
 */
export type VfxThemeId = 'classic' | 'warm-wood-origin' | 'window-sakura' | 'celadon-ripple' | 'gold-stardust';

export type VfxImpactStyle =
    | 'classic'
    | 'amber-bloom'
    | 'sakura-petal'
    | 'water-ripple'
    | 'gold-glint';

export interface VfxColorWaveBurstSpec {
    readonly maxMs: number;
    readonly starCount: number;
}

export interface VfxTrayVisualSpec {
    readonly outerTextureKey?: string;
    readonly innerTextureKey?: string;
}

export interface VfxFlightTrailSpec {
    readonly style: 'none' | 'warm-glow' | 'petal-drift' | 'water-drop' | 'gold-dust';
    readonly maxParticles: number;
}

export interface VfxAudioAccentSpec {
    readonly impactOverlayKey?: string;
    readonly comboOverlayKey?: string;
}

export interface VfxTheme {
    readonly id: VfxThemeId;
    readonly label: string;
    /** true = 经典原木现役档，渲染层走 100% 既有分支（零漂移）。 */
    readonly isClassic: boolean;
    readonly trayOuterFrame: string;
    readonly trayOuterBorder: string;
    readonly trayOuterHighlight: string;
    readonly trayInnerWell: string;
    readonly traySlotRing: string;
    readonly vfxAccent: string;
    readonly vfxGlow: string;
    readonly vfxSecondary: string;
    readonly ink: string;
    readonly stardustFlashOnly: boolean;
    readonly stardustFlashMaxMs: number;
    readonly tagline: string;
    readonly impactStyle: VfxImpactStyle;
    readonly colorWaveBurst: VfxColorWaveBurstSpec;
    readonly finaleTintRatio: number;
    /** 二期预留：专属托盘纹理键（一期省略）。 */
    readonly trayVisual?: VfxTrayVisualSpec;
    /** 二期预留：飞行珠轻尾迹配置（一期省略）。 */
    readonly flightTrail?: VfxFlightTrailSpec;
    /** 二期预留：主题叠加音效键（一期省略）。 */
    readonly audioAccent?: VfxAudioAccentSpec;
}

/** 默认档 id（存档初值 / 降级回落用，⛔ 不得另写字面量）。 */
export const DEFAULT_VFX_THEME_ID: VfxThemeId = 'classic';
/** 内槽哑光饱和度上限（`S_hsv ≤ 0.12`，防花哨内槽抢珠面）。 */
export const VFX_THEME_MAX_WELL_SATURATION = 0.12;
/** 光效主色饱和度上限（`S_hsv ≤ 0.60`）。 */
export const VFX_THEME_MAX_ACCENT_SATURATION = 0.6;
/** 墨色与内槽最小对比度（WCAG `≥ 4.5:1`）。 */
export const VFX_THEME_MIN_INK_CONTRAST = 4.5;
/** `gold-stardust` 专属星尘最长闪耀窗（ms）；`> 300` 立即 0 命令。 */
export const GOLD_STARDUST_FLASH_MAX_MS = 300;

const NO_COLOR_WAVE_BURST: VfxColorWaveBurstSpec = Object.freeze({ maxMs: 0, starCount: 0 });

const CLASSIC_VFX_THEME: VfxTheme = Object.freeze({
    id: 'classic',
    label: '经典原木',
    isClassic: true,
    trayOuterFrame: '#9C612B',
    trayOuterBorder: '#6B3E17',
    trayOuterHighlight: '#C88A4B',
    trayInnerWell: '#F1E8D8',
    traySlotRing: '#452408',
    vfxAccent: '#E6C06A',
    vfxGlow: '#F0D58C',
    vfxSecondary: '#D9A75A',
    ink: '#452408',
    stardustFlashOnly: false,
    stardustFlashMaxMs: 0,
    tagline: '经典木纹底槽与原版光效',
    impactStyle: 'classic',
    colorWaveBurst: NO_COLOR_WAVE_BURST,
    finaleTintRatio: 0,
});

const WARM_WOOD_ORIGIN_VFX_THEME: VfxTheme = Object.freeze({
    id: 'warm-wood-origin',
    label: '暖木原韵',
    isClassic: false,
    trayOuterFrame: '#A85A34',
    trayOuterBorder: '#6E341A',
    trayOuterHighlight: '#D68E64',
    trayInnerWell: '#F4EAE1',
    traySlotRing: '#522714',
    vfxAccent: '#E8A068',
    vfxGlow: '#F5C49B',
    vfxSecondary: '#DB9560',
    ink: '#4E2312',
    stardustFlashOnly: false,
    stardustFlashMaxMs: 0,
    tagline: '琥珀底槽 · 暖金双晕落子与琥珀礼花',
    impactStyle: 'amber-bloom',
    colorWaveBurst: NO_COLOR_WAVE_BURST,
    finaleTintRatio: 0.55,
});

const WINDOW_SAKURA_VFX_THEME: VfxTheme = Object.freeze({
    id: 'window-sakura',
    label: '晴窗樱落',
    isClassic: false,
    trayOuterFrame: '#B97A73',
    trayOuterBorder: '#7D4B45',
    trayOuterHighlight: '#D9A39C',
    trayInnerWell: '#F6ECEA',
    traySlotRing: '#4A2B26',
    vfxAccent: '#F2A0A8',
    vfxGlow: '#F6C2C7',
    vfxSecondary: '#E598A0',
    ink: '#4A2B26',
    stardustFlashOnly: false,
    stardustFlashMaxMs: 0,
    tagline: '樱木底槽 · 落子樱瓣飘散与樱粉礼花',
    impactStyle: 'sakura-petal',
    colorWaveBurst: NO_COLOR_WAVE_BURST,
    finaleTintRatio: 0.65,
});

const CELADON_RIPPLE_VFX_THEME: VfxTheme = Object.freeze({
    id: 'celadon-ripple',
    label: '青瓷水韵',
    isClassic: false,
    trayOuterFrame: '#5E8B82',
    trayOuterBorder: '#395C55',
    trayOuterHighlight: '#89B5AC',
    trayInnerWell: '#EBF2EE',
    traySlotRing: '#243D38',
    vfxAccent: '#78C2B4',
    vfxGlow: '#A5D9CF',
    vfxSecondary: '#68B2A4',
    ink: '#243D38',
    stardustFlashOnly: false,
    stardustFlashMaxMs: 0,
    tagline: '青瓷底槽 · 落子双圈涟漪与碧波扫光',
    impactStyle: 'water-ripple',
    colorWaveBurst: NO_COLOR_WAVE_BURST,
    finaleTintRatio: 0.65,
});

const GOLD_STARDUST_VFX_THEME: VfxTheme = Object.freeze({
    id: 'gold-stardust',
    label: '金箔星尘',
    isClassic: false,
    trayOuterFrame: '#8E6B32',
    trayOuterBorder: '#5C4118',
    trayOuterHighlight: '#C49E5A',
    trayInnerWell: '#F5EFE1',
    traySlotRing: '#3D280C',
    vfxAccent: '#EBC66C',
    vfxGlow: '#F4DC9A',
    vfxSecondary: '#D9B254',
    ink: '#3D280C',
    stardustFlashOnly: true,
    stardustFlashMaxMs: GOLD_STARDUST_FLASH_MAX_MS,
    tagline: '鎏金底槽 · 四角星芒落子与齐备星尘',
    impactStyle: 'gold-glint',
    colorWaveBurst: Object.freeze({ maxMs: GOLD_STARDUST_FLASH_MAX_MS, starCount: 6 }),
    finaleTintRatio: 0.7,
});

/** 注册序即池序（序 = `[classic, warm-wood-origin, window-sakura, celadon-ripple, gold-stardust]`）。 */
const REGISTRY: readonly VfxTheme[] = Object.freeze([
    CLASSIC_VFX_THEME,
    WARM_WOOD_ORIGIN_VFX_THEME,
    WINDOW_SAKURA_VFX_THEME,
    CELADON_RIPPLE_VFX_THEME,
    GOLD_STARDUST_VFX_THEME,
]);

/** 预计算 id 列表（冻结，零分配）。 */
const REGISTRY_IDS: readonly VfxThemeId[] = Object.freeze(REGISTRY.map((t) => t.id));

const BY_ID: ReadonlyMap<string, VfxTheme> = new Map(REGISTRY.map((t) => [t.id, t]));

/** 默认档（直引 `classic` 对象本身，不查表）。 */
export const DEFAULT_VFX_THEME: VfxTheme = CLASSIC_VFX_THEME;

/** 全部已注册光效主题（返回冻结数组，禁运行时增删）。 */
export function registeredVfxThemes(): readonly VfxTheme[] {
    return REGISTRY;
}

/** 已注册 id 列表（预计算冻结数组，热路径零分配）。 */
export function registeredVfxThemeIds(): readonly VfxThemeId[] {
    return REGISTRY_IDS;
}

/** 按 id 取主题；未注册 ⇒ undefined（调用方负责降级）。 */
export function vfxThemeById(id: string): VfxTheme | undefined {
    return BY_ID.get(id);
}

/** id → 玩家侧名；未注册 id 回落 id 本身（同 `skinLabel` 判例）。 */
export function vfxThemeLabel(id: string): string {
    return BY_ID.get(id)?.label ?? id;
}

/** 类型守卫：id 是否为已注册 `VfxThemeId`。 */
export function isRegisteredVfxThemeId(id: string): id is VfxThemeId {
    return BY_ID.has(id);
}

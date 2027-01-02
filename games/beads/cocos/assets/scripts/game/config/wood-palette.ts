/**
 * 木面控件色单源（装扮馆内容框 / 通用按钮 / 签到格 / 好友榜钮共用；`view/wood-controls.ts` 读取）。
 *
 * 落在 `config/` 而非 `view/palette.ts`：色表锁（`tests/bead-render.test.ts` ④，§1.9.7 ①）冻结了
 * `palette.ts` 的 hex 条数与指纹；本组是控件专用色，不进主色表。阴影墨经 `withAlpha` 派生、不写 `rgba()`。
 */
export const WOOD_CONTROL_INK = {
    contentBg: '#6B3D1B',
    contentBorder: '#F5C759',
    contentText: '#FDF6E2',
    /** 内容框/标题文字深投影墨（`TEXT_SHADOW_DARK` 专用；与按钮字影 `confirmTextShadow` 解耦，T-Fix-05）。 */
    contentTextShadow: '#3B1F08',
    shadowInk: '#2E1606',
    claimedShade: '#2E1606',
    btnDropShadow: '#1F0D03',
    // Figma 434:45 Type=Confirm, State=Normal
    confirmTop: '#BD7D40',
    confirmBg: '#9C612B',
    confirmBot: '#7A471F',
    confirmHighlight: '#F2C78F',
    confirmShadow: '#42210A',
    confirmStroke: '#47260D',
    confirmText: '#FFFAED',
    confirmTextShadow: '#3B1F08',
    // Figma 434:45 Type=Cancel, State=Normal（2026-12-11 统一为象牙白基调）
    cancelTop: '#FFFFFF',
    cancelBg: '#F7F3ED',
    cancelBot: '#E9E2D6',
    cancelHighlight: '#FFFFFF',
    cancelShadow: '#CFC4B4',
    cancelStroke: '#7A5C3D',
    cancelText: '#452408',
    // Figma 434:45 Type=Confirm, State=Highlight
    confirmHiTop: '#FACC57',
    confirmHiMid: '#E5A62E',
    confirmHiBot: '#C27D1A',
    confirmHiLight: '#FFF5C7',
    confirmHiShadow: '#8C540D',
    confirmHiStroke: '#FFEDA8',
    confirmHiGlow: '#FAC747',
    // Figma 434:45 Type=Cancel, State=Highlight（象牙白高亮态）
    cancelHiTop: '#FFFFFF',
    cancelHiMid: '#FCF7EA',
    cancelHiBot: '#F1E5C8',
    cancelHiLight: '#FFFFFF',
    cancelHiShadow: '#D6C7A8',
    cancelHiStroke: '#FAD161',
    cancelHiGlow: '#F5C752',
    yellowFill: '#FFD640',
    yellowStroke: '#FFE880',
    // 置灰态（灰度去饱和）
    confirmDisabledTop: '#8C8C8C',
    confirmDisabledBg: '#6F6F6F',
    confirmDisabledBot: '#535353',
    confirmDisabledHighlight: '#C9C9C9',
    confirmDisabledShadow: '#2A2A2A',
    confirmDisabledStroke: '#2E2E2E',
    confirmDisabledText: '#E8E8E8',
    confirmDisabledTextShadow: '#2B2B2B',
    cancelDisabledTop: '#F5F5F5',
    cancelDisabledBg: '#EEEEEE',
    cancelDisabledBot: '#DFDFDF',
    cancelDisabledHighlight: '#FFFFFF',
    cancelDisabledShadow: '#C2C2C2',
    cancelDisabledStroke: '#666666',
    cancelDisabledText: '#6E6E6E',
    // ── [WXG-T-1246] 对话框中间内容区暖木色 token（spec `beads-dialog-content-menu §3.1`；包 1 + 包 2 共用）。
    // 仅控件专用色，⛔ 不进 `view/palette.ts` 主色表（色表锁冻结 hex 条数与指纹）。
    /** 拼豆装裱暖亚麻内衬底（展厅 / 纪念卡 / 每日挑战画芯）。 */
    linenBg: '#EFE2C9',
    /** 暖亚麻内衬细描边。 */
    linenBorder: '#C7AE85',
    /** 浅底 / 标签深胡桃墨色（亚麻上的正文）。 */
    linenText: '#5A3416',
    /** 暗胡桃木凹槽子卡 / 规则条 / 未选 Tab / 通关奇数行底。 */
    walnutInset: '#4B2810',
    /** 暗胡桃木凹槽柔描边 / 未点亮星 / 分隔线。 */
    walnutInsetBorder: '#8D5B2B',
    /** 通关画面偶数行暖胡桃木交替底（包 2 复用）。 */
    walnutRowAlt: '#5C3315',
    /** 内容框内水平细分隔线。 */
    walnutDivider: '#8D5B2B',
    /** 激活态木质 Tab / 选中材质胶囊高亮底。 */
    amberTabTop: '#D98E34',
    /** 激活态木质 Tab 底段（或按下暗档）。 */
    amberTabBot: '#B4691E',
    /** 激活态暖金描边。 */
    amberTabBorder: '#F5C759',
    /** 暗木面次级奶油说明字（高对比度，替代 `pal.text`）。 */
    warmCreamSub: '#E6CFA8',
    /** 暖金重点数值 / 里程碑奖励 / 章名强调色。 */
    goldAccent: '#FFD65A',
    /** 暗木面高对比柔珊瑚红（体力 0/5 读数）。 */
    dangerText: '#FF7C6B',
} as const;

/**
 * 对局页方案 D 暖木作坊风色单源（`view/play-page.ts` 专用；与 Figma `770:131` / `770:309` /
 * `777:119..121` 同源）。落 `config/` 而非 `view/palette.ts`：同 `WOOD_CONTROL_INK` 的理由——
 * 色表锁（`tests/bead-render.test.ts` ④，§1.9.7 ①）冻结 `palette.ts` 的 hex 条数与指纹；
 * 本组是对局页专用色，⛔ 跨模块消费（判据 = 用户 2026-12-12 裁定「视图模块专用色值上收同族
 * 模块常量而非迁色板」，`§3` 门的色值家 = `palette.ts` ∪ `config/`，先例即本文件）。
 */
export const PLAY_PLAN_D_TOKENS = {
    /** 9-slice 外框/胶囊四角黄铜铆钉面。 */
    brassRivet: '#D9A24E',
    /** 底槽内框凹槽实底（深胡桃）。 */
    trayInnerBg: '#5E3619',
    /** 镂空描边文字的外描边（奶油高光轮廓，衬托暗色填充与浅底分离）。 */
    hollowStroke: '#FFF7E6',
    /** 镂空描边文字的暗色填充（深胡桃，避免浅色填充与米白底混融模糊）。 */
    hollowFill: '#5E3619',
    /** 告急态木牌底（红染）。 */
    urgentWoodBg: '#B82527',
    /** 告急态木牌顶高光（红染）。 */
    urgentHighlight: '#FFA8A8',
    /** 告急态木牌描边 / 铆钉描边（深红墨）。 */
    urgentStroke: '#4A0E0E',
    /** 告急态辉光（绘制函数只经 `withAlpha` 消费）。 */
    urgentGlow: '#FF3B30',
    /** 闹钟图标面（米黄实体）——⛔ 在绘制函数里写字面色。 */
    clockIconFill: '#FFF4DA',
    /** 告急态计时读数（象牙白实体，与 `confirmText` 区分档）。 */
    urgentTimerText: '#FFFFFF',
    /** 未解锁预览行渐变蒙版基色（深胡桃，与 `trayInnerBg` 同族更深一档）。 */
    previewMask: '#261306',
    /** `[WXG-T-1361 · M2]` 暖木青瓷冻结态静光（顶栏胶囊磨砂底，温润低饱和）。 */
    celadonMist: '#9DC6BE',
    /** `[WXG-T-1361 · M2]` 暖木青瓷冻结态盘缘静边 / 细框描边。 */
    celadonRim: '#7EA89F',
    /** `[WXG-T-1361 · M2]` 暖木青瓷冻结态暖金细沙（顶栏 3 粒缓落 / 矢量沙漏砂粒）。 */
    celadonSand: '#E8C27A',
    /** `[WXG-T-1361 · M2]` 暖木青瓷冻结态亮字 / 高光。 */
    celadonText: '#EFFAF7',
} as const;

/**
 * 通用悬浮提示（Toast）暖木作坊风色单源（Figma `PBIK3RbfGlfzFsAnd97ZsP` 页「通用提示 · Toast 规范」`791:94`）。
 * 落 `config/` 而非 `view/palette.ts`：同 `WOOD_CONTROL_INK` 的理由——色表锁冻结 `palette.ts`。
 */
export const WOOD_TOAST_INK = {
    bgTop: '#5E3619',
    bgMid: '#4B2810',
    bgBot: '#3A1D0A',
    borderDefault: '#D9A24E',
    borderSuccess: '#74D688',
    borderError: '#FF7C6B',
    highlightTop: '#F2C78F',
    shadow: '#1F0D03',
    text: '#FFFAED',
    textShadow: '#3B1F08',
    badgeWarningBg: '#FFD65A',
    badgeInfoBg: '#E6CFA8',
    badgeSuccessBg: '#4CC366',
    badgeErrorBg: '#FF7C6B',
    badgeDarkGlyph: '#3B1F08',
    badgeLightGlyph: '#FFFAED',
} as const;

/**
 * `[WXG-T-1428 · spec §3.3]` 连击四档牌面程序化降级腿色单源（Lv1 暖橡木 / Lv2 古铜+绿铜钉 /
 * Lv3 香槟耀金 / Lv4 赤金熔核）。落 `config/` 同理色表锁；视图零裸 hex。
 */
export const COMBO_PLAQUE_INK = {
    lv1Fill: '#763B11',
    lv1Stroke: '#F6E3C4',
    lv1Text: '#FFF6E8',
    lv2Fill: '#311E12',
    lv2Stroke: '#A9743F',
    lv2Rivet: '#6FB5A0',
    lv2Text: '#FFF6E8',
    lv3Fill: '#FBD95C',
    lv3Stroke: '#FFF5C7',
    lv3Edge: '#C99A27',
    lv3Text: '#4A2606',
    lv4Fill: '#B02E08',
    lv4Core: '#E8551A',
    lv4Stroke: '#FFE9A8',
    lv4Crown: '#FFF6E8',
    lv4Text: '#FFF6E8',
} as const;

/** v18 连击 5 阶段暖色工坊升温过渡色表（配色 A，无牌匾飘字/冲击波/火星/光晕同源；Lv5 预留）。 */
export interface ComboTierStagePalette {
    readonly text: string;
    readonly outline: string;
    readonly ring: string;
    readonly core: string;
    readonly halo: string;
}

export const COMBO_TIER_STAGES: readonly ComboTierStagePalette[] = [
    { text: '#FFF6E8', outline: '#5C3B1E', ring: '#D6B88C', core: '#FFFBF2', halo: '#E8D2AE' }, // Lv1 象牙白/浅竹金
    { text: '#FFE082', outline: '#5C360E', ring: '#F0B429', core: '#FFF5CC', halo: '#F5C852' }, // Lv2 蜜桃金/暖蜜金
    { text: '#FFB732', outline: '#5A2C06', ring: '#F28C18', core: '#FFF0B3', halo: '#F7A52C' }, // Lv3 炽琥珀/炽金
    { text: '#FF6A3D', outline: '#541306', ring: '#E84118', core: '#FFE599', halo: '#F25A29' }, // Lv4 熔岩橙红/赤焰熔金
    { text: '#FF4D7D', outline: '#4A0D25', ring: '#D91E5B', core: '#FFF3F8', halo: '#ED3B6F' }, // Lv5（预留）绯红金焰
];

export function comboTierStage(tier: number): ComboTierStagePalette {
    const idx = tier >= 5 ? 4 : tier <= 1 ? 0 : Math.round(tier) - 1;
    return COMBO_TIER_STAGES[idx]!;
}

/** `[WXG-T-1519]` 烘焙烫纸熨贴片色单源（纸面、折耳、热锋、釉面清光与珠面暖白高亮）。 */
export const IRON_PARCHMENT_INK = {
    paperFill: '#FFFDF4',
    paperBack: '#FFFDF9',
    paperBorder: '#C99D5A',
    paperStitch: '#D9B67C',
    paperShadow: '#4A341B',
    heatGold: '#FFE294',
    heatCore: '#FFFDF5',
    sheenHalo: '#FFF8E4',
    sheenCore: '#FFFFFF',
    beadGlowFill: '#FFF9E8',
    beadGlowStroke: '#FFD56B',
} as const;

/** `[WXG-T-1519]` 挑色盘胡桃木镶金分豆碟程序化兜底色单源（贴图未就绪时使用）。 */
export const SIEVE_DISH_INK = {
    outerWood: '#5A3418',
    goldRim: '#EBC46E',
    innerWell: '#3C200D',
} as const;

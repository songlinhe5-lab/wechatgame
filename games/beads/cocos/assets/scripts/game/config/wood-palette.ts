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

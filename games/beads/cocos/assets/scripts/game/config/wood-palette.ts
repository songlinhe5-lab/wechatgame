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
    // Figma 434:45 Type=Cancel, State=Normal
    cancelTop: '#F5E3C2',
    cancelBg: '#E5C9A1',
    cancelBot: '#D1AD7D',
    cancelHighlight: '#FFFAEB',
    cancelShadow: '#946B3D',
    cancelStroke: '#613B1A',
    cancelText: '#452408',
    // Figma 434:45 Type=Confirm, State=Highlight
    confirmHiTop: '#FACC57',
    confirmHiMid: '#E5A62E',
    confirmHiBot: '#C27D1A',
    confirmHiLight: '#FFF5C7',
    confirmHiShadow: '#8C540D',
    confirmHiStroke: '#FFEDA8',
    confirmHiGlow: '#FAC747',
    // Figma 434:45 Type=Cancel, State=Highlight
    cancelHiTop: '#FAE8BD',
    cancelHiMid: '#EBC780',
    cancelHiBot: '#D4A659',
    cancelHiLight: '#FFFAE0',
    cancelHiShadow: '#996B29',
    cancelHiStroke: '#FAD161',
    cancelHiGlow: '#F5C752',
    yellowFill: '#FFD640',
    yellowStroke: '#FFE880',
} as const;

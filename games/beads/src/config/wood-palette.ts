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
    shadowInk: '#2E1606',
    claimedShade: '#2E1606',
    confirmBg: '#9B5F2B',
    confirmHighlight: '#F2C28E',
    confirmShadow: '#42210A',
    confirmStroke: '#47260D',
    confirmText: '#FFFDF6',
    cancelBg: '#E6C9A1',
    cancelHighlight: '#FFF9EB',
    cancelShadow: '#946B3D',
    cancelStroke: '#613B1A',
    cancelText: '#452408',
    yellowFill: '#FFD640',
    yellowStroke: '#FFE880',
} as const;

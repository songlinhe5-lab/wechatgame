/**
 * 七日签到弹窗几何（Figma 页 `504:37` · 框 `512:36` 七日签到 · 设计稿 v5）。
 *
 * 木牌 = 时间到同款**短背景框**（`ui_dialog_bg_short`，549×586，同一张位图 `TIMEOUT_TEXTURES.plaque`）。
 * 坐标口径：**牌内相对锚**（原点 = 木牌左上角，y 向下）⇒ 视图侧换算
 * `yUp = plate.y + plate.h − yDown`，木牌逐机垂直居中（`dialogShiftY()`）。
 * 格 / 钮的尺寸与位置取稿面 `512:36` 实读（帧原点 (0,0)，木牌原点 (100,374)）。
 */
export const SIGNIN_GEO = {
    /** 木牌可见面（与 {@link TIMEOUT_GEO} 同 549×586，九宫格同参）。 */
    plate: { w: 549, h: 586, radius: 28 },
    slice: { capX: 120, capY: 300 },
    /** 标题「七日签到」（Chiron ExtraBold 64）：牌内中线。 */
    title: { cyDown: 74 },
    /** 副标题「第 N / 7 天 · 今日可领」（Chiron Bold 24）：牌内中线。 */
    subtitle: { cyDown: 153 },
    /**
     * 7 格（内容背景框）。第一行顶缘 `rowTopDown`，4 + 3 居中；行距 `gapY`。
     * 稿面 104×124、行内距 12 ⇒ 上行 4 格 452 宽、下行 3 格 336 宽。
     */
    cell: { w: 104, h: 124, gapX: 12, gapY: 12, rowTopDown: 174 },
    /** 格内文字中线（相对格顶 yDown）：「第N天」/ 奖励 ◆ / 奖励 ❤ / ✓。 */
    cellText: { dayCyDown: 22, coinCyDown: 62, heartCyDown: 96 },
    /** 提示行「每日限领一次 · 断签不清零」（Chiron Bold 22）：牌内中线。 */
    hint: { cyDown: 478 },
    /**
     * 底部两钮（装扮馆通用按钮 · 9s 同参：领取 = confirm、返回 = cancel）。
     * 稿面 213×60，左右间距 24，整行居中；触控热区仍按 `TOUCH_MIN` 高度（见 meta-layout）。
     */
    btn: { w: 213, h: 60, gap: 24, yDown: 498 },
} as const;

/** 签到木牌位图（与时间到同一件；宿主未注册 ⇒ 纸面板回退同几何）。 */
export const SIGNIN_TEXTURES = {
    plaque: 'bitmap__timeout_plaque',
} as const;

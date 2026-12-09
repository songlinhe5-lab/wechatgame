/**
 * 七日签到弹窗内容几何（Figma 页 `504:37` · 框 `512:36` 七日签到 · 设计稿 v5）。
 *
 * `[WXG-T-1220 §3.2-5]` 包 2 迁移后本件**只留内容带**：木牌 / 标题 / 右上叉 / 底部两钮
 * 全部改读 `computeDialogLayout('medium', 2, true)` 单源（牌 549×586、内容框 456×256、
 * 钮行 216×76 距 24、`btnBottomInset 90`），旧 `plate` / `slice` / `title` / `btn` 退场。
 *
 * 坐标口径：**内容带相对锚**（原点 = 模版 `content` 顶缘，y 向下）⇒ 视图侧换算
 * `yUp = content.y + content.h − yDown`。自顶而下的预算（spec §3.2-5）：
 * 副标题行（高 28）+ 2 行 7 格（`92×2 + 8 = 192`）+ 提示行（高 32）= `252 ≤ 256`
 * ⇒ 零溢出零压字（`clipContent` 下也不裁）。
 */
export const SIGNIN_GEO = {
    /** 内容带锚（相对 `content` 顶缘，y 向下）：副标题中线 / 首行格顶缘 / 提示行中线。 */
    band: { subtitleCyDown: 14, rowTopDown: 28, hintCyDown: 236 },
    /**
     * 7 格：第一行 4 颗、第二行 3 颗，各在 `content`（456 宽）内水平居中；行距 `gapY`。
     * 稿面 104 宽、行内距 12 ⇒ 上行 4 格 452 ≤ 456、下行 3 格 336；格高随内容带预算取 92。
     */
    cell: { w: 104, h: 92, gapX: 12, gapY: 8 },
    /** 格内文字中线（相对格顶 yDown）：「第N天」/ 奖励 ◆ / 奖励 ❤ / ✓（`cell.h` 92 档）。 */
    cellText: { dayCyDown: 18, coinCyDown: 48, heartCyDown: 74 },
} as const;

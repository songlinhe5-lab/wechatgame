/**
 * 好友榜面板几何（Figma 页 `293:109` 好友榜对话框 · 框 `501:40`）。
 *
 * `[WXG-T-1220 包 2 · Task 4.2]`（spec `beads-dialog-template-menu §3.1` 行 11、`§3.2-8`）：
 * 板 / 标题 / ✕ / 底钮行全部由 `tall` 模版单源给出 ⇒ 本表**只留内容带**，锚口径由
 * 「木牌 `581×1044` 左上角相对」改为 **`computeDialogLayout('tall', N, true).content`
 * （`509×694`）顶缘相对、y 向下**（与 `tuning/gallery.ts` / `tuning/daily-challenge.ts` 同族）。
 *
 * 溢出预算（spec §3.2-8）：双 Tab 热区 `88` + 净距 `24` + 规则凹槽条（`108..190`）+
 * 列表 / 空态卡 `500` = `690 ≤ 694`（余 4px 呼吸 ⇒ 零裁切、零压字）。
 */
export const RANK_PANEL_GEO = {
    /** 内容带锚（`content` 顶缘相对，y 向下）。 */
    band: {
        /** 双 Tab 行中线 = 顶部 88 热区居中；单 Tab 态副标题同落此带。 */
        tabCyDown: 44,
        /** 规则三行首行中线（`112 + 13`）与行距（3 × 26 = 78 ⇒ 末行中线 177）。 */
        rulesFirstCyDown: 125,
        rulesPitch: 26,
        /** 好友列表 / 空态卡顶缘（规则块底 190 ⇒ `190 + 500 = 690 ≤ 694`）。 */
        contentTopDown: 190,
    },
    /**
     * `[WXG-T-1246]` 规则三行暗胡桃木凹槽底衬（spec `beads-dialog-content-menu §3.3-5`）：
     * 顶缘 = 首行中线上让 `padTop`、底缘 = 末行中线下探 `padBottom`（`125−17 .. 177+13 = 190`，
     * 高恰 `82`、与空态卡顶缘齐平）；`alpha` = 底衬浓度、圆角与描边宽数据驱动。
     */
    rulesBar: { padTop: 17, padBottom: 13, alpha: 0.82, radius: 12, lineWidth: 1 },
    /** `[WXG-T-1246]` 空态卡上半三花猫插画（投放件 @1x `240×210`；缺图腿程序化暖木双环爪印，K-253）。 */
    emptyArt: { w: 240, h: 210, fallbackPadR: 58, fallbackToeR: 18 },
    /** 好友列表（子域画布区）与空态卡：高收敛到 `500` 适配 `tall` 内容区（spec §3.2-8）。 */
    list: { h: 500 },
    card: { w: 509, h: 500 },
    /**
     * `[WXG-T-1190]` 「总榜 / 今日挑战」双 Tab（Q4=A）：两钮 w=240、gap=29 ⇒ 整行 509
     * 恰等于 `tall` 内容框宽（左右缘天然对齐内容带）；视觉 h=56、热区 h=88 居中于
     * `band.tabCyDown`。
     */
    tab: { w: 240, gap: 29, visualH: 56, hitH: 88 },
} as const;

/**
 * 规则说明三行（稿面 `502:36`，产品文案 ⇒ 单源于此，⛔ 视图不另写字面）。
 * `[WXG-T-1350 · spec §3.4]` 更新为新版 C7 关卡工坊分口径（`total` / `level` Tab 消费；
 * 行数不变 ⇒ 零几何漂移）；每日榜 4200 品质分文案仍在 `systems/rank-panel.ts::RANK_DAILY_RULE_LINES`。
 */
export const RANK_RULE_LINES: readonly string[] = [
    '工坊分 = 连击落珠分 + 速度奖 + 3★1000',
    '零道具500 + 未扩托盘300，乘难度×选档×从容0.5',
    '总榜 = 各关历史最佳之和 · 未通关计 0',
];

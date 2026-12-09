/**
 * `[WXG-T-1190]` 每日同图挑战调参位（TODO-MT-04 · Q1/Q2/Q3=A）。
 *
 * ⚠ 本表数值属**非冻结 playtest 调参位**，不在 `systems-index.md §3` 冻结清单内
 * （零改动 §3）；口径与 `tuning/gallery.ts` 同族。
 */

/** 每日选图池上限：只取 `difficultyOf().tier ≤ 2`（简单/中等/难）。 */
export const DAILY_POOL_MAX_TIER = 2;

/** 当日首通基础发豆。 */
export const DAILY_CHALLENGE_BASE_COINS = 30;

/** 连胜周期天数：第 8 天回滚下一轮（cycleDay=1）。 */
export const DAILY_STREAK_CYCLE_DAYS = 7;

/** 周期内加赠里程碑（第 3 天 +30、第 7 天 +80；断签清零）。 */
export const DAILY_STREAK_MILESTONES: ReadonlyArray<{
  readonly day: number;
  readonly bonusCoins: number;
}> = [
  { day: 3, bonusCoins: 30 },
  { day: 7, bonusCoins: 80 },
];

/**
 * 主菜单「每日」纸钮（Q2=A）：「展厅」正上方叠放，`y = ctaBox.y + 96`，
 * 与展厅钮间距 `gapY = 8`；140×88（h ≥ TOUCH_MIN 88），零新切图。
 */
export const DAILY_MENU_BTN = { x: 586, gapY: 8, w: 140, h: 88 } as const;

/** 每日对局顶栏右上 chip 宽（「每日挑战」四字 > `UI_CONTAINER.lvChipW` 96 ⇒ 加宽一档）。 */
export const DAILY_HUD_CHIP_W = 140;

/**
 * 每日挑战弹窗几何。`[WXG-T-1220 包 2 · Task 4.1]`（spec `beads-dialog-template-menu §3.3-7`）：
 * 锚口径由「关卡详情木牌 `581×1044` 的 Figma y 向下」改为 **tall 模版
 * `computeDialogLayout('tall', 2, true).content`（`509×694`）顶缘相对、y 向下**；
 * 牌 / 标题 / ✕ / 底双钮（`216×76` 距 24）全部由 `drawDialogTemplate` 单源 ⇒ `plate` /
 * `title` / `close` / `btnRank` / `btnStart` 出表（全仓 grep 零其他消费者）。
 * 溢出预算：日期 + 难度 + `224²` 珠面 + 7 日连胜（64）+ 状态 + 提示
 * ⇒ `553 ≤ 694`（spec `≤560`）。
 */
export const DAILY_GEO = {
  /** 内容带锚（`content` 顶缘相对，y 向下）。 */
  band: {
    /** 日期行中线。 */
    dateCyDown: 26,
    /** 难度行中线。 */
    difficultyCyDown: 76,
    /** 今日作品预览顶缘（水平居中于 `content`）。 */
    artTopDown: 110,
    /** 珠面边长（沿用旧稿 `224²`）⇒ 底缘 `110 + 224 = 334`。 */
    artSize: 224,
    /** 7 日连胜槽行顶缘（`7×64 + 6×8 = 496 ≤ 509`，水平居中）⇒ 底缘 `376 + 64 = 440`。 */
    streakTopDown: 376,
    /** 状态行中线（「今日已完成 · 连胜 N 天」等）。 */
    statusCyDown: 486,
    /** 提示行中线（规则 / 奖励文案）。 */
    hintCyDown: 540,
  },
  /** 7 日连胜槽单元格（第 3、7 格带加赠标）：日号 = 格顶下 `dayDrop`，加赠 = 格底上 `bonusRise`。 */
  streakCell: { w: 64, h: 64, gapX: 8, dayDrop: 16, bonusRise: 14 },
} as const;

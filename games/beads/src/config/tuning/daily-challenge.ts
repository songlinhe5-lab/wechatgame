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
 * 溢出预算：`[WXG-T-1246]` 顶部凹槽条（`14..82`）+ `240²` 装裱预览台（`102..342`）+
 * 7 日连胜（`376..440`）+ 底部状态卡（`458..564`）⇒ `564 ≤ 660 ≤ 694`（spec `§3.3-3`）。
 */
export const DAILY_GEO = {
  /** 内容带锚（`content` 顶缘相对，y 向下）。 */
  band: {
    /** 顶部日期与难度凹槽条（`walnutInset` 底 + 柔描边，双行居中；spec §3.3-3）。 */
    topBar: { w: 496, h: 68, topDown: 14, radius: 12, lineWidth: 1.5, dateCyDown: 34, difficultyCyDown: 62 },
    /** 今日作品预览装裱木框顶缘（珠面顶上让 `artFrameInset`）与边长（`224²` + 两侧各 8 ⇒ `240²`）。 */
    artFrameTopDown: 102,
    artFrameSize: 240,
    artFrameInset: 8,
    artFrameRadius: 8,
    /** 今日作品预览顶缘（水平居中于 `content`）。 */
    artTopDown: 110,
    /** 珠面边长（沿用旧稿 `224²`）⇒ 底缘 `110 + 224 = 334`。 */
    artSize: 224,
    /** 7 日连胜槽行顶缘（`7×64 + 6×8 = 496 ≤ 509`，水平居中）⇒ 底缘 `376 + 64 = 440`。 */
    streakTopDown: 376,
  },
  /** 7 日连胜槽单元格：日号 = 格顶下 `dayDrop`，加赠 = 格底上 `bonusRise`；`pouch*` = 第 3/7 天豆袋徽（`menuBitmapReady` 门控 + 暖金小圆点降级腿）；`empty*` = 未达天凹槽档。`[T-Fix-04]` 豆袋先绘于日号下层 + 纵排让位（`dayDrop/bonusRise/pouch*` 四值收窄防三层挤压）。 */
  streakCell: { w: 64, h: 64, gapX: 8, dayDrop: 12, bonusRise: 11, pouchW: 22, pouchH: 24, fallbackR: 8, emptyRadius: 10, lineWidth: 1 },
  /** 底部状态与规则暗胡桃木卡（`496×106`，顶缘 = 连胜槽下 18px ⇒ `458..564`）：状态行 / `walnutDivider` 中线（两侧内缩 `dividerInset`）/ 提示行锚均相对卡顶（y 向下）。 */
  bottomCard: { w: 496, h: 106, topDown: 458, statusCyDown: 30, dividerMidDown: 53, dividerInset: 24, hintCyDown: 80 },
} as const;

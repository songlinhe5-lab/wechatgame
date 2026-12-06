/**
 * `[WXG-T-1190]` 每日同图挑战调参位（TODO-MT-04 · Q1/Q2/Q3=A）。
 *
 * ⚠ 本表数值属**非冻结 playtest 调参位**，不在 `systems-index.md §3` 冻结清单内
 * （零改动 §3）；口径与 `tuning/gallery.ts` 同族：几何复用关卡详情木牌 581×1044，
 * 坐标 = 设计帧 750×1334 的 Figma 原生 **y 向下**锚点（同 {@link LEVEL_DETAIL_GEO}）。
 */

import { LEVEL_DETAIL_GEO } from './level-detail.js';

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
 * 每日挑战弹窗几何（木牌 = 关卡详情同款 581×1044，`plate/title/close` 直接复用）。
 * 7 日连胜槽：`7×64 + 6×8 = 496`，左右缘对齐 `[132, 628]`；底双钮 236×88、间距 24。
 */
export const DAILY_GEO = {
  plate: LEVEL_DETAIL_GEO.plate,
  title: LEVEL_DETAIL_GEO.title,
  close: LEVEL_DETAIL_GEO.close,
  /** 今日作品预览（珠面居中）。 */
  art: { cx: 380, yDown: 660, size: 224 },
  /** 7 日连胜槽行（第 3、7 格带加赠标）。 */
  streakRow: { x: 132, yDown: 748, cellW: 64, cellH: 64, gapX: 8 },
  /** 状态行中线（「今日已完成 · 连胜 N 天」等）。 */
  statusYDown: 848,
  /** 提示行中线（规则/奖励文案）。 */
  hintYDown: 896,
  /** 底左钮「今日好友榜」。 */
  btnRank: { x: 132, yDown: 1038, w: 236, h: 88 },
  /** 底右钮「开始挑战 / 再刷高分」。 */
  btnStart: { x: 392, yDown: 1038, w: 236, h: 88 },
} as const;

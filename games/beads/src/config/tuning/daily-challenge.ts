/**
 * `[WXG-T-1190]` 每日同图挑战调参位（TODO-MT-04 · Q1/Q2/Q3=A）。
 *
 * ⚠ 本表数值属**非冻结 playtest 调参位**，不在 `systems-index.md §3` 冻结清单内
 * （零改动 §3）；口径与 `tuning/gallery.ts` 同族。
 */

import type { StampCategory } from '../../view/meta-types.js';
import type { AllPowerupType } from './gameplay-powerups.js';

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

/** 每日挑战 7 日连胜周期道具投放（走 `daily_drop`：Day 3 扫豆刷 100 + Day 7 沙漏 90）。 */
export const DAILY_STREAK_POWERUP_DROPS: Readonly<Record<number, AllPowerupType>> = Object.freeze({
  3: 'trayRestore',
  7: 'hourglass',
});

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

// ────────────────────────── [WXG-T-1333 · P3-C3] 工坊手艺印章册与每日备料单

/** 手艺印章静态定义（16 枚精简版，D-8；非冻结 playtest 调参位）。 */
export interface CraftStampDef {
  readonly id: string;
  readonly category: StampCategory;
  readonly title: string;
  readonly desc: string;
  readonly rewardCoins: number;
}

/**
 * 16 枚工坊手艺印章（4 册 × 4 枚；逐条明细合计 525 豆 = 20–50 豆/枚）。
 * 顺序即 `evaluateStampUnlockIds` / `StampsViewData.items` 的展示序。
 */
export const CRAFT_STAMPS: readonly CraftStampDef[] = [
  { id: 'first_clear', category: 'progress', title: '初试拼豆', desc: '累计通关 1 关', rewardCoins: 20 },
  { id: 'arc_master_1', category: 'progress', title: '花间画师', desc: '累计通关 10 关', rewardCoins: 30 },
  { id: 'star_collector_30', category: 'progress', title: '星火微光', desc: '累计获得 30★', rewardCoins: 40 },
  { id: 'star_collector_100', category: 'progress', title: '匠心璀璨', desc: '累计获得 100★', rewardCoins: 50 },
  { id: 'first_mat', category: 'collection', title: '初换桌垫', desc: '拥有 ≥2 款台面垫', rewardCoins: 20 },
  { id: 'mat_collector_3', category: 'collection', title: '换垫三回', desc: '拥有 ≥3 款台面垫', rewardCoins: 30 },
  { id: 'bead_collector_2', category: 'collection', title: '珠玉初藏', desc: '拥有 ≥2 款珠面', rewardCoins: 30 },
  { id: 'bead_collector_4', category: 'collection', title: '珍藏满柜', desc: '拥有 ≥4 款珠面', rewardCoins: 50 },
  { id: 'combo_lv3', category: 'craft', title: '一气呵成', desc: '单局连击达到 Lv3', rewardCoins: 25 },
  { id: 'artisan_first', category: 'craft', title: '匠人首印', desc: '达成 1 次匠人订单', rewardCoins: 30 },
  { id: 'artisan_5', category: 'craft', title: '工坊名匠', desc: '达成 5 次匠人订单', rewardCoins: 50 },
  { id: 'daily_first', category: 'craft', title: '今日有约', desc: '完成 1 次每日挑战', rewardCoins: 25 },
  { id: 'cat_first_pet', category: 'companion', title: '初识咪豆', desc: '摸一摸咪豆 1 天', rewardCoins: 20 },
  { id: 'cat_friend_7', category: 'companion', title: '咪豆熟客', desc: '累计摸咪豆 7 天', rewardCoins: 35 },
  { id: 'signin_week', category: 'companion', title: '七日之约', desc: '累计签到满 7 次', rewardCoins: 30 },
  { id: 'prep_chest_1', category: 'companion', title: '备料满箱', desc: '领取 1 次备料周宝箱', rewardCoins: 40 },
];

/** 每日备料单任务类型（零消费道具 / 零看广告类任务）。 */
export type DailyPrepTaskKind =
  | 'clear_level'
  | 'clear_3star'
  | 'combo_lv2'
  | 'place_beads'
  | 'pet_cat'
  | 'daily_clear'
  | 'zen_clear'
  | 'artisan_order';

export interface DailyPrepTaskDef {
  readonly id: string;
  readonly kind: DailyPrepTaskKind;
  readonly title: string;
  readonly target: number;
  readonly rewardCoins: number;
}

/** 每日抽选任务条数（3 条，合计 ≤15 分钟顺手任务）。 */
export const DAILY_PREP_TASK_COUNT = 3;
/** 单条备料任务奖励豆数。 */
export const DAILY_PREP_TASK_REWARD_COINS = 20;
/** 周宝箱集满所需天数（7 格，断签不清零）。 */
export const DAILY_PREP_WEEKLY_TARGET = 7;
/** 周宝箱奖励豆数。 */
export const DAILY_PREP_WEEKLY_CHEST_COINS = 100;
/** 每日备料单周宝箱附赠道具（走 `daily_drop`：挑色盘 100；三项周合计 100+90+100=290 ≤ 300）。 */
export const DAILY_PREP_WEEKLY_CHEST_POWERUP: AllPowerupType = 'randomRestore';
/** 每日看广告换任务上限（D-9）。 */
export const DAILY_PREP_SWAP_AD_DAILY_LIMIT = 1;

/** 8 条每日备料任务池（每条 20 豆；零消费道具 / 零广告任务）。 */
export const DAILY_PREP_TASK_POOL: readonly DailyPrepTaskDef[] = [
  { id: 'prep_clear_2', kind: 'clear_level', title: '完成 2 关', target: 2, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
  { id: 'prep_3star_1', kind: 'clear_3star', title: '获得 1 次 3★ 通关', target: 1, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
  { id: 'prep_combo_lv2', kind: 'combo_lv2', title: '单局连击达到 Lv2', target: 1, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
  { id: 'prep_place_80', kind: 'place_beads', title: '累计拼放 80 颗彩豆', target: 80, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
  { id: 'prep_pet_cat', kind: 'pet_cat', title: '摸一摸镇店猫咪豆', target: 1, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
  { id: 'prep_daily_1', kind: 'daily_clear', title: '完成今日特供画', target: 1, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
  { id: 'prep_zen_1', kind: 'zen_clear', title: '禅意重拼完成 1 幅画', target: 1, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
  { id: 'prep_artisan_1', kind: 'artisan_order', title: '达成 1 次匠人订单', target: 1, rewardCoins: DAILY_PREP_TASK_REWARD_COINS },
];

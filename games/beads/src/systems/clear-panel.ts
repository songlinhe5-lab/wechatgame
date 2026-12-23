/**
 * ClearPanel — 结算·过关面板（S7）的**逻辑**：布局与命中、星级入场节奏。
 *
 * 与其他系统同纪律：本模块**绝不触碰玩法状态**（不写网格 / 托盘 / 倒计时）。`BeadsGame`
 * 持有权威相位与结算数据，并执行本模块从点击里解析出的动作。
 *
 * 开合时钟与入场公式由四个结算弹窗共享（UI-33 ⇒ `result-panel.ts`）；布局与命中纯函数
 * 按 `ui-architecture-beads §8` 就地保留。
 *
 * 现役版面（`[WXG-T-1222]` 包 3 spec §3.2-4，前版 `ux-spec §3.4` v1.58 `[WXG-T-949]`）：
 *  - 布局：模版 `medium` 木牌 **549×586**（`computeDialogLayout('medium', 3, false)`，隐叉）；
 *    内容带 `456×256`（星 76×3 间距 16 / 用时 / `+N 豆`+可选 `2×` 胶囊 176×56 / 差距提示）；
 *    底三钮 = 模版钮行 `next`/`retry`/`menu`（146×76，热区 88）；临时 `replay` 钮落内容框右下角。
 *  - 动画：星入场逐颗 150ms（`CLEAR_STAR_STEP_MS`）；面板 Q 弹动效走
 *    `clearPanelModalState/Progress`（模版动效单源）。
 *
 * 布局与命中共用 {@link clearPanelLayout} 的**单份缓存**（按 `liveDesignHeight()` 失效；
 * 布局与 `lastLevel` 无关，末关只改主钮文案）⇒ 图与热区不可能各说一套。
 *
 * ⚠️ 与旧实现的差别（WXG-T-063）：`LEVEL_CLEAR` 此前是「1.4s 后自动进下一关」的占位，
 * 而 `ux-spec §4` 的流转表写的是「LEVEL_CLEAR → 下一关 / 去冲刺*(U1) → 玩法·n+1 / 玩法·冲刺」
 * ⇒ **面板必须等按钮**，自动推进已删除（`LEVEL_CLEAR_DELAY_S` 随之退休）。
 */

import { FLOW_COMBO_TIERS, flowComboTierForStreak } from '../config/tuning/gameplay-scoring.js';
import { tierSecondsFor } from '../config/tuning/gameplay.js';
import { liveDesignHeight } from '../config/tuning/layout.js';
import { CLEAR_BUTTON_WIDTHS, CLEAR_CONTENT_BAND, CLEAR_STAR_STEP_MS } from '../config/tuning/menu-clear.js';

import { computeCustomRowDialogLayout, type DialogBox, type DialogLayout } from '../config/tuning/dialog.js';
import type { GameMode } from '../game/state.js';
import { rectContains, type PanelRect } from './pause-panel.js';
import { ResultPanelClock } from './result-panel.js';
import { fnv1a32 } from './daily-challenge.js';
import type { ModalPhase } from '@wxgame/framework';

/**
 * 面板按钮能请求的四件事（动作由 `BeadsGame` 执行）。
 * ⚠️ `retry` = 重玩本关（走 `_gateRunStart`，再扣体力）；`replay` = 观战回放（ADR-0038），⛔ 勿混。
 */
export type ClearPanelAction =
  | 'next'
  | 'retry'
  | 'menu'
  | 'replay'
  | 'double-coins'
  /** `[WXG-T-1360]` 结算「去装扮」快捷入口（L04 后 / 可装扮时由壳层投影显隐）。 */
  | 'open-skins-shortcut'
  /** `[WXG-T-1360]` 结算「寄明信片」分享入口（Boss 或新纪录时由壳层投影显隐）。 */
  | 'share-postcard';

export interface ClearButton {
  readonly id: ClearPanelAction;
  readonly rect: PanelRect;
}

export interface ClearPanelLayout {
  /** 模版木牌框（`medium` 549×586，居中 + `dialogShiftY()`）。 */
  readonly panel: PanelRect;
  /** 底三钮 + 临时 `replay` / `double-coins` 特化钮（热区框）。 */
  readonly buttons: readonly ClearButton[];
  /** 标题中心 y（模版 `titleCenter`；绘制归 `drawDialogTemplate`）。 */
  readonly titleY: number;
  /** 星级行中心 y（content 顶下 44）。 */
  readonly starsY: number;
  /** 用时行中心 y（content 顶下 114）。 */
  readonly timeY: number;
  /** 发豆行中心 y（content 顶下 176）。 */
  readonly rewardY: number;
  /** 差距提示 / 每日品质分行中心 y（content 顶下 232；仅未满 3★ / 每日档画）。 */
  readonly hintY: number;
  /** `[WXG-T-1315]` 连击奖励总加时页脚行中心 y（content 底部净空；仅实际到账 > 0 画）。 */
  readonly comboBonusY: number;
  /** `[WXG-T-1291]` 普通关关卡总分行中心 y（内容带底部净空区，hintY 之下）。 */
  readonly scoreY: number;
  /** `[WXG-T-1291]` 锻金「新纪录」印章胶囊矩形（右齐 content 右缘内缩 12，中心 = scoreY）。 */
  readonly newBestBadge: PanelRect;
  /** `[WXG-T-1360]` 内容带底部净空左侧「去装扮」钮矩形（与 `replay` / `double-coins` 零重叠）。 */
  readonly skinsShortcutRect?: PanelRect;
  /** `[WXG-T-1360]` 内容带底部净空左侧「寄明信片」钮矩形（与 `replay` / `double-coins` 零重叠）。 */
  readonly postcardShareRect?: PanelRect;
  /** 模版内容带（`456×256`）：星 / 用时 / 豆 / 提示 / 特化钮锚定域。 */
  readonly content: PanelRect;
  /** 三颗星的中心 x（索引 0 = 最左）。 */
  readonly starX: readonly number[];
}

export interface ClearPanelOptions {
  /**
   * 最后一关：主钮文案切为「查看结果」（点后进 FINISH）。§3.4 只给了「下一关」，
   * 末关无明文 ⇒ 本项为派生文案，登记于台账。
   */
  readonly lastLevel: boolean;
  /** 有可播的「上一局」录像（`ux/bot-replay §3.1`）；false ⇒ 回放钮不画、不可点。 */
  readonly showReplay?: boolean;
  /** `[WXG-T-1189]` 禅意完工态（`'zen'` ⇒ 三钮文案切「再拼一次 / 分享 / 回展厅」）。 */
  readonly mode?: GameMode;
  /** `[WXG-T-1191]` 过关 2× 领豆钮显隐（`false` ⇒ 不画、不可点，同 `showReplay` 判例）。 */
  readonly showDoubleCoins?: boolean;
  /** `[WXG-T-1360]` 结算「去装扮」快捷钮显隐（`false`/缺省 ⇒ 不画、不可点）。 */
  readonly showSkinsShortcut?: boolean;
  /** `[WXG-T-1360]` 结算「寄明信片」分享钮显隐（`false`/缺省 ⇒ 不画、不可点）。 */
  readonly showPostcardShare?: boolean;
}

/** 标题（`[WXG-T-509]` 精简：去 emoji、去缎带）。 */
export const CLEAR_PANEL_TITLE = '过关';

/** `[WXG-T-1189 · TODO-MT-03]` 禅意完工面板标题（Q3=A：无星、无豆、无差距提示）。 */
export const ZEN_CLEAR_PANEL_TITLE = '禅意完工';

/** `[WXG-T-1190 · TODO-MT-04]` 每日通关面板标题（Q1=A：星 + 品质分 + 奖励行 + 三钮）。 */
export const DAILY_CLEAR_PANEL_TITLE = '每日通关';

/** `[WXG-T-1230]` 结算木牌展示连击小字的最低档位（tier 2 ⇒ `FLOW_COMBO_TIERS[1]` = 6）。 */
export const CLEAR_COMBO_MIN_TIER = 2;
/** `[WXG-T-1230]` tier 2（streak 6..9）连击小字前缀（手艺册「一气呵成」印章同文，TODO-P1-S3）。 */
export const CLEAR_COMBO_TIER2_PREFIX = '一气呵成';
/** `[WXG-T-1230]` tier 3（streak 10..14）连击小字前缀（手艺册「行云流水」印章同文）。 */
export const CLEAR_COMBO_TIER3_PREFIX = '行云流水';
/** `[WXG-T-1291 · v2.27]` tier 4（streak ≥ 15）连击小字前缀（匠心入微 Fever）。 */
export const CLEAR_COMBO_TIER4_PREFIX = '匠心入微';

/**
 * `[WXG-T-1230 · TODO-P1-S3]` 普通关结算木牌连击小字（`[WXG-T-1291]` 同步心流四阶阈值）：
 * - `< 6`（tier < 2）或非有限数 ⇒ `''`（不绘制，零命令）；
 * - `6..9`（tier === 2）⇒ `一气呵成 ×N`；
 * - `10..14`（tier === 3）⇒ `行云流水 ×N`；
 * - `≥ 15`（tier >= 4）⇒ `匠心入微 ×N`。
 */
export function clearComboLabel(maxCombo: number): string {
  if (!Number.isFinite(maxCombo)) return '';
  const n = Math.floor(maxCombo);
  const tier = flowComboTierForStreak(n);
  if (tier < CLEAR_COMBO_MIN_TIER) return '';
  const prefix =
    tier >= 4 ? CLEAR_COMBO_TIER4_PREFIX : tier === 3 ? CLEAR_COMBO_TIER3_PREFIX : CLEAR_COMBO_TIER2_PREFIX;
  return `${prefix} ×${n}`;
}

/**
 * `[WXG-T-1315]` 结算木牌连击奖励总加时页脚文案：
 * 非有限数或四舍五入后 ≤ 0 ⇒ `''`（不绘制，零命令）；否则 `连击加时 +N秒`。
 */
export function clearComboBonusLabel(comboBonusSec: number): string {
  if (!Number.isFinite(comboBonusSec)) return '';
  const seconds = Math.round(comboBonusSec);
  if (seconds <= 0) return '';
  return `连击加时 +${seconds}秒`;
}

// ───────────────────────── [WXG-T-1231] 匠人订单（阶段 2 第三单 · D-5 只给印章与徽记）
//
// 满 3★ 后重玩普通关的**被动零摩擦**附加约束：每关按 `uid` 确定性派生恰好 1 条订单，
// 满足即记 `MetaState.artisanOrderUids` 徽记（⛔ 绝不发豆 / 道具，见 `production/plans/
// 2026-12-10-beads-phase1-gameplay-gap-and-strategy.md` §8 D-5）。派单零 RNG（L4）：
// `fnv1a32('artisan:' + levelId)` 同关恒定；`speed-master` / `combo-flow` 在不可达 /
// 小盘关被确定性剔除（`tools/scripts/verify-artisan-orders.mjs` 全池实证）。

/** 四类订单（`spec.md §3.1` 冻结枚举；只增不改既有值）。 */
export type ArtisanOrderKind = 'no-powerup' | 'no-expand' | 'speed-master' | 'combo-flow';

export const ARTISAN_ORDER_KINDS: readonly ArtisanOrderKind[] = Object.freeze([
  'no-powerup',
  'no-expand',
  'speed-master',
  'combo-flow',
]);

/** 「慢工细活」目标用时 = `max(ARTISAN_SPEED_MIN_SEC, round(T₃ × ARTISAN_SPEED_RATIO))`。 */
export const ARTISAN_SPEED_RATIO = 0.8;
export const ARTISAN_SPEED_MIN_SEC = 10;

/**
 * 经 `tools/scripts/verify-artisan-orders.mjs` 全池 207 关 Bot 实测无法在
 * `0.80 × T₃`（BotDriver 生产步频）内达成的关卡 uid 集合；命中则排除
 * `'speed-master'` 从其余可达项确定性派生，保证 0 条不可达订单上线。
 * 实测记录（2026-12-14 · `greedy-acb` 450ms 步频）：**207/207 全可达（0 unreachable）**
 * ⇒ 集合留空；复跑如出现不可达 speed-master 关，按 spec §6 Scenario 2 回填 uid。
 */
export const ARTISAN_SPEED_EXEMPT_UIDS: ReadonlySet<string> = new Set<string>([
  // Task 2 实测回填（若全可达则留空）
]);

/** 单条订单的展示与判定载荷（`speedTargetSec` 仅 `speed-master` 携带）。 */
export interface ArtisanOrderSpec {
  readonly kind: ArtisanOrderKind;
  readonly title: string;
  readonly desc: string;
  /** 仅 `kind === 'speed-master'` 时存在（单位：秒）。 */
  readonly speedTargetSec?: number;
}

/** 一局通关瞬间的判定上下文（`level-clear` 普通关分支由 `BeadsGame` 组装）。 */
export interface ArtisanOrderRunContext {
  readonly mode: GameMode;
  readonly prevStars: number;
  readonly calmMode: boolean;
  readonly revived: boolean;
  readonly powerupsUsed: number;
  readonly trayExpanded: boolean;
  readonly clearElapsed: number;
  readonly maxPlaceCombo: number;
}

/** 「慢工细活」目标秒：3★ 线的 80%（按档地板链钳制后），再抬到 10 s 地板。 */
export function artisanSpeedTargetSec(levelTime: number, starTierK?: readonly number[]): number {
  return Math.max(
    ARTISAN_SPEED_MIN_SEC,
    Math.round(tierSecondsFor(levelTime, 3, starTierK) * ARTISAN_SPEED_RATIO),
  );
}

/** 非 `speed-master` 订单的固定文案（`spec.md §3.1` 逐字）。 */
const ARTISAN_ORDER_COPY: Readonly<Record<'no-powerup' | 'no-expand' | 'combo-flow', { title: string; desc: string }>> = {
  'no-powerup': { title: '空手成画', desc: '不用道具通关' },
  'no-expand': { title: '小盘巧手', desc: '托盘不扩容通关' },
  'combo-flow': { title: '行云流水', desc: '单局连击达32颗' },
};

/**
 * 按关卡确定性派单（同关恒定，零 `Math.random`）：
 * - `speed-master` 在 `ARTISAN_SPEED_EXEMPT_UIDS` 命中关被剔除；
 * - `combo-flow` 在 `fillableTotal < FLOW_COMBO_TIERS[1]`（= 32，连击不可能达档）时剔除
 *   （`[WXG-T-1349]` 口径换代留档 K-053：旧式用冲刺 `COMBO_STREAK_TIERS[2]`=7 + `tierForStreak>=3`，
 *   与逐颗归位计数的心流四阶脱钩 ⇒ 校准至 Lv2「一气呵成」= 32 颗）；
 * - 候选恒非空（`no-powerup` / `no-expand` 永不剔除）。
 */
export function artisanOrderForLevel(
  levelId: string,
  levelTime: number,
  starTierK?: readonly number[],
  fillableTotal?: number,
): ArtisanOrderSpec {
  const candidates: ArtisanOrderKind[] = [];
  for (let i = 0; i < ARTISAN_ORDER_KINDS.length; i++) {
    const kind = ARTISAN_ORDER_KINDS[i]!;
    if (kind === 'speed-master' && ARTISAN_SPEED_EXEMPT_UIDS.has(levelId)) continue;
    if (
      kind === 'combo-flow' &&
      fillableTotal !== undefined &&
      fillableTotal < FLOW_COMBO_TIERS[1]!
    ) {
      continue;
    }
    candidates.push(kind);
  }
  const kind = candidates[fnv1a32('artisan:' + levelId) % candidates.length]!;
  if (kind === 'speed-master') {
    const targetSec = artisanSpeedTargetSec(levelTime, starTierK);
    return { kind, title: '慢工细活', desc: `${targetSec}秒内通关`, speedTargetSec: targetSec };
  }
  const copy = ARTISAN_ORDER_COPY[kind];
  return { kind, title: copy.title, desc: copy.desc };
}

/**
 * 订单达成判定。准入门先行：仅**普通模式**且**进场前已 3★**、非从容、非续时的通关局
 * 才参与（首通 / 从容 / 续时 / 非 normal 一律 `false`）。
 */
export function evaluateArtisanOrder(order: ArtisanOrderSpec, ctx: ArtisanOrderRunContext): boolean {
  if (ctx.mode !== 'normal' || ctx.prevStars < 3 || ctx.calmMode || ctx.revived) return false;
  if (order.kind === 'no-powerup') return ctx.powerupsUsed === 0;
  if (order.kind === 'no-expand') return !ctx.trayExpanded;
  if (order.kind === 'speed-master') {
    return (
      order.speedTargetSec !== undefined &&
      Number.isFinite(ctx.clearElapsed) &&
      ctx.clearElapsed <= order.speedTargetSec
    );
  }
  return flowComboTierForStreak(ctx.maxPlaceCombo) >= 2;
}

/**
 * 结算木牌第 4 行文案（`spec.md §3.1` 排他行）：空标题 ⇒ `''`（零命令）；
 * 首次达成 ⇒「✦ 匠人订单达成」，复达（幂等已记录）⇒「✦ 匠人徽记」。
 */
export function clearArtisanOrderLabel(title: string, firstComplete: boolean): string {
  if (title === '') return '';
  return firstComplete
    ? `✦ 匠人订单达成 · ${title}`
    : `✦ 匠人徽记 · ${title}`;
}

function rect(x: number, y: number, w: number, h: number): PanelRect {
  return { xMin: x, yMin: y, xMax: x + w, yMax: y + h };
}

/** `[WXG-T-1291 · spec §3.5-6]` 结算总分行 / 新纪录印章几何（内容带底部净空区）。 */
const CLEAR_NEW_BEST_BADGE_W = 87;
const CLEAR_NEW_BEST_BADGE_H = 34;
const CLEAR_NEW_BEST_RIGHT_INSET = 12;

/** `DialogBox`（y-up 下缘锚）→ `PanelRect`。 */
function boxToRect(b: DialogBox): PanelRect {
  return { xMin: b.x, yMin: b.y, xMax: b.x + b.w, yMax: b.y + b.h };
}

let _layout: ClearPanelLayout | null = null;
let _dlgLayout: DialogLayout | null = null;
let _layoutH = -1;
let _layoutFlags = -1;

/** 过关弹窗底模版布局单源缓存（底三钮宽度 `[178, 106, 154]`：下一关 > 回主界面 > 重玩）。 */
export function clearDialogFrame(): DialogLayout {
  const h = liveDesignHeight();
  if (_dlgLayout && _layoutH === h) return _dlgLayout;
  _dlgLayout = computeCustomRowDialogLayout('medium', CLEAR_BUTTON_WIDTHS, false);
  _layout = null;
  _layoutH = h;
  _layoutFlags = -1;
  return _dlgLayout;
}

/** 模版单源缓存（按 `liveDesignHeight()` 失效；布局与 `lastLevel` 无关 ⇒ 不逐帧分配）。 */
export function clearPanelLayout(_opts: ClearPanelOptions): ClearPanelLayout {
  const h = liveDesignHeight();
  // `[WXG-T-1360]` 两快捷钮按 opts 入布局表（缺省不追加 ⇒ 旧钮表与索引逐字不漂移）。
  const flagKey = (_opts.showSkinsShortcut === true ? 1 : 0) | (_opts.showPostcardShare === true ? 2 : 0);
  if (_layout && _layoutH === h && _layoutFlags === flagKey) return _layout;
  _layout = build(flagKey);
  _layoutH = h;
  _layoutFlags = flagKey;
  return _layout;
}

/**
 * `[WXG-T-1222]` 包 3（spec §3.2-4）：布局单源切 {@link clearDialogFrame}（`medium` / 3 钮 / 不等宽
 * `[178, 106, 154]`）；底三钮 `next`/`retry`/`menu` 直取 `dlg.buttons[0..2].hit`（热区高 88）；
 * 星 / 用时 / 豆+`2×`胶囊 / 差距提示严格落于 `456×292` 内容带（`CLEAR_CONTENT_BAND`）；
 * 临时 `replay` 钮落内容框右下角（右缘内缩 14、底缘内缩 8，随内容框同源）。
 */
function build(flagKey: number): ClearPanelLayout {
  const band = CLEAR_CONTENT_BAND;
  const dlg = clearDialogFrame();
  const content = dlg.content;
  const plate = boxToRect(dlg.plate);
  const top = content.y + content.h;
  const cx = content.x + content.w / 2;
  const buttons: ClearButton[] = [
    { id: 'next', rect: boxToRect(dlg.buttons[0]!.hit) },
    // `[WXG-T-226]` 重玩本关（走体力闸门）。
    { id: 'retry', rect: boxToRect(dlg.buttons[1]!.hit) },
    { id: 'menu', rect: boxToRect(dlg.buttons[2]!.hit) },
    // `EP15-S4`：独立回放钮（内容框右下角；无录像时由调用方过滤掉）。
    {
      id: 'replay',
      rect: rect(
        content.x + content.w - band.replayRightInset - band.replayW,
        content.y + band.replayBottomInset,
        band.replayW,
        band.replayH,
      ),
    },
  ];
  // 牌内四段行中心（spec §3.2-4：星 44 / 用时 114 / 豆 176 / 提示 232，距 content 顶）。
  const titleY = dlg.titleCenter.cy;
  const starsY = top - band.starsFromTop;
  const timeY = top - band.timeFromTop;
  const rewardY = top - band.rewardFromTop;
  const hintY = top - band.hintFromTop;
  const comboBonusY = top - band.comboBonusFromTop;
  // 达到 3★ 时核心评价行（timeY）主显「得分 14,949」+ 右侧「新纪录」印章。
  const scoreY = timeY;
  const newBestBadge = rect(
    content.x + content.w - CLEAR_NEW_BEST_RIGHT_INSET - CLEAR_NEW_BEST_BADGE_W,
    scoreY - CLEAR_NEW_BEST_BADGE_H / 2,
    CLEAR_NEW_BEST_BADGE_W,
    CLEAR_NEW_BEST_BADGE_H,
  );
  // `[WXG-T-1191]` 2× 领豆钮：热区 176×88 右齐 content 右缘、垂直中心 = 奖例行。
  buttons.push({
    id: 'double-coins',
    rect: rect(content.x + content.w - band.doubleW, rewardY - band.doubleHitH / 2, band.doubleW, band.doubleHitH),
  });
  // `[WXG-T-1360 · T-Fix-03]` 快捷钮迁至内容带顶部三星两侧 98px 净空带：
  // 左顶 x=[content.x+4, +96] / 右顶 x=[content.x+360, +452]，与星簇 `[+98, +358]` 水平零交集；
  // y=[top-48, top-4] 位于 `timeY` / `newBestBadge` / `rewardY` / `double-coins` / `hintY` /
  // `comboBonusY` / `replay` 之上 ⇒ 全量零交集。未开启时由 `hitClearPanel` 过滤。
  const skinsShortcutRect = rect(content.x + 4, top - 48, 92, 44);
  const postcardShareRect = rect(content.x + content.w - 96, top - 48, 92, 44);
  if ((flagKey & 1) !== 0) buttons.push({ id: 'open-skins-shortcut', rect: skinsShortcutRect });
  if ((flagKey & 2) !== 0) buttons.push({ id: 'share-postcard', rect: postcardShareRect });
  // 内容区 = 模版内容带（456×256）。
  const contentRect = rect(content.x, content.y, content.w, content.h);
  const starsTotal = band.starSize * 3 + band.starGap * 2;
  const firstStar = cx - starsTotal / 2 + band.starSize / 2;
  const starX = [0, 1, 2].map((i) => firstStar + i * (band.starSize + band.starGap));
  return {
    panel: plate,
    buttons,
    titleY,
    starsY,
    timeY,
    rewardY,
    hintY,
    comboBonusY,
    scoreY,
    newBestBadge,
    skinsShortcutRect,
    postcardShareRect,
    content: contentRect,
    starX,
  };
}

/** 按钮文案（`ux-spec §3.4`；末关主钮文案为派生项；`[WXG-T-1189]` 禅意走完工三钮文案表）。 */
/** `[WXG-T-1360]` 学徒五阶晋升说明（与 `apprenticeFlowModifiers` 各档能力对齐）。 */
const PROGRESSIVE_RANK_PERKS = [
  '基础提示陪伴',
  '残局提示延长至 6 颗',
  '寻珠指路已开启',
  '寻珠更快 · 中盘更从容',
  '出师满配已开启',
] as const;

/**
 * `[WXG-T-1360 · spec §2.2-5]` L01–L08 结算下关预告文案；
 * L09 起（`arc0BossCleared`）或越界 / 0 关 ⇒ `''`。
 */
export function clearNextTeaserText(clearedCount: number, arc0BossCleared: boolean): string {
  if (arc0BossCleared) return '';
  if (!Number.isFinite(clearedCount)) return '';
  const n = Math.floor(clearedCount);
  if (n < 1 || n > 8) return '';
  if (n === 8) return '下一关：初见集终章';
  return `下一关：第 ${n + 1} 关`;
}

/**
 * `[WXG-T-1360 · spec §2.2-6]` 结算学徒解锁 / 毕业 / 正向包装行：
 * - A02 Boss 且已交棒 S12 ⇒ 毕业授匾交棒正向文案；
 * - A03 起点（`arcIndex === 3`）⇒ 新章起点正向文案；
 * - 阶位晋升（`newRank > prevRank`）⇒ `学徒 N 阶 · <能力>`；
 * - 其余 ⇒ `''`。
 */
export function clearApprenticeUnlockText(
  prevRank: number,
  newRank: number,
  s12HandedOff: boolean,
  arcIndex: number,
): string {
  if (arcIndex === 2 && s12HandedOff) return '学徒出师 · 定心印已交棒';
  if (arcIndex === 3) return '新章启程 · 学徒手艺继续';
  const prev = Number.isFinite(prevRank) ? Math.floor(prevRank) : 0;
  const next = Number.isFinite(newRank) ? Math.floor(newRank) : 0;
  if (next > prev && next >= 1 && next <= 4) {
    return `学徒 ${next} 阶 · ${PROGRESSIVE_RANK_PERKS[next]}`;
  }
  return '';
}

export function clearPanelLabel(id: ClearPanelAction, lastLevel: boolean, mode: GameMode = 'normal'): string {
  if (id === 'open-skins-shortcut') return '去装扮';
  if (id === 'share-postcard') return '寄明信片';
  if (mode === 'zen') {
    if (id === 'next') return '再拼一次';
    if (id === 'retry') return '分享';
    if (id === 'menu') return '回展厅';
    return '回放';
  }
  // `[WXG-T-1190]` 每日三钮（Q1=A）：好友榜 / 冲高分（免体力 retry）/ 回主界面。
  if (mode === 'daily') {
    if (id === 'next') return '好友榜';
    if (id === 'retry') return '冲高分';
    return '回主界面';
  }
  if (id === 'double-coins') return '▶ 2× 领豆';
  if (id === 'menu') return '回主界面';
  if (id === 'retry') return '重玩';
  if (id === 'replay') return '回放';
  return lastLevel ? '查看结果' : '下一关';
}

/** 命中测试（面板外 / 非交互期为 null）。 */
export function hitClearPanel(x: number, y: number, opts: ClearPanelOptions): ClearPanelAction | null {
  const layout = clearPanelLayout(opts);
  for (const button of layout.buttons) {
    if (button.id === 'replay' && !opts.showReplay) continue;
    if (button.id === 'double-coins' && !opts.showDoubleCoins) continue;
    if (button.id === 'open-skins-shortcut' && !opts.showSkinsShortcut) continue;
    if (button.id === 'share-postcard' && !opts.showPostcardShare) continue;
    if (rectContains(button.rect, x, y)) return button.id;
  }
  return null;
}

/**
 * 面板生命周期走共享骨架（UI-33）：入 200ms / 出 150ms、入场即可点、退场零响应。
 * 星级入场按 `ux-spec §5`「逐颗 150ms」由骨架的同一公式排出。
 */
export class ClearPanel {
  private readonly _clock = new ResultPanelClock();

  open(): void {
    this._clock.open();
  }

  close(): void {
    this._clock.close();
  }

  update(dtMs: number): void {
    this._clock.update(dtMs);
  }

  get visible(): boolean {
    return this._clock.visible;
  }

  get interactive(): boolean {
    return this._clock.interactive;
  }

  get progress(): number {
    return this._clock.progress;
  }

  /** `[WXG-T-1222]` 包 3：开合相位（模版动效单源投影；`ModalPhase` 恒名 `modalState`，§20-3）。 */
  get phase(): ModalPhase {
    return this._clock.phase;
  }

  /** 已入场的星数（`0..count`）：第 `i` 颗在 `i × CLEAR_STAR_STEP_MS` 时入场；退场中恒 0。 */
  starsShown(count: number): number {
    return this._clock.popsShown(count, CLEAR_STAR_STEP_MS);
  }

  /** 第 `index` 颗星的入场缩放（0 → 1.2 → 1 弹跳；之后恒 1）。纯呈现量。 */
  starScale(index: number): number {
    return this._clock.popScale(index, CLEAR_STAR_STEP_MS);
  }

  hitTest(x: number, y: number, opts: ClearPanelOptions): ClearPanelAction | null {
    if (!this.interactive) return null;
    return hitClearPanel(x, y, opts);
  }
}

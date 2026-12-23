/**
 * SprintSettlePanel — 冲刺结算面板（`GAME_OVER` · 冲刺态）的**逻辑**：内容行几何与按钮
 * 布局 / 命中。开合时钟走四个结算弹窗共享的骨架（UI-33 ⇒ `result-panel.ts`）。
 *
 * 与其他系统同纪律：本模块**绝不触碰玩法状态**（不写分数 / 连击 / 存档）。结算数据由
 * `BeadsGame` 持有（`SprintTracker` + `_isNewBest`），本模块只做几何与文案。
 *
 * `[WXG-T-1222]` 包 3：版面切模版 `medium` 2 钮（549×586 木牌，隐叉）—— 版面细则见
 * {@link sprintSettleLayout} 与 spec `beads-dialog-template-play §3.2-5`。
 *
 * 冻结来源
 *  - 画面：`ux/ux-spec.md` §3.5 **左列**「冲刺结算」——三行内容（「单局 N」/「最高梯位
 *    第 n 梯」/「▸×M 最高连击 K」）+ 双钮「再来一局 / 返回关卡」；§3.5 明写「冲刺归零：
 *    **不出现**续时主钮，只走左列冲刺结算」；
 *  - 相位：`gdd/core-loop.md` §4 状态表 `| 玩法·冲刺 | 倒计时归零 | 冲刺结算（无续时）|
 *    冲刺结算 |` —— 复用 `GAME_OVER` 相位（`score-combo §2.1`：「sprint 是 Game 上的 mode
 *    flag，状态机零冲刺分支」）；
 *  - 判据：`score-combo §8-11`「破纪录：sprint 结算分 > S8 最佳 → NEW BEST 显示且 S8 写入
 *    新值；≤ 最佳 → 不写不显示」——**写盘半边**已由 `_recordSprintEnd()` 承担（`score >
 *    sprintBestScore` ⇒ patch + save），本模块负责「显示」半边与按钮出口；
 *  - 动画：面板入 / 出 200 / 150ms（`ux-spec §5`「面板入 / 出」行）。
 *
 * ⚠️ 派生项（已登记台账）
 *  1. §3.5 左列**没有标题行**（首行即「单局 N」），而本面板家族（暂停 / 结算 / 失败 / 通关）
 *     都有标题 ⇒ 增「冲刺结束」标题行；几何沿用面板常量族（`CLEAR_BUTTON_*` / `PANEL_*`）；
 *  2. 「▸×M 最高连击 K」的 `M` 由 `K` **重算**（`multiplierForStreak(bestStreak)`）而不另存
 *     一个倍率字段——与 `SprintTracker.restore()` 的「streak 是唯一权威」同口径；
 *  3. `§8-11` 只说「显示 / 不显示」，未给角标位置 ⇒ 角标贴标题行右侧（同 `ad_badge` 的角标语汇）。
 */

import { DESIGN_W, liveDesignHeight } from '../config/tuning/layout.js';
import { SPRINT_SETTLE_BAND } from '../config/tuning/menu-clear.js';

import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';
import { rectContains, type PanelRect } from './pause-panel.js';
import { ResultPanelClock } from './result-panel.js';
import type { ModalPhase } from '@wxgame/framework';
import { multiplierForStreak } from './sprint.js';

/** 面板能请求的两件事（动作由 `BeadsGame` 执行）。 */
export type SprintSettleAction = 'again' | 'back';

export interface SprintSettleButton {
  readonly id: SprintSettleAction;
  readonly rect: PanelRect;
}

/** 双列凹槽子卡：文案标签（单源）+ 卡框（与绘制同源）。 */
export interface SprintSettleCard {
  readonly label: string;
  readonly card: PanelRect;
}

export interface SprintSettleLayout {
  readonly panel: PanelRect;
  /** 标题基线 y。 */
  readonly titleY: number;
  /** `NEW BEST` 彩带槽（`§8-11`：仅破纪录时渲染）。 */
  readonly badge: PanelRect;
  /** 主分值（`values[0]`）中心 y。 */
  readonly scoreY: number;
  /** 轻标「本局得分」中心 y。 */
  readonly scoreLabelY: number;
  /** 双列凹槽子卡（`[0]` 最高梯位 / `[1]` 最高连击）。 */
  readonly cards: readonly SprintSettleCard[];
  /** 两个按钮，视觉优先级序（主钮「再来一局」在前）。 */
  readonly buttons: readonly SprintSettleButton[];
}

/** 面板标题（派生项 1；§3.5 左列无标题行）。 */
export const SPRINT_SETTLE_TITLE = '冲刺结束';
/** `§8-11` 的破纪录角标文案。 */
export const SPRINT_SETTLE_NEW_BEST = 'NEW BEST';
/** `[WXG-T-1247]` 主分轻标（spec `beads-dialog-content-play §3.2-2`）。 */
export const SPRINT_SETTLE_SCORE_LABEL = '本局得分';

/** 双列子卡的静态标签（值仍单源 `sprintSettleRows`）。 */
const CARD_LABELS = ['最高梯位', '最高连击'] as const;

/** 千位分隔（§3.5 示例「单局 12,340」；非有限值/负数按 0 处理）。 */
export function formatScore(n: number): string {
  const v = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export interface SprintSettleValues {
  /** 本局结算分（= `sprint:ended.settleScore`，`§8-11` 与 §8-8 同值）。 */
  readonly score: number;
  /** 本局最远梯位（0-based ⇒ 显示 `+1`）。 */
  readonly bestStage: number;
  /** 本局最高连击。 */
  readonly bestStreak: number;
}

/**
 * 三行内容的值（`[0]` 主分焦块 / `[1..2]` 双列子卡）。纯函数 ⇒ 可直接断言文案。
 */
export function sprintSettleRows(v: SprintSettleValues): readonly string[] {
  const stage = Number.isInteger(v.bestStage) && v.bestStage > 0 ? v.bestStage : 0;
  const streak = Number.isInteger(v.bestStreak) && v.bestStreak > 0 ? v.bestStreak : 0;
  return [
    formatScore(v.score),
    `第 ${stage + 1} 梯`,
    streak > 0 ? `▸×${multiplierForStreak(streak)} 最高连击 ${streak}` : '—',
  ];
}

function rect(x: number, y: number, w: number, h: number): PanelRect {
  return { xMin: x, yMin: y, xMax: x + w, yMax: y + h };
}

/** `DialogBox`（y-up 下缘锚）→ `PanelRect`。 */
function boxToRect(b: DialogBox): PanelRect {
  return { xMin: b.x, yMin: b.y, xMax: b.x + b.w, yMax: b.y + b.h };
}

let _cache: SprintSettleLayout | null = null;
let _cacheH = -1;

/**
 * `[WXG-T-1247]` 包 2（spec `beads-dialog-content-play §3.2-2`）：布局单源仍为
 * `computeDialogLayout('medium', 2, false)` —— `NEW BEST` 彩带槽 200×64 居中于 content 顶下 40；
 * 主分焦块（值 top−108 / 轻标 top−142）；下半双列凹槽子卡 2×202×92 间距 16（中心 top−232）；
 * `again`/`back` 直取 `dlg.buttons[0..1].hit`。按 `liveDesignHeight()` 失效缓存。
 */
export function sprintSettleLayout(): SprintSettleLayout {
  const h = liveDesignHeight();
  if (_cache && _cacheH === h) return _cache;
  const band = SPRINT_SETTLE_BAND;
  const dlg = computeDialogLayout('medium', 2, false);
  const content = dlg.content;
  const top = content.y + content.h;
  const cx = content.x + content.w / 2;
  const cardPitch = band.cardW + band.cardGap;
  const cardCy = top - band.cardsCenterFromTop;
  const cards: SprintSettleCard[] = CARD_LABELS.map((label, i) => ({
    label,
    card: rect(
      cx + (i === 0 ? -1 : 1) * (cardPitch / 2) - band.cardW / 2,
      cardCy - band.cardH / 2,
      band.cardW,
      band.cardH,
    ),
  }));
  _cache = {
    panel: boxToRect(dlg.plate),
    titleY: dlg.titleCenter.cy,
    // 彩带槽水平居中、中心距 content 顶 `badgeFromTop`（y-up ⇒ 下缘 = top − fromTop − h/2）。
    badge: rect(DESIGN_W / 2 - band.badgeW / 2, top - band.badgeFromTop - band.badgeH / 2, band.badgeW, band.badgeH),
    scoreY: top - band.scoreFromTop,
    scoreLabelY: top - band.scoreLabelFromTop,
    cards,
    buttons: [
      { id: 'again', rect: boxToRect(dlg.buttons[0]!.hit) },
      { id: 'back', rect: boxToRect(dlg.buttons[1]!.hit) },
    ],
  };
  _cacheH = h;
  return _cache;
}

/** 按钮文案（`ux-spec §3.5` 左列双钮）。 */
export function sprintSettleLabel(id: SprintSettleAction): string {
  return id === 'back' ? '返回关卡' : '再来一局';
}

/** 命中测试（两钮之外 → null ⇒ 调用方零响应）。 */
export function hitSprintSettle(x: number, y: number): SprintSettleAction | null {
  for (const button of sprintSettleLayout().buttons) {
    if (rectContains(button.rect, x, y)) return button.id;
  }
  return null;
}

/**
 * 面板生命周期走共享骨架（UI-33）：入 200ms / 出 150ms、入场即可点、退场零响应。
 */
export class SprintSettlePanel {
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

  hitTest(x: number, y: number): SprintSettleAction | null {
    if (!this.interactive) return null;
    return hitSprintSettle(x, y);
  }
}

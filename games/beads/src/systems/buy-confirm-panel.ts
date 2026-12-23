/**
 * BuyConfirmPanel — 道具购买确认弹窗的**纯几何**（`ux-spec §3.7` / §3.6 v1.80 豆子出口）。
 *
 * 与其它面板同构：本模块**不碰玩法状态**（无网格 / 托盘 / 计时写），只给「板在哪、两颗钮在哪、
 * 右上叉在哪」，命中与绘制共用同一份 `buyConfirmLayout()` ⇒ 图与热区不可能漂移。
 *
 * `[WXG-T-1222]` 包 3（spec §3.1 行 4 / §3.2-3）：切 `computeDialogLayout('short', 2, true)`
 * 模版单源 —— 底板 549×404 三档预设、底双钮 216×76 距 24、右上叉 44²（命中 56²）；
 * 按 `liveDesignHeight()` 缓存失效（高屏自动居中）。价格行居中于内容区（`456×74`，
 * 上下留白 ≥19.5px）；「取消」取 `dlg.buttons[0].hit`、「确定」取 `dlg.buttons[1].hit`。
 *
 * 文案：`copy-tokens.ts`（`powerup_buy_confirm_title` / `powerup_buy_confirm_price` /
 * `btn_confirm_label` / `btn_cancel_label`）。
 */

import { liveDesignHeight } from '../config/tuning/layout.js';

import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';

/** 弹窗可请求的动作：看视频 / 豆子购买 / 右上叉取消。 */
export type BuyConfirmAction = 'buy-ad' | 'buy-confirm' | 'buy-cancel';

/** 设计坐标系轴对齐矩形（y 向上，与 `pause-panel` 同型）。 */
export interface BuyConfirmRect {
  readonly xMin: number;
  readonly yMin: number;
  readonly xMax: number;
  readonly yMax: number;
}

export interface BuyConfirmButton {
  readonly id: BuyConfirmAction;
  readonly rect: BuyConfirmRect;
}

export interface BuyConfirmLayout {
  /** 弹窗底板（模版 `plate`）。 */
  readonly panel: BuyConfirmRect;
  /** 两颗钮：`[0]` = 取消（次）、`[1]` = 确定（主）。 */
  readonly buttons: readonly BuyConfirmButton[];
  /** 标题中心 y（模版 `titleCenter`）。 */
  readonly titleY: number;
  /**
   * 内容区垂直中心（`spec §3.2-3`）。`[WXG-T-1262]` 起读数行为**价格/余额两行 ±17 对称**
   * （`ux-spec §3.7`），本字段仍为两行的对称轴。
   */
  readonly priceY: number;
  /** `[WXG-T-1222]` 包 3：模版右上叉热区（命中返 `'buy-cancel'`）。 */
  readonly closeRect: BuyConfirmRect;
}

/** `DialogBox`（y-up 下缘锚）→ `BuyConfirmRect`。 */
function boxToRect(b: DialogBox): BuyConfirmRect {
  return { xMin: b.x, yMin: b.y, xMax: b.x + b.w, yMax: b.y + b.h };
}

export function rectContains(r: BuyConfirmRect, x: number, y: number): boolean {
  return x >= r.xMin && x <= r.xMax && y >= r.yMin && y <= r.yMax;
}

let _layout2: BuyConfirmLayout | null = null;
let _layout2H = -1;
let _layout1: BuyConfirmLayout | null = null;
let _layout1H = -1;

/**
 * 静态几何（按 `liveDesignHeight()` + `adUsable` 缓存失效 ⇒ 热路径零分配）。
 */
export function buyConfirmLayout(adUsable = true): BuyConfirmLayout {
  const h = liveDesignHeight();
  if (adUsable) {
    if (_layout2 && _layout2H === h) return _layout2;
    const dlg = computeDialogLayout('short', 2, true);
    const content = dlg.content;
    _layout2 = {
      panel: boxToRect(dlg.plate),
      buttons: [
        { id: 'buy-ad', rect: boxToRect(dlg.buttons[0]!.hit) },
        { id: 'buy-confirm', rect: boxToRect(dlg.buttons[1]!.hit) },
      ],
      titleY: dlg.titleCenter.cy,
      priceY: content.y + content.h / 2,
      closeRect: boxToRect(dlg.closeHit!),
    };
    _layout2H = h;
    return _layout2;
  }
  if (_layout1 && _layout1H === h) return _layout1;
  const dlg = computeDialogLayout('short', 1, true);
  const content = dlg.content;
  _layout1 = {
    panel: boxToRect(dlg.plate),
    buttons: [
      { id: 'buy-confirm', rect: boxToRect(dlg.buttons[0]!.hit) },
    ],
    titleY: dlg.titleCenter.cy,
    priceY: content.y + content.h / 2,
    closeRect: boxToRect(dlg.closeHit!),
  };
  _layout1H = h;
  return _layout1;
}

/** 命中（模态：底双钮/单钮，右上叉为取消；板外返回 null）。 */
export function hitBuyConfirm(x: number, y: number, adUsable = true): BuyConfirmAction | null {
  const layout = buyConfirmLayout(adUsable);
  if (rectContains(layout.closeRect, x, y)) return 'buy-cancel';
  for (const button of layout.buttons) {
    if (rectContains(button.rect, x, y)) return button.id;
  }
  return null;
}

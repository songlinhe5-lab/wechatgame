/**
 * Fail overlay — ordinary-mode GAME_OVER: 续时主钮 + 重试次钮 (ux-spec §3.5 U5).
 *
 * `[WXG-T-1222]` 包 3（spec §3.1 行 2/3、§3.2-2/3）：布局单源切 `computeDialogLayout` ——
 * 时间到按 `reviveAvailable` 分档（可续时 = `medium` / 仅重试 = `short`，0 钮 + 右上叉），
 * 放弃确认 = `short` 2 钮 + 右上叉；全部按 `liveDesignHeight()` 缓存失效（高屏自动居中）。
 * 特化大钮尺寸仍读 `TIMEOUT_GEO`（426×154 / 417×137），锚定模版 `content` 零溢出：
 * - `medium`（`456×382`）：continue 顶距 24 + 间距 28 + retry = `343 ≤ 382`；
 * - `short`（`456×208`）：副标「本关已续时」中心 content 顶下 18 + retry 顶距 42 = `179 ≤ 208`；
 * - `failHint` 落牌底留白带中线（`plate.y + 45`）；
 * - `dismissHitRect` / `dismissRect` 分别对齐 `dlg.closeHit!`（56²）与 `dlg.closeCenter!`（44²）。
 *
 * Sprint GAME_OVER does not use this layout (no revive). Geometry is cached per
 * height so hit-testing and drawing share one object.
 */

import {
  REVIVE_BONUS_SEC,
  TIMEOUT_GEO,
  liveDesignHeight,
} from '../config/tuning.js';
import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';
import { rectContains, type PanelRect } from './pause-panel.js';

export type FailPanelAction = 'revive' | 'retry' | 'dismiss';
export type FailConfirmAction = 'confirm-yes' | 'confirm-no';

export interface FailPanelButton {
  readonly id: FailPanelAction;
  readonly rect: PanelRect;
}

/**
 * 布局 = **命中面**（牌框 + 钮框 + dismiss ✕）+ 档位文案锚。
 * 文字锚随模版内容区同源换算（`subtitleY` / `hintY`），视图零私抄几何。
 */
export interface FailPanelLayout {
  readonly panel: PanelRect;
  readonly buttons: readonly FailPanelButton[];
  /** ✕ **视觉**框（44²，`closeCenter` 同心内缩）——视图绘制用。 */
  readonly dismissRect: PanelRect;
  /** ✕ **热区**框（56² = `dlg.closeHit`）——`hitFailPanel` 用。 */
  readonly dismissHitRect: PanelRect;
  readonly subtitle: string;
  /** 副标中心 y（仅重试档：content 顶下 18）。 */
  readonly subtitleY: number;
  /** 一次性提示行中心 y（牌底留白带中线 `plate.y + 45`）。 */
  readonly hintY: number;
}

function rect(x: number, y: number, w: number, h: number): PanelRect {
  return { xMin: x, yMin: y, xMax: x + w, yMax: y + h };
}

/** `DialogBox`（y-up 下缘锚）→ `PanelRect`。 */
function boxToRect(b: DialogBox): PanelRect {
  return { xMin: b.x, yMin: b.y, xMax: b.x + b.w, yMax: b.y + b.h };
}

let _withRevive: FailPanelLayout | null = null;
let _withReviveH = -1;
let _retryOnly: FailPanelLayout | null = null;
let _retryOnlyH = -1;

/**
 * @param reviveAvailable when false, only the retry button is laid out
 *   (`REVIVE_MAX_PER_LEVEL` already used).
 */
export function failPanelLayout(reviveAvailable: boolean): FailPanelLayout {
  const h = liveDesignHeight();
  if (reviveAvailable) {
    if (_withRevive && _withReviveH === h) return _withRevive;
    _withRevive = buildLayout(true);
    _withReviveH = h;
    return _withRevive;
  }
  if (_retryOnly && _retryOnlyH === h) return _retryOnly;
  _retryOnly = buildLayout(false);
  _retryOnlyH = h;
  return _retryOnly;
}

function buildLayout(withRevive: boolean): FailPanelLayout {
  const g = TIMEOUT_GEO;
  const dlg = computeDialogLayout(withRevive ? 'medium' : 'short', 0, true);
  const content = dlg.content;
  const plate = boxToRect(dlg.plate);
  const cx = content.x + content.w / 2;
  const buttons: FailPanelButton[] = [];

  if (withRevive) {
    // content 顶下 24：continue 426×154（顶部大钮）。
    const continueTop = content.y + content.h - 24 - g.continueBtn.h;
    buttons.push({ id: 'revive', rect: rect(cx - g.continueBtn.w / 2, continueTop, g.continueBtn.w, g.continueBtn.h) });
  }
  // retry 417×137：medium 档在 continue 下 28；short 档顶距 content 顶 42。
  const retryTopDown = withRevive ? 24 + g.continueBtn.h + 28 : 42;
  const retryTop = content.y + content.h - retryTopDown - g.retryBtn.h;
  buttons.push({ id: 'retry', rect: rect(cx - g.retryBtn.w / 2, retryTop, g.retryBtn.w, g.retryBtn.h) });

  // dismiss ✕：热区 = dlg.closeHit（56²）；视觉框 44² 同心（closeCenter）。
  const dismissHitRect = boxToRect(dlg.closeHit!);
  const cc = dlg.closeCenter!;
  const visualR = g.dismissBtn.visualR;
  const dismissRect = rect(cc.cx - visualR, cc.cy - visualR, visualR * 2, visualR * 2);

  return {
    panel: plate,
    buttons,
    dismissRect,
    dismissHitRect,
    subtitle: withRevive ? '' : FAIL_PANEL_SUBTITLE,
    subtitleY: content.y + content.h - 18,
    hintY: plate.yMin + 45,
  };
}

export function hitFailPanel(x: number, y: number, reviveAvailable: boolean): FailPanelAction | null {
  const layout = failPanelLayout(reviveAvailable);
  for (const button of layout.buttons) {
    if (rectContains(button.rect, x, y)) return button.id;
  }
  // ✕ 命中走**热区框**（56² 不缩水）；视觉框仅供绘制。
  if (rectContains(layout.dismissHitRect, x, y)) return 'dismiss';
  return null;
}

/**
 * 放弃确认对话框布局（模版 `short` 2 钮 + 右上叉，叠在 Fail 弹窗之上）。
 * 两钮：左"取消" → 'confirm-no'、右"确定放弃" → 'confirm-yes'；
 * 副文「本局进度将丢失」居中于内容区（`456×74`）。
 */
export interface FailConfirmLayout {
  readonly plate: PanelRect;
  readonly titleY: number;
  readonly msgY: number;
  readonly buttons: readonly { id: FailConfirmAction; rect: PanelRect }[];
  /** `[WXG-T-1222]` 包 3：模版右上叉热区（命中返 `'confirm-no'`）。 */
  readonly closeRect: PanelRect;
}

let _confirmLayout: FailConfirmLayout | null = null;
let _confirmLayoutH = -1;

export function failConfirmLayout(): FailConfirmLayout {
  const h = liveDesignHeight();
  if (_confirmLayout && _confirmLayoutH === h) return _confirmLayout;
  const dlg = computeDialogLayout('short', 2, true);
  const content = dlg.content;
  _confirmLayout = {
    plate: boxToRect(dlg.plate),
    titleY: dlg.titleCenter.cy,
    msgY: content.y + content.h / 2,
    buttons: [
      { id: 'confirm-no', rect: boxToRect(dlg.buttons[0]!.hit) },
      { id: 'confirm-yes', rect: boxToRect(dlg.buttons[1]!.hit) },
    ],
    closeRect: boxToRect(dlg.closeHit!),
  };
  _confirmLayoutH = h;
  return _confirmLayout;
}

export function hitFailConfirm(x: number, y: number): FailConfirmAction | null {
  const layout = failConfirmLayout();
  // `[WXG-T-1222]` 包 3：右上叉与「取消」同语义（点即取消放弃、回到时间到）。
  if (rectContains(layout.closeRect, x, y)) return 'confirm-no';
  for (const b of layout.buttons) {
    if (rectContains(b.rect, x, y)) return b.id;
  }
  return null;
}

/** 放弃确认对话框标题。 */
export const FAIL_CONFIRM_TITLE = '确定放弃本关？';
/** 放弃确认对话框说明。 */
export const FAIL_CONFIRM_MSG = '本局进度将丢失';
/** 放弃确认对话框主按钮。 */
export const FAIL_CONFIRM_YES = '确定放弃';
/** 放弃确认对话框次按钮。 */
export const FAIL_CONFIRM_NO = '取消';

/** 板标题（稿 `231:284`）。 */
export const FAIL_PANEL_TITLE = '时间到';
/** 仅重试档的说明行（产品补文案，稿上无此行）。 */
export const FAIL_PANEL_SUBTITLE = '本关已续时';
/**
 * 续时钮副行（稿 `233:40`「看广告能增加60秒时间」）——**秒数由 §3.11 缩放值派生**：
 * 模块级按整数秒缓存文案 ⇒ `updateTimeoutViewModel` 逐帧热路径零字符串分配。
 */
const _reviveHintCache = new Map<number, string>();

/** Button copy — 主行只写动作（稿 `233:39` / `233:49`）；「增加多少秒」落在副行 {@link failPanelHint}。 */
export function failPanelLabel(id: FailPanelAction): string {
  return id === 'revive' ? '继续本关' : '重试本关';
}

/** 续时钮副行文案（按本关实际加秒数生成并缓存，缺省回落 `REVIVE_BONUS_SEC`）。 */
export function failPanelHint(bonusSec: number = REVIVE_BONUS_SEC): string {
  const sec = Number.isFinite(bonusSec) && bonusSec > 0 ? Math.round(bonusSec) : REVIVE_BONUS_SEC;
  let text = _reviveHintCache.get(sec);
  if (text === undefined) {
    text = `看广告能增加${sec}秒时间`;
    _reviveHintCache.set(sec, text);
  }
  return text;
}

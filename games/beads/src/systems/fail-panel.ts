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

import { REVIVE_BONUS_SEC } from '../config/tuning/gameplay-timer.js';
import { liveDesignHeight } from '../config/tuning/layout.js';
import { TIMEOUT_GEO } from '../config/tuning/timeout-panel.js';

import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';
import { rectContains, type PanelRect } from './pause-panel.js';

export type FailPanelAction = 'revive' | 'calm-retry' | 'retry' | 'menu' | 'dismiss';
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
let _withReviveCalm: FailPanelLayout | null = null;
let _withReviveCalmH = -1;
let _calmOnly: FailPanelLayout | null = null;
let _calmOnlyH = -1;
let _retryOnly: FailPanelLayout | null = null;
let _retryOnlyH = -1;

/**
 * @param reviveAvailable when false, only the retry button is laid out
 *   (`REVIVE_MAX_PER_LEVEL` already used).
 * @param calmOfferAvailable `[WXG-T-1270]` 失败面板是否还出「从容一局」大钮
 *   （连败 ≥2 门，真源 = `BeadsGame.calmOfferAvailable`）；与 revive 组成 2×2 四态缓存。
 */
export function failPanelLayout(reviveAvailable: boolean, calmOfferAvailable = false): FailPanelLayout {
  const h = liveDesignHeight();
  if (reviveAvailable) {
    if (calmOfferAvailable) {
      if (_withReviveCalm && _withReviveCalmH === h) return _withReviveCalm;
      _withReviveCalm = buildCalmLayout(true);
      _withReviveCalmH = h;
      return _withReviveCalm;
    }
    if (_withRevive && _withReviveH === h) return _withRevive;
    _withRevive = buildLayout(true);
    _withReviveH = h;
    return _withRevive;
  }
  if (calmOfferAvailable) {
    if (_calmOnly && _calmOnlyH === h) return _calmOnly;
    _calmOnly = buildCalmLayout(false);
    _calmOnlyH = h;
    return _calmOnly;
  }
  if (_retryOnly && _retryOnlyH === h) return _retryOnly;
  _retryOnly = buildLayout(false);
  _retryOnlyH = h;
  return _retryOnly;
}

/** `[WXG-T-1270]` 从容一局大钮几何（medium 内容区 292：顶距 12 + 续时 154 + 间隔 18 + 从容 96 = 280 ≤ 292）。 */
const CALM_BTN_TOP = 12;
const CALM_BTN_GAP = 18;
const CALM_BTN_H = 96;

/**
 * `[WXG-T-1270]` 含「从容一局」钮的失败面板（模版 `medium`，底双钮同 {@link buildLayout}）：
 * - 有续时钮：续时钮顶距 12，从容钮（高 96）随其下（间隔 18）；
 * - 无续时钮：从容钮复用续时大钮几何（426×154）垂直居中于内容区。
 * 副标不印（大钮档无「本关已续时」行）。
 */
function buildCalmLayout(withRevive: boolean): FailPanelLayout {
  const g = TIMEOUT_GEO;
  const dlg = computeDialogLayout('medium', 2, false);
  const content = dlg.content;
  const plate = boxToRect(dlg.plate);
  const cx = content.x + content.w / 2;
  const buttons: FailPanelButton[] = [];

  if (withRevive) {
    // y-up：revive 顶距 12（自内容区上缘起算），calm（高 96）随其下（间隔 18）。
    const reviveY = content.y + content.h - CALM_BTN_TOP - g.continueBtn.h;
    buttons.push({ id: 'revive', rect: rect(cx - g.continueBtn.w / 2, reviveY, g.continueBtn.w, g.continueBtn.h) });
    const calmY = reviveY - CALM_BTN_GAP - CALM_BTN_H;
    buttons.push({ id: 'calm-retry', rect: rect(cx - g.continueBtn.w / 2, calmY, g.continueBtn.w, CALM_BTN_H) });
  } else {
    const calmY = content.y + (content.h - g.continueBtn.h) / 2;
    buttons.push({ id: 'calm-retry', rect: rect(cx - g.continueBtn.w / 2, calmY, g.continueBtn.w, g.continueBtn.h) });
  }
  // 底部左右双钮（参考暂停对话框）：左「重试本关」、右「回主菜单」，直取模版钮行（216×76 距 24）。
  const rowBtns = dlg.buttons;
  buttons.push({ id: 'retry', rect: boxToRect(rowBtns[0]!.hit) });
  buttons.push({ id: 'menu', rect: boxToRect(rowBtns[1]!.hit) });

  // 无关闭叉（dialog-unified-spec §1 C 类强决策）；保留空矩形以维持接口签名兼容。
  const zeroRect = rect(0, 0, 0, 0);

  return {
    panel: plate,
    buttons,
    dismissRect: zeroRect,
    dismissHitRect: zeroRect,
    subtitle: '',
    subtitleY: content.y + content.h / 2,
    hintY: plate.yMin + 27,
  };
}

function buildLayout(withRevive: boolean): FailPanelLayout {
  const g = TIMEOUT_GEO;
  const dlg = computeDialogLayout(withRevive ? 'medium' : 'short', 2, false);
  const content = dlg.content;
  const plate = boxToRect(dlg.plate);
  const cx = content.x + content.w / 2;
  const buttons: FailPanelButton[] = [];

  if (withRevive) {
    // 续时特化大钮（426×154）垂直居中于内容区（292 高）。
    const continueY = content.y + (content.h - g.continueBtn.h) / 2;
    buttons.push({ id: 'revive', rect: rect(cx - g.continueBtn.w / 2, continueY, g.continueBtn.w, g.continueBtn.h) });
  }
  // 底部左右双钮（参考暂停对话框）：左「重试本关」、右「回主菜单」，直取模版钮行（216×76 距 24）。
  const rowBtns = dlg.buttons;
  buttons.push({ id: 'retry', rect: boxToRect(rowBtns[0]!.hit) });
  buttons.push({ id: 'menu', rect: boxToRect(rowBtns[1]!.hit) });

  // 无关闭叉（dialog-unified-spec §1 C 类强决策）；保留空矩形以维持接口签名兼容。
  const zeroRect = rect(0, 0, 0, 0);

  return {
    panel: plate,
    buttons,
    dismissRect: zeroRect,
    dismissHitRect: zeroRect,
    subtitle: withRevive ? '' : FAIL_PANEL_SUBTITLE,
    subtitleY: content.y + content.h / 2,
    hintY: plate.yMin + 27,
  };
}

export function hitFailPanel(x: number, y: number, reviveAvailable: boolean, calmOfferAvailable = false): FailPanelAction | null {
  const layout = failPanelLayout(reviveAvailable, calmOfferAvailable);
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
  const dlg = computeDialogLayout('short', 2, false);
  const content = dlg.content;
  _confirmLayout = {
    plate: boxToRect(dlg.plate),
    titleY: dlg.titleCenter.cy,
    msgY: content.y + content.h / 2,
    buttons: [
      { id: 'confirm-no', rect: boxToRect(dlg.buttons[0]!.hit) },
      { id: 'confirm-yes', rect: boxToRect(dlg.buttons[1]!.hit) },
    ],
    closeRect: rect(0, 0, 0, 0),
  };
  _confirmLayoutH = h;
  return _confirmLayout;
}

export function hitFailConfirm(x: number, y: number): FailConfirmAction | null {
  const layout = failConfirmLayout();
  for (const b of layout.buttons) {
    if (rectContains(b.rect, x, y)) return b.id;
  }
  return null;
}

/** 放弃确认对话框标题。 */
export const FAIL_CONFIRM_TITLE = '确定放弃？';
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

/** Button copy — 主行只写动作（稿 `233:39` / 模版底双钮）；「增加多少秒」落在副行 {@link failPanelHint}。 */
export function failPanelLabel(id: FailPanelAction): string {
  if (id === 'revive') return '继续本关';
  if (id === 'calm-retry') return FAIL_CALM_BTN_LABEL;
  if (id === 'menu') return '回主菜单';
  return '重试本关';
}

/** `[WXG-T-1270]` 从容一局钮主行。 */
export const FAIL_CALM_BTN_LABEL = '从容一局';
/** `[WXG-T-1270]` 从容一局钮副行（规则摘要：时长 +20% · 星级封顶 1★）。 */
export const FAIL_CALM_BTN_HINT = '时长+20% · 封顶1★';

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

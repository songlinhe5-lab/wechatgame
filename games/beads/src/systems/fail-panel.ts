/**
 * Fail overlay — ordinary-mode GAME_OVER: 续时主钮 + 重试次钮 (ux-spec §3.5 U5).
 *
 * `[WXG-T-614]` 版式换 Figma「倒计时结束弹窗」木牌稿：几何单源 =
 * `config/tuning/timeout-panel.ts::TIMEOUT_GEO`（**牌内相对锚**，y 向下）；本文件只做
 * 「牌内锚 → 设计空间 y-up」换算 + 逐机居中位移，⛔ 不再自持一套宽高。
 *
 * Sprint GAME_OVER does not use this layout (no revive). Geometry is static so
 * hit-testing and drawing share one object.
 */

import {
  DESIGN_H,
  DESIGN_W,
  REVIVE_BONUS_SEC,
  TIMEOUT_GEO,
  dialogShiftY,
} from '../config/tuning.js';
import { rectContains, type PanelRect } from './pause-panel.js';

export type FailPanelAction = 'revive' | 'retry' | 'dismiss';
export type FailConfirmAction = 'confirm-yes' | 'confirm-no';

export interface FailPanelButton {
  readonly id: FailPanelAction;
  readonly rect: PanelRect;
}

/**
 * 布局 = **命中面**（牌框 + 钮框 + dismiss ✕）+ 档位文案。
 * 文字锚不在本表：视图侧由 `TIMEOUT_GEO` 的牌内锚直接换算。
 */
export interface FailPanelLayout {
  readonly panel: PanelRect;
  readonly buttons: readonly FailPanelButton[];
  /** ✕ **视觉**框（`[WXG-T-1097]` 44²，`visualR`）——视图绘制用。 */
  readonly dismissRect: PanelRect;
  /** ✕ **热区**框（56²，`r` 不缩水）——`hitFailPanel` 用。 */
  readonly dismissHitRect: PanelRect;
  readonly subtitle: string;
}

function rect(x: number, y: number, w: number, h: number): PanelRect {
  return { xMin: x, yMin: y, xMax: x + w, yMax: y + h };
}

let _withRevive: FailPanelLayout | null = null;
let _retryOnly: FailPanelLayout | null = null;

/**
 * @param reviveAvailable when false, only the retry button is laid out
 *   (`REVIVE_MAX_PER_LEVEL` already used).
 */
export function failPanelLayout(reviveAvailable: boolean): FailPanelLayout {
  if (reviveAvailable) {
    if (_withRevive) return _withRevive;
    _withRevive = buildLayout(true);
    return _withRevive;
  }
  if (_retryOnly) return _retryOnly;
  _retryOnly = buildLayout(false);
  return _retryOnly;
}

function buildLayout(withRevive: boolean): FailPanelLayout {
  const g = TIMEOUT_GEO;
  const plateW = g.plate.w;
  const plateH = withRevive ? g.plate.h : g.plate.hRetryOnly;
  const plateX = (DESIGN_W - plateW) / 2;
  // `[WXG-T-323]` 中心对齐手机中心（两档各自居中 ⇒ 牌高变化不带走中心）。
  const plateY = (DESIGN_H - plateH) / 2 + dialogShiftY();
  const plate = rect(plateX, plateY, plateW, plateH);
  /** 牌内锚（自牌顶 y 向下）→ 设计空间框：水平居中于牌、`yMin = 牌顶 − yDown − h`。 */
  const slot = (w: number, h: number, yDown: number): PanelRect =>
    rect(plateX + (plateW - w) / 2, plateY + plateH - yDown - h, w, h);
  const buttons: FailPanelButton[] = [];

  if (withRevive) {
    buttons.push({ id: 'revive', rect: slot(g.continueBtn.w, g.continueBtn.h, g.continueBtn.yDown) });
  }
  // 仅重试档：重试钮**上移进主钮槽**（牌高 404 = 586 − 154 − 28）⇒ 牌底留白 90 不变，
  // ⛔ 不沿用 586 档的 yDown 359（那会把钮甩到牌外）。
  const retryYDown = withRevive ? g.retryBtn.yDown : g.continueBtn.yDown;
  buttons.push({ id: 'retry', rect: slot(g.retryBtn.w, g.retryBtn.h, retryYDown) });

  // dismiss ✕ 按钮（右上角，相对牌框）：热区 r=28 / 视觉 visualR=22（T-1097 拆分），距 rightInset/topInset。
  // 两框**同心**：视觉框内缩量 = (r − visualR)。
  const dg = g.dismissBtn;
  const dismissHitRect = rect(
    plateX + plateW - dg.r * 2 - dg.rightInset,
    plateY + plateH - dg.r * 2 - dg.topInset,
    dg.r * 2, dg.r * 2,
  );
  const inset = dg.r - dg.visualR;
  const dismissRect = rect(
    dismissHitRect.xMin + inset,
    dismissHitRect.yMin + inset,
    dg.visualR * 2, dg.visualR * 2,
  );

  return {
    panel: plate,
    buttons,
    dismissRect,
    dismissHitRect,
    subtitle: withRevive ? '' : FAIL_PANEL_SUBTITLE,
  };
}

export function hitFailPanel(x: number, y: number, reviveAvailable: boolean): FailPanelAction | null {
  const layout = failPanelLayout(reviveAvailable);
  for (const button of layout.buttons) {
    if (rectContains(button.rect, x, y)) return button.id;
  }
  // `[WXG-T-1097]` ✕ 命中走**热区框**（56² 不缩水）；视觉框仅供绘制。
  if (rectContains(layout.dismissHitRect, x, y)) return 'dismiss';
  return null;
}

/**
 * 放弃确认对话框布局（屏内绝对锚，叠在 Fail 弹窗之上）。
 * 两钮：左"取消" → 'confirm-no'、右"确定放弃" → 'confirm-yes'。
 */
export interface FailConfirmLayout {
  readonly plate: PanelRect;
  readonly titleY: number;
  readonly msgY: number;
  readonly buttons: readonly { id: FailConfirmAction; rect: PanelRect }[];
}

let _confirmLayout: FailConfirmLayout | null = null;

export function failConfirmLayout(): FailConfirmLayout {
  if (_confirmLayout) return _confirmLayout;
  const g = TIMEOUT_GEO.confirmAbandon;
  const pw = g.plate.w, ph = g.plate.h;
  const px = (DESIGN_W - pw) / 2;
  const py = (DESIGN_H - ph) / 2; // 屏中心
  const plate = rect(px, py, pw, ph);
  const btnyDown = ph - g.btnYDown - g.btnH; // 按钮上缘 y 向下
  const btnYUp = py + ph - btnyDown - g.btnH; // 设计空间 y 向上
  const totalBtnW = g.btnW * 2 + g.btnGap;
  const firstX = px + (pw - totalBtnW) / 2;
  _confirmLayout = {
    plate,
    titleY: py + ph - g.titleCyDown,
    msgY: py + ph - g.msgCyDown,
    buttons: [
      { id: 'confirm-no', rect: rect(firstX, btnYUp, g.btnW, g.btnH) },
      { id: 'confirm-yes', rect: rect(firstX + g.btnW + g.btnGap, btnYUp, g.btnW, g.btnH) },
    ],
  };
  return _confirmLayout;
}

export function hitFailConfirm(x: number, y: number): FailConfirmAction | null {
  for (const b of failConfirmLayout().buttons) {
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

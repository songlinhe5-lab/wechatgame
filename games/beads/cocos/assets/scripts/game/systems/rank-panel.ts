/**
 * RankPanel — 好友榜面板**占位**（ADR-0035 §5.2 S-3）。
 *
 * 职责：面板开合、状态文案、布局与命中；主域 ⇄ 子域的收发**只经**
 * `OpenDataProvider`（S-1 协议 / S-2 透传）。本模块不碰 `wx`、不碰子域工程
 * （S-4/S-5 才接真宿主）。
 *
 * 协议约束（ADR-0035 §3.1）：
 *  - 子域只回 `ready` / `rank:ready{count}` / `rank:error{code}`，**不回好友明细**
 *    ⇒ 面板不显示「第 N」、不画头像行。
 *  - `open` 只发 `init`；收到 `ready` 且版本兼容才发 `rank:query`（同一次 open 只发一次）。
 *
 * 布局与命中同源（`rankPanelLayout` 按 `hasSettings` 缓存两份）；开合走四弹窗共享的
 * `ResultPanelClock`（UI-33）。板面 = 关卡详情木牌 581×1044（2026-11-30 Figma `501:40` 定稿）。
 */

import {
  DESIGN_H,
  LEVEL_DETAIL_GEO,
  RANK_PANEL_GEO,
  RANK_RULE_LINES,
  TOUCH_MIN,
  dialogShiftY,
} from '../config/tuning';
import { OPEN_DATA_VERSION, canAuthorizeOpenData, isCanvasBackedOpenData } from '../../framework/index';
import type {
  OpenDataProvider,
  OpenDataTheme,
  OpenDataToHost,
  RankBoard,
} from '../../framework/index';
import { isCompatibleOpenDataVersion } from '../../framework/index';
import { rectContains, type PanelRect } from './pause-panel';
import { ResultPanelClock } from './result-panel';

/** 面板状态。`unsupported` = 宿主没有 `services.openData`（Node / web / 旧宿主）。 */
export type RankPanelState =
  | 'unsupported'
  | 'loading'
  | 'ready'
  | 'empty'
  | 'no-auth'
  | 'fail'
  | 'incompatible';

/** 面板按钮动作（`back` 常驻；`settings` 仅宿主提供钩子时出现；`close` = 右上 ✕，同 `back`）。 */
export type RankPanelAction = 'back' | 'settings' | 'close';

export interface RankButton {
  readonly id: RankPanelAction;
  readonly rect: PanelRect;
}

export interface RankPanelLayout {
  /** 对话框底板（与结算面板同源位移）。 */
  readonly panel: PanelRect;
  readonly buttons: readonly RankButton[];
  readonly titleY: number;
  readonly subtitleY: number;
  /** 规则说明三行的中线 y（顺序 = `RANK_RULE_LINES`）。 */
  readonly rulesY: readonly number[];
  /** 好友列表容器（子域画布区；ready 时由子域填充）。 */
  readonly list: PanelRect;
  /** 空态卡（非 ready 时主域画卡 + 状态文案）。 */
  readonly card: PanelRect;
  readonly statusY: number;
}

/** 视图只读契约；`settings` = 是否渲染「去设置开启」（需宿主支持授权）；`canvas` = 好友行由子域画布绘制。 */
export interface RankPanelView {
  readonly visible: boolean;
  readonly progress: number;
  readonly interactive: boolean;
  readonly state: RankPanelState;
  readonly count: number;
  readonly board: RankBoard;
  readonly settings: boolean;
  readonly canvas: boolean;
}

export interface RankPanelOptions {
  /** 随 `init` 下行的主题（子域不能 import `palette.ts`）。 */
  readonly theme: OpenDataTheme;
  /** 「去设置开启」钩子；未提供 ⇒ 不渲染该钮（避免死按钮，S-5 再接）。 */
  readonly openSettings?: () => void;
}

/** 榜页标题（ADR-0035 §3.4）。 */
export const RANK_PANEL_TITLE = '好友榜';
export const RANK_PANEL_SUBTITLE_TOTAL = '总榜';
export const RANK_PANEL_SUBTITLE_LEVEL = '本关';
export const RANK_BUTTON_BACK = '返回';
export const RANK_BUTTON_SETTINGS = '去设置开启';
/** 副标题 `总榜 · 共 N 位好友上榜` 的分隔符（ready 态拼接）。 */
export const RANK_SUBTITLE_SEP = ' · ';
/** 单次查询条数（`rank:query.limit`）；主域拿不到明细，只影响子域画布行数。 */
export const RANK_QUERY_LIMIT = 10;
/** 子域画布纹理 id（宿主 blit 载体按此 id 解析 `sharedCanvas`）。 */
export const RANK_OPEN_DATA_TEXTURE = 'opendata.rank.canvas';
/** 子域画布超采样倍率（固定 2x：纹理清晰度与显存折中；真机可调）。 */
export const RANK_CANVAS_DPR = 2;

/** 主题源（结构类型 ⇒ systems 层⛔ 依赖 `view/palette.ts`；调用方传 `BeadsPalette` 即可）。 */
export interface RankThemeSource {
  readonly panel: string;
  readonly woodFace: string;
  readonly woodFacePressed: string;
  readonly woodText: string;
  readonly text: string;
  readonly accentPrimary: string;
}

/**
 * 子域主题（随 `init` 下行；子域不能 import `palette.ts`）。
 * 构造期调用一次即可；返回对象不被本层缓存。
 */
export function rankTheme(palette: RankThemeSource): OpenDataTheme {
  // 2026-11-30 Figma 定稿：行底 = 设置项木面（`woodFace`）；行字 = 奶油 `woodText`（#F8E0BC 同族）；
  // 自己行 = 深一档木面（黄色高亮由子域画布自绘，主题只管底色）。
  return {
    bg: palette.panel,
    rowBg: palette.woodFace,
    rowBgSelf: palette.woodFacePressed,
    text: palette.woodText,
    accent: palette.woodText,
    avatarSize: 56,
    rowH: TOUCH_MIN,
    fontPx: 26,
  };
}

const STATUS_TEXT: Readonly<Record<Exclude<RankPanelState, 'ready'>, string>> = {
  unsupported: '当前环境不支持好友榜',
  loading: '正在加载…',
  empty: '还没有好友上榜，去邀请一位',
  'no-auth': '未授权，无法显示好友榜',
  fail: '好友榜暂时打不开，稍后再试',
  incompatible: '好友榜版本不匹配，请更新后再试',
};

/** 状态行文案（`ready` 带计数；其余为常量表）。 */
export function rankStatusText(state: RankPanelState, count: number): string {
  if (state === 'ready') return `共 ${count} 位好友上榜`;
  return STATUS_TEXT[state];
}

function rect(x: number, y: number, w: number, h: number): PanelRect {
  return { xMin: x, yMin: y, xMax: x + w, yMax: y + h };
}

let _plain: RankPanelLayout | null = null;
let _withSettings: RankPanelLayout | null = null;

/** 静态几何，按 `hasSettings` 缓存两份（运行时不变 ⇒ 不逐帧分配）。 */
export function rankPanelLayout(hasSettings: boolean): RankPanelLayout {
  if (hasSettings) {
    _withSettings ??= build(true);
    return _withSettings;
  }
  _plain ??= build(false);
  return _plain;
}

function build(hasSettings: boolean): RankPanelLayout {
  // 木牌 = 关卡详情同款（`LEVEL_DETAIL_GEO.plate`，yDown 166 ⇒ 底缘距屏底 124）；几何单源 `RANK_PANEL_GEO`。
  const p = LEVEL_DETAIL_GEO.plate;
  const panel = rect(p.x, DESIGN_H - p.yDown - p.h + dialogShiftY(), p.w, p.h);
  const g = RANK_PANEL_GEO;
  // 板内相对锚（y 向下）→ 设计空间 y 向上：`yMax − yDown`。
  const up = (yDown: number): number => panel.yMax - yDown;
  const btnW = g.btn.w;
  const btnH = g.btn.h;
  const rowY = up(g.btn.yDown) - btnH;
  const buttons: RankButton[] = [];
  if (hasSettings) {
    // 两钮整行居中：左「返回」/ 右「去设置开启」（整行宽 = 空态卡宽）。
    const total = btnW * 2 + g.btn.gap;
    const left = panel.xMin + (p.w - total) / 2;
    buttons.push({ id: 'back', rect: rect(left, rowY, btnW, btnH) });
    buttons.push({ id: 'settings', rect: rect(left + btnW + g.btn.gap, rowY, btnW, btnH) });
  } else {
    buttons.push({ id: 'back', rect: rect(panel.xMin + (p.w - btnW) / 2, rowY, btnW, btnH) });
  }
  // ✕：视觉 38² 居中于 `close.cx/cyDown`，热区 `TOUCH_MIN` 方钮。
  const closeX = panel.xMin + g.close.cx;
  const closeY = up(g.close.cyDown);
  buttons.push({ id: 'close', rect: rect(closeX - TOUCH_MIN / 2, closeY - TOUCH_MIN / 2, TOUCH_MIN, TOUCH_MIN) });

  const rulesY: number[] = [];
  for (let i = 0; i < RANK_RULE_LINES.length; i += 1) {
    rulesY.push(up(g.rules.firstCyDown + i * g.rules.pitch));
  }
  return {
    panel,
    buttons,
    titleY: up(g.title.cyDown),
    subtitleY: up(g.subtitle.cyDown),
    rulesY,
    list: rect(panel.xMin + (p.w - g.card.w) / 2, up(g.list.top) - g.list.h, g.card.w, g.list.h),
    card: rect(panel.xMin + (p.w - g.card.w) / 2, up(g.card.top) - g.card.h, g.card.w, g.card.h),
    statusY: up(g.card.top + g.card.h / 2),
  };
}

/**
 * 面板**静态边界**命中（不看开合相位）。`[WXG-T-442]` 只给输入的「余震」判定用：
 * 退场期（`visible` 仍 true、`interactive` 已 false）落在板上的点击仍算面板的，
 * ⛔ 不放给底页 —— 否则「返回」位置连点会穿到下方橱窗（= 误进选关页）。
 */
export function rankPanelContains(x: number, y: number, hasSettings: boolean): boolean {
  return rectContains(rankPanelLayout(hasSettings).panel, x, y);
}

/** 命中测试（退场期 / 未显示 ⇒ null）。 */
export function hitRankPanel(
  x: number,
  y: number,
  hasSettings: boolean,
): RankPanelAction | null {
  for (const button of rankPanelLayout(hasSettings).buttons) {
    if (rectContains(button.rect, x, y)) return button.id;
  }
  return null;
}

interface MutableRankPanelView {
  visible: boolean;
  progress: number;
  interactive: boolean;
  state: RankPanelState;
  count: number;
  board: RankBoard;
  settings: boolean;
  canvas: boolean;
}

/** 关档默认视图（快照缺省 / 金样本字面量用；冻结共享实例）。 */
export const CLOSED_RANK_VIEW: RankPanelView = Object.freeze({
  visible: false,
  progress: 0,
  interactive: false,
  state: 'unsupported',
  count: 0,
  board: 'settle-total',
  settings: false,
  canvas: false,
});

export class RankPanel {
  private readonly _clock = new ResultPanelClock();
  private readonly _theme: OpenDataTheme;
  private readonly _openSettings: (() => void) | undefined;
  private _provider: OpenDataProvider | null = null;
  private _unsub: (() => void) | null = null;
  private _canvasBacked = false;
  private _canAuth = false;
  private _board: RankBoard = 'settle-total';
  private _key = '';
  private _state: RankPanelState = 'unsupported';
  private _count = 0;
  private _queried = false;
  private readonly _view: MutableRankPanelView = {
    visible: false,
    progress: 0,
    interactive: false,
    state: 'unsupported',
    count: 0,
    board: 'settle-total',
    settings: false,
    canvas: false,
  };

  constructor(options: RankPanelOptions) {
    this._theme = options.theme;
    this._openSettings = options.openSettings;
  }

  /** 订阅宿主 Provider；`null` = 宿主无该能力（打开时落 `unsupported`）。幂等。 */
  attach(provider: OpenDataProvider | null): void {
    if (provider === this._provider) return;
    this.detach();
    if (!provider) return;
    this._provider = provider;
    this._canvasBacked = isCanvasBackedOpenData(provider);
    this._canAuth = canAuthorizeOpenData(provider);
    this._unsub = provider.onMessage((event) => this._onMessage(event));
  }

  /** 退订 Provider（幂等；销毁后 `send` 不再发）。 */
  detach(): void {
    this._unsub?.();
    this._unsub = null;
    this._provider = null;
    this._canvasBacked = false;
    this._canAuth = false;
  }

  /**
   * 打开面板。先 `render:visible=true` + `init`；`ready` 后在
   * {@link _onMessage} 里补 `rank:query`。
   *
   * `authDenied` = 宿主已判定授权拒绝 ⇒ 直接落 `no-auth`（真机无反向通道，
   * 不能等子域回 `rank:error`）。画布宿主没有 `ready` 回执 ⇒ 立即 query。
   */
  open(board: RankBoard, key: string, authDenied = false): void {
    this._board = board;
    this._key = key;
    this._count = 0;
    this._queried = false;
    this._clock.open();
    const provider = this._provider;
    if (!provider) {
      this._state = 'unsupported';
      return;
    }
    provider.send({ type: 'render:visible', visible: true });
    if (authDenied) {
      this._state = 'no-auth';
      return;
    }
    if (this._canvasBacked) {
      provider.send({
        type: 'render:resize',
        width: RANK_PANEL_GEO.card.w,
        height: RANK_PANEL_GEO.list.h,
        dpr: RANK_CANVAS_DPR,
      });
    }
    this._state = 'loading';
    provider.send({ type: 'init', version: OPEN_DATA_VERSION, theme: this._theme, board });
    if (this._canvasBacked) {
      // WeChat has no subdomain → host channel: don't wait for `ready`.
      this._state = 'ready';
      this._queried = true;
      provider.send({
        type: 'rank:query',
        board,
        key,
        order: 'desc',
        limit: RANK_QUERY_LIMIT,
      });
    }
  }

  /** 关闭面板（退场期仍可见；`render:visible=false` 只发一次）。 */
  close(): void {
    if (!this.visible) return;
    this._clock.close();
    this._provider?.send({ type: 'render:visible', visible: false });
    this._queried = false;
  }

  update(dtMs: number): void {
    this._clock.update(dtMs);
  }

  hitTest(x: number, y: number): RankPanelAction | null {
    if (!this.interactive) return null;
    return hitRankPanel(x, y, this._settingsVisible);
  }

  /** 静态边界命中（相位无关；退场期余震判定见 {@link rankPanelContains}）。 */
  contains(x: number, y: number): boolean {
    return rankPanelContains(x, y, this._settingsVisible);
  }

  tap(action: RankPanelAction): void {
    if (action === 'settings') {
      this._openSettings?.();
    } else {
      this.close();
    }
  }

  /** 复用视图对象（热路径零分配）。 */
  view(): RankPanelView {
    const v = this._view;
    v.visible = this.visible;
    v.progress = this.progress;
    v.interactive = this.interactive;
    v.state = this._state;
    v.count = this._count;
    v.board = this._board;
    v.settings = this._settingsVisible;
    v.canvas = this._canvasBacked;
    return v;
  }

  private get _settingsVisible(): boolean {
    return this._openSettings !== undefined && this._canAuth;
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

  get state(): RankPanelState {
    return this._state;
  }

  get count(): number {
    return this._count;
  }

  get board(): RankBoard {
    return this._board;
  }

  private _onMessage(event: OpenDataToHost): void {
    if (!this.visible) return;
    switch (event.type) {
      case 'ready': {
        if (!isCompatibleOpenDataVersion(event.version)) {
          this._state = 'incompatible';
          return;
        }
        if (this._queried) return;
        this._queried = true;
        this._provider?.send({
          type: 'rank:query',
          board: this._board,
          key: this._key,
          order: 'desc',
          limit: RANK_QUERY_LIMIT,
        });
        return;
      }
      case 'rank:ready': {
        if (event.board !== this._board) return;
        this._count = event.count;
        this._state = event.count > 0 ? 'ready' : 'empty';
        return;
      }
      case 'rank:error': {
        if (event.board !== this._board) return;
        // `api-missing` 对玩家等同「打不开」；`empty` 保留独立文案（ADR §3.4）。
        this._state = event.code === 'no-auth' ? 'no-auth' : event.code === 'empty' ? 'empty' : 'fail';
        return;
      }
      default:
        return;
    }
  }
}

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

import { TOUCH_MIN } from '../config/tuning/board-tray.js';
import { liveDesignHeight } from '../config/tuning/layout.js';
import { RANK_PANEL_GEO, RANK_RULE_LINES } from '../config/tuning/rank-panel.js';

// `[WXG-T-1220 §3.2-8]` 板 / ✕ / 底钮行几何单源（纯几何件在 tuning 层 ⇒ `systems → config/tuning` 正向依赖，L6 无环）。
import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';
import { OPEN_DATA_VERSION, canAuthorizeOpenData, isCanvasBackedOpenData } from '@wxgame/framework';
import type {
  ModalPhase,
  OpenDataProvider,
  OpenDataTheme,
  OpenDataToHost,
  RankBoard,
} from '@wxgame/framework';
import { isCompatibleOpenDataVersion } from '@wxgame/framework';
import { rectContains, type PanelRect } from './pause-panel.js';
import { ResultPanelClock } from './result-panel.js';

/** 面板状态。`unsupported` = 宿主没有 `services.openData`（Node / web / 旧宿主）。 */
export type RankPanelState =
  | 'unsupported'
  | 'loading'
  | 'ready'
  | 'empty'
  | 'no-auth'
  | 'fail'
  | 'incompatible';

/**
 * 面板按钮动作（`back` 常驻；`settings` 仅宿主提供钩子时出现；`close` = 右上 ✕，同 `back`）。
 * `[WXG-T-1190]` `tab-total` / `tab-daily` = 「总榜 / 今日挑战」双 Tab（仅每日能力宿主出现）。
 */
export type RankPanelAction = 'back' | 'settings' | 'close' | 'tab-total' | 'tab-daily';

export interface RankButton {
  readonly id: RankPanelAction;
  readonly rect: PanelRect;
}

export interface RankPanelLayout {
  /** 对话框底板（`tall` 模版 `plate` 同引用换算）。 */
  readonly panel: PanelRect;
  readonly buttons: readonly RankButton[];
  /** 标题中线（= 模版 `titleCenter.cy`；标题由 `drawDialogTemplate` 单源绘制，本值仅供版面序断言）。 */
  readonly titleY: number;
  /** 副标题中线（单 Tab 态；与双 Tab 行同带）。 */
  readonly subtitleY: number;
  /** 双 Tab 行中线 y（y 向上；`[WXG-T-1190]` 热区 88、视觉 56 居中于此）。 */
  readonly tabsY: number;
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
  /** `[WXG-T-1220 §3.3]` 开合相位（模版动效单源；`ModalPhase` 变量恒名 `modalState`，§20-3）。 */
  readonly modalState: ModalPhase;
  readonly interactive: boolean;
  readonly state: RankPanelState;
  readonly count: number;
  readonly board: RankBoard;
  readonly settings: boolean;
  readonly canvas: boolean;
  /** `[WXG-T-1190]` 双 Tab 是否激活（每日能力宿主 ∧ board ∈ {settle-total, daily}）。 */
  readonly tabs: boolean;
}

export interface RankPanelOptions {
  /** 随 `init` 下行的主题（子域不能 import `palette.ts`）。 */
  readonly theme: OpenDataTheme;
  /** 「去设置开启」钩子；未提供 ⇒ 不渲染该钮（避免死按钮，S-5 再接）。 */
  readonly openSettings?: () => void;
  /** `[WXG-T-1190]` 当日日期键注入（`daily` Tab 的查询 key）；未提供 ⇒ 无双 Tab。 */
  readonly dailyDateKey?: () => string;
}

/** 榜页标题（ADR-0035 §3.4）。 */
export const RANK_PANEL_TITLE = '好友榜';
export const RANK_PANEL_SUBTITLE_TOTAL = '总榜';
export const RANK_PANEL_SUBTITLE_LEVEL = '本关';
/** `[WXG-T-1190]` 今日挑战榜副标 / Tab 文案（Q4=A）。 */
export const RANK_PANEL_SUBTITLE_DAILY = '今日挑战';
/** `[WXG-T-1190]` 今日挑战榜规则三行（与 `RANK_RULE_LINES` 同槽位，行数一致 ⇒ 几何零漂）。 */
export const RANK_DAILY_RULE_LINES: readonly string[] = [
  '每日挑战 = 全员同图 · 零门槛 · 当日首通领豆',
  '品质分 = 星级×1000 + 剩余时间×1000',
  '今日榜 = 当日最佳分 · 每日 0 点清零',
];
export const RANK_BUTTON_BACK = '关闭';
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

const _cacheH: { v: number } = { v: -1 };
const _layoutCache: (RankPanelLayout | null)[] = [null, null, null, null];

/**
 * 静态几何，按 `hasSettings × hasTabs` 缓存四份（运行时不变 ⇒ 不逐帧分配）。
 * `[WXG-T-1190]` `hasTabs` = 双 Tab 态；缺省 false ⇒ 既有单榜调用逐字节零漂移。
 * `[WXG-T-1220 §3.2-8]` 几何改读 `tall` 模版 ⇒ 缓存随 `liveDesignHeight()` 失效（逐机高度不同）。
 */
export function rankPanelLayout(hasSettings: boolean, hasTabs = false): RankPanelLayout {
  const h = liveDesignHeight();
  if (h !== _cacheH.v) {
    _cacheH.v = h;
    _layoutCache[0] = _layoutCache[1] = _layoutCache[2] = _layoutCache[3] = null;
  }
  const slot = (hasSettings ? 2 : 0) + (hasTabs ? 1 : 0);
  return (_layoutCache[slot] ??= build(hasSettings, hasTabs));
}

function build(hasSettings: boolean, hasTabs: boolean): RankPanelLayout {
  // 板 / 标题 / ✕ / 底钮行全部由 `tall` 模版单源给出（spec §3.1 行 11）；本件只排内容带。
  const dlg = computeDialogLayout('tall', hasSettings ? 2 : 0, true);
  const plate = dlg.plate;
  const panel = rect(plate.x, plate.y, plate.w, plate.h);
  const g = RANK_PANEL_GEO;
  const c = dlg.content;
  // 内容带锚（`content` 顶缘相对，y 向下）→ 设计空间 y 向上。
  const down = (yDown: number): number => c.y + c.h - yDown;
  const buttons: RankButton[] = [];
  const slotRect = (box: DialogBox): PanelRect => rect(box.x, box.y, box.w, box.h);
  if (hasSettings) {
    buttons.push({ id: 'back', rect: slotRect(dlg.buttons[0]!.hit) });
    buttons.push({ id: 'settings', rect: slotRect(dlg.buttons[1]!.hit) });
  }
  buttons.push({ id: 'close', rect: slotRect(dlg.closeHit!) });
  // `[WXG-T-1190]` 双 Tab：`close` 之后追加（`buttons[0]='back'`、`buttons[1]='settings'` 不动）；
  // 视觉 h=56、热区 h=88 居中 `band.tabCyDown`，两钮 w=240、gap=29 ⇒ 整行 509 恰等于内容框宽。
  const tabsY = down(g.band.tabCyDown);
  if (hasTabs) {
    const tabTotal = g.tab.w * 2 + g.tab.gap;
    const tabLeft = c.x + (c.w - tabTotal) / 2;
    buttons.push({ id: 'tab-total', rect: rect(tabLeft, tabsY - g.tab.hitH / 2, g.tab.w, g.tab.hitH) });
    buttons.push({ id: 'tab-daily', rect: rect(tabLeft + g.tab.w + g.tab.gap, tabsY - g.tab.hitH / 2, g.tab.w, g.tab.hitH) });
  }

  const rulesY: number[] = [];
  for (let i = 0; i < RANK_RULE_LINES.length; i += 1) {
    rulesY.push(down(g.band.rulesFirstCyDown + i * g.band.rulesPitch));
  }
  const listX = c.x + (c.w - g.card.w) / 2;
  const bandTop = down(g.band.contentTopDown);
  const card = rect(listX, bandTop - g.card.h, g.card.w, g.card.h);
  return {
    panel,
    buttons,
    titleY: dlg.titleCenter.cy,
    subtitleY: tabsY,
    tabsY,
    rulesY,
    list: rect(listX, bandTop - g.list.h, g.card.w, g.list.h),
    card,
    statusY: card.yMin + g.card.h / 2,
  };
}

/**
 * 面板**静态边界**命中（不看开合相位）。`[WXG-T-442]` 只给输入的「余震」判定用：
 * 退场期（`visible` 仍 true、`interactive` 已 false）落在板上的点击仍算面板的，
 * ⛔ 不放给底页 —— 否则「返回」位置连点会穿到下方橱窗（= 误进选关页）。
 */
export function rankPanelContains(x: number, y: number, hasSettings: boolean, hasTabs = false): boolean {
  return rectContains(rankPanelLayout(hasSettings, hasTabs).panel, x, y);
}

/** 命中测试（退场期 / 未显示 ⇒ null）。 */
export function hitRankPanel(
  x: number,
  y: number,
  hasSettings: boolean,
  hasTabs = false,
): RankPanelAction | null {
  for (const button of rankPanelLayout(hasSettings, hasTabs).buttons) {
    if (rectContains(button.rect, x, y)) return button.id;
  }
  return null;
}

interface MutableRankPanelView {
  visible: boolean;
  progress: number;
  modalState: ModalPhase;
  interactive: boolean;
  state: RankPanelState;
  count: number;
  board: RankBoard;
  settings: boolean;
  canvas: boolean;
  tabs: boolean;
}

/** 关档默认视图（快照缺省 / 金样本字面量用；冻结共享实例）。 */
export const CLOSED_RANK_VIEW: RankPanelView = Object.freeze({
  visible: false,
  progress: 0,
  modalState: 'closed',
  interactive: false,
  state: 'unsupported',
  count: 0,
  board: 'settle-total',
  settings: false,
  canvas: false,
  tabs: false,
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
  /** `[T-Fix-02]` 持久授权拒绝态：`open(..., authDenied)` 写入，切 Tab 时保持 `no-auth` 零发。 */
  private _authDenied = false;
  private readonly _dailyDateKey: (() => string) | undefined;
  private readonly _view: MutableRankPanelView = {
    visible: false,
    progress: 0,
    modalState: 'closed',
    interactive: false,
    state: 'unsupported',
    count: 0,
    board: 'settle-total',
    settings: false,
    canvas: false,
    tabs: false,
  };

  constructor(options: RankPanelOptions) {
    this._theme = options.theme;
    this._openSettings = options.openSettings;
    this._dailyDateKey = options.dailyDateKey;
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
    this._authDenied = false; // [T-Fix-02] 退订复位，防跨宿主残留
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
    this._authDenied = authDenied;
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
    return hitRankPanel(x, y, this._settingsVisible, this._tabsVisible);
  }

  /** 静态边界命中（相位无关；退场期余震判定见 {@link rankPanelContains}）。 */
  contains(x: number, y: number): boolean {
    return rankPanelContains(x, y, this._settingsVisible, this._tabsVisible);
  }

  tap(action: RankPanelAction): void {
    if (action === 'settings') {
      this._openSettings?.();
      return;
    }
    // `[WXG-T-1190]` Tab 切换 = 就地重发 `init` + `rank:query`（不重播开合动画）。
    if (action === 'tab-total') {
      this.switchBoard('settle-total', '');
      return;
    }
    if (action === 'tab-daily') {
      this.switchBoard('daily', this._dailyDateKey ? this._dailyDateKey() : this._key);
      return;
    }
    this.close();
  }

  /**
   * `[WXG-T-1190]` 双 Tab 就地切榜：换 board/key 后重发 `init`（画布宿主再补 `rank:query`，
   * 非画布宿主等子域 `ready` 回执再 query，与 {@link open} 同闸门）。⛔ 重开合动画。
   */
  switchBoard(board: RankBoard, key: string): void {
    if (board === this._board && key === this._key) return;
    this._board = board;
    this._key = key;
    this._count = 0;
    this._queried = false;
    // `[T-Fix-02]` 未授权态切 Tab ⇒ 只换 board/key，保持 `no-auth`，⛔ 发 `init`/`rank:query`。
    if (this._authDenied) {
      this._state = 'no-auth';
      return;
    }
    const provider = this._provider;
    if (!provider) {
      this._state = 'unsupported';
      return;
    }
    this._state = 'loading';
    provider.send({ type: 'init', version: OPEN_DATA_VERSION, theme: this._theme, board });
    if (this._canvasBacked) {
      this._state = 'ready';
      this._queried = true;
      provider.send({ type: 'rank:query', board, key, order: 'desc', limit: RANK_QUERY_LIMIT });
    }
  }

  /** 复用视图对象（热路径零分配）。 */
  view(): RankPanelView {
    const v = this._view;
    v.visible = this.visible;
    v.progress = this.progress;
    v.modalState = this._clock.phase;
    v.interactive = this.interactive;
    v.state = this._state;
    v.count = this._count;
    v.board = this._board;
    v.settings = this._settingsVisible;
    v.canvas = this._canvasBacked;
    v.tabs = this._tabsVisible;
    return v;
  }

  private get _settingsVisible(): boolean {
    return this._openSettings !== undefined && this._canAuth;
  }

  /** `[WXG-T-1190]` 双 Tab 激活 = 宿主注入每日能力 ∧ 当前榜 ∈ {总榜, 今日挑战}。 */
  private get _tabsVisible(): boolean {
    return (
      this._dailyDateKey !== undefined &&
      (this._board === 'settle-total' || this._board === 'daily')
    );
  }

  /** 当前榜查询 key（`daily` = 当日日期键；`settle` = 关卡身份）。 */
  get key(): string {
    return this._key;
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

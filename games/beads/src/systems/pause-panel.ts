/**
 * PausePanel — the S9 pause panel's *logic*: visibility, enter/exit animation
 * progress, and button geometry/hit-testing.
 *
 * UI-31（WXG-T-306）：开合动画时钟退役，改由框架 `ModalLifecycle` 驱动
 * （时长仍由本模块按 `PANEL_IN_MS` / `PANEL_OUT_MS` 传入）；布局与命中纯函数
 * **就地保留**（`ui-architecture-beads §8`：避免一次性搬迁）。
 *
 * Pure mechanics in the same sense as the other systems: this module
 * **never touches gameplay state** (no grid/tray/timer writes). BeadsGame owns
 * the authoritative phase and settings and applies the action this module
 * resolves from a tap.
 *
 * Frozen sources
 *  - layout: `[WXG-T-1170]` Figma「暂停对话框」`644:71`（**581×1044 木板位图**，
 *    继续 400×128 / 托管 400×112 / 小钮 192×96 ×2，行净距 14；scrim rgba(42,46,67,.5)
 *    不变）——几何镜像在 `config/tuning/menu.ts::PAUSE_BTN`；旧 ux §3.3 v1.46 矢量档退役;
 *  - animation: `ux/ux-spec.md` §5 (入 200ms / 出 150ms, scale 0.9→1.0);
 *  - content list: `pause-settings.md` **v1.8 §2.2 三钮**（继续 / 重玩本关 / 回主菜单；
 *    全局设置全部迁菜单 `settings` 弹窗，暂停面板零设置项）.
 *
 * Hit testing and rendering share `pausePanelLayout()`, so the picture and the
 * hot zones can never drift apart.
 */

import { ModalLifecycle } from '@wxgame/framework';
import type { ModalPhase } from '@wxgame/framework';
import { liveDesignHeight } from '../config/tuning/layout.js';
import { PANEL_IN_MS, PANEL_OUT_MS, PAUSE_BTN } from '../config/tuning/menu-clear.js';

import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';
import type { GameMode } from '../game/state.js';

/** The things a panel button can ask the game to do. */
export type PausePanelAction =
  | 'resume'
  | 'restart'
  /**
   * v1.8（WXG-T-934）起暂停面板**不再有设置钮**；以下设置动作保留在联合类型里，
   * 因为 `beads-shell` 的菜单 `settings` overlay 复用 `applySettingsAction(action)` 串值
   * （`PausePanelAction` 与 `SettingsAction` 同串、非第二套语义）。
   */
  | 'toggle-bgm'
  | 'toggle-sfx'
  | 'toggle-reduce-motion'
  | 'toggle-large-text'
  | 'toggle-vibrate'
  | 'toggle-debug-info'
  | 'toggle-ghost-symbol'
  /** [WXG-T-1151 · TODO-FLOW-05 DEC-2] 智能续选开关（默认开）。 */
  | 'toggle-smart-auto-select'
  | 'toggle-debug-guides'
  | 'toggle-debug-playtest'
  /** EP15-S2：托管开关行（几何归 S4 `ux-bot §8.2-4`）。 */
  | 'toggle-assist'
  | 'cycle-bead-style'
  | 'cycle-bead-size'
  | 'cycle-skin'
  | 'start-sprint'
  | 'go-menu';

/** Axis-aligned rectangle in design space (y grows upward). */
export interface PanelRect {
  readonly xMin: number;
  readonly yMin: number;
  readonly xMax: number;
  readonly yMax: number;
}

export interface PanelButton {
  readonly id: PausePanelAction;
  readonly rect: PanelRect;
}

export interface PausePanelLayout {
  /** The dialog plate itself. */
  readonly panel: PanelRect;
  /** Every interactive control, in visual priority order. */
  readonly buttons: readonly PanelButton[];
  /** Title text baseline y. */
  readonly titleY: number;
  /**
   * `[WXG-T-1222]` 包 3：模版右上叉热区（56²；命中返 `'resume'`，按下态报
   * `'pause-close'`，防按下 ✕ 时误亮「继续」钮）。
   */
  readonly closeRect: PanelRect;
}

function rect(x: number, y: number, w: number, h: number): PanelRect {
  return { xMin: x, yMin: y, xMax: x + w, yMax: y + h };
}

/** `DialogBox`（y-up 下缘锚）→ `PanelRect`（xMin/yMin/xMax/yMax）。 */
function boxToRect(b: DialogBox): PanelRect {
  return { xMin: b.x, yMin: b.y, xMax: b.x + b.w, yMax: b.y + b.h };
}

/**
 * Static panel geometry for one mode. **Cached per mode** — the layout never
 * changes at runtime, so it costs two objects for the whole process instead of
 * a per-frame allocation.
 *
 * Panel plate: centred in the design canvas (x∈[95,655], y∈[427,907]) — always
 * below `CAPSULE_AVOID` (y≥1214), so nothing can overlap the WeChat capsule.
 */
export function pausePanelLayout(mode: GameMode, assistVisible = true): PausePanelLayout {
  return mode === 'sprint' ? sprintLayout(assistVisible) : normalLayout(assistVisible);
}

let _normal: PausePanelLayout | null = null;
let _normalNoAssist: PausePanelLayout | null = null;
let _normalH = -1;
let _sprint: PausePanelLayout | null = null;
let _sprintNoAssist: PausePanelLayout | null = null;
let _sprintH = -1;

/**
 * `[WXG-T-1222]` 包 3：暂停面板切 `medium` 模版（549×586，2 钮 216×76 距 24）。
 * `assistVisible = true`：「继续」456×112 +「托管」456×112 间距 22 总高 246 垂直居中于内容区；
 * `assistVisible = false`（未开广告能力）：隐藏「托管」钮，「继续」456×112 单独垂直居中于内容区。
 */
function buildPauseLayout(assistVisible: boolean): PausePanelLayout {
  const dlg = computeDialogLayout('medium', 2, false);
  const content = dlg.content;
  const buttons: PanelButton[] = [];
  const cx = content.x + content.w / 2;

  if (assistVisible) {
    const gap = 22;
    const totalH = PAUSE_BTN.resume.h + gap + PAUSE_BTN.assist.h;
    const top = content.y + (content.h - totalH) / 2;
    buttons.push({
      id: 'resume',
      rect: rect(cx - PAUSE_BTN.resume.w / 2, top + PAUSE_BTN.assist.h + gap, PAUSE_BTN.resume.w, PAUSE_BTN.resume.h),
    });
    buttons.push({
      id: 'toggle-assist',
      rect: rect(cx - PAUSE_BTN.assist.w / 2, top, PAUSE_BTN.assist.w, PAUSE_BTN.assist.h),
    });
  } else {
    const y = content.y + (content.h - PAUSE_BTN.resume.h) / 2;
    buttons.push({
      id: 'resume',
      rect: rect(cx - PAUSE_BTN.resume.w / 2, y, PAUSE_BTN.resume.w, PAUSE_BTN.resume.h),
    });
  }

  // 底双钮：直取模版钮行（216×76 距 24；热区 216×76 与视觉同框）。
  const rowBtns = dlg.buttons;
  buttons.push({ id: 'restart', rect: boxToRect(rowBtns[0]!.hit) });
  buttons.push({ id: 'go-menu', rect: boxToRect(rowBtns[1]!.hit) });

  return {
    panel: boxToRect(dlg.plate),
    buttons,
    titleY: dlg.titleCenter.cy,
    closeRect: rect(0, 0, 0, 0),
  };
}

function normalLayout(assistVisible: boolean): PausePanelLayout {
  const h = liveDesignHeight();
  if (_normalH !== h) {
    _normal = null;
    _normalNoAssist = null;
    _normalH = h;
  }
  if (assistVisible) {
    if (!_normal) _normal = buildPauseLayout(true);
    return _normal;
  }
  if (!_normalNoAssist) _normalNoAssist = buildPauseLayout(false);
  return _normalNoAssist;
}

/** 冲刺面板：与普通面板同构（`start-sprint` 入口仍隐藏，WXG-T-177）。 */
function sprintLayout(assistVisible: boolean): PausePanelLayout {
  const h = liveDesignHeight();
  if (_sprintH !== h) {
    _sprint = null;
    _sprintNoAssist = null;
    _sprintH = h;
  }
  if (assistVisible) {
    if (!_sprint) _sprint = normalLayout(true);
    return _sprint;
  }
  if (!_sprintNoAssist) _sprintNoAssist = normalLayout(false);
  return _sprintNoAssist;
}

/** `true` when `p` is inside `r` (inclusive edges). */
export function rectContains(r: PanelRect, x: number, y: number): boolean {
  return x >= r.xMin && x <= r.xMax && y >= r.yMin && y <= r.yMax;
}

/** True when the two rectangles share any area (used by the layout asserts). */
export function rectsOverlap(a: PanelRect, b: PanelRect): boolean {
  return a.xMin < b.xMax && b.xMin < a.xMax && a.yMin < b.yMax && b.yMin < a.yMax;
}

/**
 * Panel lifecycle + taps. Animation clock is the framework `ModalLifecycle`
 * (UI-31); this class only supplies the frozen durations and keeps the
 * historical getter surface (`visible` / `interactive` / `durationMs` / `progress`).
 */
export class PausePanel {
  private readonly _modal = new ModalLifecycle();

  /** Show the dialog (entering). Called when the machine enters PAUSED. */
  open(): void {
    this._modal.open(PANEL_IN_MS);
  }

  /** Begin the exit animation. Taps stop resolving immediately. */
  close(): void {
    this._modal.close(PANEL_OUT_MS);
  }

  /** Force-hide (e.g. dispose). */
  reset(): void {
    this._modal.reset();
  }

  update(dtMs: number): void {
    this._modal.update(dtMs);
  }

  /** True while anything is drawn (including the exit fade). */
  get visible(): boolean {
    return this._modal.phase !== 'closed';
  }

  /**
   * `[WXG-T-1222]` 包 3：开合相位（模版动效单源投影；`ModalPhase` 变量恒名
   * `modalState`，§20-3）。
   */
  get phase(): ModalPhase {
    return this._modal.phase;
  }

  /**
   * True while the panel accepts taps — **including the entrance ramp**
   * (旧实现 open() 即进入可点态；关合期仍零响应，§8-1)。
   */
  get interactive(): boolean {
    return this._modal.phase === 'open' || this._modal.phase === 'opening';
  }

  /** Animation length budget actually used (ms) — asserted by §8-10. */
  get durationMs(): number {
    return this._modal.phase === 'closing' ? PANEL_OUT_MS : PANEL_IN_MS;
  }

  /**
   * 0 → 1 on the way in, 1 → 0 on the way out; monotonic in both directions
   * (no flicker: a single ramp, never an oscillation — ux-spec §5 red line).
   */
  get progress(): number {
    return this._modal.progress;
  }

  /**
   * Resolve a tap. Anything that is not an *open* panel button is `null` —
   * including taps on the scrim, board, tray and powerup cards (§8-1: zero
   * response while PAUSED).
   */
  hitTest(x: number, y: number, mode: GameMode, assistVisible = true): PausePanelAction | null {
    if (!this.interactive) return null;
    const layout = pausePanelLayout(mode, assistVisible);
    for (const button of layout.buttons) {
      if (rectContains(button.rect, x, y)) return button.id;
    }
    return null;
  }
}

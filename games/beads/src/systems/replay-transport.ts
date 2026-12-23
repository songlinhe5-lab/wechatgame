/**
 * EP15-S4/S5 · 回放页传输带命中（`ux/bot-replay-spec.md §3.2`）。
 *
 * 纯几何、零渲染依赖 ⇒ 壳层可直用（⛔ 壳不必 import `view/**`，守 L6 方向）；
 * 与 `view/replay-page.ts` 共用 `config/tuning/replay-ui.ts` 的同一份 `replayChromeLayout`
 * （`[WXG-T-1342]`：动态布局由调用方透传，缺省基准档 `replayChromeLayout()`）。
 *
 * `[WXG-T-1222]` 包 3（spec §3.2-7）：结束条双钮热区直取
 * `computeDialogLayout('short', 2, false).buttons[0..1].hit`（`[0]` 主钮重播 / `[1]` 退出，
 * 与 `drawReplayEndBar` 的模版钮行同源）。
 */

import { replayChromeLayout, type ReplayChromeLayout } from '../config/tuning/replay-ui.js';

import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';
import { pausePanelLayout } from './pause-panel.js';

export type ReplayHit =
  | 'exit'
  | 'toggle'
  | 'seek'
  | 'speed'
  | 'end-primary'
  | 'end-secondary'
  | 'pause-resume'
  | 'pause-restart'
  | 'pause-exit'
  | null;

const DEFAULT_LAYOUT: ReplayChromeLayout = replayChromeLayout();

export function hitReplayPage(
  x: number,
  y: number,
  ended: boolean,
  layout?: ReplayChromeLayout,
  pauseOpen = false,
): ReplayHit {
  if (ended) {
    const dlg = computeDialogLayout('short', 2, false);
    if (inBox(dlg.buttons[0]!.hit, x, y)) return 'end-primary';
    if (inBox(dlg.buttons[1]!.hit, x, y)) return 'end-secondary';
    return null; // 结束条期：条外零响应
  }
  if (pauseOpen) {
    // `[WXG-T-1344]` 回放页模拟暂停面板（与对局暂停面板同几何：只认「继续」主钮 + 底双钮）。
    const panel = pausePanelLayout('normal', false);
    for (let i = 0; i < panel.buttons.length; i += 1) {
      const b = panel.buttons[i]!;
      if (!inPanelRect(b.rect, x, y)) continue;
      if (b.id === 'resume') return 'pause-resume';
      if (b.id === 'restart') return 'pause-restart';
      if (b.id === 'go-menu') return 'pause-exit';
    }
    return null; // 暂停面板期：面板外零响应
  }
  const lay = layout ?? DEFAULT_LAYOUT;
  if (inRect(lay.exitRect, x, y)) return 'exit';
  if (inRect(lay.playRect, x, y)) return 'toggle';
  if (inRect(lay.progressHit, x, y)) return 'seek';
  if (inRect(lay.speedRect, x, y)) return 'speed';
  return null;
}

function inPanelRect(r: { xMin: number; yMin: number; xMax: number; yMax: number }, x: number, y: number): boolean {
  return x >= r.xMin && x <= r.xMax && y >= r.yMin && y <= r.yMax;
}

function inRect(r: { x: number; bottom: number; w: number; h: number }, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.bottom && y <= r.bottom + r.h;
}

function inBox(b: DialogBox, x: number, y: number): boolean {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

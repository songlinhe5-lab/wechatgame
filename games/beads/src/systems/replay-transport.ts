/**
 * EP15-S4/S5 · 回放页传输带命中（`ux/bot-replay-spec.md §3.2`）。
 *
 * 纯几何、零渲染依赖 ⇒ 壳层可直用（⛔ 壳不必 import `view/**`，守 L6 方向）；
 * 与 `view/replay-page.ts` 共用 `config/tuning/replay-ui.ts` 的同一组矩形。
 *
 * `[WXG-T-1222]` 包 3（spec §3.2-7）：结束条双钮热区直取
 * `computeDialogLayout('short', 2, false).buttons[0..1].hit`（`[0]` 主钮重播 / `[1]` 退出，
 * 与 `drawReplayEndBar` 的模版钮行同源）。
 */

import {
  REPLAY_EXIT_RECT,
  REPLAY_PLAY_RECT,
  REPLAY_PROGRESS_HIT,
  REPLAY_SPEED_RECT,
} from '../config/tuning.js';
import { computeDialogLayout, type DialogBox } from '../config/tuning/dialog.js';

export type ReplayHit = 'exit' | 'toggle' | 'seek' | 'speed' | 'end-primary' | 'end-secondary' | null;

export function hitReplayPage(x: number, y: number, ended: boolean): ReplayHit {
  if (ended) {
    const dlg = computeDialogLayout('short', 2, false);
    if (inBox(dlg.buttons[0]!.hit, x, y)) return 'end-primary';
    if (inBox(dlg.buttons[1]!.hit, x, y)) return 'end-secondary';
    return null; // 结束条期：条外零响应
  }
  if (inRect(REPLAY_EXIT_RECT, x, y)) return 'exit';
  if (inRect(REPLAY_PLAY_RECT, x, y)) return 'toggle';
  if (inRect(REPLAY_PROGRESS_HIT, x, y)) return 'seek';
  if (inRect(REPLAY_SPEED_RECT, x, y)) return 'speed';
  return null;
}

function inRect(r: { x: number; bottom: number; w: number; h: number }, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.bottom && y <= r.bottom + r.h;
}

function inBox(b: DialogBox, x: number, y: number): boolean {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

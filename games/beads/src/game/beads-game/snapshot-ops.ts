/**
 * F5c（WXG-T-1413）快照/事件出口操作体：自宿主 `beads-game.ts` 迁出
 * `_applyDragResidual` / `_emit` 两个方法体（宿主只留转发；`_syncSnapshot`
 * 仅两行且需 runtime 引 snapshot-projection ⇒ 按 R-1 就地留宿主）。
 * 窄结构接口 `SnapshotOpsHost` ⇒ ⛔ 反引宿主（R-1）；同级零 runtime 互引；
 * 直连 config/tuning 叶子。
 */
import { liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal } from '../../config/tuning/layout.js';
import { MIN_VISIBLE_CELLS } from '../../systems/board-camera.js';
import type { GameServices, HapticKind } from '@wxgame/framework';
import type { BeadsSnapshot } from '../state.js';
import type { BeadsEvents } from '../beads-game-types.js';
import type { BeadGrid } from '../../entities/grid.js';
import type { RunStatePlay } from './run-state-play.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { BoardCameraController } from './board-camera-controller.js';

/** 宿主经结构满足的窄接口（成员真源在 `BeadsGame`，此处只声明读写点）。 */
export interface SnapshotOpsHost {
  _services: GameServices | null;
  readonly _snapshot: BeadsSnapshot;
  readonly _play: RunStatePlay;
  readonly _fx: FeedbackFx;
  readonly _board: BoardCameraController;
  readonly _grid: BeadGrid;
  readonly _solverFx?: { readonly visualActive: boolean };
  /** 材质→触觉映射（宿主转发 `effects-dispatch.ts::hapticKindForMaterial`）。 */
  _hapticKindFor(type: string, payload: unknown): HapticKind | undefined;
}

/**
 * [WXG-T-1081] 拖拽期间零固定步帧的呈现残差（原宿主 `_applyDragResidual`）。
 *
 * 固定步率 60 Hz，宿主可达 120 Hz；每两渲染帧之间可能没有固定步（WXG-T-1076
 * 探针已实测出 0 步帧），相机 offsetX/Y 只在 `game.update → applyPan` 里推进，
 * 于是「一帧不动、下一帧走两倍」——帧耗时稳定但看着卡。
 * 本方法在 `projectSnapshot` 之后，把 `InputManager.snapshot.dx/dy`（已推入但
 * 尚未被任何固定步消费的屏幕像素差）折算到设计坐标，叠加到 snapshot 的
 * `gridLeft/gridTop`（渲染器实际读的字段），使画面与手指同步。下一次固定步的
 * `applyPan → _recomputeLayout → projectSnapshot` 覆写回权威值，残差自动归零。
 * ⛔ 不 mutate `_cam`（L5：渲染不持游戏状态）；`GridLayout.left/top` 是 readonly，
 * 残差也只能打在 snapshot 上。非拖拽 / 抬手帧直接早退 ⇒ 不留残影。
 */
export function applyDragResidual(g: SnapshotOpsHost): void {
  if (!g._services) return;  // init 前安全
  if (!g._board.tapActive || !g._board.tapMoved) return;  // 非拖拽
  const s = g._services.input.snapshot;
  if (!s || (s.dx === 0 && s.dy === 0)) return;  // 无残差
  // screen dx/dy → design：/ scale、y 翻向（与 boardHeld 的 applyPan 同口径）
  const scale = g._services.viewport.fit.scale || 1;
  const snap = g._snapshot;
  snap.gridLeft += s.dx / scale;
  snap.gridTop += -s.dy / scale;
  // `[WXG-T-1091/1446]` 残差叠加必须按真实非 void 珠面包围盒再夹一次，
  // 与 `clampCamera` 同源确保拖动跟手帧上下左右都至少留 2 行/列真实珠子可见。
  const pitch = snap.gridPitch;
  const gRef = g._grid;
  const minR = Number.isFinite(gRef?.contentMinRow) ? gRef.contentMinRow : 0;
  const maxR = Number.isFinite(gRef?.contentMaxRow) ? gRef.contentMaxRow : Math.max(0, snap.gridRows - 1);
  const minC = Number.isFinite(gRef?.contentMinCol) ? gRef.contentMinCol : 0;
  const maxC = Number.isFinite(gRef?.contentMaxCol) ? gRef.contentMaxCol : Math.max(0, snap.gridCols - 1);
  const minVisX = Math.min(MIN_VISIBLE_CELLS, Math.max(1, maxC - minC + 1)) * pitch;
  const minVisY = Math.min(MIN_VISIBLE_CELLS, Math.max(1, maxR - minR + 1)) * pitch;
  const xLo = liveVisibleXMinVal() + minVisX - (maxC + 1) * pitch;
  const xHi = liveVisibleXMaxVal() - minVisX - minC * pitch;
  if (xLo <= xHi) snap.gridLeft = Math.min(xHi, Math.max(xLo, snap.gridLeft));
  const yLo = minVisY + minR * pitch;
  const yHi = liveDesignHeight() - minVisY + (maxR + 1) * pitch;
  if (yLo <= yHi) snap.gridTop = Math.min(yHi, Math.max(yLo, snap.gridTop));
}

/**
 * 事件总线出口 + 触觉映射（WXG-T-403；原宿主 `_emit`）。
 *
 * 特定事件自动衍生一条 `haptic:trigger` 意图，由 shell 订阅 gated by
 * `vibrateOn` 再调 `services.haptic?.()`。kind 映射表见 `effects-dispatch.ts`。
 * haptic:trigger / settings:* / meta:* / game:* / timer:* / tray:* /
 * sprint:* → 不衍生（要么是元事件要么是已经过细或已被消费过的事件）。
 */
export function emitEvent<K extends keyof BeadsEvents>(g: SnapshotOpsHost, type: K, payload: BeadsEvents[K]): void {
  if (!g._services) return;
  const bus = g._services.events as unknown as {
    emit: (type: string, payload: unknown) => void;
  };
  bus.emit(type as string, payload);
  // 衍生 haptic —— 防 haptic:trigger 自身递归（映射表迁至 effects-dispatch.ts::hapticKindFor）
  if (type === 'haptic:trigger') return;
  // [WXG-T-1166 · TODO-AV-03] 普通模式停顿超时 = 中性回落 ⇒ 跳过 `heavy` 震动派生
  //（总线 `combo:break` 事件已在上方照常 emit，`place-combo.test.ts` 契约零改动）。
  if (
    type === 'combo:break' &&
    g._play._mode !== 'sprint' && // [WXG-T-1189] 禅意同普通：停顿断连静默（去震门）
    (payload as { reason?: string }).reason === 'timeout'
  ) {
    return;
  }
  // `[WXG-T-1154 · P0-4]` 批量落子进行中：`bead:placed` 帧 0 重复震动改由触底拍统一
  // 按「首拍 / 每 2 颗 / 末拍」节奏触发 light（⛔ 帧 0 抢跑 ⇒ 首拍提前 ~140ms）。
  if (type === 'bead:placed' && (g._fx.groupLanding || g._solverFx?.visualActive === true)) return;
  const kind = g._hapticKindFor(type as string, payload);
  if (kind !== undefined) {
    bus.emit('haptic:trigger', { kind });
  }
}

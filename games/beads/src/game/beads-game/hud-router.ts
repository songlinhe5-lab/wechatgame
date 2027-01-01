/**
 * PLAYING 相位界面控件的点击路由（缩放 / 齿轮 / 道具卡 / 展开按钮），从 `BeadsGame._routeTap` 拆出。
 *
 * 判定顺序（与拆分前逐字一致，不可调换）：
 *  1. 缩放控件（仅 PLAYING）：命中即吞掉，不落盘、不进道具/托盘路由。
 *  2. 齿轮（**所有相位**先于相位分派判定）：PLAYING ⇒ 手动暂停并消费；其余相位命中 ⇒ 吞掉但不计消费
 *     （pause-settings §2.1 / §8-7：其余状态点齿轮 = 忽略，且不得落到相位的通用行为）。
 *  3. 道具卡（仅 PLAYING）：零噪声 —— 超限 / 空作用也在此消化，不落到托盘与网格（§2.6）。
 *  4. 展开按钮（仅 PLAYING）：布局 A（powerups §2.6）⇒ 只给占位轻提示，零事件、零扣次、零广告调用。
 *
 * 返回 `'pass'` 时由 `BeadsGame` 继续相位分派（托盘 / 网格 / 面板）。
 */
import { AUDIO_CLIP_UI_TAP } from '../../config/tuning/audio.js';
import type { PowerupLoadout, PowerupType } from '../../config/tuning/gameplay-powerups.js';

import type { BeadsPhase, GameMode } from '../state.js';
import type { BoardCameraController } from './board-camera-controller.js';
import { hitExpandButton, hitGear, hitLocateHintButton, hitPowerupCard } from './hit-test.js';

/** `pass` 放行；`consumed` 计入本次点击；`swallowed` 吞掉但不计消费。 */
export type HudTapResult = 'pass' | 'consumed' | 'swallowed';

/** 宿主接口：界面控件路由需要的面（由 `BeadsGame` 以 getter / 方法接线）。 */
export interface HudRouterHost {
  readonly board: BoardCameraController;
  /** HUD 带上移量与安全区指标（热区与渲染同源，见 `hudTopRowCy`）。 */
  readonly hudDy: number;
  readonly safeTop?: number;
  readonly capsuleBottom?: number;
  /** `[WXG-T-1189]` 禅意局跳过道具卡与扩槽钮命中（Q2=A 双保险触摸腿）。 */
  readonly mode: GameMode;
  readonly trayExpanded: boolean;
  /** 还能再升一档（12→24→48，§3.4 v1.83）；顶档为假 ⇒ 按钮不可见/不可点。 */
  readonly trayCanExpand: boolean;
  sfx(clipId: string): void;
  pauseManual(): void;
  /** EP15-S2：玩家点道具卡 / 展开钮时若正在托管 ⇒ 取消托管并吞掉本次点击。 */
  takeOverFromBot(): boolean;
  usePowerup(type: PowerupType): void;
  /** 展开按钮：本关升一档容量（每次一次激励视频，失败按降级口径照发）。 */
  requestExpand(): void;
  /** `[WXG-T-1206]` 免费「寻珠指路」：软选/定位（绝不代落珠）；冷却期调用零副作用。 */
  triggerLocateHint(): boolean;
  /** `[WXG-T-1349 · spec §3.5]` 寻珠钮可见门（真源 = 快照 `showLocateHint`，由流改器
   *  `locateEnabled` 驱动；默认 `false` ⇒ 分支不可达，金样零漂移）。 */
  readonly showLocateHint: boolean;
  /** `[WXG-T-1359 · spec §2.5/§3.1]` 道具栏可见门（默认 `true`；隐藏期道具卡零误触）。 */
  readonly powerupBarVisible: boolean;
  /** `[WXG-T-1361 · B3=A]` 紧凑 3 槽携带开关（决定 `hitPowerupCard` 用宽 3 槽或紧凑 3 槽 + `activePowerupSlots`）。 */
  readonly hourglassSlotEnabled: boolean;
  readonly activePowerupSlots?: PowerupLoadout;
  /** `[WXG-T-1361 · B2=A]` HUD 点击沙漏槽（库存优先；0 库存弹 100 豆确认窗）。 */
  requestHourglassFromHud(): void;
  /** 道具两步瞄准引导开关（默认 false）；开启时点击道具卡进入瞄准态。 */
  readonly powerupAimingEnabled?: boolean;
  requestAiming?(type: PowerupType): void;
}

export class HudRouter {
  constructor(private readonly _host: HudRouterHost) {}

  route(phase: BeadsPhase, x: number, y: number): HudTapResult {
    const h = this._host;
    const playing = phase === 'playing';

    // 1. 缩放控件（盘面下方净空带）。
    if (playing && h.board.zoomDown(x, y, true)) {
      h.sfx(AUDIO_CLIP_UI_TAP);
      return 'consumed';
    }

    // `[WXG-T-1148 S3]` 相机导航：与 ControlMap 同序，先于棋盘/托盘路由；零玩法指令。
    const nav = playing ? h.board.navigationHit(x, y) : null;
    if (nav) {
      if (h.takeOverFromBot()) return 'swallowed';
      const handled = nav === 'panorama'
        ? h.board.activatePanorama()
        : h.board.centerOffscreenTarget();
      if (handled) h.sfx(AUDIO_CLIP_UI_TAP);
      return handled ? 'consumed' : 'swallowed';
    }

    // 2. 齿轮：先于相位分派，非 PLAYING 亦吞掉。
    // `[WXG-T-1349 · spec §3.5]` 寻珠钮分支复建（`[WXG-T-1309]` 退场版回挂 + `showLocateHint`
    // 门）：navigationHit 之后、hitGear 之前逐条同序；**全模式可用**（禅意放行行在其后
    // ⇒ 不受限）；托管先接管吞点击；冷却期点击仍在此吞掉，⛔ 不透传盘面/托盘。
    if (playing && h.showLocateHint && hitLocateHintButton(x, y)) {
      if (h.takeOverFromBot()) return 'swallowed';
      h.sfx(AUDIO_CLIP_UI_TAP);
      h.triggerLocateHint();
      return 'consumed';
    }

    if (hitGear(x, y, h.hudDy, h.safeTop, h.capsuleBottom)) {
      if (playing) {
        h.pauseManual();
        return 'consumed';
      }
      return 'swallowed';
    }

    if (!playing) return 'pass';

    // `[WXG-T-1189]` 禅意：道具卡与扩槽钮整段让位（放行给托盘/棋盘路由）。
    if (h.mode === 'zen') return 'pass';

    // 3. 道具卡。（托管中 ⇒ 玩家接管：吞点击、不触发道具，bot §8-10）
    // `[WXG-T-1359]` 道具栏隐藏期（L01–L03）整段跳过 ⇒ 零误触。
    if (h.powerupBarVisible) {
      const card = hitPowerupCard(x, y, h.hourglassSlotEnabled, h.activePowerupSlots);
      if (card) {
        if (h.takeOverFromBot()) return 'swallowed';
        h.sfx(AUDIO_CLIP_UI_TAP);
        if (card === 'hourglass') h.requestHourglassFromHud();
        else if (h.powerupAimingEnabled && h.requestAiming) h.requestAiming(card);
        else h.usePowerup(card);
        return 'consumed';
      }
    }

    // 4. 展开按钮：命中时必为「还能再升一档」（`hitExpandButton` 顶档直接返回 false）。
    if (hitExpandButton(x, y, h.trayCanExpand)) {
      if (h.takeOverFromBot()) return 'swallowed';
      h.requestExpand();
      return 'consumed';
    }

    return 'pass';
  }
}

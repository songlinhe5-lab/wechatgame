/**
 * 庆祝波浪 / 彩带 / 色满扫光池（`WXG-T-1394` · Wave C6-R2 自 `feedback-fx.ts` 剥离，pure-refactor 零行为变化）。
 *
 * 承载：G4 过关 3 段式烫熨庆祝波浪（`_waveElapsedMs` / 三旗 / 快进）、G6 结算彩带、
 * T-244 单色对齐波浪与让位门（`_colorWave*` / `_colorLockMask` / 表达档 `_colorCue`）。
 * 边界（R-1-child-to-host 零反引）：⛔ 不 import `../feedback-fx.js`；落位三通道判定、
 * 烫熨/引爆回调经 `WaveCelebrationFxHost` 反向触达。
 * 热路径零分配：全部为标量计时/标志位，逐帧只写值。
 */
import type { ColorCueMode } from '../../state.js';
import { CONFETTI_MS } from '../../../config/tuning/motion-hint.js';
import {
  COLOR_WAVE_MS,
  COLOR_WAVE_SWEEP_MS,
  IRON_COMPACT_DING_MS,
  IRON_COMPACT_FINALE_MS,
  IRON_COMPACT_STAGE2_END_MS,
  IRON_COMPACT_STAGE2_START_MS,
  IRON_DING_MS,
  IRON_FINALE_MS,
  IRON_REDUCE_MOTION_MS,
  IRON_SKIP_UNLOCK_MS,
  IRON_STAGE2_END_MS,
  IRON_STAGE2_START_MS,
} from '../../../config/tuning/motion-wave.js';


/** `WaveCelebrationFx` 宿主接口（⛔ 反向 import `feedback-fx.js`，全部经回调触达）。 */
export interface WaveCelebrationFxHost {
  /** [WXG-T-1149] D1：飞行退化为原地出现（仍保留 1ms 触底门，供声/光同帧）。 */
  readonly reduceMotion?: boolean;
  /** 飞行池是否有在途飞行（末珠触底点火门）。 */
  hasFlyingFlights(): boolean;
  /** 落子飞行在途（单色让位门第二通道）。 */
  hasPlacementFlights(): boolean;
  /** 组落座队列是否有未被飞行接管的旧目标（让位门第三通道）。 */
  hasLegacyGroupBusy(): boolean;
  /** 落座回弹是否在播（让位门第一通道，同剥离前 `_placeFx !== null`）。 */
  hasPlaceFx(): boolean;
  /** 烫熨段 1 起播帧（点火门释放）：调用方起相机复位补间。 */
  onWaveBegin?(): void;
  /** 段 2 起点：热烫音一次（D1 不触发）。 */
  onIronSteam?(): void;
  /** 拍 3 起点（`IRON_STAGE2_END_MS` 揭纸定型帧）：触发 GPU 揭纸釉光与高反差 8 星。 */
  onIronPeel?(): void;
  /** 拍 3 / 快进 / 到点保底："叮" + success 震动一次。 */
  onIronDing?(): void;
  /** 单色齐备引爆帧（让位门释放）：调用方播和弦音 + medium 触觉。 */
  colorCueClimax?(colorIdx: number): void;
}

/** 庆祝波浪 + 彩带 + 色满扫光（`WXG-T-1394`）。 */
export class WaveCelebrationFx {
  /** G6 `vfx_confetti` 结算彩带：一个计时标量（`-1` = 未播放）。 */
  private _confettiElapsedMs = -1;
  /** level-clear 波浪待末珠触底；`waveActive` 在 pending 期也返回 true，避免面板提前开。 */
  private _wavePending = false;
  /**
   * G4 `vfx_complete_wave` 过关庆祝波浪：一个计时标量（`-1` = 未播放）；同时是结算面板延迟门。
   * [WXG-T-1164] 通道改挂 3 段式烫熨演出：总时长 = `_waveTotalMs()`（正常 1400 / D1 400）。
   */
  private _waveElapsedMs = -1;
  /** [WXG-T-1164] 段2 热烫音已触发旗（每条通道至多一次；startWave 复位）。 */
  private _ironSteamFired = false;
  /** [WXG-T-1164] 定型"叮"已触发旗（到点/快进共用，防双响）。 */
  private _ironDingFired = false;
  /** [WXG-T-1164] 融合定型位：段2 扫完 / 快进 / 到点置真，离开 `level-clear` 或换关清零。 */
  private _ironFused = false;
  /** `[WXG-T-1482]` 结算分档：`true` = 首次 3★ 完整尊享版（3200ms + 熨斗 + 3 烟花）；`false` = 缩减版（1700ms）。 */
  private _ironFinaleGrand = false;
  /** [T-244 十六批] 单色对齐波浪：`-1` = 未播放。时长/错峰按档分派（`_colorWaveTotalMs`）。 */
  private _colorWaveElapsedMs = -1;
  /** 本条波浪的主角色（`_colorWaveElapsedMs >= 0` 时有效，0 = 无）。 */
  private _colorWaveIdx = 0;
  /**
   * [T-244 十八批] **让位门**（`jump` / [WXG-T-1147] `pulse` 共用）：某色刚齐但落位动画还在跑
   * ⇒ 存待播 `colorIdx`（0 = 无），`_stepColorWave` 等落位三通道（place / group / solver）全空
   * 才接管并引爆（`colorCueClimax`）。
   * ⛔ 不用定长让位期：解环器相 B 长度可变（`solverSequenceMs`），等队列空比猜时长可靠。
   */
  private _colorWavePendingIdx = 0;
  /** [T-244 十八批] 已齐备色位图（bit = `colorIdx`）；`lock` 档的常驻环靠它，换关清零。 */
  private _colorLockMask = 0;
  /** [T-244 十八批] 当前表达档（默认 `pulse`；dev `?cue=` 可切）。 */
  private _colorCue: ColorCueMode = 'pulse';

  constructor(private readonly _host: WaveCelebrationFxHost) {}

  // ───────────────────────── 只读面（宿主薄转发 + 白盒探针同源） ─────────────────────────

  /** [WXG-T-1164] 融合定型位（view 在 `waveProgress` 归零后仍按定型态绘制盘面）。 */
  get ironFused(): boolean {
    return this._ironFused;
  }

  /** `[WXG-T-1482]` 当前过关结算是否为完整尊享版（首次 3★）。 */
  get ironFinaleGrand(): boolean {
    return this._ironFinaleGrand;
  }

  /** 庆祝波浪是否在播或在等末珠触底（结算面板延迟门读它）。 */
  get waveActive(): boolean {
    return this._wavePending || this._waveElapsedMs >= 0;
  }

  /** `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 单色齐备光带是否在臂/在播（让位门只读口）。 */
  get colorWavePending(): boolean {
    return this._colorWavePendingIdx !== 0;
  }

  /** `[WXG-T-1151 · spec §3.4]` 单色齐备光带是否在播/在臂（执行门只读口）。 */
  get isColorWaveActive(): boolean {
    return this._colorWaveElapsedMs >= 0 || this._colorWavePendingIdx !== 0;
  }

  get waveElapsedMs(): number {
    return this._waveElapsedMs;
  }

  set waveElapsedMs(v: number) {
    this._waveElapsedMs = v;
  }

  get colorWaveElapsedMs(): number {
    return this._colorWaveElapsedMs;
  }

  set colorWaveElapsedMs(v: number) {
    this._colorWaveElapsedMs = v;
  }

  get colorWavePendingIdx(): number {
    return this._colorWavePendingIdx;
  }

  get colorWaveIdx(): number {
    return this._colorWaveIdx;
  }

  get colorLockMask(): number {
    return this._colorLockMask;
  }

  get colorCue(): ColorCueMode {
    return this._colorCue;
  }

  get confettiElapsedMs(): number {
    return this._confettiElapsedMs;
  }

  // ───────────────────────────── 公开起播入口 ─────────────────────────────

  /**
   * [T-244 十六批] 某色的全部珠子归位（判据在 BeadsGame 的 `_maybeColorCue`）⇒ 锁定位图置位，
   * 并按表达档起播：[WXG-T-1147] `pulse` / `jump` 均记入让位门等落位队列空（声光同在引爆帧）；
   * `lock` / `off` 只置位图。
   * ponytail: 单槽——一色接管前一色（400ms 内连齐两色时前一色被截）；要并存再上定长槽数组。
   */
  markColorAligned(colorIdx: number): void {
    this._colorLockMask |= 1 << colorIdx;
    // [WXG-T-1147 · 哑巴修复③] `pulse` 与 `jump` 同进让位门：等末珠触底（落位通道全空）
    // 那一帧由 `_stepColorWave` 释放并引爆（和弦音 + medium 触觉），不再当场起播。
    if (this._colorCue === 'jump' || this._colorCue === 'pulse') {
      this._colorWavePendingIdx = colorIdx;
    }
  }

  /** 单色提示表达档（dev / harness 切换；不影响判据，只换渲染通道）。 */
  setCue(mode: ColorCueMode): void {
    this._colorCue = mode;
  }

  /**
   * `[WXG-T-1154 · P1-6]` 进入 `level-clear` 时作废单色让位门：末珠同帧齐色的
   * `combo_t3` 和弦与 medium 触觉不得泄漏到通关面板期。
   */
  clearColorWavePending(): void {
    this._colorWavePendingIdx = 0;
  }

  /**
   * 通关庆祝起播（[WXG-T-1164 / WXG-T-1482] 首次 3★ 走 `grand` 完整三阶段，其余走 `compact` 缩减版）；
   * 有末珠在飞时先挂起（触底点火门）。
   */
  startWave(grand = true): void {
    this._wavePending = true;
    this._ironSteamFired = false;
    this._ironDingFired = false;
    this._ironFused = false;
    this._ironFinaleGrand = grand;
    if (!this._host.hasFlyingFlights()) this._beginWave();
  }

  /** 离开结算相位即弃波浪（否则残留延迟门可能在别的相位掀开面板）。 */
  cancelWave(): void {
    this._wavePending = false;
    this._waveElapsedMs = -1;
    this._ironFused = false;
    this._ironFinaleGrand = false;
    this._ironSteamFired = false;
    this._ironDingFired = false;
  }

  /**
   * `[WXG-T-1164]` 快进可用门：演出**已在播**（pending 期不可跳，点火门语义保留）且
   * 过 `IRON_SKIP_UNLOCK_MS` 解锁点（D1 下立即）。
   */
  canSkipWave(): boolean {
    return (
      !this._wavePending &&
      this._waveElapsedMs >= 0 &&
      (this._host.reduceMotion === true || this._waveElapsedMs >= IRON_SKIP_UNLOCK_MS)
    );
  }

  /**
   * `[WXG-T-1164]` 点击快进：跳至定型展示态（`ironFused = true`、通道收尾），
   * 补齐未响的"叮" + success 震动；返回是否命中（未命中 ⇒ 调用方吞点击但不跳）。
   */
  skipWave(): boolean {
    if (!this.canSkipWave()) return false;
    this._ironFused = true;
    this._waveElapsedMs = -1;
    if (!this._ironDingFired) {
      this._ironDingFired = true;
      this._host.onIronDing?.();
    }
    return true;
  }

  /** G6 彩带与结算面板入场同帧启动（非 D1 路径）。 */
  startConfetti(): void {
    this._confettiElapsedMs = 0;
  }

  // ───────────────────────────── 推进 ─────────────────────────────

  /** 通道总长按 D1 与分档分派：D1 400ms / 完整尊享 3200ms / 缩减 1700ms。 */
  _waveTotalMs(): number {
    if (this._host.reduceMotion) return IRON_REDUCE_MOTION_MS;
    return this._ironFinaleGrand ? IRON_FINALE_MS : IRON_COMPACT_FINALE_MS;
  }

  /**
   * 结算相位内的波浪推进 + 面板延迟门（裁定 1）。本相位内不存在 PAUSED，故照常推进。
   * `ClearPanel.update()` 在 `_shown = false` 时早退 ⇒ 星级计时不会在延迟期攒成一次爆发。
   * [WXG-T-1164] 音震触发点挂段界（K-052：这些毫秒决定事件发生在哪一帧 ⇒ 玩法时序）。
   */
  stepWave(dt: number): void {
    if (this._wavePending) {
      if (this._host.hasFlyingFlights()) return;
      this._beginWave();
    }
    if (this._waveElapsedMs >= 0) {
      this._waveElapsedMs += Math.max(0, dt) * 1000;
      const d1 = this._host.reduceMotion === true;
      if (!d1) {
        const s2Start = this._ironFinaleGrand ? IRON_STAGE2_START_MS : IRON_COMPACT_STAGE2_START_MS;
        const s2End = this._ironFinaleGrand ? IRON_STAGE2_END_MS : IRON_COMPACT_STAGE2_END_MS;
        const dingMs = this._ironFinaleGrand ? IRON_DING_MS : IRON_COMPACT_DING_MS;
        if (!this._ironSteamFired && this._waveElapsedMs >= s2Start) {
          this._ironSteamFired = true;
          this._host.onIronSteam?.();
        }
        if (!this._ironFused && this._waveElapsedMs >= s2End) {
          this._ironFused = true;
          this._host.onIronPeel?.();
        }
        if (!this._ironDingFired && this._waveElapsedMs >= dingMs) {
          this._ironDingFired = true;
          this._host.onIronDing?.();
        }
      }
      if (this._waveElapsedMs >= this._waveTotalMs()) {
        // 到点保底：D1 未走段界触发点 ⇒ "叮"至少响一次、定型位必置（S1-5 / S3）。
        if (!this._ironDingFired) {
          this._ironDingFired = true;
          this._host.onIronDing?.();
        }
        this._ironFused = true;
        this._waveElapsedMs = -1;
      }
    }
  }

  /** 彩带推进（`stepPresentation` 每帧一次）。 */
  _stepConfetti(dt: number): void {
    if (this._confettiElapsedMs < 0) return;
    this._confettiElapsedMs += Math.max(0, dt) * 1000;
    if (this._confettiElapsedMs >= CONFETTI_MS) this._confettiElapsedMs = -1;
  }

  /**
   * 单色波浪推进。`jump` 档的让位门：只读落位三通道（place / group / solver）的存亡，
   * 三者全空那一帧才接管；零新轮询（本函数本就逐帧在跑）。
   */
  _stepColorWave(dt: number, solverBusy: boolean): void {
    if (this._colorWaveElapsedMs < 0) {
      const pending = this._colorWavePendingIdx;
      const legacyGroupBusy = this._host.hasLegacyGroupBusy();
      // `[WXG-T-1154 · P0-3]` 让位门只等**落子**飞行（取回飞行不误阻塞引爆）。
      if (pending === 0 || this._host.hasPlaceFx() || legacyGroupBusy || this._host.hasPlacementFlights() || solverBusy) {
        return;
      }
      this._colorWavePendingIdx = 0;
      this._colorWaveIdx = pending;
      this._colorWaveElapsedMs = 0;
      // [WXG-T-1147] 引爆帧：和弦音 + medium 触觉（调用方接线，本类不碰 audio/总线）。
      this._host.colorCueClimax?.(pending);
      return;
    }
    this._colorWaveElapsedMs += Math.max(0, dt) * 1000;
    if (this._colorWaveElapsedMs >= this._colorWaveTotalMs()) {
      this._colorWaveElapsedMs = -1;
      this._colorWaveIdx = 0;
    }
  }

  /**
   * 单色提示通道全长按档分派：`pulse` 光带横扫 ⇒ `COLOR_WAVE_SWEEP_MS`，`jump` 紧凑 ⇒ `COLOR_WAVE_MS`。
   * ⛔ 与 view 侧 `cwT = progress × 同一值` 是一对（不一致 ⇒ 光带被加速或扫不完）。
   */
  _colorWaveTotalMs(): number {
    return this._colorCue === 'pulse' ? COLOR_WAVE_SWEEP_MS : COLOR_WAVE_MS;
  }

  /** 点火门释放帧起播（`wavePending` 清、`waveElapsedMs = 0` + 段1 回调）。 */
  private _beginWave(): void {
    this._wavePending = false;
    this._waveElapsedMs = 0;
    // [WXG-T-1164] 点火门释放帧 ⇒ 段1 相机复位补间起播（与音/光同帧，K-052 判例）。
    this._host.onWaveBegin?.();
  }

  // ───────────────────────────── 换关复位 ─────────────────────────────

  /**
   * 换关 / 重试 ⇒ 清单色波浪、让位门、锁定位图与烫熨三旗（⛔ 不清 `_confettiElapsedMs`，
   * 与剥离前宿主 `resetForLevel` 逐行等价）。
   */
  resetForLevel(): void {
    this._colorWaveElapsedMs = -1;
    this._colorWaveIdx = 0;
    this._colorWavePendingIdx = 0;
    this._colorLockMask = 0;
    this._wavePending = false;
    // [WXG-T-1164] 换关 / 重试 ⇒ 烫熨三旗随通道一并清零（S4-2 判据）。
    this._ironFused = false;
    this._ironSteamFired = false;
    this._ironDingFired = false;
  }
}

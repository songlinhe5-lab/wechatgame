import type { AudioSchedulerLike, HapticKind } from '@wxgame/framework';
import type { BlockStyleProfile } from '../config/skins/block-styles.js';
import {
  ALL_CLEAR_ECHO_HAPTIC_S,
  COMBO_PENTATONIC_RATES,
  MULTI_CLEAR_ECHO_HAPTIC_S,
  SNAP_SFX_MIN_INTERVAL_S,
} from '../config/juice-tuning.js';
import {
  SFX_ALL_CLEAR,
  SFX_CANCEL,
  SFX_CLEAR,
  SFX_CLEAR_OVERTONE,
  SFX_NEW_RECORD,
  SFX_PICK,
  SFX_PLACE,
  SFX_SNAP,
} from '../config/audio-voices.js';

/**
 * 7+1 组离线 PCM 音效派发器：五声音阶静态 rate 变调、同帧双播泛音、
 * `sfx_snap` 节流与纯 `update(dt)` 驱动的定长 2 槽延迟补震（零 `setTimeout`）。
 */
export class AudioController {
  private slot0 = 0;
  private slot1 = 0;
  private readonly emitHaptic: (kind: HapticKind) => void;

  constructor(
    private readonly audio: AudioSchedulerLike,
    haptic?: (kind: HapticKind) => void,
  ) {
    this.emitHaptic = haptic ?? (() => {});
  }

  playPick(style: BlockStyleProfile): void {
    this.play(SFX_PICK, style);
  }

  playSnap(style: BlockStyleProfile): void {
    this.play(SFX_SNAP, style, 1, SNAP_SFX_MIN_INTERVAL_S);
  }

  playCancel(style: BlockStyleProfile): void {
    this.play(SFX_CANCEL, style);
  }

  playPlace(style: BlockStyleProfile): void {
    this.play(SFX_PLACE, style);
  }

  playClear(style: BlockStyleProfile, combo: number, linesCleared: number): void {
    const idx = Math.min(Math.max(0, combo - 1), COMBO_PENTATONIC_RATES.length - 1);
    const rateMul = COMBO_PENTATONIC_RATES[idx] ?? 1;
    this.play(SFX_CLEAR, style, rateMul);
    if (linesCleared >= 2) {
      this.play(SFX_CLEAR_OVERTONE, style, rateMul);
      this.scheduleHaptic(MULTI_CLEAR_ECHO_HAPTIC_S);
    }
  }

  playAllClear(style: BlockStyleProfile): void {
    this.play(SFX_ALL_CLEAR, style);
    this.scheduleHaptic(ALL_CLEAR_ECHO_HAPTIC_S);
  }

  playNewRecord(style: BlockStyleProfile): void {
    this.play(SFX_NEW_RECORD, style);
  }

  update(dt: number): void {
    if (this.slot0 > 0) {
      this.slot0 -= dt;
      if (this.slot0 <= 0) {
        this.slot0 = 0;
        this.emitHaptic('light');
      }
    }
    if (this.slot1 > 0) {
      this.slot1 -= dt;
      if (this.slot1 <= 0) {
        this.slot1 = 0;
        this.emitHaptic('light');
      }
    }
  }

  reset(): void {
    this.slot0 = 0;
    this.slot1 = 0;
  }

  private play(clipId: string, style: BlockStyleProfile, rateMul = 1, minInterval = 0): void {
    if (minInterval > 0) {
      this.audio.play(clipId, {
        rate: style.audioRateMul * rateMul,
        volume: style.audioVolumeMul,
        minInterval,
      });
      return;
    }
    this.audio.play(clipId, {
      rate: style.audioRateMul * rateMul,
      volume: style.audioVolumeMul,
    });
  }

  private scheduleHaptic(delayS: number): void {
    if (this.slot0 <= 0) {
      this.slot0 = delayS;
      return;
    }
    this.slot1 = delayS;
  }
}

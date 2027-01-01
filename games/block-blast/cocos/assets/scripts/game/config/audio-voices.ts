/**
 * Block Blast 7+1 组 BD-51 离线 PCM 合成配方（主包音频资产恒为 0 KB）。
 *
 * 只使用离线合成字段（wave / freq / glideTo / notes / durationMs），
 * 严禁出现 `asset` / `assetFile` 外部音频文件引用。
 * 通过 `Game.audioVoices` 交给 `SynthAudioBackend` 构造期一次性离线渲染。
 */

import type { AudioVoices } from '../../framework/index';

export const SFX_PICK = 'sfx_pick';
export const SFX_SNAP = 'sfx_snap';
export const SFX_CANCEL = 'sfx_cancel';
export const SFX_PLACE = 'sfx_place';
export const SFX_CLEAR = 'sfx_clear';
export const SFX_CLEAR_OVERTONE = 'sfx_clear_overtone';
export const SFX_ALL_CLEAR = 'sfx_all_clear';
export const SFX_NEW_RECORD = 'sfx_new_record';

export const BLOCK_BLAST_AUDIO_VOICES: AudioVoices = Object.freeze({
  [SFX_PICK]: {
    bus: 'sfx',
    durationMs: 45,
    wave: 'triangle',
    freq: 320,
    glideTo: 440,
    gain: 0.55,
    attackMs: 3,
  },
  [SFX_SNAP]: {
    bus: 'sfx',
    durationMs: 22,
    wave: 'sine',
    freq: 520,
    gain: 0.42,
    attackMs: 2,
  },
  [SFX_CANCEL]: {
    bus: 'sfx',
    durationMs: 60,
    wave: 'triangle',
    freq: 260,
    glideTo: 180,
    gain: 0.5,
    attackMs: 3,
  },
  [SFX_PLACE]: {
    bus: 'sfx',
    durationMs: 85,
    wave: 'sine',
    gain: 0.62,
    attackMs: 2,
    notes: [
      { freq: 150, glideTo: 95, durMs: 85, gain: 1 },
      { freq: 480, startMs: 0, durMs: 60, gain: 0.38 },
    ],
  },
  [SFX_CLEAR]: {
    bus: 'sfx',
    durationMs: 160,
    wave: 'triangle',
    freq: 523.25,
    gain: 0.6,
    attackMs: 4,
    releaseMs: 120,
    filter: 'lowpass',
    filterFreq: 3200,
  },
  [SFX_CLEAR_OVERTONE]: {
    bus: 'sfx',
    durationMs: 170,
    wave: 'sine',
    freq: 1046.5,
    gain: 0.34,
    attackMs: 4,
  },
  [SFX_ALL_CLEAR]: {
    bus: 'sfx',
    durationMs: 420,
    wave: 'triangle',
    gain: 0.65,
    attackMs: 5,
    notes: [
      { freq: 523.25, startMs: 0, durMs: 160 },
      { freq: 659.25, startMs: 90, durMs: 160 },
      { freq: 783.99, startMs: 180, durMs: 160 },
      { freq: 1046.5, startMs: 270, durMs: 150 },
    ],
  },
  [SFX_NEW_RECORD]: {
    bus: 'sfx',
    durationMs: 380,
    wave: 'sine',
    gain: 0.6,
    attackMs: 4,
    notes: [
      { freq: 783.99, startMs: 0, durMs: 160 },
      { freq: 987.77, startMs: 110, durMs: 160 },
      { freq: 1174.66, startMs: 220, durMs: 160 },
    ],
  },
});

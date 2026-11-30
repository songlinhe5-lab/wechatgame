/**
 * @frozen-contract ADR-0041
 * L0 Core Contracts — engine-agnostic audio synthesis, scheduler, and backend contracts.
 */

export interface AudioPlayOptions {
  readonly volume?: number;
  readonly loop?: boolean;
  /** Rate-limit window in seconds; identical clips inside it are dropped. */
  readonly minInterval?: number;
}

/**
 * Mix group a clip belongs to (Music / SFX / UI buses).
 */
export type AudioBus = 'music' | 'sfx' | 'ui';

/**
 * One tone inside a voice: a frequency, onset offset (ms), and duration (ms).
 */
export interface AudioNote {
  readonly freq: number;
  readonly startMs?: number;
  readonly durMs?: number;
  readonly glideTo?: number;
  readonly gain?: number;
}

/**
 * Data-driven recipe or asset reference for a game sound clip.
 */
export interface AudioVoice {
  readonly bus?: AudioBus;
  readonly durationMs: number;
  readonly gain?: number;
  readonly wave?: 'sine' | 'triangle' | 'square' | 'sawtooth';
  readonly attackMs?: number;
  readonly releaseMs?: number;
  readonly notes?: readonly AudioNote[];
  readonly freq?: number;
  readonly glideTo?: number;
  readonly filter?: 'lowpass' | 'highpass' | 'bandpass';
  readonly filterFreq?: number;
  readonly noise?: boolean;
  readonly asset?: string;
  readonly assetFile?: string;
  readonly loopMs?: number;
}

/** Clip id -> recipe. Games own their ids; the framework ships no voice library. */
export type AudioVoices = Readonly<Record<string, AudioVoice>>;

/** Options handed to `Platform.createAudioBackend` by the composition root. */
export interface AudioBackendOptions {
  readonly voices?: AudioVoices;
}

/** Lowest-level sink implemented by platform adapters. */
export interface AudioBackend {
  play(clipId: string, opts: Required<Pick<AudioPlayOptions, 'volume' | 'loop'>>): void;
  stop(clipId: string): void;
  stopAll(): void;
}

/** Structural contract for the frame-batched audio scheduler in `GameServices`. */
export interface AudioSchedulerLike {
  readonly masterVolume: number;
  setMasterVolume(v: number): void;
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  play(clipId: string, opts?: AudioPlayOptions): void;
  flush(dt: number): void;
  stop(clipId: string): void;
  stopAll(): void;
}

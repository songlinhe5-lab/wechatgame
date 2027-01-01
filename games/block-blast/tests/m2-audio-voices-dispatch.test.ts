import { describe, expect, it } from 'vitest';
import { App, AudioScheduler, NodePlatform, RenderModelBuilder } from '@wxgame/framework';
import type { AudioBackend, HapticKind } from '@wxgame/framework';
import {
  ALL_CLEAR_ECHO_HAPTIC_S,
  AudioController,
  BLOCK_BLAST_AUDIO_VOICES,
  COMBO_PENTATONIC_RATES,
  DEFAULT_DRAG_OFFSET_CELLS,
  DESIGN_W,
  GameCore,
  MULTI_CLEAR_ECHO_HAPTIC_S,
  PROFILE_STORAGE_KEY,
  RUN_STORAGE_KEY,
  SNAP_SFX_MIN_INTERVAL_S,
  SFX_ALL_CLEAR,
  SFX_CANCEL,
  SFX_CLEAR,
  SFX_CLEAR_OVERTONE,
  SFX_NEW_RECORD,
  SFX_PICK,
  SFX_PLACE,
  SFX_SNAP,
  computeLayout,
  createBlockBlastGame,
  createDefaultProfile,
  getPieceById,
  loadProfile,
  resolveBlockStyle,
} from '../src/index.js';
import type { GameSaveState, PlayerProfile } from '../src/index.js';

interface Played {
  clipId: string;
  rate: number;
  volume: number;
}

class RecordingBackend implements AudioBackend {
  readonly played: Played[] = [];
  play(clipId: string, opts: { volume: number; loop: boolean; rate?: number }): void {
    this.played.push({ clipId, rate: opts.rate ?? 1, volume: opts.volume });
  }
  stop(): void {}
  stopAll(): void {}
}

function setup() {
  const backend = new RecordingBackend();
  const audio = new AudioScheduler(backend);
  const haptics: HapticKind[] = [];
  const ctrl = new AudioController(audio, (kind) => haptics.push(kind));
  return { backend, audio, ctrl, haptics };
}

class RecordingPlatform extends NodePlatform {
  readonly haptics: HapticKind[] = [];
  private readonly backend = new RecordingBackend();
  constructor() {
    super({ width: DESIGN_W, height: 1334, pixelRatio: 1 });
  }
  override createAudioBackend(): AudioBackend {
    return this.backend;
  }
  get played(): readonly Played[] {
    return this.backend.played;
  }
  haptic(kind: HapticKind): void {
    this.haptics.push(kind);
  }
}

function bootPlaying(profile: Partial<PlayerProfile>, run?: GameSaveState) {
  const platform = new RecordingPlatform();
  const game = createBlockBlastGame({ seed: 'fix-m2-seed', fresh: false, startInPlaying: true });
  const app = new App({ game, designWidth: DESIGN_W, designHeight: 1334, seed: 'fix-m2-seed', platform });
  app.services.storage.set(
    PROFILE_STORAGE_KEY,
    JSON.stringify({ ...createDefaultProfile(), tutorialCompleted: true, ...profile }),
  );
  if (run) app.services.storage.set(RUN_STORAGE_KEY, JSON.stringify(run));
  app.startHostDriven();
  return { game, app, platform };
}

describe('BLOCK_BLAST_AUDIO_VOICES (7+1 offline PCM recipes)', () => {
  it('ships exactly 8 clips with zero asset/assetFile and spec frequencies', () => {
    const ids = [
      SFX_PICK,
      SFX_SNAP,
      SFX_CANCEL,
      SFX_PLACE,
      SFX_CLEAR,
      SFX_CLEAR_OVERTONE,
      SFX_ALL_CLEAR,
      SFX_NEW_RECORD,
    ];
    expect(Object.keys(BLOCK_BLAST_AUDIO_VOICES).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      const voice = BLOCK_BLAST_AUDIO_VOICES[id]!;
      expect(voice.durationMs).toBeGreaterThan(0);
      expect(voice.wave).toBeDefined();
      expect('asset' in voice).toBe(false);
      expect('assetFile' in voice).toBe(false);
    }
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_PICK]!.freq).toBe(320);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_PICK]!.glideTo).toBe(440);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_SNAP]!.freq).toBe(520);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_CANCEL]!.freq).toBe(260);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_CANCEL]!.glideTo).toBe(180);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_CLEAR]!.freq).toBe(523.25);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_CLEAR_OVERTONE]!.freq).toBe(1046.5);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_PLACE]!.notes?.length).toBe(2);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_ALL_CLEAR]!.notes?.map((n) => n.freq)).toEqual([
      523.25, 659.25, 783.99, 1046.5,
    ]);
    expect(BLOCK_BLAST_AUDIO_VOICES[SFX_NEW_RECORD]!.notes?.map((n) => n.freq)).toEqual([
      783.99, 987.77, 1174.66,
    ]);
  });

  it('exposes audioVoices on BlockBlastGame and persists reducedMotion', () => {
    const game = createBlockBlastGame({ seed: 'm2-voice-game', fresh: true });
    expect(game.audioVoices).toBe(BLOCK_BLAST_AUDIO_VOICES);
    const app = new App({ game, designWidth: 750, designHeight: 1334, seed: 'm2-voice-game' });
    app.startHostDriven();
    expect(loadProfile(app.services.storage).reducedMotion).toBe(false);
    game.setReducedMotion(true);
    expect(loadProfile(app.services.storage).reducedMotion).toBe(true);
    game.setReducedMotion(false);
    expect(loadProfile(app.services.storage).reducedMotion).toBe(false);
    app.dispose();
  });
});

describe('AudioController dispatch, combo rates, overtone and throttling', () => {
  it('maps combo 1..6 to pentatonic rate x style.audioRateMul', () => {
    const { backend, audio, ctrl } = setup();
    const style = resolveBlockStyle('jelly');
    for (let combo = 1; combo <= 6; combo++) {
      ctrl.playClear(style, combo, 1);
      audio.flush(0.01);
      const last = backend.played[backend.played.length - 1]!;
      expect(last.clipId).toBe(SFX_CLEAR);
      expect(last.rate).toBeCloseTo(COMBO_PENTATONIC_RATES[combo - 1]! * style.audioRateMul, 10);
      expect(last.volume).toBeCloseTo(style.audioVolumeMul, 10);
    }
  });

  it('plays sfx_clear and sfx_clear_overtone in the same frame for 2+ lines without dedup loss', () => {
    const { backend, audio, ctrl } = setup();
    const style = resolveBlockStyle('jelly');
    ctrl.playClear(style, 2, 2);
    audio.flush(0.01);
    expect(backend.played.map((p) => p.clipId)).toEqual([SFX_CLEAR, SFX_CLEAR_OVERTONE]);
    const expectedRate = COMBO_PENTATONIC_RATES[1]! * style.audioRateMul;
    expect(backend.played[0]!.rate).toBeCloseTo(expectedRate, 10);
    expect(backend.played[1]!.rate).toBeCloseTo(expectedRate, 10);
  });

  it('throttles sfx_snap inside the 55ms window', () => {
    const { backend, audio, ctrl } = setup();
    const style = resolveBlockStyle('jelly');
    ctrl.playSnap(style);
    audio.flush(0.001);
    ctrl.playSnap(style);
    audio.flush(0.001);
    expect(backend.played.map((p) => p.clipId)).toEqual([SFX_SNAP]);
    audio.flush(SNAP_SFX_MIN_INTERVAL_S);
    ctrl.playSnap(style);
    audio.flush(0.001);
    expect(backend.played.filter((p) => p.clipId === SFX_SNAP).length).toBe(2);
  });

  it('dispatches pick, cancel, place, new record and all clear clips', () => {
    const { backend, audio, ctrl } = setup();
    const style = resolveBlockStyle('celadon');
    ctrl.playPick(style);
    audio.flush(0.01);
    ctrl.playCancel(style);
    audio.flush(0.01);
    ctrl.playPlace(style);
    audio.flush(0.01);
    ctrl.playNewRecord(style);
    audio.flush(0.01);
    ctrl.playAllClear(style);
    audio.flush(0.01);
    expect(backend.played.map((p) => p.clipId)).toEqual([
      SFX_PICK, SFX_CANCEL, SFX_PLACE, SFX_NEW_RECORD, SFX_ALL_CLEAR,
    ]);
  });
});

describe('BlockBlastGame hover / record fix dispatch (T-Fix-01 & T-Fix-03)', () => {
  it('plays sfx_snap when hovering valid cells, dedups same-cell dwell and re-fires after leaving', () => {
    const { game, app, platform } = bootPlaying({});
    const layout = computeLayout(DESIGN_W, 1334);
    const cs = layout.cellSize;
    const slotRect = layout.traySlotRects[0]!;
    const traySlot = game.snapshot.tray[0]!;
    const piece = getPieceById(traySlot.pieceId);
    const originX = slotRect.x + slotRect.width / 2;
    const originY = slotRect.y + slotRect.height / 2;
    const dropX = layout.boardRect.x + (1 + piece.cols / 2) * cs;
    const dropY = layout.boardRect.y + (1 + piece.rows / 2) * cs + DEFAULT_DRAG_OFFSET_CELLS * cs;
    const snaps = () => platform.played.filter((p) => p.clipId === SFX_SNAP).length;
    const advance = (frames: number) => {
      for (let i = 0; i < frames; i++) app.tick(1 / 60);
    };

    app.input.push({ id: 1, x: originX, y: originY, phase: 'down', time: 0 });
    app.tick(1 / 60);
    expect(snaps()).toBe(0);

    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'move', time: 16 });
    app.tick(1 / 60);
    expect(snaps()).toBe(1);

    advance(8);
    expect(snaps()).toBe(1);
    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'move', time: 200 });
    app.tick(1 / 60);
    expect(snaps()).toBe(1);

    app.input.push({ id: 1, x: dropX + cs, y: dropY, phase: 'move', time: 300 });
    app.tick(1 / 60);
    expect(snaps()).toBe(2);

    advance(8);
    app.input.push({ id: 1, x: originX, y: originY, phase: 'move', time: 500 });
    app.tick(1 / 60);
    advance(8);
    expect(snaps()).toBe(2);

    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'move', time: 600 });
    app.tick(1 / 60);
    expect(snaps()).toBe(3);

    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'up', time: 616 });
    app.tick(1 / 60);
    app.dispose();
  });

  it('fires sfx_new_record, sweep text and a single medium haptic on non-clearing record break (T-Fix-03)', () => {
    const core = new GameCore({ seed: 'record-run', bestScore: 500 });
    core.syncBestScore(500);
    core.startNewGame('record-run');
    const save = core.exportSave();
    const dot = { pieceId: 'dot_1x1', colorId: 1 };
    const run: GameSaveState = {
      ...save, score: 500, bestScore: 500, runStartBestScore: 500,
      tray: [dot, dot, dot], isGameOver: false,
    };
    const { game, app, platform } = bootPlaying({ bestScore: 500 }, run);
    const layout = computeLayout(DESIGN_W, 1334);
    const cs = layout.cellSize;
    const slotRect = layout.traySlotRects[0]!;
    const piece = getPieceById('dot_1x1');
    const originX = slotRect.x + slotRect.width / 2;
    const originY = slotRect.y + slotRect.height / 2;
    const dropX = layout.boardRect.x + (piece.cols / 2) * cs;
    const dropY = layout.boardRect.y + (piece.rows / 2) * cs + DEFAULT_DRAG_OFFSET_CELLS * cs;

    app.input.push({ id: 1, x: originX, y: originY, phase: 'down', time: 0 });
    app.tick(1 / 60);
    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'move', time: 16 });
    app.tick(1 / 60);
    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'up', time: 32 });
    app.tick(1 / 60);

    const ids = platform.played.map((p) => p.clipId);
    expect(ids).toContain(SFX_NEW_RECORD);
    expect(ids).toContain(SFX_PLACE);
    expect(ids).not.toContain(SFX_CLEAR);
    expect(game.snapshot.score).toBe(501);
    expect(platform.haptics.filter((k) => k === 'medium')).toHaveLength(1);
    expect(platform.haptics).toEqual(['light', 'medium']);

    const builder = new RenderModelBuilder(DESIGN_W, 1334);
    game.buildRenderModel(builder);
    const texts: string[] = [];
    for (const cmd of builder.end().commands) {
      if (cmd.kind === 'text') texts.push(cmd.text);
    }
    expect(texts).toContain('刷新纪录！');
    app.dispose();
  });
});

describe('AudioController delayed haptics via update(dt) and mute interception', () => {
  it('fires light haptics at 70ms (multi-clear) and 90ms (all-clear) without overwriting slots', () => {
    const { ctrl, haptics } = setup();
    const style = resolveBlockStyle('jelly');
    ctrl.playClear(style, 1, 2);
    ctrl.update(MULTI_CLEAR_ECHO_HAPTIC_S - 0.001);
    expect(haptics).toEqual([]);
    ctrl.update(0.002);
    expect(haptics).toEqual(['light']);

    ctrl.playAllClear(style);
    ctrl.update(ALL_CLEAR_ECHO_HAPTIC_S - 0.001);
    expect(haptics).toEqual(['light']);
    ctrl.update(0.002);
    expect(haptics).toEqual(['light', 'light']);

    ctrl.reset();
    ctrl.playClear(style, 1, 2);
    ctrl.playAllClear(style);
    ctrl.update(0.071);
    expect(haptics).toEqual(['light', 'light', 'light']);
    ctrl.update(0.02);
    expect(haptics).toEqual(['light', 'light', 'light', 'light']);
    ctrl.reset();
    ctrl.update(1);
    expect(haptics).toHaveLength(4);
  });

  it('does not echo haptic on a single line clear', () => {
    const { ctrl, haptics } = setup();
    const style = resolveBlockStyle('wood');
    ctrl.playClear(style, 3, 1);
    ctrl.update(0.5);
    expect(haptics).toEqual([]);
  });

  it('dispatches zero audio while scheduler is muted', () => {
    const { backend, audio, ctrl } = setup();
    const style = resolveBlockStyle('jelly');
    audio.setMuted(true);
    ctrl.playPick(style);
    ctrl.playSnap(style);
    ctrl.playCancel(style);
    ctrl.playPlace(style);
    ctrl.playClear(style, 3, 2);
    ctrl.playAllClear(style);
    ctrl.playNewRecord(style);
    audio.flush(0.5);
    expect(backend.played).toEqual([]);
    expect(audio.pendingCount).toBe(0);
  });
});

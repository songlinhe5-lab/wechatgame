import { createRng } from '@wxgame/framework';
import type { Game, GameServices, RenderModelBuilder, Rng } from '@wxgame/framework';
import {
  DEFAULT_DRAG_OFFSET_CELLS,
  DEFAULT_TOP_SAFE_INSET,
  DESIGN_H,
  DESIGN_W,
  MAGNET_SNAP_RADIUS_CELLS,
  MAX_ACTIVE_PARTICLES,
  MONETIZE_BEST_RATIO,
  NEAR_BEST_MIN_SCORE,
  REVIVE_COUNTDOWN_S,
  REVIVE_RESUME_COUNTDOWN_S,
} from '../config/tuning.js';
import {
  CONFETTI_POOL_SIZE,
  DRAG_SHADOW_ALPHA,
  DRAG_SHADOW_OFFSET_Y,
  POPUP_POOL_SIZE,
  PREVIEW_TREMBLE_AMP,
  PREVIEW_TREMBLE_OMEGA,
} from '../config/juice-tuning.js';
import { BLOCK_BLAST_AUDIO_VOICES } from '../config/audio-voices.js';
import { DEFAULT_BLOCK_BLAST_SHARE } from '../config/ad-placements.js';
import { AudioController } from '../juice/AudioController.js';
import { JuiceSystem } from '../juice/JuiceSystem.js';
import {
  DEFAULT_SKIN_SELECTION,
  nextBlockStyleId,
  nextBoardMatId,
  resolveSkinTheme,
} from '../config/skins/registry.js';
import type {
  BlockStyleId,
  BoardMatId,
  ResolvedSkinTheme,
  SkinSelection,
} from '../config/skins/registry.js';
import { GameCore } from '../core/GameCore.js';
import { getPieceById } from '../core/PieceCatalog.js';
import { TUTORIAL_GUIDE_STEPS } from '../core/TutorialPreset.js';
import { BOARD_SIZE, TRAY_SIZE } from '../core/types.js';
import type {
  GameSaveState,
  PlacementPreview,
} from '../core/types.js';
import {
  LEGACY_RUN_STORAGE_KEY,
  RUN_STORAGE_KEY,
  createDefaultProfile,
  loadProfile,
  saveProfile,
} from './ProfileStore.js';
import type { PlayerProfile } from './ProfileStore.js';
import { AdCoordinator } from './AdCoordinator.js';
import type { BannerAdPortLike } from './AdCoordinator.js';
import { hitTestTraySlot, pointerToBoardAnchor } from '../view/InputHandler.js';
import { computeLayout, resolveTopSafeInset } from '../view/Layout.js';
import type { LayoutMetrics, Rect } from '../view/Layout.js';
import { resolvePieceColor } from '../view/palette.js';
import type { ActiveDragState } from '../view/Renderer.js';
import { drawMatCorners, drawStyledBlockCell, drawStyledBlockCellRect } from '../view/SkinPainter.js';

const SKIN_KEY = 'block-blast:skin:v1';
const TIP_DURATION_S = 1.8;
const TIP_TEXT = '广告未完成，请稍后再试';

export type BlockBlastScreen = 'title' | 'playing' | 'revive' | 'gameover';
export type RewardedAdPlacement = 'refresh_tray' | 'revive_clear_3x3';

export interface BlockBlastGameOptions {
  readonly seed?: string | number;
  readonly fresh?: boolean;
  readonly startInPlaying?: boolean;
  readonly matId?: BoardMatId;
  readonly blockStyleId?: BlockStyleId;
  /** 正式包默认隐藏换肤切换入口；仅内部调试（?debugSkins=1）开启。 */
  readonly showDebugSkinControls?: boolean;
  /** 激励视频回调钩子：onGranted 发奖，onCancelled 表示中途取消/拉取失败。 */
  readonly onRequestRewardedAd?: (
    placement: RewardedAdPlacement,
    onGranted: () => void,
    onCancelled?: () => void,
  ) => void;
  /** 平台层薄 Banner 端口（未配置时传 Noop 或省略，保持默认 100px 留白）。 */
  readonly bannerAd?: BannerAdPortLike;
}

function hitRect(px: number, py: number, rect: Rect): boolean {
  return px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
}

function isPreviewCell(preview: PlacementPreview, row: number, col: number): boolean {
  for (let i = 0; i < preview.occupiedCells.length; i++) {
    const c = preview.occupiedCells[i]!;
    if (c.row === row && c.col === col) return true;
  }
  return false;
}

function isClearHighlightCell(preview: PlacementPreview, row: number, col: number): boolean {
  for (let i = 0; i < preview.willClearRows.length; i++) {
    if (preview.willClearRows[i] === row) return true;
  }
  for (let i = 0; i < preview.willClearCols.length; i++) {
    if (preview.willClearCols[i] === col) return true;
  }
  return false;
}

function drawDashedRect(
  builder: RenderModelBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  lineWidth: number,
  alpha: number,
): void {
  const dash = 14;
  const gap = 10;
  const stepLen = dash + gap;
  for (let offset = 0; offset < w; offset += stepLen) {
    const segW = Math.min(dash, w - offset);
    builder.line(x + offset, y + h, x + offset + segW, y + h, color, lineWidth, alpha);
    builder.line(x + offset, y, x + offset + segW, y, color, lineWidth, alpha);
  }
  for (let offset = 0; offset < h; offset += stepLen) {
    const segH = Math.min(dash, h - offset);
    builder.line(x, y + offset, x, y + offset + segH, color, lineWidth, alpha);
    builder.line(x + w, y + offset, x + w, y + offset + segH, color, lineWidth, alpha);
  }
}

/**
 * 引擎无关的《巧拼方块消除》`Game` 实现（`@wxgame/framework`）。
 *
 * 4 态路由（title | playing | revive | gameover）、双层本地持久化（账号档案 + 局内残局）、
 * 首局 17 格 3 步自然引导、深海青黛玻璃正式视觉与零深拷贝只读渲染；
 * 零 `cc`、零 DOM、零 `wx`、零 `Math.random()`、零硬编码 `#rrggbb`。
 */
export class BlockBlastGame implements Game {
  readonly id = 'block-blast';
  readonly audioVoices = BLOCK_BLAST_AUDIO_VOICES;

  private readonly core: GameCore;
  private readonly fresh: boolean;
  private readonly showDebugSkinControls: boolean;
  private readonly juice: JuiceSystem;
  private readonly juiceRng: Rng;
  private audioCtrl: AudioController | null = null;
  private readonly onRequestRewardedAd?: (
    placement: RewardedAdPlacement,
    onGranted: () => void,
    onCancelled?: () => void,
  ) => void;
  private services: GameServices | null = null;
  private readonly bannerAd: BannerAdPortLike | null;
  private adCoordinator: AdCoordinator | null = null;
  private bannerHeightDp = 0;
  private designW = DESIGN_W;
  private designH = DESIGN_H;
  private layout: LayoutMetrics = computeLayout(DESIGN_W, DESIGN_H);
  private topSafeInset = DEFAULT_TOP_SAFE_INSET;
  private lastScreenWidth = 0;

  private screen: BlockBlastScreen;
  private profile: PlayerProfile = createDefaultProfile();
  private hasResumableRun = false;
  private theme: ResolvedSkinTheme;
  private activeDrag: ActiveDragState | null = null;
  private cancelPieceId: string | null = null;
  private cancelTrayIndex = -1;
  private cancelColorId = 1;
  private snapActive = false;
  private snapRow = -1;
  private snapCol = -1;
  private reviveCountdown = 0;
  private adPending = false;
  private tipText = '';
  private tipTimer = 0;
  private elapsedSec = 0;

  // 复用坐标点，避免热路径分配
  private readonly designPt = { x: 0, y: 0 };

  constructor(options: BlockBlastGameOptions = {}) {
    this.core = new GameCore({ seed: options.seed ?? 'block-blast-v1' });
    this.fresh = options.fresh === true;
    this.showDebugSkinControls = options.showDebugSkinControls === true;
    this.screen = options.startInPlaying === true ? 'playing' : 'title';
    this.onRequestRewardedAd = options.onRequestRewardedAd;
    this.bannerAd = options.bannerAd ?? null;
    this.theme = resolveSkinTheme(
      options.matId ?? DEFAULT_SKIN_SELECTION.matId,
      options.blockStyleId ?? DEFAULT_SKIN_SELECTION.blockStyleId,
    );
    this.juiceRng = createRng(`block-blast-juice:${String(options.seed ?? 'block-blast-v1')}`);
    this.juice = new JuiceSystem(this.juiceRng);
  }

  init(services: GameServices): void {
    this.services = services;
    this.adCoordinator = new AdCoordinator({
      services,
      onRequestRewardedAd: this.onRequestRewardedAd,
      bannerAd: this.bannerAd,
    });
    this.bannerHeightDp = this.bannerAd?.heightDp ?? 0;
    this.audioCtrl = new AudioController(services.audio, (kind) => this.services?.haptic?.(kind));
    this.syncLayout(true);
    this.loadPersistedSkin();
    this.profile = loadProfile(services.storage);
    this.juice.setReducedMotion(this.profile.reducedMotion);
    services.audio.setMuted(this.profile.muted);
    this.core.syncBestScore(this.profile.bestScore);

    this.adCoordinator.preloadAll();
    services.capabilities?.social?.setPassiveShare?.(DEFAULT_BLOCK_BLAST_SHARE);
    this.adCoordinator.bindBannerResize((heightDp) => {
      this.bannerHeightDp = heightDp;
      this.syncLayout(true);
    });

    if (!this.fresh) {
      const saved = this.loadPersistedSave();
      if (saved) {
        try {
          this.core.loadSave(saved);
          // 老玩家残局/历史分兜底（K-151 不丢历史）：回填最高分并跳过首局引导。
          const savedBest = Number.isFinite(saved.bestScore) ? saved.bestScore : 0;
          if (
            savedBest > this.profile.bestScore ||
            (savedBest > 0 && !this.profile.tutorialCompleted)
          ) {
            this.profile = {
              ...this.profile,
              bestScore: Math.max(this.profile.bestScore, savedBest),
              tutorialCompleted: true,
            };
            this.persistProfile();
          }
          this.core.syncBestScore(this.profile.bestScore);
          this.hasResumableRun = !saved.isGameOver && saved.score > 0;
          this.persistSave();
          this.syncScreenWithRunState();
          this.syncBannerVisibility();
          return;
        } catch {
          // 忽略损坏存档，回落新局
        }
      }
    }
    this.startRun();
    this.hasResumableRun = false;
    this.persistSave();
    this.syncScreenWithRunState();
    this.syncBannerVisibility();
  }

  dispose(): void {
    this.adCoordinator?.dispose();
    this.adCoordinator = null;
  }

  get snapshot(): GameSaveState {
    return this.core.exportSave();
  }

  get activeScreen(): BlockBlastScreen {
    return this.screen;
  }

  get skinSelection(): SkinSelection {
    return { matId: this.theme.mat.id, blockStyleId: this.theme.blockStyle.id };
  }

  setBoardMat(matId: BoardMatId): void {
    this.theme = resolveSkinTheme(matId, this.theme.blockStyle.id);
    this.persistSkin();
  }

  setBlockStyle(blockStyleId: BlockStyleId): void {
    this.theme = resolveSkinTheme(this.theme.mat.id, blockStyleId);
    this.persistSkin();
  }

  setReducedMotion(enabled: boolean): void {
    this.profile = { ...this.profile, reducedMotion: enabled };
    this.persistProfile();
    this.juice.setReducedMotion(enabled);
  }

  cycleBoardMat(): BoardMatId {
    const next = nextBoardMatId(this.theme.mat.id);
    this.setBoardMat(next);
    return next;
  }

  cycleBlockStyle(): BlockStyleId {
    const next = nextBlockStyleId(this.theme.blockStyle.id);
    this.setBlockStyle(next);
    return next;
  }

  enterPlay(): void {
    if (this.core.getRunState().isGameOver) {
      this.restartRun();
      return;
    }
    this.screen = 'playing';
    this.syncBannerVisibility();
  }

  restartRun(): void {
    this.activeDrag = null;
    this.cancelPieceId = null;
    this.cancelTrayIndex = -1;
    this.snapActive = false;
    this.juice.reset();
    this.audioCtrl?.reset();
    this.reviveCountdown = 0;
    this.adPending = false;
    this.tipText = '';
    this.tipTimer = 0;
    this.startRun();
    this.hasResumableRun = false;
    this.screen = 'playing';
    this.persistSave();
    this.syncBannerVisibility();
  }

  refreshTray(): void {
    if (this.adPending) return;
    if (this.screen !== 'playing') return;
    const coordinator = this.adCoordinator;
    if (!coordinator) return;
    const run = this.core.getRunState();
    if (run.isGameOver) return;
    if (run.refreshesUsedInRun >= coordinator.getMaxRefreshesPerRun()) return;

    const useFree = !this.profile.freeRefreshUsed;
    const execute = (): void => {
      this.adPending = false;
      const res = this.core.applyPowerUp('refresh_tray');
      if (!res.applied) return;
      this.activeDrag = null;
      this.cancelPieceId = null;
      this.cancelTrayIndex = -1;
      if (!this.profile.freeRefreshUsed) {
        this.profile = { ...this.profile, freeRefreshUsed: true };
        this.persistProfile();
      }
      this.juice.onTrayDeal();
      this.services?.haptic?.(this.theme.blockStyle.placeHaptic);
      this.persistSave();
    };

    if (useFree) {
      execute();
      return;
    }
    this.adPending = true;
    coordinator.requestRewarded('refresh_tray', execute, () => {
      this.adPending = false;
      this.showTip();
    });
  }

  revive(): boolean {
    if (this.screen !== 'revive' || this.adPending) return false;
    const coordinator = this.adCoordinator;
    if (!coordinator) return false;
    const run = this.core.getRunState();
    if (run.revivesUsed >= coordinator.getMaxRevivesPerRun(run.maxRevivesPerRun)) return false;
    let applied = false;
    const execute = (): void => {
      const res = this.core.applyPowerUp('revive_clear_3x3');
      this.adPending = false;
      if (!res.applied) return;
      applied = true;
      this.activeDrag = null;
      this.cancelPieceId = null;
      this.cancelTrayIndex = -1;
      this.reviveCountdown = 0;
      this.screen = 'playing';
      this.juice.onTrayDeal();
      this.juice.onClear(
        res.clearedCells,
        this.theme.mat.clearHighlight,
        0,
        0,
        0,
        this.layout.boardRect,
        this.layout.cellSize,
        this.juiceRng,
      );
      this.services?.haptic?.(this.theme.blockStyle.clearHaptic);
      this.persistSave();
      this.syncBannerVisibility();
    };
    const onCancelled = (): void => {
      this.adPending = false;
      this.reviveCountdown = REVIVE_RESUME_COUNTDOWN_S;
      this.showTip();
    };
    if (coordinator.isRewardedConfigured('revive_clear_3x3')) {
      this.adPending = true;
      coordinator.requestRewarded('revive_clear_3x3', execute, onCancelled);
      return true;
    }
    coordinator.requestRewarded('revive_clear_3x3', execute, onCancelled);
    return applied;
  }

  update(dt: number): void {
    this.elapsedSec += dt;
    this.syncLayout();
    this.juice.update(dt);
    this.audioCtrl?.update(dt);
    if (!this.juice.cancelReturnActive) {
      this.cancelTrayIndex = -1;
      this.cancelPieceId = null;
    }

    if (this.tipTimer > 0) {
      this.tipTimer = Math.max(0, this.tipTimer - dt);
      if (this.tipTimer === 0) this.tipText = '';
    }

    if (this.screen === 'revive' && !this.adPending && this.reviveCountdown > 0) {
      this.reviveCountdown = Math.max(0, this.reviveCountdown - dt);
      if (this.reviveCountdown <= 0) {
        this.enterGameOver(true);
      }
    }

    if (!this.services) return;
    const snap = this.services.input.snapshot;
    if (!snap.justDown && !snap.isDown && !snap.justUp) return;
    if (this.adPending || this.juice.hitStopActive) return;

    this.services.viewport.screenToDesign(this.designPt, snap.x, snap.y);
    const ptX = this.designPt.x;
    const ptY = this.designH - this.designPt.y;

    if (this.screen === 'title') {
      if (snap.justDown) this.handleTitlePointerDown(ptX, ptY);
      return;
    }
    if (this.screen === 'revive') {
      if (snap.justDown) this.handleRevivePointerDown(ptX, ptY);
      return;
    }
    if (this.screen === 'gameover') {
      if (snap.justDown) this.handleGameOverPointerDown(ptX, ptY);
      return;
    }

    if (snap.justDown) {
      this.handlePointerDown(ptX, ptY);
    } else if (snap.isDown && this.activeDrag) {
      this.handlePointerMove(ptX, ptY);
    }

    if (snap.justUp && this.activeDrag) {
      this.handlePointerUp();
    }
  }

  buildRenderModel(builder: RenderModelBuilder): void {
    const mat = this.theme.mat;
    builder.begin(mat.background);
    drawMatCorners(builder, mat, this.designW, this.designH, this.juice.matPulseEnergy);

    if (this.screen === 'title') {
      this.renderTitleScreen(builder);
      return;
    }
    this.renderPlayingScreen(builder);
    if (this.screen === 'revive') {
      this.renderReviveModal(builder);
    } else if (this.screen === 'gameover') {
      this.renderGameOverModal(builder);
    }
    if (this.tipTimer > 0 && this.tipText) {
      this.renderTip(builder);
    }
  }

  // ─────────────────────────────────────────────────────────────── Title Screen

  private getTitleButtons(): {
    playBtn: Rect;
    matBtn: Rect;
    styleBtn: Rect;
    muteBtn: Rect;
  } {
    const cx = this.designW / 2;
    const playW = 340;
    const playH = 82;
    const playY = this.designH * 0.64;
    const chipW = 240;
    const chipH = 54;
    const chipGap = 16;
    const chipY = playY + playH + 34;
    return {
      playBtn: { x: cx - playW / 2, y: playY, width: playW, height: playH },
      matBtn: { x: cx - chipW - chipGap / 2, y: chipY, width: chipW, height: chipH },
      styleBtn: { x: cx + chipGap / 2, y: chipY, width: chipW, height: chipH },
      muteBtn: { x: this.designW - 36 - 104, y: this.layout.hudRect.y + 6, width: 104, height: 50 },
    };
  }

  private handleTitlePointerDown(ptX: number, ptY: number): void {
    const btns = this.getTitleButtons();
    if (hitRect(ptX, ptY, btns.playBtn)) {
      this.services?.haptic?.(this.theme.blockStyle.placeHaptic);
      this.enterPlay();
      return;
    }
    if (hitRect(ptX, ptY, btns.muteBtn)) {
      this.toggleMute();
      return;
    }
    if (!this.showDebugSkinControls) return;
    if (hitRect(ptX, ptY, btns.matBtn)) {
      this.services?.haptic?.('light');
      this.cycleBoardMat();
      return;
    }
    if (hitRect(ptX, ptY, btns.styleBtn)) {
      this.services?.haptic?.('light');
      this.cycleBlockStyle();
    }
  }

  private renderTitleScreen(builder: RenderModelBuilder): void {
    const run = this.core.getRunState();
    const mat = this.theme.mat;
    const H = this.designH;
    const cx = this.designW / 2;
    const yUp = (yDown: number, h: number): number => H - yDown - h;
    const bestScore = Math.max(this.profile.bestScore, run.bestScore);

    // 居中 4×4 当前高定材质徽标（与 144×144 正式头像同构）
    const cell = 56;
    const pad = 12;
    const gridPx = cell * 4;
    const boardX = cx - gridPx / 2;
    const boardY = this.designH * 0.22;
    builder.rect(boardX - pad, yUp(boardY - pad, gridPx + pad * 2), gridPx + pad * 2, gridPx + pad * 2, {
      fill: mat.boardFrame,
      stroke: mat.boardFrameBorder,
      lineWidth: 2,
      radius: 20,
    });
    const emblemPattern: readonly (readonly number[])[] = [
      [1, 1, 0, 0],
      [1, 3, 3, 0],
      [0, 3, 3, 0],
      [4, 4, 4, 5],
    ];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = boardX + c * cell + 3;
        const y = boardY + r * cell + 3;
        const sz = cell - 6;
        const cid = emblemPattern[r]![c]!;
        if (cid === 0) {
          builder.rect(x, yUp(y, sz), sz, sz, { fill: mat.cellEmpty, radius: 10 });
        } else {
          drawStyledBlockCell(builder, x, yUp(y, sz), sz, cid, this.theme, 1, true);
        }
      }
    }

    // 正式中文标题《巧拼方块消除》
    const titleY = boardY + gridPx + 58;
    builder.text(cx, H - titleY, '巧拼方块消除', {
      fill: mat.textPrimary,
      font: 'bold 54px sans-serif',
      align: 'center',
      baseline: 'top',
    });

    builder.text(cx, H - (titleY + 70), `历史最高分  ${bestScore}`, {
      fill: mat.textMuted,
      font: '600 24px sans-serif',
      align: 'center',
      baseline: 'top',
    });

    // 主按钮 + 静音图标
    const btns = this.getTitleButtons();
    builder.rect(btns.playBtn.x, yUp(btns.playBtn.y, btns.playBtn.height), btns.playBtn.width, btns.playBtn.height, {
      fill: mat.buttonPrimaryFill,
      radius: 20,
    });
    builder.text(
      btns.playBtn.x + btns.playBtn.width / 2,
      H - (btns.playBtn.y + btns.playBtn.height / 2),
      this.hasResumableRun ? '继续游戏' : '开始游戏',
      {
        fill: mat.buttonPrimaryText,
        font: 'bold 30px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    builder.rect(btns.muteBtn.x, yUp(btns.muteBtn.y, btns.muteBtn.height), btns.muteBtn.width, btns.muteBtn.height, {
      fill: mat.buttonSecondaryFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 2,
      radius: 14,
    });
    builder.text(
      btns.muteBtn.x + btns.muteBtn.width / 2,
      H - (btns.muteBtn.y + btns.muteBtn.height / 2),
      this.profile.muted ? '已静音' : '静音',
      {
        fill: mat.textPrimary,
        font: '600 20px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    // 正式包隐藏换肤切换胶囊（仅内部调试开关可见）
    if (!this.showDebugSkinControls) return;
    builder.rect(btns.matBtn.x, yUp(btns.matBtn.y, btns.matBtn.height), btns.matBtn.width, btns.matBtn.height, {
      fill: mat.buttonSecondaryFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 2,
      radius: 14,
    });
    builder.text(
      btns.matBtn.x + btns.matBtn.width / 2,
      H - (btns.matBtn.y + btns.matBtn.height / 2),
      `桌垫：${mat.label}`,
      {
        fill: mat.textPrimary,
        font: '600 21px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    builder.rect(btns.styleBtn.x, yUp(btns.styleBtn.y, btns.styleBtn.height), btns.styleBtn.width, btns.styleBtn.height, {
      fill: mat.buttonSecondaryFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 2,
      radius: 14,
    });
    builder.text(
      btns.styleBtn.x + btns.styleBtn.width / 2,
      H - (btns.styleBtn.y + btns.styleBtn.height / 2),
      `方块：${this.theme.blockStyle.label}`,
      {
        fill: mat.textPrimary,
        font: '600 21px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );
  }

  // ─────────────────────────────────────────────────────────────── Playing Screen

  private renderPlayingScreen(builder: RenderModelBuilder): void {
    const run = this.core.getRunState();
    const mat = this.theme.mat;
    const cs = this.layout.cellSize;
    const H = this.designH;
    const yUp = (yDown: number, h: number): number => H - yDown - h;
    const preview = this.activeDrag?.preview?.valid ? this.activeDrag.preview : null;
    const shakeX = this.juice.getShakeOffsetX();
    const shakeY = this.juice.getShakeOffsetY();
    const boardX = this.layout.boardRect.x + shakeX;
    const boardY = this.layout.boardRect.y + shakeY;

    // ── 正式中文 HUD（无英文调试状态字）
    const hud = this.layout.hudRect;
    const bestScore = Math.max(this.profile.bestScore, run.bestScore);
    builder.text(hud.x, H - (hud.y + 8), `最高分 ${bestScore}`, {
      fill: mat.textMuted,
      font: '600 22px sans-serif',
      align: 'left',
      baseline: 'top',
    });

    builder.text(hud.x, H - (hud.y + 42), `${run.score}`, {
      fill: mat.textPrimary,
      font: 'bold 50px sans-serif',
      align: 'left',
      baseline: 'top',
    });

    if (run.combo > 1) {
      builder.text(hud.x + 188, H - (hud.y + 56), `连消 ×${run.combo}`, {
        fill: mat.clearHighlight,
        font: 'bold 26px sans-serif',
        align: 'left',
        baseline: 'top',
      });
    }

    // ── 破纪录临门提示（85%~99%）
    const nearRecord =
      run.runStartBestScore >= NEAR_BEST_MIN_SCORE &&
      run.score >= run.runStartBestScore * MONETIZE_BEST_RATIO &&
      run.score < run.runStartBestScore;
    if (nearRecord) {
      builder.text(this.designW / 2, H - (hud.y + 18), `距破纪录仅差 ${run.runStartBestScore - run.score} 分`, {
        fill: mat.clearHighlight,
        font: 'bold 22px sans-serif',
        align: 'center',
        baseline: 'middle',
      });
    }
    const recordSweep = this.juice.getRecordSweepProgress();
    if (recordSweep >= 0) {
      builder.rect(hud.x + hud.width * Math.min(1, recordSweep * 1.4) - 30, yUp(hud.y + 4, 30), 60, 30, {
        fill: mat.clearHighlight,
        alpha: 0.5 * (1 - recordSweep),
        radius: 14,
      });
      builder.text(this.designW / 2, H - (hud.y + 40), '刷新纪录！', {
        fill: mat.clearHighlight,
        font: 'bold 26px sans-serif',
        align: 'center',
        baseline: 'middle',
      });
    }

    // ── 右上功能胶囊（换一换 / 静音 / 重开；调试开关才绘换肤）
    const actions = this.getActionButtons();
    const maxRefreshes = this.adCoordinator?.getMaxRefreshesPerRun() ?? 0;
    const remaining = Math.max(0, maxRefreshes - run.refreshesUsedInRun);
    const freeRefresh = !this.profile.freeRefreshUsed && run.refreshesUsedInRun === 0;
    let refreshLabel: string;
    if (freeRefresh) {
      refreshLabel = '换一换(首局免费)';
    } else if (this.adCoordinator?.isRewardedConfigured('refresh_tray')) {
      refreshLabel = `换一换(${remaining})`;
    } else {
      refreshLabel = remaining > 0 ? '换一换(免费)' : '换一换(0)';
    }
    this.drawHudPill(builder, actions.refreshBtn, refreshLabel, remaining === 0 ? 0.4 : 1);
    this.drawHudPill(builder, actions.muteBtn, this.profile.muted ? '已静音' : '静音');
    this.drawHudPill(builder, actions.restartBtn, '重开');
    if (this.showDebugSkinControls) {
      this.drawHudPill(builder, actions.matBtn, `垫·${mat.label.slice(0, 2)}`);
      this.drawHudPill(builder, actions.styleBtn, `块·${this.theme.blockStyle.label.slice(0, 2)}`);
    }

    // ── 8×8 棋盘外框
    const framePad = 12;
    const frameX = boardX - framePad;
    const frameY = boardY - framePad;
    const frameW = this.layout.boardRect.width + framePad * 2;
    const frameH = this.layout.boardRect.height + framePad * 2;
    builder.rect(frameX, yUp(frameY, frameH), frameW, frameH, {
      fill: mat.boardFrame,
      stroke: mat.boardFrameBorder,
      lineWidth: 2,
      radius: 18,
    });
    if (nearRecord) {
      const goldBreath = 0.45 + 0.45 * Math.sin(this.elapsedSec * Math.PI * 2 * 0.6);
      builder.rect(frameX, yUp(frameY, frameH), frameW, frameH, {
        stroke: mat.clearHighlight,
        lineWidth: 3,
        alpha: goldBreath,
        radius: 18,
      });
    }

    const breathe = 0.55 + 0.45 * Math.sin(this.elapsedSec * 7.5);
    const draggedSlot = this.activeDrag ? this.core.getTraySlot(this.activeDrag.trayIndex) : null;
    const draggedColor = draggedSlot
      ? resolvePieceColor(draggedSlot.colorId, this.theme.palette)
      : mat.accent;

    // ── 8×8 网格与 4 层高定方块（零 exportSave 深拷贝）
    const cellPad = 3;
    const baseCellSize = cs - cellPad * 2;
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        const baseX = boardX + col * cs;
        const baseY = boardY + row * cs;
        const colorId = this.core.getCell(row, col);
        const isGhost = preview !== null && isPreviewCell(preview, row, col);
        const isHighlight = preview !== null && isClearHighlightCell(preview, row, col);

        if (isGhost) {
          builder.rect(baseX + cellPad, yUp(baseY + cellPad, baseCellSize), baseCellSize, baseCellSize, {
            fill: mat.cellEmpty,
            radius: 10,
          });
          builder.rect(baseX + cellPad, yUp(baseY + cellPad, baseCellSize), baseCellSize, baseCellSize, {
            fill: draggedColor,
            stroke: this.theme.blockStyle.topHighlightColor,
            lineWidth: 1.5,
            alpha: 0.45,
            radius: 10,
          });
        } else if (colorId > 0) {
          let sx = this.juice.getCellScaleX(row, col);
          let sy = this.juice.getCellScaleY(row, col);
          if (isHighlight && preview !== null && !this.juice.isReducedMotion) {
            const tw = PREVIEW_TREMBLE_AMP * Math.sin(this.elapsedSec * PREVIEW_TREMBLE_OMEGA);
            sx *= 1 + tw;
            sy /= 1 + tw;
          }
          const drawW = baseCellSize * sx;
          const drawH = baseCellSize * sy;
          const x = baseX + (cs - drawW) / 2;
          const y = baseY + (cs - drawH) / 2;
          drawStyledBlockCellRect(builder, x, yUp(y, drawH), drawW, drawH, colorId, this.theme, 1, true);
        } else {
          builder.rect(baseX + cellPad, yUp(baseY + cellPad, baseCellSize), baseCellSize, baseCellSize, {
            fill: mat.cellEmpty,
            stroke: mat.cellGridLine,
            lineWidth: 1,
            radius: 10,
          });
        }

        if (isHighlight) {
          builder.rect(baseX + cellPad, yUp(baseY + cellPad, baseCellSize), baseCellSize, baseCellSize, {
            fill: mat.clearHighlight,
            stroke: this.theme.blockStyle.topHighlightColor,
            lineWidth: 2.5,
            alpha: 0.28 + 0.36 * breathe,
            radius: 10,
          });
        }
      }
    }

    // ── 满行消除瞬间亮闪与鼓胀（JuiceSystem 对象池）
    const flashColor = this.juice.getClearFlashColor();
    if (flashColor.length > 0) {
      const swell = this.juice.getClearSwellScale();
      const flashSize = baseCellSize * swell;
      const inset = (baseCellSize - flashSize) / 2;
      for (let row = 0; row < BOARD_SIZE; row++) {
        for (let col = 0; col < BOARD_SIZE; col++) {
          const alpha = this.juice.getClearFlashAlpha(row, col);
          if (alpha <= 0) continue;
          const x = boardX + col * cs + cellPad + inset;
          const y = boardY + row * cs + cellPad + inset;
          builder.rect(x, yUp(y, flashSize), flashSize, flashSize, {
            fill: flashColor,
            alpha,
            radius: 10,
          });
        }
      }
    }

    // ── 首局引导呼吸虚线框（拖起即隐）
    if (run.isTutorialRun && !this.activeDrag && run.tutorialStep < TUTORIAL_GUIDE_STEPS.length) {
      const step = TUTORIAL_GUIDE_STEPS[run.tutorialStep];
      if (step) {
        const piece = getPieceById(step.pieceId);
        const boxPad = 2;
        const gx = this.layout.boardRect.x + step.targetCol * cs + boxPad;
        const gy = this.layout.boardRect.y + step.targetRow * cs + boxPad;
        const gw = piece.cols * cs - boxPad * 2;
        const gh = piece.rows * cs - boxPad * 2;
        const guideBreath = 0.45 + 0.45 * Math.sin(this.elapsedSec * Math.PI * 2 * 1.4);
        drawDashedRect(builder, gx, yUp(gy, gh), gw, gh, mat.accent, 3, guideBreath);
      }
    }

    // ── 底部 3 槽托盘（不可放置块自动半透明变暗 + 收起高光）
    for (let i = 0; i < TRAY_SIZE; i++) {
      const slotRect = this.layout.traySlotRects[i]!;
      builder.rect(slotRect.x, yUp(slotRect.y, slotRect.height), slotRect.width, slotRect.height, {
        fill: mat.trayBackground,
        stroke: mat.trayBorder,
        lineWidth: 2,
        radius: 16,
      });

      const slot = this.core.getTraySlot(i);
      const hiddenByDrag = this.activeDrag?.trayIndex === i;
      const hiddenByCancel = this.juice.cancelReturnActive && this.cancelTrayIndex === i;
      if (slot && !hiddenByDrag && !hiddenByCancel) {
        const placeable = this.core.isSlotPlaceable(i);
        const piece = getPieceById(slot.pieceId);
        const maxDim = Math.max(piece.rows, piece.cols, 3);
        const miniCell = Math.min(
          34,
          Math.floor((Math.min(slotRect.width, slotRect.height) - 28) / maxDim),
        );
        const entryScale = this.juice.getTrayEntryScale(i);
        this.drawPiece(
          builder,
          slot.pieceId,
          slot.colorId,
          slotRect.x + slotRect.width / 2,
          slotRect.y + slotRect.height / 2,
          miniCell,
          placeable ? 1 : 0.36,
          placeable,
          entryScale,
          entryScale,
        );
      }
    }

    // 底部纯净留白安全区（≥44px，供微信 Banner 挂载，不渲染测试占位条）

    // ── 正在拖拽的高定方块（投影 + 悬停放大/拎起弹动）
    if (this.activeDrag) {
      const slot = this.core.getTraySlot(this.activeDrag.trayIndex);
      if (slot) {
        const vx = this.activeDrag.visualCenter.x;
        const vy = this.activeDrag.visualCenter.y;
        this.drawPieceShadow(builder, slot.pieceId, vx, vy, cs);
        this.drawPiece(
          builder,
          slot.pieceId,
          slot.colorId,
          vx,
          vy,
          cs,
          0.94,
          true,
          this.juice.getDragScaleX(),
          this.juice.getDragScaleY(),
        );
      }
    } else if (this.juice.cancelReturnActive && this.cancelPieceId !== null) {
      this.drawPiece(
        builder,
        this.cancelPieceId,
        this.cancelColorId,
        this.juice.cancelReturnX,
        this.juice.cancelReturnY,
        cs,
        0.94,
        true,
      );
    }

    this.renderJuiceEffects(builder);
  }

  private renderJuiceEffects(builder: RenderModelBuilder): void {
    const mat = this.theme.mat;
    const H = this.designH;
    const wave = this.juice.getAllClearWaveProgress();
    if (wave >= 0) {
      const rect = this.layout.boardRect;
      const maxR = Math.sqrt(rect.width * rect.width + rect.height * rect.height) / 2;
      builder.circle(rect.x + rect.width / 2, H - (rect.y + rect.height / 2), Math.max(4, maxR * wave), {
        stroke: mat.clearHighlight,
        lineWidth: 4,
        alpha: (1 - wave) * 0.55,
      });
    }
    for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
      const alpha = this.juice.getParticleAlpha(i);
      if (alpha <= 0) continue;
      const color = this.juice.getParticleColor(i);
      if (!color) continue;
      builder.circle(
        this.juice.getParticleX(i),
        H - this.juice.getParticleY(i),
        this.juice.getParticleRadius(i),
        { fill: color, alpha },
      );
    }
    for (let i = 0; i < CONFETTI_POOL_SIZE; i++) {
      const alpha = this.juice.getConfettiAlpha(i);
      if (alpha <= 0) continue;
      const color = this.juice.getConfettiColor(i);
      const size = this.juice.getConfettiSize(i);
      if (!color || size <= 0) continue;
      const cy = this.juice.getConfettiY(i);
      builder.rect(this.juice.getConfettiX(i) - size / 2, H - cy - size, size, size * 1.4, {
        fill: color,
        alpha,
        radius: 2,
      });
    }
    for (let i = 0; i < POPUP_POOL_SIZE; i++) {
      const alpha = this.juice.getPopupAlpha(i);
      if (alpha <= 0) continue;
      const text = this.juice.getPopupText(i);
      if (!text) continue;
      builder.text(this.juice.getPopupX(i), H - this.juice.getPopupY(i), text, {
        fill: mat.clearHighlight,
        font: 'bold 30px sans-serif',
        align: 'center',
        baseline: 'middle',
        alpha,
      });
    }
  }

  private renderReviveModal(builder: RenderModelBuilder): void {
    const mat = this.theme.mat;
    const H = this.designH;
    const yUp = (yDown: number, h: number): number => H - yDown - h;
    const run = this.core.getRunState();
    const cardW = 540;
    const cardH = 400;
    const cardX = (this.designW - cardW) / 2;
    const cardY = (this.designH - cardH) / 2 - 20;

    builder.rect(0, 0, this.designW, this.designH, {
      fill: mat.overlayBackdrop,
      alpha: 0.72,
    });
    builder.rect(cardX, yUp(cardY, cardH), cardW, cardH, {
      fill: mat.modalCardFill,
      stroke: mat.boardFrameBorder,
      lineWidth: 2,
      radius: 24,
    });

    const cx = this.designW / 2;
    builder.text(cx, H - (cardY + 52), '复活机会', {
      fill: mat.textPrimary,
      font: 'bold 38px sans-serif',
      align: 'center',
      baseline: 'middle',
    });
    builder.text(cx, H - (cardY + 104), `得分 ${run.score}   ·   最高分 ${Math.max(this.profile.bestScore, run.bestScore)}`, {
      fill: mat.textMuted,
      font: '600 24px sans-serif',
      align: 'center',
      baseline: 'middle',
    });

    const barW = 380;
    const barH = 12;
    const barX = cx - barW / 2;
    const barY = cardY + 148;
    const ratio = Math.max(0, Math.min(1, this.reviveCountdown / REVIVE_COUNTDOWN_S));
    builder.rect(barX, yUp(barY, barH), barW, barH, { fill: mat.cellEmpty, radius: 6 });
    builder.rect(barX, yUp(barY, barH), Math.max(12, barW * ratio), barH, {
      fill: mat.clearHighlight,
      radius: 6,
    });
    builder.text(
      cx,
      H - (barY + 34),
      this.adPending ? '广告加载中…' : `复活倒计时 ${Math.ceil(this.reviveCountdown)} 秒`,
      {
        fill: mat.clearHighlight,
        font: 'bold 22px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    const btns = this.getReviveModalButtons(cardY);
    builder.rect(btns.reviveBtn.x, yUp(btns.reviveBtn.y, btns.reviveBtn.height), btns.reviveBtn.width, btns.reviveBtn.height, {
      fill: mat.buttonPrimaryFill,
      radius: 16,
    });
    builder.text(
      btns.reviveBtn.x + btns.reviveBtn.width / 2,
      H - (btns.reviveBtn.y + btns.reviveBtn.height / 2),
      this.getReviveButtonLabel(run.maxRevivesPerRun - run.revivesUsed),
      {
        fill: mat.buttonPrimaryText,
        font: 'bold 26px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    builder.rect(btns.abandonBtn.x, yUp(btns.abandonBtn.y, btns.abandonBtn.height), btns.abandonBtn.width, btns.abandonBtn.height, {
      fill: mat.buttonSecondaryFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 2,
      radius: 16,
    });
    builder.text(
      btns.abandonBtn.x + btns.abandonBtn.width / 2,
      H - (btns.abandonBtn.y + btns.abandonBtn.height / 2),
      '放弃',
      {
        fill: mat.textPrimary,
        font: 'bold 24px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );
  }

  private renderGameOverModal(builder: RenderModelBuilder): void {
    const mat = this.theme.mat;
    const H = this.designH;
    const yUp = (yDown: number, h: number): number => H - yDown - h;
    const run = this.core.getRunState();
    const cardW = 540;
    const cardH = 340;
    const cardX = (this.designW - cardW) / 2;
    const cardY = (this.designH - cardH) / 2 - 20;

    builder.rect(0, 0, this.designW, this.designH, {
      fill: mat.overlayBackdrop,
      alpha: 0.72,
    });
    builder.rect(cardX, yUp(cardY, cardH), cardW, cardH, {
      fill: mat.modalCardFill,
      stroke: mat.boardFrameBorder,
      lineWidth: 2,
      radius: 24,
    });

    const cx = this.designW / 2;
    builder.text(cx, H - (cardY + 54), '本局结束', {
      fill: mat.textPrimary,
      font: 'bold 38px sans-serif',
      align: 'center',
      baseline: 'middle',
    });
    builder.text(cx, H - (cardY + 108), `得分 ${run.score}   ·   最高分 ${Math.max(this.profile.bestScore, run.bestScore)}`, {
      fill: mat.textMuted,
      font: '600 24px sans-serif',
      align: 'center',
      baseline: 'middle',
    });

    const btns = this.getGameOverModalButtons(cardY);
    builder.rect(btns.shareBtn.x, yUp(btns.shareBtn.y, btns.shareBtn.height), btns.shareBtn.width, btns.shareBtn.height, {
      fill: mat.buttonPrimaryFill,
      radius: 16,
    });
    builder.text(
      btns.shareBtn.x + btns.shareBtn.width / 2,
      H - (btns.shareBtn.y + btns.shareBtn.height / 2),
      '分享战绩',
      {
        fill: mat.buttonPrimaryText,
        font: 'bold 26px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    builder.rect(btns.restartBtn.x, yUp(btns.restartBtn.y, btns.restartBtn.height), btns.restartBtn.width, btns.restartBtn.height, {
      fill: mat.buttonSecondaryFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 2,
      radius: 16,
    });
    builder.text(
      btns.restartBtn.x + btns.restartBtn.width / 2,
      H - (btns.restartBtn.y + btns.restartBtn.height / 2),
      '再来一局',
      {
        fill: mat.textPrimary,
        font: 'bold 24px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );
  }

  private renderTip(builder: RenderModelBuilder): void {
    const mat = this.theme.mat;
    const H = this.designH;
    const w = 420;
    const h = 56;
    const x = (this.designW - w) / 2;
    const y = this.layout.trayRect.y - 84;
    builder.rect(x, H - y - h, w, h, {
      fill: mat.modalCardFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 1.5,
      alpha: 0.94,
      radius: 18,
    });
    builder.text(x + w / 2, H - (y + h / 2), this.tipText, {
      fill: mat.textPrimary,
      font: '600 22px sans-serif',
      align: 'center',
      baseline: 'middle',
    });
  }

  // ─────────────────────────────────────────────────────────────── internals

  private drawHudPill(builder: RenderModelBuilder, rect: Rect, label: string, alpha = 1): void {
    const mat = this.theme.mat;
    const H = this.designH;
    const alphaOpt = alpha !== 1 ? { alpha } : {};
    builder.rect(rect.x, H - rect.y - rect.height, rect.width, rect.height, {
      fill: mat.buttonSecondaryFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 1.5,
      ...alphaOpt,
      radius: 12,
    });
    builder.text(rect.x + rect.width / 2, H - (rect.y + rect.height / 2), label, {
      fill: mat.textPrimary,
      font: '600 18px sans-serif',
      align: 'center',
      baseline: 'middle',
      ...alphaOpt,
    });
  }

  private getReviveButtonLabel(coreRemaining: number): string {
    if (this.adCoordinator?.isRewardedConfigured('revive_clear_3x3')) {
      return `清空 3×3 复活 (${Math.max(0, coreRemaining)})`;
    }
    return '免费清空 3×3 复活';
  }

  private getMaxRevives(coreMax: number): number {
    return this.adCoordinator ? this.adCoordinator.getMaxRevivesPerRun(coreMax) : coreMax;
  }

  private syncBannerVisibility(): void {
    this.adCoordinator?.syncBannerVisibility(this.screen);
  }

  private syncLayout(force = false): void {
    if (!this.services) return;
    const w = this.services.viewport.designWidth;
    const h = this.services.viewport.designHeight;
    const screenWidth = this.services.viewport.fit.screenWidth;
    if (
      force ||
      w !== this.designW ||
      h !== this.designH ||
      screenWidth !== this.lastScreenWidth
    ) {
      this.designW = w;
      this.designH = h;
      this.lastScreenWidth = screenWidth;
      const platform = this.services.platform;
      this.topSafeInset = resolveTopSafeInset(
        platform.capsuleBottomDp,
        platform.safeAreaTop,
        screenWidth,
      );
      const bannerHeight =
        this.bannerHeightDp > 0 && screenWidth > 0
          ? Math.round(this.bannerHeightDp * (DESIGN_W / screenWidth))
          : undefined;
      this.layout = computeLayout(w, h, {
        topSafeInset: this.topSafeInset,
        ...(bannerHeight !== undefined ? { bannerHeight } : {}),
      });
    }
  }

  private getActionButtons(): {
    matBtn: Rect;
    styleBtn: Rect;
    refreshBtn: Rect;
    muteBtn: Rect;
    restartBtn: Rect;
  } {
    const btnH = 40;
    const gap = 8;
    const right = this.layout.hudRect.x + this.layout.hudRect.width;
    const topY = this.layout.hudRect.y + 6;
    const botY = this.layout.hudRect.y + 54;
    const refreshW = 188;
    const smallW = 84;
    return {
      refreshBtn: { x: right - refreshW, y: topY, width: refreshW, height: btnH },
      restartBtn: { x: right - smallW, y: botY, width: smallW, height: btnH },
      muteBtn: { x: right - smallW * 2 - gap, y: botY, width: smallW, height: btnH },
      matBtn: { x: right - smallW * 2 - gap - 8 - 108, y: botY, width: 108, height: btnH },
      styleBtn: { x: right - smallW * 2 - gap - 8 - 108 - 8 - 108, y: botY, width: 108, height: btnH },
    };
  }

  private getReviveModalButtons(cardY: number): { reviveBtn: Rect; abandonBtn: Rect } {
    const cx = this.designW / 2;
    const btnW = 360;
    return {
      reviveBtn: { x: cx - btnW / 2, y: cardY + 210, width: btnW, height: 64 },
      abandonBtn: { x: cx - btnW / 2, y: cardY + 292, width: btnW, height: 54 },
    };
  }

  private getGameOverModalButtons(cardY: number): { shareBtn: Rect; restartBtn: Rect } {
    const cx = this.designW / 2;
    const btnW = 360;
    return {
      shareBtn: { x: cx - btnW / 2, y: cardY + 166, width: btnW, height: 64 },
      restartBtn: { x: cx - btnW / 2, y: cardY + 248, width: btnW, height: 58 },
    };
  }

  private handlePointerDown(ptX: number, ptY: number): void {
    const actions = this.getActionButtons();
    if (hitRect(ptX, ptY, actions.refreshBtn)) {
      this.refreshTray();
      return;
    }
    if (hitRect(ptX, ptY, actions.muteBtn)) {
      this.toggleMute();
      return;
    }
    if (hitRect(ptX, ptY, actions.restartBtn)) {
      this.restartRun();
      return;
    }
    if (this.showDebugSkinControls) {
      if (hitRect(ptX, ptY, actions.matBtn)) {
        this.services?.haptic?.('light');
        this.cycleBoardMat();
        return;
      }
      if (hitRect(ptX, ptY, actions.styleBtn)) {
        this.services?.haptic?.('light');
        this.cycleBlockStyle();
        return;
      }
    }

    const slotIdx = hitTestTraySlot({ x: ptX, y: ptY }, this.layout);
    if (slotIdx < 0) return;
    if (!this.core.getTraySlot(slotIdx)) return;

    this.audioCtrl?.playPick(this.theme.blockStyle);
    this.juice.onPick();
    this.snapActive = false;
    this.services?.haptic?.('light');
    this.updateDragState(slotIdx, ptX, ptY);
  }

  private handleRevivePointerDown(ptX: number, ptY: number): void {
    const cardH = 400;
    const cardY = (this.designH - cardH) / 2 - 20;
    const btns = this.getReviveModalButtons(cardY);
    if (hitRect(ptX, ptY, btns.reviveBtn)) {
      this.revive();
      return;
    }
    if (hitRect(ptX, ptY, btns.abandonBtn)) {
      this.enterGameOver(true);
    }
  }

  private handleGameOverPointerDown(ptX: number, ptY: number): void {
    const cardH = 340;
    const cardY = (this.designH - cardH) / 2 - 20;
    const btns = this.getGameOverModalButtons(cardY);
    if (hitRect(ptX, ptY, btns.shareBtn)) {
      this.shareScore();
      return;
    }
    if (hitRect(ptX, ptY, btns.restartBtn)) {
      this.restartRun();
    }
  }

  private handlePointerMove(ptX: number, ptY: number): void {
    if (!this.activeDrag) return;
    this.updateDragState(this.activeDrag.trayIndex, ptX, ptY);
  }

  private handlePointerUp(): void {
    const drag = this.activeDrag;
    this.activeDrag = null;
    this.snapActive = false;
    this.juice.onDragEnd();
    if (!drag) return;
    const style = this.theme.blockStyle;
    if (!drag.preview || !drag.preview.valid) {
      const slot = this.core.getTraySlot(drag.trayIndex);
      const slotRect = this.layout.traySlotRects[drag.trayIndex];
      if (slot && slotRect) {
        this.cancelPieceId = slot.pieceId;
        this.cancelColorId = slot.colorId;
        this.cancelTrayIndex = drag.trayIndex;
        this.juice.onCancelReturn(
          drag.visualCenter.x,
          drag.visualCenter.y,
          slotRect.x + slotRect.width / 2,
          slotRect.y + slotRect.height / 2,
        );
      }
      this.audioCtrl?.playCancel(style);
      return;
    }

    const result = this.core.placePiece(
      drag.trayIndex,
      drag.preview.anchorRow,
      drag.preview.anchorCol,
    );
    if (!result.accepted) return;

    this.hasResumableRun = !result.isGameOver;
    this.juice.onPlace(result.placedCells, (row, col) => this.core.getCell(row, col) > 0);
    this.audioCtrl?.playPlace(style);

    if (result.clearedCells.length > 0) {
      const linesCleared = result.clearedRows.length + result.clearedCols.length;
      const color = resolvePieceColor(result.placedColorId, this.theme.palette);
      this.juice.onClear(
        result.clearedCells,
        color,
        linesCleared,
        result.scoreDelta,
        result.combo,
        this.layout.boardRect,
        this.layout.cellSize,
        this.juiceRng,
      );
      this.audioCtrl?.playClear(style, result.combo, linesCleared);
      if (result.allClear) {
        this.juice.onAllClear(this.layout.boardRect);
        this.audioCtrl?.playAllClear(style);
      }
    }
    if (result.brokeRecord) {
      this.juice.onNewRecord(this.designW, this.layout.hudRect.y, this.theme.palette, this.juiceRng);
      this.audioCtrl?.playNewRecord(style);
    }
    if (result.allClear || result.brokeRecord) {
      this.services?.haptic?.('medium');
    } else {
      this.services?.haptic?.(
        result.clearedCells.length > 0 ? style.clearHaptic : style.placeHaptic,
      );
    }
    if (result.trayRefilled) this.juice.onTrayDeal();

    this.updateProfileAfterMove(result.totalScore);
    this.persistSave();

    const run = this.core.getRunState();
    if (result.isGameOver) {
      if (run.revivesUsed < this.getMaxRevives(run.maxRevivesPerRun)) {
        this.screen = 'revive';
        this.reviveCountdown = REVIVE_COUNTDOWN_S;
        this.adPending = false;
        this.syncBannerVisibility();
      } else {
        this.enterGameOver(true);
      }
    }
  }

  private updateDragState(slotIdx: number, ptX: number, ptY: number): void {
    const slot = this.core.getTraySlot(slotIdx);
    if (!slot) {
      this.activeDrag = null;
      return;
    }
    const piece = getPieceById(slot.pieceId);
    const drag = pointerToBoardAnchor({ x: ptX, y: ptY }, piece, this.layout, DEFAULT_DRAG_OFFSET_CELLS);
    let preview: PlacementPreview = this.core.preview(slotIdx, drag.anchor.row, drag.anchor.col);
    let snapped: PlacementPreview | null = null;

    if (!preview.valid) {
      snapped = this.findNearestMagneticPreview(
        slotIdx,
        piece.rows,
        piece.cols,
        drag.visualCenter.x,
        drag.visualCenter.y,
        drag.anchor.row,
        drag.anchor.col,
      );
      if (snapped) preview = snapped;
    }
    if (preview.valid) {
      if (!this.snapActive || this.snapRow !== preview.anchorRow || this.snapCol !== preview.anchorCol) {
        this.snapActive = true;
        this.snapRow = preview.anchorRow;
        this.snapCol = preview.anchorCol;
        this.audioCtrl?.playSnap(this.theme.blockStyle);
      }
    } else {
      this.snapActive = false;
    }

    this.activeDrag = {
      trayIndex: slotIdx,
      visualCenter: drag.visualCenter,
      preview,
    };
  }

  private findNearestMagneticPreview(
    slotIdx: number,
    pieceRows: number,
    pieceCols: number,
    visualCenterX: number,
    visualCenterY: number,
    baseRow: number,
    baseCol: number,
  ): PlacementPreview | null {
    const cs = this.layout.cellSize;
    const radiusPx = cs * MAGNET_SNAP_RADIUS_CELLS;
    const maxDistSq = radiusPx * radiusPx;
    let best: PlacementPreview | null = null;
    let bestDistSq = maxDistSq;

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = baseRow + dr;
        const c = baseCol + dc;
        if (r < 0 || c < 0 || r + pieceRows > BOARD_SIZE || c + pieceCols > BOARD_SIZE) continue;
        const cand = this.core.preview(slotIdx, r, c);
        if (!cand.valid) continue;
        const candCx = this.layout.boardRect.x + (c + pieceCols / 2) * cs;
        const candCy = this.layout.boardRect.y + (r + pieceRows / 2) * cs;
        const dx = candCx - visualCenterX;
        const dy = candCy - visualCenterY;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = cand;
        }
      }
    }
    return best;
  }

  private drawPieceShadow(
    builder: RenderModelBuilder,
    pieceId: string,
    centerX: number,
    centerYDown: number,
    cellPx: number,
  ): void {
    const piece = getPieceById(pieceId);
    const totalW = piece.cols * cellPx;
    const totalH = piece.rows * cellPx;
    const originX = centerX - totalW / 2;
    const originY = centerYDown - totalH / 2 + DRAG_SHADOW_OFFSET_Y;
    const pad = Math.max(2, Math.floor(cellPx * 0.06));
    const size = Math.max(1, cellPx - pad * 2);
    const H = this.designH;
    const radius = Math.max(4, size * this.theme.blockStyle.radiusRatio);
    for (let i = 0; i < piece.cells.length; i++) {
      const cell = piece.cells[i]!;
      const x = originX + cell.col * cellPx + pad;
      const yDown = originY + cell.row * cellPx + pad;
      builder.rect(x, H - yDown - size, size, size, {
        fill: this.theme.mat.overlayBackdrop,
        alpha: DRAG_SHADOW_ALPHA,
        radius,
      });
    }
  }

  private drawPiece(
    builder: RenderModelBuilder,
    pieceId: string,
    colorId: number,
    centerX: number,
    centerYDown: number,
    cellPx: number,
    alpha: number,
    showHighlight: boolean,
    scaleX = 1,
    scaleY = 1,
  ): void {
    const piece = getPieceById(pieceId);
    const cellW = cellPx * scaleX;
    const cellH = cellPx * scaleY;
    const totalW = piece.cols * cellW;
    const totalH = piece.rows * cellH;
    const originX = centerX - totalW / 2;
    const originY = centerYDown - totalH / 2;
    const pad = Math.max(2, Math.floor(Math.min(cellW, cellH) * 0.06));
    const w = Math.max(1, cellW - pad * 2);
    const h = Math.max(1, cellH - pad * 2);
    const H = this.designH;

    for (let i = 0; i < piece.cells.length; i++) {
      const cell = piece.cells[i]!;
      const x = originX + cell.col * cellW + pad;
      const yDown = originY + cell.row * cellH + pad;
      drawStyledBlockCellRect(builder, x, H - yDown - h, w, h, colorId, this.theme, alpha, showHighlight);
    }
  }

  private startRun(): void {
    this.core.syncBestScore(this.profile.bestScore);
    const nextSeed = this.services
      ? `bb-${this.services.rng.int(1, 0x7fffffff)}`
      : 'block-blast-v1';
    if (!this.profile.tutorialCompleted) {
      this.core.startTutorialGame(nextSeed);
    } else {
      this.core.startNewGame(nextSeed);
    }
    this.juice.onTrayDeal();
    this.cancelTrayIndex = -1;
    this.cancelPieceId = null;
  }

  private syncScreenWithRunState(): void {
    if (this.screen === 'title') return;
    const run = this.core.getRunState();
    if (run.isGameOver) {
      if (run.revivesUsed < this.getMaxRevives(run.maxRevivesPerRun)) {
        if (this.screen !== 'revive') {
          this.screen = 'revive';
          this.reviveCountdown = REVIVE_COUNTDOWN_S;
          this.syncBannerVisibility();
        }
      } else if (this.screen !== 'gameover') {
        this.enterGameOver(false);
      }
      return;
    }
    if (this.screen !== 'playing') {
      this.screen = 'playing';
      this.syncBannerVisibility();
    }
  }

  private enterGameOver(countCompletion: boolean): void {
    this.screen = 'gameover';
    this.reviveCountdown = 0;
    this.adPending = false;
    this.activeDrag = null;
    if (countCompletion) {
      const run = this.core.getRunState();
      this.profile = {
        ...this.profile,
        bestScore: Math.max(this.profile.bestScore, run.bestScore, run.score),
        completedGames: this.profile.completedGames + 1,
      };
      this.persistProfile();
    }
    this.persistSave();
    this.syncBannerVisibility();
    if (countCompletion) {
      void this.adCoordinator?.maybeShowInterstitial(
        this.profile,
        this.services?.clock?.() ?? 0,
        (ts) => {
          this.profile = { ...this.profile, lastInterstitialAtMs: ts };
          this.persistProfile();
        },
      );
    }
  }

  private updateProfileAfterMove(totalScore: number): void {
    let next = this.profile;
    let changed = false;
    if (totalScore > next.bestScore) {
      next = { ...next, bestScore: totalScore };
      changed = true;
      this.services?.capabilities?.social?.setPassiveShare?.({
        title: `我在《巧拼方块消除》挑战了 ${totalScore} 分，来挑战我吧！`,
      });
    }
    if (!next.tutorialCompleted) {
      const run = this.core.getRunState();
      if (!run.isTutorialRun || run.tutorialStep >= TUTORIAL_GUIDE_STEPS.length) {
        next = { ...next, tutorialCompleted: true };
        changed = true;
      }
    }
    if (changed) {
      this.profile = next;
      this.persistProfile();
    }
  }

  private toggleMute(): void {
    this.profile = { ...this.profile, muted: !this.profile.muted };
    this.persistProfile();
    this.services?.audio.setMuted(this.profile.muted);
    this.services?.haptic?.('light');
  }

  private showTip(): void {
    this.tipText = TIP_TEXT;
    this.tipTimer = TIP_DURATION_S;
  }

  private shareScore(): void {
    const run = this.core.getRunState();
    const opts = { title: `我在《巧拼方块消除》拿了 ${run.score} 分，来挑战我吧！` };
    if (this.services?.share) {
      this.services.share(opts);
      return;
    }
    this.services?.capabilities?.social?.share?.(opts);
  }

  private loadPersistedSave(): GameSaveState | null {
    const storage = this.services?.storage;
    if (!storage) return null;
    const raw = storage.get(RUN_STORAGE_KEY) ?? storage.get(LEGACY_RUN_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as GameSaveState;
    } catch {
      return null;
    }
  }

  private persistSave(): void {
    if (!this.services) return;
    try {
      this.services.storage.set(RUN_STORAGE_KEY, JSON.stringify(this.core.exportSave()));
    } catch {
      // 忽略存储配额错误
    }
  }

  private persistProfile(): void {
    if (!this.services) return;
    try {
      saveProfile(this.services.storage, this.profile);
    } catch {
      // 忽略存储配额错误
    }
  }

  private loadPersistedSkin(): void {
    const raw = this.services?.storage.get(SKIN_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<SkinSelection>;
      this.theme = resolveSkinTheme(parsed.matId, parsed.blockStyleId);
    } catch {
      // 忽略异常皮肤存档
    }
  }

  private persistSkin(): void {
    if (!this.services) return;
    try {
      this.services.storage.set(SKIN_KEY, JSON.stringify(this.skinSelection));
    } catch {
      // 忽略存储配额错误
    }
  }
}

export function createBlockBlastGame(options: BlockBlastGameOptions = {}): BlockBlastGame {
  return new BlockBlastGame(options);
}

import type { Game, GameServices, RenderModelBuilder } from '@wxgame/framework';
import {
  DEFAULT_DRAG_OFFSET_CELLS,
  DESIGN_H,
  DESIGN_W,
} from '../config/tuning.js';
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
import { BOARD_SIZE } from '../core/types.js';
import type {
  GameSaveState,
  GridCoord,
  PlacementPreview,
} from '../core/types.js';
import { hitTestTraySlot, pointerToBoardAnchor } from '../view/InputHandler.js';
import { computeLayout } from '../view/Layout.js';
import type { LayoutMetrics, Rect } from '../view/Layout.js';
import { resolvePieceColor } from '../view/palette.js';
import { buildRenderModel } from '../view/Renderer.js';
import type { ActiveDragState } from '../view/Renderer.js';
import { drawMatCorners, drawStyledBlockCell } from '../view/SkinPainter.js';

const SAVE_KEY = 'block-blast:save:v1';
const SKIN_KEY = 'block-blast:skin:v1';
const REVIVE_COUNTDOWN_SEC = 5;

export type BlockBlastScreen = 'title' | 'playing';
export type RewardedAdPlacement = 'refresh_tray' | 'revive_clear_3x3';

interface PopAnim {
  readonly cells: readonly GridCoord[];
  elapsed: number;
  readonly duration: number;
}

interface ClearFlash {
  readonly cells: readonly GridCoord[];
  readonly color: string;
  elapsed: number;
  readonly duration: number;
}

export interface BlockBlastGameOptions {
  readonly seed?: string | number;
  readonly fresh?: boolean;
  readonly startInPlaying?: boolean;
  readonly matId?: BoardMatId;
  readonly blockStyleId?: BlockStyleId;
  /** Week 3 激励视频回调钩子：返回 true 表示激励发放成功；未传入时直接生效。 */
  readonly onRequestRewardedAd?: (placement: RewardedAdPlacement, onGranted: () => void) => void;
}

function hitRect(px: number, py: number, rect: Rect): boolean {
  return px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
}

/**
 * 引擎无关的《巧拼方块消除》`Game` 实现（`@wxgame/framework`）。
 *
 * 接入「桌垫 × 方块材质」双维高定换肤、极简中文首页、不可放置块置灰提示与 5 秒复活倒计时；
 * 零 `cc`、零 DOM、零 `wx`、零 `Math.random()`、零硬编码 `#rrggbb`。
 */
export class BlockBlastGame implements Game {
  readonly id = 'block-blast';

  private readonly core: GameCore;
  private readonly fresh: boolean;
  private readonly onRequestRewardedAd?: (placement: RewardedAdPlacement, onGranted: () => void) => void;
  private services: GameServices | null = null;
  private designW = DESIGN_W;
  private designH = DESIGN_H;
  private layout: LayoutMetrics = computeLayout(DESIGN_W, DESIGN_H);

  private screen: BlockBlastScreen;
  private hasResumableRun = false;
  private theme: ResolvedSkinTheme;
  private activeDrag: ActiveDragState | null = null;
  private popAnim: PopAnim | null = null;
  private clearFlash: ClearFlash | null = null;
  private reviveCountdown = 0;
  private elapsedSec = 0;

  // 复用坐标点，避免热路径分配
  private readonly designPt = { x: 0, y: 0 };

  constructor(options: BlockBlastGameOptions = {}) {
    this.core = new GameCore({ seed: options.seed ?? 'block-blast-v1' });
    this.fresh = options.fresh === true;
    this.screen = options.startInPlaying === true ? 'playing' : 'title';
    this.onRequestRewardedAd = options.onRequestRewardedAd;
    this.theme = resolveSkinTheme(
      options.matId ?? DEFAULT_SKIN_SELECTION.matId,
      options.blockStyleId ?? DEFAULT_SKIN_SELECTION.blockStyleId,
    );
  }

  init(services: GameServices): void {
    this.services = services;
    this.syncLayout();
    this.loadPersistedSkin();

    if (!this.fresh) {
      const saved = this.loadPersistedSave();
      if (saved) {
        try {
          this.core.loadSave(saved);
          this.hasResumableRun = !saved.isGameOver && saved.score > 0;
          if (saved.isGameOver && saved.revivesUsed < saved.maxRevivesPerRun) {
            this.reviveCountdown = REVIVE_COUNTDOWN_SEC;
          }
          return;
        } catch {
          // 忽略损坏存档，回落新局
        }
      }
    }
    this.core.startNewGame();
    this.hasResumableRun = false;
    this.persistSave();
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
    const state = this.core.exportSave();
    if (state.isGameOver) {
      this.restartRun();
    }
    this.screen = 'playing';
  }

  restartRun(): void {
    this.activeDrag = null;
    this.popAnim = null;
    this.clearFlash = null;
    this.reviveCountdown = 0;
    const nextSeed = this.services ? `bb-${this.services.rng.int(1, 0x7fffffff)}` : 'block-blast-v1';
    this.core.startNewGame(nextSeed);
    this.hasResumableRun = false;
    this.screen = 'playing';
    this.persistSave();
  }

  refreshTray(): void {
    const execute = (): void => {
      this.activeDrag = null;
      this.core.applyPowerUp('refresh_tray');
      this.services?.haptic?.(this.theme.blockStyle.placeHaptic);
      this.persistSave();
    };
    if (this.onRequestRewardedAd) {
      this.onRequestRewardedAd('refresh_tray', execute);
    } else {
      execute();
    }
  }

  revive(): boolean {
    const state = this.core.exportSave();
    if (!state.isGameOver || state.revivesUsed >= state.maxRevivesPerRun) return false;
    let applied = false;
    const execute = (): void => {
      const res = this.core.applyPowerUp('revive_clear_3x3');
      if (!res.applied) return;
      applied = true;
      this.activeDrag = null;
      this.reviveCountdown = 0;
      this.clearFlash = {
        cells: res.clearedCells,
        color: this.theme.mat.clearHighlight,
        elapsed: 0,
        duration: 0.22,
      };
      this.services?.haptic?.(this.theme.blockStyle.clearHaptic);
      this.persistSave();
    };
    if (this.onRequestRewardedAd) {
      this.onRequestRewardedAd('revive_clear_3x3', execute);
      return true;
    }
    execute();
    return applied;
  }

  update(dt: number): void {
    this.elapsedSec += dt;
    this.syncLayout();

    if (this.popAnim) {
      this.popAnim.elapsed += dt;
      if (this.popAnim.elapsed >= this.popAnim.duration) {
        this.popAnim = null;
      }
    }

    if (this.clearFlash) {
      this.clearFlash.elapsed += dt;
      if (this.clearFlash.elapsed >= this.clearFlash.duration) {
        this.clearFlash = null;
      }
    }

    if (this.screen === 'playing' && this.reviveCountdown > 0) {
      this.reviveCountdown = Math.max(0, this.reviveCountdown - dt);
    }

    if (!this.services) return;
    const snap = this.services.input.snapshot;
    if (!snap.justDown && !snap.isDown && !snap.justUp) return;

    this.services.viewport.screenToDesign(this.designPt, snap.x, snap.y);
    const ptX = this.designPt.x;
    const ptY = this.designH - this.designPt.y;

    if (this.screen === 'title') {
      if (snap.justDown) this.handleTitlePointerDown(ptX, ptY);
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
    drawMatCorners(builder, mat, this.designW, this.designH);

    if (this.screen === 'title') {
      this.renderTitleScreen(builder);
      return;
    }
    this.renderPlayingScreen(builder);
  }

  // ─────────────────────────────────────────────────────────────── Title Screen

  private getTitleButtons(): { playBtn: Rect; matBtn: Rect; styleBtn: Rect } {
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
    };
  }

  private handleTitlePointerDown(ptX: number, ptY: number): void {
    const btns = this.getTitleButtons();
    if (hitRect(ptX, ptY, btns.playBtn)) {
      this.services?.haptic?.(this.theme.blockStyle.placeHaptic);
      this.enterPlay();
      return;
    }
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
    const state = this.core.exportSave();
    const mat = this.theme.mat;
    const H = this.designH;
    const cx = this.designW / 2;
    const yUp = (yDown: number, h: number): number => H - yDown - h;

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

    builder.text(cx, H - (titleY + 70), `历史最高分  ${state.bestScore}`, {
      fill: mat.textMuted,
      font: '600 24px sans-serif',
      align: 'center',
      baseline: 'top',
    });

    // 主按钮 + 双维高定快捷切换胶囊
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
    const state = this.core.exportSave();
    const vm = buildRenderModel(state, this.layout, this.activeDrag, this.theme.palette);
    const mat = this.theme.mat;
    const cs = this.layout.cellSize;
    const H = this.designH;
    const yUp = (yDown: number, h: number): number => H - yDown - h;

    // ── 正式中文 HUD（无英文调试状态字）
    const hud = this.layout.hudRect;
    builder.text(hud.x, H - (hud.y + 8), `最高分 ${state.bestScore}`, {
      fill: mat.textMuted,
      font: '600 22px sans-serif',
      align: 'left',
      baseline: 'top',
    });

    builder.text(hud.x, H - (hud.y + 42), `${state.score}`, {
      fill: mat.textPrimary,
      font: 'bold 50px sans-serif',
      align: 'left',
      baseline: 'top',
    });

    if (state.combo > 1) {
      builder.text(hud.x + 188, H - (hud.y + 56), `连消 ×${state.combo}`, {
        fill: mat.clearHighlight,
        font: 'bold 26px sans-serif',
        align: 'left',
        baseline: 'top',
      });
    }

    // ── 右上功能胶囊（换肤 / 换一换 / 主页）
    const actions = this.getActionButtons();
    this.drawHudPill(builder, actions.matBtn, `垫·${mat.label.slice(0, 2)}`);
    this.drawHudPill(builder, actions.styleBtn, `块·${this.theme.blockStyle.label.slice(0, 2)}`);
    this.drawHudPill(builder, actions.refreshBtn, '换一换');

    // ── 8×8 棋盘外框
    const framePad = 12;
    const frameX = this.layout.boardRect.x - framePad;
    const frameY = this.layout.boardRect.y - framePad;
    const frameW = this.layout.boardRect.width + framePad * 2;
    const frameH = this.layout.boardRect.height + framePad * 2;
    builder.rect(frameX, yUp(frameY, frameH), frameW, frameH, {
      fill: mat.boardFrame,
      stroke: mat.boardFrameBorder,
      lineWidth: 2,
      radius: 18,
    });

    // 非均匀挤压/回弹缩放（读取当前材质物理档案）
    let scaleX = 1;
    let scaleY = 1;
    if (this.popAnim) {
      const t = Math.min(1, this.popAnim.elapsed / this.popAnim.duration);
      const imp = this.theme.blockStyle.impact;
      if (t < 0.45) {
        const k = t / 0.45;
        scaleX = 1 + (imp.squashX - 1) * k;
        scaleY = 1 + (imp.squashY - 1) * k;
      } else {
        const k = (t - 0.45) / 0.55;
        const ease = Math.sin(k * Math.PI);
        scaleX = 1 + (imp.reboundX - 1) * ease;
        scaleY = 1 + (imp.reboundY - 1) * ease;
      }
    }

    const breathe = 0.55 + 0.45 * Math.sin(this.elapsedSec * 7.5);
    const draggedSlot = this.activeDrag ? state.tray[this.activeDrag.trayIndex] : null;
    const draggedColor = draggedSlot
      ? resolvePieceColor(draggedSlot.colorId, this.theme.palette)
      : mat.accent;

    // ── 8×8 网格与 4 层高定方块
    const cellPad = 3;
    const baseCellSize = cs - cellPad * 2;
    for (let i = 0; i < vm.cells.length; i++) {
      const cell = vm.cells[i]!;
      const baseX = this.layout.boardRect.x + cell.col * cs;
      const baseY = this.layout.boardRect.y + cell.row * cs;
      const colorId = state.board[cell.row]![cell.col]!;

      if (cell.isPreviewGhost) {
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
        const isPopping = this.isCellPopping(cell.row, cell.col);
        const drawW = baseCellSize * (isPopping ? scaleX : 1);
        const drawH = baseCellSize * (isPopping ? scaleY : 1);
        const drawSize = Math.min(drawW, drawH);
        const x = baseX + (cs - drawSize) / 2;
        const y = baseY + (cs - drawSize) / 2;
        drawStyledBlockCell(builder, x, yUp(y, drawSize), drawSize, colorId, this.theme, 1, true);
      } else {
        builder.rect(baseX + cellPad, yUp(baseY + cellPad, baseCellSize), baseCellSize, baseCellSize, {
          fill: mat.cellEmpty,
          stroke: mat.cellGridLine,
          lineWidth: 1,
          radius: 10,
        });
      }

      if (cell.isClearHighlight) {
        builder.rect(baseX + cellPad, yUp(baseY + cellPad, baseCellSize), baseCellSize, baseCellSize, {
          fill: mat.clearHighlight,
          stroke: this.theme.blockStyle.topHighlightColor,
          lineWidth: 2.5,
          alpha: 0.28 + 0.36 * breathe,
          radius: 10,
        });
      }
    }

    // ── 满行消除瞬间亮闪
    if (this.clearFlash) {
      const t = Math.min(1, this.clearFlash.elapsed / this.clearFlash.duration);
      const alpha = (1 - t) * 0.85;
      for (let i = 0; i < this.clearFlash.cells.length; i++) {
        const c = this.clearFlash.cells[i]!;
        const x = this.layout.boardRect.x + c.col * cs + cellPad;
        const y = this.layout.boardRect.y + c.row * cs + cellPad;
        builder.rect(x, yUp(y, baseCellSize), baseCellSize, baseCellSize, {
          fill: this.clearFlash.color,
          alpha,
          radius: 10,
        });
      }
    }

    // ── 底部 3 槽托盘（不可放置块自动半透明变暗 + 收起高光）
    for (let i = 0; i < vm.tray.length; i++) {
      const item = vm.tray[i]!;
      const slotRect = this.layout.traySlotRects[item.index]!;
      builder.rect(slotRect.x, yUp(slotRect.y, slotRect.height), slotRect.width, slotRect.height, {
        fill: mat.trayBackground,
        stroke: mat.trayBorder,
        lineWidth: 2,
        radius: 16,
      });

      if (item.slot && !item.hiddenByDrag) {
        const placeable = this.isTraySlotPlaceable(item.index);
        const maxDim = Math.max(item.rows, item.cols, 3);
        const miniCell = Math.min(
          34,
          Math.floor((Math.min(slotRect.width, slotRect.height) - 28) / maxDim),
        );
        this.drawPiece(
          builder,
          item.slot.pieceId,
          item.slot.colorId,
          slotRect.x + slotRect.width / 2,
          slotRect.y + slotRect.height / 2,
          miniCell,
          placeable ? 1 : 0.36,
          placeable,
        );
      }
    }

    // 底部纯净留白安全区（≥44px，供微信 Banner 挂载，不渲染测试占位条）

    // ── 正在拖拽的高定方块
    if (this.activeDrag) {
      const slot = state.tray[this.activeDrag.trayIndex];
      if (slot) {
        this.drawPiece(
          builder,
          slot.pieceId,
          slot.colorId,
          this.activeDrag.visualCenter.x,
          this.activeDrag.visualCenter.y,
          cs,
          0.94,
          true,
        );
      }
    }

    // ── 死局：5 秒复活倒计时 / 结算磨砂卡片
    if (state.isGameOver) {
      this.renderGameOverModal(builder, state);
    }
  }

  private renderGameOverModal(builder: RenderModelBuilder, state: GameSaveState): void {
    const mat = this.theme.mat;
    const H = this.designH;
    const yUp = (yDown: number, h: number): number => H - yDown - h;
    const canRevive = state.revivesUsed < state.maxRevivesPerRun && this.reviveCountdown > 0;

    builder.rect(0, 0, this.designW, this.designH, {
      fill: mat.overlayBackdrop,
      alpha: 0.72,
    });

    const cardW = 540;
    const cardH = canRevive ? 380 : 310;
    const cardX = (this.designW - cardW) / 2;
    const cardY = (this.designH - cardH) / 2 - 20;
    builder.rect(cardX, yUp(cardY, cardH), cardW, cardH, {
      fill: mat.modalCardFill,
      stroke: mat.boardFrameBorder,
      lineWidth: 2,
      radius: 24,
    });

    const cx = this.designW / 2;
    builder.text(cx, H - (cardY + 52), canRevive ? '差一点就破纪录！' : '本局结束', {
      fill: mat.textPrimary,
      font: 'bold 38px sans-serif',
      align: 'center',
      baseline: 'middle',
    });

    builder.text(cx, H - (cardY + 104), `得分 ${state.score}   ·   最高分 ${state.bestScore}`, {
      fill: mat.textMuted,
      font: '600 24px sans-serif',
      align: 'center',
      baseline: 'middle',
    });

    if (canRevive) {
      const barW = 380;
      const barH = 12;
      const barX = cx - barW / 2;
      const barY = cardY + 148;
      const ratio = Math.max(0, Math.min(1, this.reviveCountdown / REVIVE_COUNTDOWN_SEC));
      builder.rect(barX, yUp(barY, barH), barW, barH, {
        fill: mat.cellEmpty,
        radius: 6,
      });
      builder.rect(barX, yUp(barY, barH), Math.max(12, barW * ratio), barH, {
        fill: mat.clearHighlight,
        radius: 6,
      });
      builder.text(cx, H - (barY + 34), `复活倒计时 ${Math.ceil(this.reviveCountdown)} 秒`, {
        fill: mat.clearHighlight,
        font: 'bold 22px sans-serif',
        align: 'center',
        baseline: 'middle',
      });
    }

    const modal = this.getModalButtons(canRevive, cardY, cardH);
    if (canRevive) {
      builder.rect(modal.reviveBtn.x, yUp(modal.reviveBtn.y, modal.reviveBtn.height), modal.reviveBtn.width, modal.reviveBtn.height, {
        fill: mat.buttonPrimaryFill,
        radius: 16,
      });
      builder.text(
        modal.reviveBtn.x + modal.reviveBtn.width / 2,
        H - (modal.reviveBtn.y + modal.reviveBtn.height / 2),
        `清空 3×3 复活 (${state.maxRevivesPerRun - state.revivesUsed})`,
        {
          fill: mat.buttonPrimaryText,
          font: 'bold 26px sans-serif',
          align: 'center',
          baseline: 'middle',
        },
      );
    }

    builder.rect(modal.restartBtn.x, yUp(modal.restartBtn.y, modal.restartBtn.height), modal.restartBtn.width, modal.restartBtn.height, {
      fill: canRevive ? mat.buttonSecondaryFill : mat.buttonPrimaryFill,
      stroke: canRevive ? mat.buttonSecondaryBorder : mat.buttonPrimaryFill,
      lineWidth: 2,
      radius: 16,
    });
    builder.text(
      modal.restartBtn.x + modal.restartBtn.width / 2,
      H - (modal.restartBtn.y + modal.restartBtn.height / 2),
      '重新开始',
      {
        fill: canRevive ? mat.textPrimary : mat.buttonPrimaryText,
        font: 'bold 24px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );
  }

  // ─────────────────────────────────────────────────────────────── internals

  private drawHudPill(builder: RenderModelBuilder, rect: Rect, label: string): void {
    const mat = this.theme.mat;
    const H = this.designH;
    builder.rect(rect.x, H - rect.y - rect.height, rect.width, rect.height, {
      fill: mat.buttonSecondaryFill,
      stroke: mat.buttonSecondaryBorder,
      lineWidth: 1.5,
      radius: 12,
    });
    builder.text(rect.x + rect.width / 2, H - (rect.y + rect.height / 2), label, {
      fill: mat.textPrimary,
      font: '600 18px sans-serif',
      align: 'center',
      baseline: 'middle',
    });
  }

  private syncLayout(): void {
    if (!this.services) return;
    const w = this.services.viewport.designWidth;
    const h = this.services.viewport.designHeight;
    if (w !== this.designW || h !== this.designH) {
      this.designW = w;
      this.designH = h;
      this.layout = computeLayout(w, h);
    }
  }

  private getActionButtons(): { matBtn: Rect; styleBtn: Rect; refreshBtn: Rect } {
    const btnH = 40;
    const gap = 8;
    const right = this.layout.hudRect.x + this.layout.hudRect.width;
    const topY = this.layout.hudRect.y + 6;
    const botY = this.layout.hudRect.y + 56;
    const w = 104;
    return {
      matBtn: { x: right - w * 2 - gap, y: topY, width: w, height: btnH },
      styleBtn: { x: right - w, y: topY, width: w, height: btnH },
      refreshBtn: { x: right - (w * 2 + gap), y: botY, width: w * 2 + gap, height: btnH },
    };
  }

  private getModalButtons(
    canRevive: boolean,
    cardY?: number,
    cardH?: number,
  ): { reviveBtn: Rect; restartBtn: Rect } {
    const h = cardH ?? (canRevive ? 380 : 310);
    const y = cardY ?? (this.designH - h) / 2 - 20;
    const cx = this.designW / 2;
    const btnW = 360;
    if (canRevive) {
      return {
        reviveBtn: { x: cx - btnW / 2, y: y + 210, width: btnW, height: 64 },
        restartBtn: { x: cx - btnW / 2, y: y + 290, width: btnW, height: 54 },
      };
    }
    return {
      reviveBtn: { x: -999, y: -999, width: 0, height: 0 },
      restartBtn: { x: cx - btnW / 2, y: y + 188, width: btnW, height: 64 },
    };
  }

  private handlePointerDown(ptX: number, ptY: number): void {
    const state = this.core.exportSave();

    if (state.isGameOver) {
      const canRevive = state.revivesUsed < state.maxRevivesPerRun && this.reviveCountdown > 0;
      const modal = this.getModalButtons(canRevive);
      if (canRevive && hitRect(ptX, ptY, modal.reviveBtn)) {
        this.revive();
        return;
      }
      if (hitRect(ptX, ptY, modal.restartBtn)) {
        this.restartRun();
        return;
      }
      return;
    }

    const actions = this.getActionButtons();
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
    if (hitRect(ptX, ptY, actions.refreshBtn)) {
      this.refreshTray();
      return;
    }

    const slotIdx = hitTestTraySlot({ x: ptX, y: ptY }, this.layout);
    if (slotIdx < 0) return;
    if (!state.tray[slotIdx]) return;

    this.updateDragState(slotIdx, ptX, ptY);
  }

  private handlePointerMove(ptX: number, ptY: number): void {
    if (!this.activeDrag) return;
    this.updateDragState(this.activeDrag.trayIndex, ptX, ptY);
  }

  private handlePointerUp(): void {
    const drag = this.activeDrag;
    this.activeDrag = null;
    if (!drag || !drag.preview || !drag.preview.valid) return;

    const result = this.core.placePiece(
      drag.trayIndex,
      drag.preview.anchorRow,
      drag.preview.anchorCol,
    );
    if (!result.accepted) return;

    this.hasResumableRun = !result.isGameOver;
    this.popAnim = {
      cells: result.placedCells,
      elapsed: 0,
      duration: 0.18,
    };

    if (result.clearedCells.length > 0) {
      const color = resolvePieceColor(result.placedColorId, this.theme.palette);
      this.clearFlash = {
        cells: result.clearedCells,
        color,
        elapsed: 0,
        duration: 0.22,
      };
      this.services?.haptic?.(this.theme.blockStyle.clearHaptic);
    } else {
      this.services?.haptic?.(this.theme.blockStyle.placeHaptic);
    }

    if (result.isGameOver) {
      const save = this.core.exportSave();
      this.reviveCountdown = save.revivesUsed < save.maxRevivesPerRun ? REVIVE_COUNTDOWN_SEC : 0;
    }

    this.persistSave();
  }

  private isTraySlotPlaceable(slotIdx: number): boolean {
    const state = this.core.exportSave();
    const slot = state.tray[slotIdx];
    if (!slot) return false;
    const piece = getPieceById(slot.pieceId);
    for (let r = 0; r <= BOARD_SIZE - piece.rows; r++) {
      for (let c = 0; c <= BOARD_SIZE - piece.cols; c++) {
        if (this.core.preview(slotIdx, r, c).valid) return true;
      }
    }
    return false;
  }

  private updateDragState(slotIdx: number, ptX: number, ptY: number): void {
    const state = this.core.exportSave();
    const slot = state.tray[slotIdx];
    if (!slot) {
      this.activeDrag = null;
      return;
    }
    const piece = getPieceById(slot.pieceId);
    const drag = pointerToBoardAnchor({ x: ptX, y: ptY }, piece, this.layout, DEFAULT_DRAG_OFFSET_CELLS);
    let preview: PlacementPreview = this.core.preview(slotIdx, drag.anchor.row, drag.anchor.col);

    if (!preview.valid) {
      const snapped = this.findNearestMagneticPreview(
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
    const maxDistSq = cs * 0.72 * (cs * 0.72);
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

  private isCellPopping(row: number, col: number): boolean {
    if (!this.popAnim) return false;
    for (let i = 0; i < this.popAnim.cells.length; i++) {
      const c = this.popAnim.cells[i]!;
      if (c.row === row && c.col === col) return true;
    }
    return false;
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
  ): void {
    const piece = getPieceById(pieceId);
    const totalW = piece.cols * cellPx;
    const totalH = piece.rows * cellPx;
    const originX = centerX - totalW / 2;
    const originY = centerYDown - totalH / 2;
    const pad = Math.max(2, Math.floor(cellPx * 0.06));
    const size = cellPx - pad * 2;
    const H = this.designH;

    for (let i = 0; i < piece.cells.length; i++) {
      const cell = piece.cells[i]!;
      const x = originX + cell.col * cellPx + pad;
      const yDown = originY + cell.row * cellPx + pad;
      drawStyledBlockCell(builder, x, H - yDown - size, size, colorId, this.theme, alpha, showHighlight);
    }
  }

  private loadPersistedSave(): GameSaveState | null {
    const raw = this.services?.storage.get(SAVE_KEY);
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
      this.services.storage.set(SAVE_KEY, JSON.stringify(this.core.exportSave()));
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

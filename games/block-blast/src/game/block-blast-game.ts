import type { Game, GameServices, RenderModelBuilder } from '@wxgame/framework';
import {
  DEFAULT_DRAG_OFFSET_CELLS,
  DESIGN_H,
  DESIGN_W,
} from '../config/tuning.js';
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
import { GREYBOX_PALETTE, resolvePieceColor } from '../view/palette.js';
import type { BlockBlastPalette } from '../view/palette.js';
import { buildRenderModel } from '../view/Renderer.js';
import type { ActiveDragState } from '../view/Renderer.js';

const SAVE_KEY = 'block-blast:save:v1';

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

interface ClearParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface BlockBlastGameOptions {
  readonly seed?: string | number;
  readonly fresh?: boolean;
  readonly palette?: BlockBlastPalette;
}

function hitRect(px: number, py: number, rect: Rect): boolean {
  return px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
}

/**
 * Engine-agnostic Block Blast `Game` implementation for `@wxgame/framework`.
 *
 * Shared verbatim by `dev/harness` (Canvas2D) and Cocos Creator `Bootstrap`
 * (WeChat Mini Game / web-mobile). Zero `cc`, zero DOM, zero `wx`, zero `Math.random()`.
 */
export class BlockBlastGame implements Game {
  readonly id = 'block-blast';

  private readonly core: GameCore;
  private readonly palette: BlockBlastPalette;
  private readonly fresh: boolean;
  private services: GameServices | null = null;
  private designW = DESIGN_W;
  private designH = DESIGN_H;
  private layout: LayoutMetrics = computeLayout(DESIGN_W, DESIGN_H);

  private activeDrag: ActiveDragState | null = null;
  private popAnim: PopAnim | null = null;
  private clearFlash: ClearFlash | null = null;
  private readonly particles: ClearParticle[] = [];
  private elapsedSec = 0;

  // Reusable scratch point for screenToDesign (zero hot-path allocation).
  private readonly designPt = { x: 0, y: 0 };

  constructor(options: BlockBlastGameOptions = {}) {
    this.core = new GameCore({ seed: options.seed ?? 'block-blast-v1' });
    this.palette = options.palette ?? GREYBOX_PALETTE;
    this.fresh = options.fresh === true;
  }

  init(services: GameServices): void {
    this.services = services;
    this.syncLayout();

    if (!this.fresh) {
      const saved = this.loadPersistedSave();
      if (saved) {
        try {
          this.core.loadSave(saved);
          return;
        } catch {
          // Corrupt or outdated save -> fall through to new game.
        }
      }
    }
    this.core.startNewGame();
    this.persistSave();
  }

  get snapshot(): GameSaveState {
    return this.core.exportSave();
  }

  restartRun(): void {
    this.activeDrag = null;
    this.popAnim = null;
    this.clearFlash = null;
    this.particles.length = 0;
    const nextSeed = this.services ? `bb-${this.services.rng.int(1, 0x7fffffff)}` : 'block-blast-v1';
    this.core.startNewGame(nextSeed);
    this.persistSave();
  }

  refreshTray(): void {
    this.activeDrag = null;
    this.core.applyPowerUp('refresh_tray');
    this.services?.haptic?.('light');
    this.persistSave();
  }

  revive(): boolean {
    const res = this.core.applyPowerUp('revive_clear_3x3');
    if (!res.applied) return false;
    this.activeDrag = null;
    this.spawnClearParticles(res.clearedCells, this.palette.clearHighlight);
    this.services?.haptic?.('medium');
    this.persistSave();
    return true;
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

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
    }

    if (!this.services) return;
    const snap = this.services.input.snapshot;
    if (!snap.justDown && !snap.isDown && !snap.justUp) return;

    this.services.viewport.screenToDesign(this.designPt, snap.x, snap.y);
    // Convert framework Y-up design coords to Y-down layout coords.
    const ptX = this.designPt.x;
    const ptY = this.designH - this.designPt.y;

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
    const state = this.core.exportSave();
    const vm = buildRenderModel(state, this.layout, this.activeDrag, this.palette);
    const pal = vm.palette;
    const cs = this.layout.cellSize;
    const H = this.designH;
    const yUp = (yDown: number, h: number): number => H - yDown - h;

    builder.begin(pal.background);

    // ── HUD: Score, Best, Combo, Phase
    builder.text(
      this.layout.hudRect.x,
      H - (this.layout.hudRect.y + 4),
      `${state.score}`,
      {
        fill: pal.textPrimary,
        font: 'bold 46px sans-serif',
        align: 'left',
        baseline: 'top',
      },
    );

    builder.text(
      this.layout.hudRect.x,
      H - (this.layout.hudRect.y + 62),
      `BEST ${state.bestScore}  ·  R${state.round}  ·  ${state.pacingPhase.toUpperCase()}`,
      {
        fill: pal.textMuted,
        font: '600 22px monospace',
        align: 'left',
        baseline: 'top',
      },
    );

    if (state.combo > 1) {
      builder.text(
        this.layout.hudRect.x,
        H - (this.layout.hudRect.y + 94),
        `COMBO ×${state.combo}`,
        {
          fill: pal.clearHighlight,
          font: 'bold 26px sans-serif',
          align: 'left',
          baseline: 'top',
        },
      );
    }

    // ── HUD Power-up buttons
    const { refreshBtn, reviveBtn } = this.getActionButtons();
    builder.rect(refreshBtn.x, yUp(refreshBtn.y, refreshBtn.height), refreshBtn.width, refreshBtn.height, {
      fill: pal.trayBackground,
      stroke: pal.textMuted,
      lineWidth: 2,
      radius: 10,
    });
    builder.text(
      refreshBtn.x + refreshBtn.width / 2,
      H - (refreshBtn.y + refreshBtn.height / 2),
      '换一换',
      {
        fill: pal.textPrimary,
        font: '600 20px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    const canRevive = state.isGameOver && state.revivesUsed < state.maxRevivesPerRun;
    builder.rect(reviveBtn.x, yUp(reviveBtn.y, reviveBtn.height), reviveBtn.width, reviveBtn.height, {
      fill: canRevive ? resolvePieceColor(4, pal) : pal.trayBackground,
      stroke: canRevive ? pal.textPrimary : pal.cellGridLine,
      lineWidth: 2,
      radius: 10,
    });
    builder.text(
      reviveBtn.x + reviveBtn.width / 2,
      H - (reviveBtn.y + reviveBtn.height / 2),
      `复活 (${state.maxRevivesPerRun - state.revivesUsed})`,
      {
        fill: canRevive ? pal.background : pal.textMuted,
        font: '600 20px sans-serif',
        align: 'center',
        baseline: 'middle',
      },
    );

    // ── Board frame
    const framePad = 10;
    const frameX = this.layout.boardRect.x - framePad;
    const frameY = this.layout.boardRect.y - framePad;
    const frameW = this.layout.boardRect.width + framePad * 2;
    const frameH = this.layout.boardRect.height + framePad * 2;
    builder.rect(frameX, yUp(frameY, frameH), frameW, frameH, {
      fill: pal.boardFrame,
      radius: 16,
    });

    // Q-elastic pop scale (1.0 -> 1.15 -> 1.0)
    let popScale = 1;
    if (this.popAnim) {
      const t = Math.min(1, this.popAnim.elapsed / this.popAnim.duration);
      popScale = 1 + 0.15 * Math.sin(t * Math.PI);
    }

    const breathe = 0.55 + 0.45 * Math.sin(this.elapsedSec * 7.5);
    const draggedColor =
      this.activeDrag && state.tray[this.activeDrag.trayIndex]
        ? resolvePieceColor(state.tray[this.activeDrag.trayIndex]!.colorId, pal)
        : pal.previewShadow;

    // ── 8×8 Grid Cells
    const cellPad = 3;
    for (let i = 0; i < vm.cells.length; i++) {
      const cell = vm.cells[i]!;
      const baseX = this.layout.boardRect.x + cell.col * cs;
      const baseY = this.layout.boardRect.y + cell.row * cs;
      const isPopping = this.isCellPopping(cell.row, cell.col);
      const scale = isPopping ? popScale : 1;
      const drawSize = (cs - cellPad * 2) * scale;
      const x = baseX + (cs - drawSize) / 2;
      const y = baseY + (cs - drawSize) / 2;
      const yDraw = yUp(y, drawSize);

      if (cell.isPreviewGhost) {
        builder.rect(x, yDraw, drawSize, drawSize, { fill: pal.cellEmpty, radius: 10 });
        builder.rect(x, yDraw, drawSize, drawSize, { fill: draggedColor, alpha: 0.48, radius: 10 });
      } else {
        const occupied = state.board[cell.row]![cell.col]! > 0;
        builder.rect(x, yDraw, drawSize, drawSize, {
          fill: cell.fill,
          ...(occupied ? { stroke: pal.previewShadow, lineWidth: 1.5 } : {}),
          radius: 10,
        });
      }

      if (cell.isClearHighlight) {
        builder.rect(x, yDraw, drawSize, drawSize, {
          fill: pal.clearHighlight,
          stroke: pal.textPrimary,
          lineWidth: 2.5,
          alpha: 0.28 + 0.4 * breathe,
          radius: 10,
        });
      }
    }

    // ── Clear-line flash overlay
    if (this.clearFlash) {
      const t = Math.min(1, this.clearFlash.elapsed / this.clearFlash.duration);
      const alpha = (1 - t) * 0.88;
      const flashSize = cs - cellPad * 2;
      for (let i = 0; i < this.clearFlash.cells.length; i++) {
        const c = this.clearFlash.cells[i]!;
        const x = this.layout.boardRect.x + c.col * cs + cellPad;
        const y = this.layout.boardRect.y + c.row * cs + cellPad;
        builder.rect(x, yUp(y, flashSize), flashSize, flashSize, {
          fill: this.clearFlash.color,
          alpha,
          radius: 10,
        });
      }
    }

    // ── Burst particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i]!;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      builder.rect(p.x - p.size / 2, yUp(p.y - p.size / 2, p.size), p.size, p.size, {
        fill: p.color,
        alpha,
        radius: 2,
      });
    }

    // ── Bottom 3-slot tray
    for (let i = 0; i < vm.tray.length; i++) {
      const item = vm.tray[i]!;
      const slotRect = this.layout.traySlotRects[item.index]!;
      builder.rect(slotRect.x, yUp(slotRect.y, slotRect.height), slotRect.width, slotRect.height, {
        fill: pal.trayBackground,
        stroke: pal.cellGridLine,
        lineWidth: 2,
        radius: 14,
      });

      if (item.slot && !item.hiddenByDrag) {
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
          1,
        );
      }
    }

    // ── Banner safe-gap line & Banner placeholder
    const safeGapMidY = H - (this.layout.trayRect.y + this.layout.trayRect.height + this.layout.bannerSafeGap / 2);
    builder.line(
      this.layout.trayRect.x,
      safeGapMidY,
      this.layout.trayRect.x + this.layout.trayRect.width,
      safeGapMidY,
      pal.textMuted,
      1.5,
      0.35,
    );

    const br = this.layout.bannerRect;
    builder.rect(br.x, yUp(br.y, br.height), br.width, br.height, {
      fill: pal.bannerPlaceholder,
      stroke: pal.boardFrame,
      lineWidth: 2,
    });
    builder.text(
      br.x + br.width / 2,
      H - (br.y + br.height / 2),
      `Banner 广告位占位（安全间距 ${this.layout.bannerSafeGap}px ≥ 40px）`,
      {
        fill: pal.textMuted,
        font: '600 20px monospace',
        align: 'center',
        baseline: 'middle',
      },
    );

    // ── Dragged piece floating above finger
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
          0.92,
        );
      }
    }

    // ── Game Over overlay
    if (state.isGameOver) {
      builder.rect(frameX, yUp(frameY, frameH), frameW, frameH, {
        fill: pal.bannerPlaceholder,
        alpha: 0.82,
        radius: 16,
      });

      const cx = this.designW / 2;
      const cy = this.layout.boardRect.y + this.layout.boardRect.height / 2;
      builder.text(cx, H - (cy - 66), '无处可放', {
        fill: pal.textPrimary,
        font: 'bold 42px sans-serif',
        align: 'center',
        baseline: 'middle',
      });
      builder.text(cx, H - (cy - 22), `本局得分 ${state.score}  ·  最高 ${state.bestScore}`, {
        fill: pal.textMuted,
        font: '600 24px monospace',
        align: 'center',
        baseline: 'middle',
      });

      const modal = this.getModalButtons();
      builder.rect(modal.reviveBtn.x, yUp(modal.reviveBtn.y, modal.reviveBtn.height), modal.reviveBtn.width, modal.reviveBtn.height, {
        fill: canRevive ? resolvePieceColor(4, pal) : pal.trayBackground,
        radius: 12,
      });
      builder.text(
        modal.reviveBtn.x + modal.reviveBtn.width / 2,
        H - (modal.reviveBtn.y + modal.reviveBtn.height / 2),
        canRevive ? '激励复活 3×3' : '复活已用尽',
        {
          fill: canRevive ? pal.background : pal.textMuted,
          font: 'bold 22px sans-serif',
          align: 'center',
          baseline: 'middle',
        },
      );

      builder.rect(modal.restartBtn.x, yUp(modal.restartBtn.y, modal.restartBtn.height), modal.restartBtn.width, modal.restartBtn.height, {
        fill: resolvePieceColor(5, pal),
        radius: 12,
      });
      builder.text(
        modal.restartBtn.x + modal.restartBtn.width / 2,
        H - (modal.restartBtn.y + modal.restartBtn.height / 2),
        '重新开始',
        {
          fill: pal.background,
          font: 'bold 22px sans-serif',
          align: 'center',
          baseline: 'middle',
        },
      );
    }
  }

  // ─────────────────────────────────────────────────────────────── internals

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

  private getActionButtons(): { refreshBtn: Rect; reviveBtn: Rect } {
    const btnW = 148;
    const btnH = 44;
    const gap = 10;
    const y = this.layout.hudRect.y + this.layout.hudRect.height - btnH - 6;
    const reviveX = this.layout.hudRect.x + this.layout.hudRect.width - btnW;
    const refreshX = reviveX - gap - btnW;
    return {
      refreshBtn: { x: refreshX, y, width: btnW, height: btnH },
      reviveBtn: { x: reviveX, y, width: btnW, height: btnH },
    };
  }

  private getModalButtons(): { reviveBtn: Rect; restartBtn: Rect } {
    const cx = this.designW / 2;
    const cy = this.layout.boardRect.y + this.layout.boardRect.height / 2;
    return {
      reviveBtn: { x: cx - 180, y: cy + 16, width: 168, height: 58 },
      restartBtn: { x: cx + 12, y: cy + 16, width: 168, height: 58 },
    };
  }

  private handlePointerDown(ptX: number, ptY: number): void {
    const state = this.core.exportSave();

    if (state.isGameOver) {
      const modal = this.getModalButtons();
      if (hitRect(ptX, ptY, modal.reviveBtn)) {
        this.revive();
        return;
      }
      if (hitRect(ptX, ptY, modal.restartBtn)) {
        this.restartRun();
        return;
      }
    }

    const actions = this.getActionButtons();
    if (hitRect(ptX, ptY, actions.refreshBtn)) {
      this.refreshTray();
      return;
    }
    if (hitRect(ptX, ptY, actions.reviveBtn) && state.isGameOver) {
      this.revive();
      return;
    }

    const slotIdx = hitTestTraySlot({ x: ptX, y: ptY }, this.layout);
    if (slotIdx < 0) return;
    const slot = state.tray[slotIdx];
    if (!slot) return;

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

    this.popAnim = {
      cells: result.placedCells,
      elapsed: 0,
      duration: 0.18,
    };

    if (result.clearedCells.length > 0) {
      const color = resolvePieceColor(result.placedColorId, this.palette);
      this.clearFlash = {
        cells: result.clearedCells,
        color,
        elapsed: 0,
        duration: 0.22,
      };
      this.spawnClearParticles(result.clearedCells, color);
      this.services?.haptic?.('medium');
    } else {
      this.services?.haptic?.('light');
    }

    this.persistSave();
  }

  /**
   * Computes dragged piece center & snapped preview with 1-cell magnetic tolerance
   * so slight finger jitter on mobile screens still snaps smoothly to a legal slot.
   */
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
      const snapped = this.findNearestMagneticPreview(slotIdx, piece.rows, piece.cols, drag.visualCenter.x, drag.visualCenter.y, drag.anchor.row, drag.anchor.col);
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
    const maxDistSq = (cs * 0.72) * (cs * 0.72);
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
  ): void {
    const piece = getPieceById(pieceId);
    const totalW = piece.cols * cellPx;
    const totalH = piece.rows * cellPx;
    const originX = centerX - totalW / 2;
    const originY = centerYDown - totalH / 2;
    const color = resolvePieceColor(colorId, this.palette);
    const pad = Math.max(2, Math.floor(cellPx * 0.06));
    const size = cellPx - pad * 2;
    const radius = Math.max(4, size * 0.16);
    const H = this.designH;

    for (let i = 0; i < piece.cells.length; i++) {
      const cell = piece.cells[i]!;
      const x = originX + cell.col * cellPx + pad;
      const yDown = originY + cell.row * cellPx + pad;
      builder.rect(x, H - yDown - size, size, size, {
        fill: color,
        stroke: this.palette.previewShadow,
        lineWidth: 1.5,
        alpha,
        radius,
      });
    }
  }

  private spawnClearParticles(cells: readonly GridCoord[], color: string): void {
    const cs = this.layout.cellSize;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i]!;
      const cx = this.layout.boardRect.x + (cell.col + 0.5) * cs;
      const cy = this.layout.boardRect.y + (cell.row + 0.5) * cs;
      for (let k = 0; k < 4; k++) {
        const angle = ((i * 11 + k * 89) % 360) * (Math.PI / 180);
        const speed = 110 + ((i * 31 + k * 47) % 150);
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          size: 7 + (k % 4),
          color,
          life: 0,
          maxLife: 0.4 + (k % 3) * 0.08,
        });
      }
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
      // Ignore storage quota errors.
    }
  }
}

export function createBlockBlastGame(options: BlockBlastGameOptions = {}): BlockBlastGame {
  return new BlockBlastGame(options);
}

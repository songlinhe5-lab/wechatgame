/**
 * Block Blast 果冻 Duangduang 动效引擎（全定长预分配对象池，热路径零分配、零 Math.random）。
 *
 * 64 格面积守恒弹簧 + 邻格传导、3 槽错峰入场、取消弹回、拎起悬停、
 * 48 粒子 / 8 飘字 / 24 彩屑池、顿帧 / 微震 / 波纹 / 扫光 / 桌垫脉冲
 * （< MAT_PULSE_STOP_EPS 归零停帧，K-102）与 reducedMotion 门控。
 */

import type { Rng } from '@wxgame/framework';
import {
  CANCEL_RETURN_MS, CLEAR_FLASH_MS, HIT_STOP_MS, JELLY_NEIGHBOR_AMP, JELLY_NEIGHBOR_DELAY_MS,
  JELLY_PLACE_WOBBLE_AMP, JELLY_PLACE_WOBBLE_MS, MAT_PULSE_HALF_LIFE_S, MAX_ACTIVE_PARTICLES,
} from '../config/tuning.js';
import {
  ALL_CLEAR_WAVE_MS, CLEAR_SWELL_MS, CLEAR_SWELL_SCALE, CONFETTI_POOL_SIZE, HOVER_SCALE, HOVER_SCALE_MS,
  JELLY_NEIGHBOR_MS, JELLY_SPRING_DAMPING, JELLY_SPRING_OMEGA, MAT_PULSE_IMPULSE, MAT_PULSE_STOP_EPS,
  PARTICLE_GRAVITY, PARTICLE_LIFE_MS, PICKUP_WOBBLE_AMP, PICKUP_WOBBLE_MS, POPUP_LIFE_MS, POPUP_POOL_SIZE,
  POPUP_RISE_PX, RECORD_SWEEP_MS, SHAKE_AMP_PX, SHAKE_DURATION_MS, TRAY_DEAL_MS, TRAY_DEAL_STAGGER_MS,
  TRAY_DEAL_START_SCALE,
} from '../config/juice-tuning.js';
import { BOARD_SIZE, TRAY_SIZE } from '../core/types.js';
import type { GridCoord } from '../core/types.js';
import type { Rect } from '../view/Layout.js';
import type { BlockBlastPalette } from '../view/palette.js';

const MS = 0.001;
const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;
const NEIGHBOR_DR = [-1, 1, 0, 0] as const;
const NEIGHBOR_DC = [0, 0, -1, 1] as const;
const SPRING_IDLE = 0;
const SPRING_ACTIVE = 1;
const SPRING_DELAYED = 2;

export class JuiceSystem {
  private reduced = false;
  private readonly sKind = new Uint8Array(CELL_COUNT);
  private readonly sElapsed = new Float64Array(CELL_COUNT); private readonly sDelay = new Float64Array(CELL_COUNT);
  private readonly sAmp = new Float64Array(CELL_COUNT); private readonly sDur = new Float64Array(CELL_COUNT);
  private readonly fRemain = new Float64Array(CELL_COUNT);
  private flashColor = ''; private swellRemain = 0;
  private readonly tDelay = new Float64Array(TRAY_SIZE); private readonly tElapsed = new Float64Array(TRAY_SIZE);
  private readonly tActive = new Uint8Array(TRAY_SIZE);
  private readonly pX = new Float64Array(MAX_ACTIVE_PARTICLES); private readonly pY = new Float64Array(MAX_ACTIVE_PARTICLES);
  private readonly pVx = new Float64Array(MAX_ACTIVE_PARTICLES); private readonly pVy = new Float64Array(MAX_ACTIVE_PARTICLES);
  private readonly pLife = new Float64Array(MAX_ACTIVE_PARTICLES); private readonly pMaxLife = new Float64Array(MAX_ACTIVE_PARTICLES);
  private readonly pRad = new Float64Array(MAX_ACTIVE_PARTICLES); private readonly pColor: string[] = new Array(MAX_ACTIVE_PARTICLES).fill('');
  private pCursor = 0;
  private readonly popText: string[] = new Array(POPUP_POOL_SIZE).fill(''); private readonly popX = new Float64Array(POPUP_POOL_SIZE);
  private readonly popY = new Float64Array(POPUP_POOL_SIZE); private readonly popElapsed = new Float64Array(POPUP_POOL_SIZE);
  private readonly popLife = new Float64Array(POPUP_POOL_SIZE); private popCursor = 0;
  private readonly cX = new Float64Array(CONFETTI_POOL_SIZE); private readonly cY = new Float64Array(CONFETTI_POOL_SIZE);
  private readonly cVx = new Float64Array(CONFETTI_POOL_SIZE); private readonly cVy = new Float64Array(CONFETTI_POOL_SIZE);
  private readonly cLife = new Float64Array(CONFETTI_POOL_SIZE); private readonly cMaxLife = new Float64Array(CONFETTI_POOL_SIZE);
  private readonly cSize = new Float64Array(CONFETTI_POOL_SIZE); private readonly cColor: string[] = new Array(CONFETTI_POOL_SIZE).fill('');
  private cCursor = 0;
  private pickActive = false; private pickElapsed = 0;
  private cancelActive = false; private cancelElapsed = 0; private fromX = 0; private fromY = 0; private toX = 0; private toY = 0;
  private hitStopRemain = 0; private shakeRemain = 0; private shakePhase = 0;
  private waveRemain = 0; private sweepRemain = 0; private pulseEnergy = 0;

  constructor(private readonly rng: Rng) {}

  get matPulseEnergy(): number { return this.pulseEnergy; }
  get isReducedMotion(): boolean { return this.reduced; }
  get hitStopActive(): boolean { return this.hitStopRemain > 0; }
  get cancelReturnActive(): boolean { return this.cancelActive; }
  get shakeAmp(): number { return this.shakeRemain <= 0 ? 0 : SHAKE_AMP_PX * (this.shakeRemain / (SHAKE_DURATION_MS * MS)); }
  get cancelReturnX(): number { return this.fromX + (this.toX - this.fromX) * this.cancelEase(); }
  get cancelReturnY(): number { return this.fromY + (this.toY - this.fromY) * this.cancelEase(); }

  setReducedMotion(enabled: boolean): void {
    this.reduced = enabled;
    if (!enabled) return;
    this.sKind.fill(SPRING_IDLE); this.pLife.fill(0); this.cLife.fill(0);
    this.pulseEnergy = 0; this.hitStopRemain = 0; this.shakeRemain = 0;
  }

  reset(): void {
    this.sKind.fill(SPRING_IDLE); this.sElapsed.fill(0); this.sDelay.fill(0);
    this.fRemain.fill(0); this.flashColor = ''; this.swellRemain = 0;
    this.tActive.fill(0); this.tDelay.fill(0); this.tElapsed.fill(0);
    this.pLife.fill(0); this.pColor.fill(''); this.pCursor = 0;
    this.popLife.fill(0); this.popText.fill(''); this.popCursor = 0;
    this.cLife.fill(0); this.cColor.fill(''); this.cCursor = 0;
    this.pickActive = false; this.pickElapsed = 0; this.cancelActive = false; this.cancelElapsed = 0;
    this.hitStopRemain = 0; this.shakeRemain = 0; this.waveRemain = 0; this.sweepRemain = 0; this.pulseEnergy = 0;
  }

  onPick(): void { this.pickActive = true; this.pickElapsed = 0; }
  onDragEnd(): void { this.pickActive = false; this.pickElapsed = 0; }

  onCancelReturn(fromX: number, fromY: number, toX: number, toY: number): void {
    this.cancelActive = true; this.cancelElapsed = 0;
    this.fromX = fromX; this.fromY = fromY; this.toX = toX; this.toY = toY;
  }

  onPlace(placedCells: readonly GridCoord[], isOccupied: (row: number, col: number) => boolean): void {
    if (this.reduced) return;
    for (let i = 0; i < placedCells.length; i++) {
      const c = placedCells[i]!;
      this.startSpring(c.row * BOARD_SIZE + c.col, JELLY_PLACE_WOBBLE_AMP, 0, JELLY_PLACE_WOBBLE_MS * MS);
    }
    for (let i = 0; i < placedCells.length; i++) {
      const c = placedCells[i]!;
      for (let d = 0; d < 4; d++) {
        const nr = c.row + NEIGHBOR_DR[d]!;
        const nc = c.col + NEIGHBOR_DC[d]!;
        if (nr < 0 || nc < 0 || nr >= BOARD_SIZE || nc >= BOARD_SIZE) continue;
        if (!isOccupied(nr, nc) || this.isPlacedCell(placedCells, nr, nc)) continue;
        const idx = nr * BOARD_SIZE + nc;
        if (this.sKind[idx] === SPRING_ACTIVE) continue;
        this.startSpring(idx, JELLY_NEIGHBOR_AMP, JELLY_NEIGHBOR_DELAY_MS * MS, JELLY_NEIGHBOR_MS * MS);
      }
    }
  }

  onClear(
    clearedCells: readonly GridCoord[], color: string, linesCleared: number, scoreDelta: number,
    combo: number, boardRect: Rect, cellSize: number, rng: Rng = this.rng,
  ): void {
    this.flashColor = color;
    this.swellRemain = CLEAR_SWELL_MS * MS;
    for (let i = 0; i < clearedCells.length; i++) {
      const c = clearedCells[i]!;
      this.fRemain[c.row * BOARD_SIZE + c.col] = CLEAR_FLASH_MS * MS;
    }
    const label = combo >= 2 ? `连消 ×${combo}` : scoreDelta > 0 ? `+${scoreDelta}` : '';
    if (label) this.spawnPopup(label, boardRect.x + boardRect.width / 2, boardRect.y + boardRect.height / 2);
    if (this.reduced) return;
    for (let i = 0; i < clearedCells.length; i++) {
      const c = clearedCells[i]!;
      const cx = boardRect.x + (c.col + 0.5) * cellSize;
      const cy = boardRect.y + (c.row + 0.5) * cellSize;
      this.spawnParticle(cx, cy, color, rng);
      this.spawnParticle(cx, cy, color, rng);
    }
    if (linesCleared >= 2) {
      this.hitStopRemain = HIT_STOP_MS * MS;
      this.shakeRemain = SHAKE_DURATION_MS * MS;
      this.shakePhase = rng.float(0, Math.PI * 2);
    }
    if (linesCleared >= 2 || combo >= 2) this.pulseEnergy = Math.min(1, this.pulseEnergy + MAT_PULSE_IMPULSE);
  }

  onTrayDeal(): void {
    for (let i = 0; i < TRAY_SIZE; i++) {
      this.tActive[i] = 1; this.tDelay[i] = i * TRAY_DEAL_STAGGER_MS * MS; this.tElapsed[i] = 0;
    }
  }

  onAllClear(boardRect: Rect): void {
    this.spawnPopup('完美清盘 +200', boardRect.x + boardRect.width / 2, boardRect.y + boardRect.height / 2);
    if (!this.reduced) this.waveRemain = ALL_CLEAR_WAVE_MS * MS;
  }

  onNewRecord(designW: number, hudY: number, palette: BlockBlastPalette, rng: Rng = this.rng): void {
    if (this.reduced) return;
    this.sweepRemain = RECORD_SWEEP_MS * MS;
    const colors = palette.pieceColors;
    const colorCount = colors.length > 0 ? colors.length : 1;
    for (let i = 0; i < CONFETTI_POOL_SIZE; i++) {
      const idx = this.cCursor;
      this.cCursor = (idx + 1) % CONFETTI_POOL_SIZE;
      this.cX[idx] = rng.float(designW * 0.12, designW * 0.88); this.cY[idx] = hudY + rng.float(-24, 24);
      this.cVx[idx] = rng.float(-70, 70); this.cVy[idx] = rng.float(60, 200);
      const life = rng.float(0.55, 0.95);
      this.cLife[idx] = life; this.cMaxLife[idx] = life; this.cSize[idx] = rng.float(4, 8);
      this.cColor[idx] = colors[(1 + i) % colorCount] ?? palette.clearHighlight;
    }
  }

  update(dt: number): void {
    if (!(dt > 0)) return;
    if (this.pickActive) this.pickElapsed += dt;
    if (this.cancelActive) {
      this.cancelElapsed += dt;
      if (this.cancelElapsed >= CANCEL_RETURN_MS * MS) this.cancelActive = false;
    }
    for (let i = 0; i < CELL_COUNT; i++) {
      const kind = this.sKind[i]!;
      if (kind === SPRING_IDLE) continue;
      if (kind === SPRING_DELAYED) {
        const rem = this.sDelay[i]! - dt;
        if (rem > 0) { this.sDelay[i] = rem; continue; }
        this.sDelay[i] = 0;
        const el = -rem;
        if (el >= this.sDur[i]!) this.sKind[i] = SPRING_IDLE;
        else { this.sKind[i] = SPRING_ACTIVE; this.sElapsed[i] = el; }
        continue;
      }
      const el = this.sElapsed[i]! + dt;
      if (el >= this.sDur[i]!) this.sKind[i] = SPRING_IDLE;
      else this.sElapsed[i] = el;
    }
    if (this.swellRemain > 0) this.swellRemain = Math.max(0, this.swellRemain - dt);
    for (let i = 0; i < CELL_COUNT; i++) if (this.fRemain[i]! > 0) this.fRemain[i] = Math.max(0, this.fRemain[i]! - dt);
    for (let i = 0; i < TRAY_SIZE; i++) {
      if (this.tActive[i] === 0) continue;
      if (this.tDelay[i]! > 0) {
        const rem = this.tDelay[i]! - dt;
        if (rem > 0) this.tDelay[i] = rem;
        else { this.tDelay[i] = 0; this.tElapsed[i] = -rem; }
      } else {
        this.tElapsed[i] = this.tElapsed[i]! + dt;
      }
      if (this.tDelay[i]! <= 0 && this.tElapsed[i]! >= TRAY_DEAL_MS * MS) this.tActive[i] = 0;
    }
    for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
      if (this.pLife[i]! <= 0) continue;
      this.pVy[i] = this.pVy[i]! + PARTICLE_GRAVITY * dt;
      this.pX[i] = this.pX[i]! + this.pVx[i]! * dt;
      this.pY[i] = this.pY[i]! + this.pVy[i]! * dt;
      this.pLife[i] = Math.max(0, this.pLife[i]! - dt);
    }
    for (let i = 0; i < POPUP_POOL_SIZE; i++) {
      if (this.popLife[i]! <= 0) continue;
      this.popElapsed[i] = this.popElapsed[i]! + dt;
      if (this.popElapsed[i]! >= this.popLife[i]!) { this.popLife[i] = 0; this.popElapsed[i] = 0; this.popText[i] = ''; }
    }
    for (let i = 0; i < CONFETTI_POOL_SIZE; i++) {
      if (this.cLife[i]! <= 0) continue;
      this.cVy[i] = this.cVy[i]! + PARTICLE_GRAVITY * dt;
      this.cX[i] = this.cX[i]! + this.cVx[i]! * dt;
      this.cY[i] = this.cY[i]! + this.cVy[i]! * dt;
      this.cLife[i] = Math.max(0, this.cLife[i]! - dt);
    }
    if (this.hitStopRemain > 0) this.hitStopRemain = Math.max(0, this.hitStopRemain - dt);
    if (this.shakeRemain > 0) this.shakeRemain = Math.max(0, this.shakeRemain - dt);
    if (this.waveRemain > 0) this.waveRemain = Math.max(0, this.waveRemain - dt);
    if (this.sweepRemain > 0) this.sweepRemain = Math.max(0, this.sweepRemain - dt);
    if (this.pulseEnergy > 0) {
      this.pulseEnergy *= Math.pow(0.5, dt / MAT_PULSE_HALF_LIFE_S);
      if (this.pulseEnergy < MAT_PULSE_STOP_EPS) this.pulseEnergy = 0;
    }
  }

  isAnimating(): boolean {
    for (let i = 0; i < CELL_COUNT; i++) {
      if (this.sKind[i] !== SPRING_IDLE || this.fRemain[i]! > 0) return true;
    }
    if (this.swellRemain > 0) return true;
    for (let i = 0; i < TRAY_SIZE; i++) if (this.tActive[i] !== 0) return true;
    for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) if (this.pLife[i]! > 0) return true;
    for (let i = 0; i < POPUP_POOL_SIZE; i++) if (this.popLife[i]! > 0) return true;
    for (let i = 0; i < CONFETTI_POOL_SIZE; i++) if (this.cLife[i]! > 0) return true;
    if (this.cancelActive || this.hitStopRemain > 0 || this.shakeRemain > 0) return true;
    if (this.waveRemain > 0 || this.sweepRemain > 0 || this.pulseEnergy > 0) return true;
    return this.pickActive && this.pickElapsed < Math.max(PICKUP_WOBBLE_MS, HOVER_SCALE_MS) * MS;
  }

  getCellScaleX(row: number, col: number): number { const w = this.cellWobble(row, col); return w === 0 ? 1 : 1 + w; }
  getCellScaleY(row: number, col: number): number { const w = this.cellWobble(row, col); return w === 0 ? 1 : 1 / (1 + w); }

  getTrayEntryScale(index: number): number {
    if (index < 0 || index >= TRAY_SIZE || this.tActive[index] === 0) return 1;
    if (this.tDelay[index]! > 0) return TRAY_DEAL_START_SCALE;
    const t = this.tElapsed[index]!;
    if (t >= TRAY_DEAL_MS * MS) return 1;
    const decay = Math.exp(-JELLY_SPRING_DAMPING * t);
    return 1 + (TRAY_DEAL_START_SCALE - 1) * decay * Math.cos(JELLY_SPRING_OMEGA * t);
  }

  getClearFlashAlpha(row: number, col: number): number {
    if (row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) return 0;
    const remain = this.fRemain[row * BOARD_SIZE + col]!;
    return remain <= 0 ? 0 : (remain / (CLEAR_FLASH_MS * MS)) * 0.85;
  }

  getClearFlashColor(): string {
    if (this.swellRemain > 0) return this.flashColor;
    for (let i = 0; i < CELL_COUNT; i++) if (this.fRemain[i]! > 0) return this.flashColor;
    return '';
  }

  getClearSwellScale(): number {
    if (this.swellRemain <= 0) return 1;
    return 1 + (CLEAR_SWELL_SCALE - 1) * (1 - this.swellRemain / (CLEAR_SWELL_MS * MS));
  }

  getDragScaleX(): number { return this.reduced || !this.pickActive ? 1 : this.hoverScale() * (1 + this.pickupWobble()); }
  getDragScaleY(): number {
    if (this.reduced || !this.pickActive) return 1;
    const denom = 1 + this.pickupWobble();
    return denom === 0 ? this.hoverScale() : this.hoverScale() / denom;
  }

  getShakeOffsetX(): number {
    if (this.shakeRemain <= 0) return 0;
    const t = SHAKE_DURATION_MS * MS - this.shakeRemain;
    return this.shakeAmp * Math.sin(t * 90 + this.shakePhase);
  }
  getShakeOffsetY(): number {
    if (this.shakeRemain <= 0) return 0;
    const t = SHAKE_DURATION_MS * MS - this.shakeRemain;
    return this.shakeAmp * 0.6 * Math.cos(t * 90 + this.shakePhase);
  }

  getParticleCount(): number { let n = 0; for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) if (this.pLife[i]! > 0) n++; return n; }
  getParticleX(i: number): number { return this.pLife[i]! > 0 ? this.pX[i]! : 0; }
  getParticleY(i: number): number { return this.pLife[i]! > 0 ? this.pY[i]! : 0; }
  getParticleRadius(i: number): number { return this.pLife[i]! > 0 ? this.pRad[i]! : 0; }
  getParticleAlpha(i: number): number { return this.pMaxLife[i]! > 0 ? Math.max(0, this.pLife[i]! / this.pMaxLife[i]!) : 0; }
  getParticleColor(i: number): string { return this.pLife[i]! > 0 ? this.pColor[i]! : ''; }

  getPopupCount(): number { let n = 0; for (let i = 0; i < POPUP_POOL_SIZE; i++) if (this.popLife[i]! > 0) n++; return n; }
  getPopupText(i: number): string { return this.popLife[i]! > 0 ? this.popText[i]! : ''; }
  getPopupX(i: number): number { return this.popX[i]!; }
  getPopupY(i: number): number { return this.popLife[i]! <= 0 ? 0 : this.popY[i]! - (this.popElapsed[i]! / this.popLife[i]!) * POPUP_RISE_PX; }
  getPopupAlpha(i: number): number {
    if (this.popLife[i]! <= 0) return 0;
    const p = this.popElapsed[i]! / this.popLife[i]!;
    return Math.max(0, 1 - p * p);
  }

  getConfettiCount(): number { let n = 0; for (let i = 0; i < CONFETTI_POOL_SIZE; i++) if (this.cLife[i]! > 0) n++; return n; }
  getConfettiX(i: number): number { return this.cLife[i]! > 0 ? this.cX[i]! : 0; }
  getConfettiY(i: number): number { return this.cLife[i]! > 0 ? this.cY[i]! : 0; }
  getConfettiAlpha(i: number): number { return this.cLife[i]! > 0 ? this.cLife[i]! / this.cMaxLife[i]! : 0; }
  getConfettiColor(i: number): string { return this.cLife[i]! > 0 ? this.cColor[i]! : ''; }
  getConfettiSize(i: number): number { return this.cLife[i]! > 0 ? this.cSize[i]! : 0; }

  getAllClearWaveProgress(): number { return this.waveRemain <= 0 ? -1 : 1 - this.waveRemain / (ALL_CLEAR_WAVE_MS * MS); }
  getRecordSweepProgress(): number { return this.sweepRemain <= 0 ? -1 : 1 - this.sweepRemain / (RECORD_SWEEP_MS * MS); }

  private cellWobble(row: number, col: number): number {
    if (this.reduced || row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) return 0;
    const idx = row * BOARD_SIZE + col;
    if (this.sKind[idx] !== SPRING_ACTIVE) return 0;
    const t = this.sElapsed[idx]!;
    if (t >= this.sDur[idx]!) return 0;
    return this.sAmp[idx]! * Math.exp(-JELLY_SPRING_DAMPING * t) * Math.sin(JELLY_SPRING_OMEGA * t);
  }

  private startSpring(idx: number, amp: number, delayS: number, durS: number): void {
    this.sAmp[idx] = amp; this.sDur[idx] = durS; this.sElapsed[idx] = 0;
    if (delayS > 0) { this.sKind[idx] = SPRING_DELAYED; this.sDelay[idx] = delayS; }
    else { this.sKind[idx] = SPRING_ACTIVE; this.sDelay[idx] = 0; }
  }

  private isPlacedCell(placedCells: readonly GridCoord[], row: number, col: number): boolean {
    for (let i = 0; i < placedCells.length; i++) {
      const c = placedCells[i]!;
      if (c.row === row && c.col === col) return true;
    }
    return false;
  }

  private hoverScale(): number { return 1 + (HOVER_SCALE - 1) * Math.min(1, this.pickElapsed / (HOVER_SCALE_MS * MS)); }

  private pickupWobble(): number {
    if (this.pickElapsed >= PICKUP_WOBBLE_MS * MS) return 0;
    const t = this.pickElapsed;
    return PICKUP_WOBBLE_AMP * Math.exp(-JELLY_SPRING_DAMPING * t) * Math.sin(JELLY_SPRING_OMEGA * t);
  }

  private cancelEase(): number {
    if (!this.cancelActive) return 1;
    const p = Math.min(1, this.cancelElapsed / (CANCEL_RETURN_MS * MS));
    return 1 - (1 - p) * (1 - p) * (1 - p);
  }

  private spawnPopup(text: string, x: number, y: number): void {
    const i = this.popCursor;
    this.popCursor = (i + 1) % POPUP_POOL_SIZE;
    this.popText[i] = text; this.popX[i] = x; this.popY[i] = y; this.popElapsed[i] = 0; this.popLife[i] = POPUP_LIFE_MS * MS;
  }

  private spawnParticle(x: number, y: number, color: string, rng: Rng): void {
    const i = this.pCursor;
    this.pCursor = (i + 1) % MAX_ACTIVE_PARTICLES;
    const life = rng.float(0.7, 1) * PARTICLE_LIFE_MS * MS;
    this.pX[i] = x + rng.float(-8, 8); this.pY[i] = y + rng.float(-8, 8);
    this.pVx[i] = rng.float(-160, 160); this.pVy[i] = rng.float(-280, -120);
    this.pLife[i] = life; this.pMaxLife[i] = life; this.pRad[i] = rng.float(3, 6); this.pColor[i] = color;
  }
}

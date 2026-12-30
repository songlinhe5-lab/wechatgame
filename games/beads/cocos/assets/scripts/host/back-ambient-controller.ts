/**
 * `[WXG-T-1472]` 台面垫 V2.1 宿主侧交互式微呼吸控制器（`BackBlitLayer/BackAmbient`，index 2）。
 * - 固定 6 槽常驻 `Sprite` 池（预建 `UITransform` / `UIOpacity` / `Color` 引用，零热路径分配）；
 * - 严禁加色混合（统一普通 Alpha，防止 V > 0.93 浅底过曝成纯白）；
 * - 30 FPS 降频步进（每 2 帧或累积 >= 1/30s 更新一次）；
 * - 全量相位/轨道/衰减复用 `mat-variants.ts` 纯数据表，严守 L4 确定性（零伪随机）；
 * - 离局 / `warm-paper` 立即 `active = false`；`reduceMotion` / `tier === 0` / 内存告警停更并定格 2 枚极淡微景。
 */
import { Color, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import {
  ambientPulseDelta,
  stepAmbientPulseEnergy,
  tableMatAmbientPreset,
  type AmbientPulseKind,
  type MatAmbientZone,
  type TableMatAmbientSlotSpec,
} from '../game/config/skins/mat-variants';
import { CAPSULE_AVOID, DESIGN_H, DESIGN_W } from '../game/config/tuning/layout';

const POOL_SIZE = 14;
const STEP_INTERVAL_SEC = 1 / 30;
const TWO_PI = Math.PI * 2;
const STATIC_FROZEN_COUNT = 3;

interface AmbientSlot {
  readonly node: Node;
  readonly sp: Sprite;
  readonly uiT: UITransform;
  readonly uiO: UIOpacity;
  readonly color: Color;
}

const _anchorOut = { ax: 0, ay: 0 };

function computeAnchorOrigin(
  zone: MatAmbientZone,
  visXMin: number,
  visXMax: number,
  designH: number,
): void {
  const cx = (visXMin + visXMax) * 0.5;
  if (zone === 'tl') {
    _anchorOut.ax = visXMin;
    _anchorOut.ay = designH;
    return;
  }
  if (zone === 'tc') {
    _anchorOut.ax = cx;
    _anchorOut.ay = designH;
    return;
  }
  if (zone === 'tr') {
    _anchorOut.ax = visXMax;
    _anchorOut.ay = designH - (DESIGN_H - CAPSULE_AVOID.yMin) + 12;
    return;
  }
  if (zone === 'ml') {
    _anchorOut.ax = visXMin;
    _anchorOut.ay = designH * 0.55;
    return;
  }
  if (zone === 'mr') {
    _anchorOut.ax = visXMax;
    _anchorOut.ay = designH * 0.55;
    return;
  }
  if (zone === 'bc') {
    _anchorOut.ax = cx;
    _anchorOut.ay = 0;
    return;
  }
  _anchorOut.ax = zone === 'bl' ? visXMin : visXMax;
  _anchorOut.ay = 0;
}

function isAmbientPulseKind(kind: string): kind is AmbientPulseKind {
  return kind === 'impact' || kind === 'combo' || kind === 'color-wave' || kind === 'victory-finale';
}

export class BackAmbientController {
  private readonly _root: Node;
  private readonly _slots: AmbientSlot[] = [];
  private readonly _getFrame: (textureId: string) => SpriteFrame | undefined;
  private _preset: readonly TableMatAmbientSlotSpec[] = [];
  private _skinId = '';
  private _inPlay = false;
  private _frozen = false;
  private _visXMin = 0;
  private _visXMax = 750;
  private _designH = 1334;
  private _timeSec = 0;
  private _accumSec = 0;
  private _pulseEnergy = 0;
  private _dirty = true;

  constructor(parent: Node, getFrame: (textureId: string) => SpriteFrame | undefined) {
    this._getFrame = getFrame;
    const existing = parent.getChildByName('BackAmbient');
    const root = existing ?? new Node('BackAmbient');
    if (!existing) {
      root.addComponent(UITransform);
      parent.addChild(root);
    }
    root.setSiblingIndex(2);
    root.active = false;
    this._root = root;

    for (let i = 0; i < POOL_SIZE; i += 1) {
      const node = new Node(`AmbientSlot_${i}`);
      const uiT = node.addComponent(UITransform);
      const sp = node.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.trim = false;
      const uiO = node.addComponent(UIOpacity);
      const color = new Color(255, 255, 255, 255);
      sp.color = color;
      node.active = false;
      root.addChild(node);
      this._slots.push({ node, sp, uiT, uiO, color });
    }
  }

  get pulseEnergy(): number {
    return this._pulseEnergy;
  }

  get active(): boolean {
    return this._root.active;
  }

  syncState(
    inPlay: boolean,
    skinId: string,
    reduceMotion: boolean,
    lowTierOrMemWarn: boolean,
    visXMin: number,
    visXMax: number,
    designH: number,
  ): void {
    const frozen = reduceMotion || lowTierOrMemWarn;
    const preset = tableMatAmbientPreset(skinId);
    const shouldShow = inPlay && preset.length > 0;
    if (
      inPlay === this._inPlay
      && skinId === this._skinId
      && frozen === this._frozen
      && visXMin === this._visXMin
      && visXMax === this._visXMax
      && designH === this._designH
    ) {
      if (shouldShow && this._dirty) this._applyFrame();
      return;
    }
    const skinChanged = skinId !== this._skinId;
    this._inPlay = inPlay;
    this._skinId = skinId;
    this._preset = preset;
    this._frozen = frozen;
    this._visXMin = visXMin;
    this._visXMax = visXMax;
    this._designH = designH;
    if (skinChanged) this._pulseEnergy = 0;

    if (!shouldShow) {
      this._root.active = false;
      this._pulseEnergy = 0;
      this._dirty = false;
      return;
    }
    this._root.active = true;
    this._dirty = true;
    this._applyFrame();
  }

  onVfxEvent(kind: string): void {
    if (!this._inPlay || this._frozen || this._preset.length === 0) return;
    if (!isAmbientPulseKind(kind)) return;
    const next = this._pulseEnergy + ambientPulseDelta(kind);
    this._pulseEnergy = next > 1 ? 1 : next;
    this._dirty = true;
  }

  tick(dtSec: number): void {
    if (!this._root.active || this._frozen || this._preset.length === 0) return;
    if (!(dtSec > 0)) return;
    const clampedDt = dtSec > 0.1 ? 0.1 : dtSec;
    this._accumSec += clampedDt;
    if (this._accumSec < STEP_INTERVAL_SEC && !this._dirty) return;
    const stepDt = this._accumSec;
    this._accumSec = 0;
    // 脉冲期间温和加速时间推进，增强花瓣轻拂 / 气泡轻浮 / 嫩叶摇曳反馈
    this._timeSec += stepDt * (1 + 1.1 * this._pulseEnergy);
    this._pulseEnergy = stepAmbientPulseEnergy(this._pulseEnergy, stepDt);
    this._applyFrame();
  }

  dispose(): void {
    this._root.active = false;
    this._preset = [];
    this._pulseEnergy = 0;
    for (let i = 0; i < this._slots.length; i += 1) {
      this._slots[i]!.node.active = false;
    }
  }

  private _applyFrame(): void {
    this._dirty = false;
    const preset = this._preset;
    const energy = this._pulseEnergy;
    const limit = this._frozen ? Math.min(STATIC_FROZEN_COUNT, preset.length) : preset.length;
    for (let i = 0; i < this._slots.length; i += 1) {
      const slot = this._slots[i]!;
      if (i >= limit) {
        if (slot.node.active) slot.node.active = false;
        continue;
      }
      const spec = preset[i]!;
      if (this._frozen && spec.pulseOnly) {
        if (slot.node.active) slot.node.active = false;
        continue;
      }
      const frame = this._getFrame(spec.textureId);
      if (!frame) {
        if (slot.node.active) slot.node.active = false;
        continue;
      }
      if (slot.sp.spriteFrame !== frame) slot.sp.spriteFrame = frame;
      const t = this._frozen ? 0 : this._timeSec;
      computeAnchorOrigin(spec.zone, this._visXMin, this._visXMax, this._designH);
      let px = _anchorOut.ax + spec.offsetX;
      let py = _anchorOut.ay + spec.offsetY;
      let alphaFloat = 0;
      let scale = 1;
      let angleDeg = 0;
      if (spec.motion === 'fall-diag' || spec.motion === 'rise') {
        const rawU = t / spec.periodSec + spec.phaseRad / TWO_PI;
        const u = this._frozen ? 0.5 : rawU - Math.floor(rawU);
        // 梯形平滑包络：前 14% 淡入、中间 72% 全亮度清晰展示、末 14% 淡出。
        let env = 1;
        if (u < 0.14) env = Math.sin((u / 0.14) * (Math.PI * 0.5));
        else if (u > 0.86) env = Math.sin(((1 - u) / 0.14) * (Math.PI * 0.5));
        const sway = Math.sin(TWO_PI * u * 1.5 + spec.phaseRad);
        const travelX = spec.travelX ?? 0;
        const travelY = spec.travelY ?? 0;
        if (spec.motion === 'fall-diag') {
          px += travelX * (u - 0.5) + spec.driftX * sway;
          py += -travelY * (u - 0.5);
        } else {
          px += spec.driftX * sway;
          py += travelY * (u - 0.5);
        }
        alphaFloat = this._frozen
          ? Math.min(0.22, spec.baseAlpha * 0.5)
          : Math.min(1, spec.baseAlpha + spec.pulseAlphaBoost * energy) * env;
        scale = 1 + (this._frozen ? 0 : 0.08 * Math.sin(TWO_PI * u) + spec.pulseScaleBoost * energy);
        angleDeg = !this._frozen && spec.allowRotate ? 22 * sway : 0;
      } else {
        const wave = Math.sin((TWO_PI * t) / spec.periodSec + spec.phaseRad);
        const sway = Math.cos((TWO_PI * t) / (spec.periodSec * 1.17) + spec.phaseRad);
        const breathe01 = 0.5 + 0.5 * wave;
        px += spec.driftX * sway;
        py += spec.driftY * wave;
        // 光影呼吸：在 35% ↔ 100% 间明显明暗起伏，缩放 ±8%（避免窗格/树影过度畸变），树影轻摆 ±5°。
        alphaFloat = this._frozen
          ? Math.min(0.22, spec.baseAlpha * 0.6)
          : Math.min(1, spec.baseAlpha * (0.35 + 0.65 * breathe01) + spec.pulseAlphaBoost * energy);
        scale = 1 + (this._frozen ? 0 : 0.08 * wave + spec.pulseScaleBoost * energy);
        angleDeg = !this._frozen && spec.allowRotate ? 5 * sway : 0;
      }
      if (alphaFloat <= 0.004) {
        if (slot.node.active) slot.node.active = false;
        continue;
      }

      const rgb = spec.tintRgb;
      const wr = rgb ? rgb[0] : 255;
      const wg = rgb ? rgb[1] : 255;
      const wb = rgb ? rgb[2] : 255;
      if (slot.color.r !== wr || slot.color.g !== wg || slot.color.b !== wb) {
        slot.color.set(wr, wg, wb, 255);
        slot.sp.color = slot.color;
      }

      slot.uiT.setContentSize(spec.size, spec.size);
      // BackBlitLayer 位于 Canvas 中心 (0, 0)，设计系（左下原点）转居中本地系须减半宽/半高
      slot.node.setPosition(px - DESIGN_W * 0.5, py - this._designH * 0.5, 0);
      slot.node.setScale(scale, scale, 1);
      // 泡泡恒不旋转，保持彩虹高光方向一致
      slot.node.angle = angleDeg;
      const wantO = Math.max(0, Math.min(255, Math.round(alphaFloat * 255)));
      if (slot.uiO.opacity !== wantO) slot.uiO.opacity = wantO;
      if (!slot.node.active) slot.node.active = true;
    }
  }
}

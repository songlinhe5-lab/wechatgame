/**
 * `[WXG-T-1472]` 台面垫 V2.1 资产清单、4 槽真实可见区规格与交互微呼吸纯数据表。
 * 保留 `TableMatVariant` / `DEFAULT_MAT_VARIANT` / `isTableMatVariant` 导出以兼容旧存档解析，
 * 运行时构图已收敛为唯一 V2.1 黄金 4 槽（`tl`/`tr`/`wl`/`wr`）。
 */

export type TableMatVariant = 'a' | 'b' | 'c';

export const DEFAULT_MAT_VARIANT: TableMatVariant = 'a';

export const TABLE_MAT_VARIANTS: readonly TableMatVariant[] = Object.freeze(['a', 'b', 'c']);

export function isTableMatVariant(value: unknown): value is TableMatVariant {
  return value === 'a' || value === 'b' || value === 'c';
}

export function nextTableMatVariant(current: TableMatVariant): TableMatVariant {
  if (current === 'a') return 'b';
  if (current === 'b') return 'c';
  return 'a';
}

/** V2.2 真实可见区四角锚点（`bl`/`br` 由紧凑 3 槽道具栏露出左右下角 159px 承接）。 */
export type MatDecorAnchor = 'tl' | 'tr' | 'bl' | 'br';
export type MatCornerAnchor = MatDecorAnchor;

/** V2.2 18 枚纹理 ID：Layer 1（3 底纹）+ Layer 2（12 定制四角贴片）+ Layer 3（3 呼吸精灵）。 */
export const TABLE_MAT_TEXTURES = Object.freeze({
  // Layer 1（3）：默认暖纸 + 2 高白微暗无缝底纹（配 mulTintFx）
  tileWarmPaper: 'table-mat:tile:warm-paper',
  tileLinenNeutral: 'table-mat:tile:linen-neutral',
  tilePaperNeutral: 'table-mat:tile:paper-neutral',
  // Layer 2（12 = 3 × 4）：真实可见区定制水彩贴片（午后左上统一受光、零镜像）
  decorSakuraTl: 'table-mat:decor:sakura:tl',
  decorSakuraTr: 'table-mat:decor:sakura:tr',
  decorSakuraBl: 'table-mat:decor:sakura:bl',
  decorSakuraBr: 'table-mat:decor:sakura:br',
  decorSkyTl: 'table-mat:decor:sky:tl',
  decorSkyTr: 'table-mat:decor:sky:tr',
  decorSkyBl: 'table-mat:decor:sky:bl',
  decorSkyBr: 'table-mat:decor:sky:br',
  decorForestTl: 'table-mat:decor:forest:tl',
  decorForestTr: 'table-mat:decor:forest:tr',
  decorForestBl: 'table-mat:decor:forest:bl',
  decorForestBr: 'table-mat:decor:forest:br',
  // Layer 3（3）：通用微动效精灵（普通 Alpha，严禁 Additive）
  ambientLightSoft: 'table-mat:ambient:light-soft',
  ambientBubble: 'table-mat:ambient:bubble',
  ambientPetal: 'table-mat:ambient:petal',
} as const);

/** 全量需登记 `NO_TRIM_TEXTURE_IDS` 的非平铺贴片纹理 ID（防 Cocos Sprite.trim 拉伸透明边）。 */
export const TABLE_MAT_CORNER_TEXTURE_IDS: readonly string[] = Object.freeze([
  TABLE_MAT_TEXTURES.decorSakuraTl,
  TABLE_MAT_TEXTURES.decorSakuraTr,
  TABLE_MAT_TEXTURES.decorSakuraBl,
  TABLE_MAT_TEXTURES.decorSakuraBr,
  TABLE_MAT_TEXTURES.decorSkyTl,
  TABLE_MAT_TEXTURES.decorSkyTr,
  TABLE_MAT_TEXTURES.decorSkyBl,
  TABLE_MAT_TEXTURES.decorSkyBr,
  TABLE_MAT_TEXTURES.decorForestTl,
  TABLE_MAT_TEXTURES.decorForestTr,
  TABLE_MAT_TEXTURES.decorForestBl,
  TABLE_MAT_TEXTURES.decorForestBr,
  TABLE_MAT_TEXTURES.ambientLightSoft,
  TABLE_MAT_TEXTURES.ambientBubble,
  TABLE_MAT_TEXTURES.ambientPetal,
]);

export interface TableMatAssetEntry {
  readonly id: string;
  readonly path: string;
}

/** 18 张 V2.2 纹理资产注册表（与 `textures/table-mats/` 路径一一对应）。 */
export const TABLE_MAT_ASSET_ENTRIES: readonly TableMatAssetEntry[] = Object.freeze([
  { id: TABLE_MAT_TEXTURES.tileWarmPaper, path: 'table-mats/tiles/tile-warm-paper' },
  { id: TABLE_MAT_TEXTURES.tileLinenNeutral, path: 'table-mats/tiles/tile-linen-neutral' },
  { id: TABLE_MAT_TEXTURES.tilePaperNeutral, path: 'table-mats/tiles/tile-paper-neutral' },
  { id: TABLE_MAT_TEXTURES.decorSakuraTl, path: 'table-mats/corners/sakura-tl' },
  { id: TABLE_MAT_TEXTURES.decorSakuraTr, path: 'table-mats/corners/sakura-tr' },
  { id: TABLE_MAT_TEXTURES.decorSakuraBl, path: 'table-mats/corners/sakura-bl' },
  { id: TABLE_MAT_TEXTURES.decorSakuraBr, path: 'table-mats/corners/sakura-br' },
  { id: TABLE_MAT_TEXTURES.decorSkyTl, path: 'table-mats/corners/sky-tl' },
  { id: TABLE_MAT_TEXTURES.decorSkyTr, path: 'table-mats/corners/sky-tr' },
  { id: TABLE_MAT_TEXTURES.decorSkyBl, path: 'table-mats/corners/sky-bl' },
  { id: TABLE_MAT_TEXTURES.decorSkyBr, path: 'table-mats/corners/sky-br' },
  { id: TABLE_MAT_TEXTURES.decorForestTl, path: 'table-mats/corners/forest-tl' },
  { id: TABLE_MAT_TEXTURES.decorForestTr, path: 'table-mats/corners/forest-tr' },
  { id: TABLE_MAT_TEXTURES.decorForestBl, path: 'table-mats/corners/forest-bl' },
  { id: TABLE_MAT_TEXTURES.decorForestBr, path: 'table-mats/corners/forest-br' },
  { id: TABLE_MAT_TEXTURES.ambientLightSoft, path: 'table-mats/ambient/ambient-light-soft' },
  { id: TABLE_MAT_TEXTURES.ambientBubble, path: 'table-mats/ambient/ambient-bubble' },
  { id: TABLE_MAT_TEXTURES.ambientPetal, path: 'table-mats/ambient/ambient-petal' },
]);

export interface TableMatCornerSlot {
  readonly anchor: MatDecorAnchor;
  readonly textureId: string;
  readonly alpha: number;
}

export interface TableMatVariantSpec {
  readonly skinId: string;
  readonly variant: TableMatVariant;
  readonly label: string;
  readonly tileId: string;
  readonly tileAlpha: number;
  readonly corners: readonly TableMatCornerSlot[];
}

const PAID_MAT_V2_SPECS: Readonly<Record<string, TableMatVariantSpec>> = Object.freeze({
  'sakura-linen': Object.freeze({
    skinId: 'sakura-linen',
    variant: 'a' as const,
    label: '樱窗日光',
    tileId: TABLE_MAT_TEXTURES.tileLinenNeutral,
    tileAlpha: 1.0,
    corners: Object.freeze([
      Object.freeze({ anchor: 'tl' as const, textureId: TABLE_MAT_TEXTURES.decorSakuraTl, alpha: 1.0 }),
      Object.freeze({ anchor: 'tr' as const, textureId: TABLE_MAT_TEXTURES.decorSakuraTr, alpha: 1.0 }),
      Object.freeze({ anchor: 'bl' as const, textureId: TABLE_MAT_TEXTURES.decorSakuraBl, alpha: 1.0 }),
      Object.freeze({ anchor: 'br' as const, textureId: TABLE_MAT_TEXTURES.decorSakuraBr, alpha: 1.0 }),
    ]),
  }),
  'cool-violet': Object.freeze({
    skinId: 'cool-violet',
    variant: 'a' as const,
    label: '晴空泡泡',
    tileId: TABLE_MAT_TEXTURES.tilePaperNeutral,
    tileAlpha: 1.0,
    corners: Object.freeze([
      Object.freeze({ anchor: 'tl' as const, textureId: TABLE_MAT_TEXTURES.decorSkyTl, alpha: 1.0 }),
      Object.freeze({ anchor: 'tr' as const, textureId: TABLE_MAT_TEXTURES.decorSkyTr, alpha: 1.0 }),
      Object.freeze({ anchor: 'bl' as const, textureId: TABLE_MAT_TEXTURES.decorSkyBl, alpha: 1.0 }),
      Object.freeze({ anchor: 'br' as const, textureId: TABLE_MAT_TEXTURES.decorSkyBr, alpha: 1.0 }),
    ]),
  }),
  'celadon-cloth': Object.freeze({
    skinId: 'celadon-cloth',
    variant: 'a' as const,
    label: '林间晴光',
    tileId: TABLE_MAT_TEXTURES.tileLinenNeutral,
    tileAlpha: 1.0,
    corners: Object.freeze([
      Object.freeze({ anchor: 'tl' as const, textureId: TABLE_MAT_TEXTURES.decorForestTl, alpha: 1.0 }),
      Object.freeze({ anchor: 'tr' as const, textureId: TABLE_MAT_TEXTURES.decorForestTr, alpha: 1.0 }),
      Object.freeze({ anchor: 'bl' as const, textureId: TABLE_MAT_TEXTURES.decorForestBl, alpha: 1.0 }),
      Object.freeze({ anchor: 'br' as const, textureId: TABLE_MAT_TEXTURES.decorForestBr, alpha: 1.0 }),
    ]),
  }),
});

/** 一期 4 套主题（含默认暖纸）各自对应的无缝底图纹理 ID；二期预留款返回 null。 */
export function tableMatTileTextureId(skinId: string, _variant: TableMatVariant = DEFAULT_MAT_VARIANT): string | null {
  if (skinId === 'warm-paper') return TABLE_MAT_TEXTURES.tileWarmPaper;
  const spec = PAID_MAT_V2_SPECS[skinId];
  return spec ? spec.tileId : null;
}

/** 唯一 V2.1 黄金 4 槽构图（忽略旧 `a/b/c` 差异）；默认肤与二期预留款返回 null。 */
export function matVariantSpec(skinId: string, _variant: TableMatVariant = DEFAULT_MAT_VARIANT): TableMatVariantSpec | null {
  return PAID_MAT_V2_SPECS[skinId] ?? null;
}

export function matVariantCode(variant: TableMatVariant): string {
  return `${variant.toUpperCase()}款`;
}

export function matVariantLabel(skinId: string | undefined, variant: TableMatVariant): string {
  const code = matVariantCode(variant);
  if (!skinId) return code;
  const spec = matVariantSpec(skinId, variant);
  return spec ? spec.label : code;
}

// ─────────────── V2.1 交互式微呼吸纯数据表与衰减函数（零 Math.random()）───────────────

export type AmbientPulseKind = 'impact' | 'combo' | 'color-wave' | 'victory-finale';

const PULSE_HALF_LIFE_SEC = 0.9;
const PULSE_EPSILON = 0.005;
const LN2 = Math.LN2;

/** `vfx:emit` 事件 → 交互微脉冲能量增量（钳位至 [0, 1] 由调用方或累加后完成）。 */
export function ambientPulseDelta(kind: AmbientPulseKind): number {
  if (kind === 'impact') return 0.35;
  if (kind === 'combo') return 0.55;
  return 1.0;
}

/** 指数衰减步进（半衰期 0.9s，<= 0.005 归零，严格钳位 [0, 1]）。 */
export function stepAmbientPulseEnergy(current: number, dtSec: number): number {
  const clamped = current <= 0 ? 0 : current >= 1 ? 1 : current;
  if (clamped <= PULSE_EPSILON) return 0;
  if (dtSec <= 0) return clamped;
  const next = clamped * Math.exp((-LN2 * dtSec) / PULSE_HALF_LIFE_SEC);
  return next <= PULSE_EPSILON ? 0 : next;
}

export interface TableMatAmbientSlotSpec {
  readonly textureId: string;
  readonly zone: MatDecorAnchor;
  /** 相对于锚定区域内角/中心的固定归一化偏移（单位：px，设计系 750×1334）。 */
  readonly offsetX: number;
  readonly offsetY: number;
  /** 精灵基础边长（px）。 */
  readonly size: number;
  /** 漂移包络半径（px，严格局限在安全区内）。 */
  readonly driftX: number;
  readonly driftY: number;
  /** 查表确定性初相位（弧度）。 */
  readonly phaseRad: number;
  /** 呼吸周期（秒，∈ [6, 11]）。 */
  readonly periodSec: number;
  /** 静息态基础透明度（光斑 ∈ [0.10, 0.22]，花瓣/泡泡 ∈ [0.20, 0.36]）。 */
  readonly baseAlpha: number;
  /** 脉冲突起时的透明度增幅。 */
  readonly pulseAlphaBoost: number;
  /** 脉冲缩放弹性增幅（如 0.09）。 */
  readonly pulseScaleBoost: number;
  /** 是否允许慢旋（泡泡恒 `false` 以保持彩虹高光方向一致）。 */
  readonly allowRotate: boolean;
  /** 是否仅在脉冲能量 > 0 时浮现的备用槽。 */
  readonly pulseOnly?: boolean;
}

const EMPTY_AMBIENT_PRESET: readonly TableMatAmbientSlotSpec[] = Object.freeze([]);

const SAKURA_AMBIENT_PRESET: readonly TableMatAmbientSlotSpec[] = Object.freeze([
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft,
    zone: 'tl', offsetX: 84, offsetY: -62, size: 170, driftX: 8, driftY: 6,
    phaseRad: 0.2, periodSec: 9.5, baseAlpha: 0.14, pulseAlphaBoost: 0.07, pulseScaleBoost: 0.06, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal,
    zone: 'tl', offsetX: 64, offsetY: -88, size: 32, driftX: 18, driftY: 22,
    phaseRad: 1.1, periodSec: 7.2, baseAlpha: 0.28, pulseAlphaBoost: 0.10, pulseScaleBoost: 0.06, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal,
    zone: 'tr', offsetX: -72, offsetY: -54, size: 30, driftX: 16, driftY: 20,
    phaseRad: 2.6, periodSec: 8.4, baseAlpha: 0.26, pulseAlphaBoost: 0.10, pulseScaleBoost: 0.06, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal,
    zone: 'bl', offsetX: 58, offsetY: 112, size: 26, driftX: 12, driftY: 14,
    phaseRad: 4.1, periodSec: 10.2, baseAlpha: 0.24, pulseAlphaBoost: 0.08, pulseScaleBoost: 0.05, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal,
    zone: 'tl', offsetX: 112, offsetY: -74, size: 28, driftX: 22, driftY: 28,
    phaseRad: 0.7, periodSec: 6.4, baseAlpha: 0.0, pulseAlphaBoost: 0.34, pulseScaleBoost: 0.08, allowRotate: true, pulseOnly: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal,
    zone: 'tr', offsetX: -104, offsetY: -66, size: 24, driftX: 20, driftY: 26,
    phaseRad: 3.4, periodSec: 6.8, baseAlpha: 0.0, pulseAlphaBoost: 0.32, pulseScaleBoost: 0.08, allowRotate: true, pulseOnly: true,
  }),
]);

const SKY_AMBIENT_PRESET: readonly TableMatAmbientSlotSpec[] = Object.freeze([
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft,
    zone: 'tr', offsetX: -92, offsetY: -46, size: 150, driftX: 6, driftY: 5,
    phaseRad: 0.5, periodSec: 10.5, baseAlpha: 0.12, pulseAlphaBoost: 0.06, pulseScaleBoost: 0.05, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble,
    zone: 'tl', offsetX: 58, offsetY: -86, size: 42, driftX: 10, driftY: 14,
    phaseRad: 0.9, periodSec: 7.8, baseAlpha: 0.28, pulseAlphaBoost: 0.10, pulseScaleBoost: 0.09, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble,
    zone: 'tr', offsetX: -66, offsetY: -64, size: 36, driftX: 9, driftY: 12,
    phaseRad: 2.3, periodSec: 8.6, baseAlpha: 0.26, pulseAlphaBoost: 0.10, pulseScaleBoost: 0.09, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble,
    zone: 'bl', offsetX: 56, offsetY: 118, size: 32, driftX: 8, driftY: 14,
    phaseRad: 3.9, periodSec: 9.2, baseAlpha: 0.25, pulseAlphaBoost: 0.09, pulseScaleBoost: 0.09, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble,
    zone: 'br', offsetX: -56, offsetY: 108, size: 28, driftX: 8, driftY: 12,
    phaseRad: 5.1, periodSec: 6.9, baseAlpha: 0.22, pulseAlphaBoost: 0.09, pulseScaleBoost: 0.09, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble,
    zone: 'bl', offsetX: 80, offsetY: 96, size: 26, driftX: 10, driftY: 18,
    phaseRad: 1.7, periodSec: 6.2, baseAlpha: 0.0, pulseAlphaBoost: 0.30, pulseScaleBoost: 0.09, allowRotate: false, pulseOnly: true,
  }),
]);

const FOREST_AMBIENT_PRESET: readonly TableMatAmbientSlotSpec[] = Object.freeze([
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft,
    zone: 'tl', offsetX: 76, offsetY: -66, size: 156, driftX: 10, driftY: 8,
    phaseRad: 0.3, periodSec: 8.8, baseAlpha: 0.16, pulseAlphaBoost: 0.07, pulseScaleBoost: 0.07, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft,
    zone: 'tr', offsetX: -80, offsetY: -56, size: 140, driftX: 9, driftY: 7,
    phaseRad: 2.1, periodSec: 9.6, baseAlpha: 0.14, pulseAlphaBoost: 0.07, pulseScaleBoost: 0.07, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft,
    zone: 'bl', offsetX: 60, offsetY: 112, size: 112, driftX: 8, driftY: 8,
    phaseRad: 3.7, periodSec: 7.4, baseAlpha: 0.13, pulseAlphaBoost: 0.07, pulseScaleBoost: 0.06, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft,
    zone: 'br', offsetX: -62, offsetY: 104, size: 108, driftX: 8, driftY: 8,
    phaseRad: 5.0, periodSec: 10.4, baseAlpha: 0.12, pulseAlphaBoost: 0.07, pulseScaleBoost: 0.06, allowRotate: false,
  }),
]);

const AMBIENT_PRESETS_BY_SKIN: Readonly<Record<string, readonly TableMatAmbientSlotSpec[]>> = Object.freeze({
  'sakura-linen': SAKURA_AMBIENT_PRESET,
  'cool-violet': SKY_AMBIENT_PRESET,
  'celadon-cloth': FOREST_AMBIENT_PRESET,
});

/** 返回某皮肤的微呼吸固定槽配置（≤ 6 槽）；默认暖纸与未知 id 返回空冻结数组。 */
export function tableMatAmbientPreset(skinId: string): readonly TableMatAmbientSlotSpec[] {
  return AMBIENT_PRESETS_BY_SKIN[skinId] ?? EMPTY_AMBIENT_PRESET;
}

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
/** Layer 3 环境动效 8 方向边缘锚点（四角 + 四边中段）。 */
export type MatAmbientZone = 'tl' | 'tc' | 'tr' | 'ml' | 'mr' | 'bl' | 'bc' | 'br';
export type AmbientMotionKind = 'breathe' | 'fall-diag' | 'rise';

/** V2.3 19 枚纹理 ID：Layer 1（3 底纹）+ Layer 2（12 定制四角贴片）+ Layer 3（4 环境精灵）。 */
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
  // Layer 3（4）：通用微动效精灵（普通 Alpha，严禁 Additive）
  ambientLightSoft: 'table-mat:ambient:light-soft',
  ambientBubble: 'table-mat:ambient:bubble',
  ambientPetal: 'table-mat:ambient:petal',
  ambientLeaf: 'table-mat:ambient:leaf',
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
  TABLE_MAT_TEXTURES.ambientLeaf,
]);

export interface TableMatAssetEntry {
  readonly id: string;
  readonly path: string;
}

/** 19 张 V2.3 纹理资产注册表（与 `textures/table-mats/` 路径一一对应）。 */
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
  { id: TABLE_MAT_TEXTURES.ambientLeaf, path: 'table-mats/ambient/ambient-leaf' },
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
  readonly zone: MatAmbientZone;
  readonly motion: AmbientMotionKind;
  /** 相对于锚定区域内角/中心的固定归一化偏移（单位：px，设计系 750×1334）。 */
  readonly offsetX: number;
  readonly offsetY: number;
  /** 精灵基础边长（px）。 */
  readonly size: number;
  /** 漂移包络半径（px，严格局限在安全区内）。 */
  readonly driftX: number;
  readonly driftY: number;
  /** 单向循环飘移行程（px，`fall-diag`/`rise` 使用）。 */
  readonly travelX?: number;
  readonly travelY?: number;
  /** 查表确定性初相位（弧度）。 */
  readonly phaseRad: number;
  /** 呼吸/流动周期（秒，∈ [5, 11]）。 */
  readonly periodSec: number;
  /** 静息态基础透明度。 */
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

// 槽位严格按 textureId 连续分组以保证 Cocos 2 DC 合批（全覆盖 8 方向）。
const SAKURA_AMBIENT_PRESET: readonly TableMatAmbientSlotSpec[] = Object.freeze([
  // light-soft (2)
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'tl', motion: 'breathe',
    offsetX: 90, offsetY: -70, size: 160, driftX: 12, driftY: 10,
    phaseRad: 0.2, periodSec: 9.2, baseAlpha: 0.28, pulseAlphaBoost: 0.14, pulseScaleBoost: 0.08, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'br', motion: 'breathe',
    offsetX: -84, offsetY: 84, size: 150, driftX: 12, driftY: 10,
    phaseRad: 3.1, periodSec: 10.0, baseAlpha: 0.24, pulseAlphaBoost: 0.14, pulseScaleBoost: 0.08, allowRotate: false,
  }),
  // petal (10 常驻 + 2 脉冲，覆盖 8 方向)
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'tl', motion: 'fall-diag',
    offsetX: 52, offsetY: -46, size: 46, driftX: 14, driftY: 8, travelX: 58, travelY: 102,
    phaseRad: 0.4, periodSec: 6.2, baseAlpha: 0.58, pulseAlphaBoost: 0.24, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'tc', motion: 'fall-diag',
    offsetX: -118, offsetY: -18, size: 40, driftX: 12, driftY: 6, travelX: 48, travelY: 82,
    phaseRad: 1.5, periodSec: 6.8, baseAlpha: 0.52, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.10, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'tr', motion: 'fall-diag',
    offsetX: -116, offsetY: -22, size: 44, driftX: 14, driftY: 8, travelX: 52, travelY: 96,
    phaseRad: 2.3, periodSec: 5.8, baseAlpha: 0.56, pulseAlphaBoost: 0.24, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'ml', motion: 'fall-diag',
    offsetX: 28, offsetY: 140, size: 48, driftX: 14, driftY: 8, travelX: 46, travelY: 108,
    phaseRad: 3.1, periodSec: 7.2, baseAlpha: 0.60, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'ml', motion: 'fall-diag',
    offsetX: 38, offsetY: -60, size: 38, driftX: 12, driftY: 6, travelX: 42, travelY: 92,
    phaseRad: 5.2, periodSec: 7.8, baseAlpha: 0.50, pulseAlphaBoost: 0.20, pulseScaleBoost: 0.10, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'mr', motion: 'fall-diag',
    offsetX: -72, offsetY: 120, size: 46, driftX: 14, driftY: 8, travelX: 46, travelY: 112,
    phaseRad: 1.9, periodSec: 6.4, baseAlpha: 0.58, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'mr', motion: 'fall-diag',
    offsetX: -62, offsetY: -78, size: 36, driftX: 12, driftY: 6, travelX: 38, travelY: 84,
    phaseRad: 4.1, periodSec: 8.2, baseAlpha: 0.48, pulseAlphaBoost: 0.20, pulseScaleBoost: 0.10, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'bl', motion: 'fall-diag',
    offsetX: 44, offsetY: 158, size: 44, driftX: 12, driftY: 6, travelX: 54, travelY: 88,
    phaseRad: 0.9, periodSec: 6.6, baseAlpha: 0.56, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'bc', motion: 'fall-diag',
    offsetX: -24, offsetY: 156, size: 40, driftX: 14, driftY: 6, travelX: 60, travelY: 68,
    phaseRad: 2.9, periodSec: 7.4, baseAlpha: 0.50, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.10, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'br', motion: 'fall-diag',
    offsetX: -94, offsetY: 148, size: 46, driftX: 12, driftY: 6, travelX: 48, travelY: 86,
    phaseRad: 4.7, periodSec: 5.4, baseAlpha: 0.60, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'tc', motion: 'fall-diag',
    offsetX: 128, offsetY: -20, size: 46, driftX: 16, driftY: 8, travelX: 56, travelY: 96,
    phaseRad: 0.6, periodSec: 5.2, baseAlpha: 0.0, pulseAlphaBoost: 0.56, pulseScaleBoost: 0.14, allowRotate: true, pulseOnly: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientPetal, zone: 'mr', motion: 'fall-diag',
    offsetX: -84, offsetY: 18, size: 42, driftX: 14, driftY: 8, travelX: 48, travelY: 90,
    phaseRad: 3.6, periodSec: 5.6, baseAlpha: 0.0, pulseAlphaBoost: 0.54, pulseScaleBoost: 0.14, allowRotate: true, pulseOnly: true,
  }),
]);

const SKY_AMBIENT_PRESET: readonly TableMatAmbientSlotSpec[] = Object.freeze([
  // light-soft (2)
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'tr', motion: 'breathe',
    offsetX: -90, offsetY: -54, size: 155, driftX: 12, driftY: 10,
    phaseRad: 0.5, periodSec: 9.8, baseAlpha: 0.26, pulseAlphaBoost: 0.14, pulseScaleBoost: 0.08, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'bl', motion: 'breathe',
    offsetX: 88, offsetY: 92, size: 145, driftX: 10, driftY: 8,
    phaseRad: 3.3, periodSec: 10.4, baseAlpha: 0.22, pulseAlphaBoost: 0.14, pulseScaleBoost: 0.08, allowRotate: false,
  }),
  // bubble (10 常驻 + 2 脉冲，禁旋转保高光，覆盖 8 方向)
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'tl', motion: 'rise',
    offsetX: 54, offsetY: -148, size: 54, driftX: 18, driftY: 6, travelY: 96,
    phaseRad: 0.6, periodSec: 6.4, baseAlpha: 0.60, pulseAlphaBoost: 0.24, pulseScaleBoost: 0.14, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'tc', motion: 'rise',
    offsetX: -120, offsetY: -116, size: 42, driftX: 16, driftY: 6, travelY: 78,
    phaseRad: 1.8, periodSec: 7.2, baseAlpha: 0.52, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'tr', motion: 'rise',
    offsetX: -72, offsetY: -138, size: 48, driftX: 16, driftY: 6, travelY: 90,
    phaseRad: 2.9, periodSec: 6.0, baseAlpha: 0.58, pulseAlphaBoost: 0.24, pulseScaleBoost: 0.14, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'ml', motion: 'rise',
    offsetX: 40, offsetY: 60, size: 58, driftX: 20, driftY: 8, travelY: 118,
    phaseRad: 3.7, periodSec: 7.8, baseAlpha: 0.62, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.14, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'ml', motion: 'rise',
    offsetX: 48, offsetY: -120, size: 38, driftX: 16, driftY: 6, travelY: 92,
    phaseRad: 5.1, periodSec: 8.4, baseAlpha: 0.48, pulseAlphaBoost: 0.20, pulseScaleBoost: 0.12, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'mr', motion: 'rise',
    offsetX: -46, offsetY: 40, size: 52, driftX: 18, driftY: 8, travelY: 112,
    phaseRad: 1.2, periodSec: 6.8, baseAlpha: 0.58, pulseAlphaBoost: 0.24, pulseScaleBoost: 0.14, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'mr', motion: 'rise',
    offsetX: -40, offsetY: -140, size: 40, driftX: 14, driftY: 6, travelY: 86,
    phaseRad: 4.3, periodSec: 8.8, baseAlpha: 0.46, pulseAlphaBoost: 0.20, pulseScaleBoost: 0.12, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'bl', motion: 'rise',
    offsetX: 52, offsetY: 56, size: 50, driftX: 16, driftY: 6, travelY: 102,
    phaseRad: 0.3, periodSec: 6.2, baseAlpha: 0.60, pulseAlphaBoost: 0.24, pulseScaleBoost: 0.14, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'bc', motion: 'rise',
    offsetX: 14, offsetY: 96, size: 42, driftX: 22, driftY: 6, travelY: 72,
    phaseRad: 2.5, periodSec: 7.4, baseAlpha: 0.50, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'br', motion: 'rise',
    offsetX: -54, offsetY: 52, size: 48, driftX: 16, driftY: 6, travelY: 98,
    phaseRad: 4.8, periodSec: 5.6, baseAlpha: 0.58, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.14, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'bl', motion: 'rise',
    offsetX: 90, offsetY: 44, size: 46, driftX: 18, driftY: 8, travelY: 112,
    phaseRad: 1.7, periodSec: 5.4, baseAlpha: 0.0, pulseAlphaBoost: 0.56, pulseScaleBoost: 0.16, allowRotate: false, pulseOnly: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientBubble, zone: 'br', motion: 'rise',
    offsetX: -88, offsetY: 44, size: 42, driftX: 16, driftY: 8, travelY: 106,
    phaseRad: 3.9, periodSec: 5.8, baseAlpha: 0.0, pulseAlphaBoost: 0.54, pulseScaleBoost: 0.16, allowRotate: false, pulseOnly: true,
  }),
]);

const FOREST_AMBIENT_PRESET: readonly TableMatAmbientSlotSpec[] = Object.freeze([
  // light-soft (4 枚四角林间斑驳暖光)
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'tl', motion: 'breathe',
    offsetX: 84, offsetY: -68, size: 160, driftX: 16, driftY: 14,
    phaseRad: 0.3, periodSec: 8.4, baseAlpha: 0.36, pulseAlphaBoost: 0.18, pulseScaleBoost: 0.10, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'tr', motion: 'breathe',
    offsetX: -88, offsetY: -58, size: 150, driftX: 16, driftY: 14,
    phaseRad: 2.1, periodSec: 9.2, baseAlpha: 0.32, pulseAlphaBoost: 0.18, pulseScaleBoost: 0.10, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'bl', motion: 'breathe',
    offsetX: 68, offsetY: 108, size: 138, driftX: 14, driftY: 14,
    phaseRad: 3.7, periodSec: 7.6, baseAlpha: 0.30, pulseAlphaBoost: 0.16, pulseScaleBoost: 0.09, allowRotate: false,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLightSoft, zone: 'br', motion: 'breathe',
    offsetX: -68, offsetY: 104, size: 132, driftX: 14, driftY: 14,
    phaseRad: 5.0, periodSec: 10.2, baseAlpha: 0.28, pulseAlphaBoost: 0.16, pulseScaleBoost: 0.09, allowRotate: false,
  }),
  // leaf (8 常驻覆盖 8 方向 + 2 脉冲)
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'tl', motion: 'fall-diag',
    offsetX: 48, offsetY: -44, size: 52, driftX: 14, driftY: 8, travelX: 56, travelY: 102,
    phaseRad: 0.5, periodSec: 6.4, baseAlpha: 0.62, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'tc', motion: 'fall-diag',
    offsetX: -124, offsetY: -18, size: 42, driftX: 12, driftY: 6, travelX: 46, travelY: 82,
    phaseRad: 1.7, periodSec: 7.2, baseAlpha: 0.54, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.10, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'tr', motion: 'fall-diag',
    offsetX: -112, offsetY: -22, size: 48, driftX: 14, driftY: 8, travelX: 50, travelY: 96,
    phaseRad: 2.6, periodSec: 6.0, baseAlpha: 0.58, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'ml', motion: 'fall-diag',
    offsetX: 30, offsetY: 110, size: 54, driftX: 14, driftY: 8, travelX: 44, travelY: 108,
    phaseRad: 3.4, periodSec: 7.8, baseAlpha: 0.64, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'mr', motion: 'fall-diag',
    offsetX: -72, offsetY: 96, size: 50, driftX: 14, driftY: 8, travelX: 44, travelY: 106,
    phaseRad: 1.1, periodSec: 6.8, baseAlpha: 0.60, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'bl', motion: 'fall-diag',
    offsetX: 44, offsetY: 158, size: 46, driftX: 12, driftY: 6, travelX: 50, travelY: 86,
    phaseRad: 4.3, periodSec: 8.4, baseAlpha: 0.56, pulseAlphaBoost: 0.20, pulseScaleBoost: 0.10, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'bc', motion: 'fall-diag',
    offsetX: -20, offsetY: 154, size: 38, driftX: 14, driftY: 6, travelX: 58, travelY: 66,
    phaseRad: 2.9, periodSec: 8.8, baseAlpha: 0.48, pulseAlphaBoost: 0.20, pulseScaleBoost: 0.10, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'br', motion: 'fall-diag',
    offsetX: -94, offsetY: 148, size: 48, driftX: 12, driftY: 6, travelX: 46, travelY: 84,
    phaseRad: 5.2, periodSec: 5.8, baseAlpha: 0.60, pulseAlphaBoost: 0.22, pulseScaleBoost: 0.12, allowRotate: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'tl', motion: 'fall-diag',
    offsetX: 112, offsetY: -56, size: 48, driftX: 16, driftY: 8, travelX: 60, travelY: 102,
    phaseRad: 0.8, periodSec: 5.6, baseAlpha: 0.0, pulseAlphaBoost: 0.56, pulseScaleBoost: 0.14, allowRotate: true, pulseOnly: true,
  }),
  Object.freeze({
    textureId: TABLE_MAT_TEXTURES.ambientLeaf, zone: 'mr', motion: 'fall-diag',
    offsetX: -86, offsetY: -40, size: 44, driftX: 14, driftY: 8, travelX: 48, travelY: 90,
    phaseRad: 3.9, periodSec: 6.2, baseAlpha: 0.0, pulseAlphaBoost: 0.54, pulseScaleBoost: 0.14, allowRotate: true, pulseOnly: true,
  }),
]);

const AMBIENT_PRESETS_BY_SKIN: Readonly<Record<string, readonly TableMatAmbientSlotSpec[]>> = Object.freeze({
  'sakura-linen': SAKURA_AMBIENT_PRESET,
  'cool-violet': SKY_AMBIENT_PRESET,
  'celadon-cloth': FOREST_AMBIENT_PRESET,
});

/** 返回某皮肤的 8 方向微动效固定槽配置（≤ 14 槽，同 textureId 连续分组保 2 DC 合批）。 */
export function tableMatAmbientPreset(skinId: string): readonly TableMatAmbientSlotSpec[] {
  return AMBIENT_PRESETS_BY_SKIN[skinId] ?? EMPTY_AMBIENT_PRESET;
}

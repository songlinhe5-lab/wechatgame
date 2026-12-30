/**
 * [WXG-T-1167 · TODO-AV-04] 珠面材质差异化微振动与音色微调 —— **纯数据可扩展表**。
 *
 * 键 = 现役正式珠面 `beadStyle`（`facet-4` / `matte` / `jelly` / `pearl`，真源
 * `config/bead-styles/registry.ts`）；未来新增材质只增表项，零代码分支（Q1-A）。
 * 池外 / 未知 / 原型链键一律回落 `facet-4` 恒等基准 ⇒ 默认档逐字等价现网。
 *
 * 红线：
 *  · 微信短震安全（Q3-A）：触觉只允许 `Extract<HapticKind, 'light' | 'medium'> | null`
 *    （`drivers/wechat.ts` 把其余 kind 退化为 400ms `wx.vibrateLong`，⛔ 不得进入本表）；
 *  · 倍频硬钳 `[MATERIAL_RATE_MIN, MATERIAL_PLACE_RATE_MAX]`、音量钳
 *    `[MATERIAL_VOLUME_MIN, MATERIAL_VOLUME_MAX]`（Q2-A，只调 `sfx_place`/`sfx_select`）；
 *  · 热路径零分配：解析与调制全是查表 + 数值钳位，无对象/集合构造（AGENTS §3）。
 *
 * DAG：本模块只依赖 `@wxgame/framework` 类型与 `./tuning/*`，⛔ 不得被 tuning 反向引用。
 */
import type { HapticKind } from '@wxgame/framework';
import { AMBER_BEESWAX_STYLE_ID, CELADON_CRACKLE_STYLE_ID, CERAMIC_GLAZE_STYLE_ID, FACET4_STYLE_ID, JELLY_STYLE_ID, MATTE_STYLE_ID, PEARL_STYLE_ID, WOOD_LACQUER_STYLE_ID } from './tuning/bead-style.js';
import type { AudioPlaceModulation, AudioPlaceModulator } from './tuning/audio.js';
import { IMPACT_TIER_BIG_MIN } from './tuning/motion.js';

/** WeChat `vibrateShort` 安全子集（`light`/`medium` 之外的 kind 会退化 `vibrateLong`）。 */
export type MaterialShortHapticKind = Extract<HapticKind, 'light' | 'medium'>;

/** 材质叠乘后的倍频硬上限（[WXG-T-1286 · v2.24] `jelly` 顶档 1.682 × 1.06 = 1.78292 ≤ 1.85，K-241 闭式验算。历史：v2.17 = 1.75）。 */
export const MATERIAL_PLACE_RATE_MAX = 1.85;
/** 倍频硬下限（防异常表项把音高压成哑声）。 */
export const MATERIAL_RATE_MIN = 0.75;
/** 音量钳位下界。 */
export const MATERIAL_VOLUME_MIN = 0.5;
/** 音量钳位上界（材质只可减弱，⛔ 不得越过基准响度）。 */
export const MATERIAL_VOLUME_MAX = 1.0;

/**
 * [WXG-T-1285 · spec §3.2] 单款珠面的**落座物理弹性档案**（J1-1）：非均匀挤压回弹
 * 与高光/冲击环着色档。`resolveBeadMaterialImpact` 之外不可变；未知/缺档回落 `facet-4`。
 */
export interface BeadMaterialImpactProfile {
  /** 触底挤压段 X 放大比（>1 = 横向压扁外扩）。 */
  readonly squashX: number;
  /** 触底挤压段 Y 缩比（<1 = 纵向压扁）。 */
  readonly squashY: number;
  /** 回弹段 X 反弹比（<1 = 过冲回调）。 */
  readonly reboundX: number;
  /** 回弹段 Y 反弹比（>1 = 纵向弹起）。 */
  readonly reboundY: number;
  /** 暖白高光闪 α 乘子（叠乘 `IMPACT_FLASH_ALPHA_MAX`）。 */
  readonly flashMul: number;
  /** 冲击环是否走暖金墨（`WOOD_CONTROL_INK.goldAccent`）；`false` = 珠色 `lit` 端点。 */
  readonly ringGoldTint: boolean;
  /** `[WXG-T-1489]` 吧嗒入槽微沉深度（设计 px，Y-up 负向压入凸钉槽；软质略浅、硬质利落）。 */
  readonly detentSinkPx?: number;
}

/** 单款珠面的音画反馈档案：落子/选珠两路调制 + 落子节拍触觉三量。 */
export interface BeadMaterialFeedbackProfile {
  readonly id: string;
  readonly place: Readonly<Required<AudioPlaceModulation>>;
  readonly select: Readonly<Required<AudioPlaceModulation>>;
  /** 批内过程拍触觉（`null` = 该材质过程拍静默）。 */
  readonly placeHaptic: MaterialShortHapticKind | null;
  /** 批末拍触觉（`null` = 末拍静默）。 */
  readonly lastBeatHaptic: MaterialShortHapticKind | null;
  /** 过程拍稀疏步幅：`order % stride === 0` 才震（≥1 整数）。 */
  readonly hapticBeatStride: number;
  /**
   * [WXG-T-1285 · spec §3.2] 落座物理弹性档（**可选** ⇒ 既有测试自建 profile 不报编译错）；
   * 缺省/未知材质由 `resolveBeadMaterialImpact` 回落 `facet-4` 恒等基准。
   */
  readonly impact?: Readonly<BeadMaterialImpactProfile>;
  /**
   * `[WXG-T-1350 · spec §3.4]` 落座 120ms 瞬时微光形状档：`'hole-seal'`（哑面/半透明封孔微光）|
   * `'surface-sheen'`（亮面/器物釉面扫光）；**可选** ⇒ 既有测试自建 profile 零破坏。
   */
  readonly settleGlint?: BeadSettleGlint;
  /**
   * `[WXG-T-1353 · v4.6 §2.2]` 过关烫豆融釉罩 α 峰值（**可选** ⇒ 既有测试自建 profile 零破坏）；
   * 原坯/磨砂（`facet-4` / `matte`）= `0.22`，亮面/通透/器物釉面 = `0.10`；缺省回落 `0.22`。
   */
  readonly ironGlazeAlpha?: number;
}

/** 落座瞬时微光形状档（`resolveBeadSettleGlint` 返回域）。 */
export type BeadSettleGlint = 'hole-seal' | 'surface-sheen';

const FACET4: BeadMaterialFeedbackProfile = Object.freeze({
  id: FACET4_STYLE_ID,
  place: Object.freeze({ rateMul: 1.0, volumeMul: 1.0 }),
  select: Object.freeze({ rateMul: 1.0, volumeMul: 1.0 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'light',
  hapticBeatStride: 2,
  impact: Object.freeze({ squashX: 0.90, squashY: 0.89, reboundX: 1.015, reboundY: 1.015, flashMul: 1.0, ringGoldTint: false, detentSinkPx: 1.4 }),
  settleGlint: 'hole-seal',
  ironGlazeAlpha: 0.22,
});
const MATTE: BeadMaterialFeedbackProfile = Object.freeze({
  id: MATTE_STYLE_ID,
  place: Object.freeze({ rateMul: 0.94, volumeMul: 0.92 }),
  select: Object.freeze({ rateMul: 0.95, volumeMul: 0.92 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'light',
  hapticBeatStride: 3,
  impact: Object.freeze({ squashX: 0.92, squashY: 0.92, reboundX: 1.01, reboundY: 1.01, flashMul: 0.72, ringGoldTint: false, detentSinkPx: 1.2 }),
  settleGlint: 'hole-seal',
  ironGlazeAlpha: 0.22,
});
const JELLY: BeadMaterialFeedbackProfile = Object.freeze({
  id: JELLY_STYLE_ID,
  place: Object.freeze({ rateMul: 1.06, volumeMul: 0.96 }),
  select: Object.freeze({ rateMul: 1.08, volumeMul: 0.96 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'light',
  hapticBeatStride: 1,
  impact: Object.freeze({ squashX: 1.06, squashY: 0.84, reboundX: 0.97, reboundY: 1.04, flashMul: 1.05, ringGoldTint: false, detentSinkPx: 1.0 }),
  settleGlint: 'hole-seal',
  ironGlazeAlpha: 0.10,
});
const PEARL: BeadMaterialFeedbackProfile = Object.freeze({
  id: PEARL_STYLE_ID,
  place: Object.freeze({ rateMul: 1.02, volumeMul: 0.98 }),
  select: Object.freeze({ rateMul: 1.03, volumeMul: 0.98 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'medium',
  hapticBeatStride: 2,
  impact: Object.freeze({ squashX: 0.91, squashY: 0.90, reboundX: 1.015, reboundY: 1.015, flashMul: 1.0, ringGoldTint: true, detentSinkPx: 1.3 }),
  settleGlint: 'surface-sheen',
  ironGlazeAlpha: 0.10,
});

/* 阶段 3 器物匠艺 4 款（WXG-T-1335 P3-C4 · spec §3.2）：触觉仅 light/medium，
   倍频 <= MATERIAL_PLACE_RATE_MAX(1.85)，音量 <= 1.0。 */
const WOOD_LACQUER: BeadMaterialFeedbackProfile = Object.freeze({
  id: WOOD_LACQUER_STYLE_ID,
  place: Object.freeze({ rateMul: 0.92, volumeMul: 0.94 }),
  select: Object.freeze({ rateMul: 0.93, volumeMul: 0.94 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'light',
  hapticBeatStride: 2,
  impact: Object.freeze({ squashX: 0.91, squashY: 0.91, reboundX: 1.01, reboundY: 1.01, flashMul: 0.85, ringGoldTint: false, detentSinkPx: 1.3 }),
  settleGlint: 'surface-sheen',
  ironGlazeAlpha: 0.10,
});
const CERAMIC_GLAZE: BeadMaterialFeedbackProfile = Object.freeze({
  id: CERAMIC_GLAZE_STYLE_ID,
  place: Object.freeze({ rateMul: 0.97, volumeMul: 0.95 }),
  select: Object.freeze({ rateMul: 0.98, volumeMul: 0.95 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'light',
  hapticBeatStride: 2,
  impact: Object.freeze({ squashX: 0.90, squashY: 0.90, reboundX: 1.015, reboundY: 1.015, flashMul: 0.82, ringGoldTint: false, detentSinkPx: 1.3 }),
  settleGlint: 'surface-sheen',
  ironGlazeAlpha: 0.10,
});
const CELADON_CRACKLE: BeadMaterialFeedbackProfile = Object.freeze({
  id: CELADON_CRACKLE_STYLE_ID,
  place: Object.freeze({ rateMul: 1.04, volumeMul: 0.97 }),
  select: Object.freeze({ rateMul: 1.05, volumeMul: 0.97 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'medium',
  hapticBeatStride: 2,
  impact: Object.freeze({ squashX: 0.89, squashY: 0.89, reboundX: 1.02, reboundY: 1.02, flashMul: 1.02, ringGoldTint: false, detentSinkPx: 1.5 }),
  settleGlint: 'surface-sheen',
  ironGlazeAlpha: 0.10,
});
const AMBER_BEESWAX: BeadMaterialFeedbackProfile = Object.freeze({
  id: AMBER_BEESWAX_STYLE_ID,
  place: Object.freeze({ rateMul: 1.01, volumeMul: 0.98 }),
  select: Object.freeze({ rateMul: 1.02, volumeMul: 0.98 }),
  placeHaptic: 'light',
  lastBeatHaptic: 'medium',
  hapticBeatStride: 2,
  impact: Object.freeze({ squashX: 1.03, squashY: 0.88, reboundX: 0.98, reboundY: 1.03, flashMul: 1.05, ringGoldTint: true, detentSinkPx: 1.1 }),
  settleGlint: 'surface-sheen',
  ironGlazeAlpha: 0.10,
});

/** 材质反馈唯一真源表（深冻结；新增材质 = 只加表项）。 */
export const BEAD_MATERIAL_FEEDBACK_TABLE: Readonly<Record<string, BeadMaterialFeedbackProfile>> = Object.freeze({
  [FACET4_STYLE_ID]: FACET4,
  [MATTE_STYLE_ID]: MATTE,
  [JELLY_STYLE_ID]: JELLY,
  [PEARL_STYLE_ID]: PEARL,
  [WOOD_LACQUER_STYLE_ID]: WOOD_LACQUER,
  [CERAMIC_GLAZE_STYLE_ID]: CERAMIC_GLAZE,
  [CELADON_CRACKLE_STYLE_ID]: CELADON_CRACKLE,
  [AMBER_BEESWAX_STYLE_ID]: AMBER_BEESWAX,
});

/** 池外/未知 id 的恒等回落基准 = `facet-4`（默认档逐字等价现网）。 */
export const DEFAULT_BEAD_MATERIAL_FEEDBACK: BeadMaterialFeedbackProfile =
  BEAD_MATERIAL_FEEDBACK_TABLE[FACET4_STYLE_ID]!;

/**
 * 查表解析（零分配）：⛔ 不用 `in` / 直查，`hasOwnProperty` 防 `toString`/`__proto__`/
 * `constructor` 等原型链键误命中（S1④）。
 */
export function resolveBeadMaterialFeedback(
  materialId?: string,
  table: Readonly<Record<string, BeadMaterialFeedbackProfile>> = BEAD_MATERIAL_FEEDBACK_TABLE,
): BeadMaterialFeedbackProfile {
  if (
    typeof materialId === 'string' &&
    materialId.length > 0 &&
    Object.prototype.hasOwnProperty.call(table, materialId)
  ) {
    return table[materialId]!;
  }
  return DEFAULT_BEAD_MATERIAL_FEEDBACK;
}

/** AV-03 预留调制器接线的落子实现：`(基准倍频, 材质 id) → place 调制`（基准倍频不参与查表）。 */
export const modulatePlaceByMaterial: AudioPlaceModulator = (_baseRate, materialId) =>
  resolveBeadMaterialFeedback(materialId).place;

/** `基准倍频 × rateMul` 钳至 `[MATERIAL_RATE_MIN, min(maxRate, MATERIAL_PLACE_RATE_MAX)]`；异常输入回恒等/钳基值。 */
export function applyMaterialAudioRate(baseRate: number, rateMul: number, maxRate: number = MATERIAL_PLACE_RATE_MAX): number {
  if (!Number.isFinite(baseRate) || baseRate <= 0) return 1;
  const safeMax = Number.isFinite(maxRate) && maxRate >= MATERIAL_RATE_MIN ? maxRate : MATERIAL_PLACE_RATE_MAX;
  const r = Number.isFinite(rateMul) && rateMul > 0 ? baseRate * rateMul : baseRate;
  return Math.min(Math.max(r, MATERIAL_RATE_MIN), safeMax);
}

/** `volumeMul` 钳至 `[MATERIAL_VOLUME_MIN, MATERIAL_VOLUME_MAX]`；异常输入回恒等 1。 */
export function applyMaterialVolume(volumeMul: number): number {
  if (!Number.isFinite(volumeMul) || volumeMul <= 0) return 1;
  return Math.min(Math.max(volumeMul, MATERIAL_VOLUME_MIN), MATERIAL_VOLUME_MAX);
}

/**
 * 落子节拍触觉判定（零分配）：末拍走 `lastBeatHaptic`；过程拍按 `hapticBeatStride`
 * 稀疏（`order <= 0` 恒为过程首拍 ⇒ 震）。非法步幅回落 2（facet-4 现网口径）。
 */
export function shouldVibrateOnPlaceBeat(
  order: number,
  lastInBatch: boolean,
  profile: BeadMaterialFeedbackProfile,
): MaterialShortHapticKind | null {
  if (lastInBatch) return profile.lastBeatHaptic;
  if (profile.placeHaptic === null) return null;
  const stride =
    Number.isFinite(profile.hapticBeatStride) && profile.hapticBeatStride >= 1
      ? Math.floor(profile.hapticBeatStride)
      : 2;
  return order <= 0 || order % stride === 0 ? profile.placeHaptic : null;
}

/**
 * [WXG-T-1285 · spec §3.2] 弹性档案查表解析（零分配）：未知 / 缺 `impact` /
 * 原型链键（`toString` / `__proto__` / `constructor`）一律回落 `facet-4` 的
 * 恒等基准档（S1④ 判例同 `resolveBeadMaterialFeedback`）。
 */
export function resolveBeadMaterialImpact(
  materialId?: string,
  table: Readonly<Record<string, BeadMaterialFeedbackProfile>> = BEAD_MATERIAL_FEEDBACK_TABLE,
): Readonly<BeadMaterialImpactProfile> {
  if (
    typeof materialId === 'string' &&
    materialId.length > 0 &&
    Object.prototype.hasOwnProperty.call(table, materialId)
  ) {
    const impact = table[materialId]!.impact;
    if (impact !== undefined) return impact;
  }
  return DEFAULT_BEAD_MATERIAL_FEEDBACK.impact!;
}

/**
 * `[WXG-T-1350 · spec §3.4]` 落座瞬时微光形状档查表解析（零分配）：
 * 未知 / 缺 `settleGlint` / 原型链键（`toString` / `__proto__` / `constructor`）
 * 一律回落 `'hole-seal'`（S1④ 判例同 `resolveBeadMaterialImpact`）。
 */
export function resolveBeadSettleGlint(
  materialId?: string,
  table: Readonly<Record<string, BeadMaterialFeedbackProfile>> = BEAD_MATERIAL_FEEDBACK_TABLE,
): BeadSettleGlint {
  if (
    typeof materialId === 'string' &&
    materialId.length > 0 &&
    Object.prototype.hasOwnProperty.call(table, materialId)
  ) {
    const glint = table[materialId]!.settleGlint;
    if (glint === 'hole-seal' || glint === 'surface-sheen') return glint;
  }
  return 'hole-seal';
}

/**
 * `[WXG-T-1353 · v4.6 §2.2]` 过关烫豆融釉罩 α 查表解析（零分配）：
 * 未知 / 缺 `ironGlazeAlpha` / 非有限数 / 原型链键（`toString` / `__proto__` / `constructor`）
 * 一律回落 `0.22`（`facet-4` 原坯基准）。
 */
export function resolveBeadIronGlazeAlpha(
  materialId?: string,
  table: Readonly<Record<string, BeadMaterialFeedbackProfile>> = BEAD_MATERIAL_FEEDBACK_TABLE,
): number {
  if (
    typeof materialId === 'string' &&
    materialId.length > 0 &&
    Object.prototype.hasOwnProperty.call(table, materialId)
  ) {
    const a = table[materialId]!.ironGlazeAlpha;
    if (typeof a === 'number' && Number.isFinite(a)) return a;
  }
  return 0.22;
}

/**
 * [WXG-T-1285 · spec §3.2] 批量落座**阶梯短震**判定（零分配）：
 * 大批（`batchSize >= IMPACT_TIER_BIG_MIN`）末拍在 `profile.lastBeatHaptic !== null`
 * 时升格 `'medium'`（严守 `MaterialShortHapticKind`，⛔ 绝不输出 `heavy`）；
 * 其余（小/中批与全部过程拍）委托 `shouldVibrateOnPlaceBeat` ⇒ 与现网 100% 恒等。
 */
export function hapticForBatchImpact(
  order: number,
  lastInBatch: boolean,
  batchSize: number,
  profile: BeadMaterialFeedbackProfile,
): MaterialShortHapticKind | null {
  if (
    lastInBatch &&
    Number.isFinite(batchSize) &&
    batchSize >= IMPACT_TIER_BIG_MIN &&
    profile.lastBeatHaptic !== null
  ) {
    return 'medium';
  }
  return shouldVibrateOnPlaceBeat(order, lastInBatch, profile);
}

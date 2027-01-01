/**
 * 《千面拼豆》GPU 光效主题清单契约与 2×2 标准合图规范（引擎无关纯 TS，`games/beads/src/`）。
 * 遵循 L2/L3/L4：零 cc/DOM/wx 依赖、零 Math.random()、冻结静态常量。
 */

import type { VfxThemeId } from './vfx-events.js';

export type VfxAtlasQuadrant = 'softGlow' | 'primarySprite' | 'secondarySprite' | 'sparkle';

export type VfxAtlas8Slot =
  | VfxAtlasQuadrant
  | 'steamPuff'
  | 'ribbonBrush'
  | 'frostCrystal'
  | 'foilRibbon';

export type VfxParticlePresetKey =
  | 'impact'
  | 'flight-trail'
  | 'combo-burst'
  | 'color-wave'
  | 'iron-steam'
  | 'victory-finale';

export type VfxFinaleTemplate = 'burst-confetti' | 'ambient-rain' | 'radial-bloom';

export interface VfxAtlasRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const VFX_ATLAS_SIZE_PX = 256 as const;
export const VFX_ATLAS_8_WIDTH_PX = 512 as const;
export const VFX_ATLAS_8_HEIGHT_PX = 256 as const;
export const VFX_LUT_WIDTH_PX = 64 as const;
export const VFX_LUT_HEIGHT_PX = 4 as const;

export const VFX_ATLAS_QUADRANTS: Readonly<Record<VfxAtlasQuadrant, VfxAtlasRect>> = Object.freeze({
  softGlow: Object.freeze({ x: 0, y: 0, w: 128, h: 128 }),
  primarySprite: Object.freeze({ x: 128, y: 0, w: 128, h: 128 }),
  secondarySprite: Object.freeze({ x: 0, y: 128, w: 128, h: 128 }),
  sparkle: Object.freeze({ x: 128, y: 128, w: 128, h: 128 }),
});

export const VFX_ATLAS_8_SLOTS: Readonly<Record<VfxAtlas8Slot, VfxAtlasRect>> = Object.freeze({
  softGlow: Object.freeze({ x: 0, y: 0, w: 128, h: 128 }),
  primarySprite: Object.freeze({ x: 128, y: 0, w: 128, h: 128 }),
  secondarySprite: Object.freeze({ x: 256, y: 0, w: 128, h: 128 }),
  sparkle: Object.freeze({ x: 384, y: 0, w: 128, h: 128 }),
  steamPuff: Object.freeze({ x: 0, y: 128, w: 128, h: 128 }),
  ribbonBrush: Object.freeze({ x: 128, y: 128, w: 128, h: 128 }),
  frostCrystal: Object.freeze({ x: 256, y: 128, w: 128, h: 128 }),
  foilRibbon: Object.freeze({ x: 384, y: 128, w: 128, h: 128 }),
});

export const VFX_THEME_BUNDLE_BUDGET_BYTES = Object.freeze({
  classic: 52 * 1024,
  'window-sakura': 50 * 1024,
  hardCap: 60 * 1024,
} as const);

export const VFX_PARTICLE_POOL_CAPS = Object.freeze({
  burst: 6,
  trail: 2,
  finale: 1,
} as const);

export const VFX_PARTICLE_PRESET_KEYS: readonly VfxParticlePresetKey[] = Object.freeze([
  'impact',
  'flight-trail',
  'combo-burst',
  'color-wave',
  'iron-steam',
  'victory-finale',
] as const);

export interface VfxRingProfile {
  readonly tintHex: string;
  readonly ringWidth: number;
  readonly softness: number;
  readonly dissolveStrength: number;
}

export interface VfxRimProfile {
  readonly tintHex: string;
  readonly secondaryHex: string;
  readonly flowSpeed: number;
  readonly bandWidth: number;
}

export interface VfxThemePalette {
  readonly primaryHex: string;
  readonly accentHex: string;
  readonly secondaryHex: string;
  readonly flashHex: string;
  readonly steamA: string;
  readonly steamB: string;
  readonly rimWarmHex: string;
}

export interface VfxParticlePresetSpec {
  readonly plistPath: string;
  readonly quadrant: VfxAtlasQuadrant;
  readonly slot8?: VfxAtlas8Slot;
  readonly maxParticlesT3: number;
}

export interface VfxThemeManifest {
  readonly schemaVersion: 1;
  readonly themeId: VfxThemeId;
  readonly bundleName: string;
  readonly atlasPath: string;
  readonly atlas8Path?: string;
  readonly catPawPath?: string;
  readonly lutRampPath?: string;
  readonly finaleTemplate: VfxFinaleTemplate;
  readonly ringProfile: VfxRingProfile;
  readonly rimProfile: VfxRimProfile;
  readonly palette?: VfxThemePalette;
  readonly presets: Readonly<Record<VfxParticlePresetKey, VfxParticlePresetSpec>>;
}

const DEFAULT_CLASSIC_PALETTE: VfxThemePalette = Object.freeze({
  primaryHex: '#E5A62E',
  accentHex: '#F0B642',
  secondaryHex: '#BD7D40',
  flashHex: '#FFF7E6',
  steamA: '#DFC8A6',
  steamB: '#F2E5CE',
  rimWarmHex: '#C87628',
});

const DEFAULT_SAKURA_PALETTE: VfxThemePalette = Object.freeze({
  primaryHex: '#FF9EB8',
  accentHex: '#FFB7CE',
  secondaryHex: '#E87A9E',
  flashHex: '#FFF5F8',
  steamA: '#F5DCE6',
  steamB: '#FFF0F5',
  rimWarmHex: '#E86E95',
});

export const DEFAULT_CLASSIC_MANIFEST: VfxThemeManifest = Object.freeze({
  schemaVersion: 1,
  themeId: 'classic',
  bundleName: 'vfx-classic',
  atlasPath: 'atlas_256',
  atlas8Path: 'atlas_classic_512x256',
  catPawPath: 'cat_paw_64',
  lutRampPath: 'lut_ramp_64x4',
  finaleTemplate: 'burst-confetti',
  ringProfile: Object.freeze({
    tintHex: '#D99438',
    ringWidth: 0.14,
    softness: 0.06,
    dissolveStrength: 0.52,
  }),
  rimProfile: Object.freeze({
    tintHex: '#D98E34',
    secondaryHex: '#FFF6E2',
    flowSpeed: 0.36,
    bandWidth: 0.06,
  }),
  palette: DEFAULT_CLASSIC_PALETTE,
  presets: Object.freeze({
    impact: Object.freeze({ plistPath: 'particles/impact', quadrant: 'primarySprite', slot8: 'primarySprite', maxParticlesT3: 18 }),
    'flight-trail': Object.freeze({ plistPath: 'particles/flight-trail', quadrant: 'sparkle', slot8: 'sparkle', maxParticlesT3: 12 }),
    'combo-burst': Object.freeze({ plistPath: 'particles/combo-burst', quadrant: 'sparkle', slot8: 'sparkle', maxParticlesT3: 28 }),
    'color-wave': Object.freeze({ plistPath: 'particles/color-wave', quadrant: 'softGlow', slot8: 'sparkle', maxParticlesT3: 24 }),
    'iron-steam': Object.freeze({ plistPath: 'particles/iron-steam', quadrant: 'secondarySprite', slot8: 'steamPuff', maxParticlesT3: 32 }),
    'victory-finale': Object.freeze({ plistPath: 'particles/victory-finale', quadrant: 'primarySprite', slot8: 'foilRibbon', maxParticlesT3: 64 }),
  }),
});

export const DEFAULT_SAKURA_MANIFEST: VfxThemeManifest = Object.freeze({
  schemaVersion: 1,
  themeId: 'window-sakura',
  bundleName: 'vfx-sakura',
  atlasPath: 'atlas_256',
  atlas8Path: 'atlas_sakura_512x256',
  lutRampPath: 'lut_ramp_64x4',
  finaleTemplate: 'ambient-rain',
  ringProfile: Object.freeze({
    tintHex: '#FF9EB8',
    ringWidth: 0.16,
    softness: 0.11,
    dissolveStrength: 0.58,
  }),
  rimProfile: Object.freeze({
    tintHex: '#FF8FAB',
    secondaryHex: '#FFE3EC',
    flowSpeed: 0.28,
    bandWidth: 0.065,
  }),
  palette: DEFAULT_SAKURA_PALETTE,
  presets: Object.freeze({
    impact: Object.freeze({ plistPath: 'particles/impact', quadrant: 'primarySprite', slot8: 'primarySprite', maxParticlesT3: 22 }),
    'flight-trail': Object.freeze({ plistPath: 'particles/flight-trail', quadrant: 'secondarySprite', slot8: 'secondarySprite', maxParticlesT3: 14 }),
    'combo-burst': Object.freeze({ plistPath: 'particles/combo-burst', quadrant: 'primarySprite', slot8: 'sparkle', maxParticlesT3: 32 }),
    'color-wave': Object.freeze({ plistPath: 'particles/color-wave', quadrant: 'softGlow', slot8: 'sparkle', maxParticlesT3: 28 }),
    'iron-steam': Object.freeze({ plistPath: 'particles/iron-steam', quadrant: 'sparkle', slot8: 'steamPuff', maxParticlesT3: 32 }),
    'victory-finale': Object.freeze({ plistPath: 'particles/victory-finale', quadrant: 'secondarySprite', slot8: 'secondarySprite', maxParticlesT3: 72 }),
  }),
});

const VALID_THEME_IDS: ReadonlySet<string> = new Set<VfxThemeId>(['classic', 'window-sakura']);
const VALID_QUADRANTS: ReadonlySet<string> = new Set<VfxAtlasQuadrant>([
  'softGlow', 'primarySprite', 'secondarySprite', 'sparkle',
]);
const VALID_ATLAS_8_SLOTS: ReadonlySet<string> = new Set<VfxAtlas8Slot>([
  'softGlow', 'primarySprite', 'secondarySprite', 'sparkle',
  'steamPuff', 'ribbonBrush', 'frostCrystal', 'foilRibbon',
]);
const VALID_FINALE_TEMPLATES: ReadonlySet<string> = new Set<VfxFinaleTemplate>([
  'burst-confetti', 'ambient-rain', 'radial-bloom',
]);
const PALETTE_KEYS: readonly (keyof VfxThemePalette)[] = Object.freeze([
  'primaryHex', 'accentHex', 'secondaryHex', 'flashHex', 'steamA', 'steamB', 'rimWarmHex',
]);
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function isFiniteRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

/** 将任意历史/未知主题 ID（含旧版 starlight/celadon/neon）无损回退至一期双主题之一。 */
export function resolveActiveVfxThemeId(rawId: string | null | undefined): VfxThemeId {
  return rawId === 'window-sakura' ? 'window-sakura' : 'classic';
}

export function getDefaultVfxThemeManifest(themeId: VfxThemeId): VfxThemeManifest {
  return themeId === 'window-sakura' ? DEFAULT_SAKURA_MANIFEST : DEFAULT_CLASSIC_MANIFEST;
}

/** 读取主题语义色板；若 manifest 省略 `palette`，按主题 ID 回退至内置默认色板。 */
export function resolveVfxThemePalette(manifest: VfxThemeManifest): VfxThemePalette {
  if (manifest.palette) return manifest.palette;
  return manifest.themeId === 'window-sakura' ? DEFAULT_SAKURA_PALETTE : DEFAULT_CLASSIC_PALETTE;
}

/** 校验 `theme-manifest.json` 原始对象是否符合固定框架 v1 契约。 */
export function validateVfxThemeManifest(
  raw: unknown,
): { ok: true; value: VfxThemeManifest } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['manifest must be a non-null object'] };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  if (typeof obj.themeId !== 'string' || !VALID_THEME_IDS.has(obj.themeId)) {
    errors.push('themeId must be "classic" or "window-sakura"');
  }
  if (typeof obj.bundleName !== 'string' || obj.bundleName.trim().length === 0) {
    errors.push('bundleName must be a non-empty string');
  }
  if (typeof obj.atlasPath !== 'string' || obj.atlasPath.trim().length === 0) {
    errors.push('atlasPath must be a non-empty string');
  }
  for (const optPath of ['atlas8Path', 'catPawPath', 'lutRampPath'] as const) {
    const val = obj[optPath];
    if (val !== undefined && (typeof val !== 'string' || val.trim().length === 0)) {
      errors.push(`${optPath} must be a non-empty string when provided`);
    }
  }
  if (typeof obj.finaleTemplate !== 'string' || !VALID_FINALE_TEMPLATES.has(obj.finaleTemplate)) {
    errors.push('finaleTemplate must be burst-confetti, ambient-rain, or radial-bloom');
  }

  const ring = obj.ringProfile as Record<string, unknown> | undefined;
  if (!ring || typeof ring !== 'object') {
    errors.push('ringProfile is required');
  } else {
    if (typeof ring.tintHex !== 'string' || !HEX_COLOR_RE.test(ring.tintHex)) errors.push('ringProfile.tintHex invalid');
    if (!isFiniteRange(ring.ringWidth, 0.02, 0.5)) errors.push('ringProfile.ringWidth out of [0.02, 0.5]');
    if (!isFiniteRange(ring.softness, 0.01, 0.4)) errors.push('ringProfile.softness out of [0.01, 0.4]');
    if (!isFiniteRange(ring.dissolveStrength, 0, 1)) errors.push('ringProfile.dissolveStrength out of [0, 1]');
  }

  const rim = obj.rimProfile as Record<string, unknown> | undefined;
  if (!rim || typeof rim !== 'object') {
    errors.push('rimProfile is required');
  } else {
    if (typeof rim.tintHex !== 'string' || !HEX_COLOR_RE.test(rim.tintHex)) errors.push('rimProfile.tintHex invalid');
    if (typeof rim.secondaryHex !== 'string' || !HEX_COLOR_RE.test(rim.secondaryHex)) errors.push('rimProfile.secondaryHex invalid');
    if (!isFiniteRange(rim.flowSpeed, 0.05, 3)) errors.push('rimProfile.flowSpeed out of [0.05, 3]');
    if (!isFiniteRange(rim.bandWidth, 0.01, 0.3)) errors.push('rimProfile.bandWidth out of [0.01, 0.3]');
  }

  if (obj.palette !== undefined) {
    const pal = obj.palette as Record<string, unknown> | null;
    if (!pal || typeof pal !== 'object') {
      errors.push('palette must be an object when provided');
    } else {
      for (let i = 0; i < PALETTE_KEYS.length; i++) {
        const pk = PALETTE_KEYS[i];
        if (typeof pal[pk] !== 'string' || !HEX_COLOR_RE.test(pal[pk] as string)) {
          errors.push(`palette.${pk} invalid`);
        }
      }
    }
  }

  const presets = obj.presets as Record<string, unknown> | undefined;
  if (!presets || typeof presets !== 'object') {
    errors.push('presets is required');
  } else {
    for (let i = 0; i < VFX_PARTICLE_PRESET_KEYS.length; i++) {
      const key = VFX_PARTICLE_PRESET_KEYS[i];
      const spec = presets[key] as Record<string, unknown> | undefined;
      if (!spec || typeof spec !== 'object') {
        errors.push(`presets.${key} is required`);
        continue;
      }
      if (typeof spec.plistPath !== 'string' || spec.plistPath.trim().length === 0) {
        errors.push(`presets.${key}.plistPath invalid`);
      }
      if (typeof spec.quadrant !== 'string' || !VALID_QUADRANTS.has(spec.quadrant)) {
        errors.push(`presets.${key}.quadrant invalid`);
      }
      if (spec.slot8 !== undefined && (typeof spec.slot8 !== 'string' || !VALID_ATLAS_8_SLOTS.has(spec.slot8))) {
        errors.push(`presets.${key}.slot8 invalid`);
      }
      if (!isFiniteRange(spec.maxParticlesT3, 1, 160)) {
        errors.push(`presets.${key}.maxParticlesT3 out of [1, 160]`);
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: raw as VfxThemeManifest };
}

/** 四大光学材质族：高反切面 / 半透胶冻 / 温润釉光 / 哑光器物。 */
export type ImpactMaterialFamily = 'facet' | 'jelly' | 'glaze' | 'matte';

/** 单款珠面的微距光学卡扣落子参数档案（全冻结静态对象，热路径零分配）。 */
export interface ImpactMaterialProfile {
  readonly family: ImpactMaterialFamily;
  readonly ringScale: number;
  readonly ringDurMs: number;
  readonly ringPeakAlpha: number;
  readonly useFrostRing: boolean;
  readonly causticAlpha: number;
  readonly causticScale: number;
  readonly causticDurMs: number;
  readonly accentStar: boolean;
  readonly pinpointSparkle: boolean;
  readonly chipCountBase: number;
  readonly chipSizeMin: number;
  readonly chipSizeMax: number;
  readonly chipSpeedMul: number;
  readonly chipDurMs: number;
  readonly chipGravity: number;
  readonly mutedSpecular: boolean;
}

const IMPACT_MAT_FACET: ImpactMaterialProfile = Object.freeze({
  family: 'facet', ringScale: 1.66, ringDurMs: 155, ringPeakAlpha: 1.0,
  useFrostRing: false, causticAlpha: 0, causticScale: 1, causticDurMs: 0,
  accentStar: true, pinpointSparkle: false,
  chipCountBase: 3, chipSizeMin: 9, chipSizeMax: 15, chipSpeedMul: 1.18, chipDurMs: 175, chipGravity: 26,
  mutedSpecular: false,
});
const IMPACT_MAT_JELLY: ImpactMaterialProfile = Object.freeze({
  family: 'jelly', ringScale: 1.66, ringDurMs: 175, ringPeakAlpha: 0.94,
  useFrostRing: false, causticAlpha: 0.78, causticScale: 1.62, causticDurMs: 165,
  accentStar: false, pinpointSparkle: false,
  chipCountBase: 2, chipSizeMin: 9, chipSizeMax: 15, chipSpeedMul: 0.88, chipDurMs: 195, chipGravity: -38,
  mutedSpecular: false,
});
const IMPACT_MAT_GLAZE: ImpactMaterialProfile = Object.freeze({
  family: 'glaze', ringScale: 1.66, ringDurMs: 168, ringPeakAlpha: 0.95,
  useFrostRing: false, causticAlpha: 0, causticScale: 1, causticDurMs: 0,
  accentStar: false, pinpointSparkle: true,
  chipCountBase: 2, chipSizeMin: 9, chipSizeMax: 15, chipSpeedMul: 0.98, chipDurMs: 180, chipGravity: 10,
  mutedSpecular: false,
});
const IMPACT_MAT_CELADON: ImpactMaterialProfile = Object.freeze({
  family: 'glaze', ringScale: 1.66, ringDurMs: 170, ringPeakAlpha: 0.96,
  useFrostRing: true, causticAlpha: 0, causticScale: 1, causticDurMs: 0,
  accentStar: false, pinpointSparkle: true,
  chipCountBase: 2, chipSizeMin: 9, chipSizeMax: 15, chipSpeedMul: 0.98, chipDurMs: 180, chipGravity: 10,
  mutedSpecular: false,
});
const IMPACT_MAT_MATTE: ImpactMaterialProfile = Object.freeze({
  family: 'matte', ringScale: 1.62, ringDurMs: 155, ringPeakAlpha: 0.93,
  useFrostRing: false, causticAlpha: 0, causticScale: 1, causticDurMs: 0,
  accentStar: false, pinpointSparkle: false,
  chipCountBase: 2, chipSizeMin: 8, chipSizeMax: 13, chipSpeedMul: 0.84, chipDurMs: 165, chipGravity: 42,
  mutedSpecular: true,
});

/** 8 款现役珠面（含 `-holeless`）→ 四大光学材质族落子档案（零分配，未知回落 facet-4）。 */
export function resolveImpactMaterialProfile(beadStyle: string): ImpactMaterialProfile {
  const key = beadStyle && beadStyle.endsWith('-holeless') ? beadStyle.slice(0, -9) : beadStyle;
  if (key === 'jelly' || key === 'amber-beeswax') return IMPACT_MAT_JELLY;
  if (key === 'celadon-crackle') return IMPACT_MAT_CELADON;
  if (key === 'pearl' || key === 'ceramic-glaze') return IMPACT_MAT_GLAZE;
  if (key === 'matte' || key === 'wood-lacquer') return IMPACT_MAT_MATTE;
  return IMPACT_MAT_FACET;
}

/** 单颗 / 批量过程豆 / 批量尾豆定音 的落子乐句节奏方案（全冻结静态对象）。 */
export interface ImpactBatchPlan {
  readonly ringScaleMul: number;
  readonly ringDurMs: number;
  readonly ringAlphaMul: number;
  readonly emitChips: boolean;
  readonly chipTarget: number;
  readonly finisherDoubleRing: boolean;
  readonly finisherStar: boolean;
  readonly emitNeighborEcho: boolean;
}

const IMPACT_PLAN_SINGLE: ImpactBatchPlan = Object.freeze({
  ringScaleMul: 1.0, ringDurMs: 0, ringAlphaMul: 1.0,
  emitChips: true, chipTarget: 0, finisherDoubleRing: false, finisherStar: false, emitNeighborEcho: true,
});
const IMPACT_PLAN_SINGLE_SKIP: ImpactBatchPlan = Object.freeze({
  ringScaleMul: 0.94, ringDurMs: 0, ringAlphaMul: 0.88,
  emitChips: true, chipTarget: 2, finisherDoubleRing: false, finisherStar: false, emitNeighborEcho: true,
});
const IMPACT_PLAN_MID: ImpactBatchPlan = Object.freeze({
  ringScaleMul: 0.88, ringDurMs: 110, ringAlphaMul: 0.78,
  emitChips: false, chipTarget: 0, finisherDoubleRing: false, finisherStar: false, emitNeighborEcho: true,
});
const IMPACT_PLAN_MID_SKIP: ImpactBatchPlan = Object.freeze({
  ringScaleMul: 0.88, ringDurMs: 110, ringAlphaMul: 0.78,
  emitChips: false, chipTarget: 0, finisherDoubleRing: false, finisherStar: false, emitNeighborEcho: false,
});
const IMPACT_PLAN_FINISHER: ImpactBatchPlan = Object.freeze({
  ringScaleMul: 0.88, ringDurMs: 110, ringAlphaMul: 0.78,
  emitChips: false, chipTarget: 0, finisherDoubleRing: false, finisherStar: false, emitNeighborEcho: true,
});
const IMPACT_PLAN_FINISHER_SKIP: ImpactBatchPlan = Object.freeze({
  ringScaleMul: 0.88, ringDurMs: 110, ringAlphaMul: 0.78,
  emitChips: false, chipTarget: 0, finisherDoubleRing: false, finisherStar: false, emitNeighborEcho: false,
});

/** 根据批大小与是否尾豆解析「清脆珠链 + 尾豆定音」方案（零分配）。 */
export function resolveImpactBatchPlan(beadCount: number, isFinisher: boolean, skipSecondary: boolean): ImpactBatchPlan {
  if (beadCount <= 1) return skipSecondary ? IMPACT_PLAN_SINGLE_SKIP : IMPACT_PLAN_SINGLE;
  if (!isFinisher) return skipSecondary ? IMPACT_PLAN_MID_SKIP : IMPACT_PLAN_MID;
  return skipSecondary ? IMPACT_PLAN_FINISHER_SKIP : IMPACT_PLAN_FINISHER;
}

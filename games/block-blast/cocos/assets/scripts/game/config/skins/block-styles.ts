/**
 * 方块材质（Block Style）纯数据注册表（参考 `beads` 的材质四维档案）。
 *
 * 每套材质同时绑定：7 色色板 + 倒角高光/阴影参数 + 物理弹性档案 + 音色倍频 + 微信短震安全档。
 * 触觉严守 `light | medium`（避免退化为 400ms 长震）。
 */

import type { HapticKind } from '../../../framework/index';

export type BlockStyleId = 'jelly' | 'celadon' | 'wood';
export type SafeShortHaptic = Extract<HapticKind, 'light' | 'medium'>;

export const DEFAULT_BLOCK_STYLE_ID: BlockStyleId = 'jelly';

export const BLOCK_STYLE_IDS: readonly BlockStyleId[] = Object.freeze([
  'jelly',
  'celadon',
  'wood',
]);

export interface BlockMaterialImpact {
  readonly squashX: number;
  readonly squashY: number;
  readonly reboundX: number;
  readonly reboundY: number;
}

export interface BlockStyleProfile {
  readonly id: BlockStyleId;
  readonly label: string;
  /** 索引 0 为空格回落色，1..7 为 7 种核心方块色。 */
  readonly pieceColors: readonly string[];
  /** 底部厚实阴影带颜色（索引 1..7 对应 7 色）。 */
  readonly bottomShadeColors: readonly string[];
  /** 浅色桌垫混搭时的深色描边补偿色（索引 1..7）。 */
  readonly lightSurfaceStrokeColors: readonly string[];
  /** 顶部高光条颜色与透明度。 */
  readonly topHighlightColor: string;
  readonly topHighlightAlpha: number;
  /** 底部厚度占比（相对单格边长）。 */
  readonly bottomLipRatio: number;
  /** 圆角占比（相对单格边长）。 */
  readonly radiusRatio: number;
  /** 色盲友好居中几何微纹颜色与透明度（默认常开 0.24~0.28）。 */
  readonly patternColor: string;
  readonly patternAlpha: number;
  /** 落位非均匀挤压回弹档案。 */
  readonly impact: Readonly<BlockMaterialImpact>;
  /** 音色倍频与音量微调（供下阶段阶梯音效复用）。 */
  readonly audioRateMul: number;
  readonly audioVolumeMul: number;
  /** 微信短震安全档。 */
  readonly placeHaptic: SafeShortHaptic;
  readonly clearHaptic: SafeShortHaptic;
}

const JELLY_STYLE: BlockStyleProfile = Object.freeze({
  id: 'jelly',
  label: '清透果冻',
  pieceColors: Object.freeze([
    '#163B4D',
    '#FF5D6C', // 1 珊瑚红
    '#FF9B3D', // 2 琥珀橙
    '#FFD84D', // 3 曜石黄
    '#2CE0A4', // 4 薄荷绿
    '#39C8FF', // 5 晴空青
    '#4D7BFF', // 6 钴蓝
    '#B06CFF', // 7 莓紫
  ]),
  bottomShadeColors: Object.freeze([
    '#132342',
    '#C93646',
    '#C96E18',
    '#CCA01B',
    '#14A876',
    '#1593C7',
    '#2952CC',
    '#7D3ECC',
  ]),
  lightSurfaceStrokeColors: Object.freeze([
    '#132342',
    '#B82B3A',
    '#B35D0E',
    '#A87D0D',
    '#0E875E',
    '#0F75A1',
    '#1E40A8',
    '#662EB0',
  ]),
  topHighlightColor: '#FFFFFF',
  topHighlightAlpha: 0.36,
  bottomLipRatio: 0.14,
  radiusRatio: 0.22,
  patternColor: '#FFFFFF',
  patternAlpha: 0.26,
  impact: Object.freeze({ squashX: 1.06, squashY: 0.84, reboundX: 0.97, reboundY: 1.04 }),
  audioRateMul: 1.06,
  audioVolumeMul: 0.96,
  placeHaptic: 'light',
  clearHaptic: 'medium',
});

const CELADON_STYLE: BlockStyleProfile = Object.freeze({
  id: 'celadon',
  label: '青瓷釉面',
  pieceColors: Object.freeze([
    '#DCE6E3',
    '#D14949', // 1 朱砂
    '#DE7A35', // 2 杏橘
    '#D1A32C', // 3 银杏
    '#2B8A67', // 4 翠玉
    '#1E7FA3', // 5 霁青
    '#2E54A3', // 6 青花
    '#7C4DA3', // 7 芋紫
  ]),
  bottomShadeColors: Object.freeze([
    '#B3C4BF',
    '#9E2F2F',
    '#A8541A',
    '#9C7514',
    '#1B6348',
    '#115B78',
    '#1D3975',
    '#563175',
  ]),
  lightSurfaceStrokeColors: Object.freeze([
    '#8FA69F',
    '#8C2626',
    '#8F4412',
    '#85600E',
    '#16543D',
    '#0E4B63',
    '#183063',
    '#4A2966',
  ]),
  topHighlightColor: '#F7FCFA',
  topHighlightAlpha: 0.42,
  bottomLipRatio: 0.12,
  radiusRatio: 0.18,
  patternColor: '#F7FCFA',
  patternAlpha: 0.24,
  impact: Object.freeze({ squashX: 0.9, squashY: 0.9, reboundX: 1.02, reboundY: 1.02 }),
  audioRateMul: 1.04,
  audioVolumeMul: 0.97,
  placeHaptic: 'light',
  clearHaptic: 'medium',
});

const WOOD_STYLE: BlockStyleProfile = Object.freeze({
  id: 'wood',
  label: '温润木块',
  pieceColors: Object.freeze([
    '#EFE5D4',
    '#C9523E', // 1 陶土红
    '#D9772B', // 2 柿橙
    '#C99A2E', // 3 蜂蜜黄
    '#4E8F5B', // 4 抹茶绿
    '#2E7D8B', // 5 鸦青
    '#3F5C99', // 6 靛蓝
    '#874D7E', // 7 梅紫
  ]),
  bottomShadeColors: Object.freeze([
    '#CEBA9B',
    '#943525',
    '#A35114',
    '#946E16',
    '#33663E',
    '#1B5763',
    '#283E6E',
    '#5E3057',
  ]),
  lightSurfaceStrokeColors: Object.freeze([
    '#AD9776',
    '#7D2B1D',
    '#8A420E',
    '#7D5B10',
    '#285231',
    '#144650',
    '#1F3259',
    '#4D2547',
  ]),
  topHighlightColor: '#FFF7E8',
  topHighlightAlpha: 0.28,
  bottomLipRatio: 0.16,
  radiusRatio: 0.14,
  patternColor: '#FFF7E8',
  patternAlpha: 0.24,
  impact: Object.freeze({ squashX: 0.92, squashY: 0.91, reboundX: 1.01, reboundY: 1.01 }),
  audioRateMul: 0.92,
  audioVolumeMul: 0.94,
  placeHaptic: 'light',
  clearHaptic: 'light',
});

export const BLOCK_STYLE_TABLE: Readonly<Record<BlockStyleId, BlockStyleProfile>> = Object.freeze({
  jelly: JELLY_STYLE,
  celadon: CELADON_STYLE,
  wood: WOOD_STYLE,
});

export function resolveBlockStyle(styleId?: string): BlockStyleProfile {
  if (
    typeof styleId === 'string' &&
    styleId.length > 0 &&
    Object.prototype.hasOwnProperty.call(BLOCK_STYLE_TABLE, styleId)
  ) {
    return BLOCK_STYLE_TABLE[styleId as BlockStyleId];
  }
  return BLOCK_STYLE_TABLE[DEFAULT_BLOCK_STYLE_ID];
}

export function nextBlockStyleId(current: BlockStyleId): BlockStyleId {
  const idx = BLOCK_STYLE_IDS.indexOf(current);
  return BLOCK_STYLE_IDS[(idx + 1) % BLOCK_STYLE_IDS.length] ?? DEFAULT_BLOCK_STYLE_ID;
}

/**
 * 生成载荷唯一 runtime 入口（WXG-T-1370）：
 * 仅纯转发 levels-data / palettes-data / audioAssets 公开导出，零业务逻辑、零副作用。
 */
export {
  LEVELS_DATA,
  type BeadsLevelRaw,
  type LevelsData,
} from './levels-data.js';
export {
  PALETTES,
  BRANDS,
  getBeadBrand,
  type BeadsPaletteEntry,
  type BeadBrand,
} from './palettes-data.js';
export {
  AUDIO_ASSETS,
  AUDIO_ASSET_SIZES,
  AUDIO_ASSET_DURATIONS_MS,
} from './audioAssets.js';

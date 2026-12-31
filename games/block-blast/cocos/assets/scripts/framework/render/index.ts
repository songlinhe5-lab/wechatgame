/**
 * L2 Render Subsystem — render model builders, viewport, container validation, and pipeline
 * (`@wxgame/framework/render`).
 */

export * from '../contracts/render';
export { RenderModelBuilder, polygonVertices } from '../core/render/render-model';
export { Viewport } from '../core/render/viewport';
export { checkUiContainerOrder } from '../core/render/ui-container-order';
export { RenderPipeline, type RenderPipelineOptions } from './render-pipeline';
export { BakeLru, type BakeLruOptions } from '../core/bake/bake-lru';
export {
  BakeCacheCounters,
  DEFAULT_BAKE_BUDGET_BYTES,
  LOW_MEMORY_BAKE_BUDGET_BYTES,
  estimateTextureSize,
} from '../core/bake/bake-budget';
export { tintFx, tintFxBase } from '../core/bake/tint-composite';
export {
  frostFx,
  frostGrayFx,
  grayFx,
  grayWipeFx,
} from '../core/bake/gray-fx';

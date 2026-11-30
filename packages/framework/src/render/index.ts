/**
 * L2 Render Subsystem — render model builders, viewport, container validation, and pipeline
 * (`@wxgame/framework/render`).
 */

export * from '../contracts/render.js';
export { RenderModelBuilder, polygonVertices } from '../core/render/render-model.js';
export { Viewport } from '../core/render/viewport.js';
export { checkUiContainerOrder } from '../core/render/ui-container-order.js';
export { RenderPipeline, type RenderPipelineOptions } from './render-pipeline.js';
export { BakeLru, type BakeLruOptions } from '../core/bake/bake-lru.js';
export {
  BakeCacheCounters,
  DEFAULT_BAKE_BUDGET_BYTES,
  LOW_MEMORY_BAKE_BUDGET_BYTES,
  estimateTextureSize,
} from '../core/bake/bake-budget.js';
export { tintFx, tintFxBase } from '../core/bake/tint-composite.js';
export {
  frostFx,
  frostGrayFx,
  grayFx,
  grayWipeFx,
} from '../core/bake/gray-fx.js';

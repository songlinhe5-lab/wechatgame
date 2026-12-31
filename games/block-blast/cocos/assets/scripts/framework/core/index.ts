/**
 * Engine-agnostic framework core.
 *
 * Nothing in this folder may import `cc`, touch the DOM, or reference `wx`.
 * Enforced by review + the `no-engine-imports-in-core` check in
 * `tools/scripts/verify.mjs`.
 */

export * from './math/index';
export * from './loop/game-loop';
export * from './events/event-bus';
export * from './events/system-events';
export * from './fsm/state-machine';
export * from './scene/scene-stack';
export * from './input/input-manager';
export * from './ui/index';
export * from './pool/object-pool';
export * from './save/storage';
export * from './save/save-manager';
export * from './config/registry';
export * from './config/level';
export * from './audio/audio';
export * from './render/viewport';
export * from './render/render-model';
export * from './render/ui-container-order'; // [UI-60 DEC-8①] 容器/段命令流结构机检（无 `cc`，Node 可测）
export * from './game/game';
export * from './game/feature';
export * from './ads/rewarded-ad';
export * from './ads/ad-service';
export * from './opendata/index';
export * from './ports/index';
export * from './bake/bake-key';
export * from './bake/bake-budget';
export * from './bake/bake-surface';
export * from './bake/bake-lru';
export * from './bake/bake-schema-version';
export * from './bake/bake-recipes';
export * from './bake/mask-spec';
export * from './bake/mask-field';
export * from './bake/mask-tile';
export * from './bake/tint-composite';
export * from './bake/gray-fx';
export * from './bake/nine-slice-fx';
export * from './performance/performance'; // [WXG-T-1075] 运动节奏取样（无 cc/DOM/wx，Node 可测）
export * from './performance/draw-cost-tracker';
export * from './diagnostics/index';
export * from './cloud/index';

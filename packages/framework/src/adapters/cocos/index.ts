/**
 * Cocos adapter — engine-agnostic parts.
 *
 * `bindings.ts` is deliberately NOT re-exported here: it statically imports
 * `cc`, which only resolves inside the Cocos Creator editor. Hosts import it
 * directly from the editor-managed project (see
 * `games/breakout/cocos/README.md`).
 */

export * from './cocos-renderer.js';
export * from './ui-scope-tree.js'; // [UI-60 P1] 容器×段层树内核（无 `cc`，Node 可测）
export * from './input-bridge.js';
export * from './loop-bridge.js';
export * from './label-pool.js';
export * from './host-env.js';

/**
 * 快照分片 · 片四 · 调试与度量（开关 + 逐机安全区深度，view 只读回显）。
 *
 * WXG-T-1375：由 `game/state.ts` 按 `snapshot-shards.ts::DEBUG_SHARD_FIELDS` 拆出。
 * 本片自持字段声明与初值工厂；⛔ 互引其他分片；引 `state.ts` 类型一律 `import type`。
 */

export interface DebugSnapshotFields {
  /** DEBUG 虚线轮廓开关（`BeadsGame.setDebugOutlines`）；view 只读快照，正常恒 false。 */
  debugOutlines: boolean;
  /** DEBUG 性能覆层开关（`BeadsGame.setDebugInfo`，pause-settings v1.6 §2.2）。 */
  debugInfo: boolean;
  /** 菜单安全区标定线（`BeadsGame.setDebugGuides`）；持久化，玩法快照只回显。 */
  debugGuides: boolean;
  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通）。 */
  debugPlaytest: boolean;
  /** DEBUG：帧耗时 EMA（ms），view 派生 fps；开关关闭恒 0（热路径零开销）。 */
  perfFrameMs: number;
  /** `[WXG-T-295 续]` 调试划线用：顶部安全区深度（设计 px，距屏顶）；非小游戏宿主 0。 */
  safeTop: number;
  /** 调试划线用：胶囊底缘深度（设计 px，距屏顶）；非小游戏宿主 0。 */
  capsuleBottom: number;
  /** 调试划线用：底部安全区深度（设计 px，距屏底）；非小游戏宿主 0。 */
  safeBottom: number;
  /**
   * `[WXG-T-1119]` 性能归因开关位掩码（`config/debug-flags.ts`）：视图只按位少画，
   * ⛔ 不参与玩法 / 命中。`debugInfo` 关时恒 0（由 `BeadsGame` 的快照源门住）。
   */
  debugFlags: number;
}

/** Build the debug shard's initial values (same object shape as the flattened snapshot). */
export function createDebugShard(): DebugSnapshotFields {
  return {
    debugOutlines: false,
    debugInfo: false,
    debugGuides: false,
    debugPlaytest: false,
    perfFrameMs: 0,
    safeTop: 0,
    capsuleBottom: 0,
    safeBottom: 0,
    // `[WXG-T-1119]` 归因位掩码初值：真源 = `BeadsGame._debugFlags`（覆层关时源侧恒 0）。
    debugFlags: 0,
  };
}

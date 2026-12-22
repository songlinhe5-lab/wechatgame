/**
 * 生成载荷的纯类型契约（WXG-T-1379 · Wave B7）。
 *
 * 契约源：结构与 `games/beads/src/config/levels-data.ts` 的
 * `BeadsLevelRaw` / `LevelsData` 保持同步（不含任何 runtime 代码，零 import）。
 * 漂移防线：若 `tools/scripts/sync-levels-data.mjs` 变更字段，`pnpm run typecheck`
 * 会因结构不兼容报错拦截；⛔ 禁止在此 `export type { ... } from './levels-data.js'`
 * （否则架构分析器仍计为 type-only 生成载荷直引）。
 */

export interface BeadsLevelRaw {
  /** 稳定内容身份 token：存档星账记账轴，与展示/几何轴 `id` 解耦。 */
  readonly uid: string;
  /** 装配下标 + 1（仅展示/几何轴）。 */
  readonly id: number;
  /** 内部名（生成串，不上屏）。 */
  readonly name: string;
  /** 本关所属大关名（可选；仅章收尾关携带）。 */
  readonly title?: string;
  readonly cols: number;
  readonly rows: number;
  readonly time: number;
  /** 单关三档系数 `[1★, 2★, 3★]`（可选）；缺省用全局 `STAR_TIER_K`。 */
  readonly starTierK?: readonly number[];
  /** 错位交换对 `[[r1, c1, r2, c2], ...]`。 */
  readonly swaps: readonly (readonly [number, number, number, number])[];
  /** 环长分布（建议值、不冻结）。 */
  readonly cycleProfile: 'short' | 'mixed' | 'long';
  /** Decoy colour characters (pattern charset, never part of the pattern). */
  readonly decoys: readonly string[];
  /** 全错位初盘（可选）：存在则替代 `swaps` 作初盘真源。 */
  readonly misplaced?: readonly string[];
  /** Pattern rows, top to bottom；字符集 `.x1-9A-Z`。 */
  readonly pattern: readonly string[];
  /** 品牌色板引用（可选）：slug ↔ `games/beads/art/<slug>.json`。 */
  readonly palette?: string;
  /** 本关用到的品牌色号（可选）：`paletteCodes[colorIdx-1]` ↔ 索引。 */
  readonly paletteCodes?: readonly string[];
  /** 整套皮肤引用 id（可选；仅在线导入通道携带）。 */
  readonly skin?: string;
}

export interface LevelsData {
  readonly version: number;
  readonly gameId: string;
  /** 默认珠色板（可选）：demo 关卡渲染色板。 */
  readonly palette?: readonly string[];
  readonly description?: string;
  readonly levels: readonly BeadsLevelRaw[];
}

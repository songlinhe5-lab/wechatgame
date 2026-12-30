/**
 * 快照分片 · 片三 · 菜单 / 设置回显（真源 = `GameSettings` + meta 存档）。
 *
 * WXG-T-1375：由 `game/state.ts` 按 `snapshot-shards.ts::MENU_SHARD_FIELDS` 拆出。
 * 本片自持字段声明与初值工厂；⛔ 互引其他分片；引 `state.ts` 类型一律 `import type`。
 */

import { BEAD_SIZE_DEFAULT, FACET4_STYLE_ID, type BeadSizeKind } from '../../config/tuning/bead-style.js';
import { VIBRATE_DEFAULT } from '../../config/tuning/menu-meta.js';

import { DEFAULT_SKIN_ID } from '../../config/skins/registry.js';
import { DEFAULT_MAT_VARIANT, type TableMatVariant } from '../../config/skins/mat-variants.js';
import { DEFAULT_VFX_THEME_ID } from '../../config/vfx-themes.js';

export interface MenuSnapshotFields {
  /** S9 audio toggles for immediate visual echo (no restart needed). */
  bgmMuted: boolean;
  sfxMuted: boolean;
  /** WXG-T-088 accessibility toggles (view reads these off the snapshot). */
  reduceMotion: boolean;
  largeText: boolean;
  /** §3.8 震动开关（WXG-T-164；view 经 snapshot 回显面板行开/关）。 */
  vibrate: boolean;
  /**
   * `[WXG-T-434]` E4 幽灵符号开关（`systems-index §3.8` v1.23 转正为设置开关，默认关）。
   * 真源 = 设置档 ⇒ 归 menu 片；对局页读它决定空槽是否叠目标色符号。
   */
  ghostSymbol: boolean;
  /**
   * **珠子风格 id**（EP11-S5 / S9 v1.7 §2.2 行4 左格）：view 层据此查 `bead-styles/registry`
   * 取层集渲染（含盘面珠与凹槽、⛔ 不自行推断），并回显钮文案。非法值已在
   * `save-schema::normalizeSettings` 降级为默认档 ⇒ view 可直接消费。
   */
  beadStyle: string;
  /** **豆径档**（EP11-S5 行4 右格）：仅网格珠珠体读取（托盘珠恒满幅，ux §3.3 ④）。 */
  beadSize: BeadSizeKind;
  /**
   * **整套皮肤 id**（EP12-S8）：view 层据此查 `config/skins/registry` 回显钮文案
   * （`skin.label` 单源，⛔ 不写死款数）；渲染侧 tokens 走 game 的 `palette` 实例引用
   * （换肤 = 换引用，view 不感知切换过程）。非法值已在
   * `save-schema::normalizeSettings` 降级为默认肤 ⇒ view 可直接消费。
   */
  skinId: string;
  /** `[WXG-T-1465]` 台面垫一期两层无框 A/B/C 款型（真源 = `GameSettings`）。 */
  matVariant: TableMatVariant;
  /** `[WXG-T-1357]` 整套光效主题与托盘皮肤 id（view 查 `config/vfx-themes` 渲染）。 */
  vfxThemeId: string;

  /**
   * 主界面总星数 = **Σ 各关历史最高星**（`star-collect-rule.md` R6/R8，EP14-S2）。
   * 数值在 `_syncSnapshot()` 里用局部累加算出（热路径零分配）⇒ 视图 ⛔ 不自算、不持有。
   */
  starsTotal: number;
}

/** Build the menu shard's initial values (same object shape as the flattened snapshot). */
export function createMenuShard(): MenuSnapshotFields {
  return {
    bgmMuted: false,
    sfxMuted: false,
    reduceMotion: false,
    largeText: false,
    vibrate: VIBRATE_DEFAULT,
    ghostSymbol: false,
    // 默认档与存档层同一真源（`FACET4_STYLE_ID` = `registry.DEFAULT_BEAD_STYLE_ID` 的 tuning 定义），
    // ⛔ 不得在 view/game 任一侧另写字面量。
    beadStyle: FACET4_STYLE_ID,
    beadSize: BEAD_SIZE_DEFAULT,
    // 默认肤与存档层同一真源（`registry.DEFAULT_SKIN_ID`），⛔ 不得另写字面量。
    skinId: DEFAULT_SKIN_ID,
    matVariant: DEFAULT_MAT_VARIANT,
    vfxThemeId: DEFAULT_VFX_THEME_ID,
    starsTotal: 0,
  };
}

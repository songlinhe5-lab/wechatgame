/**
 * Beads — public entry point.
 *
 * Consumers:
 *  - the browser dev harness (`dev/harness`, `?game=beads`)
 *  - the (future) Cocos bootstrap
 *  - the test suite
 */

export * from './config/tuning';
export * from './config/levels';
export { LEVELS_DATA, type BeadsLevelRaw, type LevelsData } from './config/data-facade';

export * from './entities/grid';
export * from './entities/tray';

export * from './systems/placement';
export * from './systems/retrieve';
export * from './systems/timer';
export * from './systems/sprint';
export * from './systems/pause-panel';
export * from './systems/fail-panel';
export * from './systems/powerups';
// `[WXG-T-1358]` 2B 道具升级纯函数与轨道二【灵光心流 A′】。
export * from './systems/powerup-upgrade';
export * from './systems/flow-aura';
export * from './systems/finish-panel';
export * from './systems/sprint-settle';
export * from './systems/arc-ticket';
export * from './systems/combo-vfx';

export * from './game/state';
export * from './game/save-schema';
export * from './game/meta-save-schema';
export * from './game/meta-state';
export * from './game/beads-game';
export * from './game/beads-shell';

// [WXG-T-1217] 对话框统一样式模版契约（tuning 常量 + 外壳五件套 + DialogTemplate）。
export * from './config/tuning/dialog';
export * from './view/dialog-shell';
export * from './view/dialog-template';

export * from './view/palette';
export * from './view/view-model';
export * from './view/meta-view';
// [WXG-T-1187] 海报视图与离屏导出（宿主 / 测试经 barrel 取公共契约）。
export * from './view/poster-view';
export * from './ui/poster-export';
export * from './diagnostics/beads-plugins';

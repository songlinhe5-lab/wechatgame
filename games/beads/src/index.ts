/**
 * Beads — public entry point.
 *
 * Consumers:
 *  - the browser dev harness (`dev/harness`, `?game=beads`)
 *  - the (future) Cocos bootstrap
 *  - the test suite
 */

export * from './config/tuning.js';
export * from './config/levels.js';
export { LEVELS_DATA, type BeadsLevelRaw, type LevelsData } from './config/data-facade.js';

export * from './entities/grid.js';
export * from './entities/tray.js';

export * from './systems/placement.js';
export * from './systems/retrieve.js';
export * from './systems/timer.js';
export * from './systems/sprint.js';
export * from './systems/pause-panel.js';
export * from './systems/fail-panel.js';
export * from './systems/powerups.js';
// `[WXG-T-1358]` 2B 道具升级纯函数与轨道二【灵光心流 A′】。
export * from './systems/powerup-upgrade.js';
export * from './systems/flow-aura.js';
export * from './systems/finish-panel.js';
export * from './systems/sprint-settle.js';
export * from './systems/arc-ticket.js';
export * from './systems/combo-vfx.js';

export * from './game/state.js';
export * from './game/save-schema.js';
export * from './game/meta-save-schema.js';
export * from './game/meta-state.js';
export * from './game/beads-game.js';
export * from './game/beads-shell.js';

// [WXG-T-1217] 对话框统一样式模版契约（tuning 常量 + 外壳五件套 + DialogTemplate）。
export * from './config/tuning/dialog.js';
export * from './view/dialog-shell.js';
export * from './view/dialog-template.js';

export * from './view/palette.js';
export * from './view/view-model.js';
export * from './view/meta-view.js';
// [WXG-T-1187] 海报视图与离屏导出（宿主 / 测试经 barrel 取公共契约）。
export * from './view/poster-view.js';
export * from './ui/poster-export.js';
export * from './diagnostics/beads-plugins.js';

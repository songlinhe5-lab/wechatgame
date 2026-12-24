/**
 * 「重置游戏」确认弹窗动作（`reset-game` / `reset-cancel` / `reset-ok`）：
 * 设置行 → 叠开 `reset-confirm`；取消回设置；确认交宿主清档重启。
 */
import type { PhaseRouteBinder } from '../ui/phase-route-binder.js';
import type { MetaAction } from '../view/meta-types.js';

export interface ResetConfirmActionHost {
    readonly phase: PhaseRouteBinder;
    emitOverlay(open: boolean): void;
    beginMenuEnter(): void;
    requestResetGame(): void;
}

/** 处理三枚重置确认动作；返回 `true` = 已消费。 */
export function applyResetConfirmAction(host: ResetConfirmActionHost, action: MetaAction): boolean {
    switch (action) {
        case 'reset-game':
            host.phase.openModal('reset-confirm');
            host.emitOverlay(true);
            host.beginMenuEnter();
            return true;
        case 'reset-cancel':
            host.phase.close();
            host.emitOverlay(false);
            return true;
        case 'reset-ok':
            host.requestResetGame();
            return true;
        default:
            return false;
    }
}

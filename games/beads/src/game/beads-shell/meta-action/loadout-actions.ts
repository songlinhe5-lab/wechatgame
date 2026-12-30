/**
 * `[2026-12-30]` 装扮馆·道具页 / 关卡详情弹窗 4 选 3 携带槽换装动作处理器
 * （自 `meta-action-coordinator.ts` 切出，保持协调器低于 R-7 体积棘轮）。
 *
 * 纪律：⛔ 反引 `beads-shell.ts`；tuning 直连 `config/tuning/*.js`（零 barrel）。
 */
import { ALL_POWERUP_TYPES, type AllPowerupType } from '../../../config/tuning/gameplay-powerups.js';
import { AUDIO_CLIP_REWARD_CLAIM, AUDIO_CLIP_UI_TAP } from '../../../config/tuning/audio.js';
import { ALL_POWERUP_LABELS } from '../../../systems/powerups.js';
import type { MetaAction, MetaButton, MetaViewData } from '../../../view/meta-types.js';
import type { ToastTone } from '../../../view/toast-view.js';
import type { BeadsGame } from '../../beads-game.js';
import type { MetaState } from '../../meta-state.js';

export type PowerupLoadoutViewData = Pick<
    { -readonly [K in keyof MetaViewData]: MetaViewData[K] },
    'powerupSwapPendingSlot' | 'powerupSwapPendingType'
>;

export interface PowerupLoadoutActionHost {
    readonly meta: MetaState | undefined;
    readonly play: BeadsGame;
    readonly powerupUpgradeEnabled: boolean;
    readonly hourglassSlotEnabled: boolean;
    powerupSwapPendingSlot: 0 | 1 | 2 | null;
    powerupSwapPendingType: AllPowerupType | null;
    showShellToast(text: string, durationMs?: number, tone?: ToastTone): void;
}

/** 复位装扮馆·道具页挂起的交换态（切页签 / 关闭弹窗 / 返回主菜单时复用）。 */
export function clearPowerupSwapPending(
    host: PowerupLoadoutActionHost,
    viewData: PowerupLoadoutViewData,
): void {
    host.powerupSwapPendingSlot = null;
    host.powerupSwapPendingType = null;
    viewData.powerupSwapPendingSlot = null;
    viewData.powerupSwapPendingType = null;
}

/** 从关卡详情跳转至装扮馆·道具页（保留 `detailLevel` 以便关闭后返回原关卡）。 */
export function openPowerupsFromDetail(
    host: PowerupLoadoutActionHost & {
        skinsTab: string;
        skinsPage: number;
        emitOverlay(open: boolean): void;
        beginMenuEnter(): void;
        readonly phase: { openModal(name: 'skins'): void };
    },
    viewData: PowerupLoadoutViewData & { skinsTab?: string; skinsPage?: number },
    playSfx: (clip: string) => void,
): boolean {
    if (!host.powerupUpgradeEnabled) return false;
    host.skinsTab = 'powerup-upgrade';
    host.skinsPage = 0;
    viewData.skinsTab = 'powerup-upgrade';
    viewData.skinsPage = 0;
    clearPowerupSwapPending(host, viewData);
    host.phase.openModal('skins');
    host.emitOverlay(true);
    host.beginMenuEnter();
    playSfx(AUDIO_CLIP_UI_TAP);
    return true;
}

/** 关闭装扮馆：若从关卡详情跳入且详情关卡仍在，则返回原关卡详情页，否则彻底关窗。 */
export function closeSkinsOverlay(
    returnToDetail: boolean,
    host: PowerupLoadoutActionHost & {
        clearDetailLevel(): void;
        clearSkinConfirm(): void;
        emitOverlay(open: boolean): void;
        beginMenuEnter(): void;
        readonly phase: { openModal(name: 'level-detail'): void; close(): void };
    },
    viewData: PowerupLoadoutViewData & { detailLevel?: unknown },
): boolean {
    clearPowerupSwapPending(host, viewData);
    if (returnToDetail && viewData.detailLevel !== undefined) {
        host.phase.openModal('level-detail');
        host.emitOverlay(true);
        host.beginMenuEnter();
        return true;
    }
    host.clearDetailLevel();
    host.clearSkinConfirm();
    host.phase.close();
    host.emitOverlay(false);
    return true;
}

/** 分发 4 选 3 携带槽换装动作；非本域动作返回 `null`，命中返回是否消费成功。 */
export function handlePowerupLoadoutAction(
    action: MetaAction,
    btn: MetaButton,
    host: PowerupLoadoutActionHost,
    viewData: PowerupLoadoutViewData,
    playSfx: (clip: string) => void,
): boolean | null {
    switch (action) {
        case 'skin-powerup-equip': {
            const slot = btn.slot ?? -1;
            const m = host.meta;
            const type = ALL_POWERUP_TYPES[slot];
            if (!host.powerupUpgradeEnabled || !m || !type) return false;
            const pendingSlot = host.powerupSwapPendingSlot;
            if (pendingSlot !== null) {
                host.play.setActivePowerupSlots(m.setPowerupSlot(pendingSlot, type));
                clearPowerupSwapPending(host, viewData);
                playSfx(AUDIO_CLIP_REWARD_CLAIM);
                host.showShellToast(`已将「${ALL_POWERUP_LABELS[type]}」放入槽位 ${pendingSlot + 1}`, 1800, 'success');
                return true;
            }
            const equippedIdx = m.activePowerupSlots.indexOf(type);
            if (equippedIdx < 0) {
                host.powerupSwapPendingType = type;
                viewData.powerupSwapPendingType = type;
                playSfx(AUDIO_CLIP_UI_TAP);
                host.showShellToast(`点击上方任一槽位替换为「${ALL_POWERUP_LABELS[type]}」`, 2000, 'info');
                return true;
            }
            const nextSlot = (equippedIdx === 0 || equippedIdx === 1 || equippedIdx === 2) ? equippedIdx : null;
            host.powerupSwapPendingSlot = nextSlot;
            host.powerupSwapPendingType = null;
            viewData.powerupSwapPendingSlot = nextSlot;
            viewData.powerupSwapPendingType = null;
            playSfx(AUDIO_CLIP_UI_TAP);
            return true;
        }
        case 'skin-powerup-slot': {
            const rawSlot = btn.slot ?? -1;
            const m = host.meta;
            if (!host.powerupUpgradeEnabled || !m || (rawSlot !== 0 && rawSlot !== 1 && rawSlot !== 2)) return false;
            const pendingType = host.powerupSwapPendingType;
            const pendingSlot = host.powerupSwapPendingSlot;
            if (pendingType !== null) {
                host.play.setActivePowerupSlots(m.setPowerupSlot(rawSlot, pendingType));
                clearPowerupSwapPending(host, viewData);
                playSfx(AUDIO_CLIP_REWARD_CLAIM);
                host.showShellToast(`已换上「${ALL_POWERUP_LABELS[pendingType]}」`, 1800, 'success');
                return true;
            }
            if (pendingSlot !== null && pendingSlot !== rawSlot) {
                const incoming = m.activePowerupSlots[pendingSlot];
                host.play.setActivePowerupSlots(m.setPowerupSlot(rawSlot, incoming));
                clearPowerupSwapPending(host, viewData);
                playSfx(AUDIO_CLIP_UI_TAP);
                host.showShellToast('已对调槽位顺序', 1500, 'info');
                return true;
            }
            const toggled = pendingSlot === rawSlot ? null : rawSlot;
            host.powerupSwapPendingSlot = toggled;
            host.powerupSwapPendingType = null;
            viewData.powerupSwapPendingSlot = toggled;
            viewData.powerupSwapPendingType = null;
            playSfx(AUDIO_CLIP_UI_TAP);
            return true;
        }
        default:
            return null;
    }
}

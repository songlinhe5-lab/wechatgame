/**
 * 玩家「重置游戏」执行件（自 `shell-init-coordinator.ts` 外移，控 token 预算）：
 * 先清云端（网关 `doc.reset`，老网关回退原清档链），成功后再清本地全部存档键并重启应用。
 * 云端失败 / 超时 ⇒ 不清本地（返回 `ok:false`，由宿主提示）。
 */
import type { GameServices } from '@wxgame/framework';
import type { BeadsCloudSyncController } from './cloud-sync.js';
import { resetCloudSavesForUser as runResetCloudSavesForUser } from './cloud-sync/sync-ops.js';
import { CRASH_KEY } from './crash-snapshot.js';
import { META_SAVE_KEY } from './meta-save-schema.js';
import { SAVE_KEY } from './save-schema.js';
import type { ResetResult } from './beads-shell/shell-init-coordinator.js';
import type { ToastTone } from '../view/toast-view.js';

export interface UserResetHost {
    cloudSync: BeadsCloudSyncController | null;
    readonly saveKey: string | undefined;
    readonly metaKey: string | undefined;
    readonly restartApp?: () => void;
    readonly services: GameServices | undefined;
    showShellToast(text: string, ttlMs: number, tone: ToastTone): void;
}

/** 清档需删的本地键：进度/元数据/备份/崩溃快照 + 两个同步标记（`SyncedSaveStore._metaKey`）。 */
export function computeLocalResetKeys(saveKeyRaw: string | undefined, metaKeyRaw: string | undefined): string[] {
    const saveKey = saveKeyRaw ?? SAVE_KEY;
    const metaKey = metaKeyRaw ?? META_SAVE_KEY;
    return [saveKey, `${saveKey}.bak`, `${saveKey}.__sync`, metaKey, `${metaKey}.__sync`, CRASH_KEY];
}

export async function runUserReset(host: UserResetHost, markPending: () => void): Promise<ResetResult> {
    const cloud = host.cloudSync;
    let cloudWrote = false;
    if (cloud) {
        const ok = await runResetCloudSavesForUser(cloud);
        if (!ok) return { ok: false, cloud: true, cleared: [] };
        cloudWrote = true;
    }
    // 旧内存档不得在重启前被再次写回（冻结 update + 停云同步）。
    host.cloudSync = null;
    markPending();
    const cleared = computeLocalResetKeys(host.saveKey, host.metaKey);
    const storage = host.services?.storage;
    if (storage) {
        for (let i = 0; i < cleared.length; i += 1) storage.remove(cleared[i]!);
    }
    if (host.restartApp) host.restartApp();
    else host.showShellToast('已重置，请重新打开游戏', 2600, 'info');
    return { ok: true, cloud: cloudWrote, cleared };
}

/**
 * 设置页「重置游戏」：二次确认弹窗 + 清本地 / 清云端 / 重启。
 *
 *  - 设置行 `reset-game` → 叠开 `reset-confirm`（B 类双钮：取消 / 确认重置）；
 *  - 取消回设置；确认走 shell：云同步在 ⇒ 先 `doc.reset` 清云端，成功后才清本地键并重启；
 *  - 云端失败 ⇒ 不清本地、不重启，仅提示；旧网关 `UNKNOWN_ACTION` ⇒ 回退原清档链。
 */
import { describe, it, expect, vi } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    Viewport,
    createRng,
    type EventMap,
    type GameServices,
    type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { metaLayout, type MetaAction } from '../src/view/meta-view.js';
import { settingsContentButtons, settingsContentViewport, settingsScrollMax } from '../src/view/settings-content.js';
import { SAVE_KEY } from '../src/game/save-schema.js';
import { META_SAVE_KEY } from '../src/game/meta-save-schema.js';
import { CRASH_KEY } from '../src/game/crash-snapshot.js';

function newStorage(): Storage {
    return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

function shellRig(storage: Storage, opts: { cloud?: unknown; restartApp?: () => void } = {}): BeadsShell {
    const now = 1_700_000_000_000;
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const services: GameServices = {
        events: new EventBus<EventMap>(),
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('beads-reset-game-test'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
        ...(opts.cloud ? { capabilities: { cloud: opts.cloud } as unknown as GameServices['capabilities'] } : {}),
    };
    const shell = createBeadsShell({
        clock: () => now,
        metaKey: META_SAVE_KEY,
        play: { saveKey: SAVE_KEY },
        initialScreen: 'menu',
        ...(opts.restartApp ? { restartApp: opts.restartApp } : {}),
    });
    shell.init(services);
    return shell;
}

function metaCenter(overlay: Parameters<typeof metaLayout>[0], id: MetaAction): { x: number; y: number } {
    const b = metaLayout(overlay).buttons.find((btn) => btn.id === id)!;
    return { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 };
}

/** 设置列表第 N 行（先滚到位再返回屏上点）。 */
function settingsRowPoint(shell: BeadsShell, id: MetaAction): { x: number; y: number } {
    const box = settingsContentButtons().find((b) => b.id === id)!.box;
    const vp = settingsContentViewport();
    const cy = box.y + box.h / 2;
    const scroll = Math.max(0, Math.min(settingsScrollMax(), vp.y + vp.h / 2 - cy));
    shell.setSettingsScroll(scroll);
    return { x: box.x + box.w / 2, y: cy + scroll };
}

function openSettings(shell: BeadsShell): void {
    const c = metaCenter('none', 'open-settings');
    expect(shell.tapMeta(c.x, c.y)).toBe(true);
    expect(shell.overlay).toBe('settings');
}

function seedSaves(storage: Storage): void {
    storage.set(SAVE_KEY, JSON.stringify({ seed: 'progress' }));
    storage.set(`${SAVE_KEY}.bak`, '{}');
    storage.set(`${SAVE_KEY}.__sync`, '{}');
    storage.set(META_SAVE_KEY, JSON.stringify({ seed: 'meta' }));
    storage.set(`${META_SAVE_KEY}.__sync`, '{}');
    storage.set(CRASH_KEY, JSON.stringify({ seed: 'crash' }));
}

const LOCAL_KEYS = [SAVE_KEY, `${SAVE_KEY}.bak`, `${SAVE_KEY}.__sync`, META_SAVE_KEY, `${META_SAVE_KEY}.__sync`, CRASH_KEY];

async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('设置页「重置游戏」', () => {
    it('设置末行 → 弹二次确认窗；取消回设置；确认清本地全部键 + 重启，且重启前不再写回存档', async () => {
        const storage = newStorage();
        seedSaves(storage);
        const restartApp = vi.fn();
        const shell = shellRig(storage, { restartApp });
        openSettings(shell);

        const row = settingsRowPoint(shell, 'reset-game');
        expect(shell.tapMeta(row.x, row.y)).toBe(true);
        expect(shell.overlay).toBe('reset-confirm');
        expect(metaLayout('reset-confirm').buttons.map((b) => b.id)).toEqual(['reset-cancel', 'reset-ok']);

        const cancel = metaCenter('reset-confirm', 'reset-cancel');
        expect(shell.tapMeta(cancel.x, cancel.y)).toBe(true);
        expect(shell.overlay).toBe('settings');
        expect(restartApp).not.toHaveBeenCalled();
        expect(storage.get(SAVE_KEY)).toBeDefined();

        // 再开确认并点确认重置。
        const row2 = settingsRowPoint(shell, 'reset-game');
        expect(shell.tapMeta(row2.x, row2.y)).toBe(true);
        const ok = metaCenter('reset-confirm', 'reset-ok');
        expect(shell.tapMeta(ok.x, ok.y)).toBe(true);
        await flush();

        for (const key of LOCAL_KEYS) expect(storage.get(key), key).toBeNull();
        expect(restartApp).toHaveBeenCalledTimes(1);
        // 重启待命门：update 冻结，旧内存态不得把存档写回来。
        shell.update(0.016);
        expect(storage.get(SAVE_KEY)).toBeNull();
        expect(storage.get(META_SAVE_KEY)).toBeNull();
    });

    it('有云同步：先 doc.reset 清云端（进度 + 元数据），成功后才清本地并重启', async () => {
        const storage = newStorage();
        seedSaves(storage);
        const calls: string[] = [];
        const cloud = {
            isAvailable: () => true,
            invoke: async (action: string, payload: unknown): Promise<unknown> => {
                calls.push(action);
                if (action === 'doc.reset') {
                    const p = payload as { collection: string; key: string };
                    return { ok: true, data: { erased: p.key === SAVE_KEY || p.key === META_SAVE_KEY } };
                }
                return { ok: false, code: 'UNSUPPORTED' };
            },
        };
        const restartApp = vi.fn();
        const shell = shellRig(storage, { cloud, restartApp });
        openSettings(shell);
        const row = settingsRowPoint(shell, 'reset-game');
        shell.tapMeta(row.x, row.y);
        const ok = metaCenter('reset-confirm', 'reset-ok');
        shell.tapMeta(ok.x, ok.y);
        await flush();
        await flush();

        expect(calls.filter((c) => c === 'doc.reset')).toHaveLength(2);
        for (const key of LOCAL_KEYS) expect(storage.get(key), key).toBeNull();
        expect(restartApp).toHaveBeenCalledTimes(1);
    });

    it('云端清档失败（旧网关 + 进度守卫拒绝）：不清本地、不重启', async () => {
        const storage = newStorage();
        seedSaves(storage);
        const cloud = {
            isAvailable: () => true,
            invoke: async (action: string): Promise<unknown> => {
                if (action === 'doc.reset' || action === 'doc.erase') return { ok: false, code: 'UNKNOWN_ACTION' };
                if (action === 'doc.batchSave') return { ok: false, code: 'PROGRESS_REGRESSION' };
                return { ok: false, code: 'UNSUPPORTED' };
            },
        };
        const restartApp = vi.fn();
        const shell = shellRig(storage, { cloud, restartApp });
        openSettings(shell);
        const row = settingsRowPoint(shell, 'reset-game');
        shell.tapMeta(row.x, row.y);
        const ok = metaCenter('reset-confirm', 'reset-ok');
        shell.tapMeta(ok.x, ok.y);
        await flush();
        await flush();

        for (const key of [SAVE_KEY, `${SAVE_KEY}.bak`, `${SAVE_KEY}.__sync`, META_SAVE_KEY, `${META_SAVE_KEY}.__sync`]) {
            expect(storage.get(key), key).not.toBeNull();
        }
        expect(restartApp).not.toHaveBeenCalled();
    });
});

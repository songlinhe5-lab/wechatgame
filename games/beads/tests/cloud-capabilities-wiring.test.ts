/**
 * `[WXG-T-1265]` 云能力接线定向单测（spec §6 Scenario 1–6）。
 *
 * 覆盖壳层新增腿：
 * - `submitNickname` 三态状态机（pass / reject / fail-open）+ 事件 + 埋点 + 并发防重入 + 空串取消；
 * - 公告可见性闸门（远端开 / 关 / 缺省 / 脏类型）+ 保序裁剪 ≤10 + 空表隐藏 + 热关闭；
 * - 公告弹窗与通用提示弹窗路由（打开 / 关闭）+ 隐藏态点击无响应；
 * - 宿主文本输入注入（提交 / 取消 / 未注入降级不崩）。
 *
 * 真框架服务（Node 平台）+ 假墙钟 + 隔离存储；云端口为最小 mock（零改 `packages/framework`）。
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    Viewport,
    createRng,
    type AnalyticsPort,
    type CloudPort,
    type EventMap,
    type GameServices,
    type Storage,
    type UserSession,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell, type TextInputPromptOptions } from '../src/game/beads-shell.js';
import { metaLayout, type MetaAction, type MetaOverlay } from '../src/view/meta-view.js';
import { WALL_ROWS } from '../src/config/tuning.js';
import {
    settingsContentButtons,
    settingsContentViewport,
    settingsScrollMax,
    isToggleAction,
    settingsToggleHitBox,
} from '../src/view/settings-content.js';
import type { AnnouncementEntry } from '../src/config/announcements.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { mergeBeadsMeta, visibleAnnouncements } from '../src/game/cloud-sync.js';

const START = 1_700_000_000_000;
const META_KEY = 'test.w1265.meta';
const PLAY_KEY = 'test.w1265.play';

/** 让 `syncOnBoot`（fire-and-forget）内的公告 / 配置回调落地。 */
async function flush(): Promise<void> {
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
}

function makeStorage(): Storage {
    const map = new Map<string, string>();
    return {
        get: (k) => map.get(k) ?? null,
        set: (k, v) => { map.set(k, v); },
        remove: (k) => { map.delete(k); },
        clear: () => { map.clear(); },
        keys: () => Array.from(map.keys()),
    };
}

interface CloudMock {
    isAvailable: () => boolean;
    ensureSession: () => Promise<UserSession>;
    getServerTime: () => Promise<number | null>;
    loadDoc: () => Promise<null>;
    saveDoc: () => Promise<boolean>;
    invoke: (action: string, payload?: unknown) => Promise<unknown>;
    fetchRemoteConfig: () => Promise<Readonly<Record<string, unknown>>>;
    fetchAnnouncements: () => Promise<readonly AnnouncementEntry[]>;
}

function makeCloud(over: Partial<CloudMock> & { available?: boolean }): CloudPort {
    const base: CloudMock = {
        isAvailable: () => over.available !== false,
        ensureSession: async () => ({ uid: 'u-1', channel: 'wechat', serverTimeMs: START, isGuest: false }),
        getServerTime: async () => START,
        loadDoc: async () => null,
        saveDoc: async () => true,
        invoke: async () => ({ ok: true, data: {} }),
        fetchRemoteConfig: async () => ({}),
        fetchAnnouncements: async () => [],
    };
    return { ...base, ...over } as unknown as CloudPort;
}

interface RigOpts {
    cloud?: CloudPort | null;
    analytics?: AnalyticsPort;
    promptTextInput?: (opts: TextInputPromptOptions) => Promise<string | null>;
    secCheckTimeoutMs?: number;
    seedMeta?: Partial<ReturnType<typeof defaultBeadsMeta>>;
}

interface Rig {
    shell: BeadsShell;
    storage: Storage;
    secEvents: { type: string; payload: unknown }[];
    overlayEvents: { open: boolean; name: string }[];
}

function rig(opts: RigOpts = {}): Rig {
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const storage = makeStorage();
    const events = new EventBus<EventMap>();
    const services: GameServices = {
        events,
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('w1265-seed'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
        ...(opts.cloud || opts.analytics
            ? {
                capabilities: {
                    ads: {},
                    social: {},
                    lifecycle: {},
                    ...(opts.cloud ? { cloud: opts.cloud } : {}),
                    ...(opts.analytics ? { analytics: opts.analytics } : {}),
                } as never,
            }
            : {}),
    };
    if (opts.seedMeta) storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), ...opts.seedMeta }));

    const secEvents: { type: string; payload: unknown }[] = [];
    const overlayEvents: { open: boolean; name: string }[] = [];
    const loose = events as unknown as { on: (t: string, cb: (p: unknown) => void) => void };
    for (const t of ['cloud:sec_check_pass', 'cloud:sec_check_rejected', 'cloud:sec_check_fallback']) {
        loose.on(t, (p) => secEvents.push({ type: t, payload: p }));
    }
    loose.on('meta:overlay', (p) => overlayEvents.push(p as { open: boolean; name: string }));

    const shell = createBeadsShell({
        clock: () => START,
        metaKey: META_KEY,
        play: { saveKey: PLAY_KEY },
        initialScreen: 'menu',
        ...(opts.promptTextInput ? { promptTextInput: opts.promptTextInput } : {}),
        ...(opts.secCheckTimeoutMs !== undefined ? { secCheckTimeoutMs: opts.secCheckTimeoutMs } : {}),
    });
    shell.init(services);
    return { shell, storage, secEvents, overlayEvents };
}

/** 菜单 / 弹窗单颗钮中心（设计空间，与 `tapMeta` 同源）。 */
function center(overlay: MetaOverlay, id: MetaAction, anchors?: Parameters<typeof metaLayout>[2]): { x: number; y: number } {
    const b = metaLayout(overlay, WALL_ROWS, anchors, true, 'buy').buttons.find((btn) => btn.id === id)!;
    return { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 };
}
/** 主菜单钮中心：取壳层实算锚点（`menuAnchors`），与命中腿同源。 */
function menuCenter(shell: BeadsShell, id: MetaAction): { x: number; y: number } {
    return center('none', id, shell.menuAnchors);
}

/** 设置弹窗某行的「屏上可点坐标」：先滚到该行可见，再取热区中心（+ 滚动量）。 */
function settingsRowPoint(shell: BeadsShell, id: MetaAction): { x: number; y: number } {
    const cell = settingsContentButtons().find((b) => b.id === id)!.box;
    const box = isToggleAction(id) ? settingsToggleHitBox(cell) : cell;
    const vp = settingsContentViewport();
    const cy = box.y + box.h / 2;
    const scroll = Math.max(0, Math.min(settingsScrollMax(), vp.y + vp.h / 2 - cy));
    shell.setSettingsScroll(scroll);
    return { x: box.x + box.w / 2, y: cy + scroll };
}

function makeAnn(n: number): AnnouncementEntry[] {
    const out: AnnouncementEntry[] = [];
    for (let i = 0; i < n; i += 1) out.push({ id: `a${i}`, date: `2026-11-${String(i).padStart(2, '0')}`, title: `T${i}`, body: `B${i}` });
    return out;
}

afterEach(() => {
    vi.useRealTimers();
});

describe('WXG-T-1265 · Scenario 1 — 昵称校验正常放行', () => {
    it('pass ⇒ saved / 落库 / 发事件 / 不弹提示', async () => {
        const invoke = vi.fn(async () => ({ ok: true, data: { pass: true, suggest: 'pass' } }));
        const { shell, secEvents } = rig({ cloud: makeCloud({ invoke }) });
        const res = await shell.submitNickname('拼豆达人');
        expect(res).toEqual({ status: 'saved', nickname: '拼豆达人', fallback: false });
        expect(shell.meta!.nickname).toBe('拼豆达人');
        expect(invoke).toHaveBeenCalledWith('wechat.msgSecCheck', { content: '拼豆达人', scene: 2 });
        expect(secEvents.some((e) => e.type === 'cloud:sec_check_pass')).toBe(true);
        expect(shell.overlay).not.toBe('notice-alert');
    });
});

describe('WXG-T-1265 · Scenario 2 — 违规拦截（不落库 + 通用弹窗）', () => {
    it('reject ⇒ 保留旧昵称 / 弹 notice-alert / 发事件；知道了可关闭', async () => {
        const invoke = vi.fn(async () => ({ ok: true, data: { pass: false, suggest: 'risky', label: 20001 } }));
        const { shell, secEvents } = rig({ cloud: makeCloud({ invoke }), seedMeta: { nickname: '旧昵称' } });
        const res = await shell.submitNickname('违规名');
        expect(res.status).toBe('rejected');
        expect(res.nickname).toBe('旧昵称');
        expect(res.reason).toBe('risky');
        expect(shell.meta!.nickname).toBe('旧昵称');
        expect(shell.overlay).toBe('notice-alert');
        expect(secEvents.some((e) => e.type === 'cloud:sec_check_rejected')).toBe(true);
        const c = center('notice-alert', 'close-notice-alert');
        expect(shell.tapMeta(c.x, c.y)).toBe(true);
        expect(shell.overlay).toBe('none');
    });
});

describe('WXG-T-1265 · Scenario 3 — fail-open 兜底', () => {
    it('① 无 cloud ⇒ saved fallback + 事件 + 埋点', async () => {
        const track = vi.fn();
        const analytics = { track, reportError: () => undefined } as unknown as AnalyticsPort;
        const { shell, secEvents } = rig({ analytics });
        const res = await shell.submitNickname('小明');
        expect(res).toMatchObject({ status: 'saved', nickname: '小明', fallback: true, reason: 'cloud_unavailable' });
        expect(shell.meta!.nickname).toBe('小明');
        expect(secEvents.some((e) => e.type === 'cloud:sec_check_fallback')).toBe(true);
        expect(track).toHaveBeenCalledWith('cloud_sec_check_fallback', { scene: 2, reason: 'cloud_unavailable' });
    });

    it('② ok:false ⇒ saved fallback（reason = code）', async () => {
        const invoke = vi.fn(async () => ({ ok: false, code: 'UNAVAILABLE' }));
        const { shell } = rig({ cloud: makeCloud({ invoke }) });
        const res = await shell.submitNickname('小红');
        expect(res).toMatchObject({ status: 'saved', fallback: true, reason: 'UNAVAILABLE' });
        expect(shell.meta!.nickname).toBe('小红');
    });

    it('③ 超时 ⇒ saved fallback（reason = timeout）', async () => {
        const invoke = () => new Promise(() => undefined); // 永不 resolve
        const { shell } = rig({ cloud: makeCloud({ invoke }), secCheckTimeoutMs: 20 });
        const res = await shell.submitNickname('小刚');
        expect(res).toMatchObject({ status: 'saved', fallback: true, reason: 'timeout' });
        expect(shell.meta!.nickname).toBe('小刚');
    });

    it('④ invoke 抛异常 ⇒ saved fallback（并入 fail-open，无未处理拒绝）', async () => {
        const invoke = vi.fn(async () => { throw new Error('boom'); });
        const { shell } = rig({ cloud: makeCloud({ invoke }), secCheckTimeoutMs: 50 });
        const res = await shell.submitNickname('小美');
        expect(res.status).toBe('saved');
        expect(res.fallback).toBe(true);
        expect(shell.meta!.nickname).toBe('小美');
    });
});

describe('WXG-T-1265 · Scenario 4 — 清洗 / 空串 / 并发 / CRDT 合并 / 裁剪', () => {
    it('控制符清洗 + 截断 ≤16；纯空白 ⇒ empty 不调云', async () => {
        const invoke = vi.fn(async () => ({ ok: true, data: { pass: true } }));
        const { shell } = rig({ cloud: makeCloud({ invoke }) });
        const res = await shell.submitNickname('  \n测试昵称12345678901234567890  ');
        expect(res.status).toBe('saved');
        expect(Array.from(res.nickname).length).toBeLessThanOrEqual(16);
        // 4 CJK + 12 位数字 = 16 码点截断。
        expect(res.nickname).toBe('测试昵称123456789012');
        const empty = await shell.submitNickname('   ');
        expect(empty.status).toBe('empty');
    });

    it('并发防重入 ⇒ busy（首笔在途时第二笔不重入云）', async () => {
        const box: { release?: (v: unknown) => void } = {};
        const invoke = () => new Promise<unknown>((r) => { box.release = r as (v: unknown) => void; });
        const { shell } = rig({ cloud: makeCloud({ invoke }) });
        const first = shell.submitNickname('甲');
        const second = await shell.submitNickname('乙');
        expect(second.status).toBe('busy');
        box.release?.({ ok: true, data: { pass: true } });
        const r1 = await first;
        expect(r1.status).toBe('saved');
    });

    it('mergeBeadsMeta：较新非空优先，空侧不覆盖非空侧（走 ConflictMeta 时间戳）', () => {
        const base = defaultBeadsMeta();
        const local = { ...base, nickname: '本地' };
        const remote = { ...base, nickname: '远端' };
        // ① 远端更新 + 双侧非空 ⇒ 远端胜。
        expect(mergeBeadsMeta(local, remote, { localUpdatedAt: 100, remoteUpdatedAt: 200 }).nickname).toBe('远端');
        // ② 本地更新 + 双侧非空 ⇒ 本地胜。
        expect(mergeBeadsMeta(local, remote, { localUpdatedAt: 300, remoteUpdatedAt: 200 }).nickname).toBe('本地');
        // ③ 远端更新但远端空 ⇒ 不覆盖非空本地。
        expect(mergeBeadsMeta(local, { ...base, nickname: '' }, { localUpdatedAt: 100, remoteUpdatedAt: 200 }).nickname).toBe('本地');
        // ④ 本地更新但本地空 ⇒ 取远端非空。
        expect(mergeBeadsMeta({ ...base, nickname: '' }, remote, { localUpdatedAt: 300, remoteUpdatedAt: 200 }).nickname).toBe('远端');
    });

    it('visibleAnnouncements：12 条裁剪到 10 且保序（前 10 条 id）', () => {
        const list = makeAnn(12);
        const cut = visibleAnnouncements(list, 10);
        expect(cut.length).toBe(10);
        expect(cut.map((e) => e.id)).toEqual(['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9']);
        // 不超限 ⇒ 原引用（零分配）。
        expect(visibleAnnouncements(list, 20)).toBe(list);
    });
});

describe('WXG-T-1265 · Scenario 5 — 公告入口 / 面板 / 隐藏', () => {
    it('空表 ⇒ announcementsVisible false；open-announcements 点击无响应', async () => {
        const { shell } = rig({ cloud: makeCloud({ fetchAnnouncements: async () => [] }) });
        await flush();
        expect(shell.announcementsVisible).toBe(false);
        const c = menuCenter(shell, 'open-announcements');
        expect(shell.tapMeta(c.x, c.y)).toBe(false);
        expect(shell.overlay).toBe('none');
    });

    it('12 条 ⇒ 可见、打开、知道了关闭', async () => {
        const list = makeAnn(12);
        const { shell } = rig({ cloud: makeCloud({ fetchAnnouncements: async () => list }) });
        await flush();
        expect(shell.announcementsVisible).toBe(true);
        expect(shell.announcements.length).toBe(12);
        const c = menuCenter(shell, 'open-announcements');
        expect(shell.tapMeta(c.x, c.y)).toBe(true);
        expect(shell.overlay).toBe('announcements');
        const close = center('announcements', 'close-announcements');
        expect(shell.tapMeta(close.x, close.y)).toBe(true);
        expect(shell.overlay).toBe('none');
    });

    it('公告入口热区与其余主菜单钮两两零重叠（镜像每日，⛔ 幽灵热区）', () => {
        const { shell } = rig({ cloud: makeCloud({}) });
        const btns = metaLayout('none', WALL_ROWS, shell.menuAnchors).buttons;
        const ann = btns.find((b) => b.id === 'open-announcements')!;
        expect(ann).toBeTruthy();
        for (const other of btns) {
            if (other === ann) continue;
            const a = ann.box;
            const b = other.box;
            const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
            expect(overlap, `open-announcements vs ${other.id}`).toBe(false);
        }
    });
});

describe('WXG-T-1265 · Scenario 6 — 远端开关三态与热关闭', () => {
    const list = makeAnn(3);

    it('缺省 {} / true / 脏类型 ⇒ 开；false ⇒ 关（入口隐藏、点击无响应）', async () => {
        const cases: [Readonly<Record<string, unknown>>, boolean][] = [
            [{}, true],
            [{ features: { announcements: true } }, true],
            [{ features: { announcements: 'false' } }, true],
            [{ features: { announcements: false } }, false],
        ];
        for (const [cfg, enabled] of cases) {
            const { shell } = rig({ cloud: makeCloud({ fetchAnnouncements: async () => list, fetchRemoteConfig: async () => cfg }) });
            await flush();
            expect(shell.announcementsEnabled, JSON.stringify(cfg)).toBe(enabled);
            expect(shell.announcementsVisible, JSON.stringify(cfg)).toBe(enabled);
            const c = menuCenter(shell, 'open-announcements');
            expect(shell.tapMeta(c.x, c.y), JSON.stringify(cfg)).toBe(enabled);
            expect(shell.overlay).toBe(enabled ? 'announcements' : 'none');
        }
    });

    it('弹窗打开态收到 announcements:false ⇒ 自动关闭', async () => {
        let resolveCfg: ((v: Readonly<Record<string, unknown>>) => void) | null = null;
        const cfgPromise = new Promise<Readonly<Record<string, unknown>>>((r) => { resolveCfg = r; });
        const { shell } = rig({
            cloud: makeCloud({ fetchAnnouncements: async () => list, fetchRemoteConfig: () => cfgPromise }),
        });
        await flush(); // 公告落地，配置仍 pending ⇒ 默认开
        expect(shell.announcementsVisible).toBe(true);
        const c = menuCenter(shell, 'open-announcements');
        expect(shell.tapMeta(c.x, c.y)).toBe(true);
        expect(shell.overlay).toBe('announcements');
        resolveCfg!({ features: { announcements: false } });
        await flush();
        expect(shell.overlay).toBe('none');
    });
});

describe('WXG-T-1265 · 宿主文本输入注入', () => {
    it('edit-nickname 行点击 ⇒ 拉起 prompt；返回字符串 ⇒ 提交', async () => {
        const invoke = vi.fn(async () => ({ ok: true, data: { pass: true } }));
        const prompt = vi.fn(async (_opts: TextInputPromptOptions) => '新昵称');
        const { shell } = rig({ cloud: makeCloud({ invoke }), promptTextInput: prompt });
        const open = menuCenter(shell, 'open-settings');
        expect(shell.tapMeta(open.x, open.y)).toBe(true);
        expect(shell.overlay).toBe('settings');
        const row = settingsRowPoint(shell, 'edit-nickname');
        expect(shell.tapMeta(row.x, row.y)).toBe(true);
        await flush();
        expect(prompt).toHaveBeenCalledTimes(1);
        expect(prompt.mock.calls[0]![0]).toMatchObject({ title: '修改昵称', maxLength: 16 });
        expect(shell.meta!.nickname).toBe('新昵称');
    });

    it('prompt 返回 null ⇒ 取消（不写档）', async () => {
        const invoke = vi.fn(async () => ({ ok: true, data: { pass: true } }));
        const prompt = vi.fn(async () => null);
        const { shell } = rig({ cloud: makeCloud({ invoke }), promptTextInput: prompt, seedMeta: { nickname: '保留' } });
        const open = menuCenter(shell, 'open-settings');
        shell.tapMeta(open.x, open.y);
        const row = settingsRowPoint(shell, 'edit-nickname');
        shell.tapMeta(row.x, row.y);
        await flush();
        expect(prompt).toHaveBeenCalledTimes(1);
        expect(invoke).not.toHaveBeenCalled();
        expect(shell.meta!.nickname).toBe('保留');
    });

    it('未注入 promptTextInput ⇒ 点击无操作不抛错', async () => {
        const { shell } = rig({ cloud: makeCloud({}) });
        const open = menuCenter(shell, 'open-settings');
        shell.tapMeta(open.x, open.y);
        const row = settingsRowPoint(shell, 'edit-nickname');
        expect(() => shell.tapMeta(row.x, row.y)).not.toThrow();
        await flush();
        expect(shell.overlay).toBe('settings');
    });
});

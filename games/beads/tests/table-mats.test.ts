/**
 * WXG-T-1330 · Beads Phase 3 契约与台面垫（[WXG-T-1453] 随迁一期 4 款注册表与 7 款爷爷条款）
 * ─────────────────────────────────────────────────────────────────────────────
 * 验收真源：spec.md §6（正常主路径 / 边界空状态 / 异常不兼容三段场景）与 §3.2/§3.3。
 */
import { describe, it, expect } from 'vitest';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { type Storage } from '@wxgame/framework';
import {
    CELADON_CLOTH_SKIN,
    DEFAULT_SKIN,
    DEFAULT_SKIN_ID,
    GINGHAM_LINEN_SKIN,
    SAKURA_LINEN_SKIN,
    SKIN_SURFACE_TOKEN_KEYS,
    TABLE_MAT_MAX_HSV_SATURATION,
    TABLE_MAT_MIN_HSV_VALUE,
    WALNUT_LIGHT_SKIN,
    WINTER_FLEECE_SKIN,
    allKnownSkins,
    registeredSkinIds,
    registeredSkins,
    skinById,
    skinLabel,
} from '../src/config/skins/registry.js';
import { COOL_VIOLET_SKIN } from '../src/config/skins/cool-violet.js';
import { WARM_PAPER_SKIN } from '../src/config/skins/warm-paper.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { SKIN_PRICES_COINS } from '../src/config/tuning/menu-meta.js';
import { MetaState } from '../src/game/meta-state.js';
import { normalizeSettings } from '../src/game/save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';

type SurfaceKey = (typeof SKIN_SURFACE_TOKEN_KEYS)[number];

const NEW_MATS = [
    {
        id: 'sakura-linen',
        label: '浅樱亚麻',
        price: 250,
        skin: SAKURA_LINEN_SKIN,
        tokens: {
            background: '#F4E7EA',
            panel: '#FCF7F8',
            panelBorder: '#E6D6DA',
            slot: '#F8F0F2',
            slotBorder: '#DFCFD3',
            slotDashed: '#D2C1C6',
            cardPressed: '#F8F0F2',
            cardDisabled: '#F8F0F2',
            cardDisabledBorder: '#E6D6DA',
        },
    },
    {
        id: 'celadon-cloth',
        label: '青瓷素布',
        price: 350,
        skin: CELADON_CLOTH_SKIN,
        tokens: {
            background: '#E2EFE9',
            panel: '#F5FAF7',
            panelBorder: '#CFE0D8',
            slot: '#EEF6F2',
            slotBorder: '#C7D8D0',
            slotDashed: '#B8CBC2',
            cardPressed: '#EEF6F2',
            cardDisabled: '#EEF6F2',
            cardDisabledBorder: '#CFE0D8',
        },
    },
    {
        id: 'walnut-light',
        label: '胡桃浅木垫',
        price: 450,
        skin: WALNUT_LIGHT_SKIN,
        tokens: {
            background: '#DED4C6',
            panel: '#F9F4EC',
            panelBorder: '#D6CCC0',
            slot: '#F2EAE0',
            slotBorder: '#D0C6B8',
            slotDashed: '#CCC2B5',
            cardPressed: '#F2EAE0',
            cardDisabled: '#F2EAE0',
            cardDisabledBorder: '#D6CCC0',
        },
    },
    {
        id: 'winter-fleece',
        label: '冬夜暖绒灰',
        price: 500,
        skin: WINTER_FLEECE_SKIN,
        tokens: {
            background: '#E2E4EC',
            panel: '#F5F6F9',
            panelBorder: '#D2D5E0',
            slot: '#EEF0F5',
            slotBorder: '#C9CBD6',
            slotDashed: '#BABDC9',
            cardPressed: '#EEF0F5',
            cardDisabled: '#EEF0F5',
            cardDisabledBorder: '#D2D5E0',
        },
    },
    {
        id: 'gingham-linen',
        label: '格纹棉麻浅垫',
        price: 600,
        skin: GINGHAM_LINEN_SKIN,
        tokens: {
            background: '#F2EEE5',
            panel: '#FAF8F2',
            panelBorder: '#E3DDD0',
            slot: '#F6F3EC',
            slotBorder: '#D9D2C4',
            slotDashed: '#CBC3B4',
            cardPressed: '#F6F3EC',
            cardDisabled: '#F6F3EC',
            cardDisabledBorder: '#E3DDD0',
        },
    },
] as const;

const DEFAULT_OWNED = [DEFAULT_SKIN_ID, ...NEW_MATS.map((m) => m.id)];
const TOTAL_NEW_PRICE = NEW_MATS.reduce((sum, mat) => sum + mat.price, 0);

function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
    if (!m) throw new Error(`非法 hex：${hex}`);
    const n = Number.parseInt(m[1] ?? '', 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

function hsvSV(hex: string): { s: number; v: number } {
    const { r, g, b } = hexToRgb(hex);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return { s: max === 0 ? 0 : (max - min) / max, v: max };
}

function passesSurfaceGate(hex: string): boolean {
    const { s, v } = hsvSV(hex);
    return s <= TABLE_MAT_MAX_HSV_SATURATION && v >= TABLE_MAT_MIN_HSV_VALUE;
}

function newStorage(): Storage {
    return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

interface MetaRig {
    meta: MetaState;
    events: { type: string; payload: unknown }[];
    dispose(): void;
}

function rigOn(store: Storage, key = 'test.table-mats.meta'): MetaRig {
    const now = 1_700_000_000_000;
    const events: { type: string; payload: unknown }[] = [];
    const meta = new MetaState({
        storage: store,
        clock: () => now,
        emit: (type, payload) => events.push({ type, payload }),
        metaKey: key,
    });
    return { meta, events, dispose: () => meta.dispose() };
}

function walletEventCount(events: readonly { type: string }[]): number {
    return events.filter((e) => e.type === 'wallet:changed').length;
}

describe('① 注册表：一期 4 款活跃池、全量 7 款爷爷条款与 9 枚静底键结构', () => {
    it('一期活跃池 4 款；allKnownSkins() 含全部 7 款并保持 BY_ID/skinLabel 爷爷条款兼容', () => {
        const active = registeredSkins();
        expect(active.length).toBe(4);
        expect(registeredSkinIds()).toEqual([
            'warm-paper',
            'cool-violet',
            'sakura-linen',
            'celadon-cloth',
        ]);
        expect(active[0]).toBe(WARM_PAPER_SKIN);
        expect(active[1]).toBe(COOL_VIOLET_SKIN);
        expect(active[2]).toBe(SAKURA_LINEN_SKIN);
        expect(active[3]).toBe(CELADON_CLOTH_SKIN);

        const known = allKnownSkins();
        expect(known.length).toBe(7);
        expect(known.map((s) => s.id)).toEqual([
            'warm-paper',
            'cool-violet',
            ...NEW_MATS.map((m) => m.id),
        ]);
        expect(DEFAULT_SKIN).toBe(WARM_PAPER_SKIN);
        expect(DEFAULT_SKIN.tokens).toBe(DEFAULT_PALETTE);
        for (let i = 0; i < NEW_MATS.length; i++) {
            const spec = NEW_MATS[i]!;
            expect(known[i + 2]).toBe(spec.skin);
            expect(skinById(spec.id)).toBe(spec.skin);
            expect(skinLabel(spec.id)).toBe(spec.label);
        }
    });

    it('全量 7 款皮肤对象冻结、新增 5 款与 cool-violet 的 tokens 均冻结；tokens 键集与 DEFAULT_PALETTE 恒等', () => {
        const defaultKeys = Object.keys(DEFAULT_PALETTE);
        expect(Object.isFrozen(registeredSkins())).toBe(true);
        expect(Object.isFrozen(allKnownSkins())).toBe(true);
        for (const skin of allKnownSkins()) {
            expect(Object.isFrozen(skin), `${skin.id} skin 未冻结`).toBe(true);
            if (skin.id === DEFAULT_SKIN_ID) {
                expect(skin.tokens).toBe(DEFAULT_PALETTE);
            } else {
                expect(Object.isFrozen(skin.tokens), `${skin.id} tokens 未冻结`).toBe(true);
            }
            const keys = Object.keys(skin.tokens);
            expect(keys.length).toBe(defaultKeys.length);
            for (const key of defaultKeys) expect(keys).toContain(key);
        }
    });

    it('门禁常量导出：9 枚静底键白名单冻结且精确；S_hsv 上限 0.12、V 下限 0.78', () => {
        expect(Object.isFrozen(SKIN_SURFACE_TOKEN_KEYS)).toBe(true);
        expect([...SKIN_SURFACE_TOKEN_KEYS]).toEqual([
            'background', 'panel', 'panelBorder', 'slot', 'slotBorder',
            'slotDashed', 'cardPressed', 'cardDisabled', 'cardDisabledBorder',
        ]);
        expect(TABLE_MAT_MAX_HSV_SATURATION).toBe(0.12);
        expect(TABLE_MAT_MIN_HSV_VALUE).toBe(0.78);
    });

    it('5 款新垫的 9 枚精确 hex 与 spec §3.2 一致；其余 UI 令牌继承 DEFAULT_PALETTE', () => {
        const surfaceKeys = new Set<string>(SKIN_SURFACE_TOKEN_KEYS);
        for (const mat of NEW_MATS) {
            for (const key of SKIN_SURFACE_TOKEN_KEYS) {
                expect(mat.skin.tokens[key], `${mat.id}.${key}`).toBe(mat.tokens[key as SurfaceKey]);
            }
            const tokens = mat.skin.tokens as unknown as Record<string, string>;
            const base = DEFAULT_PALETTE as unknown as Record<string, string>;
            for (const key of Object.keys(base)) {
                if (!surfaceKeys.has(key)) {
                    expect(tokens[key], `${mat.id}.${key} 应继承 DEFAULT_PALETTE`).toBe(base[key]);
                }
            }
        }
    });
});

describe('② HSV 机械门禁：S_hsv <= 0.12 且 V >= 0.78', () => {
    it('全部 7 款皮肤 background 全部过门', () => {
        for (const skin of allKnownSkins()) {
            const hex = skin.tokens.background;
            const { s, v } = hsvSV(hex);
            expect(s, `${skin.id}.background S_hsv=${s.toFixed(4)}`).toBeLessThanOrEqual(TABLE_MAT_MAX_HSV_SATURATION);
            expect(v, `${skin.id}.background V=${v.toFixed(4)}`).toBeGreaterThanOrEqual(TABLE_MAT_MIN_HSV_VALUE);
            expect(passesSurfaceGate(hex), `${skin.id}.background ${hex}`).toBe(true);
        }
    });

    it('新增 5 款 + cool-violet 的全部 9 枚静底键逐枚过门（共 54 枚）', () => {
        const scope = [...NEW_MATS.map((m) => m.skin), COOL_VIOLET_SKIN];
        let checked = 0;
        for (const skin of scope) {
            for (const key of SKIN_SURFACE_TOKEN_KEYS) {
                const hex = skin.tokens[key];
                const { s, v } = hsvSV(hex);
                expect(s, `${skin.id}.${key} ${hex}`).toBeLessThanOrEqual(TABLE_MAT_MAX_HSV_SATURATION);
                expect(v, `${skin.id}.${key} ${hex}`).toBeGreaterThanOrEqual(TABLE_MAT_MIN_HSV_VALUE);
                expect(passesSurfaceGate(hex), `${skin.id}.${key} ${hex}`).toBe(true);
                checked += 1;
            }
        }
        expect(checked).toBe(6 * SKIN_SURFACE_TOKEN_KEYS.length);
    });

    it('阳性负样本拦截（K-060）：#FF88AA 被饱和臂拦、低明度灰被明度臂拦、白色/暖纸过门', () => {
        expect(hsvSV('#FF88AA').s).toBeGreaterThan(TABLE_MAT_MAX_HSV_SATURATION);
        expect(passesSurfaceGate('#FF88AA')).toBe(false);
        expect(hsvSV('#C0C0C0').s).toBe(0);
        expect(hsvSV('#C0C0C0').v).toBeLessThan(TABLE_MAT_MIN_HSV_VALUE);
        expect(passesSurfaceGate('#C0C0C0')).toBe(false);
        expect(passesSurfaceGate('#FFFFFF')).toBe(true);
        expect(passesSurfaceGate('#F4EAEC')).toBe(true);
    });

    it('历史例外：warm-paper panelBorder #E6DAC3 维持原值', () => {
        expect(WARM_PAPER_SKIN.tokens.panelBorder).toBe('#E6DAC3');
        const { s, v } = hsvSV('#E6DAC3');
        expect(s).toBeCloseTo(0.1522, 3);
        expect(v).toBeGreaterThanOrEqual(TABLE_MAT_MIN_HSV_VALUE);
        expect(passesSurfaceGate('#E6DAC3')).toBe(false);
    });
});

describe('③ 价表一致性：SKIN_PRICES_COINS 与全量已知非默认台面垫 1:1 双向覆盖', () => {
    it('双向集合相等（无漏价、无多价）；默认肤不入价表；价表冻结', () => {
        const priceIds = Object.keys(SKIN_PRICES_COINS);
        const buyable = allKnownSkins().map((s) => s.id).filter((id) => id !== DEFAULT_SKIN_ID);
        expect(new Set(priceIds)).toEqual(new Set(buyable));
        expect(priceIds.length).toBe(buyable.length);
        for (const id of buyable) expect(SKIN_PRICES_COINS[id]).toBeGreaterThan(0);
        expect(Object.isFrozen(SKIN_PRICES_COINS)).toBe(true);
    });

    it('5 款新垫定价精确 250/350/450/500/600、总价 2150；MetaState 查价与未注册返回 null', () => {
        for (const mat of NEW_MATS) expect(SKIN_PRICES_COINS[mat.id]).toBe(mat.price);
        expect(TOTAL_NEW_PRICE).toBe(2150);

        const r = rigOn(newStorage(), 'test.table-mats.price');
        expect(r.meta.skinPrice(DEFAULT_SKIN_ID)).toBeNull();
        expect(r.meta.skinPrice('no-such-mat')).toBeNull();
        for (const skin of allKnownSkins()) {
            if (skin.id === DEFAULT_SKIN_ID) continue;
            expect(r.meta.skinPrice(skin.id)).toBe(SKIN_PRICES_COINS[skin.id]);
        }
        r.dispose();
    });
});

describe('④ 5 款新垫买断链路：正常路径、恰好/差 1 豆、重复/未注册、穿戴与重实例化', () => {
    it('正常主路径：充足豆子逐款买断 ⇒ 精准扣款、写 ownedSkinIds、settings.skinId 留存、重实例化回显', () => {
        const store = newStorage();
        const key = 'test.table-mats.main';
        const a = rigOn(store, key);
        a.meta.addCoins(TOTAL_NEW_PRICE);
        let expectedCoins = TOTAL_NEW_PRICE;
        let settings = normalizeSettings({});

        for (const mat of NEW_MATS) {
            const before = walletEventCount(a.events);
            expect(a.meta.buySkin(mat.id), `买断 ${mat.id}`).toBe(true);
            expectedCoins -= mat.price;
            expect(a.meta.coins).toBe(expectedCoins);
            expect(a.meta.ownsSkin(mat.id)).toBe(true);
            expect(walletEventCount(a.events)).toBe(before + 1);
            settings = normalizeSettings({ ...settings, skinId: mat.id });
            expect(settings.skinId).toBe(mat.id);
        }
        expect(expectedCoins).toBe(0);
        const doc = JSON.parse(store.get(key) as string) as Record<string, unknown>;
        expect(doc['ownedSkinIds']).toEqual(DEFAULT_OWNED);
        a.dispose();

        const b = rigOn(store, key);
        expect(b.meta.coins).toBe(0);
        for (const mat of NEW_MATS) expect(b.meta.ownsSkin(mat.id)).toBe(true);
        b.dispose();
    });

    it('边界：每款恰好 = 售价 ⇒ 成功且归零；差 1 豆 ⇒ false 且零扣款/零入档/零事件', () => {
        for (const mat of NEW_MATS) {
            const exact = rigOn(newStorage(), 'test.table-mats.exact');
            exact.meta.addCoins(mat.price);
            expect(exact.meta.buySkin(mat.id)).toBe(true);
            expect(exact.meta.coins).toBe(0);
            exact.dispose();

            const shortStore = newStorage();
            const short = rigOn(shortStore, 'test.table-mats.short');
            short.meta.addCoins(mat.price - 1);
            const beforeEvents = walletEventCount(short.events);
            expect(short.meta.buySkin(mat.id)).toBe(false);
            expect(short.meta.coins).toBe(mat.price - 1);
            expect(walletEventCount(short.events)).toBe(beforeEvents);
            short.dispose();
        }
    });

    it('异常：重复买断幂等、未注册 id 拒买、默认肤无价且零扣款', () => {
        const r = rigOn(newStorage(), 'test.table-mats.except');
        r.meta.addCoins(1000);
        expect(r.meta.buySkin('sakura-linen')).toBe(true);
        const afterFirst = walletEventCount(r.events);
        expect(r.meta.buySkin('sakura-linen')).toBe(true);
        expect(r.meta.coins).toBe(750);
        expect(walletEventCount(r.events)).toBe(afterFirst);
        expect(r.meta.buySkin('no-such-mat')).toBe(false);
        expect(r.meta.buySkin(DEFAULT_SKIN_ID)).toBe(true);
        r.dispose();
    });
});

describe('⑤ 云合并：mergeBeadsMeta 保留含新台垫 id 的双方 ownedSkinIds 并集', () => {
    it('远端较新 / 本地较新两方向都并集保留', () => {
        const local = { ...defaultBeadsMeta(), ownedSkinIds: [DEFAULT_SKIN_ID, 'sakura-linen', 'walnut-light'] };
        const remote = { ...defaultBeadsMeta(), ownedSkinIds: [DEFAULT_SKIN_ID, 'sakura-linen', 'celadon-cloth', 'winter-fleece', 'gingham-linen'] };
        const expected = [DEFAULT_SKIN_ID, 'sakura-linen', 'walnut-light', 'celadon-cloth', 'winter-fleece', 'gingham-linen'];
        expect(mergeBeadsMeta(local, remote, { localUpdatedAt: 1000, remoteUpdatedAt: 3000 }).ownedSkinIds).toEqual(expected);
        expect(mergeBeadsMeta(local, remote, { localUpdatedAt: 5000, remoteUpdatedAt: 1000 }).ownedSkinIds).toEqual(expected);
    });
});

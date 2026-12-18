/**
 * WXG-T-1330 · Beads Phase 3 契约与台面垫（spec = production/specs/beads-phase3-contracts-and-table-mats/spec.md）
 * ─────────────────────────────────────────────────────────────────────────────
 * 验收真源：spec.md §6（正常主路径 / 边界空状态 / 异常不兼容三段场景）与 §3.2/§3.3。
 * 纪律：
 *  - K-035：驱动真实现物（MetaState / normalizeSettings / mergeBeadsMeta），不造替身；
 *  - K-060：饱和度门禁必配阳性负样本（#FF88AA 等）与同坐标正向对照；
 *  - K-064：消费端（HSV 复算、价表双向覆盖率）自行从构造事实推导，不采信自报声明；
 *  - K-174：注册表与价表两处登记用双向集合门锁住，防漂移。
 *  - 用户 2026-12-18 拍板：spec §3.2 已锁定 hex 中三枚 `slotDashed` 的 V 为 0.7882–0.7961，
 *    与 §3.3 原 `0.80` 冲突 ⇒ `TABLE_MAT_MIN_HSV_VALUE` 放宽为 0.78（hex / 饱和度红线均不改）。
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
    registeredSkinIds,
    registeredSkins,
    skinById,
    skinLabel,
} from '../src/config/skins/registry.js';
import { COOL_VIOLET_SKIN } from '../src/config/skins/cool-violet.js';
import { WARM_PAPER_SKIN } from '../src/config/skins/warm-paper.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { SKIN_PRICES_COINS } from '../src/config/tuning.js';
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
            background: '#F4EAEC',
            panel: '#FCF7F8',
            panelBorder: '#E6D8DB',
            slot: '#F8F1F3',
            slotBorder: '#DFD0D4',
            slotDashed: '#D2C1C6',
            cardPressed: '#F8F1F3',
            cardDisabled: '#F8F1F3',
            cardDisabledBorder: '#E6D8DB',
        },
    },
    {
        id: 'celadon-cloth',
        label: '青瓷素布',
        price: 350,
        skin: CELADON_CLOTH_SKIN,
        tokens: {
            background: '#E6EFEA',
            panel: '#F5FAF7',
            panelBorder: '#D2E0D9',
            slot: '#EFF6F2',
            slotBorder: '#C7D8D0',
            slotDashed: '#B8CBC2',
            cardPressed: '#EFF6F2',
            cardDisabled: '#EFF6F2',
            cardDisabledBorder: '#D2E0D9',
        },
    },
    {
        id: 'walnut-light',
        label: '胡桃浅木垫',
        price: 450,
        skin: WALNUT_LIGHT_SKIN,
        tokens: {
            background: '#EDE4D7',
            panel: '#F9F4EC',
            panelBorder: '#DED6CA',
            slot: '#F4ECE2',
            slotBorder: '#D6CDC0',
            slotDashed: '#CCC2B5',
            cardPressed: '#F4ECE2',
            cardDisabled: '#F4ECE2',
            cardDisabledBorder: '#DED6CA',
        },
    },
    {
        id: 'winter-fleece',
        label: '冬夜暖绒灰',
        price: 500,
        skin: WINTER_FLEECE_SKIN,
        tokens: {
            background: '#E6E7EC',
            panel: '#F5F6F9',
            panelBorder: '#D4D6DF',
            slot: '#EFEFF4',
            slotBorder: '#C9CBD6',
            slotDashed: '#BABDC9',
            cardPressed: '#EFEFF4',
            cardDisabled: '#EFEFF4',
            cardDisabledBorder: '#D4D6DF',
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

// ─────────────────────────────────────────────────────────────────── helpers

function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
    if (!m) throw new Error(`非法 hex：${hex}`);
    const n = Number.parseInt(m[1] ?? '', 16);
    return {
        r: ((n >> 16) & 255) / 255,
        g: ((n >> 8) & 255) / 255,
        b: (n & 255) / 255,
    };
}

/** spec §3.3 口径：`S_hsv = max === 0 ? 0 : (max - min) / max`、`V = max`（r,g,b ∈ [0,1]）。 */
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

// ══════════════════ ① 注册表冻结、索引锚定与 9 枚静底键结构

describe('① 注册表：7 款冻结台面垫、REGISTRY[0/1] 锚定与 9 枚静底键结构', () => {
    it('全池 7 款；REGISTRY[0] = WARM_PAPER、[1] = COOL_VIOLET 不变；5 款新垫按单价升序追加于 [2..6]', () => {
        const skins = registeredSkins();
        expect(skins.length).toBe(7);
        expect(registeredSkinIds()).toEqual([
            'warm-paper',
            'cool-violet',
            ...NEW_MATS.map((m) => m.id),
        ]);
        expect(skins[0]).toBe(WARM_PAPER_SKIN);
        expect(skins[1]).toBe(COOL_VIOLET_SKIN);
        expect(DEFAULT_SKIN).toBe(WARM_PAPER_SKIN);
        expect(DEFAULT_SKIN.id).toBe('warm-paper');
        expect(DEFAULT_SKIN.tokens).toBe(DEFAULT_PALETTE); // 默认肤仍直引 DEFAULT_PALETTE（史证身份）
        for (let i = 0; i < NEW_MATS.length; i++) {
            const spec = NEW_MATS[i]!;
            expect(skins[i + 2]).toBe(spec.skin);
            expect(spec.skin.id).toBe(spec.id);
            expect(spec.skin.label).toBe(spec.label);
            expect(skinById(spec.id)).toBe(spec.skin);
            expect(skinLabel(spec.id)).toBe(spec.label);
        }
    });

    it('全池 7 款皮肤对象冻结、新增 5 款与 cool-violet 的 tokens 均冻结；tokens 键集与 DEFAULT_PALETTE 恒等', () => {
        const defaultKeys = Object.keys(DEFAULT_PALETTE);
        expect(Object.isFrozen(registeredSkins())).toBe(true);
        for (const skin of registeredSkins()) {
            expect(Object.isFrozen(skin), `${skin.id} skin 未冻结`).toBe(true);
            if (skin.id === DEFAULT_SKIN_ID) {
                // 默认肤直引 DEFAULT_PALETTE（引用身份锚定；palette.ts 不在本单白名单，保持原样）。
                expect(skin.tokens).toBe(DEFAULT_PALETTE);
            } else {
                expect(Object.isFrozen(skin.tokens), `${skin.id} tokens 未冻结`).toBe(true);
            }
            const keys = Object.keys(skin.tokens);
            expect(keys.length).toBe(defaultKeys.length);
            for (const key of defaultKeys) expect(keys).toContain(key);
        }
        for (const mat of NEW_MATS) {
            expect(Object.isFrozen(mat.skin)).toBe(true);
            expect(Object.isFrozen(mat.skin.tokens)).toBe(true);
        }
    });

    it('门禁常量导出：9 枚静底键白名单冻结且精确；S_hsv 上限 0.12、V 下限 0.78', () => {
        expect(Object.isFrozen(SKIN_SURFACE_TOKEN_KEYS)).toBe(true);
        expect([...SKIN_SURFACE_TOKEN_KEYS]).toEqual([
            'background',
            'panel',
            'panelBorder',
            'slot',
            'slotBorder',
            'slotDashed',
            'cardPressed',
            'cardDisabled',
            'cardDisabledBorder',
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

// ══════════════════ ② HSV 饱和度 / 明度机械门禁（含 K-060 负样本）

describe('② HSV 机械门禁：S_hsv <= 0.12 且 V >= 0.78', () => {
    it('7 款皮肤 background 全部过门（含默认暖纸与历史面板例外之外的真实门禁）', () => {
        for (const skin of registeredSkins()) {
            const hex = skin.tokens.background;
            const { s, v } = hsvSV(hex);
            expect(s, `${skin.id}.background S_hsv=${s.toFixed(4)}`).toBeLessThanOrEqual(
                TABLE_MAT_MAX_HSV_SATURATION,
            );
            expect(v, `${skin.id}.background V=${v.toFixed(4)}`).toBeGreaterThanOrEqual(
                TABLE_MAT_MIN_HSV_VALUE,
            );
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
                expect(
                    s,
                    `${skin.id}.${key} ${hex} S_hsv=${s.toFixed(4)} 超 ${TABLE_MAT_MAX_HSV_SATURATION}`,
                ).toBeLessThanOrEqual(TABLE_MAT_MAX_HSV_SATURATION);
                expect(
                    v,
                    `${skin.id}.${key} ${hex} V=${v.toFixed(4)} 低于 ${TABLE_MAT_MIN_HSV_VALUE}`,
                ).toBeGreaterThanOrEqual(TABLE_MAT_MIN_HSV_VALUE);
                expect(passesSurfaceGate(hex), `${skin.id}.${key} ${hex}`).toBe(true);
                checked += 1;
            }
        }
        expect(checked).toBe(6 * SKIN_SURFACE_TOKEN_KEYS.length);
    });

    it('阳性负样本拦截（K-060）：#FF88AA 被饱和臂拦、低明度灰被明度臂拦、白色/暖纸过门', () => {
        // 负样本 ①：高饱和（S≈0.4667 > 0.12），V=1 不背锅 ⇒ 专测饱和度臂。
        expect(hsvSV('#FF88AA').s).toBeGreaterThan(TABLE_MAT_MAX_HSV_SATURATION);
        expect(passesSurfaceGate('#FF88AA')).toBe(false);
        // 负样本 ②：零饱和但 V≈0.7529 < 0.78 ⇒ 专测明度臂。
        expect(hsvSV('#C0C0C0').s).toBe(0);
        expect(hsvSV('#C0C0C0').v).toBeLessThan(TABLE_MAT_MIN_HSV_VALUE);
        expect(passesSurfaceGate('#C0C0C0')).toBe(false);
        // 正向对照（K-060）：同门禁对合法浅底确实放行，证明门禁非永假。
        expect(passesSurfaceGate('#FFFFFF')).toBe(true);
        expect(passesSurfaceGate('#F4EAEC')).toBe(true);
    });

    it('历史例外：warm-paper panelBorder #E6DAC3 维持原值（不入 9 键门禁面，S≈0.1522 若入门会 FAIL）', () => {
        expect(WARM_PAPER_SKIN.tokens.panelBorder).toBe('#E6DAC3');
        const { s, v } = hsvSV('#E6DAC3');
        expect(s).toBeCloseTo(0.1522, 3);
        expect(v).toBeGreaterThanOrEqual(TABLE_MAT_MIN_HSV_VALUE);
        expect(passesSurfaceGate('#E6DAC3')).toBe(false); // 证明门禁有牙齿：并非把 0.1522 当合法
    });
});

// ══════════════════ ③ SKIN_PRICES_COINS 与非默认注册表 1:1 双向覆盖

describe('③ 价表一致性：SKIN_PRICES_COINS 与非默认注册表 1:1 双向覆盖', () => {
    it('双向集合相等（无漏价、无多价）；默认肤不入价表；价表冻结', () => {
        const priceIds = Object.keys(SKIN_PRICES_COINS);
        const buyable = registeredSkinIds().filter((id) => id !== DEFAULT_SKIN_ID);
        expect(new Set(priceIds)).toEqual(new Set(buyable));
        expect(priceIds.length).toBe(buyable.length);
        for (const id of buyable) expect(SKIN_PRICES_COINS[id]).toBeGreaterThan(0);
        for (const id of priceIds) {
            expect(registeredSkinIds()).toContain(id);
            expect(id).not.toBe(DEFAULT_SKIN_ID);
        }
        expect(Object.isFrozen(SKIN_PRICES_COINS)).toBe(true);
    });

    it('5 款新垫定价精确 250/350/450/500/600、总价 2150；MetaState 查价与未注册返回 null', () => {
        for (const mat of NEW_MATS) expect(SKIN_PRICES_COINS[mat.id]).toBe(mat.price);
        expect(TOTAL_NEW_PRICE).toBe(2150);

        const r = rigOn(newStorage(), 'test.table-mats.price');
        expect(r.meta.skinPrice(DEFAULT_SKIN_ID)).toBeNull(); // 默认肤初始拥有、⛔ 无价可买
        expect(r.meta.skinPrice('no-such-mat')).toBeNull();
        for (const id of registeredSkinIds()) {
            if (id === DEFAULT_SKIN_ID) continue;
            expect(r.meta.skinPrice(id)).toBe(SKIN_PRICES_COINS[id]);
        }
        r.dispose();
    });
});

// ══════════════════ ④ 买断 / 边界 / 异常 / 留存与重实例化

describe('④ 5 款新垫买断链路：正常路径、恰好/差 1 豆、重复/未注册、穿戴与重实例化', () => {
    it('正常主路径：充足豆子逐款买断 ⇒ 精准扣款、写 ownedSkinIds、settings.skinId 留存、重实例化回显', () => {
        const store = newStorage();
        const key = 'test.table-mats.main';
        const a = rigOn(store, key);
        a.meta.addCoins(TOTAL_NEW_PRICE);
        expect(a.meta.coins).toBe(2150);
        let expectedCoins = TOTAL_NEW_PRICE;
        let settings = normalizeSettings({});
        expect(settings.skinId).toBe(DEFAULT_SKIN_ID);

        for (const mat of NEW_MATS) {
            const before = walletEventCount(a.events);
            expect(a.meta.buySkin(mat.id), `买断 ${mat.id}`).toBe(true);
            expectedCoins -= mat.price;
            expect(a.meta.coins, `${mat.id} 扣款后余额`).toBe(expectedCoins);
            expect(a.meta.ownsSkin(mat.id)).toBe(true);
            expect(walletEventCount(a.events)).toBe(before + 1);
            // 切换/穿戴 settings.skinId：normalizeSettings 原样保留新 id（含序列化往返）。
            settings = normalizeSettings({ ...settings, skinId: mat.id });
            expect(settings.skinId).toBe(mat.id);
            const roundTrip = normalizeSettings(JSON.parse(JSON.stringify({ skinId: mat.id })));
            expect(roundTrip.skinId).toBe(mat.id);
        }
        expect(expectedCoins).toBe(0);
        expect(settings.skinId).toBe('gingham-linen');

        // 落档事实：ownedSkinIds 含默认 + 5 款新垫（按买断序）。
        const raw = store.get(key);
        expect(typeof raw).toBe('string');
        const doc = JSON.parse(raw as string) as Record<string, unknown>;
        expect(doc['ownedSkinIds']).toEqual(DEFAULT_OWNED);
        a.dispose();

        // 重实例化：拥有态与余额完整回显。
        const b = rigOn(store, key);
        expect(b.meta.coins).toBe(0);
        expect(b.meta.ownsSkin(DEFAULT_SKIN_ID)).toBe(true);
        for (const mat of NEW_MATS) expect(b.meta.ownsSkin(mat.id), `重载拥有 ${mat.id}`).toBe(true);
        b.dispose();
    });

    it('边界：每款恰好 = 售价 ⇒ 成功且余额归零；差 1 豆 ⇒ false 且零扣款/零入档/零事件', () => {
        for (const mat of NEW_MATS) {
            const exactStore = newStorage();
            const exact = rigOn(exactStore, 'test.table-mats.exact');
            exact.meta.addCoins(mat.price);
            expect(exact.meta.buySkin(mat.id), `${mat.id} 恰好够买`).toBe(true);
            expect(exact.meta.coins).toBe(0);
            expect(exact.meta.ownsSkin(mat.id)).toBe(true);
            exact.dispose();

            const shortStore = newStorage();
            const short = rigOn(shortStore, 'test.table-mats.short');
            short.meta.addCoins(mat.price - 1);
            const beforeEvents = walletEventCount(short.events);
            expect(short.meta.buySkin(mat.id), `${mat.id} 差 1 豆`).toBe(false);
            expect(short.meta.coins, '不足 ⇒ 零扣款').toBe(mat.price - 1);
            expect(short.meta.ownsSkin(mat.id)).toBe(false);
            expect(walletEventCount(short.events), '失败 ⇒ 零 wallet:changed').toBe(beforeEvents);
            const persisted = JSON.parse(shortStore.get('test.table-mats.short') as string) as Record<
                string,
                unknown
            >;
            expect(persisted['ownedSkinIds']).toEqual([DEFAULT_SKIN_ID]);
            short.dispose();
        }
    });

    it('异常：重复买断幂等（true 零扣款零事件）、未注册 id 拒买（false）、默认肤无价且零扣款', () => {
        const r = rigOn(newStorage(), 'test.table-mats.except');
        r.meta.addCoins(1000);
        expect(r.meta.buySkin('sakura-linen')).toBe(true);
        expect(r.meta.coins).toBe(750);
        const afterFirst = walletEventCount(r.events);
        for (let i = 0; i < 3; i++) {
            expect(r.meta.buySkin('sakura-linen'), '已拥有再买 = 幂等 true').toBe(true);
        }
        expect(r.meta.coins, '重复买断不得再扣款').toBe(750);
        expect(walletEventCount(r.events), '重复买断零新事件').toBe(afterFirst);

        expect(r.meta.buySkin('no-such-mat')).toBe(false);
        expect(r.meta.ownsSkin('no-such-mat')).toBe(false);
        expect(r.meta.coins).toBe(750);

        // 默认肤：初始拥有且不在价目表，skinPrice=null；buySkin 走「已拥有 ⇒ true」早退，零扣款零事件。
        expect(r.meta.skinPrice(DEFAULT_SKIN_ID)).toBeNull();
        expect(r.meta.ownsSkin(DEFAULT_SKIN_ID)).toBe(true);
        expect(r.meta.buySkin(DEFAULT_SKIN_ID)).toBe(true);
        expect(r.meta.coins).toBe(750);
        expect(walletEventCount(r.events)).toBe(afterFirst);
        r.dispose();
    });
});

// ══════════════════ ⑤ CRDT 云合并

describe('⑤ 云合并：mergeBeadsMeta 保留含新台垫 id 的双方 ownedSkinIds 并集', () => {
    it('远端较新 / 本地较新两方向都并集保留（K-064：结果由构造事实复算）', () => {
        const local = {
            ...defaultBeadsMeta(),
            ownedSkinIds: [DEFAULT_SKIN_ID, 'sakura-linen', 'walnut-light'],
        };
        const remote = {
            ...defaultBeadsMeta(),
            ownedSkinIds: [
                DEFAULT_SKIN_ID,
                'sakura-linen',
                'celadon-cloth',
                'winter-fleece',
                'gingham-linen',
            ],
        };
        const expected = [
            DEFAULT_SKIN_ID,
            'sakura-linen',
            'walnut-light',
            'celadon-cloth',
            'winter-fleece',
            'gingham-linen',
        ];

        const remoteFresher = mergeBeadsMeta(local, remote, {
            localUpdatedAt: 1000,
            remoteUpdatedAt: 3000,
        });
        expect(remoteFresher.ownedSkinIds).toEqual(expected);

        const localFresher = mergeBeadsMeta(local, remote, {
            localUpdatedAt: 5000,
            remoteUpdatedAt: 1000,
        });
        expect(localFresher.ownedSkinIds).toEqual(expected);

        for (const mat of NEW_MATS) {
            expect(remoteFresher.ownedSkinIds).toContain(mat.id);
            expect(localFresher.ownedSkinIds).toContain(mat.id);
        }
    });
});

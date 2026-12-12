/**
 * `[WXG-T-1257 · 方案 A]` 棋盘 GPU 节点级缩放 —— 纯逻辑世界池与逆变换的**全场景判据**。
 *
 * 被测 = `games/beads/src/view/bead-tint-mask.ts` 的引擎无关三件（`mapWorldBlitToLocal` /
 * `quantizeWorldSlotKey` / `WorldKeyedSlotPool`），与 Cocos 宿主 `beads-blit-carrier.ts`
 * **共源**（K-110：宿主吃同一实现，单测即可钉住 spec §6 全部 5 类场景的数学面；
 * 宿主形态（setter 计数 / 节点树）由 `blit-carrier-reuse.test.ts` 静态门另锁）。
 *
 * 判据总纲（spec §6）：
 *  1. 正常主路径 —— 多倍率往返坐标精确等价 + tile/珠稳态尺寸恒定（setter 写入归零的数学前提）；
 *  2. 视口裁剪边界 —— 剔除/恢复期剩余格槽位 100% 不变（零池位错位雪崩）；
 *  3. 同帧撞键 + 键表高水位 —— 溢出不覆写、CAP 清零回收（无越界/无抛错/无无限增长）；
 *  4. 作用域隔离 + 切页清零 —— `deactivateAll` 全停（K-256 弃用层显式收口）；
 *  5. 非法入参降级 —— `scale = 0 / NaN / Infinity / -1` 安全返回 `false`。
 */
import { describe, expect, it } from 'vitest';
import {
    BEAD_PITCH,
} from '../src/config/tuning.js';
import {
    WORLD_COORD_EPS,
    WORLD_POOL_KEY_CAP,
    WORLD_TILE_LOCAL_SIZE,
    WorldKeyedSlotPool,
    isWorldSlotOffscreen,
    mapWorldBlitToLocal,
    quantizeWorldSlotKey,
} from '../src/view/bead-tint-mask.js';

/** 单块盘面 blit（tile 或珠）在设计系左下角 + 尺寸。 */
interface BlitRect {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** 按 spec §3 算式从 blit 矩形合成回世界坐标（验证合成不变式用）。 */
const localToWorld = (lx: number, ly: number, panX: number, panY: number, scale: number) => ({
    x: panX + lx * scale,
    y: panY + ly * scale,
});

describe('WXG-T-1257 场景 1 · 正常主路径（缩放平移期稳态零写入的数学前提）', () => {
    it('多倍率 [0.4..2.5] 往返：局部坐标 × scale + pan 还原世界坐标（合成零偏差）', () => {
        const ox = -100; // Cocos 居中偏移示例（宿主 BlitLayer 节点位 = ox + pan）
        const panX = 13.5;
        const panY = -7.25;
        const rect: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 0, h: 0 };
        for (const scale of [0.4, 0.66, 0.88, 1, 1.35, 1.8, 2.5]) {
            // 全盘 tile（左下角网格）+ 一颗珠（中心偏移的 blit）。
            const blits: BlitRect[] = [
                { x: 96, y: 128, w: 33, h: 33 },   // tile（带 bleed）
                { x: 320, y: 224, w: 30, h: 30 },  // 珠（BEAD_CELL）
                { x: 0, y: 0, w: 30, h: 30 },      // 原点角格
            ];
            for (const b of blits) {
                const ok = mapWorldBlitToLocal(b.x, b.y, b.w, b.h, panX, panY, scale, b.w > 31, rect);
                expect(ok, `scale=${scale}`).toBe(true);
                const world = localToWorld(rect.x, rect.y, panX, panY, scale);
                // 引擎合成：BlitLayer 位 (ox+pan) + 局部中心 × scale === 原世界中心（零偏差）。
                expect(world.x - (b.x + b.w / 2)).toBeCloseTo(0, 12);
                expect(world.y - (b.y + b.h / 2)).toBeCloseTo(0, 12);
                expect(ox + world.x).toBeCloseTo(ox + b.x + b.w / 2, 12);
            }
        }
    });

    it('tile 局部尺寸吸附恒 33（消除 TILE_BLEED / zoom 漂移）；珠保持 30；稳态重复映射零变化', () => {
        expect(WORLD_TILE_LOCAL_SIZE).toBe(BEAD_PITCH + 1); // 32 + 0.5×2 = 33（冻结常量派生）
        const rect: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 0, h: 0 };
        for (const scale of [0.4, 0.8, 1.25, 2.5]) {
            mapWorldBlitToLocal(96, 128, 33, 33, 0, 0, scale, true, rect);
            // 吸附带 ±2 容差：33/0.8 = 41.25 在 33±2 外 ⇒ 不吸附（正确——离轴缩放不硬掰）。
            if (Math.abs(33 / scale - WORLD_TILE_LOCAL_SIZE) <= 2) {
                expect(rect.w).toBe(WORLD_TILE_LOCAL_SIZE);
                expect(rect.h).toBe(WORLD_TILE_LOCAL_SIZE);
            } else {
                expect(rect.w).toBeCloseTo(33 / scale, 12);
            }
        }
        // 静息档 zoom=1：tile 恰 33、珠恰 30，连续两次映射逐字段相等（EPS 门 ⇒ setter 零写入）。
        mapWorldBlitToLocal(96, 128, 33, 33, 0, 0, 1, true, rect);
        const tileAt1 = { ...rect };
        expect(tileAt1.w).toBe(33);
        mapWorldBlitToLocal(96, 128, 33, 33, 0, 0, 1, true, rect);
        expect(rect).toEqual(tileAt1);
        mapWorldBlitToLocal(320, 224, 30, 30, 0, 0, 1, false, rect);
        expect(rect.w).toBe(30);
        expect(rect.h).toBe(30);
        // 静息 pan 帧局部坐标 = 世界坐标（pan=0）。
        expect(rect.x).toBe(335);
        expect(rect.y).toBe(239);
    });

    it('缩放/平移协同帧（drawGrid 屏幕坐标 = 恒等×zoom+pan）：局部坐标 EPS 内稳定 ⇒ setter 门判「未变」', () => {
        const rect: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 0, h: 0 };
        // 恒等相机坐标（drawGrid 不改，zoom 只进 backPan —— spec §5 Out of Scope 的前提）。
        const identityCx = 335;
        const identityCy = 239;
        let prev = { x: NaN, y: NaN, w: NaN, h: NaN };
        let maxMove = 0;
        for (const zoom of [1, 1.0005, 1.001, 1.35, 1.3505, 0.66, 0.6605, 2.5]) {
            const panX = 13.5;
            const panY = -7.25;
            // drawGrid 的真实产出：屏幕系 blit = 恒等 × zoom + pan（tile 尺寸同步放大）。
            mapWorldBlitToLocal(
                identityCx * zoom + panX - 15 * zoom,
                identityCy * zoom + panY - 15 * zoom,
                30 * zoom,
                30 * zoom,
                panX,
                panY,
                zoom,
                false,
                rect,
            );
            expect(rect.x).toBeCloseTo(identityCx, 9);
            expect(rect.y).toBeCloseTo(identityCy, 9);
            expect(rect.w).toBeCloseTo(30, 9);
            if (!Number.isNaN(prev.x)) {
                maxMove = Math.max(maxMove, Math.abs(rect.x - prev.x) + Math.abs(rect.y - prev.y));
            }
            prev = { ...rect };
        }
        // 相邻协同帧间局部坐标差 ≤ EPS ⇒ 宿主尺寸/位置 setter 短路成立（缩放期零写入）。
        expect(maxMove).toBeLessThanOrEqual(WORLD_COORD_EPS);
    });
});

describe('WXG-T-1257 场景 2 · 视口裁剪边界（剔除/恢复期稳态槽位）', () => {
    /** 9×5 盘：第 r 行 c 列的 tile 键序列。 */
    const gridKeys = (rows: number, cols: number, isTile: boolean): number[] => {
        const keys: number[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                keys.push(quantizeWorldSlotKey(c * BEAD_PITCH, r * BEAD_PITCH, isTile));
            }
        }
        return keys;
    };

    it('顶部 3 行离屏剔除再回屏：剩余行槽位 100% 不变，回屏行原槽复用', () => {
        const pool = new WorldKeyedSlotPool();
        const tileKeys = gridKeys(5, 9, true);
        // 帧一：全盘可见 → 分槽。
        pool.beginFrame();
        const full = tileKeys.map((k) => pool.acquireSlot(k));
        const distinctFull = new Set(full).size;
        expect(distinctFull, '全键各得独立槽').toBe(tileKeys.length);
        pool.endFrame(() => {});

        // 帧二：放大 ⇒ 第 0..2 行被剔除（只提交第 3..4 行）。
        pool.beginFrame();
        const partial = tileKeys.slice(3 * 9).map((k) => pool.acquireSlot(k));
        partial.forEach((slot, i) => {
            expect(slot, `剩余行槽位严格不变（行 ${3 + Math.floor(i / 9)}）`).toBe(full[27 + i]);
        });
        // 帧末：第 0..2 行的槽被停用一次。
        const deactivated: number[] = [];
        pool.endFrame((s) => deactivated.push(s));
        const topSlots = new Set(full.slice(0, 27));
        expect(deactivated).toHaveLength(27);
        for (const s of deactivated) expect(topSlots.has(s), '停用恰为被剔除行').toBe(true);

        // 帧三：缩小 ⇒ 第 0..2 行回屏，原槽复用（零新增分配）。
        pool.beginFrame();
        const restored = tileKeys.map((k) => pool.acquireSlot(k));
        expect(restored).toEqual(full);
        expect(pool.size).toBe(tileKeys.length);
        let lateCalls = 0;
        pool.endFrame(() => {
            lateCalls += 1;
        });
        expect(lateCalls, '稳态帧末零停用').toBe(0);
    });
});

describe('WXG-T-1257 场景 3 · 同帧撞键与键表高水位', () => {
    it('同帧撞键：飞行珠落入溢出槽，不覆写盘面珠主槽（帧戳不被顶掉）', () => {
        const pool = new WorldKeyedSlotPool();
        const beadKey = quantizeWorldSlotKey(3 * BEAD_PITCH, 2 * BEAD_PITCH, false);
        pool.beginFrame();
        const boardSlot = pool.acquireSlot(beadKey);
        // 同帧第二个同键命令（飞行珠经停同格心）⇒ 溢出新槽。
        const flySlot = pool.acquireSlot(beadKey);
        expect(flySlot).not.toBe(boardSlot);
        // 下一帧盘面珠仍命中主槽（溢出槽没抢走映射）。
        pool.endFrame(() => {});
        pool.beginFrame();
        expect(pool.acquireSlot(beadKey)).toBe(boardSlot);
    });

    it('键表达 WORLD_POOL_KEY_CAP：beginFrame 清零，跨帧回收未用槽，无越界/无抛错/槽数封顶', () => {
        const cap = WORLD_POOL_KEY_CAP;
        const pool = new WorldKeyedSlotPool(cap);
        const stop = (s: number): void => void s;
        // 塞满 CAP 个键。
        for (let f = 0; f < 4; f += 1) {
            pool.beginFrame();
            for (let k = 0; k < cap; k += 1) pool.acquireSlot(k);
            pool.endFrame(stop);
        }
        expect(pool.size).toBe(cap);
        // 下一帧键数仍 ≥ CAP ⇒ beginFrame 清零；此后旧键（帧一后未再命中）回收复用。
        pool.beginFrame(); // beginFrame 自身清空（键表满）
        const probeSlot = pool.acquireSlot(0); // 键 0 上帧活跃 → 主槽直接命中（清空发生在下一帧才生效）
        expect(probeSlot).toBeGreaterThanOrEqual(0);
        pool.endFrame(stop);
        // 键表满 + 全换新键：安全复用死槽，槽数不超 CAP。
        pool.beginFrame();
        for (let k = cap; k < cap + 500; k += 1) {
            expect(() => pool.acquireSlot(k)).not.toThrow();
        }
        expect(pool.size).toBeLessThanOrEqual(cap);
        pool.endFrame(stop);
        // 再来一轮：键映射被清 ⇒ 槽复用收敛，槽数恒 ≤ CAP（无内存无限增长）。
        for (let f = 0; f < 3; f += 1) {
            pool.beginFrame();
            for (let k = cap + 500; k < cap + 700; k += 1) pool.acquireSlot(k);
            pool.endFrame(stop);
        }
        expect(pool.size).toBeLessThanOrEqual(cap);
    });

    it('`[T-Fix-02]` 键表满清零首帧 500 新键：槽位两两互异（零坍缩），旧键再访不抢新键槽', () => {
        const cap = WORLD_POOL_KEY_CAP;
        const pool = new WorldKeyedSlotPool(cap);
        const stop = (s: number): void => void s;
        // 单帧塞满 CAP 键（全活跃）⇒ 下一帧 beginFrame 触发清零（此刻槽仍全部标活）。
        pool.beginFrame();
        for (let k = 0; k < cap; k += 1) pool.acquireSlot(k);
        pool.endFrame(stop);
        pool.beginFrame(); // 键数 = CAP ⇒ 清空键映射（旧槽 `_slotLive` 仍 true、帧戳 = 上帧）
        // 清零首帧申请 500 个不同新键：两段扫描（死槽 → 本帧未占用）⇒ 各得独立槽，⛔ 坍缩尾槽。
        const slots: number[] = [];
        for (let k = 0; k < 500; k += 1) slots.push(pool.acquireSlot(cap + k));
        expect(new Set(slots).size, '清零首帧 500 键槽位两两互异').toBe(500);
        // 旧键（清零前的键 0）再访：走分配路径拿到**新槽**（映射已删），⛔ 抢占新键已占槽位。
        const oldSlot = pool.acquireSlot(0);
        expect(slots).not.toContain(oldSlot);
        pool.endFrame(stop);
        // 下一帧旧键命中上帧登记的槽（复用前清旧键映射 ⇒ 无别名指向）。
        pool.beginFrame();
        expect(pool.acquireSlot(0)).toBe(oldSlot);
        // 新键 500 个同样原槽复用（清零帧的分配是稳态映射，不是一次性随机）。
        pool.beginFrame();
        for (let k = 0; k < 500; k += 1) {
            expect(pool.acquireSlot(cap + k)).toBe(slots[k]);
        }
    });
});

describe('WXG-T-1257 场景 4 · 切页清零（K-256 弃用层显式收口）', () => {
    it('deactivateAll 停用全部活跃槽并清活；后续帧槽位复用（无残留、无增长）', () => {
        const pool = new WorldKeyedSlotPool();
        const stopped: number[] = [];
        pool.beginFrame();
        const slots = [0, 1, 2].map((i) => pool.acquireSlot(quantizeWorldSlotKey(i * BEAD_PITCH, 0, false)));
        pool.endFrame(() => {});
        // 切菜单：backPan 缺失 ⇒ 宿主 deactivateAll 全停。
        pool.deactivateAll((s) => stopped.push(s));
        expect(new Set(stopped)).toEqual(new Set(slots));
        // 再进对局：槽数不涨、槽位复用。
        pool.beginFrame();
        const reused = [0, 1, 2].map((i) => pool.acquireSlot(quantizeWorldSlotKey(i * BEAD_PITCH, 0, false)));
        expect(reused).toEqual(slots);
        expect(pool.size).toBe(slots.length);
    });
});

describe('WXG-T-1257 场景 5 · 非法变换入参降级', () => {
    const rect: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 0, h: 0 };

    it('scale = 0 / NaN / Infinity / -1（及非有限 pan）⇒ false，out 不被写入 NaN', () => {
        for (const scale of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
            expect(mapWorldBlitToLocal(10, 10, 30, 30, 5, 5, scale, false, rect), `scale=${scale}`).toBe(false);
        }
        expect(mapWorldBlitToLocal(10, 10, 30, 30, Number.NaN, 5, 1, false, rect)).toBe(false);
        expect(mapWorldBlitToLocal(10, 10, 30, 30, 5, Number.NaN, 1, false, rect)).toBe(false);
        expect(mapWorldBlitToLocal(10, 10, 30, 30, Number.POSITIVE_INFINITY, 5, 1, false, rect)).toBe(false);
    });

    it('tile 吸附容差边界（±2）：带 bleed 的 33 局部宽在 [31, 35] 内吸附，出带不吸附', () => {
        // zoom=1：33 → 33 吸附。
        expect(mapWorldBlitToLocal(0, 0, 33, 33, 0, 0, 1, true, rect)).toBe(true);
        expect(rect.w).toBe(33);
        // zoom 使局部宽 = 32（33/1.03125 ≈ 32）⇒ 在 33±2 内 ⇒ 吸附 33。
        expect(mapWorldBlitToLocal(0, 0, 33, 33, 0, 0, 33 / 32, true, rect)).toBe(true);
        expect(rect.w).toBe(33);
        // zoom 使局部宽 = 36.67（33/0.9）⇒ 出带 ⇒ 不吸附（保留真实局部值）。
        expect(mapWorldBlitToLocal(0, 0, 33, 33, 0, 0, 0.9, true, rect)).toBe(true);
        expect(rect.w).toBeCloseTo(33 / 0.9, 12);
        // 珠（isTile=false）永不吸附：缩放 2 倍 ⇒ 局部 15。
        expect(mapWorldBlitToLocal(0, 0, 30, 30, 0, 0, 2, false, rect)).toBe(true);
        expect(rect.w).toBe(15);
    });
});

// ── `[WXG-T-1258]` 离屏滞后停用窗口（spec §6 场景 4：消除快速缩放边缘 active 翻转尖峰）
describe('WXG-T-1258 · 离屏滞后窗口（graceFrames=10）与切页立即清零', () => {
    it('离屏 1..10 帧零停用回调；窗口内回屏直接命中原槽（零 active 翻转）', () => {
        const pool = new WorldKeyedSlotPool(64, 10);
        const stop = (): void => {};
        const key = quantizeWorldSlotKey(0, 0, false);
        // 帧 1：在屏。
        pool.beginFrame();
        const slot = pool.acquireSlot(key);
        pool.endFrame(stop);
        // 连续离屏 1..10 帧：`frame - slotFrame = 1..10` 均 ≤ 窗口 ⇒ 零停用。
        let deactivated = 0;
        for (let off = 1; off <= 10; off += 1) {
            pool.beginFrame();
            pool.endFrame((s) => {
                deactivated += 1;
                void s;
            });
        }
        expect(deactivated, '离屏 ≤ 窗口帧数期间零停用').toBe(0);
        // 窗口内回屏：直接命中原槽（消除边缘格批量 onEnable/onDisable 尖峰的前提）。
        pool.beginFrame();
        expect(pool.acquireSlot(key)).toBe(slot);
        pool.endFrame((s) => {
            deactivated += 1;
            void s;
        });
        expect(deactivated).toBe(0);
    });

    it('连续离屏第 11 帧（frame − slotFrame > 10）恰好触发一次 onDeactivate，此后不再重复', () => {
        const pool = new WorldKeyedSlotPool(64, 10);
        const stop = (): void => {};
        const key = quantizeWorldSlotKey(0, 0, false);
        pool.beginFrame();
        pool.acquireSlot(key);
        pool.endFrame(stop);
        let deactivated = 0;
        // 离屏第 1..10 帧：仍在窗口内。
        for (let off = 1; off <= 10; off += 1) {
            pool.beginFrame();
            pool.endFrame((s) => {
                deactivated += 1;
                void s;
            });
        }
        expect(deactivated).toBe(0);
        // 第 11 帧：恰好一次。
        pool.beginFrame();
        pool.endFrame((s) => {
            deactivated += 1;
            void s;
        });
        expect(deactivated, '第 11 帧精确停用一次').toBe(1);
        // 第 12 帧：槽已停用（_slotLive=false）⇒ 不重复回调。
        pool.beginFrame();
        pool.endFrame((s) => {
            deactivated += 1;
            void s;
        });
        expect(deactivated).toBe(1);
    });

    it('两组槽位并行：一组窗口内回屏复用原槽，另一组第 11 帧精确停用（互不干扰）', () => {
        const pool = new WorldKeyedSlotPool(64, 10);
        const stop = (): void => {};
        const keyA = quantizeWorldSlotKey(0, 0, false);
        const keyB = quantizeWorldSlotKey(BEAD_PITCH, 0, false);
        pool.beginFrame();
        const slotA = pool.acquireSlot(keyA);
        const slotB = pool.acquireSlot(keyB);
        expect(slotA).not.toBe(slotB);
        pool.endFrame(stop);

        let deactivated = 0;
        for (let off = 1; off <= 9; off += 1) {
            pool.beginFrame(); // 两键均离屏
            pool.endFrame((s) => {
                deactivated += 1;
                void s;
            });
        }
        expect(deactivated).toBe(0);
        // 帧 11 = B 的第 10 个离屏帧：A 组回屏复用原槽；B 仍在窗口内（10 ≤ 窗口 ⇒ 存活）。
        pool.beginFrame();
        expect(pool.acquireSlot(keyA)).toBe(slotA);
        pool.endFrame((s) => {
            deactivated += 1;
            void s;
        });
        expect(deactivated).toBe(0);
        // 帧 12 = B 的第 11 个离屏帧：B 恰好过期（11 > 10）⇒ 只 B 停用一次；A 上帧刚命中仍活跃。
        pool.beginFrame();
        expect(pool.acquireSlot(keyA)).toBe(slotA);
        const stopped: number[] = [];
        pool.endFrame((s) => stopped.push(s));
        expect(stopped).toEqual([slotB]);
    });

    it('deactivateAll 无视 graceFrames 当帧立即停用全部活跃槽（切菜单零残珠，K-256）', () => {
        const pool = new WorldKeyedSlotPool(64, 10);
        const stop = (): void => {};
        const keys = [0, 1, 2].map((i) => quantizeWorldSlotKey(i * BEAD_PITCH, 0, false));
        pool.beginFrame();
        const slots = keys.map((k) => pool.acquireSlot(k));
        pool.endFrame(stop);
        // 全部离屏 1 帧（仍在窗口内 ⇒ endFrame 零停用）。
        pool.beginFrame();
        pool.endFrame((s) => {
            void s;
        });
        const none: number[] = [];
        pool.endFrame((s) => none.push(s));
        expect(none, 'endFrame 窗口内零停用').toEqual([]);
        // 切菜单：deactivateAll 立即全停（无视滞后窗口）。
        const stopped: number[] = [];
        pool.deactivateAll((s) => stopped.push(s));
        expect(new Set(stopped)).toEqual(new Set(slots));
        // 再进对局：原槽复用、槽数不涨（K-256 收口后零残留）。
        pool.beginFrame();
        const reused = keys.map((k) => pool.acquireSlot(k));
        expect(reused).toEqual(slots);
        expect(pool.size).toBe(slots.length);
    });

    it('非法 graceFrames（-5 / NaN / Infinity / 小数）安全钳位：负值归 0 退回即帧停用（spec §6 场景 5）', () => {
        for (const grace of [-5, Number.NaN]) {
            const pool = new WorldKeyedSlotPool(64, grace);
            const stop = (): void => {};
            pool.beginFrame();
            pool.acquireSlot(quantizeWorldSlotKey(0, 0, false));
            pool.endFrame(stop);
            // 离屏 1 帧 ⇒ 立即停用（0 窗口行为，杜绝 NaN 比较永假的槽位永不停用泄漏）。
            pool.beginFrame();
            let n = 0;
            pool.endFrame((s) => {
                n += 1;
                void s;
            });
            expect(n, `grace=${grace} ⇒ 钳位 0（即帧停用）`).toBe(1);
        }
        // 小数向下取整：2.5 ⇒ 2（离屏第 3 帧才停用）。
        const pool = new WorldKeyedSlotPool(64, 2.5);
        const stop = (): void => {};
        pool.beginFrame();
        pool.acquireSlot(quantizeWorldSlotKey(0, 0, false));
        pool.endFrame(stop);
        let n = 0;
        for (let off = 1; off <= 2; off += 1) {
            pool.beginFrame();
            pool.endFrame((s) => {
                n += 1;
                void s;
            });
        }
        expect(n).toBe(0);
        pool.beginFrame();
        pool.endFrame((s) => {
            n += 1;
            void s;
        });
        expect(n, '第 3 帧（> floor(2.5)）停用').toBe(1);
    });
});

// ── `[T-Fix-01]` 屏内消失珠残影修复：isWorldSlotOffscreen 判据 + endFrame canDefer ──
describe('T-Fix-01 · isWorldSlotOffscreen 判据与 canDefer 当帧停用', () => {
    const VW = 100;
    const VH = 100;

    it('isWorldSlotOffscreen：屏内 / 压边（严格不等号）/ 四边完全离屏 / 非法入参边界', () => {
        // 屏内（中心 (50,50)、半 15×15，scale=1，pan=0）：四边都不可达边界 ⇒ false。
        expect(isWorldSlotOffscreen(50, 50, 30, 30, 0, 0, 1, VW, VH)).toBe(false);
        // 压边 = 仍可见：左缘 sx + halfW = 0（-15 + 15）与右缘 sx - halfW = viewW（115 - 15）⇒ false。
        expect(isWorldSlotOffscreen(-15, 50, 30, 30, 0, 0, 1, VW, VH)).toBe(false);
        expect(isWorldSlotOffscreen(115, 50, 30, 30, 0, 0, 1, VW, VH)).toBe(false);
        expect(isWorldSlotOffscreen(50, -15, 30, 30, 0, 0, 1, VW, VH)).toBe(false);
        expect(isWorldSlotOffscreen(50, 115, 30, 30, 0, 0, 1, VW, VH)).toBe(false);
        // 四边完全离屏（越界 0.001 即判离屏）。
        expect(isWorldSlotOffscreen(-15.001, 50, 30, 30, 0, 0, 1, VW, VH)).toBe(true);
        expect(isWorldSlotOffscreen(115.001, 50, 30, 30, 0, 0, 1, VW, VH)).toBe(true);
        expect(isWorldSlotOffscreen(50, -15.001, 30, 30, 0, 0, 1, VW, VH)).toBe(true);
        expect(isWorldSlotOffscreen(50, 115.001, 30, 30, 0, 0, 1, VW, VH)).toBe(true);
        // pan 平移协同：panX=200 时屏内格在视口外 ⇒ true（缩放半尺寸同步放大）。
        expect(isWorldSlotOffscreen(50, 50, 30, 30, 200, 0, 1, VW, VH)).toBe(true);
        // 半尺寸随 scale：scale=2 ⇒ halfW=30，sx=135 → 135-30=105 > 100 ⇒ 离屏。
        expect(isWorldSlotOffscreen(135, 50, 30, 30, 0, 0, 2, VW, VH)).toBe(true);
        // 非法入参安全回退（false = 即帧停用，⛔ 宁多停不鬼影）。
        for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
            expect(isWorldSlotOffscreen(bad, 50, 30, 30, 0, 0, 1, VW, VH)).toBe(false);
            expect(isWorldSlotOffscreen(50, 50, bad, 30, 0, 0, 1, VW, VH)).toBe(false);
            expect(isWorldSlotOffscreen(50, 50, 30, 30, bad, 0, 1, VW, VH)).toBe(false);
            expect(isWorldSlotOffscreen(50, 50, 30, 30, 0, 0, bad, VW, VH)).toBe(false);
            expect(isWorldSlotOffscreen(50, 50, 30, 30, 0, 0, 1, bad, VH)).toBe(false);
        }
        // viewW/H/scale 非正 ⇒ 安全回退 false。
        expect(isWorldSlotOffscreen(50, 50, 30, 30, 0, 0, 0, VW, VH)).toBe(false);
        expect(isWorldSlotOffscreen(50, 50, 30, 30, 0, 0, -1, VW, VH)).toBe(false);
        expect(isWorldSlotOffscreen(50, 50, 30, 30, 0, 0, 1, 0, VH)).toBe(false);
        expect(isWorldSlotOffscreen(50, 50, 30, 30, 0, 0, 1, VW, 0)).toBe(false);
    });

    it('graceFrames=10 + canDefer=false（屏内移除）⇒ 当帧立即停用（0 滞后，不残留鬼影）', () => {
        const pool = new WorldKeyedSlotPool(64, 10);
        const stop = (): void => {};
        pool.beginFrame();
        const slot = pool.acquireSlot(quantizeWorldSlotKey(0, 0, false));
        pool.endFrame(stop);
        // 屏内消失：槽未命中且 canDefer 判「屏内」⇒ 即便窗口未过期也当帧停用。
        pool.beginFrame();
        const seenSlots: number[] = [];
        pool.endFrame((s) => seenSlots.push(s), () => false);
        expect(seenSlots, '屏内移除当帧立即停用').toEqual([slot]);
        // 下一帧重进对局：槽位复用（停用后池档案健康，无泄漏）。
        pool.beginFrame();
        expect(pool.acquireSlot(quantizeWorldSlotKey(0, 0, false))).toBe(slot);
        pool.endFrame(stop);
    });

    it('离屏滞后保留后镜头回移重入视口（canDefer 转 false）⇒ 当帧立即停用，不闪现鬼影', () => {
        const pool = new WorldKeyedSlotPool(64, 10);
        const stop = (): void => {};
        pool.beginFrame();
        const slot = pool.acquireSlot(quantizeWorldSlotKey(0, 0, false));
        pool.endFrame(stop);
        // 镜头在远处：槽完全离屏 ⇒ canDefer=true，窗口内（离屏 1..5 帧）零停用。
        let offscreen = true;
        let n = 0;
        for (let f = 1; f <= 5; f += 1) {
            pool.beginFrame();
            pool.endFrame((s) => {
                n += 1;
                void s;
            }, () => offscreen);
        }
        expect(n, '离屏期滞后保留').toBe(0);
        // 镜头回移：槽重入视口（本帧未被提交）⇒ canDefer=false ⇒ 当帧立即停用。
        offscreen = false;
        pool.beginFrame();
        const stopped: number[] = [];
        pool.endFrame((s) => stopped.push(s), () => offscreen);
        expect(stopped, '重入视口当帧停用').toEqual([slot]);
    });

    it('canDefer 按槽号判定：离屏槽滞后、屏内槽当帧停用（两槽互不干扰）；本帧已命中槽永不停', () => {
        const pool = new WorldKeyedSlotPool(64, 10);
        const stop = (): void => {};
        const keyA = quantizeWorldSlotKey(0, 0, false);
        const keyB = quantizeWorldSlotKey(BEAD_PITCH, 0, false);
        pool.beginFrame();
        const slotA = pool.acquireSlot(keyA);
        const slotB = pool.acquireSlot(keyB);
        pool.endFrame(stop);
        // A 完全离屏（滞后），B 屏内消失（立即停）：canDefer 收到槽号并分域判定。
        pool.beginFrame();
        const deferredSlots: number[] = [];
        const stoppedSlots: number[] = [];
        pool.endFrame((s) => stoppedSlots.push(s), (s) => {
            deferredSlots.push(s);
            return s === slotA;
        });
        expect(deferredSlots, 'canDefer 逐槽调用（0..size-1）').toEqual([slotA, slotB]);
        expect(stoppedSlots, '屏内槽当帧停用').toEqual([slotB]);
        // A 滞后保留期间回屏命中（slotFrame === frame 的槽无论 canDefer 都不停）。
        pool.beginFrame();
        expect(pool.acquireSlot(keyA)).toBe(slotA);
        const none: number[] = [];
        pool.endFrame((s) => none.push(s), () => false);
        expect(none, '本帧已命中槽不被 canDefer 误停').toEqual([]);
    });
});

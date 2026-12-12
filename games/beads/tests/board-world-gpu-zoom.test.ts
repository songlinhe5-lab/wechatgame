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

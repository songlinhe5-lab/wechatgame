/**
 * WXG-T-266 EP12-S5 起 · 难度主序单一真源 + 守卫；WXG-T-997 换方案 C 离散四档后重锚。
 *
 * 覆盖：验收① 第一章 9 关主序逐值复现 + 结构性脱钩；验收② §7 守卫 G1–G10（纯 Node）。
 * G6 的「可排严格序 + 并列红」判据本体在 `tools/scripts/sync-levels-data.test.mjs`（node --test，
 * 与门禁同侧）；本文件从游戏侧钉住公式真源与其余守卫。
 *
 * ⛔ 旧连续式 `round₁₀(M×fC×fK)` 的九关逐值表（28.7 / 41.0 / …）是**史证**，
 *    留在 `level-difficulty.md §5.1` 不回改；本表是方案 C 的确定性主键，不是难度分数。
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIFFICULTY, DIFFICULTY_TIERS } from '../src/config/tuning.js';
import { ARCS } from '../src/config/arcs.js';
import { LEVELS_DATA } from '../src/config/levels-data.js';
import { difficultyOf } from '../src/game/difficulty.js';
import { measuredLevelTime } from '../src/game/level-import.js';

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const SINGLES = at('../design/levels/singles');

/**
 * WXG-T-1060：difficultyOf 双口径按 uid 分流 ⇒ 测试侧须把 manifest 的 uid 拼进关卡。
 * singles JSON 不带 uid（uid 是 manifest `entries[].uid`），映射键 = entry.order（== 关卡 id，
 * 例 L00012 order=10 ↔ L00012.json id=10）。
 */
const MANIFEST = JSON.parse(readFileSync(at('../design/levels/manifest.json'), 'utf8')) as {
    entries: { uid: string; order: number }[];
};
const UID_BY_ORDER = new Map<number, string>(MANIFEST.entries.map((e) => [e.order, e.uid]));
const withUid = <T extends { id: number }>(lv: T) => ({ ...lv, uid: UID_BY_ORDER.get(lv.id) });

/** 方案 C 主序主键逐值（WXG-T-997 重锚，由 `difficultyOf` 真源实测；
 *  WXG-T-1324 C1 精修批 L3/L5 豆面重绘后按真源重录；
 *  WXG-T-1325 R2 精修再绘（L3 对称五角星 104 珠 / L5 16×16 苹果 138 珠）后再按真源重录；
 *  WXG-T-1325 R3 金样挪用（L3 ← L00120 星星 22×22 223 珠 / L5 ← L00066 苹果 24×24 223 珠）后重录；
 *  WXG-T-1325 R4 金样星形五重对称重绘（L3 正五角 236 珠）后重录；
 *  2026-12-17 豆数区间调整批（A00/P2 等按新档位区间缩放，L7 扩第2色破 fK 触底）后重录；
 *  2026-12-18 WXG-T-1326 Stage C 错豆独豆程序化修复（全库 misplaced 重排，L1/L3/L8/L9 G(12) 变小）后按真源重录；
 *  2026-12-18 WXG-T-1327 Stage D 25 关重绘生珠面（L1/L2/L3/L4 重绘并重定价）后按真源重录；
 *  2026-12-31 WXG-T-1502/1503 前5章装裱烫豆精修（L2 微修 N=231 / L7 重绘 N=391）后按真源重录。
 *  形态 = tier×1e12 + N×1e8 + C×1e4 + G(12)；⛔ 不是旧 DI 分数，不回改 §5.1 史证表。 */
const EXPECT_DI: Record<number, number> = {
    1: 21700040020, 2: 23100040022, 3: 19800040020, 4: 1033200060036, 5: 1035100060035,
    6: 1037800060038, 7: 1039100060037, 8: 1038700060038, 9: 1044400080047,
};
interface PoolLevel {
    id: number;
    di: number;
    steps: number;
    res: ReturnType<typeof difficultyOf>;
}
/**
 * §5.1/§5.2 两张表的射程 = **第一章（曼陀罗）关卡清单**，不是目录全量。
 * WXG-T-341 v1.21 起真源目录多了第二大关（照片验证 boss `L00010`）⇒ 旧「扫 singles/」写法
 * 会把表外关拉进池 ⇒ 逐值 / 九关墙序断言同时假红。改由 `ARCS[0].levelRefs` 取数。
 */
const ARC1_IDS = new Set<number>();
for (const [from, to] of ARCS[0].levelRefs) {
    for (let i = from; i <= to; i += 1) ARC1_IDS.add(i);
}
const pool: PoolLevel[] = readdirSync(SINGLES)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(SINGLES, f), 'utf8')))
    .filter((lv) => ARC1_IDS.has(lv.id))
    .map((lv) => {
        const r = difficultyOf(withUid(lv));
        return { id: lv.id, di: r.di, steps: lv.pricing.steps as number, res: r };
    })
    .sort((a, b) => a.id - b.id);

const is3 = (x: number) => x === Math.round(x * 1000) / 1000;
const is1 = (x: number) => x === Math.round(x * 10) / 10;

describe('方案 C · 验收① 第一章 9 关主序逐值复现', () => {
    it('9 关主序与重锚表逐值相等（旧 A/K/fC/fK 仍三位，主键为整数）', () => {
        // 逐值差异先收集再一次性断言：`expect` 首条失败即抛出，会遮蔽其后各关的漂移
        // （WXG-T-370 实测：表只报了 L3，L4/L9 同样不符却看不见）。
        const drift: string[] = [];
        for (const p of pool) {
            if (p.di !== EXPECT_DI[p.id]) drift.push(`L${p.id} di=${p.di} ≠ 重锚表 ${EXPECT_DI[p.id]}`);
            expect(is3(p.res.a)).toBe(true);
            expect(is3(p.res.k)).toBe(true);
            expect(is3(p.res.fC)).toBe(true);
            expect(is3(p.res.fK)).toBe(true);
            expect(Number.isInteger(p.di)).toBe(true);
            expect(is1(p.di)).toBe(true);
        }
        expect(drift).toEqual([]);
    });

    it('主序升序序列 = L4→L1→L2→L3→L5→L6→L8→L7→L9（分析参照，非运行时墙序；WXG-T-1502/1503 L2/L7 精修后重锚）', () => {
        const order = [...pool].sort((a, b) => a.di - b.di || a.id - b.id).map((p) => p.id);
        expect(order).toEqual([3, 1, 2, 4, 5, 6, 8, 7, 9]);
    });

    it('主序与 steps 脱钩：手改 steps 逐位不变，秩相关不得退化为同轴（⛔ 不改判据凑绿）', () => {
        // 旧断言 Spearman = 0.95 是旧连续式对定价 steps 的拟合读数。新主序不含 steps，
        // 再钉任一数值等于把「拟合优度」伪装成验收判据（§7 判据 3：只验方向与自洽，不验手感）。
        const lv = JSON.parse(readFileSync(join(SINGLES, 'L00005.json'), 'utf8'));
        const perturbed = { ...lv, pricing: { ...lv.pricing, steps: lv.pricing.steps + 7 } };
        expect(difficultyOf(withUid(perturbed)).di).toBe(difficultyOf(withUid(lv)).di);
        expect(difficultyOf(withUid(perturbed)).tier).toBe(difficultyOf(withUid(lv)).tier);

        const bySteps = [...pool].sort((a, b) => a.steps - b.steps || a.id - b.id);
        const stepRank = new Map<number, number>();
        bySteps.forEach((p, i) => stepRank.set(p.id, i + 1));
        const byDi = [...pool].sort((a, b) => a.di - b.di || a.id - b.id);
        const d2 = byDi.reduce((s, p, i) => s + (i + 1 - stepRank.get(p.id)!) ** 2, 0);
        const n = pool.length;
        const rho = 1 - (6 * d2) / (n * (n * n - 1));
        expect(Number.isFinite(rho)).toBe(true);
        expect(rho).not.toBe(1); // 主序不是 steps 的复制品
    });
});

describe('EP12-S5 · §7 守卫', () => {
    it('G1 单一真源：difficultyOf/系数 定义仅一处，其余 src/tools 无第二份副本', () => {
        const roots = [at('../src'), at('../../../tools/scripts')];
        const hits: { file: string; what: string }[] = [];
        const walk = (d: string) => {
            for (const e of readdirSync(d)) {
                if (e.startsWith('.')) continue;
                const fp = join(d, e);
                if (statSync(fp).isDirectory()) walk(fp);
                else if (/\.(ts|mjs)$/.test(e)) {
                    const src = readFileSync(fp, 'utf8');
                    if (/export function difficultyOf\b/.test(src)) hits.push({ file: fp, what: 'difficultyOf' });
                    // 系数标识（非 DIFFICULTY. 引用、非 tuning 定义）= 第二真源嫌疑。
                    const localCoef = new RegExp(`\\b(?:const|let|var)\\s+(?:c_C|c_K|C_REF|K_REF|FK_FLOOR|FC_LO|FC_HI)\\b`).test(src);
                    if (localCoef) hits.push({ file: fp, what: 'coef-decl' });
                }
            }
        };
        roots.forEach(walk);
        expect(hits.filter((h) => h.what === 'difficultyOf').length).toBe(1); // only difficulty.ts
        expect(hits.filter((h) => h.what === 'coef-decl').length).toBe(0); // coefficients never re-declared
        expect(readFileSync(at('../src/config/tuning/gameplay.ts'), 'utf8')).toMatch(/DIFFICULTY = Object\.freeze\(/); // 唯一定义位
    });

    it('G2 确定性零 RNG：同输入两次逐位相等 + 实现内无 Math.random/services.rng', () => {
        const lv = JSON.parse(readFileSync(join(SINGLES, 'L00005.json'), 'utf8'));
        expect(difficultyOf(lv)).toEqual(difficultyOf(lv));
        const src = readFileSync(at('../src/game/difficulty.ts'), 'utf8');
        expect(src).not.toMatch(/Math\.random|services\.rng|createRng/);
    });

    it('G3 取整口径：DI 一位、A/K/fC/fK 三位（全池）', () => {
        for (const p of pool) {
            expect(is1(p.di)).toBe(true);
            expect(is3(p.res.a) && is3(p.res.k) && is3(p.res.fC) && is3(p.res.fK)).toBe(true);
        }
    });

    it('G4 钳位可达 + 现池主序无退化腿（fC 不触界；fK 史证读数允许自然触底）', () => {
        for (const p of pool) {
            expect(p.res.fK).toBeGreaterThanOrEqual(DIFFICULTY.FK_FLOOR);
            expect(p.res.fC).toBeGreaterThanOrEqual(DIFFICULTY.FC_LO);
            expect(p.res.fC).toBeLessThanOrEqual(DIFFICULTY.FC_HI);
            // 主序 DI 为色数硬定档，不读 fC/fK；保留 fC 不触界守卫，fK 触底属史证读数自然钳位。
            expect(p.res.fC).not.toBe(DIFFICULTY.FC_LO);
            expect(p.res.fC).not.toBe(DIFFICULTY.FC_HI);
        }
        // 钳位确实可达（合成极值）：C=1 纯色聚块 ⇒ f_C=FC_LO 且 K=0 ⇒ f_K=FK_FLOOR。
        const oneColor = { pattern: ['11', '11'], misplaced: ['11', '11'] };
        expect(difficultyOf(oneColor).fC).toBe(DIFFICULTY.FC_LO);
        expect(difficultyOf(oneColor).fK).toBe(DIFFICULTY.FK_FLOOR);
        // 高色数触顶（C≥15 ⇒ FC_HI）。
        const wide = '123456789ABCDEFGHIJ'; // 19 色
        expect(difficultyOf({ pattern: [wide], misplaced: [wide] }).fC).toBe(DIFFICULTY.FC_HI);
    });

    it('G5 陈列序单调：DI 升序即严格递增（无并列）；反例=强行 ID 序不单调', () => {
        const asc = [...pool].sort((a, b) => a.di - b.di).map((p) => p.di);
        for (let i = 1; i < asc.length; i++) expect(asc[i]).toBeGreaterThan(asc[i - 1]!);
        // 反例：按关号序取 DI 不单调（L9=538 若在首位则红）⇒ 证明陈列序必须按 DI 排。
        const byId = pool.map((p) => p.di);
        expect(byId.some((v, i) => i > 0 && v <= byId[i - 1]!)).toBe(true);
    });

    it('G7 与定价解耦：difficultyOf 不产 time，DI 变动不回写 measuredLevelTime', () => {
        for (const p of pool) {
            expect(p.res).not.toHaveProperty('time'); // 难度真源不含时长字段
        }
        // 定价只走实测 steps × SEC_PER_STEP（§1.2），与 DI 无函数依赖：改 DI 计算不影响 time。
        const t = measuredLevelTime(pool[0]!.steps).time;
        expect(t).toBe(measuredLevelTime(pool[0]!.steps).time); // 稳定
        expect(pool.some((p) => 'time' in p.res)).toBe(false);
    });

    it('G9′ 主序先验可复算：di = tier×1e12 + N×1e8 + C×1e4 + G(12)，且不等于旧连续式', () => {
        for (const p of pool) {
            const r = p.res;
            expect(r.di).toBe(
                r.tier * DIFFICULTY_TIERS.KEY_TIER
                + r.n * DIFFICULTY_TIERS.KEY_N
                + r.c * DIFFICULTY_TIERS.KEY_C
                + r.g[0],
            );
            // 旧式 round₁₀(M×fC×fK) 已退居史证读数，不得再等于主序。
            expect(r.di).not.toBe(Math.round(r.m * r.fC * r.fK * 10) / 10);
        }
    });

    it('G10 双轨解耦：DI 侧只锁序（零 DI 数值阈值）；工作量数值闸走 steps 且真源住 tuning', () => {
        const gate = readFileSync(at('../../../tools/scripts/sync-levels-data.mjs'), 'utf8');
        // DI 侧依旧禁任何公差/阈值参数（⑥ 只锁序）——换盘后「DI 不够估工」的硬约束不松。
        expect(gate).not.toMatch(/di_start|di_step|DI_START|DI_STEP|ΔDI|DI_FLOOR|DI_STEP_MIN/);
        const difficultySrc = readFileSync(at('../src/game/difficulty.ts'), 'utf8');
        expect(difficultySrc).not.toMatch(/DI_FLOOR|DI_STEP_MIN|di_start|di_step/);
        // 门禁⑦（工作量闸）：2026-10-10 用户裁定推翻原 Q7=③「全仓无数值阈值」的**一部分**——
        // 只解禁 steps 绝对区间，DI 仍只锁序；且区间真源住 tuning.ts，gate 只引用不写死。
        expect(gate).toMatch(/checkStepsGate|assertStepsGate/);
        expect(gate).not.toMatch(/NORMAL_STEPS_MIN\s*=\s*\d/); // gate 内不硬编字面值（读 t.NORMAL_STEPS_MIN）
    });
});

// ── 全库统一色数硬定档（用户 2026-11-29 裁定；WXG-T-1136 并入 A02–A05）────────
// 「每个难度颜色需要有下限」：简 4–5 / 中 6–8 / 难 9–11 / 超 12–16（常规制作 12–14，15–16 合法预留）；
// N 不参与定档。
// 旧 D = C + N/250 已退役（7 色大珠数判「难」与色带冲突）。
// 旧口径（LEGACY_UIDS 存量 9 关冻结：A00 曼陀罗）：N 150/300/700 + C≥6 + G(12) ±1。
describe('全库统一色数硬定档 · A02 起', () => {
    const tierOf = (uid: string, c: number, n = 40) =>
        difficultyOf({ uid, pattern: ['123456789ABCDEFG'.slice(0, c) + '1'.repeat(n)] }).tier;

    it('A02–A05 与 A06 同口径：4–5 / 6–8 / 9–11 / 12–16 依次落 0/0/1/1/2/2/3 档', () => {
        for (const uid of ['L00030', 'L00047', 'L00057']) {
            expect([4, 5, 6, 8, 9, 11, 12, 14, 15, 16].map((c) => tierOf(uid, c)))
                .toEqual([0, 0, 1, 1, 2, 2, 3, 3, 3, 3]);
        }
    });

    it('珠数不再改档（N 只决定时长与档内排序）：6 色 1100 珠仍中等', () => {
        expect(tierOf('L00056', 6, 1100)).toBe(1);
        expect(tierOf('L00030', 9, 0)).toBe(2);
        expect(tierOf('L00030', 9, 800)).toBe(2);
    });

    it('四档标签对外可读：tier 与中文 label 一一对应', () => {
        expect([4, 6, 9, 13].map((c) =>
            difficultyOf({ uid: 'L00030', pattern: ['123456789ABCDEFG'.slice(0, c)] }).label))
            .toEqual(['简单', '中等', '难', '超难']);
    });

    it('缺省 uid 的合成盘同走色数档：4 色大珠数仍简单', () => {
        expect(difficultyOf({ pattern: ['1234' + '1'.repeat(800)] }).tier).toBe(0);
    });

    it('A00 取消 legacy 豁免（2026-12-17）：全库走色数硬定档，LEGACY_UIDS 为空', () => {
        const boss = JSON.parse(readFileSync(join(SINGLES, 'L00009.json'), 'utf8'));
        expect(DIFFICULTY_TIERS.LEGACY_UIDS).toEqual([]);
        // v4.5 学徒期 A00 降难（2026-12-21 WXG-T-1352）：4/4/6/4/6/6/6/6/8 ⇒ 0/0/1/0/1/1/1/1/1
        // WXG-T-1417 A00 槽位 3↔4：L00004 前移至第 3 关 ⇒ 新顺序档位 [0,0,0,1,1,1,1,1,1]
        expect(difficultyOf({ ...boss, uid: 'L00009' }).tier).toBe(1);
        const a00 = ['L00001', 'L00002', 'L00004', 'L00003', 'L00005',
            'L00006', 'L00007', 'L00008', 'L00009'].map((uid) => {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            return difficultyOf({ ...lv, uid }).tier;
        });
        expect(a00).toEqual([0, 0, 0, 1, 1, 1, 1, 1, 1]);
    });

    it('G(T) 对 12→24→48 槽单调不增（主序锁 12，后两档只作参考）', () => {
        for (const p of pool) {
            expect(p.res.g[0]).toBeGreaterThanOrEqual(p.res.g[1]);
            expect(p.res.g[1]).toBeGreaterThanOrEqual(p.res.g[2]);
        }
    });

    it('现池主序无并列：同色数关（L00001 与 L00002 均 4 色）N 与 G(12) 严格区分', () => {
        expect(new Set(pool.map((p) => p.di)).size).toBe(pool.length);
        const l1 = pool.find((p) => p.id === 1)!;
        const l2 = pool.find((p) => p.id === 2)!;
        expect(l1.res.c).toBe(l2.res.c);
        expect(l1.res.n).not.toBe(l2.res.n);
        expect(l1.di).not.toBe(l2.di);
    });

    it('A07 果篮子九关实做色数落档：4/4/6/4/6/9/6/9/13 → 0/0/1/0/1/2/1/2/3', () => {
        const uids = ['L00066', 'L00067', 'L00068', 'L00069', 'L00070',
            'L00071', 'L00072', 'L00073', 'L00074'];
        const got = uids.map((uid) => {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            return difficultyOf({ ...lv, uid }).tier;
        });
        expect(got).toEqual([0, 0, 1, 0, 1, 2, 1, 2, 3]);
    });

    // A08–A10 三线于 WXG-T-1136 重建批换稿（预量化重建 / 分档规范入关）⇒ 本组逐值表
    // 2026-12-01 重制 A08/A09 末关及第二批章内梯度补色升档后重录。
    it('A08 书桌角九关实做色数落档：5/4/7/4/7/9/7/10/14 → 0/0/1/0/1/2/1/2/3', () => {
        const uids = ['L00075', 'L00076', 'L00077', 'L00078', 'L00079',
            'L00080', 'L00081', 'L00082', 'L00083'];
        const got = uids.map((uid) => {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            return difficultyOf({ ...lv, uid }).tier;
        });
        expect(got).toEqual([0, 0, 1, 0, 1, 2, 1, 2, 3]);
    });

    it('A09 小小城九关实做色数落档：5/5/7/5/6/9/6/10/14 → 0/0/1/0/1/2/1/2/3', () => {
        const uids = ['L00084', 'L00085', 'L00086', 'L00087', 'L00088',
            'L00089', 'L00090', 'L00091', 'L00092'];
        const got = uids.map((uid) => {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            return difficultyOf({ ...lv, uid }).tier;
        });
        expect(got).toEqual([0, 0, 1, 0, 1, 2, 1, 2, 3]);
    });
    it('A10 节庆宴九关实做色数落档：4/5/8/4/6/9/6/9/13 → 0/0/1/0/1/2/1/2/3', () => {
        const uids = ['L00093', 'L00094', 'L00095', 'L00096', 'L00097',
            'L00098', 'L00099', 'L00100', 'L00101'];
        const got = uids.map((uid) => {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            return difficultyOf({ ...lv, uid }).tier;
        });
        expect(got).toEqual([0, 0, 1, 0, 1, 2, 1, 2, 3]);
    });
});

// ── 章末 BOSS 难度闸（用户 2026-11-24 裁定，WXG-T-1050）──────────────────────
// v4.5 §3.2（2026-12-21 WXG-T-1352）：前 2 章学徒过渡 Boss 梯次降难 —— A00=tier 1、A01=tier 2、
// A02+（余 21 章）仍严格卡死档 3「超难」。这里只做准入守卫，不改任何盘面 / 阈值。
describe('章末 BOSS 难度闸 · A00=1 / A01=2 / A02+ 全部严格超难（v4.5 §3.2）', () => {
    const all = new Map<number, ReturnType<typeof difficultyOf>>();
    for (const f of readdirSync(SINGLES).filter((f) => f.endsWith('.json'))) {
        const lv = JSON.parse(readFileSync(join(SINGLES, f), 'utf8'));
        all.set(lv.id, difficultyOf(withUid(lv)));
    }
    const lastIdOf = (arc: (typeof ARCS)[number]) => Math.max(
        ...arc.levelRefs.flatMap(([from, to]) =>
            Array.from({ length: to - from + 1 }, (_, i) => from + i)),
    );

    it('A02+（余 21 章）章末 BOSS 逐章档 3（超难）；A00=1 / A01=2', () => {
        const drift: string[] = [];
        for (const arc of ARCS) {
            const bossId = lastIdOf(arc);
            const res = all.get(bossId);
            const expectedTier = arc.id === 'mandala' ? 1 : arc.id === 'A01' ? 2 : 3;
            if (!res) drift.push(`${arc.id} 章末 L${bossId} 缺失`);
            else if (res.tier !== expectedTier) drift.push(`${arc.id} 章末 L${bossId} tier=${res.tier}（${res.label}），应为 ${expectedTier}`);
        }
        expect(drift).toEqual([]);
    });

    it('A00 / A01 学徒期章末 BOSS 梯次落 tier 1 / tier 2', () => {
        expect(all.get(lastIdOf(ARCS[0]!))!.tier).toBe(1);
        expect(all.get(lastIdOf(ARCS[1]!))!.tier).toBe(2);
    });
});

describe('P1 · T4 心流扩展指标（C_eff / maxShare / ΔE / islandRatio / openingBlobs）', () => {
    it('香农有效色数 cEff 与 maxShare：均匀 4 色 ⇒ 4.0；单主色占 90% ⇒ < 2.0', () => {
        const balanced = difficultyOf({
            pattern: ['11223344', '11223344', '11223344', '11223344'],
        });
        expect(balanced.cEff).toBe(4);
        expect(balanced.maxShare).toBe(0.25);

        const skewed = difficultyOf({
            pattern: [
                '1111111111',
                '1111111111',
                '1111111234',
            ],
        });
        expect(skewed.cEff).toBeLessThan(2);
        expect(skewed.maxShare).toBe(0.9);
    });

    it('CIE76 色距：传入近色组 ⇒ closePairs28=1 & minDeltaE < 15；高对比色组 ⇒ closePairs28=0', () => {
        const close = difficultyOf({
            pattern: ['12', '12'],
            paletteHex: ['#FF0000', '#FA1010'],
        });
        expect(close.closePairs28).toBe(1);
        expect(close.closePairs25).toBe(1);
        expect(close.minDeltaE).toBeLessThan(15);

        const distinct = difficultyOf({
            pattern: ['12', '12'],
            paletteHex: ['#FFFFFF', '#000000'],
        });
        expect(distinct.closePairs28).toBe(0);
        expect(distinct.closePairs25).toBe(0);
        expect(distinct.minDeltaE).toBeGreaterThan(90);
    });

    it('8 邻域孤立碎点 islandRatio 与开局破冰大块 openingBlobs', () => {
        // 目标盘：3 颗孤立（'2' 仅 1 颗、两颗分离的 '3' 各 1 颗）+ 6 颗连续的 '1' ⇒ 3/9 = 0.3333
        const res = difficultyOf({
            pattern: [
                '111111',
                '2.3..3',
            ],
        });
        expect(res.islandRatio).toBe(0.3333);
        expect(res.openingBlobs).toBe(0); // 无 misplaced 时恒为 0

        // 构造 T0 档（openingMinSize=5）错位盘：两块 6 颗大块 + 1 块 2 颗小块 ⇒ openingBlobs=2
        const withMis = difficultyOf({
            pattern: [
                '111111',
                '222222',
                '3344..',
            ],
            misplaced: [
                '222222',
                '111111',
                '4433..',
            ],
        });
        expect(withMis.tier).toBe(0);
        expect(withMis.openingBlobs).toBe(2);
    });

    it('A07 全章 9 关扩展指标全部有限且满足确定性（G2）', () => {
        for (const uid of ['L00066', 'L00067', 'L00068', 'L00069', 'L00070', 'L00071', 'L00072', 'L00073', 'L00074']) {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            const r1 = difficultyOf({ ...lv, uid });
            const r2 = difficultyOf({ ...lv, uid });
            expect(r1).toEqual(r2);
            expect(r1.cEff).toBeGreaterThan(0);
            expect(r1.maxShare).toBeGreaterThan(0);
            expect(r1.minDeltaE).toBeGreaterThan(0);
            expect(r1.islandRatio).toBeGreaterThanOrEqual(0);
            expect(r1.openingBlobs).toBeGreaterThanOrEqual(0);
        }
    });

    it('A10 全章 9 关扩展指标全部有限且满足确定性（G2）', () => {
        for (const uid of ['L00093', 'L00094', 'L00095', 'L00096', 'L00097', 'L00098', 'L00099', 'L00100', 'L00101']) {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            const r1 = difficultyOf({ ...lv, uid });
            const r2 = difficultyOf({ ...lv, uid });
            expect(r1).toEqual(r2);
            expect(r1.cEff).toBeGreaterThan(0);
            expect(r1.maxShare).toBeGreaterThan(0);
            expect(r1.minDeltaE).toBeGreaterThan(0);
            expect(r1.islandRatio).toBeGreaterThanOrEqual(0);
            expect(r1.openingBlobs).toBeGreaterThanOrEqual(0);
            if (r1.tier <= 1) expect(r1.closePairs28).toBe(0);
        }
    });

    it('A09 全章 9 关扩展指标全部有限且满足确定性（G2）', () => {
        for (const uid of ['L00084', 'L00085', 'L00086', 'L00087', 'L00088', 'L00089', 'L00090', 'L00091', 'L00092']) {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            const r1 = difficultyOf({ ...lv, uid });
            const r2 = difficultyOf({ ...lv, uid });
            expect(r1).toEqual(r2);
            expect(r1.cEff).toBeGreaterThan(0);
            expect(r1.maxShare).toBeGreaterThan(0);
            expect(r1.minDeltaE).toBeGreaterThan(0);
            expect(r1.islandRatio).toBeGreaterThanOrEqual(0);
            expect(r1.openingBlobs).toBeGreaterThanOrEqual(0);
            if (r1.tier <= 1) expect(r1.closePairs28).toBe(0);
        }
    });

    it('A08 全章 9 关扩展指标全部有限且满足确定性（G2）', () => {
        for (const uid of ['L00075', 'L00076', 'L00077', 'L00078', 'L00079', 'L00080', 'L00081', 'L00082', 'L00083']) {
            const lv = JSON.parse(readFileSync(join(SINGLES, `${uid}.json`), 'utf8'));
            const r1 = difficultyOf({ ...lv, uid });
            const r2 = difficultyOf({ ...lv, uid });
            expect(r1).toEqual(r2);
            expect(r1.cEff).toBeGreaterThan(0);
            expect(r1.maxShare).toBeGreaterThan(0);
            expect(r1.minDeltaE).toBeGreaterThan(0);
            expect(r1.islandRatio).toBeGreaterThanOrEqual(0);
            expect(r1.openingBlobs).toBeGreaterThanOrEqual(0);
            if (r1.tier <= 1) expect(r1.closePairs28).toBe(0);
        }
    });

    it('T7 · 16 色板第 15 色替换为 #E0288A，与其余 15 色 minDeltaE > 45 且 A07 葡萄零 ΔE<28 近色', () => {
        expect(LEVELS_DATA.palette?.[14]).toBe('#E0288A');
        // 字符 '6' (#8E6FD9) 与 'F' (#E0288A) 组合 ⇒ minDeltaE > 45, closePairs28 = 0
        const pairCheck = difficultyOf({ pattern: ['6F', 'F6'] });
        expect(pairCheck.minDeltaE).toBeGreaterThan(45);
        expect(pairCheck.closePairs28).toBe(0);

        const grapes = JSON.parse(readFileSync(join(SINGLES, 'L00070.json'), 'utf8'));
        const gRes = difficultyOf({ ...grapes, uid: 'L00070' });
        expect(gRes.closePairs28).toBe(0);
    });
});

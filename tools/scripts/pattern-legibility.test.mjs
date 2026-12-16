// 豆面可读性守卫自测（WXG-T-357 建档；WXG-T-1317 收紧 hasMain 色数守恒）：
// 门限判读 + 二次修复不越界（不改尺寸/不碰 x/幂等/整色孤点保留）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, judge, repair, repairLevel, shortSideLimit, LIMITS } from './lib/pattern-legibility.mjs';

// 干净盘：两色各一整块，无孤点无细丝
const CLEAN = [
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
    '111111222222',
];

// 碎盘：色 1 被切成 6 个单格孤点 + 一个 1 格宽细丝
const SPECKLED = [
    '1...1.....',
    '..........',
    '..1....1..',
    '..........',
    '...1111111',
    '..........',
    '..........',
    '1.......1.',
    '..........',
    '..........',
    '..........',
    '..........',
];

// 混合盘（hasMain 语义夹具）：'1' 主块（中带 2×2 内孔）+ '2' 主块/细丝/孤点（该色另有主块 ⇒ 可吞并）
// + 整色孤点 '3'（无主块 ⇒ 保留）+ 锁定格 'x'
const MIXED = (() => {
    const g = Array.from({ length: 12 }, () => new Array(12).fill('.'));
    for (let r = 0; r < 4; r += 1) for (let c = 0; c < 4; c += 1) g[r][c] = '1'; // '1' 主块
    for (let r = 1; r <= 2; r += 1) for (let c = 1; c <= 2; c += 1) g[r][c] = '.'; // 内孔 2×2
    for (let c = 0; c <= 2; c += 1) g[4][c] = '2'; // '2' 细丝（贴 '1' 主块）
    g[1][4] = '2'; // '2' 孤点（贴 '1' 主块）
    for (let r = 8; r <= 10; r += 1) for (let c = 8; c <= 10; c += 1) g[r][c] = '2'; // '2' 主块
    g[7][8] = '3'; // 整色孤点（贴 '2' 主块）
    g[6][6] = 'x'; // 锁定格
    return g.map((row) => row.join(''));
})();

test('analyze：干净盘读数为 1 块/色、零孤点零细丝', () => {
    const m = analyze(CLEAN);
    assert.equal(m.N, 144);
    assert.equal(m.C, 2);
    assert.equal(m.blocks, 2);
    assert.equal(m.blocksPerColor, 1);
    assert.equal(m.specks, 0);
    assert.equal(m.silks, 0);
    assert.equal(m.parts, 1);
    assert.deepEqual(m.holes, []);
    assert.equal(judge(m).ok, true);
});

test('analyze：碎盘命中孤点/细丝/同色块数三项', () => {
    const m = analyze(SPECKLED);
    assert.equal(m.C, 1);
    assert.equal(m.specks, 6);
    assert.equal(m.silks, 1);
    assert.equal(m.blocks, 7);
    assert.equal(m.blocksPerColor, 7);
    const v = judge(m);
    assert.equal(v.ok, false);
    assert.deepEqual(v.fails.map((f) => f.k), ['T1', 'T2', 'T3', 'T5', 'T6', 'T7']);
});

test('judge：盘/色数不足判 sizing，盘够但碎判 structure', () => {
    const small = analyze(['11', '11']); // 2×2 单色：T5（珠/色 4）+ T7（短边 2）
    assert.equal(judge(small).kind, 'sizing');
    // 盘够（15×15、每色 ≥ 25 格）但同色被切成 4 块 ⇒ 只该命中 T2
    const big = analyze([
        '222222222222222',
        '222222222222222',
        '221112222211122',
        '221112222211122',
        '221112222211122',
        '222222222222222',
        '222222222222222',
        '222222222222222',
        '222222222222222',
        '222222222222222',
        '221112222211122',
        '221112222211122',
        '221112222211122',
        '222222222222222',
        '222222222222222',
    ]);
    assert.equal(judge(big).kind, 'structure');
});

test('repair：吞孤点 + 并细丝 + 填孔，且不改尺寸、不碰锁定格', () => {
    const before = analyze(MIXED);
    assert.equal(before.specks, 2, '样例须含 2 枚孤点（可吞的 2 + 整色的 3）');
    assert.equal(before.silks, 1);
    const { pattern, log, changed } = repair(MIXED);
    assert.equal(changed, true);
    assert.ok(log.some((l) => l.startsWith('吞孤点')), '另有主块的孤点被吞');
    assert.ok(log.some((l) => l.startsWith('并细丝')), '另有主块的细丝被并');
    assert.ok(log.some((l) => l.startsWith('填孔')), '小孔被填');
    assert.equal(pattern.length, MIXED.length, '行数不变');
    pattern.forEach((row, i) => assert.equal(row.length, MIXED[i].length, '列数不变'));
    assert.equal(pattern[6][6], 'x', '锁定格原位保留');
    assert.ok(pattern.some((row) => row.includes('3')), '整色孤点 3 保留（hasMain 护栏）');
    const after = analyze(pattern);
    assert.equal(after.specks, 1, '只剩整色孤点 3');
    assert.equal(after.silks, 0, '细丝已并');
    assert.equal(after.C, before.C, '修复前后色数一致');
    assert.ok(after.blocksPerColor <= before.blocksPerColor, '同色块数不得增加');
});

test('repair：幂等（再跑一次不再改动）', () => {
    const once = repair(MIXED).pattern;
    const twice = repair(once, { maxPasses: 3 });
    assert.deepEqual(twice.pattern, once);
    assert.equal(twice.changed, false);
});

test('短边下限按用色数分档', () => {
    assert.equal(shortSideLimit(3), 11);
    assert.equal(shortSideLimit(5), 14);
    assert.equal(shortSideLimit(8), 16);
    assert.equal(LIMITS.beadsPerBlock, 9);
});

// 守恒配套：pattern 改色后 misplaced 的每色珠数须重新配平（levels-data.ts:56 BOOT 契约）
test('repairLevel：改色后 pattern↔misplaced 每色珠数守恒且仍有错位格', () => {
    // 12×12：底 '1' + 3×3 块 '2' + 1 枚 '2' 孤点（另有主块 ⇒ 被吞 ⇒ 触发配平）
    const build = (blockR, blockC, speckR, speckC) => {
        const g = Array.from({ length: 12 }, () => new Array(12).fill('1'));
        for (let r = blockR; r < blockR + 3; r += 1) for (let c = blockC; c < blockC + 3; c += 1) g[r][c] = '2';
        g[speckR][speckC] = '2';
        return g.map((row) => row.join(''));
    };
    const pattern = build(4, 4, 2, 9);
    const misplaced = build(7, 7, 9, 2); // 同色多重集，但整块错位
    const tally = (rows) => {
        const m = {};
        for (const r of rows) for (const c of r) if (c !== '.' && c !== 'x') m[c] = (m[c] ?? 0) + 1;
        return m;
    };
    assert.deepEqual(tally(pattern), tally(misplaced), '夹具本身须守恒');
    const out = repairLevel({ pattern, misplaced });
    assert.equal(out.ok, true, out.reason);
    assert.equal(out.changed, true);
    assert.ok(out.pattern.every((r) => typeof r === 'string') && out.misplaced.every((r) => typeof r === 'string'), '返回行必须是行串数组（关卡 JSON 契约）');
    assert.deepEqual(tally(out.pattern), tally(out.misplaced), '修后仍守恒');
    assert.equal(out.pattern.length, pattern.length);
    assert.ok(
        out.misplaced.some((row, r) => [...row].some((ch, c) => ch !== '.' && ch !== 'x' && ch !== out.pattern[r][c])),
        '修后仍须有错位格（不得修成全就位）',
    );
    out.pattern.forEach((row, r) => [...row].forEach((ch, c) => {
        const wasBead = pattern[r][c] !== '.' && pattern[r][c] !== 'x';
        const isBeadCh = ch !== '.' && ch !== 'x';
        assert.equal(isBeadCh, wasBead, `轮廓逐格不变 (${r},${c})`);
    }));
});

test('repairLevel：swaps 型（无 misplaced）拒修且不改入参', () => {
    const pattern = ['111111111111', '1..2..2..2.1', '111111111111', '111111111111', '111111111111',
        '111111111111', '111111111111', '111111111111', '111111111111', '111111111111', '111111111111', '111111111111'];
    const out = repairLevel({ pattern });
    assert.equal(out.ok, false);
    assert.match(out.reason, /swaps/);
    assert.deepEqual(out.pattern, pattern);
    assert.equal(out.changed, false);
});

// WXG-T-1317：色数守恒护栏 —— 该色仅剩一枚孤点 ⇒ 保留（吞掉会减一色，破门禁⑩ tier↔N 与调色板契约）
test('repair：整色仅剩孤点时保留（色数不变），有主块的孤点照吞', () => {
    // 底 '1' 主块 + '2' 主块 3×3 + '2' 孤点（另有主块 ⇒ 吞）+ 整色孤点 '3'（无主块 ⇒ 保留）
    const g = Array.from({ length: 12 }, () => new Array(12).fill('1'));
    for (let r = 4; r <= 6; r += 1) for (let c = 4; c <= 6; c += 1) g[r][c] = '2';
    g[2][2] = '3';
    g[8][9] = '2';
    const rows = g.map((r) => r.join(''));
    const out = repair(rows);
    assert.equal(out.changed, true, '色 2 的孤点（另有主块，恰好 10−1=9 格）须被吞');
    assert.ok(out.log.some((l) => l.startsWith('吞孤点')), '吞孤点发生');
    assert.ok(out.pattern.some((row) => row.includes('3')), '整色仅剩的孤点 3 不得被吞（色数守恒）');
    const colorsOf = (p) => new Set(p.join('').split('').filter((c) => c !== '.' && c !== 'x'));
    assert.equal(colorsOf(out.pattern).size, 3, '修复前后色数一致（1/2/3 俱在）');
});
// WXG-T-1317 回归（L00065/L00110 型）：同色两条 9 格细丝，第一条并后该色剩余格数须实时扣减，
// 第二条不得再过闸 —— 轮首快照计数会让两丝双并、整色消失破色数守恒。
test('repair：同色双细丝只并其一（hasMain 按剩余格数实时判）', () => {
    const g = Array.from({ length: 12 }, () => new Array(12).fill('.'));
    for (let r = 0; r <= 2; r += 1) for (let c = 0; c <= 2; c += 1) g[r][c] = '2'; // '2' 主块
    for (let c = 0; c <= 8; c += 1) g[3][c] = '1'; // 细丝 A（9 格，贴 '2' 主块）
    for (let c = 0; c <= 8; c += 1) g[8][c] = '1'; // 细丝 B（9 格，贴 '3' 主块）
    for (let r = 9; r <= 11; r += 1) for (let c = 0; c <= 2; c += 1) g[r][c] = '3'; // '3' 主块
    const rows = g.map((row) => row.join(''));
    const out = repair(rows);
    const colorsOf = (p) => new Set(p.join('').split('').filter((c) => c !== '.' && c !== 'x'));
    assert.equal(colorsOf(out.pattern).size, 3, '色 1 不得整色消失');
    assert.equal(out.log.filter((l) => l.startsWith('并细丝')).length, 1, '只并其中一条');
    assert.ok(!out.pattern[3].includes('1'), '细丝 A 已并');
    assert.ok(out.pattern[8].includes('1'), '细丝 B 保留');
});
// WXG-T-1317：填孔会**新增珠格** ⇒ 可填轮廓逐格匹配 + 每色珠数守恒双破约；
// `noFill`（repairLevel 关卡级恒开）下填孔整步跳过，孤点/细丝修复照常。
test('repair：noFill 跳过填孔（珠数/轮廓不变），默认腿照填', () => {
    // 12×12 底 '1'，中部 2×2 内孔（面积 4 ⇒ 命中填孔），四邻皆 '1'
    const holed = Array.from({ length: 12 }, () => new Array(12).fill('1'));
    for (let r = 5; r <= 6; r += 1) for (let c = 5; c <= 6; c += 1) holed[r][c] = '.';
    const rows = holed.map((row) => row.join(''));
    const beadCount = (p) => p.join('').split('').filter((ch) => ch !== '.' && ch !== 'x').length;
    const before = beadCount(rows);
    const filled = repair(rows);
    assert.ok(filled.log.some((l) => l.startsWith('填孔')), '默认腿须填孔');
    assert.equal(beadCount(filled.pattern), before + 4, '默认腿填孔 = 新增 4 格');
    const kept = repair(rows, { noFill: true });
    assert.equal(kept.changed, false, 'noFill 下无可吞孤点/细丝 ⇒ 零改动');
    assert.deepEqual(kept.pattern, rows, 'noFill 轮廓逐格不变');
    assert.equal(beadCount(kept.pattern), before, 'noFill 珠数不变');
});

// L00017 型回归：盘内含小孔 + 孤点的关卡级修复，noDelete+noFill 下不再因「填孔增格」守恒失败
test('repairLevel：含内孔的关卡（L00017 型）修孤点后守恒成立且轮廓逐格不变', () => {
    // 12×12 底 '1' + 3×3 块 '2' + 1 枚 '2' 孤点（被吞）+ 中部 2×2 内孔
    const build = (blockR, blockC, speckR, speckC) => {
        const g = Array.from({ length: 12 }, () => new Array(12).fill('1'));
        for (let r = blockR; r < blockR + 3; r += 1) for (let c = blockC; c < blockC + 3; c += 1) g[r][c] = '2';
        g[speckR][speckC] = '2';
        for (let r = 5; r <= 6; r += 1) for (let c = 1; c <= 2; c += 1) g[r][c] = '.';
        return g.map((row) => row.join(''));
    };
    const pattern = build(4, 4, 9, 9);
    const misplaced = build(7, 7, 2, 2); // 同色多重集，整块错位
    const tally = (rows) => {
        const m = {};
        for (const r of rows) for (const c of r) if (c !== '.' && c !== 'x') m[c] = (m[c] ?? 0) + 1;
        return m;
    };
    assert.deepEqual(tally(pattern), tally(misplaced), '夹具本身须守恒');
    const out = repairLevel({ pattern, misplaced });
    assert.equal(out.ok, true, out.reason);
    assert.equal(out.changed, true);
    assert.deepEqual(tally(out.pattern), tally(out.misplaced), '修后仍守恒');
    assert.equal(out.pattern[9][9], '1', '另有主块的孤点被吞成邻色');
    assert.equal(tally(out.pattern)['2'], 9, '吞后 pattern 色 2 只剩主块');
    // 内孔保留（noFill）。
    out.pattern.forEach((row, r) => [...row].forEach((ch, c) => {
        const wasBead = pattern[r][c] !== '.' && pattern[r][c] !== 'x';
        const isBeadCh = ch !== '.' && ch !== 'x';
        assert.equal(isBeadCh, wasBead, `轮廓逐格不变 (${r},${c})`);
    }));
    assert.equal(out.pattern[5][1], '.', 'noFill 下内孔保留');
});

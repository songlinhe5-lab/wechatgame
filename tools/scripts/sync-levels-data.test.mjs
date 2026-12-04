// 定价溯源不变式单测（levels-spec §5.0 公式 v0.4 / systems-index §3.5 §3.7 v1.50）。
// 跑法：node --test tools/scripts/sync-levels-data.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPricing, checkChapterSawtoothGate, checkDifficultyDegeneracy, checkFlowQualityGate, checkStepsGate, checkTierScaleGate, uidSlotsToLevelRefs, openPrefixLength, checkChapterCapacity, assertNoSourceTitle, injectChapterTitles, assembleArcs, assertOpenPrefix, assertChapterPackUniform, identityToken, assertLevelIdentities, assembleFromManifest } from './sync-levels-data.mjs';

// 锚 = L5 `studio-5-21cd` 真值：BAC 199 步 × 1.69s = 336s。
const bot = (o = {}) => ({
    source: 'bot', steps: 199, stepsLB: 33, taps: 471, secPerStep: 1.69, secPerTap: 1.13, tier: 1, clamped: false, cleared: true, ...o,
});

test('无 pricing（老关卡 / breakout）⇒ 不断言，放行', () => {
    assertPricing('L1', { time: 300 });
    assertPricing('L1', { time: 300, pricing: undefined });
});

test('source=bot：time = ceil(ceil(taps × secPerTap) ÷ tierK) 通过；改了 time 未重跑 bot ⇒ 抛', () => {
    assertPricing('L5', { time: 533, pricing: bot() }); // ceil(471 × 1.13) = 533
    assert.throws(() => assertPricing('L5', { time: 400, pricing: bot() }), /未重跑 beads-bot/);
});

test('clamped=true（被 MIN/MAX 钳过）⇒ 跳过等式，不误红', () => {
    assertPricing('L3', { time: 30, pricing: bot({ steps: 10, stepsLB: 4, clamped: true }) });
});

test('stepsLB > steps ⇒ 错位组数下界被突破，抛（bot 或度量写错）', () => {
    assert.throws(
        () => assertPricing('L5', { time: 336, pricing: bot({ stepsLB: 500 }) }),
        /下界被突破/,
    );
});

test('cleared=false ⇒ 可解性未证实，抛', () => {
    assert.throws(
        () => assertPricing('L5', { time: 336, pricing: bot({ cleared: false }) }),
        /可解性未证实/,
    );
});

test('source=playtest：time = round(tAct × k)；缺 tAct/k 或改了 time ⇒ 抛', () => {
    // 锚 = L5 实测：t_act 288s × k 1.00 ⇒ 1★ 时钟 288s（§3.7 v1.50 起 time 字段 = 1★ 档时钟）
    const p = { source: 'playtest', tAct: 288, k: 1.0, humanTaps: 212, steps: 199, stepsLB: 33 };
    assertPricing('L5', { time: 288, pricing: p });
    assert.throws(() => assertPricing('L5', { time: 300, pricing: p }), /playtest 定价/);
    assert.throws(
        () => assertPricing('L5', { time: 288, pricing: { source: 'playtest', k: 1 } }),
        /缺 tAct\/k/,
    );
});

test('未知 source ⇒ 抛', () => {
    assert.throws(() => assertPricing('L5', { time: 1, pricing: { source: 'vibes' } }), /未知/);
});

// ── 门禁⑥（G6）难度无退化（WXG-T-266 EP12-S5；纯序校验，不依赖 difficultyOf ⇒ 无 loader）──
const row = (id, di, category = '__default__') => ({ id, di, category });

test('G6：同类内 DI 严格可排（乱序入参仍可排）⇒ 放行', () => {
    checkDifficultyDegeneracy('beads', [row(9, 538), row(1, 54.3), row(5, 206), row(3, 89.7)]);
    // 入关序 ≠ 难度序（H-2）：上面乱序给出也不应红（只断可排严格序）。
});

test('G6：同类内两关 DI 并列 ⇒ 退化，抛（有牙）', () => {
    assert.throws(
        () => checkDifficultyDegeneracy('beads', [row(1, 100), row(2, 100)]),
        /难度退化.*非严格递增/s,
    );
});

test('G6：跨类别各自可排 ⇒ 不同类并列不红（双轨解耦，G10）', () => {
    checkDifficultyDegeneracy('beads', [row(1, 100, 'A'), row(2, 100, 'B')]);
});

// ── 门禁⑦（工作量难度闸，2026-10-10）：普通关 steps 落区间 / boss 高于阈值 / 首关教学豁免 ──
const B = { normalMin: 18, normalMax: 90, bossMin: 120 };
const srow = (id, steps, kind = 'single', teaching = false) => ({ id, steps, kind, teaching });

test('G7 现池绿：普通关 19–68 ∈ [18,90]，boss 282 ≥ 120，首关教学豁免', () => {
    checkStepsGate('beads', [srow(1, 10, 'single', true), srow(6, 19), srow(5, 68), srow(9, 282, 'boss')], B);
});

test('G7 普通关 steps 低于下限 ⇒ 抛（教学豁免不受此拦）', () => {
    assert.throws(() => checkStepsGate('beads', [srow(1, 5, 'single', true), srow(2, 9)], B), /普通关 L2 steps=9 越出/);
});

test('G7 普通关 steps 逼近 boss ⇒ 抛', () => {
    assert.throws(() => checkStepsGate('beads', [srow(2, 200)], B), /普通关 L2 steps=200 越出/);
});

test('G7 boss steps 未跳档 ⇒ 抛', () => {
    assert.throws(() => checkStepsGate('beads', [srow(9, 100, 'boss')], B), /boss L9 steps=100 < BOSS_STEPS_MIN/);
});

test('G7 无实测 steps（非拼豆关）⇒ 不拦', () => {
    checkStepsGate('beads', [srow(3, undefined), srow(4, Number.NaN)], B);
});

// ── 门禁⑩（WXG-T-1136，2026-11-29）：base 边长区间 + 档位↔总珠数区间 ──
const TB = { baseMin: 10, baseMax: 64, tierNMin: [120, 220, 260, 600], tierNMax: [500, 550, 720, 1300] };
const trow = (id, base, n, tier, legacy = false) => ({ id, base, n, tier, legacy });

test('G10 现池口径绿：四档 N 落带、base 在 [10,64]、legacy 豁免', () => {
    checkTierScaleGate('beads', [
        trow(21, 20, 141, 0), trow(23, 32, 351, 1), trow(26, 32, 494, 2), trow(29, 48, 638, 3),
        trow(1, 32, 549, 3, true), // legacy：越档也不拦
    ], TB);
});

test('G10 base 越出全局区间 ⇒ 抛', () => {
    assert.throws(() => checkTierScaleGate('beads', [trow(2, 9, 141, 0)], TB), /base=9 越出 \[10, 64\]/);
    assert.throws(() => checkTierScaleGate('beads', [trow(2, 65, 800, 3)], TB), /base=65 越出 \[10, 64\]/);
});

test('G10 高 base + 稀疏盘（N 低于档位下限）⇒ 抛', () => {
    assert.throws(() => checkTierScaleGate('beads', [trow(2, 48, 300, 3)], TB), /tier=3 N=300 越出 \[600, 1300\]/);
});

test('G10 简单档塞过多珠（N 高于档位上限）⇒ 抛', () => {
    assert.throws(() => checkTierScaleGate('beads', [trow(2, 32, 700, 0)], TB), /tier=0 N=700 越出 \[120, 500\]/);
});

// ── 大关（chapter）配置层（WXG-T-336 CH-S2 §11.5）：区间合并 / open 前缀 / 墙容量 ──
test('levelRefs：章内相邻且下标连续的 uid 合并成一段，断点分成两段', () => {
    const spans = new Map([
        ['L00001', { start: 1, end: 1 }],
        ['L00002', { start: 2, end: 2 }],
        ['L00005', { start: 5, end: 5 }],
    ]);
    assert.deepEqual(uidSlotsToLevelRefs(['L00001', 'L00002', 'L00005'], spans), [[1, 2], [5, 5]]);
});

test('levelRefs：plate 占多槽时跨 uid 合并（3–5 与 6 连成 3–6）', () => {
    const spans = new Map([
        ['P0001', { start: 3, end: 5 }],
        ['L00006', { start: 6, end: 6 }],
    ]);
    assert.deepEqual(uidSlotsToLevelRefs(['P0001', 'L00006'], spans), [[3, 6]]);
});

test('levelRefs：uid 无装配区间 ⇒ 抛（归属断言必须先于换算）', () => {
    assert.throws(() => uidSlotsToLevelRefs(['L00999'], new Map()), /无装配区间/);
});

test('levelRefs：空 uid 列表 ⇒ 空区间（章非空规则由 assembleArcs 前置守）', () => {
    assert.deepEqual(uidSlotsToLevelRefs([], new Map()), []);
});

test('ARC_OPEN_MAX：open 前缀长度（乱序输入按 order 排序后数前缀）', () => {
    assert.equal(openPrefixLength([{ order: 2, open: true }, { order: 1, open: false }]), 0);
    assert.equal(openPrefixLength([{ order: 1, open: true }, { order: 2, open: true }, { order: 3, open: false }]), 2);
    assert.equal(openPrefixLength([]), 0);
});

test('章容量：槽位 ≤ 墙容量放行，超一槽即抛（不静默截断）', () => {
    checkChapterCapacity('beads', [{ id: 'mandala', slots: 9 }], 9);
    assert.throws(() => checkChapterCapacity('beads', [{ id: 'mandala', slots: 10 }], 9), /展开 10 槽 > 墙容量/);
});

// ── CH-S3 title 上移（WXG-T-337）：章 title 生成期注入收尾关 + 断言 8「源关卡 ⛔ 手写 title」──
test('CH-S3：章 title 注入到章收尾关记录，追加在对象末尾，其余关不带', () => {
    const levels = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }];
    const spans = new Map([['L00001', { start: 1, end: 1 }], ['L00002', { start: 2, end: 3 }]]);
    injectChapterTitles(levels, { title: '曼陀罗', levels: ['L00001', 'L00002'] }, spans);
    assert.equal(levels[2].title, '曼陀罗'); // 末项 uid 的最后一个展开槽（plate 收尾 = 末 cell）
    assert.equal(levels[0].title, undefined);
    assert.equal(Object.keys(levels[2]).at(-1), 'title'); // 末尾追加（产物 diff 仅该记录一行）
});

test('CH-S3：末项 uid 不在装配表 / title 非法 ⇒ 跳过（错误由 assembleArcs 报红，不重复抛）', () => {
    const levels = [{ id: 1 }];
    injectChapterTitles(levels, { title: 'X', levels: ['L00999'] }, new Map());
    injectChapterTitles(levels, { title: '', levels: ['L00001'] }, new Map([['L00001', { start: 1, end: 1 }]]));
    assert.equal(levels[0].title, undefined);
});

test('CH-S3 断言 8：源关卡记录手写 title ⇒ 抛（展示名唯一真源 = 章）', () => {
    assertNoSourceTitle('beads', 'singles/L00005.json', { id: 5, name: 'studio-5-21cd' });
    assert.throws(
        () => assertNoSourceTitle('beads', 'singles/L00005.json', { id: 5, title: '曼陀罗' }),
        /手写了 title/,
    );
});

// ── CH-S4 断言扩面（WXG-T-338 §11.8）：temp 目录迷你夹具驱动 assembleArcs ——
//    空章 / boss 非末 / 孤儿关 / 孤儿章；跨包与 open 洞 = 抽出的纯断言直测
//    （pack!=='main' 与章序由上游前置 ⇒ 两断言在真数据流先绿后守，CH-S5 开包后本夹具自动转正）。──
const FIX_ENTRIES = [
    { uid: 'L00001', order: 1, kind: 'single', pack: 'main', file: 'singles/L00001.json' },
    { uid: 'P0002', order: 2, kind: 'plate', pack: 'main', file: 'plates/P0002.json' },
    { uid: 'L00003', order: 3, kind: 'boss', pack: 'main', file: 'singles/L00003.json' },
];
const FIX_CHAPTER = {
    id: 'mandala', title: '曼陀罗', levels: ['L00001', 'P0002', 'L00003'],
    showcase: { bundle: 'themes', art: 'fx-256', textureId: 'bitmap__fixture' },
};
const FIX_FILES = {
    'singles/L00001.json': { id: 1, name: 'fx-1' },
    'plates/P0002.json': { cells: [{ id: 2, name: 'fx-2a' }, { id: 3, name: 'fx-2b' }] },
    'singles/L00003.json': { id: 4, name: 'fx-3' },
    'chapters/mandala.json': FIX_CHAPTER,
};

/** 建「single + plate(2 槽) + boss」迷你内容仓（os.tmpdir，随系统清理）；over.files 覆盖/追加文件；over.chapters 换章登记（默认单章）。 */
function mkArcFixture(over = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'wxg-arc-'));
    for (const d of ['singles', 'plates', 'chapters', 'assets']) mkdirSync(join(dir, d));
    writeFileSync(join(dir, 'palette.json'), JSON.stringify({ palette: {} }));
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({
        schemaVersion: 2, gameId: 'fixture', paletteFile: 'palette.json',
        entries: FIX_ENTRIES,
        chapters: over.chapters ?? [{ id: 'mandala', file: 'chapters/mandala.json', order: 1, open: true }],
    }));
    for (const [rel, obj] of Object.entries({ ...FIX_FILES, ...over.files }))
        writeFileSync(join(dir, rel), JSON.stringify(obj));
    writeFileSync(join(dir, 'assets/fx-256.png'), '');
    return { name: 'fixture', levelsDir: dir, manifestPath: join(dir, 'manifest.json'), chaptersDir: join(dir, 'chapters') };
}

const FIX_CHAPTER_FILE = 'chapters/mandala.json';
const withChapter = (over) => ({ files: { [FIX_CHAPTER_FILE]: { ...FIX_CHAPTER, ...over } } });

test('CH-S4 夹具绿：single+plate+boss 装配 ⇒ levelRefs 贯穿 [1,4] / openMax / 容量 4', () => {
    const { arcs, openMax, capacity } = assembleArcs(mkArcFixture());
    assert.deepEqual(arcs[0].levelRefs, [[1, 4]]);
    assert.equal(openMax, 1);
    assert.deepEqual(capacity, [{ id: 'mandala', slots: 4 }]);
});

test('CH-S4 空章 ⇒ 抛（levels[] 非空硬规则）', () => {
    assert.throws(() => assembleArcs(mkArcFixture(withChapter({ levels: [] }))), /levels\[\] 为空/);
});

test('CH-S4 boss 非末 ⇒ 抛（章序换为 [boss, single, plate]）', () => {
    assert.throws(
        () => assembleArcs(mkArcFixture(withChapter({ levels: ['L00003', 'L00001', 'P0002'] }))),
        /boss 必须是 levels\[\] 末项/,
    );
});

test('CH-S4 孤儿关 ⇒ 抛（entry 未被任何章覆盖，墙上不可达）', () => {
    assert.throws(() => assembleArcs(mkArcFixture(withChapter({ levels: ['L00001', 'L00003'] }))), /P0002 未被任何章覆盖/);
});

test('CH-S4 孤儿章 ⇒ 抛（chapters/ 文件未被 manifest.chapters 引用）', () => {
    const game = mkArcFixture({ files: { 'chapters/other.json': { id: 'other', title: 'X' } } });
    assert.throws(() => assembleArcs(game), /孤儿章文件 chapters\/other\.json/);
});

test('CH-S4 open 洞 ⇒ 抛；前缀完好 ⇒ 返回 openMax（断言 1′ 直测）', () => {
    assert.throws(
        () => assertOpenPrefix('fixture', [{ order: 1, open: false }, { order: 2, open: true }]),
        /open 必须自 order=1 起连续成前缀/,
    );
    assert.equal(assertOpenPrefix('fixture', [{ order: 1, open: true }, { order: 2, open: false }]), 1);
});

test('CH-S4 跨包 ⇒ 抛；同包 ⇒ 放行（断言 5 直测，CH-S5 开包后转正）', () => {
    assertChapterPackUniform('fixture', 'mandala', ['main', 'main']);
    assert.throws(
        () => assertChapterPackUniform('fixture', 'mandala', ['main', 'packs']),
        /混包（main \+ packs）/,
    );
});

// ── S-1 生成期身份通道（ADR-0034 §6 S-1 · DEC-1/DEC-2；判据 = save-progress v1.3 §8-22-①②③）──
// 夹具 = `mkArcFixture`：single(L00001) + plate(P0002 两格) + boss(L00003) ⇒ 四槽。
const SPANS_4 = new Map([
    ['L00001', { start: 1, end: 1 }],
    ['P0002', { start: 2, end: 3 }],
    ['L00003', { start: 4, end: 4 }],
]);
const TOKENS_4 = ['L00001', 'P0002', 'P0002#2', 'L00003'];

test('S-1 token 规则（DEC-1）：single/boss 原样｜plate 首格无后缀｜c≥2 加 #c（1-based 格序）', () => {
    assert.equal(identityToken('L00001', 1), 'L00001');
    assert.equal(identityToken('L00010', 1), 'L00010'); // boss 同样原样
    assert.equal(identityToken('P0002', 1), 'P0002');
    assert.equal(identityToken('P0002', 2), 'P0002#2');
    assert.equal(identityToken('P0002', 4), 'P0002#4');
});

test('S-1 正向：plate 夹具装配 ⇒ 每条记录首键 = uid 且逐格互异、与槽序同命（§8-22-①②）', () => {
    const { levels } = assembleFromManifest(mkArcFixture());
    assert.deepEqual(levels.map((l) => l.uid), TOKENS_4);
    assert.equal(Object.keys(levels[0])[0], 'uid'); // 身份 = 记录首键（字节序稳定）
    assert.deepEqual(levels.map((l) => l.id), [1, 2, 3, 4]); // 与数值 id（装配下标）解耦但同位
});

test('S-1 变异自证 M-1：注入时去掉 `#c` 后缀 ⇒ 断言①（全表唯一）恰一红，不跑成②', () => {
    const mutated = TOKENS_4.map((t) => t.split('#')[0]); // P0002 / P0002 同键
    assert.throws(() => assertLevelIdentities('fixture', mutated, SPANS_4), /身份 token 重复 "P0002"（第 3 槽）/);
});

test('S-1 变异自证 M-2：对 token 数组插一次 .sort() ⇒ 断言①仍绿、断言②（序 == order 展开序）红', () => {
    assertLevelIdentities('fixture', TOKENS_4, SPANS_4); // 未变异⇒绿（阳性对照下限）
    const sorted = [...TOKENS_4].sort(); // 唯一性不破（①绿），但槽序错位（②红）
    assert.throws(() => assertLevelIdentities('fixture', sorted, SPANS_4), /身份对位失败 —— 第 2 槽/);
});

test('S-1 断言②反面：身份条数与装配槽数不齐 ⇒ 抛（⛔ 默默少一条身份）', () => {
    assert.throws(() => assertLevelIdentities('fixture', ['L00001', 'P0002'], SPANS_4), /条数 2 ≠ 装配槽数 4/);
});

test('S-1 回归自证 M-3：同一 uid 写进两章 ⇒ 既有「一关恰属一章」断言仍咬得住（§8-22-③）', () => {
    const two = { id: 'second', title: '第二章', levels: ['L00001'], showcase: { bundle: 'themes', art: 'fx-256', textureId: 'bitmap__second' } };
    assert.throws(
        () => assembleArcs(mkArcFixture({
            chapters: [
                { id: 'mandala', file: 'chapters/mandala.json', order: 1, open: true },
                { id: 'second', file: 'chapters/second.json', order: 2, open: false },
            ],
            files: {
                'chapters/mandala.json': FIX_CHAPTER,
                'chapters/second.json': two,
            },
        })),
        /uid L00001 被多章引用/,
    );
});

test('S-1 拒收第二真源：源关卡记录手写 uid ⇒ 抛（身份只能由生成期从 manifest uid 派生）', () => {
    assert.throws(
        () => assembleFromManifest(mkArcFixture({ files: { 'singles/L00001.json': { uid: 'HACKED', id: 1, name: 'fx-1' } } })),
        /源关卡记录自带 uid/,
    );
});

// ── P1 · T6：flow-v2 定价溯源 + 门禁⑪心流质量闸 + 门禁⑫章内锯齿波跃迁闸 ──
const FLOW_TARGETS = [
    { nMin: 140, nMax: 240, cEffMin: 3.2, maxShareCap: 0.40, islandCap: 0.02, openingMinSize: 5, peakTrayMax12: 8 },
    { nMin: 250, nMax: 380, cEffMin: 4.8, maxShareCap: 0.35, islandCap: 0.02, openingMinSize: 5, peakTrayMax12: 8 },
    { nMin: 400, nMax: 560, cEffMin: 7.0, maxShareCap: 0.28, islandCap: 0.05, openingMinSize: 4, peakTrayMax12: 10 },
    { nMin: 600, nMax: 850, cEffMin: 9.5, maxShareCap: 0.22, islandCap: 0.05, openingMinSize: 4, peakTrayMax12: 11 },
];

test('assertPricing：formula=flow-v2 匹配放行 / 篡改 time 抛错 / clamped 跳过', () => {
    const flowPricing = bot({ formula: 'flow-v2', flowTime: 210 });
    assertPricing('L66', { time: 210, pricing: flowPricing });
    assert.throws(() => assertPricing('L66', { time: 250, pricing: flowPricing }), /flowTime=210 不符/);
    assertPricing('L66', { time: 30, pricing: { ...flowPricing, clamped: true } });
});

test('门禁⑪ checkFlowQualityGate：全达标返回 []；违规在默认 WARN 不抛、strict:true 抛；legacy 豁免', () => {
    const okRow = {
        uid: 'L00075', id: 75, tier: 0, n: 180, cEff: 3.8, maxShare: 0.32,
        closePairs28: 0, islandRatio: 0.01, openingBlobs: 3, hasMisplaced: true, peakTrayUsed12: 6, legacy: false,
    };
    assert.deepEqual(checkFlowQualityGate('beads', [okRow], FLOW_TARGETS, { strict: true }), []);

    const badRow = {
        uid: 'L00076', id: 76, tier: 0, n: 110, cEff: 2.5, maxShare: 0.55,
        closePairs28: 2, islandRatio: 0.08, openingBlobs: 1, hasMisplaced: true, peakTrayUsed12: 10, legacy: false,
    };
    const warns = checkFlowQualityGate('beads', [badRow], FLOW_TARGETS, { strict: false });
    assert.equal(warns.length, 1);
    assert.match(warns[0], /L00076\(N=110.*Ceff=2\.5.*maxShare=55%.*closeΔE<28\(2\).*island=8\.0%.*openBlobs=1<2.*peakTray12=10>8\)/);
    assert.throws(() => checkFlowQualityGate('beads', [badRow], FLOW_TARGETS, { strict: true }), /门禁⑪ 心流质量未达标/);

    // legacy 豁免
    assert.deepEqual(checkFlowQualityGate('beads', [{ ...badRow, legacy: true }], FLOW_TARGETS, { strict: true }), []);
});

test('门禁⑫ checkChapterSawtoothGate：≤1.70× 或降档放行；>1.70× 在 strict 模式抛错；legacy 豁免', () => {
    const smooth = [{
        id: 'A08', legacy: false,
        levels: [
            { uid: 'L1', tier: 0, t2: 60 },
            { uid: 'L2', tier: 1, t2: 100 }, // 1.67x <= 1.70x
            { uid: 'L3', tier: 0, t2: 55 },  // 降档不查
        ],
    }];
    assert.deepEqual(checkChapterSawtoothGate('beads', smooth, 1.70, { strict: true }), []);

    const spiky = [{
        id: 'A08', legacy: false,
        levels: [
            { uid: 'L1', tier: 0, t2: 50 },
            { uid: 'L2', tier: 1, t2: 110 }, // 2.20x > 1.70x
        ],
    }];
    const warns = checkChapterSawtoothGate('beads', spiky, 1.70, { strict: false });
    assert.equal(warns.length, 1);
    assert.match(warns[0], /A08:L1->L2\(2\.20×>1\.7×\)/);
    assert.throws(() => checkChapterSawtoothGate('beads', spiky, 1.70, { strict: true }), /门禁⑫ 章内锯齿波/);
    assert.deepEqual(checkChapterSawtoothGate('beads', [{ ...spiky[0], legacy: true }], 1.70, { strict: true }), []);
});

// ── [WXG-T-1168] 门禁⑪⑫ 分层硬闸新参数分支 ──────────────────────────────────

test('门禁⑪ enforceHardFloor：ΔE<22 / T0-T1 ΔE<28 / island / openBlobs 无条件抛（strict:false 也抛）', () => {
    const okRow = {
        uid: 'L00200', id: 200, tier: 2, n: 450, cEff: 7.5, maxShare: 0.25,
        closePairs28: 3, closePairs22: 0, islandRatio: 0.03, openingBlobs: 4,
        hasMisplaced: true, peakTrayUsed12: 12, legacy: false,
    };
    // T2 的 closePairs28>0 属软道（22≤ΔE<28 留 TODO-LV-02）；peakTray=12 在 includePeakTray:false 下剥离。
    assert.deepEqual(
        checkFlowQualityGate('beads', [okRow], FLOW_TARGETS, { enforceHardFloor: true, includePeakTray: false, strict: false }),
        [],
    );
    // 注入 closePairs22=1 ⇒ 即使 strict:false 也必抛硬闸。
    assert.throws(
        () => checkFlowQualityGate('beads', [{ ...okRow, closePairs22: 1 }], FLOW_TARGETS, { enforceHardFloor: true, strict: false }),
        /门禁⑪ 心流质量硬闸违规/,
    );
    // T1 注入 closePairs28=1 ⇒ 必抛。
    assert.throws(
        () => checkFlowQualityGate('beads', [{ ...okRow, tier: 1, n: 300, cEff: 5, maxShare: 0.3, closePairs28: 1 }], FLOW_TARGETS, { enforceHardFloor: true, strict: false }),
        /门禁⑪ 心流质量硬闸违规/,
    );
    // island 超 cap ⇒ 必抛。
    assert.throws(
        () => checkFlowQualityGate('beads', [{ ...okRow, islandRatio: 0.09 }], FLOW_TARGETS, { enforceHardFloor: true, strict: false }),
        /门禁⑪ 心流质量硬闸违规/,
    );
    // openBlobs < min ⇒ 必抛。
    assert.throws(
        () => checkFlowQualityGate('beads', [{ ...okRow, openingBlobs: 1 }], FLOW_TARGETS, { enforceHardFloor: true, strict: false }),
        /门禁⑪ 心流质量硬闸违规/,
    );
    // enforceHardFloor 缺省 false ⇒ 同违规行回落旧 WARN 行为（向后兼容）。
    const warns = checkFlowQualityGate('beads', [{ ...okRow, closePairs22: 1 }], FLOW_TARGETS, { strict: false });
    assert.equal(warns.length, 1);
    assert.match(warns[0], /closeΔE<22\(1\)/);
    // includePeakTray 缺省 true ⇒ peakTray12 噪音仍进软道。
    const trayWarns = checkFlowQualityGate('beads', [{ ...okRow, closePairs28: 0 }], FLOW_TARGETS, { strict: false });
    assert.equal(trayWarns.length, 1);
    assert.match(trayWarns[0], /peakTray12=12>/);
});

test('门禁⑫ 分层硬闸：跨两档 / 普通 >hardJump 必抛；BOSS ≤bossMaxJump 放行、> 必抛；(1.70,2.00] 仅 WARN', () => {
    const opts = { maxJumpArgs: 1.70, hard: { hardJump: 2.0, bossMaxJump: 2.5, forbidSkipTier: true, strict: false } };
    // 跨两档断崖（T0→T2）⇒ 无条件抛。
    assert.throws(
        () => checkChapterSawtoothGate('beads', [{ id: 'A99', legacy: false, levels: [{ uid: 'L1', tier: 0, t2: 100 }, { uid: 'L2', tier: 2, t2: 300 }] }], 1.70, opts.hard),
        /门禁⑫ 章内跃迁硬闸违规/,
    );
    // 普通相邻 2.10× > 2.00× ⇒ 抛。
    assert.throws(
        () => checkChapterSawtoothGate('beads', [{ id: 'A99', legacy: false, levels: [{ uid: 'L1', tier: 1, t2: 100 }, { uid: 'L2', tier: 2, t2: 210 }] }], 1.70, opts.hard),
        /门禁⑫ 章内跃迁硬闸违规/,
    );
    // 普通 1.80× ∈ (1.70, 2.00] ⇒ 仅 WARN 放行。
    const soft = checkChapterSawtoothGate('beads', [{ id: 'A99', legacy: false, levels: [{ uid: 'L1', tier: 1, t2: 100 }, { uid: 'L2', tier: 2, t2: 180 }] }], 1.70, opts.hard);
    assert.equal(soft.length, 1);
    // BOSS 终章 2.30× ≤ 2.50× ⇒ 放行且不重复软报（bossMaxJump 有限时 BOSS 不进 WARN）。
    assert.deepEqual(
        checkChapterSawtoothGate('beads', [{ id: 'A99', legacy: false, levels: [{ uid: 'L1', tier: 2, t2: 300 }, { uid: 'L2', tier: 3, t2: 690 }] }], 1.70, opts.hard),
        [],
    );
    // BOSS 终章 2.60× > 2.50× ⇒ 抛。
    assert.throws(
        () => checkChapterSawtoothGate('beads', [{ id: 'A99', legacy: false, levels: [{ uid: 'L1', tier: 2, t2: 300 }, { uid: 'L2', tier: 3, t2: 780 }] }], 1.70, opts.hard),
        /门禁⑫ 章内跃迁硬闸违规/,
    );
    // 不传新参数（向后兼容）⇒ 跨两档 2.60× 仍只走旧 WARN。
    const legacyWarns = checkChapterSawtoothGate('beads', [{ id: 'A99', legacy: false, levels: [{ uid: 'L1', tier: 0, t2: 100 }, { uid: 'L2', tier: 2, t2: 260 }] }], 1.70, { strict: false });
    assert.equal(legacyWarns.length, 1);
});

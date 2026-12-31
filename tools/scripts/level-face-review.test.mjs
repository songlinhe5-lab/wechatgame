// WXG-T-1322 审阅页生成器测试（spec §6 正常/边界/异常场景）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  loadFaceReviewModel,
  renderReviewHtml,
  runFaceReviewCli,
  normalizeLedger,
  charToIndex,
  buildReviewMarks,
  buildIronMarks,
} from './level-face-review.mjs';

const repoRoot = join(import.meta.dirname, '..', '..');
const levelsDir = join(repoRoot, 'games', 'beads', 'design', 'levels');

test('charToIndex 字符契约：`.`/`x` 非色，1-9 与 A-Z（X=33）', () => {
  assert.equal(charToIndex('.'), null);
  assert.equal(charToIndex('x'), null);
  assert.equal(charToIndex('1'), 1);
  assert.equal(charToIndex('9'), 9);
  assert.equal(charToIndex('A'), 10);
  assert.equal(charToIndex('X'), 33);
  assert.equal(charToIndex('Z'), 35);
});

test('正位独豆与错豆独豆分开检测；错豆比例阈值 <95%', () => {
  const m = buildReviewMarks('L99999', ['121', '111'], ['111', '121'], 2, 5, 2, 0);
  assert.deepEqual(m.soloPattern, [[1, 2, '2']]);
  assert.deepEqual(m.solo, [[2, 2, '2']]);
  const rows = (mismatchInLastRow) => {
    const pat = Array.from({ length: 10 }, () => '1111111111');
    const mis = Array.from({ length: 9 }, () => '2222222222');
    mis.push('2'.repeat(mismatchInLastRow) + '1'.repeat(10 - mismatchInLastRow));
    return buildReviewMarks('L99999', pat, mis, 2, 100, 90 + mismatchInLastRow, 0);
  };
  assert.equal(rows(4).lowRatio, true);
  assert.equal(rows(5).lowRatio, false);
});

test('正常生成 207 关 + HTML 结构完整且无外链', () => {
  const model = loadFaceReviewModel();
  assert.equal(model.levels.length, 207);
  const html = renderReviewHtml(model);
  for (const lv of model.levels) assert.ok(html.includes(lv.uid), `missing ${lv.uid}`);
  assert.ok(html.includes('data-canvas="pattern"'));
  assert.ok(html.includes('<details>'));
  assert.ok(html.includes('data-canvas="misplaced"'));
  assert.ok(html.includes('导出反馈 JSON') && html.includes('导入已有反馈'));
  assert.ok(html.includes('beads-level-face-review:v1'));
  // T-Fix-01 防回归：草稿守卫必须引用模型顶层 generatedAt（ledger 无此字段）
  assert.ok(!html.includes('MODEL.ledger.generatedAt'), 'stale field MODEL.ledger.generatedAt');
  assert.ok(html.includes('MODEL.generatedAt'), 'missing baseGeneratedAt source MODEL.generatedAt');
  // P2 防回归：refined 态只出「通过 / 仍有问题」两钮（spec §3.5）
  assert.ok(html.includes("st==='refined'") && html.includes('仍有问题'), 'refined two-button branch');
  assert.ok(!/https?:\/\//.test(html), 'HTML 不应含外部 URL');
  // 装裱烫豆态预览控件与 canvas
  assert.ok(html.includes('data-canvas="iron-detail"'));
  assert.ok(html.includes('data-canvas="iron-wall"'));
  assert.ok(html.includes('id="viewSel"') && html.includes('id="matSel"'));
});

test('buildIronMarks：检测 4 邻孤点、1 格细丝、小针眼内孔、近色糊团与浅色边缘', () => {
  const pat = [
    '11111',
    '1.211',
    '11111',
    '111..',
    '113..',
  ];
  const hexes = ['#FAFAFA', '#F2F2F2', '#112233'];
  const im = buildIronMarks(pat, hexes);
  assert.equal(im.solo4, 2); // '2' and '3'
  assert.equal(im.smallHoles.count, 1);
  assert.equal(im.smallHoles.cells, 1);
  assert.ok(im.closeAdjPct > 0);
  assert.ok(im.lightEdgePct > 50);
  assert.ok(im.riskScore > 0);
  assert.equal(im.aspectRatio, 1);
});

test('色值解析：品牌关 L00012 走 artkal-s，demo 关 L00102 走 palette.json', () => {
  const model = loadFaceReviewModel();
  const artkal = JSON.parse(readFileSync(join(repoRoot, 'games', 'beads', 'design', 'art', 'specs', 'artkal-s.json'), 'utf8'));
  const l12 = model.levels.find((l) => l.uid === 'L00012');
  assert.equal(l12.palette, 'artkal-s');
  const src = JSON.parse(readFileSync(join(levelsDir, 'singles', 'L00012.json'), 'utf8'));
  assert.deepEqual(
    l12.hexes,
    src.paletteCodes.map((c) => artkal.palette[artkal.codes.indexOf(c)])
  );
  const demo = JSON.parse(readFileSync(join(levelsDir, 'palette.json'), 'utf8')).palette;
  const l102 = model.levels.find((l) => l.uid === 'L00102');
  assert.equal(l102.palette, null);
  assert.deepEqual(l102.hexes, demo);
});

test('misplaced：全库 ≥1 处错位；`.`/`x` 不计色不计珠', () => {
  const model = loadFaceReviewModel();
  assert.ok(model.levels.every((l) => l.misplacedCount >= 1));
  const src = JSON.parse(readFileSync(join(levelsDir, 'singles', 'L00012.json'), 'utf8'));
  const lv = model.levels.find((l) => l.uid === 'L00012');
  let colors = new Set();
  let beads = 0;
  for (const row of src.pattern)
    for (const ch of row) {
      if (ch !== '.' && ch !== 'x') { colors.add(ch); beads++; }
    }
  assert.equal(lv.colorCount, colors.size);
  assert.equal(lv.beadCount, beads);
});

test('台账预载：confirmed/issue note 嵌入 HTML，摘要计数一致', () => {
  const dir = mkdtempSync(join(tmpdir(), 'face-rev-'));
  try {
    const ledgerPath = join(dir, 'face-review.json');
    writeFileSync(
      ledgerPath,
      JSON.stringify({
        schemaVersion: 1,
        gameId: 'beads',
        updatedAt: new Date().toISOString(),
        levels: {
          L00001: { status: 'confirmed', note: '', updatedAt: '2026-12-16T00:00:00.000Z' },
          L00002: { status: 'issue', note: '左耳单豆要保留', updatedAt: '2026-12-16T00:00:00.000Z' },
        },
      })
    );
    const model = loadFaceReviewModel({ ledgerPath });
    assert.equal(model.ledger.levels.L00001.status, 'confirmed');
    assert.equal(model.ledger.levels.L00002.note, '左耳单豆要保留');
    const html = renderReviewHtml(model);
    assert.ok(html.includes('左耳单豆要保留'));
    const r = runFaceReviewCli([`--ledger=${ledgerPath}`, `--out=${join(dir, 'out', 'index.html')}`]);
    assert.equal(r.exitCode, 0);
    assert.equal(r.summary.confirmed, 1);
    assert.equal(r.summary.issue, 1);
    assert.equal(r.summary.pending + r.summary.confirmed + r.summary.issue + r.summary.refined, 207);
    assert.ok(existsSync(join(dir, 'out', 'index.html')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('台账边界：未知 uid 忽略、非法 status 回退 pending、note 非字符串归一', () => {
  const uidSet = new Set(['L00001']);
  const n = normalizeLedger(
    JSON.stringify({
      schemaVersion: 1,
      levels: {
        L99999: { status: 'confirmed', note: 'x' },
        L00001: { status: 'bogus', note: 42 },
      },
    }),
    uidSet
  );
  assert.equal(n.L99999, undefined);
  assert.deepEqual(n.L00001, { status: 'pending', note: '', updatedAt: '' });
});

test('台账缺失 ⇒ 全部 pending 不抛错', () => {
  const model = loadFaceReviewModel({ ledgerPath: join(tmpdir(), 'face-rev-nonexistent', 'face-review.json') });
  assert.ok(model.levels.every((l) => model.ledger.levels[l.uid].status === 'pending'));
});

test('品牌色号缺失 ⇒ #33333D 兜底；无 palette ⇒ demo 回落（合成小库）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'face-rev-mini-'));
  try {
    mkdirSync(join(dir, 'games', 'beads', 'design', 'levels', 'singles'), { recursive: true });
    mkdirSync(join(dir, 'games', 'beads', 'design', 'levels', 'chapters'), { recursive: true });
    mkdirSync(join(dir, 'games', 'beads', 'design', 'art', 'specs'), { recursive: true });
    const ld = join(dir, 'games', 'beads', 'design', 'levels');
    writeFileSync(join(ld, 'manifest.json'), JSON.stringify({
      entries: [
        { uid: 'L00001', kind: 'single', file: 'singles/L00001.json', order: 1 },
        { uid: 'L00002', kind: 'single', file: 'singles/L00002.json', order: 2 },
      ],
      chapters: [{ id: 'A01', file: 'chapters/A01.json', order: 0 }],
    }));
    writeFileSync(join(ld, 'chapters', 'A01.json'), JSON.stringify({ id: 'A01', title: '测试章', levels: ['L00001', 'L00002'] }));
    writeFileSync(join(ld, 'palette.json'), JSON.stringify({ palette: ['#AA0000', '#00BB00', '#0000CC', '#DDDD00'] }));
    writeFileSync(join(dir, 'games', 'beads', 'design', 'art', 'specs', 'fake-s.json'), JSON.stringify({ codes: ['F1', 'F2'], palette: ['#111111', '#222222'] }));
    const mk = (extra, misplaced) => JSON.stringify({
      id: 1, name: '合成', cols: 4, rows: 3, time: 60, pricing: {}, decoys: 0,
      pattern: ['1122', '1x2.', '3333'], misplaced, swaps: [], ...extra,
    });
    writeFileSync(join(ld, 'singles', 'L00001.json'), mk({ palette: 'fake-s', paletteCodes: ['F1', 'NOPE', 'F2'] }, ['2211', '2x1.', '3333']));
    writeFileSync(join(ld, 'singles', 'L00002.json'), mk({}, ['2211', '2x1.', '3333']));
    const model = loadFaceReviewModel({ root: dir });
    const l1 = model.levels.find((l) => l.uid === 'L00001');
    assert.deepEqual(l1.hexes, ['#111111', '#33333D', '#222222']);
    const l2 = model.levels.find((l) => l.uid === 'L00002');
    assert.equal(l2.palette, null);
    assert.deepEqual(l2.hexes, ['#AA0000', '#00BB00', '#0000CC', '#DDDD00']);
    assert.equal(l2.misplacedCount, 6);
    assert.equal(l2.chapterTitle, '测试章');
    // P2 防回归：品牌色板路径跟随 game 参数（复制同一小库到 games/zzz 仍能解析 hexes）
    cpSync(join(dir, 'games', 'beads', 'design'), join(dir, 'games', 'zzz', 'design'), { recursive: true });
    const z = loadFaceReviewModel({ root: dir, game: 'zzz' });
    assert.deepEqual(z.levels.find((l) => l.uid === 'L00001').hexes, ['#111111', '#33333D', '#222222']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('异常：非台账类失败报「生成失败」不误报台账（P2 防回归）', (t) => {
  const writes = [];
  t.mock.method(process.stderr, 'write', (s) => { writes.push(String(s)); return true; });
  const r = runFaceReviewCli(['--game=nosuchgame', `--out=${join(tmpdir(), 'face-rev-nope', 'x.html')}`]);
  assert.equal(r.exitCode, 2);
  const err = writes.join('');
  assert.ok(err.includes('生成失败'), 'expect 生成失败 tag: ' + err);
  assert.ok(!err.includes('台账解析失败'), 'must not mislabel as ledger error');
});

test('异常：台账非法 JSON ⇒ exit 2 且不写 HTML；未知参数 ⇒ exit 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'face-rev-bad-'));
  try {
    const ledgerPath = join(dir, 'face-review.json');
    const outPath = join(dir, 'index.html');
    writeFileSync(ledgerPath, '{oops');
    const r = runFaceReviewCli([`--ledger=${ledgerPath}`, `--out=${outPath}`]);
    assert.equal(r.exitCode, 2);
    assert.ok(!existsSync(outPath));
    writeFileSync(ledgerPath, '"just a string"');
    assert.equal(runFaceReviewCli([`--ledger=${ledgerPath}`, `--out=${outPath}`]).exitCode, 2);
    assert.equal(runFaceReviewCli(['--foo']).exitCode, 2);
    assert.ok(!existsSync(outPath));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

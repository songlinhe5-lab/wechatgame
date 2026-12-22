import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    analyzeBeadsSources,
    extractTsSymbolsAndRegions,
    formatBaselineSummaryMarkdown,
    formatCodeMapMarkdown,
} from './analyze-beads-arch.mjs';

const SCRIPT = fileURLToPath(new URL('./analyze-beads-arch.mjs', import.meta.url));
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const REQUIRED_KEYS = [
    'generatedAt', 'headCommit', 'summary', 'files', 'topByTokens', 'topByLines', 'tokenBombs',
    'fanInTop', 'fanOutTop', 'longFunctions', 'cycles', 'layerViolations', 'siblingSliceEdges',
    'generatedPayloadDirectImports', 'tuningBarrelFanIn', 'coChangeClusters', 'codeMapEntries',
];

function fixture(files) {
    const dir = mkdtempSync(join(tmpdir(), 'beads-arch-'));
    for (const [rel, content] of Object.entries(files)) {
        const path = join(dir, rel);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, content);
    }
    mkdirSync(join(dir, 'tests'), { recursive: true });
    return dir;
}

test('extractTsSymbolsAndRegions：顶层导出符号起止行 / >100 行函数 / #region 区间', () => {
    const body = Array.from({ length: 105 }, (_, i) => `    const v${i} = ${i};`).join('\n');
    const source = [
        '// #region core 主逻辑',
        'export interface Foo { a: number }',
        'export type Bar = string;',
        'export const BAZ = { value: 1 };',
        'export function alpha() {',
        body,
        '}',
        'export class MyClass {',
        '    method() { return 1; }',
        '}',
        '// #endregion',
        '',
    ].join('\n');
    const out = extractTsSymbolsAndRegions(source);
    const byName = new Map(out.symbols.map((s) => [s.name, s]));
    assert.deepEqual([...byName.keys()].sort(), ['BAZ', 'Bar', 'Foo', 'MyClass', 'alpha']);
    assert.equal(byName.get('Foo').kind, 'interface');
    assert.equal(byName.get('Bar').kind, 'type');
    assert.equal(byName.get('BAZ').kind, 'const');
    assert.equal(byName.get('alpha').kind, 'function');
    assert.equal(byName.get('MyClass').kind, 'class');
    assert.equal(byName.get('Foo').startLine, 2);
    assert.equal(byName.get('Foo').endLine, 2);
    assert.equal(byName.get('alpha').startLine, 5);
    assert.equal(byName.get('alpha').endLine, 5 + 105 + 1);
    for (const symbol of out.symbols) assert.ok(symbol.endLine >= symbol.startLine);
    const alpha = out.longFunctions.find((f) => f.name === 'alpha');
    assert.ok(alpha);
    assert.ok(alpha.lines > 100);
    assert.equal(out.regions.length, 1);
    assert.equal(out.regions[0].id, 'core');
    assert.equal(out.regions[0].startLine, 1);
    assert.ok(out.regions[0].endLine > 1);

    assert.deepEqual(extractTsSymbolsAndRegions(''), { symbols: [], longFunctions: [], regions: [] });
    const zero = extractTsSymbolsAndRegions('const hidden = 1;\n');
    assert.deepEqual(zero.symbols, []);
    assert.deepEqual(zero.longFunctions, []);
    assert.deepEqual(zero.regions, []);
});

test('analyzeBeadsSources：阳性检出环 / 同级切片互引 / Token 炸弹 / 生成载荷直引 / 分层违例', () => {
    const bomb = `export const BOMB = '${'a'.repeat(40000)}';\n`;
    const ratioBomb = `${Array.from({ length: 205 }, () => `export const R = '${'b'.repeat(330)}';`).join('\n')}\n`;
    const generatedBomb = `${Array.from({ length: 700 }, () => `// ${'c'.repeat(297)}`).join('\n')}\n`;
    const dir = fixture({
        'src/game/beads-game/a.ts': "import { b } from './b.js';\nexport const a = 1;\nexport function useB() { return b; }\n",
        'src/game/beads-game/b.ts': "import { a } from './a.js';\nexport const b = a + 1;\n",
        'src/game/beads-game/types.ts': 'export interface T { x: number }\n',
        'src/game/beads-game/c.ts': "import type { T } from './types.js';\nexport const c: T = { x: 1 };\n",
        'src/game/beads-game.ts': 'export const HOST = 1;\n',
        'src/game/beads-game/host-child.ts': "import { HOST } from '../beads-game.js';\nexport const C = HOST;\n",
        'src/view/x.ts': "import { a } from '../game/beads-game/a.js';\nexport const x = a;\n",
        'src/view/y.ts': "import type { T } from '../game/beads-game/types.js';\nexport const y: T = { x: 2 };\n",
        'src/config/bomb.ts': bomb,
        'src/config/ratio-bomb.ts': ratioBomb,
        'src/config/audioAssets.ts': generatedBomb,
        'src/config/levels-data.ts': 'export const LEVELS_DATA = [];\n',
        'src/config/palettes-data.ts': 'export type P = 1;\n',
        'src/config/levels.ts': "import { audioAssets } from './audioAssets.js';\nimport type { P } from './palettes-data.js';\nexport const L = audioAssets;\nexport type LP = P;\n",
        'src/config/tuning.ts': "export type BeadsTuning = { x: number };\nexport { X } from './tuning/gameplay.js';\n",
        'src/config/tuning/gameplay.ts': 'export const X = 1;\n',
        'src/systems/s.ts': "import { X } from '../config/tuning.js';\nexport const S = X;\n",
        'src/entities/e.ts': "import { X } from '../config/tuning.js';\nexport const E = X;\n",
        'src/view/v.ts': "import type { BeadsTuning } from '../config/tuning.js';\nexport const V: BeadsTuning = { x: 1 };\n",
    });
    const r = analyzeBeadsSources({
        rootDir: dir,
        srcDir: join(dir, 'src'),
        testsDir: join(dir, 'tests'),
        recentCommits: 3,
    });
    for (const key of REQUIRED_KEYS) assert.ok(key in r, `缺少顶层字段 ${key}`);
    assert.equal(r.summary.over5000Tokens, 3);
    assert.ok(!('over500Tokens' in r.summary));

    const cycle = r.cycles.find((c) => c.nodes.includes('game/beads-game/a.ts') && c.nodes.includes('game/beads-game/b.ts'));
    assert.ok(cycle, '应检出 a↔b 运行时循环依赖');
    assert.ok(r.summary.cycleCount >= 1);

    const siblingPairs = r.siblingSliceEdges.map((e) => `${e.from}->${e.to}`);
    assert.ok(siblingPairs.includes('game/beads-game/a.ts->game/beads-game/b.ts'));
    assert.ok(siblingPairs.includes('game/beads-game/b.ts->game/beads-game/a.ts'));
    assert.ok(!siblingPairs.includes('game/beads-game/c.ts->game/beads-game/types.ts'), 'import type 不应计同级互引');

    const bombs = new Map(r.tokenBombs.map((b) => [b.file, b.rules]));
    assert.ok(bombs.get('config/bomb.ts')?.includes('lines<=200&&tok>=8000'));
    assert.ok(bombs.get('config/bomb.ts')?.includes('tok/line>=80'));
    assert.ok(bombs.get('config/ratio-bomb.ts')?.includes('tok/line>=80'));
    assert.ok(!bombs.get('config/ratio-bomb.ts')?.includes('lines<=200&&tok>=8000'));
    assert.deepEqual(bombs.get('config/audioAssets.ts'), ['generated&&tok>=50000']);
    assert.ok(!bombs.has('config/levels-data.ts'));

    const gen = r.generatedPayloadDirectImports.filter((e) => e.file === 'config/levels.ts');
    assert.ok(gen.some((e) => e.target === 'config/audioAssets.ts' && e.typeOnly === false));
    assert.ok(gen.some((e) => e.target === 'config/palettes-data.ts' && e.typeOnly === true));

    const rules = r.layerViolations.map((v) => `${v.rule}:${v.file}->${v.target}`);
    assert.ok(rules.includes('L6-direction:view/x.ts->game/beads-game/a.ts'));
    assert.ok(!rules.some((x) => x.includes('view/y.ts->')), 'view 仅 type 依赖 game 应放行');
    assert.ok(rules.includes('R-1-child-to-host:game/beads-game/host-child.ts->game/beads-game.ts'));

    assert.equal(r.tuningBarrelFanIn.count, 3);
    assert.equal(r.tuningBarrelFanIn.runtimeCount, 2);
    assert.ok(r.tuningBarrelFanIn.subfiles.some((s) => s.file === 'config/tuning/gameplay.ts'));

    const mapMd = formatCodeMapMarkdown(r);
    assert.match(mapMd, /beads code-map/);
    assert.match(mapMd, /game\/beads-game\/a\.ts/);
    assert.match(mapMd, /estimateTokens=\d+/);
    const summaryMd = formatBaselineSummaryMarkdown(r);
    assert.match(summaryMd, /Phase 0 分析摘要/);
});

test('analyzeBeadsSources：空目录与 0 符号 .ts 不抛错', () => {
    const zeroDir = fixture({ 'src/zero.ts': 'const only = 1;\n' });
    const zero = analyzeBeadsSources({ rootDir: zeroDir, srcDir: join(zeroDir, 'src'), testsDir: join(zeroDir, 'tests') });
    assert.equal(zero.files.length, 1);
    assert.equal(zero.files[0].exportCount, 0);
    assert.deepEqual(zero.cycles, []);
    assert.deepEqual(zero.tokenBombs, []);
    assert.equal(zero.coChangeClusters.commits.length, 0);
    assert.equal(zero.summary.over5000Tokens, 0);

    const emptyDir = fixture({});
    mkdirSync(join(emptyDir, 'src'), { recursive: true });
    const empty = analyzeBeadsSources({ rootDir: emptyDir, srcDir: join(emptyDir, 'src'), testsDir: join(emptyDir, 'tests') });
    assert.deepEqual(empty.files, []);
    assert.deepEqual(empty.topByTokens, []);
    assert.deepEqual(empty.codeMapEntries, []);
    assert.equal(empty.summary.totalLines, 0);
    assert.match(formatCodeMapMarkdown(empty), /files=0 sourceLines=0 outputLines=\d+ estimateTokens=\d+/);
});

test('CLI：--commits=0 / 非法值 / 不存在 --src-dir 非零退出；--json 合法且字段齐备', () => {
    const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd: REPO,
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
    });
    const zero = run(['--commits=0']);
    assert.notEqual(zero.status, 0);
    assert.match(zero.stderr, /--commits/);
    const bad = run(['--commits=NaN']);
    assert.notEqual(bad.status, 0);
    const missingDir = join(tmpdir(), `beads-missing-${process.pid}-${Date.now()}`);
    const missing = run([`--src-dir=${missingDir}`]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /src-dir/);

    const dir = fixture({
        'src/game/demo.ts': 'export const DEMO = 1;\nexport function run() { return DEMO; }\n',
    });
    const ok = run(['--json', '--commits=1', `--src-dir=${join(dir, 'src')}`]);
    assert.equal(ok.status, 0, ok.stderr);
    const parsed = JSON.parse(ok.stdout);
    for (const key of REQUIRED_KEYS) assert.ok(key in parsed, `CLI JSON 缺少 ${key}`);
    assert.equal(parsed.summary.fileCount, 1);
    assert.equal(parsed.files[0].file, 'game/demo.ts');
});

test('CLI：--code-map --out=<file> 落盘且 stdout 为空；--out= 空值非零退出且不产生文件', () => {
    const run = (args, cwd = REPO) => spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd,
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
    });
    const dir = fixture({
        'src/game/demo.ts': 'export const DEMO = 1;\nexport function run() { return DEMO; }\n',
    });
    const outRoot = mkdtempSync(join(tmpdir(), 'beads-arch-out-'));
    try {
        const outFile = join(outRoot, 'nested', 'code-map.local.md');
        const ok = run(['--code-map', `--out=${outFile}`, `--src-dir=${join(dir, 'src')}`]);
        assert.equal(ok.status, 0, ok.stderr);
        assert.equal(ok.stdout, '');
        const written = readFileSync(outFile, 'utf8');
        assert.ok(written.length > 0);
        assert.match(written, /game\/demo\.ts/);
        assert.match(written, /estimateTokens=\d+/);
        const summaryLines = ok.stderr.trim().split('\n').filter(Boolean);
        assert.equal(summaryLines.length, 1);
        assert.ok(summaryLines[0].includes(outFile));
        assert.match(summaryLines[0], /\d+ 行/);
        assert.match(summaryLines[0], /~\d+ tok/);

        const emptyCwd = join(outRoot, 'empty-cwd');
        mkdirSync(emptyCwd, { recursive: true });
        const bad = run(['--code-map', '--out=', `--src-dir=${join(dir, 'src')}`], emptyCwd);
        assert.notEqual(bad.status, 0);
        assert.match(bad.stderr, /--out/);
        assert.deepEqual(readdirSync(emptyCwd), []);

        const blank = run(['--code-map', '--out=   ', `--src-dir=${join(dir, 'src')}`], emptyCwd);
        assert.notEqual(blank.status, 0);
        assert.match(blank.stderr, /--out/);
        assert.deepEqual(readdirSync(emptyCwd), []);
    } finally {
        rmSync(outRoot, { recursive: true, force: true });
    }
});

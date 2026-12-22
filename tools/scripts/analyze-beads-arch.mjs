#!/usr/bin/env node
/**
 * analyze-beads-arch.mjs — WXG-T-1368 Phase 0 只读全仓分析与 `code-map` 原型。
 *
 * 口径：默认纯读盘，不写任何文件（除调用方重定向 stdout）；传 `--out=<path>` 时
 * 将输出落盘到该路径（自动建父目录），stdout 保持为空、stderr 打 1 行摘要。估算 token 统一走
 * `tools/scripts/lib/context-tokens.mjs::estimateTokens`；`execFileSync` 显式
 * `maxBuffer: 16 * 1024 * 1024`（K-218）。不提供 `--selftest`（避 K-181 / K-189，
 * 单测独立走 `tools/scripts/analyze-beads-arch.test.mjs`）。
 *
 * 用法：
 *   node tools/scripts/analyze-beads-arch.mjs [--json] [--code-map]
 *        [--commits=<N>] [--src-dir=<path>] [--out=<path>]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { estimateTokens } from './lib/context-tokens.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const MAX_BUFFER = 16 * 1024 * 1024;
const TOP_N = 25;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

/** 计数口径与 `wc -l` 对齐：文件末尾换行不算额外一行。 */
export function countLines(text) {
    if (!text) return 0;
    const parts = text.split('\n');
    return text.endsWith('\n') ? parts.length - 1 : parts.length;
}

function walkTs(dir, relBase = dir) {
    const out = [];
    let entries;
    try {
        entries = readdirSync(dir, { withFileTypes: true });
    } catch {
        return out;
    }
    for (const entry of entries) {
        if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkTs(full, relBase));
        else if (entry.isFile() && entry.name.endsWith('.ts')) {
            out.push(relative(relBase, full).split(sep).join('/'));
        }
    }
    return out.sort();
}

function lineAt(sf, pos) {
    return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

function hasExport(stmt) {
    return Boolean(stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

/**
 * 基于 TypeScript Compiler API 提取顶层导出符号起止行号、>100 行函数与 `// #region` 区间。
 * 导出符号类型：class / function / interface / type / const。
 */
export function extractTsSymbolsAndRegions(sourceText) {
    const source = String(sourceText ?? '');
    const sf = ts.createSourceFile('probe.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const symbols = [];
    const longFunctions = [];

    const pushSymbol = (name, kind, start, end) => {
        symbols.push({ name, kind, startLine: start, endLine: end });
    };
    const considerFunction = (name, kind, node) => {
        if (!node?.body) return;
        const startLine = lineAt(sf, node.getStart(sf));
        const endLine = lineAt(sf, node.getEnd());
        const lines = endLine - startLine + 1;
        if (lines > 100) longFunctions.push({ name, kind, startLine, endLine, lines });
    };

    for (const stmt of sf.statements) {
        if (ts.isInterfaceDeclaration(stmt) && hasExport(stmt)) {
            pushSymbol(stmt.name.text, 'interface', lineAt(sf, stmt.getStart(sf)), lineAt(sf, stmt.getEnd()));
        } else if (ts.isTypeAliasDeclaration(stmt) && hasExport(stmt)) {
            pushSymbol(stmt.name.text, 'type', lineAt(sf, stmt.getStart(sf)), lineAt(sf, stmt.getEnd()));
        } else if (ts.isFunctionDeclaration(stmt)) {
            if (hasExport(stmt)) {
                const name = stmt.name?.text ?? 'default';
                pushSymbol(name, 'function', lineAt(sf, stmt.getStart(sf)), lineAt(sf, stmt.getEnd()));
            }
            considerFunction(stmt.name?.text ?? 'default', 'function', stmt);
        } else if (ts.isClassDeclaration(stmt)) {
            const className = stmt.name?.text ?? 'default';
            if (hasExport(stmt)) {
                pushSymbol(className, 'class', lineAt(sf, stmt.getStart(sf)), lineAt(sf, stmt.getEnd()));
            }
            for (const member of stmt.members) {
                if (ts.isConstructorDeclaration(member)) considerFunction(`${className}.constructor`, 'constructor', member);
                else if (ts.isMethodDeclaration(member) && member.name) {
                    considerFunction(`${className}.${member.name.getText(sf)}`, 'method', member);
                } else if (ts.isGetAccessorDeclaration(member) && member.name) {
                    considerFunction(`${className}.${member.name.getText(sf)}`, 'get', member);
                } else if (ts.isSetAccessorDeclaration(member) && member.name) {
                    considerFunction(`${className}.${member.name.getText(sf)}`, 'set', member);
                }
            }
        } else if (ts.isVariableStatement(stmt)) {
            for (const decl of stmt.declarationList.declarations) {
                const name = decl.name.getText(sf);
                if (hasExport(stmt)) {
                    pushSymbol(name, 'const', lineAt(sf, decl.getStart(sf)), lineAt(sf, decl.getEnd()));
                }
                if (decl.initializer && (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
                    considerFunction(name, 'constFn', decl.initializer);
                }
            }
        }
    }

    const lines = source.split('\n');
    const regions = [];
    const stack = [];
    for (let i = 0; i < lines.length; i++) {
        const region = /^\s*\/\/\s*#region\b(.*)$/.exec(lines[i]);
        if (region) {
            const label = region[1].trim();
            stack.push({ label, startLine: i + 1 });
            continue;
        }
        if (/^\s*\/\/\s*#endregion\b/.test(lines[i]) && stack.length > 0) {
            const open = stack.pop();
            const id = open.label.split(/\s+/)[0] ?? '';
            regions.push({ id, label: open.label, startLine: open.startLine, endLine: i + 1 });
        }
    }
    for (const open of stack) {
        regions.push({ id: open.label.split(/\s+/)[0] ?? '', label: open.label, startLine: open.startLine, endLine: lines.length });
    }
    regions.sort((a, b) => a.startLine - b.startLine);
    return { symbols, longFunctions, regions };
}

/** 提取静态 import/export-from 边（含 type-only 标记）。 */
function extractImports(rel, source) {
    const sf = ts.createSourceFile(rel, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const out = [];
    const record = (specifier, line, typeOnly) => {
        if (!specifier.startsWith('.')) {
            out.push({ specifier, target: specifier, line, typeOnly, external: true });
            return;
        }
        const base = posix.normalize(posix.join(posix.dirname(rel), specifier));
        const target = /\.js$/.test(base) ? base.replace(/\.js$/, '.ts') : base.endsWith('.ts') ? base : `${base}.ts`;
        out.push({ specifier, target, line, typeOnly, external: false });
    };
    for (const stmt of sf.statements) {
        if (ts.isImportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
            const clause = stmt.importClause;
            let typeOnly = false;
            if (clause) {
                if (clause.isTypeOnly) typeOnly = true;
                else if (clause.name) typeOnly = false;
                else if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) typeOnly = false;
                else if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
                    typeOnly = clause.namedBindings.elements.length > 0
                        && clause.namedBindings.elements.every((e) => e.isTypeOnly);
                }
            }
            record(stmt.moduleSpecifier.text, lineAt(sf, stmt.getStart(sf)), typeOnly);
        } else if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
            let typeOnly = stmt.isTypeOnly;
            if (!typeOnly && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
                typeOnly = stmt.exportClause.elements.length > 0
                    && stmt.exportClause.elements.every((e) => e.isTypeOnly);
            }
            record(stmt.moduleSpecifier.text, lineAt(sf, stmt.getStart(sf)), typeOnly);
        }
    }
    return out;
}

function layerOf(rel) {
    const idx = rel.indexOf('/');
    return idx < 0 ? '(root)' : rel.slice(0, idx);
}

function findCycles(files, edges) {
    const known = new Set(files.map((f) => f.file));
    const graph = new Map();
    for (const f of files) graph.set(f.file, []);
    for (const e of edges) {
        if (!e.typeOnly && !e.external && known.has(e.target)) graph.get(e.from).push(e);
    }
    const state = new Map();
    const stack = [];
    const seen = new Set();
    const cycles = [];
    const visit = (file) => {
        state.set(file, 1);
        stack.push(file);
        for (const edge of graph.get(file) ?? []) {
            if (!state.has(edge.target)) visit(edge.target);
            else if (state.get(edge.target) === 1) {
                const nodes = stack.slice(stack.indexOf(edge.target));
                const key = [...nodes].sort().join('|');
                if (!seen.has(key)) {
                    seen.add(key);
                    cycles.push({ nodes, length: nodes.length });
                }
            }
        }
        stack.pop();
        state.set(file, 2);
    };
    for (const f of known) if (!state.has(f)) visit(f);
    return cycles;
}

function computeLayerViolations(edges) {
    const out = [];
    for (const e of edges) {
        if (e.external) continue;
        const srcLayer = layerOf(e.from);
        const dstLayer = layerOf(e.target);
        const base = { file: e.from, line: e.line, target: e.target, typeOnly: e.typeOnly };
        if (['config', 'entities', 'systems'].includes(srcLayer)
            && ['game', 'view', 'ui', 'replay', 'bot', 'features', 'diagnostics'].includes(dstLayer)) {
            out.push({ ...base, rule: 'R-1-backward', message: `${srcLayer} 反向依赖 ${dstLayer}` });
        } else if (!e.typeOnly && srcLayer === 'game' && dstLayer === 'view') {
            out.push({ ...base, rule: 'L6-direction', message: 'game 运行时依赖 view（仅允许 import type）' });
        } else if (!e.typeOnly && srcLayer === 'view' && dstLayer === 'game') {
            out.push({ ...base, rule: 'L6-direction', message: 'view 运行时依赖 game（仅允许 import type）' });
        } else if (e.from.startsWith('game/save') && dstLayer === 'view') {
            out.push({ ...base, rule: 'L6-save', message: '存档层依赖 view' });
        }
        // 子切片子目录 → 父级宿主主文件（如 game/beads-game/x.ts → game/beads-game.ts）。
        if (!e.typeOnly && e.from.includes('/') && e.from.split('/').length >= 3) {
            const host = `${posix.dirname(e.from)}.ts`;
            if (e.target === host) {
                out.push({ ...base, rule: 'R-1-child-to-host', message: `子切片运行时依赖宿主 ${host}` });
            }
        }
        if (
            !e.typeOnly
            && e.from.startsWith('features/')
            && e.from !== 'features/index.ts'
            && e.from !== 'features/types.ts'
            && e.target.startsWith('features/')
            && e.target !== 'features/types.ts'
        ) {
            out.push({ ...base, rule: 'L6-feature-isolation', message: 'features 同级横向互引（仅允许 ./types.js）' });
        }
    }
    return out;
}

function gitOutput(args, cwd) {
    try {
        return execFileSync('git', args, {
            cwd,
            encoding: 'utf8',
            maxBuffer: MAX_BUFFER,
            stdio: ['ignore', 'pipe', 'ignore'],
        });
    } catch {
        return null;
    }
}

function auditCoChanges(rootDir, srcPrefix, fileStats, recentCommits) {
    const empty = { recentCommits, commits: [], pairs: [], fileFrequency: [] };
    const raw = gitOutput(
        [
            'log',
            `-n${recentCommits}`,
            '--no-merges',
            '--date=short',
            '--format=__C__%H%x1f%ad%x1f%s',
            '--numstat',
            '--',
            srcPrefix,
        ],
        rootDir,
    );
    if (!raw) return empty;
    const commits = [];
    let current = null;
    const pairCount = new Map();
    const freq = new Map();
    const prefix = `${srcPrefix.replace(/\\/g, '/')}/`;
    const fallbackCache = new Map();
    const statsFor = (sha, gitPath) => {
        const rel = gitPath.startsWith(prefix) ? gitPath.slice(prefix.length) : gitPath;
        if (fileStats.has(rel)) return fileStats.get(rel);
        if (!rel.endsWith('.ts')) return null;
        const key = `${sha}:${gitPath}`;
        if (!fallbackCache.has(key)) {
            const text = gitOutput(['show', key], rootDir);
            fallbackCache.set(key, text === null
                ? { lines: 0, estTokens: 0 }
                : { lines: countLines(text), estTokens: estimateTokens(text) });
        }
        return fallbackCache.get(key);
    };
    for (const line of raw.split('\n')) {
        if (line.startsWith('__C__')) {
            const [sha, date, subject] = line.slice(5).split('\x1f');
            current = { sha, date, subject, files: [], fileCount: 0, totalLines: 0, totalTokens: 0, top3: [], top3Share: 0 };
            commits.push(current);
            continue;
        }
        if (!current || !line.trim()) continue;
        const parts = line.split('\t');
        const gitPath = parts.slice(2).join('\t').trim();
        if (!gitPath.startsWith(prefix) || !gitPath.endsWith('.ts')) continue;
        const rel = gitPath.slice(prefix.length);
        if (current.files.includes(rel)) continue;
        current.files.push(rel);
    }
    for (const c of commits) {
        const rows = [];
        for (const rel of c.files) {
            const st = fileStats.get(rel) ?? statsFor(c.sha, prefix + rel) ?? { lines: 0, estTokens: 0 };
            rows.push({ file: rel, lines: st.lines, estTokens: st.estTokens });
            freq.set(rel, (freq.get(rel) ?? 0) + 1);
        }
        rows.sort((a, b) => b.estTokens - a.estTokens);
        c.fileCount = rows.length;
        c.totalLines = rows.reduce((sum, r) => sum + r.lines, 0);
        c.totalTokens = rows.reduce((sum, r) => sum + r.estTokens, 0);
        c.top3 = rows.slice(0, 3);
        c.top3Share = c.totalTokens > 0
            ? Number((((c.top3.reduce((s, r) => s + r.estTokens, 0)) / c.totalTokens) * 100).toFixed(1))
            : 0;
        for (let i = 0; i < c.files.length; i++) {
            for (let j = i + 1; j < c.files.length; j++) {
                const [a, b] = [c.files[i], c.files[j]].sort();
                const key = `${a}\u0000${b}`;
                pairCount.set(key, (pairCount.get(key) ?? 0) + 1);
            }
        }
    }
    const pairs = [...pairCount.entries()]
        .map(([key, count]) => {
            const [a, b] = key.split('\u0000');
            return { a, b, count };
        })
        .sort((x, y) => y.count - x.count || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
    const fileFrequency = [...freq.entries()]
        .map(([file, count]) => ({ file, count }))
        .sort((x, y) => y.count - x.count || x.file.localeCompare(y.file));
    return { recentCommits, commits, pairs, fileFrequency };
}

const pct = (part, total) => (total > 0 ? Number(((part / total) * 100).toFixed(1)) : 0);

/**
 * 主分析入口（纯只读）。返回固定契约字段（见 spec §3.1）。
 */
export function analyzeBeadsSources(options = {}) {
    const rootDir = options.rootDir ? resolve(options.rootDir) : ROOT;
    const srcDir = options.srcDir
        ? (isAbsolute(options.srcDir) ? options.srcDir : resolve(rootDir, options.srcDir))
        : join(rootDir, 'games/beads/src');
    const testsDir = options.testsDir
        ? (isAbsolute(options.testsDir) ? options.testsDir : resolve(rootDir, options.testsDir))
        : join(rootDir, 'games/beads/tests');
    const recentCommits = Number.isInteger(options.recentCommits) && options.recentCommits > 0
        ? options.recentCommits
        : 10;
    if (!existsSync(srcDir) || !statSync(srcDir).isDirectory()) {
        throw new Error(`srcDir 不存在或不是目录：${srcDir}`);
    }
    const headCommit = gitOutput(['rev-parse', 'HEAD'], rootDir)?.trim() || 'unknown';

    const relFiles = walkTs(srcDir);
    const files = [];
    const edges = [];
    const allSymbols = new Map();
    const regionsByFile = new Map();
    const longFunctions = [];
    const tokenBombs = [];
    const generatedPayloadDirectImports = [];
    const siblingSliceEdges = [];
    const generatedNames = new Set(['levels-data.ts', 'audioAssets.ts', 'palettes-data.ts']);
    const isGeneratedPayload = (name) => generatedNames.has(name) || /\.generated\.ts$/.test(name);

    for (const rel of relFiles) {
        const raw = readFileSync(join(srcDir, rel), 'utf8');
        const lines = countLines(raw);
        const estTokens = estimateTokens(raw);
        const extracted = extractTsSymbolsAndRegions(raw);
        allSymbols.set(rel, extracted.symbols);
        regionsByFile.set(rel, extracted.regions);
        for (const fn of extracted.longFunctions) longFunctions.push({ file: rel, ...fn });
        const fileEdges = extractImports(rel, raw);
        for (const e of fileEdges) edges.push({ from: rel, ...e });

        const tokensPerLine = estTokens / Math.max(lines, 1);
        const rules = [];
        if (lines <= 200 && estTokens >= 8000) rules.push('lines<=200&&tok>=8000');
        if (tokensPerLine >= 80) rules.push('tok/line>=80');
        if (isGeneratedPayload(posix.basename(rel)) && estTokens >= 50000) rules.push('generated&&tok>=50000');
        if (rules.length > 0) {
            tokenBombs.push({ file: rel, lines, estTokens, tokensPerLine: Number(tokensPerLine.toFixed(1)), rules });
        }
        files.push({
            file: rel, lines, estTokens, exportCount: extracted.symbols.length,
            tokensPerLine: Number(tokensPerLine.toFixed(1)),
            fanIn: 0, fanInRuntime: 0, fanOut: 0,
        });
    }

    const fileMap = new Map(files.map((f) => [f.file, f]));
    const fileStats = new Map(files.map((f) => [f.file, { lines: f.lines, estTokens: f.estTokens }]));
    const dirCounts = new Map();
    for (const f of files) {
        const d = posix.dirname(f.file);
        if (d !== '.') dirCounts.set(d, (dirCounts.get(d) ?? 0) + 1);
    }
    const importerSets = new Map();
    for (const e of edges) {
        if (e.external) continue;
        const src = fileMap.get(e.from);
        const dst = fileMap.get(e.target);
        if (src) src.fanOut += 1;
        if (dst) {
            dst.fanIn += 1;
            if (!e.typeOnly) dst.fanInRuntime += 1;
        }
        const isSliceDir = (dir) => dir.includes('/') || dir === 'features';
        const dirOfFrom = posix.dirname(e.from);
        const dirOfTarget = posix.dirname(e.target);
        if (!e.typeOnly && isSliceDir(dirOfFrom) && dirCounts.get(dirOfFrom) > 1 && dirOfFrom === dirOfTarget) {
            const dir = posix.dirname(e.from);
            const allowedFeatures = dir === 'features'
                && (e.from === 'features/index.ts' || e.from === 'features/types.ts' || e.target === 'features/types.ts');
            if (!allowedFeatures) siblingSliceEdges.push({ dir, from: e.from, to: e.target, line: e.line });
        }
        const base = posix.basename(e.target);
        if (isGeneratedPayload(base)) {
            generatedPayloadDirectImports.push({
                file: e.from, line: e.line, target: e.target, specifier: e.specifier, typeOnly: e.typeOnly,
            });
        }
        if (e.target === 'config/tuning.ts' && e.from !== 'config/tuning.ts') {
            if (!importerSets.has(e.from)) importerSets.set(e.from, []);
            importerSets.get(e.from).push({ line: e.line, typeOnly: e.typeOnly });
        }
    }

    const cycles = findCycles(files, edges);
    const layerViolations = computeLayerViolations(edges);

    const tuningSubfiles = files
        .filter((f) => f.file.startsWith('config/tuning/'))
        .map((f) => ({ file: f.file, lines: f.lines, estTokens: f.estTokens }));
    const tuningImporters = [...importerSets.entries()]
        .map(([file, uses]) => ({
            file,
            lines: uses.map((u) => u.line),
            typeOnly: uses.every((u) => u.typeOnly),
        }))
        .sort((a, b) => a.file.localeCompare(b.file));
    const tuningBarrelFanIn = {
        count: tuningImporters.length,
        runtimeCount: tuningImporters.filter((i) => !i.typeOnly).length,
        importers: tuningImporters,
        subfiles: tuningSubfiles,
    };

    const sortedByTokens = [...files].sort((a, b) => b.estTokens - a.estTokens || a.file.localeCompare(b.file));
    const sortedByLines = [...files].sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));
    const topByTokens = sortedByTokens.slice(0, TOP_N).map((f) => ({ file: f.file, lines: f.lines, estTokens: f.estTokens }));
    const topByLines = sortedByLines.slice(0, TOP_N).map((f) => ({ file: f.file, lines: f.lines, estTokens: f.estTokens }));
    const fanInTop = [...files]
        .sort((a, b) => b.fanIn - a.fanIn || b.fanInRuntime - a.fanInRuntime || a.file.localeCompare(b.file))
        .slice(0, TOP_N)
        .map((f) => ({ file: f.file, fanIn: f.fanIn, fanInRuntime: f.fanInRuntime, estTokens: f.estTokens }));
    const fanOutTop = [...files]
        .sort((a, b) => b.fanOut - a.fanOut || a.file.localeCompare(b.file))
        .slice(0, TOP_N)
        .map((f) => ({ file: f.file, fanOut: f.fanOut, estTokens: f.estTokens }));
    longFunctions.sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file) || a.startLine - b.startLine);
    tokenBombs.sort((a, b) => b.estTokens - a.estTokens || a.file.localeCompare(b.file));
    const codeMapEntries = [...files]
        .sort((a, b) => a.file.localeCompare(b.file))
        .map((f) => ({
            file: f.file,
            lines: f.lines,
            estTokens: f.estTokens,
            symbols: allSymbols.get(f.file) ?? [],
            regions: regionsByFile.get(f.file) ?? [],
        }));

    const totalLines = files.reduce((s, f) => s + f.lines, 0);
    const totalTokens = files.reduce((s, f) => s + f.estTokens, 0);
    const summaryOf = (min) => {
        const set = files.filter((f) => f.lines > min);
        const tok = set.reduce((s, f) => s + f.estTokens, 0);
        const lines = set.reduce((s, f) => s + f.lines, 0);
        return {
            count: set.length,
            fileShare: pct(set.length, files.length),
            tokenShare: pct(tok, totalTokens),
            lineShare: pct(lines, totalLines),
        };
    };

    let testsSummary = { fileCount: 0, totalLines: 0, totalTokens: 0, over1000Lines: [] };
    if (existsSync(testsDir) && statSync(testsDir).isDirectory()) {
        const testFiles = walkTs(testsDir);
        const over1000 = [];
        let tLines = 0;
        let tTokens = 0;
        for (const rel of testFiles) {
            const raw = readFileSync(join(testsDir, rel), 'utf8');
            const lines = countLines(raw);
            const estTokens = estimateTokens(raw);
            tLines += lines;
            tTokens += estTokens;
            if (lines > 1000) over1000.push({ file: rel, lines, estTokens });
        }
        over1000.sort((a, b) => b.lines - a.lines);
        testsSummary = { fileCount: testFiles.length, totalLines: tLines, totalTokens: tTokens, over1000Lines: over1000 };
    }

    const coChangeClusters = auditCoChanges(rootDir, 'games/beads/src', fileStats, recentCommits);

    return {
        generatedAt: new Date().toISOString(),
        headCommit,
        summary: {
            fileCount: files.length,
            totalLines,
            totalTokens,
            avgLines: files.length ? Number((totalLines / files.length).toFixed(1)) : 0,
            avgTokens: files.length ? Math.round(totalTokens / files.length) : 0,
            over500Lines: summaryOf(500),
            over1000Lines: summaryOf(1000),
            over5000Tokens: files.filter((f) => f.estTokens > 5000).length,
            longFunctionCount: longFunctions.length,
            cycleCount: cycles.length,
            layerViolationCount: layerViolations.length,
            siblingEdgeCount: siblingSliceEdges.length,
            generatedDirectImportCount: generatedPayloadDirectImports.length,
            tuningBarrelFanInCount: tuningBarrelFanIn.count,
            tokenBombCount: tokenBombs.length,
            tests: testsSummary,
        },
        files,
        topByTokens,
        topByLines,
        tokenBombs,
        fanInTop,
        fanOutTop,
        longFunctions,
        cycles,
        layerViolations,
        siblingSliceEdges,
        generatedPayloadDirectImports,
        tuningBarrelFanIn,
        coChangeClusters,
        codeMapEntries,
    };
}

/** 轻量 `code-map` Markdown 预览（按文件组织；末尾给出总行数与估算 token）。 */
export function formatCodeMapMarkdown(report) {
    const entries = report?.codeMapEntries ?? [];
    const out = [];
    out.push('# beads code-map（Phase 0 只读原型 · 自动生成勿手改）');
    out.push(`> HEAD \`${report?.headCommit ?? 'unknown'}\` · 文件 ${entries.length} · 源码总行 ${report?.summary?.totalLines ?? 0} · 源码估算 ${report?.summary?.totalTokens ?? 0} tok`);
    out.push('');
    for (const entry of entries) {
        out.push(`## ${entry.file} · ${entry.lines} 行 · ~${entry.estTokens} tok`);
        if (entry.symbols.length === 0) out.push('- 导出符号：（无）');
        else {
            out.push('- 导出符号：');
            for (const s of entry.symbols) out.push(`  - L${s.startLine}-L${s.endLine} \`${s.kind}\` \`${s.name}\``);
        }
        if (entry.regions.length === 0) out.push('- #region 锚点：（无）');
        else {
            out.push('- #region 锚点：');
            for (const r of entry.regions) out.push(`  - L${r.startLine}-L${r.endLine} \`${r.id}\`${r.label !== r.id ? ` ${r.label}` : ''}`);
        }
        out.push('');
    }
    const body = out.join('\n');
    const estTokens = estimateTokens(body);
    const outputLines = body.split('\n').length + 1;
    const footer = `<!-- code-map meta files=${entries.length} sourceLines=${report?.summary?.totalLines ?? 0} outputLines=${outputLines} estimateTokens=${estTokens} -->`;
    return `${body}${footer}\n`;
}

/** 摘要统计 Markdown（默认 CLI 输出）。 */
export function formatBaselineSummaryMarkdown(report) {
    const s = report.summary;
    const out = [];
    out.push('# beads 架构 Phase 0 分析摘要');
    out.push('');
    out.push(`- HEAD：\`${report.headCommit}\``);
    out.push(`- 源码：${s.fileCount} 文件 / ${s.totalLines} 行 / ${s.totalTokens} tok（均 ${s.avgLines} 行 / ${s.avgTokens} tok）`);
    out.push(`- >500 行：${s.over500Lines.count} 件（${s.over500Lines.fileShare}% 文件 / ${s.over500Lines.tokenShare}% tok）；>1000 行：${s.over1000Lines.count} 件（${s.over1000Lines.fileShare}% 文件 / ${s.over1000Lines.tokenShare}% tok）`);
    out.push(`- 测试：${s.tests.fileCount} 文件 / ${s.tests.totalLines} 行 / ${s.tests.totalTokens} tok；>1000 行 ${s.tests.over1000Lines.length} 件`);
    out.push(`- 超长函数(>100 行) ${s.longFunctionCount} · 环 ${s.cycleCount} · 分层违例 ${s.layerViolationCount} · 同级切片互引 ${s.siblingEdgeCount}`);
    out.push(`- 生成载荷直引 ${s.generatedDirectImportCount} · tuning barrel 扇入 ${s.tuningBarrelFanInCount} · Token 炸弹 ${s.tokenBombCount}`);
    out.push('');
    out.push('## Top 10 by tokens');
    out.push('| 文件 | 行数 | estTokens |');
    out.push('|---|---:|---:|');
    for (const f of (report.topByTokens ?? []).slice(0, 10)) out.push(`| ${f.file} | ${f.lines} | ${f.estTokens} |`);
    out.push('');
    out.push('## Token Bombs');
    if ((report.tokenBombs ?? []).length === 0) out.push('（无）');
    for (const b of report.tokenBombs ?? []) {
        out.push(`- ${b.file}：${b.lines} 行 / ${b.estTokens} tok（${b.rules.join(', ')}）`);
    }
    out.push('');
    out.push('## 近提交工作集');
    for (const c of report.coChangeClusters?.commits ?? []) {
        out.push(`- ${c.sha.slice(0, 8)} ${c.date}：${c.fileCount} 文件 / ${c.totalLines} 行 / ${c.totalTokens} tok（Top3 ${c.top3Share}%）`);
    }
    if ((report.coChangeClusters?.commits ?? []).length === 0) out.push('（无 git 提交或不在仓库内）');
    return `${out.join('\n')}\n`;
}

function parseCli(args) {
    const out = { json: false, codeMap: false, commits: 10, srcDir: null, out: null };
    for (const arg of args) {
        if (arg === '--json') out.json = true;
        else if (arg === '--code-map') out.codeMap = true;
        else if (arg.startsWith('--commits=')) {
            const raw = arg.slice('--commits='.length);
            const n = Number(raw);
            if (!/^\d+$/.test(raw) || !Number.isInteger(n) || n <= 0) {
                throw new Error(`--commits 需要正整数，收到：${raw}`);
            }
            out.commits = n;
        } else if (arg.startsWith('--src-dir=')) {
            const value = arg.slice('--src-dir='.length);
            if (!value) throw new Error('--src-dir 不能为空');
            out.srcDir = resolve(process.cwd(), value);
        } else if (arg.startsWith('--out=')) {
            const value = arg.slice('--out='.length);
            if (value.trim().length === 0) {
                throw new Error('--out 需要非空路径，用法：--out=<path>');
            }
            out.out = value;
        }
    }
    return out;
}

export function main(argv = process.argv.slice(2)) {
    try {
        const opts = parseCli(argv);
        const srcDir = opts.srcDir ?? join(ROOT, 'games/beads/src');
        if (!existsSync(srcDir) || !statSync(srcDir).isDirectory()) {
            console.error(`⛔ --src-dir 不存在或不是目录：${srcDir}`);
            return 1;
        }
        const report = analyzeBeadsSources({ rootDir: ROOT, srcDir, recentCommits: opts.commits });
        let output;
        if (opts.json) {
            output = `${JSON.stringify(report, null, 2)}\n`;
        } else if (opts.codeMap) {
            output = formatCodeMapMarkdown(report);
        } else {
            output = formatBaselineSummaryMarkdown(report);
        }
        if (opts.out) {
            const abs = resolve(process.cwd(), opts.out);
            mkdirSync(dirname(abs), { recursive: true });
            writeFileSync(abs, output, 'utf8');
            console.error(`✅ 已写入 ${abs}（${countLines(output)} 行 / ~${estimateTokens(output)} tok）`);
        } else {
            process.stdout.write(output);
        }
        return 0;
    } catch (err) {
        console.error(`⛔ ${err?.message ?? err}`);
        return 1;
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.stdout.on('error', (err) => {
        if (err && err.code === 'EPIPE') process.exit(0);
        throw err;
    });
    process.exitCode = main(process.argv.slice(2));
}

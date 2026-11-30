#!/usr/bin/env node
/**
 * check-core-contracts.mjs — L0 Core Contract Freeze & Purity Gate (ADR-0040).
 *
 * Guarantees two invariants on `packages/framework/src/contracts/**`:
 *   1. Pure Contract Discipline: interfaces, types, and primitive/frozen constants only
 *      (zero classes, functions, `new`, host globals, or non-L0 imports).
 *   2. Post-Generation Immutability: exact file set, normalized SHA-256 hashes, and
 *      exported symbol lists must match `packages/framework/contracts.lock.json`.
 *      Modifying locked contracts requires an explicit ADR approval flag:
 *        node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-XXXX
 *
 * Usage:
 *   node tools/scripts/check-core-contracts.mjs
 *   node tools/scripts/check-core-contracts.mjs --selftest
 *   node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-0040
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CONTRACTS_DIR = join(ROOT, 'packages/framework/src/contracts');
const LOCK_PATH = join(ROOT, 'packages/framework/contracts.lock.json');
const ADR_DIR = join(ROOT, 'docs/architecture/adr');

const args = process.argv.slice(2);
const AS_SELFTEST = args.includes('--selftest');
const DO_FREEZE = args.includes('--freeze');
const rfcArg = args.find((a) => a.startsWith('--approve-rfc='))?.slice('--approve-rfc='.length) ?? '';

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function normalizeSource(source) {
  return source.replace(/\r\n/g, '\n');
}

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function extractContractSymbols(source) {
  const cleaned = stripComments(normalizeSource(source));
  const symbols = new Set();
  const re = /^\s*export\s+(?:interface|type|const)\s+([A-Za-z_][A-Za-z0-9_]*)\b/gm;
  let match;
  while ((match = re.exec(cleaned)) !== null) {
    symbols.add(match[1]);
  }
  return Array.from(symbols).sort();
}

function checkContractPurity(rel, source) {
  const errors = [];
  const cleaned = stripComments(normalizeSource(source));
  const lines = cleaned.split('\n');

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const lineNo = i + 1;
    if (/\bclass\s+[A-Za-z_]/.test(line)) {
      errors.push(`${rel}:${lineNo} — [contract-no-class] L0 契约禁止声明 class`);
    }
    if (
      /\bfunction\s+[A-Za-z_(]/.test(line) ||
      /\bexport\s+function\b/.test(line) ||
      /\bexport\s+const\s+[A-Za-z_][A-Za-z0-9_]*[^=]*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/.test(line)
    ) {
      errors.push(`${rel}:${lineNo} — [contract-no-function] L0 契约禁止包含运行时函数`);
    }
    if (/\bexport\s+(?:declare\s+)?enum\s+[A-Za-z_]/.test(line) || /\benum\s+[A-Za-z_]/.test(line)) {
      errors.push(`${rel}:${lineNo} — [contract-no-enum] L0 契约禁止声明 runtime enum（请用联合字面量类型）`);
    }
    if (/\bexport\s+(?:let|var)\b/.test(line)) {
      errors.push(`${rel}:${lineNo} — [contract-no-mutable-export] L0 契约禁止可变导出`);
    }
    if (/^\s*import\s+['"]/.test(line)) {
      errors.push(`${rel}:${lineNo} — [contract-no-side-effect-import] L0 契约禁止无绑定副作用导入`);
    }
    if (/\bnew\s+[A-Za-z_]/.test(line)) {
      errors.push(`${rel}:${lineNo} — [contract-no-instantiation] L0 契约禁止使用 new 实例化`);
    }
    if (/from\s+['"]([^'"]+)['"]/.test(line)) {
      const m = line.match(/from\s+['"]([^'"]+)['"]/);
      const spec = m?.[1] ?? '';
      if (!/^\.\/[^/]+\.js$/.test(spec)) {
        errors.push(`${rel}:${lineNo} — [contract-no-outward-import] L0 契约只允许 ./ 同层契约导入，发现 "${spec}"`);
      }
    }
    if (/(?:from\s+['"]cc['"]|\b(?:wx|tt)\s*\.|\bwindow\s*[.[]|\bdocument\s*[.[]|Math\.random\s*\()/.test(line)) {
      errors.push(`${rel}:${lineNo} — [contract-no-host-api] L0 契约禁止触碰引擎/宿主/随机 API`);
    }
  }

  return errors;
}

function readContractFiles(dir) {
  if (!existsSync(dir)) return [];
  const entries = readdirSync(dir, { withFileTypes: true });
  const out = [];
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.ts')) {
      const full = join(dir, entry.name);
      out.push({
        file: entry.name,
        content: normalizeSource(readFileSync(full, 'utf8')),
      });
    } else if (entry.isDirectory()) {
      for (const nested of readContractFiles(join(dir, entry.name))) {
        out.push({
          file: `${entry.name}/${nested.file}`,
          content: nested.content,
        });
      }
    }
  }
  out.sort((a, b) => a.file.localeCompare(b.file));
  return out;
}

function verifyContractsAgainstLock(files, lock, adrDir) {
  const issues = [];

  for (const f of files) {
    issues.push(...checkContractPurity(f.file, f.content));
  }

  if (!lock || typeof lock !== 'object' || !lock.contracts || typeof lock.contracts !== 'object') {
    issues.push('contracts.lock.json 缺失或结构无效');
    return issues;
  }

  if (lock.schemaVersion !== 1) {
    issues.push(`contracts.lock.json schemaVersion 非法（期望 1，收到 ${String(lock.schemaVersion)}）`);
  }
  if (typeof lock.frozenByRfc !== 'string' || !/^ADR-\d{4}$/.test(lock.frozenByRfc)) {
    issues.push(`contracts.lock.json frozenByRfc 非法（期望 ADR-XXXX，收到 ${String(lock.frozenByRfc)}）`);
  } else if (adrDir) {
    const adrFiles = existsSync(adrDir) ? readdirSync(adrDir) : [];
    const hasAdr = adrFiles.some((name) => name.startsWith(`${lock.frozenByRfc}-`) && name.endsWith('.md'));
    if (!hasAdr) {
      issues.push(`[contract-missing-adr] 未找到审批文档 ${lock.frozenByRfc}-*.md`);
    }
  }

  const lockedNames = Object.keys(lock.contracts).sort();
  const actualNames = files.map((f) => f.file).sort();

  for (const name of actualNames) {
    if (!(name in lock.contracts)) {
      issues.push(`新增未冻结契约文件 "${name}"（冻结后禁止新增，变更须经 ADR 批准）`);
    }
  }
  for (const name of lockedNames) {
    if (!actualNames.includes(name)) {
      issues.push(`已冻结契约文件被删除 "${name}"（冻结后禁止删除）`);
    }
  }

  for (const f of files) {
    const expected = lock.contracts[f.file];
    if (!expected) continue;
    const actualHash = sha256(f.content);
    const actualSymbols = extractContractSymbols(f.content);
    if (actualHash !== expected.sha256) {
      issues.push(
        `已冻结契约被修改 "${f.file}"（sha256 ${actualHash.slice(0, 12)} != 锁 ${String(expected.sha256).slice(0, 12)}）。核心接口生成后禁止修改；确需变更请立新 ADR 后执行 --freeze --approve-rfc=ADR-XXXX`,
      );
    } else if (JSON.stringify(actualSymbols) !== JSON.stringify(expected.symbols)) {
      issues.push(`"${f.file}" 导出符号与锁文件不一致`);
    }
  }

  return issues;
}

function runSelftest() {
  const tmpBase = join('/tmp', `wxg-contracts-selftest-${process.pid}`);
  rmSync(tmpBase, { recursive: true, force: true });
  mkdirSync(tmpBase, { recursive: true });

  const sampleGood = [
    '/** @frozen-contract ADR-0040 */',
    "import type { FitResult } from './primitives.js';",
    'export interface SamplePort { readonly fit: FitResult; }',
    "export type SampleKind = 'a' | 'b';",
  ].join('\n');
  const samplePrim = 'export interface FitResult { readonly scale: number; }\n';

  const goodFiles = [
    { file: 'index.ts', content: normalizeSource(samplePrim) },
    { file: 'sample.ts', content: normalizeSource(sampleGood) },
  ];
  const lock = {
    schemaVersion: 1,
    frozenByRfc: 'ADR-0040',
    contracts: {
      'index.ts': { sha256: sha256(goodFiles[0].content), symbols: extractContractSymbols(goodFiles[0].content) },
      'sample.ts': { sha256: sha256(goodFiles[1].content), symbols: extractContractSymbols(goodFiles[1].content) },
    },
  };

  const cases = [
    {
      name: '合法冻结契约放行',
      issues: verifyContractsAgainstLock(goodFiles, lock),
      expectClean: true,
    },
    {
      name: '修改已冻结接口字段被拦',
      issues: verifyContractsAgainstLock(
        [
          goodFiles[0],
          { file: 'sample.ts', content: sampleGood.replace("'b'", "'b' | 'c'") },
        ],
        lock,
      ),
      expectClean: false,
      substr: '已冻结契约被修改',
    },
    {
      name: '未经授权新增契约文件被拦',
      issues: verifyContractsAgainstLock(
        [...goodFiles, { file: 'extra.ts', content: 'export type Extra = string;\n' }],
        lock,
      ),
      expectClean: false,
      substr: '新增未冻结契约文件',
    },
    {
      name: '删除已冻结契约文件被拦',
      issues: verifyContractsAgainstLock([goodFiles[0]], lock),
      expectClean: false,
      substr: '已冻结契约文件被删除',
    },
    {
      name: '契约中声明 class 被纯度门禁拦截',
      issues: checkContractPurity('bad.ts', 'export class Impl {}'),
      expectClean: false,
      substr: 'contract-no-class',
    },
    {
      name: '契约越层导入 core/ 被拦截',
      issues: checkContractPurity('bad.ts', "import type { X } from '../core/x.js';\nexport type Y = X;"),
      expectClean: false,
      substr: 'contract-no-outward-import',
    },
    {
      name: '契约导出箭头函数被拦',
      issues: checkContractPurity('bad.ts', 'export const fn = () => 1;'),
      expectClean: false,
      substr: 'contract-no-function',
    },
    {
      name: '契约声明 runtime enum 被拦',
      issues: checkContractPurity('bad.ts', 'export enum BadEnum { A = 1 }'),
      expectClean: false,
      substr: 'contract-no-enum',
    },
    {
      name: '契约可变 let 导出被拦',
      issues: checkContractPurity('bad.ts', 'export let mutable = 1;'),
      expectClean: false,
      substr: 'contract-no-mutable-export',
    },
    {
      name: '契约副作用 import 被拦',
      issues: checkContractPurity('bad.ts', "import './side-effect.js';"),
      expectClean: false,
      substr: 'contract-no-side-effect-import',
    },
    {
      name: '锁文件指向不存在的 ADR 被拦',
      issues: verifyContractsAgainstLock(
        goodFiles,
        { ...lock, frozenByRfc: 'ADR-9999' },
        ADR_DIR,
      ),
      expectClean: false,
      substr: 'contract-missing-adr',
    },
  ];

  rmSync(tmpBase, { recursive: true, force: true });

  let pass = 0;
  let fail = 0;
  for (const c of cases) {
    const ok = c.expectClean
      ? c.issues.length === 0
      : c.issues.some((msg) => msg.includes(c.substr));
    if (ok) pass += 1;
    else fail += 1;
    console.log(`  ${ok ? '✅' : '❌'} ${c.name}${ok ? '' : ` —— [${c.issues.join('; ')}]`}`);
  }

  console.log(`\ncheck-core-contracts --selftest: PASS=${pass} FAIL=${fail}`);
  console.log(fail === 0 ? 'STATUS: OK' : 'STATUS: FAIL');
  process.exit(fail === 0 ? 0 : 1);
}

if (AS_SELFTEST) {
  runSelftest();
}

const files = readContractFiles(CONTRACTS_DIR);
if (files.length === 0) {
  console.error(`❌ 未找到任何 L0 契约文件：${relative(ROOT, CONTRACTS_DIR)}`);
  console.log('STATUS: FAIL');
  process.exit(1);
}

if (DO_FREEZE) {
  if (!/^ADR-\d{4}$/.test(rfcArg)) {
    console.error('❌ --freeze 必须同时提供合法的审批单号，如 --approve-rfc=ADR-0040');
    console.log('STATUS: FAIL');
    process.exit(2);
  }
  const purityIssues = [];
  for (const f of files) {
    purityIssues.push(...checkContractPurity(f.file, f.content));
  }
  if (purityIssues.length > 0) {
    for (const issue of purityIssues) console.error(`FAIL  ${issue}`);
    console.log('STATUS: FAIL');
    process.exit(1);
  }
  const contracts = {};
  for (const f of files) {
    contracts[f.file] = {
      sha256: sha256(f.content),
      symbols: extractContractSymbols(f.content),
    };
  }
  const lockData = {
    schemaVersion: 1,
    frozenByRfc: rfcArg,
    contracts,
  };
  writeFileSync(LOCK_PATH, `${JSON.stringify(lockData, null, 2)}\n`, 'utf8');
  console.log(
    `✅ 已冻结 ${files.length} 个核心契约文件 → ${relative(ROOT, LOCK_PATH)} (${rfcArg})`,
  );
  console.log('STATUS: OK');
  process.exit(0);
}

if (!existsSync(LOCK_PATH)) {
  console.error(
    `❌ 缺少契约锁文件 ${relative(ROOT, LOCK_PATH)}（请先运行 --freeze --approve-rfc=ADR-0040）`,
  );
  console.log('STATUS: FAIL');
  process.exit(1);
}

const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
const issues = verifyContractsAgainstLock(files, lock, ADR_DIR);
if (issues.length === 0) {
  const symCount = files.reduce(
    (sum, f) => sum + extractContractSymbols(f.content).length,
    0,
  );
  console.log(
    `check-core-contracts: OK — ${files.length} locked contract file(s), ${symCount} frozen symbol(s) (${lock.frozenByRfc})`,
  );
  console.log('STATUS: OK');
  process.exit(0);
}

for (const issue of issues) {
  console.log(`FAIL  [L0-contract-freeze] ${issue}`);
}
console.log(`\ncheck-core-contracts: ${issues.length} violation(s) found.`);
console.log('STATUS: FAIL');
process.exit(1);

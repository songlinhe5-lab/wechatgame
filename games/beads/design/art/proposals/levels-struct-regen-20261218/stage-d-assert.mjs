#!/usr/bin/env node
/**
 * Stage D preflight 四断言（spec §3.4）— 读 candidates/*.stats.json 或 stdin JSON。
 * 用法：node stage-d-assert.mjs path/to/L00001-v1.stats.json
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { derangeCell, rowstringsToSolved, solvedToRowstrings } from '../../../../../../tools/scripts/level-derange.mjs';
import { analyze, judge } from '../../../../../../tools/scripts/lib/pattern-legibility.mjs';

function findSolo(g) {
  const rows = g.length;
  const cols = g[0]?.length ?? 0;
  const at = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return null;
    const ch = g[r][c];
    return ch && ch !== '.' && ch !== 'x' ? ch : null;
  };
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = at(r, c);
      if (!ch) continue;
      let same = false;
      for (let dr = -1; dr <= 1 && !same; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          if (at(r + dr, c + dc) === ch) { same = true; break; }
        }
      }
      if (!same) out.push([r + 1, c + 1, ch]);
    }
  }
  return out;
}

function maxColorCount(colorCounts, pattern) {
  if (colorCounts && typeof colorCounts === 'object') {
    return Math.max(...Object.values(colorCounts).map(Number));
  }
  const cnt = new Map();
  for (const row of pattern) {
    for (const ch of row) {
      if (ch === '.' || ch === 'x') continue;
      cnt.set(ch, (cnt.get(ch) ?? 0) + 1);
    }
  }
  return Math.max(0, ...cnt.values());
}

export function runStageDAssert(stats) {
  const pattern = stats.pattern;
  const N = stats.N ?? stats.refined_metrics?.n;
  const soloPat = findSolo(pattern);
  const m = maxColorCount(stats.colorCounts, pattern);
  const maxShare = stats.maxShare ?? (N > 0 ? m / N : 1);

  const a1 = soloPat.length === 0;
  const a2 = maxShare <= 0.45 + 1e-9 && m <= Math.floor(N / 2);

  const { flat, cols, rows } = rowstringsToSolved(pattern);
  const dr = derangeCell(flat, 'full');
  const a3 = dr.ok && dr.M === dr.N && dr.F === 0;

  let soloMis = [];
  if (a3) {
    const misplacedRows = solvedToRowstrings(dr.misplaced, pattern, cols, rows);
    soloMis = findSolo(misplacedRows);
  }
  const a4 = soloMis.length === 0;

  const leg = judge(analyze(pattern));

  return {
    uid: stats.uid,
    variant: stats.variant,
    A1: a1 ? 'PASS' : `FAIL solo=${soloPat.length}`,
    A2: a2 ? 'PASS' : `FAIL share=${(maxShare * 100).toFixed(1)}% m=${m} floorN2=${Math.floor(N / 2)}`,
    A3: a3 ? 'PASS' : `FAIL ${dr.reason ?? `M=${dr.M} F=${dr.F}`}`,
    A4: a4 ? 'PASS' : `FAIL soloMis=${soloMis.length}`,
    soloPat,
    soloMis,
    legibilityOk: leg.ok,
    N,
    m,
    maxShare,
  };
}

function main() {
  const path = process.argv[2];
  if (!path) {
    console.error('Usage: node stage-d-assert.mjs <stats.json>');
    process.exit(2);
  }
  const stats = JSON.parse(readFileSync(resolve(path), 'utf8'));
  const res = runStageDAssert(stats);
  console.log(`${stats.uid} ${stats.variant ?? ''}: A1 ${res.A1} | A2 ${res.A2} | A3 ${res.A3} | A4 ${res.A4}`);
  const allPass = [res.A1, res.A2, res.A3, res.A4].every((s) => s.startsWith('PASS'));
  process.exit(allPass ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
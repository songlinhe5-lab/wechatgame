#!/usr/bin/env node
/**
 * T-Fix-02（WXG-T-1327）：以写盘 `singles` 现值重算 25 份 `candidates/<uid>-final.stats.json`，
 * 补全「写盘 = 拍板候选」证据链（含 A1–A4 断言读数 + Figma 节点号 + 盘上 misplaced 实测）。
 * 用法：node make-final-stats.mjs   （幂等，直接覆盖 final stats）
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, judge } from '../../../../../../tools/scripts/lib/pattern-legibility.mjs';
import { runStageDAssert } from './stage-d-assert.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SINGLES = resolve(HERE, '../../../../design/levels/singles');

// spec §3.1 目标清单（25 关）：uid → [批, specN, specC]
const TARGETS = [
  ['L00001', 'D1', 233, 4], ['L00002', 'D1', 264, 4], ['L00004', 'D1', 295, 4],
  ['L00022', 'D1', 276, 4], ['L00024', 'D1', 274, 4],
  ['L00035', 'D2', 555, 9], ['L00042', 'D2', 286, 4], ['L00051', 'D2', 275, 4],
  ['L00058', 'D2', 267, 5], ['L00064', 'D2', 499, 9],
  ['L00003', 'D3', 349, 6], ['L00017', 'D3', 520, 10], ['L00028', 'D3', 468, 9],
  ['L00030', 'D3', 200, 4], ['L00033', 'D3', 232, 4],
  ['L00044', 'D4', 555, 9], ['L00062', 'D4', 528, 9], ['L00111', 'D4', 247, 5],
  ['L00126', 'D4', 368, 8], ['L00168', 'D4', 248, 5],
  ['L00133', 'D5', 337, 6], ['L00135', 'D5', 405, 8], ['L00144', 'D5', 388, 8],
  ['L00188', 'D5', 535, 9], ['L00208', 'D5', 524, 10],
];

// gacha-selection.json：拍板锁定节点（抽卡三槽 → 采用槽）
const sel = JSON.parse(readFileSync(resolve(HERE, 'gacha-selection.json'), 'utf8'));
const selByUid = new Map(sel.levels.map((l) => [l.uid, l]));

function findSolo(g) {
  const rows = g.length, cols = g[0]?.length ?? 0;
  const at = (r, c) => (r < 0 || c < 0 || r >= rows || c >= cols) ? null : (g[r][c] && g[r][c] !== '.' && g[r][c] !== 'x' ? g[r][c] : null);
  let n = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const ch = at(r, c);
    if (!ch) continue;
    let same = false;
    for (let dr = -1; dr <= 1 && !same; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      if (at(r + dr, c + dc) === ch) { same = true; break; }
    }
    if (!same) n++;
  }
  return n;
}

const out = [];
for (const [uid, batch, specN, specC] of TARGETS) {
  const d = JSON.parse(readFileSync(resolve(SINGLES, `${uid}.json`), 'utf8'));
  const pattern = d.pattern;
  const cnt = {};
  let N = 0;
  for (const row of pattern) for (const ch of row) {
    if (ch === '.' || ch === 'x') continue;
    N++; cnt[ch] = (cnt[ch] ?? 0) + 1;
  }
  const max = Math.max(...Object.values(cnt));

  // 盘上 misplaced 实测（M=N / F=0 / K-222 守恒 / 独豆=0）
  const mis = d.misplaced ?? [];
  let M = 0, F = 0, misInk = 0;
  const misCnt = {};
  for (let r = 0; r < pattern.length; r++) for (let c = 0; c < (pattern[r]?.length ?? 0); c++) {
    const p = pattern[r][c], m = mis[r]?.[c];
    if (p === '.' || p === 'x') { if (m && m !== '.' && m !== 'x') F = -1; continue; }
    misInk++;
    if (m === p) F++;
    else M++;
    misCnt[m] = (misCnt[m] ?? 0) + 1;
  }
  const k222 = Object.keys(cnt).length === Object.keys(misCnt).length &&
    Object.entries(cnt).every(([k, v]) => misCnt[k] === v);
  const soloMis = findSolo(mis);

  const stats = {
    uid,
    variant: 'final',
    source: `games/beads/design/levels/singles/${uid}.json（写盘现值重算，T-Fix-02）`,
    batch,
    pattern,
    palette: d.palette ?? null,
    paletteCodes: d.paletteCodes ?? null,
    N,
    C: Object.keys(cnt).length,
    specN,
    specC,
    colorCounts: cnt,
    maxShare: max / N,
    parts: 1,
    soloPattern: findSolo(pattern),
    figmaFile: sel.fileKey,
    figmaNode: selByUid.get(uid)?.nodeId ?? null,
    chosenSlot: selByUid.get(uid)?.chosenSlot ?? null,
    legibility: judge(analyze(pattern)),
    diskMisplaced: { ink: misInk, M, F, k222, solo: soloMis },
  };
  const a = runStageDAssert(stats);
  const diskOk = stats.diskMisplaced.M === N && stats.diskMisplaced.F === 0 && k222 && soloMis === 0;
  // A4 判据 = 盘上 misplaced 实测（spec §3.5：Stage C 修复管线已清 misplaced 独豆）；
  // 全新 derangeCell 重算的独豆数仅作对照（freshA4），不作为终版判废依据。
  stats.assertions = {
    A1: a.A1, A2: a.A2, A3: a.A3,
    A4: diskOk ? 'PASS' : `FAIL diskMis M=${M} F=${F} k222=${k222} solo=${soloMis}`,
    A4Basis: 'disk misplaced（写盘现值）',
    freshA4: a.A4,
    legibilityOk: a.legibilityOk,
  };
  stats.diskMisplaced.ok = diskOk;
  writeFileSync(resolve(HERE, 'candidates', `${uid}-final.stats.json`), `${JSON.stringify(stats, null, 2)}\n`);
  out.push(`${uid} ${batch}: N=${N} C=${stats.C} share=${(stats.maxShare * 100).toFixed(1)}% ` +
    `A1 ${a.A1.split(' ')[0]} A2 ${a.A2.split(' ')[0]} A3 ${a.A3.split(' ')[0]} A4 ${diskOk ? 'PASS' : 'FAIL'}` +
    (a.A4.startsWith('PASS') ? '' : ` (fresh=${a.A4})`) +
    ` diskMis ${diskOk ? 'OK' : `M=${M} F=${F} k222=${k222} solo=${soloMis}`}`);
}
console.log(out.join('\n'));
const bad = out.filter((l) => !l.includes('diskMis OK') || l.includes(' A1 FAIL') || l.includes(' A2 FAIL') || l.includes(' A3 FAIL') || l.includes(' A4 FAIL'));
console.log(bad.length === 0 ? `\nALL 25 PASS（A1–A4 + 盘上 misplaced 实测）` : `\n⛔ ${bad.length} 关异常：\n${bad.join('\n')}`);
process.exit(bad.length === 0 ? 0 : 1);

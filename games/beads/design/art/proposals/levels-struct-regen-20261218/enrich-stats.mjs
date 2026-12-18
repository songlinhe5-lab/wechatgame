#!/usr/bin/env node
/** 补全 figma-to-bead 输出的 stats 字段（uid/specN/legibility/maxShare 等） */
import { readFileSync, writeFileSync } from 'node:fs';
import { analyze, judge } from '../../../../../../tools/scripts/lib/pattern-legibility.mjs';

const [path, uid, variant, specN, specC, specBase, figmaNode] = process.argv.slice(2);
const s = JSON.parse(readFileSync(path, 'utf8'));
const pattern = s.pattern;
const cnt = {};
let N = 0;
for (const row of pattern) {
  for (const ch of row) {
    if (ch === '.' || ch === 'x') continue;
    N++;
    cnt[ch] = (cnt[ch] ?? 0) + 1;
  }
}
const max = Math.max(...Object.values(cnt));
const rows = pattern.length;
const cols = pattern[0]?.length ?? 0;
let solo = 0;
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const ch = pattern[r][c];
    if (!ch || ch === '.' || ch === 'x') continue;
    let same = false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const r2 = r + dr;
        const c2 = c + dc;
        if (r2 >= 0 && c2 >= 0 && r2 < rows && c2 < cols && pattern[r2][c2] === ch) same = true;
      }
    }
    if (!same) solo++;
  }
}
Object.assign(s, {
  uid,
  variant,
  N: s.refined_metrics?.n ?? N,
  specN: Number(specN),
  specC: Number(specC),
  specBase: Number(specBase),
  C: s.refined_metrics?.c ?? Object.keys(cnt).length,
  parts: s.refined_metrics?.comps ?? 1,
  colorCounts: cnt,
  maxShare: max / N,
  soloPattern: solo,
  figmaNode,
  legibility: judge(analyze(pattern)),
});
writeFileSync(path, `${JSON.stringify(s, null, 2)}\n`);
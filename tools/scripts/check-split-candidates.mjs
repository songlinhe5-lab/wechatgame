#!/usr/bin/env node
/**
 * check-split-candidates.mjs — 单文件过大 × 改动热度 的**拆分候选登记**（WXG-T-1389）。
 *
 * 动因：Wave C 六连单（`beads-refactor-wave-c1..c6`）证明「超阈值巨石 + 高频改动」
 * 才是值得立剥离单的信号——只超阈值但常年不动的文件，拆了是纯成本（YAGNI）；
 * 又热又大的文件才该进拆分队列。本脚本把这条判据机械化，**只报告、不阻断、不改动**：
 *   · 候选 = 行数 > LINE_GATE ∧ 近 HOT_DAYS 天提交数 ≥ HOT_MIN_COMMITS ⇒ `STATUS: WARN`
 *   · 超阈值但冷（低频改动）⇒ 仅信息行列出，不触发 WARN（不催拆）。
 * 语义走 verify-all 的 WARN 契约（WXG-T-110）：不伪装 PASS、不影响退出码；
 * 升级为阻断须在本脚本内改判 FAIL，不由聚合器代劳。
 *
 * 排除面：`config/levels-data.ts` 等生成数据载荷属「数据驱动分片」议题（Wave B1/B7
 * 判例），不在逻辑域剥离射程；仅扫各游戏 `src/` 的 game|view|systems|features 目录。
 *
 * 用法：node tools/scripts/check-split-candidates.mjs [--json]
 *   --json  机器可读输出（供规划端/ctx 消费），否则打人类可读表。
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..');

// ── 阈值（调整请在此处，⛔ 散写进调用方）────────────────────────────────
const LINE_GATE = 1000;            // 巨石线：Wave C 拆分后宿主普遍 ≤ 800，留一档余量
const HOT_DAYS = 60;               // 热度窗口（git log --since）
const HOT_MIN_COMMITS = 2;         // 窗口内至少改动次数才算「热」
const LOGIC_DIRS = ['game', 'view', 'systems', 'features']; // 逻辑域目录白名单

function walkTs(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkTs(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** 近 HOT_DAYS 天每文件改动提交数（单次 git log，--name-only 全量回扫）。 */
function commitCounts() {
  const out = execFileSync(
    'git',
    ['log', `--since=${HOT_DAYS} days ago`, '--name-only', '--pretty=format:%x01'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const counts = new Map();
  let commits = 0;
  for (const line of out.split('\n')) {
    if (line === '\x01' || line.startsWith('\x01')) { commits++; continue; }
    const rel = line.trim();
    if (rel) counts.set(rel, (counts.get(rel) ?? 0) + 1);
  }
  return counts;
}

const hot = commitCounts();
const candidates = []; // 又大又热 ⇒ 拆分候选（WARN）
const coldOversize = []; // 大但冷 ⇒ 仅登记

for (const gameDir of readdirSync(join(ROOT, 'games'))) {
  for (const sub of LOGIC_DIRS) {
    const src = join(ROOT, 'games', gameDir, 'src', sub);
    try { if (!statSync(src).isDirectory()) continue; } catch { continue; }
    for (const abs of walkTs(src, [])) {
      const lines = readFileSync(abs, 'utf8').split('\n').length;
      if (lines <= LINE_GATE) continue;
      const relFile = abs.slice(ROOT.length + 1).split('\\').join('/');
      const commits = hot.get(relFile) ?? 0;
      const row = { file: relFile, lines, commits };
      if (commits >= HOT_MIN_COMMITS) candidates.push(row);
      else coldOversize.push(row);
    }
  }
}

candidates.sort((a, b) => b.lines * b.commits - a.lines * a.commits);
coldOversize.sort((a, b) => b.lines - a.lines);

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ lineGate: LINE_GATE, hotDays: HOT_DAYS, candidates, coldOversize }, null, 2));
} else {
  console.log(`[check:split-candidates] 门：>${LINE_GATE}L ∧ 近${HOT_DAYS}天改动≥${HOT_MIN_COMMITS}次（只报告，不阻断）`);
  for (const c of candidates) console.log(`  ✂️ 拆分候选 ${c.lines}L ×${c.commits} 次改动  ${c.file}`);
  for (const c of coldOversize) console.log(`  ·  登记不动 ${c.lines}L ×${c.commits} 次改动  ${c.file}`);
  if (!candidates.length && !coldOversize.length) console.log('  逻辑域无超阈值文件。');
}
// WARN 契约：有候选即观察项；⛔ 恒退 0（升级阻断 = 未来本脚本自判 FAIL，非聚合器代劳）。
console.log(candidates.length ? 'STATUS: WARN' : 'STATUS: OK');
process.exit(0);

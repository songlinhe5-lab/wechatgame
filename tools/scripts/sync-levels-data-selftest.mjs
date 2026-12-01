#!/usr/bin/env node
/**
 * sync-levels-data 装配守卫负例自测（关卡内容管线 P2 · Task 4 Step 3）
 *
 * 为什么要有这个脚本：`expandEntries` 的断言只在「真跑 sync」时咬人，负例散落在人工记忆里；
 * 本脚本用**临时目录夹具**直接调 `assembleFromManifest`，把「坏 manifest 必须 throw」钉成可执行契约，
 * 并接进 `selftest:fast`（package.json `levels:sync:selftest` ↔ `selftests.mjs` TIERS.fast 两处同名）。
 *
 * 覆盖（K-031：门禁必须对实际装配生效，不静默报绿）：
 *   ① kind 非白名单（Plate 大写）  ② pack 非 main  ③ 文件重复引用  ④ 孤儿关卡文件
 *   ⑤ order 非严格递增            ⑥ plate cells 数 ≠ gridCols*gridRows
 *   ⑦ 子格边长 > GRID_MAX(50)      ⑧ cellPos 缺格
 * 另含 1 条**正例**（合法 plate 展开 4 槽），防止「只会拒」把守卫改哑。
 *
 * 退出码：0 = 全通过；1 = 任一负例未拦住或信息不匹配 / 正例装配失败。
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleFromManifest } from './sync-levels-data.mjs';

let failed = 0;
const ok = (label) => console.log(`  ✅ ${label}`);
const bad = (label, msg) => {
  failed += 1;
  console.error(`  ❌ ${label}\n     ${msg}`);
};

/** 建临时目录夹具：manifest + palette + singles/plates 子目录 + 指定文件。 */
function fixture({ entries, files = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'levels-sync-selftest-'));
  writeFileSync(
    join(dir, 'manifest.json'),
    JSON.stringify({
      schemaVersion: 2,
      contentVersion: 1,
      gameId: 'selftest',
      paletteFile: 'palette.json',
      entries,
    }),
  );
  writeFileSync(join(dir, 'palette.json'), JSON.stringify({ palette: ['#FDF6E9'] }));
  mkdirSync(join(dir, 'singles'), { recursive: true });
  mkdirSync(join(dir, 'plates'), { recursive: true });
  for (const [rel, obj] of Object.entries(files)) writeFileSync(join(dir, rel), JSON.stringify(obj));
  // 假游戏名 ⇒ assembleFromManifest 的 tuning 检查（GAMES_DIR/<name>/…）自然跳过。
  return { dir, game: { name: '__sync_selftest__', levelsDir: dir, manifestPath: join(dir, 'manifest.json') } };
}

/** 单关最小合法记录（只需过 stripDevFields/withIdentity，不含 title）。 */
const level = { id: 1, cols: 2, rows: 2, time: 1, decoys: 0, pattern: ['11', '11'], swaps: 0 };
// I3 契约：plate 子格的坐标在 `cellPos:{row,col}`，不是顶层 row/col。
const cell = (row, col, extra = {}) => ({ cellPos: { row, col }, cols: 2, rows: 2, ...extra });
const plate = (cells, gridCols = 2, gridRows = 2) => ({
  plateUid: 'P0001', name: 'plate', gridCols, gridRows, cells,
});

function expectThrow(label, spec, re) {
  const { dir, game } = fixture(spec);
  try {
    assembleFromManifest(game);
    bad(label, '未抛错 —— 守卫失守（坏 manifest 被静默接受）');
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (re.test(msg)) ok(`${label} → 已拦：${msg}`);
    else bad(label, `抛错了但信息不匹配 /${re}/：${msg}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ① kind 非白名单（大小写 typo 不得被当成 single）
expectThrow('kind=Plate（大写）', {
  entries: [{ uid: 'L0001', kind: 'Plate', file: 'singles/L0001.json', pack: 'main', order: 1 }],
}, /未知 kind/);

// ② pack 非 main（P1/P2 只允许主包）
expectThrow('pack=sub-01', {
  entries: [{ uid: 'L0001', kind: 'single', file: 'singles/L0001.json', pack: 'sub-01', order: 1 }],
}, /pack=.*分片未实现/);

// ③ 同一文件被两条 entry 引用（= 两条记录共享一份内容真源）
expectThrow('文件重复引用', {
  entries: [
    { uid: 'L0001', kind: 'single', file: 'singles/L0001.json', pack: 'main', order: 1 },
    { uid: 'L0002', kind: 'single', file: 'singles/L0001.json', pack: 'main', order: 2 },
  ],
  files: { 'singles/L0001.json': level },
}, /重复引用/);

// ④ 孤儿文件（目录里有 json 但 manifest 没引用）
expectThrow('singles 孤儿文件', {
  entries: [],
  files: { 'singles/L0009.json': level },
}, /孤儿关卡文件/);

// ⑤ order 非严格递增（排序后仍并列 ⇒ 顺序真源不唯一）
expectThrow('order 并列', {
  entries: [
    { uid: 'L0001', kind: 'single', file: 'singles/L0001.json', pack: 'main', order: 1 },
    { uid: 'L0002', kind: 'single', file: 'singles/L0002.json', pack: 'main', order: 1 },
  ],
  files: { 'singles/L0001.json': level, 'singles/L0002.json': level },
}, /order 非严格递增/);

// ⑥ plate cells 数 ≠ gridCols*gridRows
expectThrow('plate cells 数 ≠ grid', {
  entries: [{ uid: 'P0001', kind: 'plate', file: 'plates/P0001.json', pack: 'main', order: 1 }],
  files: { 'plates/P0001.json': plate([cell(0, 0), cell(0, 1), cell(1, 0)]) },
}, /cells=3 ≠ gridCols\*gridRows=2\*2/);

// ⑦ 子格边长 > GRID_MAX
expectThrow('plate 子格 51 越界', {
  entries: [{ uid: 'P0001', kind: 'plate', file: 'plates/P0001.json', pack: 'main', order: 1 }],
  files: { 'plates/P0001.json': plate([cell(0, 0, { cols: 51 })], 1, 1) },
}, /越界/);

// ⑧ cellPos 缺格（数量对、position 不铺满）
expectThrow('plate 缺 cellPos 1,1', {
  entries: [{ uid: 'P0001', kind: 'plate', file: 'plates/P0001.json', pack: 'main', order: 1 }],
  files: { 'plates/P0001.json': plate([cell(0, 0), cell(0, 1), cell(1, 0), cell(1, 2)]) },
}, /缺 cellPos 1,1/);

// ⑨ 子格缺 cellPos 对象（I3 契约错位：坐标写在顶层 row/col）
expectThrow('plate 子格缺 cellPos', {
  entries: [{ uid: 'P0001', kind: 'plate', file: 'plates/P0001.json', pack: 'main', order: 1 }],
  files: { 'plates/P0001.json': plate([{ row: 0, col: 0, cols: 2, rows: 2 }], 1, 1) },
}, /缺 cellPos \{row,col\}/);

// 正例：合法 plate 必须能装配，且逐格派生 uid（防止守卫把正常盘也拒了）
{
  const { dir, game } = fixture({
    entries: [{ uid: 'P0001', kind: 'plate', file: 'plates/P0001.json', pack: 'main', order: 1 }],
    files: { 'plates/P0001.json': plate([cell(0, 0), cell(0, 1), cell(1, 0), cell(1, 1)]) },
  });
  try {
    const out = assembleFromManifest(game);
    const uids = out.levels.map((l) => l.uid);
    if (out.levels.length === 4 && uids[0] === 'P0001' && uids[1] === 'P0001#2' && uids[3] === 'P0001#4')
      ok('正例：合法 plate → 4 槽 + uid 逐格派生');
    else bad('正例：合法 plate', `levels=${out.levels.length} uids=${JSON.stringify(uids)}`);
  } catch (e) {
    bad('正例：合法 plate', e instanceof Error ? e.message : String(e));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (failed > 0) {
  console.error(`\nlevels:sync:selftest —— ${failed} 项失败`);
  process.exit(1);
}
console.log('\nlevels:sync:selftest —— 全部通过（9 负例 + 1 正例）');
process.exit(0);

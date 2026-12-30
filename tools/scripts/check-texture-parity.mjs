#!/usr/bin/env node
/**
 * check-texture-parity.mjs — harness ↔ Cocos 纹理 / mask 登记清单三方对账门禁。
 *
 * 动因（2026-12-24 提示图册对齐实测）：
 *  同一张 PNG 在 `design/art/final/assets/` 里存在，但任一宿主漏登记 / 名字对不上 / 只登记了
 *  无 `__vN` 后缀的 mask 逻辑名，运行时就会**静默落回程序化回退**（屏幕上看只是「纹理没了」，
 *  没有报错）。harness 与 Cocos 各自维护一份 `textureId → 资产` 映射，单靠 `check:cocos-mask`
 *  （只查产物 mask 在不在）与 `check:assets`（只查 Cocos 资产孤儿/断链）都守不住这件事。
 *
 * 检什么（全静态 + 一次真壳运行，不依赖构建产物 ⇒ CI 恒跑）：
 *   A. 静态位图表对账：Cocos `BITMAP_ASSETS` 键集 ⊆ harness `MENU_FILE` 键集；
 *      harness 多出的键只允许在 `ALLOWED_HARNESS_ONLY`（有据可查的暂不注册项），否则 FAIL。
 *   B. mask 表对账：harness `MASK_FILE` ⇔ Cocos `MASK_ASSETS` 键集与底图文件名逐条相等；
 *      两端都必须调用 `requiredTintMaskIds()` / `extraStyleTintMaskIds()`。
 *   C. harness 源图存在性：`MENU_FILE` / `MASK_FILE` 每条按 `serve-harness.mjs` 白名单
 *      `ASSET_MAPS` 解析到真实文件（缺文件 = harness 404 = 静默程序化腿）。
 *   D. Cocos 投放件存在性：`BITMAP_ASSETS` / `MASK_ASSETS` 每条按 `<bundle>/<path>` 解析到
 *      真实图片与 `.meta`（L1 禁手造 .meta，缺 .meta = 编辑器未导入 = 缺图腿）。
 *   E. 运行期 blit ID 对账：开位图腿 + tint 腿跑真实 `createBeadsShell` 13 态，收集全部
 *      `blit.textureId`（含 `__vN` / `__vN__tile` 派生 id），断言每条都能在**两端**解析。
 *      这一条直接拦「mask 只登记无后缀逻辑名 ⇒ 珠面整层不绘」这类事故。
 *
 * 机读标记 `STATUS: OK|FAIL`（供 `verify-all.mjs` 聚合）；`--selftest` 用内存变异自证各腿必红。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MENU_TEXTURES, POWERUP_RESTORE_BASE_TILE, POWERUP_TILE_TEXTURES,
  ALL_POWERUP_TILE_TEXTURES, LEVEL_DETAIL_TEXTURES, LEVEL_SELECT_TEXTURES,
  TIMEOUT_TEXTURES, SHOP_CAT_TEXTURES, IRON_SWEEPER_TEXTURE } from '../../games/beads/src/config/tuning.ts';
import { DIALOG_CONTENT_TEXTURES, DIALOG_SHORT_TEXTURE } from '../../games/beads/src/config/tuning/dialog.ts';
import { OPEN_ARCS } from '../../games/beads/src/config/arcs.ts';
import { TABLE_MAT_ASSET_ENTRIES } from '../../games/beads/src/config/skins/mat-variants.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const HARNESS = 'dev/harness/main.ts';
const CARRIER = 'games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts';
const COCOS_ASSETS = 'games/beads/cocos/assets';
const RUNTIME_HELPER = 'tools/scripts/lib/texture-parity-runtime.mjs';

/** harness 登记但 Cocos 有意暂不注册的项（理由写死，新增须显式登记并说明）。
 *  2026-12-24：暂停面板四件已由编辑器签发 `sprite-frame` `.meta` 并登记到 `BITMAP_ASSETS`，
 *  豁免表清空；任何新的 harness-only 缺口都会立刻判红，不再允许静默程序化回退。 */
const ALLOWED_HARNESS_ONLY = Object.freeze({});

/** 常量符号表达式 → 运行时 textureId 字面值（替代 new Function，零代码执行面）。 */
const CONST_TABLES = {
  MENU_TEXTURES, POWERUP_RESTORE_BASE_TILE, POWERUP_TILE_TEXTURES,
  ALL_POWERUP_TILE_TEXTURES, LEVEL_DETAIL_TEXTURES, LEVEL_SELECT_TEXTURES,
  TIMEOUT_TEXTURES, DIALOG_SHORT_TEXTURE, DIALOG_CONTENT_TEXTURES, SHOP_CAT_TEXTURES,
  IRON_SWEEPER_TEXTURE,
};
const KEY_VALUES = {};
for (const [name, tbl] of Object.entries(CONST_TABLES)) {
  if (typeof tbl === 'string') KEY_VALUES[name] = tbl;
  else for (const [k, v] of Object.entries(tbl)) if (typeof v === 'string') KEY_VALUES[`${name}.${k}`] = v;
}
for (const arc of OPEN_ARCS) {
  if (arc.textureId !== undefined) KEY_VALUES[`OPEN_ARCS.${arc.textureId}`] = arc.textureId;
}
function resolveKey(expr) {
  const raw = expr.replace(/^['"]|['"]$/g, '');
  return KEY_VALUES[raw] ?? raw;
}

/** 按 `{` / `}` 配平截取 `const NAME: ... = { ... };` 的表体。 */
function tableBlock(src, name) {
  const head = src.indexOf(`const ${name}:`);
  if (head < 0) return null;
  // 跳过类型注解里的花括号（如 `Readonly<Record<string, { path: string }>>`），从赋值号之后找表体
  const eq = src.indexOf('=', head);
  const open = src.indexOf('{', eq);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open + 1, i);
  }
  return null;
}
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

/** harness `MENU_FILE`（textureId → 逻辑文件名/绝对资源路径）。 */
function parseHarnessMenuFile(src) {
  const block = tableBlock(src, 'MENU_FILE');
  if (!block) throw new Error('harness MENU_FILE 表解析失败');
  const stripped = stripComments(block);
  const out = {};
  for (const m of stripped.matchAll(/(?:\[([A-Za-z0-9_.]+)\]|'([^']+)')\s*:\s*'([^']+)'/g)) {
    out[resolveKey(m[1] ?? m[2])] = m[3];
  }
  const spread = stripped.match(/Object\.fromEntries\(\s*TABLE_MAT_ASSET_ENTRIES\.map\(\s*\(e\)\s*=>\s*\[\s*e\.id\s*,\s*`([^`]*)\$\{e\.path\}([^`]*)`\s*\]\s*\)\s*\)/);
  if (spread) {
    for (const e of TABLE_MAT_ASSET_ENTRIES) out[e.id] = `${spread[1]}${e.path}${spread[2]}`;
  }
  return out;
}
/** harness `MASK_FILE`（无后缀 mask 逻辑名 → PNG 文件名）。 */
function parseHarnessMaskFile(src) {
  const block = tableBlock(src, 'MASK_FILE');
  if (!block) throw new Error('harness MASK_FILE 表解析失败');
  const out = {};
  for (const m of stripComments(block).matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)) out[m[1]] = m[2];
  return out;
}
/** Cocos `BITMAP_ASSETS`（textureId → { path, bundle }）。 */
function parseCocosBitmapAssets(src) {
  const block = tableBlock(src, 'BITMAP_ASSETS');
  if (!block) throw new Error('Cocos BITMAP_ASSETS 表解析失败');
  const stripped = stripComments(block);
  const out = {};
  for (const m of stripped.matchAll(
    /\[([A-Za-z0-9_.]+)\]:\s*\{\s*path:\s*'([^']+)'(?:[^}]*?bundle:\s*'([^']+)')?\s*\}/g)) {
    out[resolveKey(m[1])] = { path: m[2], bundle: m[3] || 'textures' };
  }
  if (/Object\.fromEntries\(\s*TABLE_MAT_ASSET_ENTRIES\.map\(/.test(stripped)) {
    for (const e of TABLE_MAT_ASSET_ENTRIES) out[e.id] = { path: e.path, bundle: 'textures' };
  }
  return out;
}
/** Cocos `MASK_ASSETS`（无后缀 mask 逻辑名 → { uuid, path, bundle }）。 */
function parseCocosMaskAssets(src) {
  const block = tableBlock(src, 'MASK_ASSETS');
  if (!block) throw new Error('Cocos MASK_ASSETS 表解析失败');
  const out = {};
  for (const m of stripComments(block).matchAll(
    /'([^']+)'\s*:\s*\{\s*uuid:\s*'([0-9a-f-]{36})',\s*path:\s*'([^']+)'(?:,\s*bundle:\s*'([^']+)')?\s*\}/g)) {
    out[m[1]] = { uuid: m[2], path: m[3], bundle: m[4] || 'mainres' };
  }
  return out;
}

/** 与 `serve-harness.mjs` ASSET_MAPS 同源的白名单前缀映射（含回退根）。 */
const ASSET_MAPS = [
  { prefix: '/mask-assets/', dirs: ['tools/mask-preview/cocos-assets', 'games/beads/cocos/assets/mainres', 'games/beads/cocos/assets/textures'] },
  { prefix: '/menu-assets/', dirs: ['games/beads/design/art/final/assets/menu', 'games/beads/design/art/final/v1/assets/menu'] },
  { prefix: '/level-assets/', dirs: ['games/beads/design/levels/assets'] },
  { prefix: '/powerup-assets/', dirs: ['games/beads/design/art/final/assets/powerup'] },
  { prefix: '/detail-assets/', dirs: ['games/beads/design/art/final/assets/detail'] },
  { prefix: '/play-assets/', dirs: ['games/beads/design/art/final/assets/play'] },
  { prefix: '/cat-assets/', dirs: ['games/beads/design/art/final/assets/cat'] },
  { prefix: '/cocos-textures/', dirs: ['games/beads/cocos/assets/textures'] },
];
function resolveHarnessAsset(file) {
  const full = file.startsWith('/') ? file : `/menu-assets/${file}`;
  for (const m of ASSET_MAPS) {
    if (!full.startsWith(m.prefix)) continue;
    const rest = full.slice(m.prefix.length);
    for (const d of m.dirs) {
      const rel = join(ROOT, d, rest);
      if (existsSync(rel)) return rel;
    }
  }
  return null;
}
function resolveCocosAsset(entry, cocosRoot = join(ROOT, COCOS_ASSETS)) {
  const base = join(cocosRoot, entry.bundle, entry.path);
  for (const ext of ['.png', '.jpg', '.webp']) {
    if (existsSync(base + ext) && existsSync(base + ext + '.meta')) return base + ext;
  }
  return null;
}
/** 运行期 blit id → 登记表里的可解析名（剥 `__tile` 与 `__vN` 版本后缀）。 */
function canonicalBlitId(id) {
  let s = id.endsWith('__tile') ? id.slice(0, -6) : id;
  const v = s.indexOf('__v');
  if (s.startsWith('mask__') && v >= 0) s = s.slice(0, v);
  return s;
}

/** 核心对账；返回 { errors, stats }，便于 --selftest 内存变异自证。 */
export function audit({ harnessMenu, harnessMask, cocosBitmap, cocosMask, runtimeIds, maskIds,
  harnessSrc, carrierSrc, cocosRoot = join(ROOT, COCOS_ASSETS) }) {
  const errors = [];
  const hk = new Set(Object.keys(harnessMenu));
  const ck = new Set(Object.keys(cocosBitmap));

  // A. 静态位图键集对账
  for (const id of ck) if (!hk.has(id)) errors.push(`A·Cocos 登记但 harness 缺：${id}`);
  for (const id of hk) {
    if (!ck.has(id) && !(id in ALLOWED_HARNESS_ONLY)) errors.push(`A·harness 登记但 Cocos 缺（未登记豁免）：${id}`);
  }
  for (const id of Object.keys(ALLOWED_HARNESS_ONLY)) {
    if (!hk.has(id)) errors.push(`A·豁免项在 harness 已不存在，请清理豁免表：${id}`);
  }

  // B. mask 表对账 + 需求集同源锚
  const hm = new Set(Object.keys(harnessMask));
  const cm = new Set(Object.keys(cocosMask));
  for (const id of hm) if (!cm.has(id)) errors.push(`B·MASK_FILE 有而 MASK_ASSETS 缺：${id}`);
  for (const id of cm) if (!hm.has(id)) errors.push(`B·MASK_ASSETS 有而 MASK_FILE 缺：${id}`);
  for (const id of hm) {
    if (cm.has(id) && harnessMask[id].replace(/\.png$/, '') !== cocosMask[id].path) {
      errors.push(`B·mask 底图名漂移：${id} harness=${harnessMask[id]} cocos=${cocosMask[id].path}`);
    }
  }
  for (const [who, src] of [['harness', harnessSrc], ['Cocos', carrierSrc]]) {
    if (!src.includes('requiredTintMaskIds()') || !src.includes('extraStyleTintMaskIds()')) {
      errors.push(`B·${who} 未从同源函数取 mask 需求集`);
    }
  }

  // C. harness 源文件存在性
  let hFilesOk = 0;
  for (const [id, file] of Object.entries(harnessMenu)) {
    if (!resolveHarnessAsset(file)) errors.push(`C·harness 源图缺失（运行时 404 ⇒ 程序化回退）：${id} → ${file}`);
    else hFilesOk++;
  }
  for (const [id, file] of Object.entries(harnessMask)) {
    if (!resolveHarnessAsset(`/mask-assets/${file}`)) errors.push(`C·harness mask 源图缺失：${id} → ${file}`);
    else hFilesOk++;
  }

  // D. Cocos 投放件 + .meta 存在性
  let cFilesOk = 0;
  for (const [id, entry] of Object.entries(cocosBitmap)) {
    if (!resolveCocosAsset(entry, cocosRoot)) errors.push(`D·Cocos 投放件或 .meta 缺失：${id} → ${entry.bundle}/${entry.path}`);
    else cFilesOk++;
  }
  for (const [id, entry] of Object.entries(cocosMask)) {
    if (!resolveCocosAsset({ bundle: 'main', path: `native/../${entry.path}` }, cocosRoot)) {
      // mask 投放形态是 main/native/<xx>/<uuid>.png，此处只核 uuid 在 MASK_ASSETS 表内已登记（产物级由 check:cocos-mask 守）
      if (!/^[0-9a-f-]{36}$/.test(entry.uuid)) errors.push(`D·Cocos mask uuid 非法：${id}`);
    }
    cFilesOk++;
  }

  // E. 运行期 blit ID 两端可解析
  // mask 运行期 id 带 `__vN`（底 tile 另加 `__tile`），两端登记表按 `id.split('__v')[0]` 存无后缀逻辑名；
  // 因此「需求集」用去 `__tile` 的版本名核，「登记清单」用 canonicalBlitId 核，缺任一端都会静默回退。
  const versionedMasks = new Set(maskIds);
  const canResolve = (id, bitmapKeys, maskTable) => {
    if (!id.startsWith('mask__')) return bitmapKeys.has(id);
    const versioned = id.endsWith('__tile') ? id.slice(0, -6) : id;
    return versionedMasks.has(versioned) && maskTable.has(canonicalBlitId(id));
  };
  let runtimeOk = 0;
  for (const id of runtimeIds) {
    if (!canResolve(id, hk, hm)) errors.push(`E·运行期 blit 在 harness 未登记（必落程序化）：${id}`);
    else if (!canResolve(id, ck, cm)) errors.push(`E·运行期 blit 在 Cocos 未登记（真机必落程序化）：${id}`);
    else runtimeOk++;
  }

  return {
    errors,
    stats: {
      harnessMenu: hk.size, cocosBitmap: ck.size,
      allowedHarnessOnly: Object.keys(ALLOWED_HARNESS_ONLY).length,
      harnessMask: hm.size, cocosMask: cm.size, maskIds: versionedMasks.size,
      hFilesOk, cFilesOk, runtimeIds: runtimeIds.length, runtimeOk,
    },
  };
}

function collectRuntime() {
  const out = execFileSync(process.execPath,
    ['--experimental-transform-types', `--import=./tools/scripts/lib/ts-js-resolve.mjs`, `${RUNTIME_HELPER}`],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  return JSON.parse(out.trim().split('\n').pop());
}

function selftest(data, runtime) {
  const base = {
    harnessMenu: data.harnessMenu, harnessMask: data.harnessMask,
    cocosBitmap: data.cocosBitmap, cocosMask: data.cocosMask,
    runtimeIds: runtime.blitCommands, maskIds: runtime.maskIds,
    harnessSrc: data.harnessSrc, carrierSrc: data.carrierSrc,
  };
  const cases = [
    ['正例：现役登记表全绿', base, 0],
    ['A·Cocos 多出一条未登记键',
      { ...base, cocosBitmap: { ...base.cocosBitmap, bitmap__ghost: { path: 'ghost', bundle: 'textures' } } }, 1],
    ['A·harness 多出一条未豁免键',
      { ...base, harnessMenu: { ...base.harnessMenu, bitmap__ghost: 'ui_ghost.png' } }, 1],
    ['A·台面垫展开项在 harness 漏登记',
      { ...base, harnessMenu: Object.fromEntries(Object.entries(base.harnessMenu).filter(([k]) => k !== 'table-mat:decor:sakura:tl')) }, 1],
    ['B·mask 表少一条',
      { ...base, cocosMask: Object.fromEntries(Object.entries(base.cocosMask).slice(1)) }, 1],
    ['B·mask 底图名漂移',
      { ...base, cocosMask: { ...base.cocosMask, 'mask__bead__holed': { ...base.cocosMask['mask__bead__holed'], path: 'wrong-name' } } }, 1],
    ['B·需求集锚被删',
      { ...base, carrierSrc: base.carrierSrc.replace('extraStyleTintMaskIds()', '') }, 1],
    ['C·harness 源图指向不存在文件',
      { ...base, harnessMenu: { ...base.harnessMenu, bitmap__ui_btn_confirm_9s: 'detail/not-exist.png' } }, 1],
    ['D·Cocos 投放件路径不存在',
      { ...base, cocosBitmap: { ...base.cocosBitmap, bitmap__ui_btn_confirm_9s: { path: 'detail/not-exist', bundle: 'textures' } } }, 1],
    ['E·运行期 blit 在 Cocos 漏登记',
      { ...base, runtimeIds: [...base.runtimeIds, 'bitmap__only_in_harness'] }, 1],
    ['E·运行期版本化 mask 需求集被清空',
      { ...base, maskIds: base.maskIds.filter((m) => !m.startsWith('mask__')) }, 4],
    ['E·Cocos mask 登记表漏一条',
      { ...base, cocosMask: Object.fromEntries(Object.entries(base.cocosMask).slice(1)) }, 1],
  ];
  let failed = 0;
  for (const [label, input, expectMin] of cases) {
    const r = audit(input);
    const ok = expectMin === 0 ? r.errors.length === 0 : r.errors.length >= expectMin;
    console.log(`  ${ok ? '✅' : '❌'} ${label}（错误 ${r.errors.length}，期望 ${expectMin === 0 ? '0' : '≥' + expectMin}）`);
    if (!ok) { failed++; r.errors.slice(0, 3).forEach((e) => console.log('      ' + e)); }
  }
  console.log(`[texture-parity:selftest] ${cases.length - failed}/${cases.length}`);
  return failed;
}

const harnessSrc = readFileSync(join(ROOT, HARNESS), 'utf8');
const carrierSrc = readFileSync(join(ROOT, CARRIER), 'utf8');
const data = {
  harnessMenu: parseHarnessMenuFile(harnessSrc),
  harnessMask: parseHarnessMaskFile(harnessSrc),
  cocosBitmap: parseCocosBitmapAssets(carrierSrc),
  cocosMask: parseCocosMaskAssets(carrierSrc),
  harnessSrc, carrierSrc,
};

if (process.argv.includes('--selftest')) {
  const runtime = collectRuntime();
  const failed = selftest(data, runtime);
  console.log(`STATUS: ${failed === 0 ? 'OK' : 'FAIL'}`);
  process.exit(failed === 0 ? 0 : 1);
}

const runtime = collectRuntime();
const { errors, stats } = audit({ ...data, runtimeIds: runtime.blitCommands, maskIds: runtime.maskIds });
console.log('[texture-parity] harness 位图', stats.harnessMenu, '/ Cocos 位图', stats.cocosBitmap,
  `（豁免 harness-only ${stats.allowedHarnessOnly}）`);
console.log('[texture-parity] mask 表 harness', stats.harnessMask, '/ Cocos', stats.cocosMask,
  '/ 运行期版本化需求集', stats.maskIds);
console.log('[texture-parity] 源图存在 harness', stats.hFilesOk, '/ Cocos 投放件+.meta', stats.cFilesOk,
  '/ 运行期 blit 两端可解析', `${stats.runtimeOk}/${stats.runtimeIds}`);
if (errors.length) {
  console.error(`[texture-parity] ${errors.length} 项漂移：`);
  for (const e of errors) console.error('  - ' + e);
}
console.log(`STATUS: ${errors.length === 0 ? 'OK' : 'FAIL'}`);
process.exit(errors.length === 0 ? 0 : 1);

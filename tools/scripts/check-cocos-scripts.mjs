/**
 * Type-check the Cocos project's script copies.
 *
 * WHY THIS EXISTS (2026-09-13 incident): `packages/framework/src` excludes
 * `adapters/cocos/bindings.ts` from its own tsc run (it imports `cc`), and the
 * copies under each game's `cocos/assets/scripts` were never typechecked at
 * all — so a syntax error introduced by a sync shipped straight into the
 * where it broke the whole SystemJS module graph (blank preview). This script
 * closes that hole.
 *
 * The editor-generated `temp/tsconfig.cocos.json` and `temp/declarations` are
 * not committed, so on a clean checkout (CI) there is nothing to check
 * against: we skip loudly instead of failing.
 *
 * Usage:
 *   node tools/scripts/check-cocos-scripts.mjs [--strict]
 *   --strict  exit non-zero when prerequisites are missing (CI with editor).
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const strict = process.argv.includes('--strict');

const gamesDir = join(repoRoot, 'games');
let checked = 0;
let skipped = 0;
let failed = 0;

for (const game of readDirs(gamesDir)) {
  const project = join(gamesDir, game, 'cocos');
  const checkConfig = join(project, 'tsconfig.check.json');
  if (!existsSync(checkConfig)) continue;

  const editorConfig = join(project, 'temp', 'tsconfig.cocos.json');
  const declarations = join(project, 'temp', 'declarations', 'cc.d.ts');
  if (!existsSync(editorConfig) || !existsSync(declarations)) {
    skipped += 1;
    console.log(
      `ℹ️  ${game}: 跳过——编辑器产物缺失（${existsSync(editorConfig) ? '' : 'temp/tsconfig.cocos.json '}${
        existsSync(declarations) ? '' : 'temp/declarations/cc.d.ts'
      }）。在未开过编辑器的干净检出上这是正常的。`,
    );
    continue;
  }

  const tsc = join(repoRoot, 'node_modules', '.bin', 'tsc');
  if (!existsSync(tsc)) {
    console.error('❌ 未找到 node_modules/.bin/tsc，请先 pnpm install。');
    process.exit(1);
  }

  const result = spawnSync(tsc, ['-p', checkConfig, '--noEmit'], {
    cwd: project,
    encoding: 'utf8',
    // 编译错误批量输出时默认 1 MB 缓冲会 ENOBUFS ⇒ `status` 变 null，本门会把它误判成
    // 「类型检查失败」并丢掉真正的错误清单（诊断被缓冲问题顶替）。同族 K-183。
    maxBuffer: 32 * 1024 * 1024,
  });
  checked += 1;
  if (result.status === 0) {
    console.log(`✅ ${game}: Cocos 脚本类型检查通过`);
  } else {
    failed += 1;
    console.error(`❌ ${game}: Cocos 脚本类型检查失败\n${result.stdout ?? ''}`);
  }
}

checkClipHooks();
checkScenes();

if (failed > 0) process.exit(1);
if (checked === 0 && skipped > 0 && strict) {
  console.error('❌ --strict 下不允许跳过：编辑器产物缺失。');
  process.exit(1);
}
console.log(`cocos:check — 检查 ${checked}、跳过 ${skipped}、失败 ${failed}`);

function readDirs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

/**
 * `[WXG-T-1104 补门]` 场景组件卫生（动因 = 2026-12-11 真机事故）。
 *
 * 为什么需要：编辑器把入口脚本组件反复加到同一个节点上并保存后，构建产物里会**原样存活**
 * 多份同类组件（实测 `GameRoot` 带 15 个 `BeadsBootstrap`）。每份都是一个 `Bootstrap`，
 * 各自 `start()` 建自己的节点树 + App + 逐帧循环 ⇒ 一帧重放 15 遍全量绘制 ⇒ 全流程掉到个位数
 * 帧率。而代码侧自举有「已挂则不重挂」守卫，日志里既无报错也无重复挂载提示 ⇒ 人眼看不出来，
 * 只有静态判据兜得住（同族 K-089：守卫必须能红）。
 *
 * 口径：
 *   ① 任何场景里，**同一节点上的同类型自定义脚本组件只允许 1 份**（重复 = 本次事故形态）；
 *   ② beads 起始场景 `Main.scene` 自定义脚本组件**必须为 0**（WXG-T-1104 定案：入口组件由
 *      `BeadsBootstrap.ts` 在 `EVENT_AFTER_SCENE_LAUNCH` 代码挂载，场景不承载脚本组件）。
 *      breakout 起始场景仍带 1 份序列化入口（改它需要编辑器，L1 禁止手改），故②只卡 beads。
 */
function checkScenes() {
  let scanned = 0;
  let badFiles = 0;
  for (const game of readDirs(gamesDir)) {
    const assets = join(gamesDir, game, 'cocos', 'assets');
    if (!existsSync(assets)) continue;
    for (const file of sceneFiles(assets)) {
      let arr;
      try {
        arr = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        continue; // 非法 JSON 不归本门（编辑器产物，另有 L1 纪律）
      }
      scanned += 1;
      // 自定义脚本组件 = `__type__` 是压缩 uuid（不以 `cc.` 开头）且回指某个节点。
      const perNode = new Map();
      for (const obj of arr) {
        const type = obj && obj.__type__;
        if (typeof type !== 'string' || type.startsWith('cc.') || !obj.node) continue;
        const key = `${obj.node.__id__}|${type}`;
        perNode.set(key, (perNode.get(key) || 0) + 1);
      }
      const dup = [...perNode].filter(([, n]) => n > 1);
      const rel = relative(repoRoot, file);
      if (dup.length > 0) {
        failed += 1;
        badFiles += 1;
        for (const [key, n] of dup) {
          const [nodeId, type] = key.split('|');
          console.error(
            `❌ ${rel}: 节点 #${nodeId}（${(arr[Number(nodeId)] && arr[Number(nodeId)]._name) || '?'}）` +
              `上有序列化脚本组件 ${type} 共 ${n} 份（>1）`,
          );
        }
        console.error('   ⇒ 每份都会各自起一条游戏回路并逐帧重放绘制；在编辑器里删到只剩一份并保存。');
      }
      const total = [...perNode.values()].reduce((a, b) => a + b, 0);
      if (total > 0 && rel === join('games', 'beads', 'cocos', 'assets', 'Main.scene')) {
        failed += 1;
        badFiles += 1;
        console.error(
          `❌ ${rel}: 起始场景带 ${total} 个自定义脚本组件，WXG-T-1104 定案要求为 0` +
            '（入口组件由代码在场景启动后挂载）。',
        );
      }
    }
  }
  if (scanned > 0 && badFiles === 0) {
    console.log(`✅ 场景组件卫生：扫描 ${scanned} 个 .scene（无重复脚本组件）`);
  }
}

function sceneFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      if (entry.name.endsWith('.scene')) out.push(join(dir, entry.name));
      continue;
    }
    if (entry.name === 'build' || entry.name === 'temp' || entry.name === 'library') continue;
    out.push(...sceneFiles(join(dir, entry.name)));
  }
  return out;
}

/**
 * `[WXG-T-967]` 逐容器裁切（ADR-0037）**宿主实现**的存在性判据。
 *
 * 为什么需要：`UiScopeTreeHooks.createClip` 与 `UiScopeChannels.group` 缺任一 ⇒
 * `UiScopeTree.enterClip()` 恒返回 false ⇒ 渲染器回落**全局** `clipHost`（菜单走马灯蒙版）
 * 并 `carrier.pushClip()` ⇒ 容器内静态位图腿被劫持进走马灯子树 ⇒ **屏上零像素**
 * （实测：设置弹窗 10 枚厚木 cell 底板 + 图标 + 开关全不可见，而 `menuBitmapReady` 为 true、
 * 载体装载 48/51 正常）。该回归在 harness 上**看不见**（Canvas2D 单画布，无容器通道分层），
 * 只有 Cocos 真产物才露 ⇒ 用静态判据兜住「实现被删 / 被回退」，产物级复查见
 * `node tools/scripts/cocos-settings-shot.mjs`（判读：设置弹窗应有 10 枚底板）。
 */
function checkClipHooks() {
  const file = join(repoRoot, 'packages/framework/src/adapters/cocos/bindings.ts');
  if (!existsSync(file)) return;
  const src = readFileSync(file, 'utf8');
  const need = [
    ['createClip: (key, group', 'UiScopeTreeHooks.createClip 注册'],
    ['private _createClip(', '_createClip 实现'],
    ['blitParent: blitNode, group }', '_createScope 回传 group'],
  ];
  const missing = need.filter(([needle]) => !src.includes(needle)).map(([, label]) => label);
  if (missing.length > 0) {
    failed += 1;
    console.error(`❌ Cocos 逐容器裁切宿主实现缺失：${missing.join(' / ')}`);
    console.error('   ⇒ enterClip 会恒 false，容器内静态位图腿回落全局蒙版（WXG-T-967）。');
  } else {
    console.log('✅ Cocos 逐容器裁切宿主实现齐备（createClip / _createClip / group）');
  }
}

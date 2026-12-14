#!/usr/bin/env node
/**
 * build-cloud-gateway.mjs — 微信云函数 `game-gateway` 一键打包（WXG-T-1202 / TODO-CLD-01）。
 *
 * 用根部已有 esbuild 把 `cloud/gateway/src/wechat-entry.ts` 打成 CJS 单文件：
 *   dist/cloud-gateway/game-gateway/index.js + package.json（wx-server-sdk 保持 external，云端安装）
 * 产物目录 `dist/` 不入仓；`--check` 自检：构建退出码 0、index.js 非空且含 `exports.main`。
 *
 * 用法：
 *   node tools/scripts/build-cloud-gateway.mjs            # 构建
 *   node tools/scripts/build-cloud-gateway.mjs --check    # 构建 + 自检（CI 用）
 *   node tools/scripts/build-cloud-gateway.mjs --stage    # 构建 + 生成开发者工具部署壳工程
 *                                                         #（temp/wx-cloud-deploy/，AppID 仅读本机 .env.local）
 */

import { buildSync } from 'esbuild';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT_DIR = join(ROOT, 'dist', 'cloud-gateway', 'game-gateway');
const OUT_JS = join(OUT_DIR, 'index.js');
const OUT_PKG = join(OUT_DIR, 'package.json');

const PKG_JSON = {
  name: 'game-gateway',
  version: '1.0.0',
  main: 'index.js',
  dependencies: { 'wx-server-sdk': '~2.6.3' },
};

buildSync({
  entryPoints: [join(ROOT, 'cloud', 'gateway', 'src', 'wechat-entry.ts')],
  outfile: OUT_JS,
  bundle: true,
  platform: 'node',
  target: 'node16',
  format: 'cjs',
  external: ['wx-server-sdk'],
});
writeFileSync(OUT_PKG, `${JSON.stringify(PKG_JSON, null, 2)}\n`, 'utf8');
console.log(`✅ 云函数打包：dist/cloud-gateway/game-gateway/{index.js,package.json}`);

if (process.argv.includes('--check')) {
  if (!existsSync(OUT_JS) || statSync(OUT_JS).size === 0) {
    console.error('❌ --check：index.js 缺失或为空');
    process.exit(1);
  }
  // esbuild CJS 导出经 `__export` 注册，⛔ 不出现字面 `exports.main` ⇒ 真 require 断言导出。
  const req = createRequire(import.meta.url);
  let mod = null;
  try {
    mod = req(OUT_JS);
  } catch {
    /* fallthrough to fail */
  }
  if (!mod || typeof mod.main !== 'function') {
    console.error('❌ --check：产物未导出可调用的 main（云函数入口缺失）');
    process.exit(1);
  }
  if (!existsSync(OUT_PKG)) {
    console.error('❌ --check：package.json 缺失');
    process.exit(1);
  }
  console.log(`  ✔ --check：产物 ${(statSync(OUT_JS).size / 1024).toFixed(1)} KB，exports.main 就位`);
}

/** 从仓根 `.env.local` 读单键（无依赖极简解析：跳注释、剥首尾引号）。 */
function readEnvLocalKey(key) {
  const envPath = join(ROOT, '.env.local');
  if (!existsSync(envPath)) return '';
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    if (t.slice(0, eq).trim() !== key) continue;
    return t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
  return '';
}

// --stage：生成微信开发者工具「GUI 上传部署」用最小壳工程（K-260 部署面 + bridge §4：AppID ⛔ 不入仓，
// 只住 temp/ 与本机；壳目录被清后重跑本命令即可再生）。
if (process.argv.includes('--stage')) {
  const appid = readEnvLocalKey('WECHAT_APPID');
  if (!appid) {
    console.error('❌ --stage：.env.local 缺 WECHAT_APPID（壳工程 appid 必须真实，⛔ 测试号/占位）');
    process.exit(1);
  }
  if (!existsSync(OUT_JS) || !existsSync(OUT_PKG)) {
    console.error('❌ --stage：dist 产物缺失 ⇒ 先完成打包');
    process.exit(1);
  }
  const shellDir = join(ROOT, 'temp', 'wx-cloud-deploy');
  const fnDir = join(shellDir, 'cloudfunctions', 'game-gateway');
  mkdirSync(fnDir, { recursive: true });
  copyFileSync(OUT_JS, join(fnDir, 'index.js'));
  copyFileSync(OUT_PKG, join(fnDir, 'package.json'));
  writeFileSync(
    join(shellDir, 'project.config.json'),
    `${JSON.stringify(
      {
        description: '云函数部署壳工程（temp/ 不入仓）：仅用于微信开发者工具 GUI 上传 game-gateway',
        appid,
        projectname: 'wx-cloud-deploy-shell',
        compileType: 'game',
        cloudfunctionRoot: 'cloudfunctions/',
        libVersion: 'widelyUsed',
        setting: { urlCheck: false, es6: false, enhance: false, minified: false },
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  writeFileSync(
    join(shellDir, 'game.js'),
    '// 部署壳占位入口（compileType=game 要求存在 game.js）：本工程只用于云函数上传，不运行。\n',
    'utf8',
  );
  console.log(
    '✅ 部署壳：temp/wx-cloud-deploy/ ⇒ 微信开发者工具导入该目录，右键 cloudfunctions/game-gateway →「上传并部署：云端安装依赖」',
  );
}

#!/usr/bin/env node
/**
 * serve-harness.mjs — build and serve the browser dev harness.
 *
 * Zero runtime dependencies on purpose: it shells out to the repo's own `tsc`
 * (already a devDependency) to emit ES modules, then serves `dev/harness` with a
 * ~120-line static file server. No bundler, no dev-server framework.
 *
 * The emitted JS is plain ESM, so the browser resolves everything natively. The
 * only indirection is the `@wxgame/framework` bare specifier, which
 * `dev/harness/index.html` maps through an `<script type="importmap">`.
 *
 * USAGE
 *   node tools/scripts/serve-harness.mjs                 # build, then serve
 *   node tools/scripts/serve-harness.mjs --port 3000
 *   node tools/scripts/serve-harness.mjs --no-build      # serve what is on disk
 *   node tools/scripts/serve-harness.mjs --build-only    # compile and exit
 */

import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..', '..');
const HARNESS_DIR = join(ROOT, 'dev', 'harness');
const DIST_DIR = join(HARNESS_DIR, 'dist');
const TSCONFIG = join(ROOT, 'tsconfig.harness.json');

// ───────────────────────────────────────────────────────────────────── options

const argv = process.argv.slice(2);
const hasFlag = (flag) => argv.includes(flag);

function argValue(flag, fallback) {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}

const PORT = Number(argValue('--port', process.env['PORT'] ?? 4173));
const SYNC_SCRIPT = join(ROOT, 'tools', 'scripts', 'sync-framework-to-cocos.mjs');

/**
 * 主页（及全部玩法）只有 `games/<game>/src` 一份。harness 直接编译它；
 * Cocos 只编译 `cocos/assets/scripts/` 里的物理拷贝。每次起 harness 顺手把拷贝刷齐，
 * 避免只改了浏览器、编辑器里还是旧主页。
 */
function syncCocosMirror() {
  console.log('🔁 syncing Cocos mirror ← games/*/src …');
  const result = spawnSync(process.execPath, [SYNC_SCRIPT], { cwd: ROOT, stdio: 'inherit' });
  if (result.error) {
    console.error(`❌ could not sync Cocos mirror: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/**
 * `[WXG-T-226 EP12-B3]` / `[WXG-T-280]` **只读资源前缀映射**（⛔ 不复制文件 ⇒ 无副本漂移）。
 *
 * 白名单表（前缀 → 仓内真源目录）：
 * - `/mask-assets/*`   ⇒ `tools/mask-preview/cocos-assets/*`（4 张定稿 tint mask）
 * - `/menu-assets/*`   ⇒ `games/beads/design/art/final/assets/menu/*`（主菜单定稿位图；WXG-T-576 起按用途分子目录 + `@2x` 后缀，URL 需带子目录，映射根不变）
 * - `/level-assets/*`  ⇒ `games/beads/design/levels/assets/*`（Boss 原图）
 * - `/powerup-assets/*` ⇒ `games/beads/design/art/final/assets/powerup/*`（道具框图 / 图标）
 * - `/detail-assets/*` ⇒ `games/beads/design/art/final/assets/detail/*`（关卡详情木牌 / 开始钮 / 星）
 * - `/play-assets/*`   ⇒ `games/beads/design/art/final/assets/play/*`（`[WXG-T-1294]` 包 D1/D2 暖木演出 4 件）
 *
 * 存在的理由：harness 的静态服务**只服务 `dev/harness/`**（见 `resolveTarget` 的目录守卫），
 * 而产物真源在别处 ⇒ 不映射就 fetch 不到。⛔ 只读、只这条前缀、⛔ 不得用于任意目录
 * （映射表是白名单，不是「再开放一个根」）。
 */
const ASSET_MAPS = [
  // `[WXG-T-1335 P3-C4]` 器物匠艺 4 款 tint mask 只在 Cocos 投放目录 `mainres`（⛔ 零复制 PNG）⇒ 主根未命中时回退 mainres。
  { prefix: '/mask-assets/', dir: join(ROOT, 'tools', 'mask-preview', 'cocos-assets'),
    fallbacks: [
      join(ROOT, 'games', 'beads', 'cocos', 'assets', 'mainres'),
      join(ROOT, 'games', 'beads', 'cocos', 'assets', 'textures'),
    ] },
  // `[WXG-T-1061]` v1 存档回退根：裸名缺图腿共用件（ui_btn_wood_9s / ui_btn_paper_9s / ui_menu_beam）
  // 现役目录已无（仅 final/v1 存档，Cocos 投放件同源），主根未命中时逐回退根再试 ⇒ 消 harness 3 个 404。
  { prefix: '/menu-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'assets', 'menu'),
    fallbacks: [join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'v1', 'assets', 'menu')] },
  { prefix: '/level-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'levels', 'assets') },
  // `[WXG-T-601]` 关卡详情道具框图（`design/art/final/assets/powerup/tiles/*_tile.png`）。
  { prefix: '/powerup-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'assets', 'powerup') },
  // `[WXG-T-602]` 关卡详情弹窗四件（木牌 / 开始钮 / 实心星 / 空心星）。
  { prefix: '/detail-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'assets', 'detail') },
  // `[WXG-T-1294 · spec §3.5 P2-1]` 包 D1/D2 暖木演出切图（心流牌 / 新纪录徽章 / 亚麻卷帘）。
  { prefix: '/play-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'assets', 'play') },
  // `[WXG-T-1334 · P3-B2]` 咪豆双套 3 姿态（`design/art/final/assets/cat/style{2,5}/cat_midou_*.png`）。
  { prefix: '/cat-assets/', dir: join(ROOT, 'games', 'beads', 'design', 'art', 'final', 'assets', 'cat') },
  // `[WXG-T-1201]` BGM 音频分包路径映射（`subpackages/audio/bgm_*.mp3` → `games/beads/audio/*`）。
  { prefix: '/subpackages/audio/', dir: join(ROOT, 'games', 'beads', 'audio') },
  // GPU VFX 双主题合图与清单只读映射（与 Cocos `bundles/vfx-*` 同源，零副本）。
  { prefix: '/vfx-assets/', dir: join(ROOT, 'games', 'beads', 'cocos', 'assets', 'bundles') },
  // Cocos 投放纹理只读映射（台面垫 V2.1 18 张 + L2 灰阶染色底图 + 仅落 Cocos 的 UI 件，与真机同源、零副本）。
  { prefix: '/cocos-textures/', dir: join(ROOT, 'games', 'beads', 'cocos', 'assets', 'textures') },
];
const HOST = argValue('--host', '127.0.0.1');
const SKIP_BUILD = hasFlag('--no-build');
const BUILD_ONLY = hasFlag('--build-only');

// ─────────────────────────────────────────────────────────────────────── build

/** Locate a usable `tsc`: the workspace copies first, then npx as a last resort. */
function findTsc() {
  const candidates = [
    join(ROOT, 'packages', 'framework', 'node_modules', '.bin', 'tsc'),
    join(ROOT, 'games', 'breakout', 'node_modules', '.bin', 'tsc'),
    join(ROOT, 'node_modules', '.bin', 'tsc'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function build() {
  if (!existsSync(TSCONFIG)) {
    console.error(`❌ missing ${TSCONFIG}`);
    process.exit(1);
  }

  const tsc = findTsc();
  const command = tsc ?? 'npx';
  const args = tsc ? ['-p', TSCONFIG] : ['tsc', '-p', TSCONFIG];

  console.log(`🔨 compiling harness (${tsc ? 'local tsc' : 'npx tsc'})…`);
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' });

  if (result.error) {
    console.error(`❌ could not run tsc: ${result.error.message}`);
    console.error('   tip: run `pnpm install` in the repo root first.');
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error('❌ harness build failed — fix the TypeScript errors above.');
    process.exit(result.status ?? 1);
  }

  const entry = join(DIST_DIR, 'dev', 'harness', 'main.js');
  if (!existsSync(entry)) {
    console.error(`❌ build produced no entry point at ${entry}`);
    process.exit(1);
  }
  console.log('✅ build ok');
}

syncCocosMirror();
if (!SKIP_BUILD) build();
if (BUILD_ONLY) {
  process.exit(0);
}

// ────────────────────────────────────────────────────────────────────── server

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Resolve a request path to a real file inside `dev/harness`.
 * Returns `null` on traversal attempts or when nothing matches.
 */
function resolveTarget(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);

  // `[WXG-T-226 / WXG-T-280]` 只读映射前缀（白名单表逐条，目录守卫不变；主根未命中逐回退根）
  for (const { prefix, dir, fallbacks } of ASSET_MAPS) {
    if (decoded.startsWith(prefix)) {
      const rel = normalize(decoded.slice(prefix.length)).replace(/^([/\\])+/, '');
      if (rel === '') return null;
      for (const root of [dir, ...(fallbacks ?? [])]) {
        const mapped = join(root, rel);
        // 目录守卫：解析后必须仍在映射根内
        if (mapped !== root && !mapped.startsWith(root + sep)) continue;
        if (existsSync(mapped) && statSync(mapped).isFile()) return mapped;
      }
      return null;
    }
  }

  const relative = normalize(decoded).replace(/^([/\\])+/, '');
  let target = join(HARNESS_DIR, relative);

  // Directory traversal guard: the resolved path must stay under the harness dir.
  if (target !== HARNESS_DIR && !target.startsWith(HARNESS_DIR + sep)) return null;

  if (existsSync(target) && statSync(target).isDirectory()) {
    target = join(target, 'index.html');
  }
  if (!existsSync(target) || !statSync(target).isFile()) return null;
  return target;
}

const server = createServer((req, res) => {
  const urlPath = req.url ?? '/';
  const target = resolveTarget(urlPath === '/' ? '/index.html' : urlPath);

  if (!target) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(
      `404 ${urlPath}\n\n` +
        (urlPath.startsWith('/dist')
          ? 'The compiled harness is missing. Run without --no-build to compile it.\n'
          : ''),
    );
    return;
  }

  const type = MIME[extname(target).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, {
    'content-type': type,
    // Sources are recompiled on every run; never let the browser cache them.
    'cache-control': 'no-store',
  });
  createReadStream(target).pipe(res);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`❌ port ${PORT} is already in use — try --port ${PORT + 1}`);
    process.exit(1);
  }
  throw error;
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}/`;
  console.log('');
  console.log(`🎮 Breakout harness → ${url}`);
  console.log('   ←/→ 或拖拽移动挡板 · 空格 发球/重试 · 1–5 跳关');
  console.log('   Ctrl+C 停止');
  console.log('');
});

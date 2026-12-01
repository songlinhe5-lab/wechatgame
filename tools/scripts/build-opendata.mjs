#!/usr/bin/env node
/**
 * Bundle a game's open-data subdomain into a single IIFE and declare it in the
 * built `game.json` (ADR-0035 §5.2 S-5b).
 *
 * WeChat requires exactly one JS entry inside the `openDataContext` directory.
 * Source stays TypeScript under `games/<game>/opendata/src/`; the bundle is a
 * build artifact and is never committed (`games/<game>/cocos/build/` is ignored).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function bundleOpenData({ gameDir, productDir }) {
  const entry = join(gameDir, 'opendata', 'src', 'index.ts');
  if (!existsSync(entry)) return false;
  const outDir = join(productDir, 'opendata');
  mkdirSync(outDir, { recursive: true });
  const { build } = await import('esbuild');
  await build({
    entryPoints: [entry],
    outfile: join(outDir, 'index.js'),
    bundle: true,
    format: 'iife',
    platform: 'neutral',
    target: 'es2017',
    minify: true,
    legalComments: 'none',
    logLevel: 'silent',
  });
  return true;
}

/** Idempotent: only touches the `openDataContext` key on the built game.json. */
export function patchOpenDataContext(productDir) {
  const cfgPath = join(productDir, 'game.json');
  let cfg = {};
  try {
    if (existsSync(cfgPath)) cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch {
    console.error('  ❌ game.json 解析失败 ⇒ 未写入 openDataContext（好友榜不会加载）');
    return false;
  }
  cfg.openDataContext = 'opendata';
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 4));
  return true;
}

async function main(argv) {
  const arg = (name, fallback) => {
    const hit = argv.find((v) => v.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : fallback;
  };
  const gameDir = resolve(arg('game', 'games/beads'));
  const productDir = resolve(arg('product', join(gameDir, 'cocos/build/wechatgame')));
  const built = await bundleOpenData({ gameDir, productDir });
  if (!built) {
    console.log(`opendata: ${gameDir} 无 opendata/src/index.ts ⇒ 跳过`);
    return;
  }
  patchOpenDataContext(productDir);
  console.log(`opendata: → ${join(productDir, 'opendata/index.js')} + game.json.openDataContext`);
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) await main(process.argv.slice(2));

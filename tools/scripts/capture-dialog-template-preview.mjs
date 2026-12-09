#!/usr/bin/env node
/**
 * capture-dialog-template-preview.mjs — WXG-T-1218 Track 2
 *
 * 启动本地 harness 服务，用 Playwright (750×1334, DPR=1) 访问
 * `?game=beads&dialogPreview=<preset>&chrome=0`，等待真实木牌位图加载并渲染首帧
 * （`window.__beads.dialogPreview.ready === true`），导出 7 张审图 PNG 至
 * gitignored `temp/dialog-template-preview/<preset>.png`。
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const OUT_DIR = join(ROOT, 'temp', 'dialog-template-preview');

const PRESETS = [
  'tall-0',
  'tall-2',
  'medium-2',
  'medium-3',
  'short-404',
  'short-404-framed',
  'short-404-light',
];

// ── playwright 解析（对齐 cocos-vision-shot.mjs 多候选 + bare import 回退）
const cands = [
  process.env.WXG_PLAYWRIGHT_MODULES,
  join(homedir(), '.workbuddy/binaries/node/workspace/node_modules'),
  join(homedir(), '.codebuddy/binaries/node/workspace/node_modules'),
  join(ROOT, 'node_modules'),
].filter(Boolean);

let playwright = null;
const errs = [];
for (const c of cands) {
  try {
    playwright = createRequire(join(c, 'package.json'))('playwright');
    break;
  } catch (e) {
    errs.push(`${c}: ${String(e.message).slice(0, 80)}`);
  }
}
if (!playwright) {
  try {
    playwright = (await import('playwright')).default ?? (await import('playwright'));
  } catch (e) {
    errs.push(`bare: ${String(e.message).slice(0, 80)}`);
  }
}
if (!playwright) {
  console.error(`❌ playwright 不可解析：\n  ${errs.join('\n  ')}`);
  process.exit(3);
}

async function getFreePort() {
  return new Promise((res, rej) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', rej);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4173;
      srv.close(() => res(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(url);
      if (resp.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for harness server at ${url}`);
}

mkdirSync(OUT_DIR, { recursive: true });

const port = await getFreePort();
const baseUrl = `http://127.0.0.1:${port}`;
const serverProc = spawn(
  process.execPath,
  [join(ROOT, 'tools', 'scripts', 'serve-harness.mjs'), '--port', String(port)],
  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
);

let serverLogs = '';
serverProc.stdout?.on('data', (d) => { serverLogs += d.toString(); });
serverProc.stderr?.on('data', (d) => { serverLogs += d.toString(); });

function findFallbackChromiumExecutable() {
  const cacheDir = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  if (existsSync(cacheDir)) {
    for (const entry of readdirSync(cacheDir)) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const p = join(cacheDir, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
        if (existsSync(p)) return p;
      }
    }
  }
  const chromeApp = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (existsSync(chromeApp)) return chromeApp;
  return undefined;
}

let browser = null;
try {
  await waitForServer(`${baseUrl}/index.html`, 25000);

  const { chromium } = playwright;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (launchErr) {
    const executablePath = findFallbackChromiumExecutable();
    if (!executablePath) throw launchErr;
    browser = await chromium.launch({ headless: true, executablePath });
  }
  const context = await browser.newContext({
    viewport: { width: 750, height: 1334 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  for (const preset of PRESETS) {
    const targetUrl = `${baseUrl}/?game=beads&dialogPreview=${preset}&chrome=0`;
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => Boolean(window.__beads?.dialogPreview?.ready === true),
      null,
      { timeout: 15000 },
    );
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const outPath = join(OUT_DIR, `${preset}.png`);
    await page.screenshot({ path: outPath });
    if (!existsSync(outPath) || statSync(outPath).size === 0) {
      throw new Error(`Screenshot missing or empty: ${outPath}`);
    }
    console.log(`📸 ${preset}.png (${statSync(outPath).size} bytes)`);
  }

  if (consoleErrors.length > 0) {
    throw new Error(`Page errors during capture:\n${consoleErrors.join('\n')}`);
  }
  console.log(`✅ 全部 ${PRESETS.length} 张 750×1334 实图已导出至 ${OUT_DIR}`);
} catch (err) {
  console.error('❌ 截图失败:', err);
  if (serverLogs) console.error('--- serve-harness logs ---\n' + serverLogs);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  serverProc.kill('SIGTERM');
}

#!/usr/bin/env node
/**
 * Harness vs Cocos 3.8.8 (web-mobile) GPU 光效双端录屏对比脚本（零第三方依赖）。
 *
 * 用法（在 macOS 本机终端运行，需有 Chrome、ffmpeg 与 Cocos Creator 3.8.8）：
 *   node tools/scripts/record-vfx-compare.mjs [--rebuild] [--out=<dir>]
 *
 * 输出目录默认：dev/harness/preview/vfx-compare/
 *   - harness-vfx.mp4                 （Harness Canvas2D 光效录屏，30fps）
 *   - cocos-vfx.mp4                   （Cocos 3.8.8 WebGL 光效录屏，30fps）
 *   - vfx-compare-side-by-side.mp4    （左 Harness / 右 Cocos 同步并排对比视频）
 *   - vfx-compare-keyframes-classic.png （classic 主题 6 场景关键帧左右拼图）
 *   - vfx-compare-keyframes-sakura.png  （window-sakura 主题 3 场景关键帧左右拼图）
 *   - compare-report.json             （双端采集帧率、峰值粒子/池占用、错误汇总）
 */

import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, waitFor } from './lib/cdp-client.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const PRODUCT = join(ROOT, 'games', 'beads', 'cocos', 'build', 'web-mobile');
const CHROME_PATH =
  process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

const argv = process.argv.slice(2);
const FORCE_REBUILD = argv.includes('--rebuild');
const outArg = argv.find((a) => a.startsWith('--out='));
const OUT_DIR = outArg
  ? resolve(outArg.split('=').slice(1).join('='))
  : join(ROOT, 'dev', 'harness', 'preview', 'vfx-compare');

const WIDTH = 750;
const HEIGHT = 1334;
const TOTAL_DURATION_MS = 12300;

/**
 * 确定性双端光效脚本（Harness 与 Cocos 逐事件、逐时间戳完全一致）。
 * 所有坐标均为 750×1334 设计坐标，经两端相同的 `vfx:emit` 事件总线派发。
 */
function makeBaseEvent(overrides) {
  return {
    kind: 'impact',
    x: 0,
    y: 0,
    toX: 0,
    toY: 0,
    cellSize: 30,
    colorHex: '#FFFFFF',
    tier: 0,
    stage: 0,
    durationMs: 0,
    powerupKind: '',
    rectX: 0,
    rectY: 0,
    rectW: 0,
    rectH: 0,
    anchorRow: -1,
    anchorCol: -1,
    radiusPx: 0,
    beadCount: 0,
    freezeSec: 0,
    ...overrides,
  };
}

const TIMELINE = [
  // ── Classic 主题 ──
  {
    atMs: 250,
    label: 'classic-impact',
    captureOffsetMs: 140,
    action: 'emit',
    ev: makeBaseEvent({ kind: 'impact', x: 375, y: 660, colorHex: '#F27D63', durationMs: 420 }),
  },
  {
    atMs: 1000,
    label: 'classic-combo4',
    captureOffsetMs: 220,
    action: 'emit',
    ev: makeBaseEvent({ kind: 'combo', x: 375, y: 640, tier: 4, colorHex: '#F3B65B', durationMs: 520 }),
  },
  {
    atMs: 1900,
    label: 'classic-windowRestore',
    captureOffsetMs: 260,
    action: 'emit',
    ev: makeBaseEvent({
      kind: 'powerup-sweep',
      powerupKind: 'windowRestore',
      rectX: 7,
      rectY: 7,
      rectW: 10,
      rectH: 10,
      durationMs: 650,
    }),
  },
  {
    atMs: 2900,
    label: 'classic-randomRestore',
    captureOffsetMs: 240,
    action: 'emit',
    ev: makeBaseEvent({
      kind: 'powerup-sweep',
      powerupKind: 'randomRestore',
      anchorRow: 11,
      anchorCol: 11,
      radiusPx: 5,
      durationMs: 620,
    }),
  },
  {
    atMs: 3900,
    label: 'classic-trayRestore',
    captureOffsetMs: 240,
    action: 'emit',
    ev: makeBaseEvent({
      kind: 'powerup-sweep',
      powerupKind: 'trayRestore',
      anchorRow: 11,
      anchorCol: 11,
      durationMs: 560,
    }),
  },
  {
    atMs: 4850,
    label: 'classic-hourglass',
    captureOffsetMs: 360,
    action: 'emit',
    ev: makeBaseEvent({
      kind: 'powerup-sweep',
      powerupKind: 'hourglass',
      x: 615,
      y: 1170,
      toX: 375,
      toY: 160,
      freezeSec: 15,
      durationMs: 680,
    }),
  },
  {
    atMs: 6100,
    label: 'classic-iron-s1',
    action: 'emit',
    ev: makeBaseEvent({ kind: 'iron-finale', x: 375, y: 660, stage: 1, durationMs: 420 }),
  },
  {
    atMs: 6550,
    label: 'classic-iron-s2',
    action: 'emit',
    ev: makeBaseEvent({ kind: 'iron-finale', x: 375, y: 660, stage: 2, durationMs: 420 }),
  },
  {
    atMs: 7050,
    label: 'classic-victory',
    captureOffsetMs: 320,
    action: 'emit',
    ev: makeBaseEvent({ kind: 'victory-finale', x: 375, y: 620, durationMs: 1100 }),
  },
  // ── 切换到 window-sakura 主题 ──
  {
    atMs: 8400,
    label: 'switch-sakura',
    action: 'theme',
    themeId: 'window-sakura',
  },
  {
    atMs: 9000,
    label: 'sakura-windowRestore',
    captureOffsetMs: 260,
    action: 'emit',
    ev: makeBaseEvent({
      kind: 'powerup-sweep',
      powerupKind: 'windowRestore',
      rectX: 7,
      rectY: 7,
      rectW: 10,
      rectH: 10,
      durationMs: 650,
    }),
  },
  {
    atMs: 10000,
    label: 'sakura-randomRestore',
    captureOffsetMs: 240,
    action: 'emit',
    ev: makeBaseEvent({
      kind: 'powerup-sweep',
      powerupKind: 'randomRestore',
      anchorRow: 11,
      anchorCol: 11,
      radiusPx: 5,
      durationMs: 620,
    }),
  },
  {
    atMs: 11000,
    label: 'sakura-victory',
    captureOffsetMs: 340,
    action: 'emit',
    ev: makeBaseEvent({ kind: 'victory-finale', x: 375, y: 620, durationMs: 1100 }),
  },
];

function newestMtime(dir) {
  let newest = 0;
  if (!existsSync(dir)) return newest;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) newest = Math.max(newest, newestMtime(p));
    else if (/\.(ts|js|json|effect|mtl|png)$/.test(e.name)) {
      newest = Math.max(newest, statSync(p).mtimeMs);
    }
  }
  return newest;
}

function ensureBuildsFresh() {
  if (!existsSync(join(ROOT, 'dev', 'harness', 'dist', 'dev', 'harness', 'main.js'))) {
    console.log('🔨 Harness dist 缺失，先构建 harness…');
    const r = spawnSync('pnpm', ['run', 'harness:build'], { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
  const bundleJs = join(PRODUCT, 'assets', 'main', 'index.js');
  const hasVfxClassic = existsSync(join(PRODUCT, 'assets', 'vfx-classic'));
  const hasVfxSakura = existsSync(join(PRODUCT, 'assets', 'vfx-sakura'));
  const srcNewest = Math.max(
    newestMtime(join(ROOT, 'games', 'beads', 'cocos', 'assets', 'scripts', 'vfx')),
    newestMtime(join(ROOT, 'games', 'beads', 'cocos', 'assets', 'bundles')),
  );
  const prodMtime = existsSync(bundleJs) ? statSync(bundleJs).mtimeMs : 0;
  const needCocosBuild = FORCE_REBUILD || !hasVfxClassic || !hasVfxSakura || prodMtime < srcNewest;

  if (needCocosBuild) {
    console.log('🔨 Cocos web-mobile 产物缺失或陈旧，正在重建…');
    const r = spawnSync('pnpm', ['--filter', '@wxgame/beads', 'run', 'build:cocos:web'], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, COCOS_NO_SANDBOX: '1' },
    });
    if (r.status !== 0) process.exit(r.status ?? 1);
    if (!existsSync(join(PRODUCT, 'assets', 'vfx-classic'))) {
      console.error('❌ 构建后仍未发现 games/beads/cocos/build/web-mobile/assets/vfx-classic，请检查 Cocos CLI 日志。');
      process.exit(1);
    }
  } else {
    console.log('✅ Cocos web-mobile 产物已是最新（含 vfx-classic / vfx-sakura）');
  }
}

function startStaticServer(rootDir) {
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.bin': 'application/octet-stream',
    '.plist': 'application/xml',
    '.wasm': 'application/wasm',
    '.mp3': 'audio/mpeg',
  };
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const u = decodeURIComponent((req.url ?? '/').split('?')[0]);
      let file = join(rootDir, u === '/' ? 'index.html' : u);
      if (!file.startsWith(rootDir)) { res.writeHead(403); res.end(); return; }
      if (!existsSync(file) || statSync(file).isDirectory()) file = join(rootDir, 'index.html');
      try {
        res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
        res.end(readFileSync(file));
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, port: addr.port });
    });
  });
}

function startHarnessServer(port) {
  return new Promise((resolveProc, rejectProc) => {
    const proc = spawn(
      process.execPath,
      [join(ROOT, 'tools', 'scripts', 'serve-harness.mjs'), '--no-build', '--port', String(port)],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let settled = false;
    const onData = (chunk) => {
      const text = chunk.toString('utf8');
      if (!settled && (text.includes('http://') || text.includes(String(port)))) {
        settled = true;
        resolveProc(proc);
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('exit', (code) => {
      if (!settled) rejectProc(new Error(`serve-harness 提前退出 (${code})`));
    });
    setTimeout(() => {
      if (!settled) { settled = true; resolveProc(proc); }
    }, 2000);
  });
}

async function recordHost({ name, url, debugPort, waitReadyExpr, diagExpr, setupExpr, emitExpr, switchThemeExpr, statsExpr }) {
  const profileDir = mkdtempSync(join(tmpdir(), `vfx-cmp-${name}-`));
  const framesDir = mkdtempSync(join(tmpdir(), `vfx-frames-${name}-`));
  const pageErrors = [];
  const { cdp, chrome, ws } = await launchChrome({
    chromePath: CHROME_PATH,
    port: debugPort,
    profileDir,
    width: WIDTH,
    height: HEIGHT,
  });

  const frames = [];
  const onWsMsg = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Page.screencastFrame') {
      const p = msg.params;
      const recvMs = Date.now();
      const tsMs = p.metadata?.timestamp ? p.metadata.timestamp * 1000 : recvMs;
      frames.push({ tsMs, recvMs, data: p.data });
      cdp.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const det = msg.params?.exceptionDetails;
      const desc = det?.exception?.description ?? det?.text ?? 'exception';
      pageErrors.push(String(desc).slice(0, 240));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      const txt = (msg.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
      pageErrors.push(`[console.error] ${txt.slice(0, 180)}`);
    }
  };
  ws.addEventListener('message', onWsMsg);

  let peakParticles = 0;
  let peakPool = 0;
  let lastStats = null;
  let startMs = 0;

  try {
    console.log(`\n🎬 [${name}] 打开 ${url}`);
    await cdp.send('Page.navigate', { url });
    try {
      await waitFor(cdp, waitReadyExpr, 35000, `${name} 启动并完成 VFX 预热`);
    } catch (waitErr) {
      if (diagExpr) {
        const diag = await cdp.eval(diagExpr).catch((e) => ({ diagErr: String(e) }));
        console.error(`  🔍 [${name}] 超时诊断:`, JSON.stringify(diag), 'pageErrors:', pageErrors.slice(0, 5));
      }
      throw waitErr;
    }
    await cdp.eval(setupExpr);
    await sleep(400);

    console.log(`  ▶ [${name}] 页面就绪，开始录制 ${(TOTAL_DURATION_MS / 1000).toFixed(1)}s 光效时间轴…`);
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 92,
      maxWidth: WIDTH,
      maxHeight: HEIGHT,
      everyNthFrame: 1,
    });
    startMs = Date.now();
    await sleep(120);

    for (const step of TIMELINE) {
      const wait = step.atMs - (Date.now() - startMs);
      if (wait > 0) await sleep(wait);
      if (step.action === 'emit') {
        await cdp.eval(emitExpr(step.ev));
      } else if (step.action === 'theme') {
        await cdp.eval(switchThemeExpr(step.themeId));
        await waitFor(cdp, waitReadyExpr, 10000, `${name} 切换主题 ${step.themeId}`);
      }
      const st = await cdp.eval(statsExpr).catch(() => null);
      if (st) {
        lastStats = st;
        if (st.activeParticles > peakParticles) peakParticles = st.activeParticles;
        if (st.poolInUse > peakPool) peakPool = st.poolInUse;
      }
    }

    const tailWait = TOTAL_DURATION_MS - (Date.now() - startMs);
    if (tailWait > 0) await sleep(tailWait);

    await cdp.send('Page.stopScreencast');
    await sleep(150);
  } finally {
    ws.removeEventListener('message', onWsMsg);
    try { ws.close(); } catch { /* ignore */ }
    const exited = new Promise((r) => chrome.once('exit', r));
    try { chrome.kill('SIGTERM'); } catch { /* ignore */ }
    await Promise.race([exited, sleep(1500)]);
    try { chrome.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(150);
    try { rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }); } catch { /* ignore */ }
  }

  if (frames.length < 5) {
    rmSync(framesDir, { recursive: true, force: true });
    throw new Error(`[${name}] 录屏帧数过少 (${frames.length})，请检查页面是否渲染正常`);
  }

  // 直接使用与 TIMELINE 同一套 Date.now() 时钟的 recvMs - startMs，避免 dirtyGate 静态首帧携带录制前的陈旧 tsMs 导致整段偏移
  const tMsList = [];
  for (let i = 0; i < frames.length; i++) {
    const rel = Math.max(0, frames[i].recvMs - startMs);
    const prev = i > 0 ? tMsList[i - 1] : -8;
    tMsList.push(Math.max(prev + 8, rel));
  }
  const concatLines = [];
  const indexedFrames = [];
  for (let i = 0; i < frames.length; i++) {
    const fname = `f_${String(i).padStart(5, '0')}.jpg`;
    const fpath = join(framesDir, fname);
    writeFileSync(fpath, Buffer.from(frames[i].data, 'base64'));
    const relMs = tMsList[i];
    const startT = i === 0 ? 0 : relMs;
    const endT = i + 1 < frames.length ? tMsList[i + 1] : Math.max(relMs + 33, TOTAL_DURATION_MS);
    const durSec = Math.max(0.008, (endT - startT) / 1000);
    concatLines.push(`file '${fpath}'`);
    concatLines.push(`duration ${durSec.toFixed(4)}`);
    indexedFrames.push({ relMs, fpath });
  }
  concatLines.push(`file '${indexedFrames[indexedFrames.length - 1].fpath}'`);
  const concatFile = join(framesDir, 'frames.txt');
  writeFileSync(concatFile, concatLines.join('\n'), 'utf8');

  const outMp4 = join(OUT_DIR, `${name}-vfx.mp4`);
  const enc = spawnSync(
    FFMPEG,
    [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', concatFile,
      '-vf', `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2,fps=30`,
      '-t', (TOTAL_DURATION_MS / 1000).toFixed(2),
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '20',
      outMp4,
    ],
    { stdio: 'pipe' },
  );
  if (enc.status !== 0) {
    console.error(enc.stderr?.toString('utf8'));
    throw new Error(`[${name}] ffmpeg 编码失败`);
  }

  // 提取关键帧供人眼/多模态直接核对
  const keyframes = {};
  for (const step of TIMELINE) {
    if (step.captureOffsetMs == null) continue;
    const targetMs = step.atMs + step.captureOffsetMs;
    let best = indexedFrames[0];
    let bestDiff = Infinity;
    for (const f of indexedFrames) {
      const d = Math.abs(f.relMs - targetMs);
      if (d < bestDiff) { bestDiff = d; best = f; }
    }
    const kfOut = join(OUT_DIR, `kf-${name}-${step.label}.jpg`);
    writeFileSync(kfOut, readFileSync(best.fpath));
    keyframes[step.label] = { file: kfOut, deltaMs: Math.round(best.relMs - targetMs) };
  }

  rmSync(framesDir, { recursive: true, force: true });
  const fps = Math.round((frames.length / (TOTAL_DURATION_MS / 1000)) * 10) / 10;
  console.log(`✅ [${name}] 录制完成：${frames.length} 帧 (~${fps}fps)，peakParticles=${peakParticles}，peakPool=${peakPool}`);
  return { name, outMp4, frames: frames.length, fps, peakParticles, peakPool, lastStats, keyframes, pageErrors };
}

function buildSideBySideVideo(harnessMp4, cocosMp4, outMp4, outSlowMp4) {
  console.log('\n🎞️  合成左右并排对比视频（1x + 0.5x 慢放）…');
  // 底部事件标注条：在每个事件窗口显示当前光效名称
  const eventDraws = TIMELINE.map((step, idx) => {
    const t0 = (step.atMs / 1000).toFixed(2);
    const nextAt = idx + 1 < TIMELINE.length ? TIMELINE[idx + 1].atMs : TOTAL_DURATION_MS;
    const t1 = (nextAt / 1000).toFixed(2);
    const txt = step.label.replace(/:/g, '\\:');
    return `drawtext=text='${txt}':fontcolor=yellow:fontsize=24:x=(w-text_w)/2:y=922:enable='between(t,${t0},${t1})'`;
  });
  const filter = [
    '[0:v]scale=540:960,drawbox=x=0:y=0:w=540:h=44:color=black@0.72:t=fill,drawtext=text=\'Harness (Canvas2D)\':fontcolor=white:fontsize=22:x=(w-text_w)/2:y=11[left]',
    '[1:v]scale=540:960,drawbox=x=0:y=0:w=540:h=44:color=black@0.72:t=fill,drawtext=text=\'Cocos 3.8.8 (WebGL)\':fontcolor=white:fontsize=22:x=(w-text_w)/2:y=11[right]',
    `[left][right]hstack=inputs=2,drawbox=x=0:y=912:w=1080:h=48:color=black@0.76:t=fill,${eventDraws.join(',')}[v]`,
  ].join(';');
  const r = spawnSync(
    FFMPEG,
    [
      '-y',
      '-i', harnessMp4,
      '-i', cocosMp4,
      '-filter_complex', filter,
      '-map', '[v]',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '20',
      outMp4,
    ],
    { stdio: 'pipe' },
  );
  if (r.status !== 0) {
    // 若系统 ffmpeg 未编译 freetype/drawtext，则退化为无文字纯 hstack
    const r2 = spawnSync(
      FFMPEG,
      [
        '-y',
        '-i', harnessMp4,
        '-i', cocosMp4,
        '-filter_complex', '[0:v]scale=540:960[l];[1:v]scale=540:960[r];[l][r]hstack=inputs=2[v]',
        '-map', '[v]',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '20',
        outMp4,
      ],
      { stdio: 'pipe' },
    );
    if (r2.status !== 0) {
      console.error(r2.stderr?.toString('utf8'));
      throw new Error('合成并排视频失败');
    }
  }
  // 同步导出 0.5x 慢放版，方便肉眼逐帧对比 0.3s 级别的粒子/丝带/蒸汽/冰裂细节
  const rSlow = spawnSync(
    FFMPEG,
    [
      '-y',
      '-i', outMp4,
      '-vf', 'setpts=2.0*PTS,fps=30',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '20',
      outSlowMp4,
    ],
    { stdio: 'pipe' },
  );
  if (rSlow.status !== 0) {
    console.error(rSlow.stderr?.toString('utf8'));
    throw new Error('生成 0.5x 慢放对比视频失败');
  }
}

function buildKeyframeSheet(labels, harnessKfs, cocosKfs, outPng) {
  const inputs = [];
  const filters = [];
  const rowRefs = [];
  labels.forEach((lbl, idx) => {
    const li = idx * 2;
    const ri = idx * 2 + 1;
    inputs.push('-i', harnessKfs[lbl].file, '-i', cocosKfs[lbl].file);
    // 每对左右并排（左 Harness，右 Cocos），缩放到每侧 300×534，方便一屏纵览
    filters.push(`[${li}:v]scale=300:534[l${idx}]`);
    filters.push(`[${ri}:v]scale=300:534[r${idx}]`);
    filters.push(`[l${idx}][r${idx}]hstack=inputs=2[p${idx}]`);
    rowRefs.push(`[p${idx}]`);
  });
  const cols = labels.length >= 6 ? 3 : labels.length;
  const rows = Math.ceil(labels.length / cols);
  if (rows === 1) {
    filters.push(`${rowRefs.join('')}hstack=inputs=${cols}[out]`);
  } else {
    const r0 = rowRefs.slice(0, cols).join('');
    const r1 = rowRefs.slice(cols).join('');
    filters.push(`${r0}hstack=inputs=${cols}[row0]`);
    filters.push(`${r1}hstack=inputs=${rowRefs.length - cols}[row1]`);
    filters.push(`[row0][row1]vstack=inputs=2[out]`);
  }
  const r = spawnSync(
    FFMPEG,
    ['-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', outPng],
    { stdio: 'pipe' },
  );
  if (r.status !== 0) {
    console.error(r.stderr?.toString('utf8'));
    throw new Error(`生成关键帧拼图失败：${outPng}`);
  }
}

async function main() {
  if (!existsSync(CHROME_PATH)) {
    console.error(`❌ 未找到 Chrome：${CHROME_PATH}`);
    process.exit(2);
  }
  ensureBuildsFresh();
  mkdirSync(OUT_DIR, { recursive: true });

  const harnessPort = 4179;
  const harnessProc = await startHarnessServer(harnessPort);
  const { server: cocosServer, port: cocosPort } = await startStaticServer(PRODUCT);

  try {
    const harnessRes = await recordHost({
      name: 'harness',
      url: `http://127.0.0.1:${harnessPort}/?game=beads&dbg=off&hud=off&vfxTier=3`,
      debugPort: 9223,
      waitReadyExpr: `Boolean(window.__beads && window.__beads.game && window.__beads.game.snapshot.phase === 'playing' && window.__beads.vfx && window.__beads.vfx.isReady)`,
      diagExpr: `({ hasBeads: Boolean(window.__beads), phase: window.__beads?.game?.snapshot?.phase, vfxReady: window.__beads?.vfx?.isReady })`,
      setupExpr: `(() => { window.__beads.game.goToLevel(1); window.__beads.vfx.setTierOverride(3); window.__beads.vfx.clearActiveSlots(); return true; })()`,
      emitExpr: (ev) => `(() => { window.__beads.app.events.emit('vfx:emit', ${JSON.stringify(ev)}); return true; })()`,
      switchThemeExpr: (themeId) => `(() => { window.__beads.vfx.clearActiveSlots(); void window.__beads.vfx.switchTheme(${JSON.stringify(themeId)}); return true; })()`,
      statsExpr: `window.__beads.vfx.getHudStats()`,
    });

    const cocosRes = await recordHost({
      name: 'cocos',
      url: `http://127.0.0.1:${cocosPort}/index.html`,
      debugPort: 9224,
      waitReadyExpr: `(() => {
        const cc = window.cc;
        if (!cc) return false;
        const scene = cc.director.getScene();
        const root = scene?.getChildByName('GameRoot') ?? scene?.getChildByName('Canvas')?.getChildByName('GameRoot');
        const boot = root?.getComponent?.(cc.js.getClassByName('BeadsBootstrap'));
        const phase = boot?._app?.game?.snapshot?.phase ?? boot?._shell?.play?.snapshot?.phase;
        return Boolean(boot && phase && boot._vfxDirector?.isReady);
      })()`,
      diagExpr: `(() => {
        const cc = window.cc;
        const scene = cc?.director?.getScene?.();
        const canvas = scene?.getChildByName?.('Canvas');
        const root = scene?.getChildByName?.('GameRoot') ?? canvas?.getChildByName?.('GameRoot');
        const boot = root?.getComponent?.(cc?.js?.getClassByName?.('BeadsBootstrap'));
        return {
          hasCC: Boolean(cc),
          sceneName: scene?.name ?? null,
          hasCanvas: Boolean(canvas),
          hasRoot: Boolean(root),
          hasBoot: Boolean(boot),
          phase: boot?._app?.game?.snapshot?.phase ?? boot?._shell?.play?.snapshot?.phase ?? null,
          hasVfx: Boolean(boot?._vfxDirector),
          vfxReady: Boolean(boot?._vfxDirector?.isReady),
          vfxStats: boot?._vfxDirector?.getHudStats?.() ?? null,
        };
      })()`,
      setupExpr: `(() => {
        const cc = window.cc;
        try { cc.debug?.setDisplayStats?.(false); } catch {}
        document.querySelectorAll('#stats, .stats').forEach((n) => n.remove());
        const scene = cc.director.getScene();
        const root = scene.getChildByName('GameRoot') ?? scene.getChildByName('Canvas').getChildByName('GameRoot');
        const boot = root.getComponent(cc.js.getClassByName('BeadsBootstrap'));
        window.__boot = boot;
        if (boot._shell && boot._shell.screen !== 'play') boot._shell.startGame?.();
        boot._shell?.play?.goToLevel?.(1);
        boot._vfxDirector.setTierOverride(3);
        boot._vfxDirector.clearActiveSlots?.();
        return true;
      })()`,
      emitExpr: (ev) => `(() => { window.__boot._app.events.emit('vfx:emit', ${JSON.stringify(ev)}); return true; })()`,
      switchThemeExpr: (themeId) => `(() => { window.__boot._vfxDirector.clearActiveSlots?.(); void window.__boot._vfxDirector.switchTheme(${JSON.stringify(themeId)}); return true; })()`,
      statsExpr: `window.__boot._vfxDirector.getHudStats()`,
    });

    const sideBySide = join(OUT_DIR, 'vfx-compare-side-by-side.mp4');
    const sideBySideSlow = join(OUT_DIR, 'vfx-compare-side-by-side-slow.mp4');
    buildSideBySideVideo(harnessRes.outMp4, cocosRes.outMp4, sideBySide, sideBySideSlow);

    const classicSheet = join(OUT_DIR, 'vfx-compare-keyframes-classic.png');
    buildKeyframeSheet(
      [
        'classic-impact',
        'classic-combo4',
        'classic-windowRestore',
        'classic-randomRestore',
        'classic-trayRestore',
        'classic-hourglass',
      ],
      harnessRes.keyframes,
      cocosRes.keyframes,
      classicSheet,
    );

    const sakuraSheet = join(OUT_DIR, 'vfx-compare-keyframes-sakura.png');
    buildKeyframeSheet(
      ['sakura-windowRestore', 'sakura-randomRestore', 'sakura-victory'],
      harnessRes.keyframes,
      cocosRes.keyframes,
      sakuraSheet,
    );

    const report = {
      generatedAt: new Date().toISOString(),
      outputs: {
        sideBySide,
        sideBySideSlow,
        harnessMp4: harnessRes.outMp4,
        cocosMp4: cocosRes.outMp4,
        classicSheet,
        sakuraSheet,
      },
      harness: {
        frames: harnessRes.frames,
        fps: harnessRes.fps,
        peakParticles: harnessRes.peakParticles,
        peakPool: harnessRes.peakPool,
        lastStats: harnessRes.lastStats,
        pageErrors: harnessRes.pageErrors,
      },
      cocos: {
        frames: cocosRes.frames,
        fps: cocosRes.fps,
        peakParticles: cocosRes.peakParticles,
        peakPool: cocosRes.peakPool,
        lastStats: cocosRes.lastStats,
        pageErrors: cocosRes.pageErrors,
      },
    };
    const reportPath = join(OUT_DIR, 'compare-report.json');
    writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');

    console.log('\n🎉 双端对比录制完成！产出：');
    console.log(`  🎞️ 并排对比视频 (1x)：${sideBySide}`);
    console.log(`  🎞️ 并排对比视频 (0.5x慢放)：${sideBySideSlow}`);
    console.log(`  🖼️ Classic 关键帧拼图：${classicSheet}`);
    console.log(`  🖼️ Sakura  关键帧拼图：${sakuraSheet}`);
    console.log(`  📄 量化报告：${reportPath}`);
  } finally {
    harnessProc.kill();
    cocosServer.close();
  }
}

main().catch((err) => {
  console.error('❌ 录制失败:', err);
  process.exit(1);
});

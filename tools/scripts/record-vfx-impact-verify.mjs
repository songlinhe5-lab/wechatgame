#!/usr/bin/env node
/**
 * 「微距光学卡扣（Macro Optical Snap）」落子光效双端实拍验证脚本（WXG-T-1489）。
 *
 * 在真实 Chrome CDP 下同时录制 Harness (Canvas2D) 与 Cocos 3.8.8 (WebGL) 的 7 组新落子场景，
 * 自动探测 ffmpeg 是否支持 libx264（不支持则跳过 .mp4），并调用 compose-vfx-impact-sheets.py
 * 生成 2.5× 微距 A/B 图、7 场景双端拼图、逐帧胶片条与 0.35x 慢放动态 GIF。
 */

import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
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
const outArg = argv.find((a) => a.startsWith('--out='));
const OUT_DIR = outArg
  ? resolve(outArg.split('=').slice(1).join('='))
  : join(ROOT, 'dev', 'harness', 'preview', 'vfx-impact-verify');

const WIDTH = 750;
const HEIGHT = 1334;
const TOTAL_DURATION_MS = 7400;

function hasLibx264() {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  return r.status === 0 && typeof r.stdout === 'string' && r.stdout.includes('libx264');
}

function mkEv(overrides) {
  return {
    kind: 'impact',
    x: 375,
    y: 660,
    toX: 0,
    toY: 0,
    cellSize: 32,
    colorHex: '#FFFFFF',
    tier: 0,
    stage: 1,
    durationMs: 0,
    powerupKind: '',
    rectX: 0,
    rectY: 0,
    rectW: 0,
    rectH: 0,
    anchorRow: -1,
    anchorCol: -1,
    radiusPx: 0,
    beadCount: 1,
    freezeSec: 0,
    delayMs: 0,
    flightOrder: 0,
    colorIdx: 0,
    neighborMask: 0,
    ...overrides,
  };
}

const TIMELINE = [
  {
    atMs: 300,
    label: 'classic-facet4-red',
    captureOffsetMs: 75,
    beadStyle: 'facet-4',
    action: 'emit',
    ev: mkEv({ x: 375, y: 660, cellSize: 34, colorHex: '#D9483B', tier: 0, stage: 1, beadCount: 1, neighborMask: 0 }),
  },
  {
    atMs: 1150,
    label: 'classic-jelly-green',
    captureOffsetMs: 75,
    beadStyle: 'jelly',
    action: 'emit',
    ev: mkEv({ x: 375, y: 660, cellSize: 38, colorHex: '#2B9E6E', tier: 0, stage: 1, beadCount: 1, neighborMask: 0 }),
  },
  {
    atMs: 2050,
    label: 'classic-celadon-blue',
    captureOffsetMs: 75,
    beadStyle: 'celadon-crackle',
    action: 'emit',
    ev: mkEv({ x: 375, y: 660, cellSize: 38, colorHex: '#1E8BA8', tier: 0, stage: 1, beadCount: 1, neighborMask: 0 }),
  },
  {
    atMs: 2950,
    label: 'classic-matte-ochre',
    captureOffsetMs: 75,
    beadStyle: 'matte',
    action: 'emit',
    ev: mkEv({ x: 375, y: 660, cellSize: 38, colorHex: '#B87A3E', tier: 0, stage: 1, beadCount: 1, neighborMask: 0 }),
  },
  {
    atMs: 3850,
    label: 'classic-neighbor-echo',
    captureOffsetMs: 42,
    beadStyle: 'facet-4',
    action: 'emit',
    ev: mkEv({ x: 375, y: 660, cellSize: 40, colorHex: '#D9483B', tier: 0, stage: 1, beadCount: 1, neighborMask: 13 }),
  },
  { atMs: 4700, label: 'batch-1', beadStyle: 'facet-4', action: 'emit', ev: mkEv({ x: 255, y: 660, cellSize: 36, colorHex: '#E8921C', tier: 2, stage: 0, beadCount: 6, neighborMask: 2 }) },
  { atMs: 4775, label: 'batch-2', beadStyle: 'facet-4', action: 'emit', ev: mkEv({ x: 295, y: 660, cellSize: 36, colorHex: '#E8921C', tier: 2, stage: 0, beadCount: 6, neighborMask: 10 }) },
  { atMs: 4850, label: 'batch-3', beadStyle: 'facet-4', action: 'emit', ev: mkEv({ x: 335, y: 660, cellSize: 36, colorHex: '#E8921C', tier: 2, stage: 0, beadCount: 6, neighborMask: 10 }) },
  { atMs: 4925, label: 'batch-4', beadStyle: 'facet-4', action: 'emit', ev: mkEv({ x: 375, y: 660, cellSize: 36, colorHex: '#E8921C', tier: 2, stage: 0, beadCount: 6, neighborMask: 10 }) },
  { atMs: 5000, label: 'batch-5', beadStyle: 'facet-4', action: 'emit', ev: mkEv({ x: 415, y: 660, cellSize: 36, colorHex: '#E8921C', tier: 2, stage: 0, beadCount: 6, neighborMask: 10 }) },
  {
    atMs: 5075,
    label: 'classic-batch-finisher',
    captureOffsetMs: 75,
    beadStyle: 'facet-4',
    action: 'emit',
    ev: mkEv({ x: 455, y: 660, cellSize: 36, colorHex: '#E8921C', tier: 2, stage: 1, beadCount: 6, neighborMask: 8 }),
  },
  { atMs: 5850, label: 'switch-sakura', action: 'theme', themeId: 'window-sakura' },
  {
    atMs: 6350,
    label: 'sakura-finisher',
    captureOffsetMs: 75,
    beadStyle: 'pearl',
    action: 'emit',
    ev: mkEv({ x: 375, y: 660, cellSize: 38, colorHex: '#F07AA0', tier: 2, stage: 1, beadCount: 6, neighborMask: 10 }),
  },
];

const FILMSTRIP_TARGETS = [
  { key: 'single_025ms', targetMs: 300 + 25 },
  { key: 'single_060ms', targetMs: 300 + 60 },
  { key: 'single_100ms', targetMs: 300 + 100 },
  { key: 'single_145ms', targetMs: 300 + 145 },
  { key: 'single_185ms', targetMs: 300 + 185 },
  { key: 'batch_mid2', targetMs: 4775 + 40 },
  { key: 'batch_mid4', targetMs: 4925 + 40 },
  { key: 'batch_fin035', targetMs: 5075 + 35 },
  { key: 'batch_fin075', targetMs: 5075 + 75 },
  { key: 'batch_fin130', targetMs: 5075 + 130 },
];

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
    server.listen(0, '127.0.0.1', () => resolveServer({ server, port: server.address().port }));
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
    setTimeout(() => { if (!settled) { settled = true; resolveProc(proc); } }, 2000);
  });
}

function findClosestFrame(indexedFrames, targetMs) {
  let best = indexedFrames[0];
  let bestDiff = Infinity;
  for (const f of indexedFrames) {
    const d = Math.abs(f.relMs - targetMs);
    if (d < bestDiff) { bestDiff = d; best = f; }
  }
  return { frame: best, deltaMs: Math.round(best.relMs - targetMs) };
}

async function recordHost({ name, url, debugPort, waitReadyExpr, setupExpr, emitExpr, switchThemeExpr, statsExpr, busSmokeExpr, canMp4 }) {
  const profileDir = mkdtempSync(join(tmpdir(), `vfx-imp-${name}-`));
  const framesDir = join(OUT_DIR, `_frames_${name}`);
  mkdirSync(framesDir, { recursive: true });
  const pageErrors = [];
  const { cdp, chrome, ws } = await launchChrome({ chromePath: CHROME_PATH, port: debugPort, profileDir, width: WIDTH, height: HEIGHT });

  const frames = [];
  const onWsMsg = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Page.screencastFrame') {
      const p = msg.params;
      frames.push({ recvMs: Date.now(), data: p.data });
      cdp.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const det = msg.params?.exceptionDetails;
      pageErrors.push(String(det?.exception?.description ?? det?.text ?? 'exception').slice(0, 240));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      const txt = (msg.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
      pageErrors.push(`[console.error] ${txt.slice(0, 180)}`);
    }
  };
  ws.addEventListener('message', onWsMsg);

  let peakParticles = 0;
  let peakPool = 0;
  let lastStats = null;
  let busSmoke = null;
  let startMs = 0;

  try {
    console.log(`\n🎬 [${name}] 打开 ${url}`);
    await cdp.send('Page.navigate', { url });
    await waitFor(cdp, waitReadyExpr, 35000, `${name} 启动并完成 VFX 预热`);
    await cdp.eval(setupExpr);
    await sleep(400);

    // 实盘总线冒烟：验证经 resolveGameplayVfxDesignCoords 自动回填真实 colorHex 与 neighborMask
    if (busSmokeExpr) {
      busSmoke = await cdp.eval(busSmokeExpr).catch((e) => ({ error: String(e) }));
    }

    console.log(`  ▶ [${name}] 开始录制 ${(TOTAL_DURATION_MS / 1000).toFixed(1)}s 落子验证序列…`);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 });
    startMs = Date.now();
    await sleep(100);

    for (const step of TIMELINE) {
      const wait = step.atMs - (Date.now() - startMs);
      if (wait > 0) await sleep(wait);
      if (step.action === 'emit') {
        await cdp.eval(emitExpr(step.ev, step.beadStyle));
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
    throw new Error(`[${name}] 录屏帧数过少 (${frames.length})`);
  }

  const tMsList = [];
  for (let i = 0; i < frames.length; i++) {
    const rel = Math.max(0, frames[i].recvMs - startMs);
    const prev = i > 0 ? tMsList[i - 1] : -8;
    tMsList.push(Math.max(prev + 8, rel));
  }
  const indexedFrames = [];
  const concatLines = [];
  for (let i = 0; i < frames.length; i++) {
    const fpath = join(framesDir, `f_${String(i).padStart(5, '0')}.jpg`);
    writeFileSync(fpath, Buffer.from(frames[i].data, 'base64'));
    const relMs = tMsList[i];
    const startT = i === 0 ? 0 : relMs;
    const endT = i + 1 < frames.length ? tMsList[i + 1] : Math.max(relMs + 33, TOTAL_DURATION_MS);
    concatLines.push(`file '${fpath}'`);
    concatLines.push(`duration ${Math.max(0.008, (endT - startT) / 1000).toFixed(4)}`);
    indexedFrames.push({ relMs, fpath });
  }
  concatLines.push(`file '${indexedFrames[indexedFrames.length - 1].fpath}'`);

  let outMp4 = null;
  if (canMp4) {
    const concatFile = join(framesDir, 'frames.txt');
    writeFileSync(concatFile, concatLines.join('\n'), 'utf8');
    outMp4 = join(OUT_DIR, `${name}-impact.mp4`);
    const enc = spawnSync(
      FFMPEG,
      [
        '-y', '-f', 'concat', '-safe', '0', '-i', concatFile,
        '-vf', `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2,fps=30`,
        '-t', (TOTAL_DURATION_MS / 1000).toFixed(2),
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', outMp4,
      ],
      { stdio: 'pipe' },
    );
    if (enc.status !== 0) {
      console.warn(`⚠️ [${name}] ffmpeg 编码失败，跳过 MP4 输出`);
      outMp4 = null;
    }
  }

  const keyframes = {};
  for (const step of TIMELINE) {
    if (step.captureOffsetMs == null) continue;
    const { frame, deltaMs } = findClosestFrame(indexedFrames, step.atMs + step.captureOffsetMs);
    const kfOut = join(OUT_DIR, `kf-${name}-${step.label}.jpg`);
    writeFileSync(kfOut, readFileSync(frame.fpath));
    keyframes[step.label] = { file: kfOut, deltaMs };
  }

  const filmstrip = {};
  for (const fsTarget of FILMSTRIP_TARGETS) {
    const { frame, deltaMs } = findClosestFrame(indexedFrames, fsTarget.targetMs);
    const fsOut = join(OUT_DIR, `fs-${name}-${fsTarget.key}.jpg`);
    writeFileSync(fsOut, readFileSync(frame.fpath));
    filmstrip[fsTarget.key] = { file: fsOut, deltaMs };
  }

  const fps = Math.round((frames.length / (TOTAL_DURATION_MS / 1000)) * 10) / 10;
  console.log(`✅ [${name}] 录制完成：${frames.length} 帧 (~${fps}fps)，peakParticles=${peakParticles}，peakPool=${peakPool}，errors=${pageErrors.length}`);
  if (busSmoke) console.log(`   🔍 [${name}] 总线实盘冒烟:`, JSON.stringify(busSmoke));
  return { name, outMp4, framesDir, indexedFrames, frames: frames.length, fps, peakParticles, peakPool, lastStats, keyframes, filmstrip, busSmoke, pageErrors };
}

function buildVideos(harnessMp4, cocosMp4, outMp4, outSlowMp4) {
  const filter = '[0:v]scale=540:960[l];[1:v]scale=540:960[r];[l][r]hstack=inputs=2[v]';
  const r = spawnSync(FFMPEG, ['-y', '-i', harnessMp4, '-i', cocosMp4, '-filter_complex', filter, '-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', outMp4], { stdio: 'pipe' });
  if (r.status !== 0) return false;
  const rSlow = spawnSync(FFMPEG, ['-y', '-i', outMp4, '-vf', 'setpts=2.857*PTS,fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', outSlowMp4], { stdio: 'pipe' });
  return rSlow.status === 0;
}

async function main() {
  if (!existsSync(CHROME_PATH)) {
    console.error(`❌ 未找到 Chrome：${CHROME_PATH}`);
    process.exit(2);
  }
  const canMp4 = hasLibx264();
  if (!canMp4) {
    console.log('ℹ️ 当前 ffmpeg 不支持 libx264（精简音频构建），跳过 .mp4 导出，改为 Pillow 生成高清 PNG 拼图 + 胶片条 + 0.35x 慢放 GIF');
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const harnessPort = 4181;
  const harnessProc = await startHarnessServer(harnessPort);
  const { server: cocosServer, port: cocosPort } = await startStaticServer(PRODUCT);

  let harnessRes = null;
  let cocosRes = null;
  try {
    harnessRes = await recordHost({
      name: 'harness',
      url: `http://127.0.0.1:${harnessPort}/?game=beads&dbg=off&hud=off&vfxTier=3`,
      debugPort: 9225,
      canMp4,
      waitReadyExpr: `Boolean(window.__beads && window.__beads.game && window.__beads.game.snapshot.phase === 'playing' && window.__beads.vfx && window.__beads.vfx.isReady)`,
      setupExpr: `(() => { window.__beads.game.goToLevel(1); window.__beads.vfx.setTierOverride(3); window.__beads.vfx.clearActiveSlots(); return true; })()`,
      busSmokeExpr: `(() => {
        const snap = window.__beads.game.snapshot;
        let target = null;
        for (let r = 0; r < snap.gridRows && !target; r++) {
          for (let c = 0; c < snap.gridCols && !target; c++) {
            const cell = snap.cells[r * snap.gridCols + c];
            if (cell && !cell.void && cell.state !== 'empty') target = { r, c, ci: cell.beadColorIdx || cell.colorIdx };
          }
        }
        if (!target) return { ok: false };
        let captured = null;
        const off = window.__beads.app.events.on('vfx:emit', (ev) => { captured = { kind: ev.kind, colorIdx: ev.colorIdx, colorHex: ev.colorHex, neighborMask: ev.neighborMask, x: Math.round(ev.x), y: Math.round(ev.y) }; });
        window.__beads.app.events.emit('vfx:emit', { kind: 'impact', x: 0, y: 0, toX: 0, toY: 0, cellSize: 0, colorHex: '#FFFFFF', tier: 0, stage: 1, durationMs: 0, powerupKind: '', rectX: 0, rectY: 0, rectW: 0, rectH: 0, anchorRow: target.r, anchorCol: target.c, radiusPx: 0, beadCount: 1, freezeSec: 0, delayMs: 0, flightOrder: 0, colorIdx: target.ci, neighborMask: 0 });
        off();
        window.__beads.vfx.clearActiveSlots();
        return { ok: true, target, captured };
      })()`,
      emitExpr: (ev, style) => `(() => { window.__beads.vfx.setBeadStyle(${JSON.stringify(style)}); window.__beads.vfx.emit(${JSON.stringify(ev)}, ${JSON.stringify(style)}); return true; })()`,
      switchThemeExpr: (themeId) => `(() => { window.__beads.vfx.clearActiveSlots(); void window.__beads.vfx.switchTheme(${JSON.stringify(themeId)}); return true; })()`,
      statsExpr: `window.__beads.vfx.getHudStats()`,
    });

    cocosRes = await recordHost({
      name: 'cocos',
      url: `http://127.0.0.1:${cocosPort}/index.html`,
      debugPort: 9226,
      canMp4,
      waitReadyExpr: `(() => {
        const cc = window.cc;
        if (!cc) return false;
        const scene = cc.director.getScene();
        const root = scene?.getChildByName('GameRoot') ?? scene?.getChildByName('Canvas')?.getChildByName('GameRoot');
        const boot = root?.getComponent?.(cc.js.getClassByName('BeadsBootstrap'));
        const phase = boot?._app?.game?.snapshot?.phase ?? boot?._shell?.play?.snapshot?.phase;
        return Boolean(boot && phase && boot._vfxDirector?.isReady);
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
      busSmokeExpr: `(() => {
        const boot = window.__boot;
        const snap = boot._shell.play.snapshot;
        let target = null;
        for (let r = 0; r < snap.gridRows && !target; r++) {
          for (let c = 0; c < snap.gridCols && !target; c++) {
            const cell = snap.cells[r * snap.gridCols + c];
            if (cell && !cell.void && cell.state !== 'empty') target = { r, c, ci: cell.beadColorIdx || cell.colorIdx };
          }
        }
        if (!target) return { ok: false };
        const ev = { kind: 'impact', x: 0, y: 0, toX: 0, toY: 0, cellSize: 0, colorHex: '#FFFFFF', tier: 0, stage: 1, durationMs: 0, powerupKind: '', rectX: 0, rectY: 0, rectW: 0, rectH: 0, anchorRow: target.r, anchorCol: target.c, radiusPx: 0, beadCount: 1, freezeSec: 0, delayMs: 0, flightOrder: 0, colorIdx: target.ci, neighborMask: 0 };
        boot._app.events.emit('vfx:emit', ev);
        const out = { colorHex: ev.colorHex, neighborMask: ev.neighborMask, x: Math.round(ev.x), y: Math.round(ev.y), cellSize: ev.cellSize };
        boot._vfxDirector.clearActiveSlots?.();
        return { ok: true, target, resolved: out };
      })()`,
      emitExpr: (ev, style) => `(() => { window.__boot._vfxDirector.setBeadStyle(${JSON.stringify(style)}); window.__boot._vfxDirector.emit(${JSON.stringify(ev)}, ${JSON.stringify(style)}); return true; })()`,
      switchThemeExpr: (themeId) => `(() => { window.__boot._vfxDirector.clearActiveSlots?.(); void window.__boot._vfxDirector.switchTheme(${JSON.stringify(themeId)}); return true; })()`,
      statsExpr: `window.__boot._vfxDirector.getHudStats()`,
    });

    // 为 0.35x 慢放 GIF 选取关键事件窗口（单颗红豆、胶冻、青瓷、咬合微光、6颗连落+尾豆、樱花）
    const gifSamples = [];
    const sampleRanges = [
      [300, 560, 45],
      [1150, 1400, 60],
      [2050, 2300, 60],
      [3850, 4050, 50],
      [4700, 5350, 50],
      [6350, 6650, 55],
    ];
    for (const [t0, t1, step] of sampleRanges) {
      for (let t = t0; t <= t1; t += step) {
        const hf = findClosestFrame(harnessRes.indexedFrames, t).frame;
        const cf = findClosestFrame(cocosRes.indexedFrames, t).frame;
        gifSamples.push({ tMs: t, harness: hf.fpath, cocos: cf.fpath });
      }
    }
    const gifMetaPath = join(OUT_DIR, '_gif_meta.json');
    writeFileSync(gifMetaPath, JSON.stringify({ gifSamples }, null, 2), 'utf8');

    let sideBySide = null;
    let sideBySideSlow = null;
    if (canMp4 && harnessRes.outMp4 && cocosRes.outMp4) {
      const sbs = join(OUT_DIR, 'impact-verify-side-by-side.mp4');
      const slow = join(OUT_DIR, 'impact-verify-side-by-side-slow.mp4');
      if (buildVideos(harnessRes.outMp4, cocosRes.outMp4, sbs, slow)) {
        sideBySide = sbs;
        sideBySideSlow = slow;
      }
    }

    // 调用 Pillow 合成高清拼图、胶片条与慢放 GIF
    const comp = spawnSync('python3', [join(HERE, 'compose-vfx-impact-sheets.py'), OUT_DIR], { stdio: 'inherit' });
    if (comp.status !== 0) throw new Error('compose-vfx-impact-sheets.py 失败');

    const report = {
      generatedAt: new Date().toISOString(),
      mp4Exported: Boolean(sideBySideSlow),
      outputs: {
        sideBySide,
        sideBySideSlow,
        abSheet: join(OUT_DIR, 'impact-verify-ab-old-vs-new.png'),
        matrixSheet: join(OUT_DIR, 'impact-verify-matrix.png'),
        filmstrip: join(OUT_DIR, 'impact-verify-filmstrip.png'),
        slowGif: join(OUT_DIR, 'impact-verify-slow.gif'),
      },
      harness: { frames: harnessRes.frames, fps: harnessRes.fps, peakParticles: harnessRes.peakParticles, peakPool: harnessRes.peakPool, lastStats: harnessRes.lastStats, busSmoke: harnessRes.busSmoke, pageErrors: harnessRes.pageErrors },
      cocos: { frames: cocosRes.frames, fps: cocosRes.fps, peakParticles: cocosRes.peakParticles, peakPool: cocosRes.peakPool, lastStats: cocosRes.lastStats, busSmoke: cocosRes.busSmoke, pageErrors: cocosRes.pageErrors },
    };
    const reportPath = join(OUT_DIR, 'impact-verify-report.json');
    writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\n🎉 落子光效验证完成！报告：${reportPath}`);
  } finally {
    if (harnessRes?.framesDir) rmSync(harnessRes.framesDir, { recursive: true, force: true });
    if (cocosRes?.framesDir) rmSync(cocosRes.framesDir, { recursive: true, force: true });
    rmSync(join(OUT_DIR, '_gif_meta.json'), { force: true });
    harnessProc.kill();
    cocosServer.close();
  }
}

main().catch((err) => {
  console.error('❌ 验证录制失败:', err);
  process.exit(1);
});

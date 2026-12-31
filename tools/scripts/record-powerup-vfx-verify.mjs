#!/usr/bin/env node
/**
 * 纯 Cocos 3.8.8 (WebGL) 四道具全链路含音轨实拍验收脚本（WXG-T-1499）。
 *
 * 产出（默认 dev/harness/preview/vfx-compare-after/）：
 *   1. cocos-powerups-all4-classic-verify.mp4   （Classic 四道具 Lv3 完整链，1× 含真实音效混音 + 0.35× 关键爆发慢放）
 *   2. cocos-powerups-sakura-keyframes.png      （window-sakura 四道具峰值爆发 2×2 拼图，核验樱花融合与沙漏青瓷硬锁）
 *   3. cocos-tray-restore-levels-compare.mp4    （扫豆刷 Lv1 vs Lv2 vs Lv3 三列同步对比，含新版尾扫短弧飞入）
 *
 * 用法：
 *   node tools/scripts/record-powerup-vfx-verify.mjs [--out=<dir>]
 */

import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, waitFor } from './lib/cdp-client.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const PRODUCT = join(ROOT, 'games', 'beads', 'cocos', 'build', 'web-mobile');
const SFX_DIR = join(ROOT, 'games', 'beads', 'audio', 'sfx-raw');
const CHROME_PATH = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

const outArg = process.argv.slice(2).find((a) => a.startsWith('--out='));
const OUT_DIR = outArg
  ? resolve(outArg.split('=').slice(1).join('='))
  : join(ROOT, 'dev', 'harness', 'preview', 'vfx-compare-after');

const WIDTH = 750;
const HEIGHT = 1334;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.plist': 'application/xml',
  '.mp3': 'audio/mpeg',
  '.effect': 'text/plain; charset=utf-8',
};

function startStaticServer(rootDir) {
  return new Promise((res) => {
    const server = createServer((req, resp) => {
      const clean = (req.url || '/').split('?')[0];
      const file = join(rootDir, clean === '/' ? 'index.html' : clean);
      try {
        const data = readFileSync(file);
        resp.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
        resp.end(data);
      } catch {
        resp.writeHead(404);
        resp.end();
      }
    });
    server.listen(0, '127.0.0.1', () => res({ server, port: server.address().port }));
  });
}

const WAIT_READY = `(() => {
  const cc = window.cc;
  if (!cc) return false;
  const scene = cc.director.getScene();
  const root = scene?.getChildByName('GameRoot') ?? scene?.getChildByName('Canvas')?.getChildByName('GameRoot');
  const boot = root?.getComponent?.(cc.js.getClassByName('BeadsBootstrap'));
  const phase = boot?._shell?.play?.snapshot?.phase;
  return Boolean(boot && phase && boot._vfxDirector?.isReady);
})()`;

const INIT_BOOT = `(() => {
  const cc = window.cc;
  try { cc.debug?.setDisplayStats?.(false); } catch {}
  document.querySelectorAll('#stats, .stats').forEach((n) => n.remove());
  const scene = cc.director.getScene();
  const root = scene.getChildByName('GameRoot') ?? scene.getChildByName('Canvas').getChildByName('GameRoot');
  const boot = root.getComponent(cc.js.getClassByName('BeadsBootstrap'));
  window.__boot = boot;
  if (boot._shell && boot._shell.screen !== 'play') boot._shell.startGame?.();
  const g = boot._shell?.play;
  if (g) {
    // 实拍脚本内免扣库存/豆，确保四道具任意阶均可直发、不弹购买确认窗
    g._onConsumePowerupInventory = () => true;
    if (g._progress) g._progress._onConsumePowerupInventory = () => true;
    if (g._powerupCoord && g._powerupCoord._host && g._powerupCoord._host.powerups) {
      g._powerupCoord._host.powerups.resetForLevel?.();
    }
  }
  boot._vfxDirector.setTierOverride(3);
  boot._vfxDirector.setReduceMotion(false);
  return true;
})()`;

/** 构造可复现小花关局面：满盘错位珠 +（可选）清空底部若干格放入托盘，便于四道具演示。 */
function setupBoardExpr(mode, lv, themeId) {
  return `(() => {
    const boot = window.__boot;
    const g = boot._shell.play;
    if (boot._vfxDirector.getHudStats().themeId !== ${JSON.stringify(themeId)}) {
      boot._lastVfxTheme = ${JSON.stringify(themeId)};
      void boot._vfxDirector.switchTheme(${JSON.stringify(themeId)});
    }
    boot._vfxDirector.clearActiveSlots?.();
    g.goToLevel(${mode === 'tray' ? 1 : 1});
    g.setPowerupLevels({ windowRestore: ${lv}, randomRestore: ${lv}, trayRestore: ${lv}, hourglass: ${lv} });
    if (g._settings && g._settings.values) {
      g._settings.values.reduceMotion = false;
      g._settings.values.vfxThemeId = ${JSON.stringify(themeId)};
    }
    const grid = g.grid;
    const coords = [];
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const cell = grid.cell(r, c);
        if (!cell || cell.void) continue;
        if (cell.state === 'empty') grid.fill(r, c, grid.requiredColor(r, c));
        coords.push({ r, c, req: grid.requiredColor(r, c) });
      }
    }
    if (${JSON.stringify(mode)} === 'tray') {
      // 清空底部/花茎 6 格放入托盘，同时保留足量孤立错位珠供 Lv2(+4)/Lv3(+8) 尾扫短弧飞入
      const trayPicked = [];
      for (let i = coords.length - 1; i >= 0 && trayPicked.length < 6; i--) {
        const pt = coords[i];
        if (pt.r >= Math.floor(grid.rows * 0.55)) {
          grid.clearCell(pt.r, pt.c);
          g.giveTrayBead(pt.req);
          trayPicked.push(pt);
        }
      }
      // 制造分散错位珠对（供 Lv2/Lv3 额外尾扫飞珠演示）
      const rem = coords.filter((p) => grid.cell(p.r, p.c)?.state === 'filled');
      let swapped = 0;
      for (let i = 0; i < rem.length && swapped < 14; i += 3) {
        const a = rem[i];
        const b = rem.find((x, idx) => idx > i + 4 && x.req !== a.req && grid.cell(x.r, x.c)?.state === 'filled');
        if (!b || grid.isMisplaced(a.r, a.c) || grid.isMisplaced(b.r, b.c)) continue;
        grid.setBead(a.r, a.c, b.req);
        grid.setBead(b.r, b.c, a.req);
        swapped += 2;
      }
    } else if (${JSON.stringify(mode)} === 'window' || ${JSON.stringify(mode)} === 'random' || ${JSON.stringify(mode)} === 'hourglass') {
      // 构出花朵中部密集错位珠群（row 6..17, col 7..19），确保最优锚点落在花心、不推高相机压 HUD
      const center = coords.filter((p) => p.r >= Math.floor(grid.rows * 0.24) && p.r <= Math.floor(grid.rows * 0.65) && p.c >= Math.floor(grid.cols * 0.25) && p.c <= Math.floor(grid.cols * 0.75));
      const pool = center.length >= 24 ? center : coords;
      let swaps = 0;
      for (let i = 0; i < pool.length && swaps < 36; i++) {
        const a = pool[i];
        if (grid.isMisplaced(a.r, a.c)) continue;
        const b = pool.find((x, idx) => idx > i && !grid.isMisplaced(x.r, x.c) && x.req !== a.req);
        if (!b) continue;
        grid.setBead(a.r, a.c, b.req);
        grid.setBead(b.r, b.c, a.req);
        swaps += 2;
      }
    }
    if (g._fx && g._fx.powerupVfx) g._fx.powerupVfx.resetForLevel();
    g._onConsumePowerupInventory = () => true;
    if (g._progress) g._progress._onConsumePowerupInventory = () => true;
    if (g._powerupCoord && g._powerupCoord._host && g._powerupCoord._host.powerups) {
      g._powerupCoord._host.powerups.resetForLevel?.();
    }
    g._forceSnapshotDirty?.();
    return true;
  })()`;
}

async function captureSegment(cdp, ws, { durationMs, actions, label, outDir, timeScaleExpr }) {
  const frames = [];
  const onMsg = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Page.screencastFrame') {
      frames.push({ recvMs: Date.now(), data: msg.params.data });
      cdp.send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(() => {});
    }
  };
  ws.addEventListener('message', onMsg);
  const startMs = Date.now();
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 });
  const eventTimes = [];
  try {
    for (const act of actions) {
      const wait = act.atMs - (Date.now() - startMs);
      if (wait > 0) await sleep(wait);
      const actualMs = Date.now() - startMs;
      await cdp.eval(act.expr);
      if (act.sfx) eventTimes.push({ sfx: act.sfx, atMs: actualMs });
    }
    const rem = durationMs - (Date.now() - startMs);
    if (rem > 0) await sleep(rem);
    await cdp.send('Page.stopScreencast');
    await sleep(100);
  } finally {
    ws.removeEventListener('message', onMsg);
  }
  const segDir = join(outDir, label);
  mkdirSync(segDir, { recursive: true });
  const indexed = [];
  const concatLines = [];
  const tList = frames.map((f, i) => Math.max(i * 8, f.recvMs - startMs));
  for (let i = 0; i < frames.length; i++) {
    const fp = join(segDir, `f_${String(i).padStart(4, '0')}.jpg`);
    writeFileSync(fp, Buffer.from(frames[i].data, 'base64'));
    const s = i === 0 ? 0 : tList[i];
    const e = i + 1 < frames.length ? tList[i + 1] : Math.max(tList[i] + 33, durationMs);
    concatLines.push(`file '${fp}'`);
    concatLines.push(`duration ${Math.max(0.01, (e - s) / 1000).toFixed(4)}`);
    indexed.push({ relMs: tList[i], fpath: fp });
  }
  if (indexed.length > 0) concatLines.push(`file '${indexed[indexed.length - 1].fpath}'`);
  const concatFile = join(segDir, 'frames.txt');
  writeFileSync(concatFile, concatLines.join('\n'), 'utf8');
  const mp4 = join(outDir, `${label}.mp4`);
  const enc = spawnSync(FFMPEG, [
    '-y', '-f', 'concat', '-safe', '0', '-i', concatFile,
    '-vf', `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2,fps=30`,
    '-t', (durationMs / 1000).toFixed(2),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', mp4,
  ], { stdio: 'pipe' });
  if (enc.status !== 0) throw new Error(`ffmpeg failed for ${label}: ${enc.stderr?.toString()?.slice(-200)}`);
  console.log(`  ✅ ${label}: ${frames.length} 帧 (${(durationMs / 1000).toFixed(1)}s)`);
  return { label, mp4, indexed, durationMs, eventTimes };
}

function closestFrame(indexed, targetMs) {
  let best = indexed[0];
  let bestD = Infinity;
  for (const f of indexed) {
    const d = Math.abs(f.relMs - targetMs);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

function buildMixedAudioVideo(segments, outMp4, tmpDir) {
  // 1) 先拼接 1× 主视频（各段），记录每段起始偏移
  const listFile = join(tmpDir, 'all4_list.txt');
  const lines = [];
  const audioEvents = [];
  let offsetMs = 0;
  for (const seg of segments) {
    lines.push(`file '${seg.mp4}'`);
    for (const ev of seg.eventTimes) {
      audioEvents.push({ sfx: ev.sfx, atMs: offsetMs + ev.atMs });
    }
    offsetMs += seg.durationMs;
  }
  const totalSec = offsetMs / 1000;
  writeFileSync(listFile, lines.join('\n'), 'utf8');
  const mainNoAudio = join(tmpDir, 'all4_1x_noaudio.mp4');
  let r = spawnSync(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', mainNoAudio], { stdio: 'pipe' });
  if (r.status !== 0) throw new Error(`concat failed: ${r.stderr?.toString()?.slice(-200)}`);

  // 2) 生成 0.35× 关键爆发慢放尾段（取各段触发后的核心 0.9s，无音轨慢放拼接）
  const slowParts = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const trig = seg.eventTimes[0]?.atMs ?? 300;
    const startSec = Math.max(0, (trig - 80) / 1000);
    const clipSec = Math.min(1.0, (seg.durationMs - trig + 80) / 1000);
    const sp = join(tmpDir, `slow_${i}.mp4`);
    r = spawnSync(FFMPEG, [
      '-y', '-ss', startSec.toFixed(2), '-t', clipSec.toFixed(2), '-i', seg.mp4,
      '-vf', `setpts=2.857*PTS,fps=30`,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', sp,
    ], { stdio: 'pipe' });
    if (r.status === 0) slowParts.push(sp);
  }
  const slowListFile = join(tmpDir, 'slow_list.txt');
  writeFileSync(slowListFile, slowParts.map((p) => `file '${p}'`).join('\n'), 'utf8');
  const slowNoAudio = join(tmpDir, 'all4_slow_noaudio.mp4');
  spawnSync(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', slowListFile, '-c', 'copy', slowNoAudio], { stdio: 'pipe' });

  // 3) 混音：按触发帧把最新烘焙的 sfx_powerup_* + 落子五声音阶（sfx_place）混入 1× 主段，慢放段静音
  const inputs = ['-i', mainNoAudio];
  const filterParts = [];
  const mixLabels = [];
  audioEvents.forEach((ev, idx) => {
    const mp3 = join(SFX_DIR, `${ev.sfx}.mp3`);
    if (!existsSync(mp3)) return;
    inputs.push('-i', mp3);
    const inIdx = (inputs.length / 2) - 1;
    const delay = Math.max(0, Math.round(ev.atMs));
    const vol = ev.sfx === 'sfx_place' ? '0.68' : '0.92';
    filterParts.push(`[${inIdx}:a]aresample=44100,volume=${vol},adelay=${delay}|${delay}[a${idx}]`);
    mixLabels.push(`[a${idx}]`);
  });

  const mainWithAudio = join(tmpDir, 'all4_1x_audio.mp4');
  if (mixLabels.length > 0) {
    const fc = `${filterParts.join(';')};${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:normalize=0,apad=whole_dur=${totalSec.toFixed(2)},atrim=0:${totalSec.toFixed(2)}[aout]`;
    r = spawnSync(FFMPEG, [
      '-y', ...inputs,
      '-filter_complex', fc,
      '-map', '0:v', '-map', '[aout]',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20',
      '-c:a', 'aac', '-ar', '44100', '-ac', '1', '-b:a', '96k',
      mainWithAudio,
    ], { stdio: 'pipe' });
    if (r.status !== 0) {
      console.warn('⚠️ 混音失败，回退纯画面:', r.stderr?.toString()?.slice(-200));
    }
  }
  const firstPart = existsSync(mainWithAudio) ? mainWithAudio : mainNoAudio;
  if (existsSync(slowNoAudio)) {
    const slowDurSec = 10;
    const slowWithSilence = join(tmpDir, 'all4_slow_silence.mp4');
    spawnSync(FFMPEG, [
      '-y', '-i', slowNoAudio,
      '-f', 'lavfi', '-t', String(slowDurSec), '-i', 'anullsrc=r=44100:cl=mono',
      '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20',
      '-c:a', 'aac', '-ar', '44100', '-ac', '1', '-b:a', '96k',
      slowWithSilence,
    ], { stdio: 'pipe' });
    const finalRes = spawnSync(FFMPEG, [
      '-y', '-i', firstPart, '-i', existsSync(slowWithSilence) ? slowWithSilence : slowNoAudio,
      '-filter_complex', '[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]',
      '-map', '[v]', '-map', '[a]',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20',
      '-c:a', 'aac', '-ar', '44100', '-ac', '1', '-b:a', '96k',
      '-movflags', '+faststart',
      outMp4,
    ], { stdio: 'pipe' });
    if (finalRes.status !== 0) {
      spawnSync(FFMPEG, ['-y', '-i', firstPart, '-c', 'copy', '-movflags', '+faststart', outMp4], { stdio: 'pipe' });
    }
  } else {
    spawnSync(FFMPEG, ['-y', '-i', firstPart, '-c', 'copy', '-movflags', '+faststart', outMp4], { stdio: 'pipe' });
  }
}

async function main() {
  if (!existsSync(CHROME_PATH)) throw new Error(`未找到 Chrome: ${CHROME_PATH}`);
  if (!existsSync(join(PRODUCT, 'index.html'))) throw new Error(`未找到构建产物: ${PRODUCT}`);
  mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = mkdtempSync(join(tmpdir(), 'beads-powerup-verify-'));
  const { server, port } = await startStaticServer(PRODUCT);
  const profileDir = mkdtempSync(join(tmpdir(), 'beads-powerup-chrome-'));
  const { cdp, chrome, ws } = await launchChrome({ chromePath: CHROME_PATH, port: 9228, profileDir, width: WIDTH, height: HEIGHT });

  try {
    const url = `http://127.0.0.1:${port}/index.html`;
    console.log(`🎬 打开纯 Cocos WebGL: ${url}`);
    await cdp.send('Page.navigate', { url });
    await waitFor(cdp, WAIT_READY, 45000, 'Cocos BeadsBootstrap + VfxDirector 就绪');
    await cdp.eval(INIT_BOOT);
    await sleep(500);

    // ── 1) Classic 四道具 Lv3 全链路含音轨 ──
    console.log('\n[1/3] 录制 Classic 四道具 Lv3 全链路...');
    const classicSegs = [];
    // 熨贴片 Lv3（瞄准预览 -> 使用当前最优锚点爆发）
    await cdp.eval(setupBoardExpr('window', 3, 'classic'));
    await sleep(450);
    classicSegs.push(await captureSegment(cdp, ws, {
      label: 'classic_iron_lv3', outDir: tmpDir, durationMs: 2200,
      actions: [
        { atMs: 120, expr: `window.__boot._shell.play._powerupCoord._aiming.enter('windowRestore')` },
        { atMs: 650, sfx: 'sfx_powerup_iron', expr: `(() => { const g = window.__boot._shell.play; const s = g.snapshot; return g.usePowerupAnchored('windowRestore', s.aimingRow, s.aimingCol, -1, 3); })()` },
        { atMs: 920, sfx: 'sfx_place', expr: `true` },
        { atMs: 1120, sfx: 'sfx_place', expr: `true` },
      ],
    }));

    // 抖豆筛 Lv3（瞄准竹筛圈 -> 使用当前最优锚点爆发）
    await cdp.eval(setupBoardExpr('random', 3, 'classic'));
    await sleep(450);
    classicSegs.push(await captureSegment(cdp, ws, {
      label: 'classic_sieve_lv3', outDir: tmpDir, durationMs: 2200,
      actions: [
        { atMs: 120, expr: `window.__boot._shell.play._powerupCoord._aiming.enter('randomRestore')` },
        { atMs: 650, sfx: 'sfx_powerup_sieve', expr: `(() => { const g = window.__boot._shell.play; const s = g.snapshot; return g.usePowerupAnchored('randomRestore', s.aimingRow, s.aimingCol, -1, 3); })()` },
        { atMs: 1050, sfx: 'sfx_place', expr: `true` },
      ],
    }));

    // 扫豆刷 Lv3（真实托盘持珠 -> 1 键直发 -> 顺扫 + 尾扫短弧飞入）
    await cdp.eval(setupBoardExpr('tray', 3, 'classic'));
    await sleep(450);
    classicSegs.push(await captureSegment(cdp, ws, {
      label: 'classic_brush_lv3', outDir: tmpDir, durationMs: 2000,
      actions: [
        { atMs: 420, sfx: 'sfx_powerup_brush', expr: `window.__boot._shell.play.usePowerup('trayRestore', 3)` },
        { atMs: 740, sfx: 'sfx_place', expr: `true` },
        { atMs: 920, sfx: 'sfx_place', expr: `true` },
      ],
    }));

    // 定格沙漏 Lv3（1 键直发 -> 三束彗尾 -> 全屏冰波 -> 青瓷冻结条）
    await cdp.eval(setupBoardExpr('hourglass', 3, 'classic'));
    await sleep(450);
    classicSegs.push(await captureSegment(cdp, ws, {
      label: 'classic_hourglass_lv3', outDir: tmpDir, durationMs: 2100,
      actions: [
        { atMs: 360, sfx: 'sfx_powerup_hourglass', expr: `window.__boot._shell.play.useHourglass()` },
      ],
    }));

    const all4Out = join(OUT_DIR, 'cocos-powerups-all4-classic-verify.mp4');
    buildMixedAudioVideo(classicSegs, all4Out, tmpDir);
    console.log(`✅ 输出: ${all4Out}`);

    // ── 2) 刷新扫豆刷 Lv1 / Lv2 / Lv3 同步并排对比（展示尾扫短弧飞入） ──
    console.log('\n[2/3] 录制扫豆刷 Lv1 / Lv2 / Lv3 对比...');
    const traySegs = [];
    for (const lv of [1, 2, 3]) {
      await cdp.eval(setupBoardExpr('tray', lv, 'classic'));
      await sleep(500);
      traySegs.push(await captureSegment(cdp, ws, {
        label: `tray_lv${lv}`, outDir: tmpDir, durationMs: 1800,
        actions: [{ atMs: 380, expr: `window.__boot._shell.play.usePowerup('trayRestore', ${lv})` }],
      }));
    }
    const trayCompareOut = join(OUT_DIR, 'cocos-tray-restore-levels-compare.mp4');
    const rTray1x = join(tmpDir, 'tray_1x.mp4');
    const rTraySlow = join(tmpDir, 'tray_slow.mp4');
    spawnSync(FFMPEG, [
      '-y', '-i', traySegs[0].mp4, '-i', traySegs[1].mp4, '-i', traySegs[2].mp4,
      '-filter_complex', '[0:v]scale=380:676[a];[1:v]scale=380:676[b];[2:v]scale=380:676[c];[a][b][c]hstack=inputs=3[v]',
      '-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', rTray1x,
    ], { stdio: 'pipe' });
    spawnSync(FFMPEG, [
      '-y', '-ss', '0.28', '-t', '1.0', '-i', rTray1x,
      '-vf', 'setpts=2.857*PTS,fps=30',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', rTraySlow,
    ], { stdio: 'pipe' });
    spawnSync(FFMPEG, [
      '-y', '-i', rTray1x, '-i', rTraySlow,
      '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[v]',
      '-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart',
      trayCompareOut,
    ], { stdio: 'pipe' });
    console.log(`✅ 输出: ${trayCompareOut}`);

    // ── 3) window-sakura 双主题峰值爆发 2×2 拼图 ──
    console.log('\n[3/3] 录制 window-sakura 四道具关键帧拼图...');
    await cdp.eval(`(() => {
      const boot = window.__boot;
      const g = boot._shell.play;
      if (g._settings && g._settings.values) g._settings.values.vfxThemeId = 'window-sakura';
      boot._lastVfxTheme = 'window-sakura';
      void boot._vfxDirector.switchTheme('window-sakura');
      return true;
    })()`);
    await sleep(700);
    await waitFor(cdp, `window.__boot._vfxDirector.getHudStats().themeId === 'window-sakura' && window.__boot._vfxDirector.isReady`, 15000, 'sakura 主题就绪');
    const sakuraSpecs = [
      { key: 'window', mode: 'window', peakMs: 420, expr: `(() => { const g = window.__boot._shell.play; g._powerupCoord._aiming.enter('windowRestore'); const s = g.snapshot; return g.usePowerupAnchored('windowRestore', s.aimingRow, s.aimingCol, -1, 3); })()` },
      { key: 'random', mode: 'random', peakMs: 400, expr: `(() => { const g = window.__boot._shell.play; g._powerupCoord._aiming.enter('randomRestore'); const s = g.snapshot; return g.usePowerupAnchored('randomRestore', s.aimingRow, s.aimingCol, -1, 3); })()` },
      { key: 'tray', mode: 'tray', peakMs: 280, expr: `window.__boot._shell.play.usePowerup('trayRestore', 3)` },
      { key: 'hourglass', mode: 'hourglass', peakMs: 480, expr: `window.__boot._shell.play.useHourglass()` },
    ];
    const sakuraFiles = [];
    for (const sp of sakuraSpecs) {
      await cdp.eval(setupBoardExpr(sp.mode, 3, 'window-sakura'));
      await sleep(500);
      const seg = await captureSegment(cdp, ws, {
        label: `sakura_${sp.key}`, outDir: tmpDir, durationMs: 1200,
        actions: [{ atMs: 220, expr: sp.expr }],
      });
      const kf = closestFrame(seg.indexed, 220 + sp.peakMs);
      const outJpg = join(tmpDir, `kf_sakura_${sp.key}.jpg`);
      writeFileSync(outJpg, readFileSync(kf.fpath));
      sakuraFiles.push(outJpg);
    }
    const sakuraOut = join(OUT_DIR, 'cocos-powerups-sakura-keyframes.png');
    spawnSync(FFMPEG, [
      '-y', '-i', sakuraFiles[0], '-i', sakuraFiles[1], '-i', sakuraFiles[2], '-i', sakuraFiles[3],
      '-filter_complex', '[0:v]scale=480:854[a];[1:v]scale=480:854[b];[2:v]scale=480:854[c];[3:v]scale=480:854[d];[a][b]hstack=inputs=2[top];[c][d]hstack=inputs=2[bot];[top][bot]vstack=inputs=2[v]',
      '-map', '[v]', '-frames:v', '1', sakuraOut,
    ], { stdio: 'pipe' });
    console.log(`✅ 输出: ${sakuraOut}`);
  } finally {
    try { ws.close(); } catch {}
    try { chrome.kill('SIGTERM'); } catch {}
    await sleep(300);
    try { chrome.kill('SIGKILL'); } catch {}
    server.close();
    rmSync(profileDir, { recursive: true, force: true });
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('❌ 录制失败:', err);
  process.exit(1);
});

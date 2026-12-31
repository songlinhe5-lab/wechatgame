// WXG-T-1322 关卡豆面确认审阅页生成器（spec: production/specs/beads-level-face-review/spec.md）
// ESM，零第三方依赖：仅 Node 内置 + 仓内 pattern-legibility.mjs。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { analyze, judge } from './lib/pattern-legibility.mjs';

export const FACE_REVIEW_SCHEMA_VERSION = 1;
export const FACE_REVIEW_STATUSES = ['pending', 'confirmed', 'issue', 'refined'];
const FALLBACK_HEX = '#33333D';
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export class LedgerError extends Error {}

function readJson(abs) {
  return JSON.parse(readFileSync(abs, 'utf8'));
}

// 字符 → 色索引（`.`/`x` 返回 null）；`1-9`=1-9，`A-Z`=10-35（大小写敏感）。
export function charToIndex(ch) {
  if (ch >= '1' && ch <= '9') return ch.charCodeAt(0) - 48;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 55;
  return null;
}

// 台账归一（spec §3.1）：非法 JSON / 非对象 ⇒ LedgerError；未知 uid 忽略；
// 非法 status 回退 pending；note 非字符串归一 ''。
export function normalizeLedger(raw, uidSet) {
  let doc;
  try {
    doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (e) {
    throw new LedgerError(e.message);
  }
  const out = {};
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new LedgerError('顶层不是 JSON 对象');
  }
  if (!doc.levels || typeof doc.levels !== 'object' || Array.isArray(doc.levels)) doc.levels = {};
  for (const [uid, v] of Object.entries(doc.levels)) {
    if (!uidSet.has(uid)) continue;
    const o = v && typeof v === 'object' ? v : {};
    const status = FACE_REVIEW_STATUSES.includes(o.status) ? o.status : 'pending';
    const note = typeof o.note === 'string' ? o.note : '';
    const updatedAt = typeof o.updatedAt === 'string' ? o.updatedAt : '';
    out[uid] = { status, note, updatedAt };
  }
  return out;
}

// 审阅问题标记：① 正位独豆（目标盘）/ 错豆独豆（错豆盘面 8 邻同色孤点）；② 档位限制不符/心流偏离；③ 非全错豆/错豆比例<95%
const LEGACY_UIDS = new Set([]);
const TIER_N_MIN = [180, 300, 450, 660];
const TIER_N_MAX = [300, 450, 660, 960];
const HEART_EXPECT_TIER = [0, 0, 1, 0, 1, 2, 1, 2, 3];

export function buildReviewMarks(uid, pattern, misplaced, colorCount, beadCount, misplacedCount, chapterPos) {
  const legacy = LEGACY_UIDS.has(uid);
  const cols = pattern[0] ? pattern[0].length : 0;
  const rows = pattern.length;
  const at = (g, r, c) => (r >= 0 && c >= 0 && r < rows && c < cols && charToIndex(g[r][c]) ? g[r][c] : null);
  const findSolo = (g) => {
    const out = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = at(g, r, c);
        if (!ch) continue;
        let same = false;
        for (let dr = -1; dr <= 1 && !same; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            if (at(g, r + dr, c + dc) === ch) { same = true; break; }
          }
        }
        if (!same) out.push([r + 1, c + 1, ch]);
      }
    }
    return out;
  };
  const solo = findSolo(misplaced);
  const soloPattern = findSolo(pattern);
  const N = beadCount, C = colorCount, M = misplacedCount, F = N - M;
  const tier = legacy ? null : (C <= 5 ? 0 : C <= 8 ? 1 : C <= 11 ? 2 : 3);
  let tierViol = false, heartDev = false;
  if (legacy) {
    tierViol = C < 4;
  } else {
    const lo = TIER_N_MIN[tier], hi = TIER_N_MAX[tier];
    tierViol = M < lo || M > hi || C < 4 || C > 16;
    if (chapterPos >= 1 && chapterPos <= 9) heartDev = tier !== HEART_EXPECT_TIER[chapterPos - 1];
  }
  return {
    solo,
    soloPattern,
    tier,
    legacy,
    tierViol,
    heartDev,
    notFull: F > 0,
    lowRatio: N > 0 && M / N < 0.95,
    ratio: N ? M / N : 0,
    fixedCount: F,
  };
}

function hexToRgb(h) {
  const s = String(h || FALLBACK_HEX).replace('#', '');
  if (s.length !== 6) return [51, 51, 61];
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function rgbDist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
function rgbLum(a) {
  return (0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]) / 255;
}

// 装裱烫豆态纯数据风险体检（不阻断确认，供分批精品化精修定位优先级）
export function buildIronMarks(pattern, hexes) {
  const rows = pattern.length;
  const cols = rows > 0 ? pattern[0].length : 0;
  const isBead = (r, c) => r >= 0 && r < rows && c >= 0 && c < cols && !!charToIndex(pattern[r][c]);
  const rgbAt = (ch) => {
    const idx = charToIndex(ch);
    return idx && hexes && hexes[idx - 1] ? hexToRgb(hexes[idx - 1]) : hexToRgb(FALLBACK_HEX);
  };
  let solo4 = 0, thin1px = 0, edgeCells = 0, lightEdges = 0, diffPairs = 0, closePairs = 0;
  let minR = rows, maxR = -1, minC = cols, maxC = -1;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = pattern[r][c];
      if (!charToIndex(ch)) continue;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      const rgb = rgbAt(ch);
      let same = 0, occ = 0;
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (!isBead(nr, nc)) continue;
        occ++;
        const nch = pattern[nr][nc];
        if (nch === ch) same++;
        else {
          diffPairs++;
          if (rgbDist(rgb, rgbAt(nch)) < 38) closePairs++;
        }
      }
      if (same === 0) solo4++;
      if (occ < 4) {
        edgeCells++;
        if (rgbLum(rgb) > 0.80) lightEdges++;
      }
      const up = isBead(r - 1, c), dn = isBead(r + 1, c), lt = isBead(r, c - 1), rt = isBead(r, c + 1);
      if ((!up && !dn) || (!lt && !rt)) thin1px++;
    }
  }
  // 封闭内部空洞连通块（面积 1..4 视为小针眼）
  const vis = Array.from({ length: rows }, () => new Uint8Array(cols));
  const q = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r === 0 || r === rows - 1 || c === 0 || c === cols - 1) && pattern[r][c] === '.') {
        vis[r][c] = 1;
        q.push([r, c]);
      }
    }
  }
  for (let qi = 0; qi < q.length; qi++) {
    const [r, c] = q[qi];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !vis[nr][nc] && pattern[nr][nc] === '.') {
        vis[nr][nc] = 1;
        q.push([nr, nc]);
      }
    }
  }
  let smallHoleCount = 0, smallHoleCells = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (pattern[r][c] !== '.' || vis[r][c]) continue;
      const hq = [[r, c]];
      vis[r][c] = 1;
      for (let hi = 0; hi < hq.length; hi++) {
        const [hr, hc] = hq[hi];
        for (const [dr, dc] of dirs) {
          const nr = hr + dr, nc = hc + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !vis[nr][nc] && pattern[nr][nc] === '.') {
            vis[nr][nc] = 1;
            hq.push([nr, nc]);
          }
        }
      }
      if (hq.length >= 1 && hq.length <= 4) {
        smallHoleCount++;
        smallHoleCells += hq.length;
      }
    }
  }
  const closeAdjPct = diffPairs > 0 ? Math.round((closePairs / diffPairs) * 100) : 0;
  const lightEdgePct = edgeCells > 0 ? Math.round((lightEdges / edgeCells) * 100) : 0;
  const spanR = maxR >= minR ? maxR - minR + 1 : 0;
  const spanC = maxC >= minC ? maxC - minC + 1 : 0;
  const aspectRatio = spanR > 0 && spanC > 0
    ? Math.round((Math.max(spanR, spanC) / Math.min(spanR, spanC)) * 100) / 100
    : 1;
  const riskScore = solo4 * 4
    + (thin1px >= 6 ? thin1px * 2 : thin1px)
    + smallHoleCount * 5
    + (closeAdjPct >= 12 ? closeAdjPct * 2 : 0)
    + (lightEdgePct >= 35 ? lightEdgePct : 0)
    + (aspectRatio > 1.35 ? 10 : 0);
  return {
    solo4,
    thin1px,
    smallHoles: { count: smallHoleCount, cells: smallHoleCells },
    closeAdjPct,
    lightEdgePct,
    aspectRatio,
    riskScore,
  };
}

function applySwaps(pattern, swaps) {
  const g = pattern.map((row) => row.split(''));
  for (const [r1, c1, r2, c2] of swaps || []) {
    const a = g[r1] && g[r1][c1];
    const b = g[r2] && g[r2][c2];
    if (a === undefined || b === undefined) continue;
    if (charToIndex(a) && charToIndex(b) && a !== b) {
      g[r1][c1] = b;
      g[r2][c2] = a;
    }
  }
  return g.map((r) => r.join(''));
}

function resolveHexes(level, root, game, demoPalette, brandCache) {
  if (level.palette && Array.isArray(level.paletteCodes) && level.paletteCodes.length) {
    let spec = brandCache.get(level.palette);
    if (spec === undefined) {
      const p = join(root, 'games', game, 'design', 'art', 'specs', `${level.palette}.json`);
      spec = existsSync(p) ? readJson(p) : null;
      brandCache.set(level.palette, spec);
    }
    if (spec) {
      return level.paletteCodes.map((code) => {
        const k = spec.codes.indexOf(code);
        return k >= 0 && spec.palette[k] ? spec.palette[k] : FALLBACK_HEX;
      });
    }
  }
  return demoPalette.slice();
}

export function loadFaceReviewModel(opts = {}) {
  const root = opts.root ? resolve(opts.root) : repoRoot;
  const game = opts.game || 'beads';
  const levelsDir = join(root, 'games', game, 'design', 'levels');
  const manifest = readJson(join(levelsDir, 'manifest.json'));
  const demoPalette = readJson(join(levelsDir, 'palette.json')).palette;
  const brandCache = new Map();

  const chapters = (manifest.chapters || [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((ch) => {
      const c = readJson(join(levelsDir, ch.file || `chapters/${ch.id}.json`));
      return { id: c.id, title: c.title, levelUids: c.levels || [] };
    });
  const chapterOf = new Map();
  for (const c of chapters) for (const uid of c.levelUids) if (!chapterOf.has(uid)) chapterOf.set(uid, c);

  const entries = manifest.entries;
  const uidSet = new Set(entries.map((e) => e.uid));
  // 设计关序（章内按 uid 升序）→ P1..P9，用于心流档位核对
  const chapterPosOf = new Map();
  for (const c of chapters) {
    c.levelUids.slice().sort().forEach((uid, i) => { if (!chapterPosOf.has(uid)) chapterPosOf.set(uid, i + 1); });
  }

  const byOrder = {};
  for (const e of entries) {
    const j = readJson(join(levelsDir, e.file));
    const pattern = j.pattern;
    let misplaced = Array.isArray(j.misplaced) && j.misplaced.length ? j.misplaced : null;
    if (!misplaced) misplaced = applySwaps(pattern, j.swaps);
    const colors = new Set();
    let beads = 0;
    let misplacedCount = 0;
    for (let r = 0; r < pattern.length; r++) {
      for (let c = 0; c < pattern[r].length; c++) {
        const ch = pattern[r][c];
        const idx = charToIndex(ch);
        if (idx) {
          colors.add(idx);
          beads++;
          if (misplaced[r][c] !== ch) misplacedCount++;
        }
      }
    }
    const v = judge(analyze(pattern));
    const hexes = resolveHexes(j, root, game, demoPalette, brandCache);
    byOrder[e.uid] = {
      uid: e.uid,
      name: j.name,
      order: e.order,
      chapterId: chapterOf.has(e.uid) ? chapterOf.get(e.uid).id : '',
      chapterTitle: chapterOf.has(e.uid) ? chapterOf.get(e.uid).title : '',
      cols: j.cols,
      rows: j.rows,
      colorCount: colors.size,
      beadCount: beads,
      misplacedCount,
      pattern,
      misplaced,
      palette: j.palette || null,
      hexes,
      legibility: { ok: v.ok, hits: v.fails.map((f) => f.k) },
      marks: buildReviewMarks(e.uid, pattern, misplaced, colors.size, beads, misplacedCount, chapterPosOf.get(e.uid) || 0),
      ironMarks: buildIronMarks(pattern, hexes),
    };
  }
  // 排序 = 章顺序（章内按 manifest.order）+ 无章归属按 order 追加
  const levels = [];
  const seen = new Set();
  for (const c of chapters) {
    for (const uid of c.levelUids.slice().sort((a, b) => ((byOrder[a] && byOrder[a].order) || 0) - ((byOrder[b] && byOrder[b].order) || 0))) {
      if (byOrder[uid] && !seen.has(uid)) { levels.push(byOrder[uid]); seen.add(uid); }
    }
  }
  for (const e of entries) if (!seen.has(e.uid)) levels.push(byOrder[e.uid]);

  const ledgerPath = opts.ledgerPath
    ? resolve(opts.ledgerPath)
    : join(levelsDir, 'review', 'face-review.json');
  let normalized;
  if (existsSync(ledgerPath)) {
    normalized = normalizeLedger(readFileSync(ledgerPath, 'utf8'), uidSet);
  } else {
    normalized = {};
  }
  const ledgerLevels = {};
  for (const lv of levels) {
    ledgerLevels[lv.uid] = normalized[lv.uid] || { status: 'pending', note: '', updatedAt: '' };
  }
  return {
    schemaVersion: FACE_REVIEW_SCHEMA_VERSION,
    gameId: game,
    generatedAt: new Date().toISOString(),
    levels,
    chapters,
    ledger: { schemaVersion: FACE_REVIEW_SCHEMA_VERSION, gameId: game, updatedAt: new Date().toISOString(), levels: ledgerLevels },
  };
}

// ---------- HTML（spec §3.5）----------

const CSS = `
:root{color-scheme:light dark}
body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;margin:0;background:#f4f5f7;color:#202124}
header{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid #dadce0;padding:10px 16px}
h1{font-size:17px;margin:0 0 6px}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.stats span{margin-right:8px;white-space:nowrap}
.tabs button,select,input[type=search]{font:inherit;padding:4px 10px;border:1px solid #bdc1c6;border-radius:6px;background:#fff;cursor:pointer}
.tabs button.on{background:#1a73e8;color:#fff;border-color:#1a73e8}
main{max-width:1200px;margin:0 auto;padding:12px 16px 40px}
.card{background:#fff;border:1px solid #dadce0;border-radius:10px;padding:12px;margin-bottom:14px}
.card.s-confirmed{border-left:4px solid #188038}.card.s-issue{border-left:4px solid #d93025}.card.s-refined{border-left:4px solid #f9ab00}
.ttl{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;margin-bottom:6px}
.ttl b{font-size:15px}.ttl .meta{color:#5f6368}
.badge{font-size:12px;padding:1px 8px;border-radius:10px;background:#e6f4ea;color:#137333}
.badge.warn{background:#fef7e0;color:#b06000}
.badge.refined{background:#e8f0fe;color:#1967d2}
.badge.b1{background:#fce8e6;color:#c5221f}
.badge.b2{background:#feeaa8;color:#8a5a00}
.badge.b3{background:#e0f2f1;color:#00695c}
.cellnote{color:#5f6368;font-size:12px;margin:4px 0}
.problem{border-left:4px solid #d93025}
canvas{width:100%;image-rendering:pixelated;display:block;border:1px solid #dadce0;border-radius:6px;background:#eceff1;max-width:480px}
details{margin:6px 0}
summary{cursor:pointer;color:#1a73e8}
.acts{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.acts button{font:inherit;padding:4px 12px;border:1px solid #bdc1c6;border-radius:6px;background:#fff;cursor:pointer}
.acts button.on{background:#202124;color:#fff;border-color:#202124}
textarea{display:block;width:100%;max-width:640px;min-height:56px;margin-top:8px;font:inherit;padding:6px;border:1px solid #bdc1c6;border-radius:6px;box-sizing:border-box}
.err{color:#d93025;margin-left:8px}
.grid2{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}
.iron-wrap{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}
.iron-box{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#5f6368}
canvas.iron-cv{image-rendering:auto;width:auto;max-width:none;border:none;border-radius:4px;background:transparent}
.badge.iron{background:#ede7f6;color:#4527a0}
.hide{display:none!important}
`;

const PAGE_JS = `
const UIDS = MODEL.levels.map(l=>l.uid);
const KEY='beads-level-face-review:v1';
const MAT_BG={warm:'#F5EFE6',sakura:'#F7E3EA',sky:'#DFEFFA',forest:'#DCEFD9'};
let ledger=JSON.parse(JSON.stringify(MODEL.ledger));
try{
  const d=JSON.parse(localStorage.getItem(KEY)||'null');
  if(d&&d.baseGeneratedAt===MODEL.generatedAt&&d.ledger&&d.ledger.levels){
    for(const u of UIDS){const e=d.ledger.levels[u];if(e&&['pending','confirmed','issue','refined'].includes(e.status))ledger.levels[u]={status:e.status,note:typeof e.note==='string'?e.note:'',updatedAt:typeof e.updatedAt==='string'?e.updatedAt:''};}
  }
}catch(e){}
let filterStatus='all',filterChapter='all',filterIssue='all',viewMode='both',matSkin='warm',query='';
function hasIronRisk(im){
  if(!im)return false;
  return im.thin1px>=6||im.closeAdjPct>=12||(im.smallHoles&&im.smallHoles.count>0)||im.lightEdgePct>=35;
}
function issueHit(lv){
  const m=lv.marks||{};
  const im=lv.ironMarks||{};
  if(filterIssue==='solo')return !!(m.solo&&m.solo.length);
  if(filterIssue==='soloPattern')return !!(m.soloPattern&&m.soloPattern.length);
  if(filterIssue==='tierViol')return !!m.tierViol;
  if(filterIssue==='heartDev')return !!m.heartDev;
  if(filterIssue==='notFull')return !!m.notFull;
  if(filterIssue==='lowRatio')return !!m.lowRatio;
  if(filterIssue==='ironAny')return hasIronRisk(im);
  if(filterIssue==='thin1px')return im.thin1px>=6;
  if(filterIssue==='closeAdj')return im.closeAdjPct>=12;
  if(filterIssue==='smallHoles')return !!(im.smallHoles&&im.smallHoles.count>0);
  if(filterIssue==='lightEdge')return im.lightEdgePct>=35;
  return true;
}
function save(){try{localStorage.setItem(KEY,JSON.stringify({baseGeneratedAt:MODEL.generatedAt,ledger}))}catch(e){}}
function counts(){const c={pending:0,confirmed:0,issue:0,refined:0};for(const u of UIDS)c[ledger.levels[u].status]++;return c}
function esc(s){return String(s).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]))}
function idxOf(ch){if(ch>='1'&&ch<='9')return ch.charCodeAt(0)-48;if(ch>='A'&&ch<='Z')return ch.charCodeAt(0)-55;return null}
function hexFor(lv,ch){if(ch==='x')return 'x';if(ch==='.')return '.';const i=idxOf(ch);return (i&&lv.hexes[i-1])||'#33333D'}
function drawCell(ctx,x,y,s,fill){ctx.fillStyle=fill;ctx.fillRect(x,y,s,s)}
function drawSoloMarks(g,marks,s){
  if(!marks||!marks.length)return;
  g.strokeStyle='#d93025';g.lineWidth=2;
  for(const m of marks){const r=m[0]-1,c=m[1]-1;g.strokeRect(c*s+1,r*s+1,s-2,s-2);}
}
function drawPattern(cv,lv){
  const s=8,g=cv.getContext('2d');cv.width=lv.cols*s;cv.height=lv.rows*s;
  g.fillStyle='#eceff1';g.fillRect(0,0,cv.width,cv.height);
  for(let r=0;r<lv.rows;r++)for(let c=0;c<lv.cols;c++){
    const ch=lv.pattern[r][c],hx=hexFor(lv,ch),x=c*s,y=r*s;
    if(hx==='.'){g.fillStyle='#eceff1';g.fillRect(x,y,s,s);continue}
    if(hx==='x'){g.fillStyle='#9aa0a6';g.fillRect(x,y,s,s);g.strokeStyle='#6b7075';g.lineWidth=1;g.beginPath();g.moveTo(x,y+s);g.lineTo(x+s,y);g.stroke();continue}
    g.fillStyle=hx;g.fillRect(x,y,s,s);
    g.strokeStyle='rgba(0,0,0,.18)';g.lineWidth=1;g.strokeRect(x+.5,y+.5,s-1,s-1);
  }
  drawSoloMarks(g,lv.marks&&lv.marks.soloPattern,s);
}
function drawMisplaced(cv,lv){
  const s=8,g=cv.getContext('2d');g.drawImage(document.querySelector('[data-canvas=pattern][data-uid='+JSON.stringify(lv.uid)+']'),0,0);
  for(let r=0;r<lv.rows;r++)for(let c=0;c<lv.cols;c++){
    const ch=lv.misplaced[r][c],hx=hexFor(lv,ch),x=c*s,y=r*s;
    if(hx==='.'||hx==='x')continue;
    g.fillStyle=hx;g.fillRect(x+1,y+1,s-2,s-2);
    if(lv.pattern[r][c]!==ch){g.strokeStyle='#ffffff';g.lineWidth=1;g.strokeRect(x+1.5,y+1.5,s-3,s-3);}
  }
  drawSoloMarks(g,lv.marks&&lv.marks.solo,s);
}
function drawIronedFramed(cv,lv,boxSize,matKey){
  cv.width=boxSize;cv.height=boxSize;
  const g=cv.getContext('2d');
  const frameB=Math.round(boxSize*0.095);
  const pad=Math.round(boxSize*0.055);
  // 橡木外框 + 金内棱
  g.fillStyle='#8C6239';g.fillRect(0,0,boxSize,boxSize);
  g.strokeStyle='#5D3D20';g.lineWidth=Math.max(1,boxSize*0.012);g.strokeRect(0.5,0.5,boxSize-1,boxSize-1);
  g.strokeStyle='#D9B56D';g.lineWidth=Math.max(1,boxSize*0.010);
  g.strokeRect(frameB-1,frameB-1,boxSize-frameB*2+2,boxSize-frameB*2+2);
  // 画芯底色
  const ix=frameB,iy=frameB,iw=boxSize-frameB*2,ih=boxSize-frameB*2;
  g.fillStyle=MAT_BG[matKey]||MAT_BG.warm;g.fillRect(ix,iy,iw,ih);
  // 有墨包围盒居中适配
  let minR=lv.rows,maxR=-1,minC=lv.cols,maxC=-1;
  for(let r=0;r<lv.rows;r++)for(let c=0;c<lv.cols;c++){
    if(idxOf(lv.pattern[r][c])){if(r<minR)minR=r;if(r>maxR)maxR=r;if(c<minC)minC=c;if(c>maxC)maxC=c;}
  }
  if(maxR>=minR){
    const spanR=maxR-minR+1,spanC=maxC-minC+1;
    const availW=iw-pad*2,availH=ih-pad*2;
    const p=Math.min(availW/spanC,availH/spanR);
    const ox=ix+(iw-spanC*p)/2-minC*p;
    const oy=iy+(ih-spanR*p)/2-minR*p;
    const isB=(r,c)=>r>=0&&r<lv.rows&&c>=0&&c<lv.cols&&!!idxOf(lv.pattern[r][c]);
    const ow=Math.max(1,p*0.125);
    // 外置暖可可黑剪影描边（不啃外圈豆面）
    g.fillStyle='#3D2E1E';
    for(let r=minR;r<=maxR;r++)for(let c=minC;c<=maxC;c++){
      if(!isB(r,c))continue;
      const x=ox+c*p,y=oy+r*p;
      if(!isB(r-1,c))g.fillRect(x-ow,y-ow,p+ow*2,ow+0.6);
      if(!isB(r+1,c))g.fillRect(x-ow,y+p-0.6,p+ow*2,ow+0.6);
      if(!isB(r,c-1))g.fillRect(x-ow,y-ow,ow+0.6,p+ow*2);
      if(!isB(r,c+1))g.fillRect(x+p-0.6,y-ow,ow+0.6,p+ow*2);
    }
    // 实色熔平 + 铁氟龙布纹 + 3D 边缘倒角
    for(let r=minR;r<=maxR;r++)for(let c=minC;c<=maxC;c++){
      const ch=lv.pattern[r][c];
      if(!idxOf(ch))continue;
      const x=ox+c*p,y=oy+r*p,sz=p+0.35;
      g.fillStyle=hexFor(lv,ch);g.fillRect(x,y,sz,sz);
      if(p>=4.5){
        g.strokeStyle='rgba(61,46,30,0.13)';g.lineWidth=Math.max(0.5,p*0.045);
        g.beginPath();
        g.moveTo(x,y+sz*0.2);g.lineTo(x+sz,y+sz*0.2);
        g.moveTo(x+sz*0.5,y);g.lineTo(x+sz*0.5,y+sz);
        g.stroke();
        g.strokeStyle='rgba(255,252,245,0.12)';
        g.beginPath();
        g.moveTo(x,y+sz*0.55);g.lineTo(x+sz,y+sz*0.55);
        g.stroke();
      }
      const rim=Math.max(0.8,sz*0.13);
      if(!isB(r-1,c)){g.fillStyle='rgba(255,252,245,0.32)';g.fillRect(x,y,sz,rim);}
      if(!isB(r,c-1)){g.fillStyle='rgba(255,252,245,0.24)';g.fillRect(x,y,rim*0.85,sz);}
      if(!isB(r+1,c)){g.fillStyle='rgba(61,46,30,0.28)';g.fillRect(x,y+sz-rim,sz,rim);}
      if(!isB(r,c+1)){g.fillStyle='rgba(61,46,30,0.20)';g.fillRect(x+sz-rim*0.85,y,rim*0.85,sz);}
    }
  }
  // 博物馆玻璃斜反光
  g.save();g.beginPath();g.rect(ix,iy,iw,ih);g.clip();
  g.fillStyle='rgba(255,252,245,0.15)';
  g.beginPath();g.moveTo(ix+iw*0.12,iy);g.lineTo(ix+iw*0.36,iy);g.lineTo(ix,iy+ih*0.36);g.lineTo(ix,iy+ih*0.12);g.closePath();g.fill();
  g.fillStyle='rgba(255,252,245,0.22)';
  g.beginPath();g.moveTo(ix+iw*0.42,iy);g.lineTo(ix+iw*0.49,iy);g.lineTo(ix,iy+ih*0.49);g.lineTo(ix,iy+ih*0.42);g.closePath();g.fill();
  g.restore();
}
function card(lv){
  const st=ledger.levels[lv.uid].status;
  const lg=lv.legibility.ok?'<span class="badge">豆面指标通过</span>':'<span class="badge warn">提示：'+lv.legibility.hits.join(',')+'</span>';
  const refined=st==='refined'?'<span class="badge refined">已精修·待复核</span>':'';
  const mk=lv.marks||{};
  const im=lv.ironMarks||{solo4:0,thin1px:0,smallHoles:{count:0,cells:0},closeAdjPct:0,lightEdgePct:0,aspectRatio:1,riskScore:0};
  let prob='';
  if(mk.soloPattern&&mk.soloPattern.length)prob+='<span class="badge b1">①正位独豆×'+mk.soloPattern.length+'</span>';
  if(mk.solo&&mk.solo.length)prob+='<span class="badge b1">①错豆独豆×'+mk.solo.length+'</span>';
  if(mk.tierViol)prob+='<span class="badge b2">②档位不符</span>';
  if(mk.heartDev)prob+='<span class="badge b2">②心流偏离</span>';
  if(mk.notFull)prob+='<span class="badge b3">③非全错豆 F='+mk.fixedCount+'</span>';
  if(mk.lowRatio)prob+='<span class="badge b3">③错豆&lt;95%</span>';
  if(im.thin1px>=6)prob+='<span class="badge iron">④细丝×'+im.thin1px+'</span>';
  if(im.closeAdjPct>=12)prob+='<span class="badge iron">④近色 '+im.closeAdjPct+'%</span>';
  if(im.smallHoles&&im.smallHoles.count>0)prob+='<span class="badge iron">④针眼×'+im.smallHoles.count+'</span>';
  if(im.lightEdgePct>=35)prob+='<span class="badge iron">④浅缘 '+im.lightEdgePct+'%</span>';
  const hasProb=(mk.soloPattern&&mk.soloPattern.length)||(mk.solo&&mk.solo.length)||mk.tierViol||mk.heartDev||mk.notFull||mk.lowRatio||hasIronRisk(im);
  const soloNote=(mk.soloPattern&&mk.soloPattern.length?'<div class="cellnote">①正位独豆位置(行,列,色)：'+mk.soloPattern.map(m=>'('+m.join(',')+')').join(' ')+'</div>':'')
    +((mk.solo&&mk.solo.length)?'<div class="cellnote">①错豆独豆位置(行,列,色)：'+mk.solo.map(m=>'('+m.join(',')+')').join(' ')+'</div>':'');
  const extraNote='<div class="cellnote">档位：'+(mk.legacy?'legacy':'t'+(mk.tier+1))+' · 错豆 '+lv.misplacedCount+'/'+lv.beadCount+' ('+(mk.ratio*100).toFixed(1)+'%) · F='+mk.fixedCount
    +' ｜ 烫豆：4邻孤点 '+im.solo4+' · 细丝 '+im.thin1px+' · 针眼 '+(im.smallHoles?im.smallHoles.count:0)+' · 近色 '+im.closeAdjPct+'% · 浅缘 '+im.lightEdgePct+'% · AR '+im.aspectRatio+' · 风险分 '+im.riskScore+'</div>';
  const note=(st==='issue'||st==='refined')?'<textarea data-note="'+lv.uid+'" placeholder="写清哪格/什么问题/期望效果">'+esc(ledger.levels[lv.uid].note)+'</textarea>':'';
  const patCls=viewMode==='iron'?' class="hide"':'';
  const ironCls=viewMode==='pattern'?' class="iron-wrap hide"':' class="iron-wrap"';
  return '<section class="card s-'+st+(hasProb?' problem':'')+'" data-uid="'+lv.uid+'">'
    +'<div class="ttl"><b>'+lv.uid+'</b><span>'+esc(lv.name)+'</span>'
    +'<span class="meta">'+esc(lv.chapterTitle||'无章')+' · '+lv.cols+'×'+lv.rows+' · '+lv.colorCount+' 色 · '+lv.beadCount+' 珠</span>'+lg+refined+prob+'</div>'
    +extraNote+soloNote
    +'<div class="grid2">'
    +'<div'+patCls+' style="flex:1;min-width:240px"><canvas data-canvas="pattern" data-uid="'+lv.uid+'"></canvas></div>'
    +'<div'+ironCls+'>'
    +'<div class="iron-box"><canvas class="iron-cv" data-canvas="iron-detail" data-uid="'+lv.uid+'"></canvas><span>装裱烫豆（详情 200px）</span></div>'
    +'<div class="iron-box"><canvas class="iron-cv" data-canvas="iron-wall" data-uid="'+lv.uid+'"></canvas><span>3×3 墙（108px）</span></div>'
    +'</div></div>'
    +'<details><summary>开局错位盘（'+lv.misplacedCount+' 处错位）</summary><canvas data-canvas="misplaced" data-uid="'+lv.uid+'"></canvas></details>'
    +'<div class="acts"><label>状态：</label>'
    +(st==='refined'
      ?'<button data-act="confirmed" data-uid="'+lv.uid+'">通过</button>'
      +'<button data-act="issue" data-uid="'+lv.uid+'">仍有问题</button>'
      :'<button data-act="pending" data-uid="'+lv.uid+'"'+(st==='pending'?' class="on"':'')+'>待确认</button>'
      +'<button data-act="confirmed" data-uid="'+lv.uid+'"'+(st==='confirmed'?' class="on"':'')+'>通过</button>'
      +'<button data-act="issue" data-uid="'+lv.uid+'"'+(st==='issue'?' class="on"':'')+'>有问题</button>')
    +'</div>'+note+'</section>';
}
function visible(lv){
  if(filterStatus!=='all'&&ledger.levels[lv.uid].status!==filterStatus)return false;
  if(filterChapter!=='all'&&lv.chapterId!==filterChapter)return false;
  if(filterIssue!=='all'&&!issueHit(lv))return false;
  if(query&&!(lv.uid.toLowerCase().includes(query)||lv.name.toLowerCase().includes(query)))return false;
  return true;
}
function render(){
  const c=counts();
  let i1p=0,i1=0,i2v=0,i2h=0,i3f=0,i3r=0;
  for(const lv of MODEL.levels){const m=lv.marks||{};
    if(m.soloPattern&&m.soloPattern.length)i1p++;
    if(m.solo&&m.solo.length)i1++;
    if(m.tierViol)i2v++;
    if(m.heartDev)i2h++;
    if(m.notFull)i3f++;
    if(m.lowRatio)i3r++;
  }
  document.getElementById('stats').innerHTML='<span>总 '+UIDS.length+'</span><span>待确认 '+c.pending+'</span><span>已确认通过 '+c.confirmed+'</span><span>待精修 '+c.issue+'</span><span>已精修待复核 '+c.refined+'</span>'
    +'<span>｜①正位独豆 '+i1p+'</span><span>①错豆独豆 '+i1+'</span><span>②档位不符 '+i2v+'</span><span>②心流偏离 '+i2h+'</span><span>③非全错豆 '+i3f+'</span><span>③错豆&lt;95% '+i3r+'</span>';
  document.getElementById('cards').innerHTML=MODEL.levels.filter(visible).map(card).join('');
  for(const lv of MODEL.levels){
    const p=document.querySelector('canvas[data-canvas=pattern][data-uid="'+lv.uid+'"]');
    if(!p)continue;
    drawPattern(p,lv);
    const id=document.querySelector('canvas[data-canvas=iron-detail][data-uid="'+lv.uid+'"]');
    if(id)drawIronedFramed(id,lv,200,matSkin);
    const iw=document.querySelector('canvas[data-canvas=iron-wall][data-uid="'+lv.uid+'"]');
    if(iw)drawIronedFramed(iw,lv,108,matSkin);
    const m=document.querySelector('canvas[data-canvas=misplaced][data-uid="'+lv.uid+'"]');
    if(m)drawMisplaced(m,lv);
  }
}
document.getElementById('tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-status]');if(!b)return;filterStatus=b.dataset.status;for(const x of document.querySelectorAll('#tabs button'))x.classList.toggle('on',x===b);render()});
document.getElementById('chapterSel').addEventListener('change',e=>{filterChapter=e.target.value;render()});
document.getElementById('issueSel').addEventListener('change',e=>{filterIssue=e.target.value;render()});
document.getElementById('viewSel').addEventListener('change',e=>{viewMode=e.target.value;render()});
document.getElementById('matSel').addEventListener('change',e=>{matSkin=e.target.value;render()});
document.getElementById('search').addEventListener('input',e=>{query=e.target.value.trim().toLowerCase();render()});
document.getElementById('cards').addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');if(!b)return;
  const u=b.dataset.uid;const cur=ledger.levels[u];
  if(b.dataset.act==='issue'&&cur.status==='refined'){const t=document.querySelector('textarea[data-note="'+u+'"]');if(t)cur.note=t.value;}
  cur.status=b.dataset.act;cur.updatedAt=new Date().toISOString();
  save();render();
});
document.getElementById('cards').addEventListener('input',e=>{
  const t=e.target.closest('textarea[data-note]');if(!t)return;
  ledger.levels[t.dataset.note].note=t.value;save();
});
document.getElementById('exportBtn').addEventListener('click',()=>{
  const out={schemaVersion:1,gameId:'beads',updatedAt:new Date().toISOString(),levels:{}};
  for(const u of UIDS.slice().sort())out.levels[u]=ledger.levels[u];
  const blob=new Blob([JSON.stringify(out,null,2)+'\\n'],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='face-review.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
});
document.getElementById('importFile').addEventListener('change',e=>{
  const f=e.target.files[0];if(!f)return;const err=document.getElementById('importErr');err.textContent='';
  const rd=new FileReader();
  rd.onload=()=>{try{
    const j=JSON.parse(rd.result);
    if(!j||typeof j!=='object'||j.schemaVersion!==1||!j.levels||typeof j.levels!=='object')throw new Error('schemaVersion 必须为 1 且含 levels 对象');
    for(const u of UIDS){const v=j.levels[u];if(v&&typeof v==='object'&&['pending','confirmed','issue','refined'].includes(v.status))ledger.levels[u]={status:v.status,note:typeof v.note==='string'?v.note:'',updatedAt:typeof v.updatedAt==='string'?v.updatedAt:''};}
    save();render();
  }catch(ex){err.textContent='导入失败：'+ex.message}};
  rd.readAsText(f);e.target.value='';
});
render();
`;

export function renderReviewHtml(model) {
  const data = JSON.stringify(model).replace(/</g, '\\u003c');
  const tabs = ['all', ...FACE_REVIEW_STATUSES]
    .map((s, i) => `<button data-status="${s}"${i === 0 ? ' class="on"' : ''}>${['全部', '待确认', '已确认通过', '待精修', '已精修待复核'][i]}</button>`)
    .join('');
  const opts = ['<option value="all">全部章</option>']
    .concat(model.chapters.map((c) => `<option value="${c.id}">${c.title}</option>`));
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>关卡豆面确认审阅 · ${model.gameId}</title><style>${CSS}</style></head>
<body>
<header>
<h1>关卡豆面确认审阅（共 ${model.levels.length} 关）</h1>
<div class="bar"><div class="stats" id="stats"></div></div>
<div class="bar"><div class="tabs" id="tabs">${tabs}</div>
<select id="chapterSel" aria-label="按章筛选">${opts.join('')}</select>
<select id="issueSel" aria-label="按问题筛选">
<option value="all">全部问题</option>
<option value="soloPattern">① 正位独豆（目标盘8邻同色孤点）</option>
<option value="solo">① 错豆独豆（错豆盘面8邻同色孤点）</option>
<option value="tierViol">② 档位不符</option>
<option value="heartDev">② 心流档位偏离</option>
<option value="notFull">③ 非全错豆</option>
<option value="lowRatio">③ 错豆比例&lt;95%</option>
<option value="ironAny">④ 烫豆风险（任一）</option>
<option value="thin1px">④ 1格细丝(≥6)</option>
<option value="closeAdj">④ 烫平近色糊团(≥12%)</option>
<option value="smallHoles">④ 小针眼内孔</option>
<option value="lightEdge">④ 浅色撞垫(≥35%)</option>
</select>
<select id="viewSel" aria-label="视图模式">
<option value="both">对比（豆面+装裱烫豆）</option>
<option value="pattern">仅豆面</option>
<option value="iron">仅装裱烫豆</option>
</select>
<select id="matSel" aria-label="桌垫画芯底色">
<option value="warm">暖纸 #F5EFE6</option>
<option value="sakura">樱窗 #F7E3EA</option>
<option value="sky">晴空 #DFEFFA</option>
<option value="forest">林间 #DCEFD9</option>
</select>
<input type="search" id="search" placeholder="搜索 uid / 关卡名" aria-label="搜索">
<button id="exportBtn">导出反馈 JSON</button>
<label><input type="file" id="importFile" accept=".json">导入已有反馈</label><span class="err" id="importErr"></span></div>
</header>
<main><div id="cards"></div></main>
<script>const MODEL=${data};</script>
<script>${PAGE_JS}</script>
</body></html>
`;
}

// ---------- CLI（spec §3.3）----------

const USAGE = '用法: node tools/scripts/level-face-review.mjs [--game=beads] [--out=temp/level-face-review/index.html] [--ledger=games/beads/design/levels/review/face-review.json]';

export function runFaceReviewCli(argv = process.argv.slice(2)) {
  let game = 'beads';
  let outRel = join('temp', 'level-face-review', 'index.html');
  let ledgerRel = join('games', 'beads', 'design', 'levels', 'review', 'face-review.json');
  for (const a of argv) {
    const m = /^--(game|out|ledger)=(.*)$/.exec(a);
    if (!m) {
      process.stderr.write(`[level-face-review] 未知参数: ${a}\n${USAGE}\n`);
      return { exitCode: 2, outPath: '', summary: null };
    }
    if (m[1] === 'game') game = m[2];
    else if (m[1] === 'out') outRel = m[2];
    else ledgerRel = m[2];
  }
  const outPath = resolve(repoRoot, outRel);
  const ledgerPath = resolve(repoRoot, ledgerRel);
  let model;
  try {
    model = loadFaceReviewModel({ game, ledgerPath });
  } catch (e) {
    const tag = e instanceof LedgerError ? '台账解析失败' : '生成失败';
    process.stderr.write(`[level-face-review] ${tag}: ${e.message}\n`);
    return { exitCode: 2, outPath: '', summary: null };
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, renderReviewHtml(model), 'utf8');
  const s = { total: model.levels.length, pending: 0, confirmed: 0, issue: 0, refined: 0, warnLegibility: 0 };
  for (const lv of model.levels) {
    s[model.ledger.levels[lv.uid].status]++;
    if (!lv.legibility.ok) s.warnLegibility++;
  }
  process.stdout.write(JSON.stringify(s) + '\n');
  return { exitCode: 0, outPath, summary: s };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = runFaceReviewCli().exitCode;
}

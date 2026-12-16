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
      hexes: resolveHexes(j, root, game, demoPalette, brandCache),
      legibility: { ok: v.ok, hits: v.fails.map((f) => f.k) },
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
canvas{width:100%;image-rendering:pixelated;display:block;border:1px solid #dadce0;border-radius:6px;background:#eceff1;max-width:480px}
details{margin:6px 0}
summary{cursor:pointer;color:#1a73e8}
.acts{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.acts button{font:inherit;padding:4px 12px;border:1px solid #bdc1c6;border-radius:6px;background:#fff;cursor:pointer}
.acts button.on{background:#202124;color:#fff;border-color:#202124}
textarea{display:block;width:100%;max-width:640px;min-height:56px;margin-top:8px;font:inherit;padding:6px;border:1px solid #bdc1c6;border-radius:6px;box-sizing:border-box}
.err{color:#d93025;margin-left:8px}
.grid2{display:flex;gap:16px;flex-wrap:wrap}
`;

const PAGE_JS = `
const UIDS = MODEL.levels.map(l=>l.uid);
const KEY='beads-level-face-review:v1';
let ledger=JSON.parse(JSON.stringify(MODEL.ledger));
try{
  const d=JSON.parse(localStorage.getItem(KEY)||'null');
  if(d&&d.baseGeneratedAt===MODEL.generatedAt&&d.ledger&&d.ledger.levels){
    for(const u of UIDS){const e=d.ledger.levels[u];if(e&&['pending','confirmed','issue','refined'].includes(e.status))ledger.levels[u]={status:e.status,note:typeof e.note==='string'?e.note:'',updatedAt:typeof e.updatedAt==='string'?e.updatedAt:''};}
  }
}catch(e){}
let filterStatus='all',filterChapter='all',query='';
function save(){try{localStorage.setItem(KEY,JSON.stringify({baseGeneratedAt:MODEL.generatedAt,ledger}))}catch(e){}}
function counts(){const c={pending:0,confirmed:0,issue:0,refined:0};for(const u of UIDS)c[ledger.levels[u].status]++;return c}
function esc(s){return String(s).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]))}
function idxOf(ch){if(ch>='1'&&ch<='9')return ch.charCodeAt(0)-48;if(ch>='A'&&ch<='Z')return ch.charCodeAt(0)-55;return null}
function hexFor(lv,ch){if(ch==='x')return 'x';if(ch==='.')return '.';const i=idxOf(ch);return (i&&lv.hexes[i-1])||'#33333D'}
function drawCell(ctx,x,y,s,fill){ctx.fillStyle=fill;ctx.fillRect(x,y,s,s)}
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
}
function drawMisplaced(cv,lv){
  const s=8,g=cv.getContext('2d');g.drawImage(document.querySelector('[data-canvas=pattern][data-uid='+JSON.stringify(lv.uid)+']'),0,0);
  for(let r=0;r<lv.rows;r++)for(let c=0;c<lv.cols;c++){
    const ch=lv.misplaced[r][c],hx=hexFor(lv,ch),x=c*s,y=r*s;
    if(hx==='.'||hx==='x')continue;
    g.fillStyle=hx;g.fillRect(x+1,y+1,s-2,s-2);
    if(lv.pattern[r][c]!==ch){g.strokeStyle='#ffffff';g.lineWidth=1;g.strokeRect(x+1.5,y+1.5,s-3,s-3);}
  }
}
function card(lv){
  const st=ledger.levels[lv.uid].status;
  const lg=lv.legibility.ok?'<span class="badge">豆面指标通过</span>':'<span class="badge warn">提示：'+lv.legibility.hits.join(',')+'</span>';
  const refined=st==='refined'?'<span class="badge refined">已精修·待复核</span>':'';
  const note=(st==='issue'||st==='refined')?'<textarea data-note="'+lv.uid+'" placeholder="写清哪格/什么问题/期望效果">'+esc(ledger.levels[lv.uid].note)+'</textarea>':'';
  return '<section class="card s-'+st+'" data-uid="'+lv.uid+'">'
    +'<div class="ttl"><b>'+lv.uid+'</b><span>'+esc(lv.name)+'</span>'
    +'<span class="meta">'+esc(lv.chapterTitle||'无章')+' · '+lv.cols+'×'+lv.rows+' · '+lv.colorCount+' 色 · '+lv.beadCount+' 珠</span>'+lg+refined+'</div>'
    +'<div class="grid2"><div style="flex:1;min-width:240px"><canvas data-canvas="pattern" data-uid="'+lv.uid+'"></canvas></div></div>'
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
  if(query&&!(lv.uid.toLowerCase().includes(query)||lv.name.toLowerCase().includes(query)))return false;
  return true;
}
function render(){
  const c=counts();
  document.getElementById('stats').innerHTML='<span>总 '+UIDS.length+'</span><span>待确认 '+c.pending+'</span><span>已确认通过 '+c.confirmed+'</span><span>待精修 '+c.issue+'</span><span>已精修待复核 '+c.refined+'</span>';
  document.getElementById('cards').innerHTML=MODEL.levels.filter(visible).map(card).join('');
  for(const lv of MODEL.levels){
    const p=document.querySelector('canvas[data-canvas=pattern][data-uid="'+lv.uid+'"]');
    if(!p)continue;
    drawPattern(p,lv);
    const m=document.querySelector('canvas[data-canvas=misplaced][data-uid="'+lv.uid+'"]');
    if(m)drawMisplaced(m,lv);
  }
}
document.getElementById('tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-status]');if(!b)return;filterStatus=b.dataset.status;for(const x of document.querySelectorAll('#tabs button'))x.classList.toggle('on',x===b);render()});
document.getElementById('chapterSel').addEventListener('change',e=>{filterChapter=e.target.value;render()});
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

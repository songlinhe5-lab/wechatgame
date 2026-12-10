#!/usr/bin/env node
/**
 * Architecture guard — the executable version of ADR-0002 / ADR-0003.
 *
 * Rules enforced (see docs/architecture/control-manifest.md §0):
 *   L2  packages/framework/src/core/** must not touch cc / wx / DOM / DOM globals,
 *       nor import adapters/ platform/ compose/ (core must run on bare Node).
 *   L3  games/<game>/src/** must not import cc.
 *   L4  no Math.random() anywhere in framework core or game logic.
 *   §3  no #rrggbb colour literals outside a view/palette.ts file.
 *   §5  no bare localStorage / wx.setStorageSync outside the platform layer.
 *   L1  reports any .scene / .prefab present (editor-generated only).
 *   L6  beads internal runtime dependencies: no view ↔ game cycle, no save → view;
 *       registered legacy edges are explicit and must shrink rather than grow.
 *   §20 UI architecture (ADR-0032 §8 / control-manifest §20; beads only):
 *       -1 dialogs with scrim + paper must go through drawModalFrame
 *       -2 no rgba()/rgb() literals outside ui-theme / palette
 *       -3 no screen/overlay/phase comparisons in view/** (registered exceptions aside)
 *       -4 a panel's hit*() must reuse that panel's *Layout()
 *       -5 no _screen / _overlay flags — navigation only through Navigator
 *
 * Usage:
 *   node tools/scripts/check-architecture.mjs [--json] [--strict-scenes] [--selftest]
 *
 * `--selftest` runs the §20 negative samples (each rule must fire) and exits;
 * it is wired into `selftest:fast`, so `pnpm run verify` covers the guard.
 *
 * Exit code 0 = clean, 1 = violations found.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, basename, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SKIP_DIRS = new Set(['node_modules', '.git', 'coverage', 'dist', 'build', 'library', 'temp', 'local', '.workbuddy']);

const args = process.argv.slice(2);
const AS_JSON = args.includes('--json');
const STRICT_SCENES = args.includes('--strict-scenes');
const AS_SELFTEST = args.includes('--selftest');

/** Strip line and block comments while preserving line numbers. */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** Recursively collect files under `dir` whose name matches `predicate`. */
function walk(dir, predicate, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.') continue;
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, predicate, out);
    else if (predicate(entry.name)) out.push(full);
  }
  return out;
}

const isTs = (name) => /\.(ts|tsx|mts|cts)$/.test(name);
const isScene = (name) => /\.(scene|prefab|meta)$/.test(name);

const violations = [];
const warnings = [];

function report(rule, file, line, message) {
  violations.push({ rule, file: relative(ROOT, file), line, message });
}

/** Read a file as text, returning null when unreadable. */
function read(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** Scan one TypeScript file line by line against the rule set. */
function scanTs(file, rules) {
  const raw = read(file);
  if (raw === null) return;
  const lines = raw.split('\n');
  const cleaned = stripComments(raw).split('\n');

  for (let i = 0; i < lines.length; i++) {
    const text = cleaned[i] ?? '';
    for (const rule of rules) {
      if (rule.pattern.test(text)) {
        report(rule.id, file, i + 1, rule.message);
      }
      rule.pattern.lastIndex = 0;
    }
  }
}

// ─────────────────────────────────────────────────────────── rule definitions

const CC_IMPORT = {
  id: 'L2/L3',
  message: "imports 'cc' — engine code must stay in adapters/cocos/bindings.ts",
  pattern: /(from\s+['"]cc['"])|(require\(\s*['"]cc['"]\s*\))/,
};
const WX_GLOBAL = {
  id: 'L2',
  message: 'touches the wx global — platform differences belong in src/platform',
  pattern: /(from\s+['"]wx['"])|(\bwx\s*\.)/,
};
const DOM_GLOBAL = {
  id: 'L2',
  message: 'touches the DOM — core must run on bare Node',
  pattern: /\b(window|document|localStorage|sessionStorage)\s*[.[]/,
};
const CORE_LAYER_IMPORT = {
  id: 'L2',
  message: 'core imports a higher layer (adapters/platform/compose) — the arrow must point inward',
  pattern: /from\s+['"][^'"]*\/(adapters|platform|compose)\//,
};
const CHANNEL_LEAK = {
  id: 'L2-channel-leak',
  message: 'adapters / cocos host scripts must not access wx./tt. globals directly — route via EngineHostEnv/MiniGameDriver',
  pattern: /\b(?:wx|tt)\s*\.|globalThis\s*(?:as\b[^)]*)?\)?\s*\.\s*(?:wx|tt)\b|\.\s*(?:wx|tt)\s*\?\./,
};
const MATH_RANDOM = {
  id: 'L4',
  message: 'uses Math.random() — use services.rng (createRng(seed)) for determinism',
  pattern: /Math\.random\s*\(/,
};
const HEX_COLOR = {
  id: '§3',
  message: 'hard-coded #rrggbb colour — put colours in view/palette.ts',
  pattern: /['"]#[0-9a-fA-F]{3,8}['"]/,
};
const RAW_STORAGE = {
  id: '§5',
  message: 'uses storage API directly — go through the Storage/ SaveManager abstraction',
  pattern: /\b(wx\.setStorageSync|wx\.getStorageSync|localStorage\.setItem|localStorage\.getItem)\s*\(/,
};
const GAME_IMPORT_CC = CC_IMPORT;

// ── ADR-0035 §5.2 S-4: open-data subdomain isolation
// `games/<game>/opendata/**` is a separate JS runtime. It may use `wx` (that is
// its whole point) but must not import framework or main-game source.
const OPENDATA_MAIN_IMPORT = {
  id: 'ADR-0035/S-4',
  message: 'open-data subdomain imports main domain / framework — keep it standalone',
  pattern: /from\s+['"](?:@wxgame\/framework|[^'"]*\/src\/|[^'"]*packages\/)/,
};
const OPENDATA_CC_IMPORT = {
  id: 'ADR-0035/S-4',
  message: "open-data subdomain imports 'cc' — it must stay engine-free",
  pattern: /(from\s+['"]cc['"])|(require\(\s*['"]cc['"]\s*\))/,
};

/** Pure helper so `--selftest` can exercise the opendata rule. */
function opendataSourceViolations(source) {
  const rules = [OPENDATA_MAIN_IMPORT, OPENDATA_CC_IMPORT, MATH_RANDOM];
  const hits = [];
  const lines = stripComments(source).split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    for (const rule of rules) {
      if (rule.pattern.test(lines[i])) hits.push({ rule: rule.id, line: i + 1, message: rule.message });
      rule.pattern.lastIndex = 0;
    }
  }
  return hits;
}

// ── §20 UI architecture rules (ADR-0032 §8 / control-manifest §20)
// Only beads is scanned: it is the game that owns the ui/ layer.

/** Registered legacy deviations — see control-manifest §20 "现状" notes (UI-51). */
const UI_ARCH_EXCEPTIONS = new Map([
  // WXG-T-420 / Phase1 A4：全部视图层 `phase/overlay` 直判已归零。
]);

/** Files allowed to hold the raw colour / chrome primitives by definition. */
// `[WXG-T-1222]` 包 3：`view/dialog-shell.ts`（chrome 四件套定义）与 `view/dialog-template.ts`
// （整版组装唯一入口）入 kit —— 弹窗外观原语只允许在这四处存在。
const UI_KIT_FILES = new Set([
  'view/ui-theme.ts',
  'view/palette.ts',
  'view/modal-frame.ts',
  'view/dialog-shell.ts',
  'view/dialog-template.ts',
]);

const RGB_LITERAL = {
  id: '§20-2',
  message: "遮罩色就地写 rgba()/rgb() —— 只经 UiTheme",
  pattern: /['"](?:rgba?|hsla?)\(/,
};
const NAV_COMPARE = {
  id: '§20-3',
  message: 'View 里出现 screen / overlay / phase 判断 —— 改吃只读 ViewModel',
  pattern: /\b(screen|overlay|phase)\s*[!=]==/,
};
const LEGACY_NAV_FIELD = {
  id: '§20-5',
  message: '壳持导航标志位 —— 屏幕 / 覆盖层只能由 Navigator 栈投影',
  pattern: /\bthis\._(screen|overlay)\b|\b_(screen|overlay)\s*[:=]/,
};

/** Scan comment-stripped text line by line against `rules`. */
function scanSource(source, rules) {
  const lines = stripComments(source).split('\n');
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    for (const rule of rules) {
      if (rule.pattern.test(lines[i])) hits.push({ rule: rule.id, line: i + 1, message: rule.message });
      rule.pattern.lastIndex = 0;
    }
  }
  return hits;
}

/** 1-based line of the first match, falling back to 1. */
function lineOf(text, pattern) {
  const m = pattern.exec(text);
  return m && m.index !== undefined ? text.slice(0, m.index).split('\n').length : 1;
}

/** §21 机器人 / 回放边界（ADR-0038 DEC-1；EP15-S5）。 */
const BOT_UI_IMPORT = {
  id: '§21-a',
  message: 'bot/** 引用 UI / palette —— 策略必须纯逻辑（ADR-0038 DEC-1）',
  pattern: /from\s+['"][^'"]*\/(view|ui)\//,
};
const BOT_RANDOM = {
  id: '§21-b',
  message: 'bot/** 手搓随机 —— 策略必须确定性（禁 Math.random / services.rng / createRng）',
  pattern: /(Math\.random\s*\()|(\bservices\.rng\b)|(\bcreateRng\s*\()/,
};
const UI_BOT_IMPORT = {
  id: '§21-c',
  message: 'view / ui 直接 import bot —— UI 只经 replay 视图模型取只读数据（ADR-0038 DEC-1）',
  pattern: /from\s+['"][^'"]*\/bot\//,
};
const REPLAY_UI_IMPORT = {
  id: '§21-d',
  message: 'replay/** 依赖 UI / palette —— 回放设施必须无头可跑（ADR-0038 DEC-1）',
  pattern: /from\s+['"][^'"]*\/(view|ui)\/|from\s+['"][^'"]*palette/,
};
const DIAG_PLUGIN_IMPORT = {
  id: 'L6-diagnostics-isolation',
  message: '玩法/系统/视图层禁止引入诊断插件集（diagnostics/*-plugins）—— 工程插件只从宿主组合根挂载',
  pattern: /from\s+['"][^'"]*(?:diagnostics\/(?:beads-)?plugins|core\/diagnostics\/plugins)/,
};
const DIAG_GLOBAL_WRITE = {
  id: 'L6-diagnostics-isolation',
  message: '业务/视图代码禁止直写 globalThis.__* 调试全局 —— 请迁入 diagnostics/ 插件',
  pattern: /\bglobalThis\b[^;\n]*\.__[A-Z0-9_]+\s*=/,
};

/** §20 violations for one `games/beads/src` file; pure so the selftest shares it. */
function beadsUiViolations(rel, source) {
  const out = [];
  const body = stripComments(source);

  // §20-1: scrim + paper drawn in the same file ⇒ must be ModalFrame.
  // `[WXG-T-1222]` 包 3：整版组装者放行 —— 文件内已有 `drawDialogTemplate(` 整版调用时，
  // 其余 `scrimFill` 属路由平级前置遮罩（`{name}:scrim` 容器）、`drawPaperPanel` 属内容腿，
  // 不构成「手搓弹窗」（判例 = `view/view-model.ts` buy:scrim + finish 货架）。
  if (
    !UI_KIT_FILES.has(rel) &&
    /scrimFill\s*\(/.test(body) &&
    /drawPaperPanel\s*\(/.test(body) &&
    !/drawModalFrame\s*\(/.test(body) &&
    !/drawDialogTemplate\s*\(/.test(body)
  ) {
    out.push({
      rule: '§20-1',
      line: lineOf(body, /scrimFill\s*\(/),
      message: '自造弹窗（遮罩 + 纸面板）—— 弹窗 chrome 必须走 drawModalFrame',
    });
  }

  // §20-1（包 3 收紧）：弹窗 chrome 四件套（底板 / 标题 / 关闭叉 / 弹窗钮）禁止
  // view / systems / ui 直调 —— 弹窗必须整版走 `drawDialogTemplate`（spec
  // `beads-dialog-template-play §20-1`）；kit 自身（dialog-shell / dialog-template）除外。
  if (!UI_KIT_FILES.has(rel)) {
    const direct = /drawDialog(?:Plate|Title|Close|ActionButton)\s*\(/.exec(body);
    if (direct) {
      out.push({
        rule: '§20-1',
        line: lineOf(body, /drawDialog(?:Plate|Title|Close|ActionButton)\s*\(/),
        message: '直调弹窗 chrome 四件套 —— 必须整版走 drawDialogTemplate',
      });
    }
  }

  // §20-2: colour primitives live in ui-theme / palette only.
  if ((rel.startsWith('view/') || rel.startsWith('ui/')) && !UI_KIT_FILES.has(rel)) {
    out.push(...scanSource(body, [RGB_LITERAL]));
  }

  // §20-3: views must not branch on navigation (registered deviations aside).
  if (rel.startsWith('view/') && !UI_ARCH_EXCEPTIONS.has(rel)) {
    out.push(...scanSource(body, [NAV_COMPARE]));
  }

  // §20-4: a panel's hit*() must reuse that panel's *Layout().
  if (/^systems\/[^/]+\.ts$/.test(rel)) {
    const layout = body.match(/export function (\w*[Ll]ayout)\s*\(/);
    const hit = body.match(/export function (hit\w+)\s*\(/);
    if (layout && hit && hit.index !== undefined) {
      const hitBody = body.slice(hit.index);
      if (!hitBody.includes(`${layout[1]}(`)) {
        out.push({
          rule: '§20-4',
          line: lineOf(body, new RegExp(`export function ${hit[1]}`)),
          message: `命中函数 ${hit[1]} 未复用 ${layout[1]}() —— 绘制与命中必须同布局`,
        });
      }
    }
  }

  // §20-5: no navigation flags anywhere in the game; the stack is the state.
  out.push(...scanSource(body, [LEGACY_NAV_FIELD]));

  // §21: bot / replay 分层（EP15-S5）。
  if (rel.startsWith('bot/')) out.push(...scanSource(body, [BOT_UI_IMPORT, BOT_RANDOM]));
  if (rel.startsWith('view/') || rel.startsWith('ui/')) {
    out.push(...scanSource(body, [UI_BOT_IMPORT]));
  }
  if (rel.startsWith('replay/')) out.push(...scanSource(body, [REPLAY_UI_IMPORT]));
  if (
    rel.startsWith('game/') ||
    rel.startsWith('entities/') ||
    rel.startsWith('systems/') ||
    rel.startsWith('view/')
  ) {
    out.push(...scanSource(body, [DIAG_PLUGIN_IMPORT]));
  }
  if (!rel.startsWith('diagnostics/')) {
    out.push(...scanSource(body, [DIAG_GLOBAL_WRITE]));
  }

  return out;
}

/** L6 存量反向边（WXG-T-420 / Phase1 A4）：已全部收敛清零。 */
const GAME_VIEW_EXCEPTIONS = new Map([
]);

function channelLeakViolations(source) {
  const out = [];
  const cleaned = stripComments(source).split('\n');
  for (let i = 0; i < cleaned.length; i++) {
    const text = cleaned[i] ?? '';
    if (CHANNEL_LEAK.pattern.test(text)) {
      out.push({ rule: CHANNEL_LEAK.id, line: i + 1, message: CHANNEL_LEAK.message });
    }
    CHANNEL_LEAK.pattern.lastIndex = 0;
  }
  return out;
}

/** Static relative imports; type-only declarations are erased and do not enter the runtime graph. */
function beadImports(rel, source) {
  const body = stripComments(source);
  const out = [];
  const pattern = /(?:^|\n)[ \t]*(import|export)\s+([^;]+);/g;
  let match;
  while ((match = pattern.exec(body)) !== null) {
    const statement = match[2].trim();
    const spec = statement.match(/\bfrom\s*['"](\.[^'"]+)['"]/) ?? statement.match(/^['"](\.[^'"]+)['"]/);
    if (!spec) continue;
    const target = posix.normalize(posix.join(posix.dirname(rel), spec[1])).replace(/\.js$/, '.ts');
    const line = body.slice(0, match.index).split('\n').length + (match[0].startsWith('\n') ? 1 : 0);
    out.push({ target, typeOnly: /^type\b/.test(statement), line });
  }
  return out;
}

/** L6 direction + runtime-cycle checks; pure so negative samples exercise the production rule. */
function beadsDependencyViolations(files) {
  const out = [];
  const known = new Set(files.map((f) => f.file));
  const graph = new Map();
  for (const entry of files) {
    const imports = beadImports(entry.file, entry.src);
    graph.set(entry.file, imports.filter((i) => !i.typeOnly && known.has(i.target)));
    for (const edge of imports) {
      const key = `${entry.file} -> ${edge.target}`;
      if (entry.file.startsWith('game/save') && edge.target.startsWith('view/') && !GAME_VIEW_EXCEPTIONS.has(key)) {
        out.push({ rule: 'L6-save', file: entry.file, line: edge.line, message: '存档层依赖 view —— id 清单与校验应下沉 config' });
      } else if (!edge.typeOnly && entry.file.startsWith('view/') && edge.target.startsWith('game/')) {
        out.push({ rule: 'L6-direction', file: entry.file, line: edge.line, message: 'view 运行时依赖 game —— 只允许 import type 快照契约' });
      } else if (!edge.typeOnly && entry.file.startsWith('game/') && edge.target.startsWith('view/') && !GAME_VIEW_EXCEPTIONS.has(key)) {
        out.push({ rule: 'L6-direction', file: entry.file, line: edge.line, message: '新增 game → view 运行时依赖 —— 旧边须逐条登记且只减不增' });
      } else if (
        !edge.typeOnly &&
        entry.file.startsWith('features/') &&
        entry.file !== 'features/index.ts' &&
        entry.file !== 'features/types.ts' &&
        edge.target.startsWith('features/') &&
        edge.target !== 'features/types.ts'
      ) {
        out.push({ rule: 'L6-feature-isolation', file: entry.file, line: edge.line, message: 'feature 模块禁止横向交叉引用 peer feature，仅允许依赖 ./types.js' });
      }
    }
  }

  const state = new Map();
  const stack = [];
  const seen = new Set();
  function visit(file) {
    state.set(file, 1);
    stack.push(file);
    for (const edge of graph.get(file) ?? []) {
      if (!state.has(edge.target)) visit(edge.target);
      else if (state.get(edge.target) === 1) {
        const cycle = [...stack.slice(stack.indexOf(edge.target)), edge.target];
        const key = cycle.slice(0, -1).sort().join(' -> ');
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ rule: 'L6-cycle', file, line: edge.line, message: `运行时循环依赖：${cycle.join(' -> ')}` });
        }
      }
    }
    stack.pop();
    state.set(file, 2);
  }
  for (const file of known) if (!state.has(file)) visit(file);
  return out;
}

function classifyFrameworkLayer(rel) {
  if (rel === 'index.ts') return 'entry';
  if (rel.startsWith('contracts/')) return 'L0';
  if (rel.startsWith('toolkit/')) return 'L1';
  if (/^core\/(?:math|pool|fsm|save|config|loop)\//.test(rel) || rel === 'core/events/event-bus.ts') {
    return 'L1';
  }
  if (rel.startsWith('gesture/') || rel.startsWith('render/') || rel.startsWith('core/')) return 'L2';
  if (rel === 'adapters/cocos/bindings.ts' || rel.startsWith('compose/') || rel.startsWith('runtime/')) {
    return 'L4';
  }
  if (rel.startsWith('adapters/')) return 'L3a';
  if (rel.startsWith('platform/')) return 'L3b';
  return 'other';
}

/** 6-layer capability dependency guard for `packages/framework/src/**` (ADR-0040). */
function frameworkLayerViolations(files) {
  const out = [];
  for (const entry of files) {
    const srcLayer = classifyFrameworkLayer(entry.file);
    if (srcLayer === 'entry' || srcLayer === 'other') continue;
    const body = stripComments(entry.src);
    const pattern = /(?:^|\n)[ \t]*(?:import|export)\s+([^;]+);/g;
    let match;
    while ((match = pattern.exec(body)) !== null) {
      const statement = match[1].trim();
      const spec = statement.match(/\bfrom\s*['"](\.[^'"]+)['"]/) ?? statement.match(/^['"](\.[^'"]+)['"]/);
      if (!spec) continue;
      const targetRel = posix.normalize(posix.join(posix.dirname(entry.file), spec[1])).replace(/\.js$/, '.ts');
      const targetLayer = classifyFrameworkLayer(targetRel);
      const line = body.slice(0, match.index).split('\n').length + (match[0].startsWith('\n') ? 1 : 0);

      if (srcLayer === 'L0' && targetLayer !== 'L0') {
        out.push({
          rule: 'L0-contracts',
          file: entry.file,
          line,
          message: `L0 contracts 只能导入同层 contracts，禁止引用 ${targetRel} (${targetLayer})`,
        });
      } else if (srcLayer === 'L1' && targetLayer !== 'L0' && targetLayer !== 'L1') {
        out.push({
          rule: 'L1-toolkit',
          file: entry.file,
          line,
          message: `L1 toolkit 禁止向上引用 ${targetRel} (${targetLayer})`,
        });
      } else if (srcLayer === 'L2' && !['L0', 'L1', 'L2'].includes(targetLayer)) {
        out.push({
          rule: 'L2-subsystems',
          file: entry.file,
          line,
          message: `L2 子系统禁止反向依赖上层 ${targetRel} (${targetLayer})`,
        });
      } else if (srcLayer === 'L3a' && (targetLayer === 'L3b' || targetLayer === 'L4')) {
        out.push({
          rule: 'L3-adapter-isolation',
          file: entry.file,
          line,
          message: `L3a 渲染/引擎适配器禁止依赖 ${targetRel} (${targetLayer})`,
        });
      } else if (srcLayer === 'L3b' && (targetLayer === 'L3a' || targetLayer === 'L4')) {
        out.push({
          rule: 'L3-platform-isolation',
          file: entry.file,
          line,
          message: `L3b 平台适配层禁止依赖 ${targetRel} (${targetLayer})`,
        });
      }
    }
  }
  return out;
}

/** §20/L6 negative samples: every rule must fire, every registered exception must pass. */
function runSelftest() {
  const cases = [
    {
      name: '§20-1 手搓弹窗被拦',
      file: 'view/hand-rolled.ts',
      src: 'const f = scrimFill(rgb, 0.5);\ndrawPaperPanel(b, 0, 0, 10, 10, p);',
      want: '§20-1',
    },
    {
      name: '§20-1 ModalFrame 放行',
      file: 'view/good.ts',
      src: 'scrimFill(rgb, 0.5); drawPaperPanel(b, 0, 0, 1, 1, p); drawModalFrame(b, spec);',
      want: null,
    },
    // `[WXG-T-1222]` 包 3：chrome 四件套直调收紧（spec §20-1）。
    { name: '§20-1 四件套直调被拦', file: 'view/x.ts', src: 'drawDialogTitle(b, p, 0, 0, "clear", "过关", ink);', want: '§20-1' },
    { name: '§20-1 systems 直调四件套被拦', file: 'systems/x-panel.ts', src: 'drawDialogClose(b, p, 0, 0, false);', want: '§20-1' },
    { name: '§20-1 drawDialogTemplate 整版放行', file: 'view/x.ts', src: 'drawDialogTemplate(b, p, layout, spec);', want: null },
    { name: '§20-1 kit 自身四件套放行', file: 'view/dialog-template.ts', src: 'drawDialogPlate(b, p, 0, 0, 1, 1, id, fx);', want: null },
    { name: '§20-1 整版组装者 scrim+paper 放行', file: 'view/good.ts', src: 'scrimFill(rgb, 0.5); drawPaperPanel(b, 0, 0, 1, 1, p); drawDialogTemplate(b, p, layout, spec);', want: null },
    { name: '§20-2 就地 rgba 被拦', file: 'view/x.ts', src: "const s = 'rgba(0,0,0,0.5)';", want: '§20-2' },
    { name: '§20-2 UiTheme 放行', file: 'view/ui-theme.ts', src: "const s = 'rgba(0,0,0,0.5)';", want: null },
    { name: '§20-3 overlay 判断被拦', file: 'view/y.ts', src: "if (overlay === 'levels') {}", want: '§20-3' },
    { name: '§20-3 !== 判断被拦', file: 'view/y.ts', src: "if (phase !== 'play') {}", want: '§20-3' },
    // Phase1 A4：`view/view-model.ts` 已摘除 `UI_ARCH_EXCEPTIONS` ⇒ 同一条判断重新入扫必须红
    { name: '§20-3 view-model 豁免已摘 ⇒ 重新入扫', file: 'view/view-model.ts', src: "if (overlay === 'levels') {}", want: '§20-3' },
    // WXG-T-420 T7：`view/meta-view.ts` 已从 `UI_ARCH_EXCEPTIONS` 摘除 ⇒ 同一名不再享有放行
    { name: '§20-3 菜单侧豁免已摘 ⇒ 重新入扫', file: 'view/meta-view.ts', src: "if (overlay === 'levels') {}", want: '§20-3' },
    {
      name: '§20-4 命中另算被拦',
      file: 'systems/x-panel.ts',
      src: 'export function xLayout() { return {}; }\nexport function hitX() { return null; }',
      want: '§20-4',
    },
    {
      name: '§20-4 命中复用布局放行',
      file: 'systems/x-panel.ts',
      src: 'export function xLayout() { return {}; }\nexport function hitX() { const l = xLayout(); return null; }',
      want: null,
    },
    { name: '§20-5 标志位被拦', file: 'game/beads-shell.ts', src: "this._overlay = 'levels';", want: '§20-5' },
    { name: '§20-5 Navigator 放行', file: 'ui/phase-route-binder.ts', src: 'this._nav.push(route);', want: null },
    // §21 机器人 / 回放边界（EP15-S5）。
    { name: '§21-a bot 引 view 被拦', file: 'bot/policy-x.ts', src: "import { x } from '../view/ui-theme.js';", want: '§21-a' },
    { name: '§21-b bot 手搓随机被拦', file: 'bot/policy-x.ts', src: 'const n = Math.random();', want: '§21-b' },
    { name: '§21-b bot 走 services.rng 被拦', file: 'bot/policy-x.ts', src: 'const n = game.services.rng.next();', want: '§21-b' },
    { name: '§21-b bot 纯逻辑放行', file: 'bot/policy-x.ts', src: "import { T } from '../config/tuning.js';", want: null },
    { name: '§21-c view 直连 bot 被拦', file: 'view/replay-x.ts', src: "import { decide } from '../bot/registry.js';", want: '§21-c' },
    { name: '§21-c ui 直连 bot 被拦', file: 'ui/play-x.ts', src: "import { decide } from '../bot/registry.js';", want: '§21-c' },
    { name: '§21-c view 经 replay 视图模型放行', file: 'view/replay-x.ts', src: "import type { ReplayViewModel } from '../replay/view-model.js';", want: null },
    { name: '§21-d replay 引 view 被拦', file: 'replay/x.ts', src: "import { draw } from '../view/play-page.js';", want: '§21-d' },
    { name: '§21-d replay 引 palette 被拦', file: 'replay/x.ts', src: "import { p } from '../view/palette.js';", want: '§21-d' },
    { name: '§21-d replay 纯设施放行', file: 'replay/x.ts', src: "import { createRngFromState } from '@wxgame/framework';", want: null },
    // E4 诊断/调试插件隔离守卫。
    {
      name: 'L6-diagnostics-isolation game 引 beads-plugins 被拦',
      file: 'game/beads-shell.ts',
      src: "import { createBeadsAppPlugins } from '../diagnostics/beads-plugins.js';",
      want: 'L6-diagnostics-isolation',
    },
    {
      name: 'L6-diagnostics-isolation view 直写 globalThis.__* 被拦',
      file: 'view/debug-layer.ts',
      src: 'globalThis.__WXG_HACK = 1;',
      want: 'L6-diagnostics-isolation',
    },
    {
      name: 'L6-diagnostics-isolation diagnostics 插件文件允许放行',
      file: 'diagnostics/beads-plugins.ts',
      src: "import { DevConsolePlugin } from '@wxgame/framework';\nconst g = globalThis as Record<string, unknown>;",
      want: null,
    },
  ];

  let pass = 0;
  let fail = 0;
  for (const c of cases) {
    const got = beadsUiViolations(c.file, c.src).map((v) => v.rule);
    const ok = c.want === null ? got.length === 0 : got.includes(c.want);
    if (ok) pass += 1;
    else fail += 1;
    console.log(`  ${ok ? '✅' : '❌'} ${c.name}${ok ? '' : ` —— got [${got.join(', ')}]`}`);
  }
  const dependencyCases = [
    {
      name: 'L6 view 运行时依赖 game 被拦',
      files: [{ file: 'view/probe.ts', src: "import { x } from '../game/state.js';" }],
      want: 'L6-direction',
    },
    {
      name: 'L6 view 仅类型依赖 game 放行',
      files: [{ file: 'view/probe.ts', src: "import type { BeadsSnapshot } from '../game/state.js';" }],
      want: null,
    },
    {
      name: 'L6 未登记 game → view 被拦',
      files: [{ file: 'game/probe.ts', src: "import { x } from '../view/x.js';" }],
      want: 'L6-direction',
    },
    {
      name: 'L6 Phase1 A4 已摘除的 beads-shell → view 边重新入扫',
      files: [{ file: 'game/beads-shell.ts', src: "import { buildMetaView } from '../view/meta-view.js';" }],
      want: 'L6-direction',
    },
    {
      name: 'L6 features 横向交叉引用被拦',
      files: [
        { file: 'features/analytics-feature.ts', src: "import { OtaMemoryFeature } from './ota-memory-feature.js';" },
        { file: 'features/ota-memory-feature.ts', src: 'export class OtaMemoryFeature {}' },
      ],
      want: 'L6-feature-isolation',
    },
    {
      name: 'L6 features 仅引入 types 与 index 组装放行',
      files: [
        { file: 'features/analytics-feature.ts', src: "import type { BeadsFeatureContext } from './types.js';" },
        { file: 'features/index.ts', src: "import { AnalyticsFeature } from './analytics-feature.js';" },
      ],
      want: null,
    },
    // WXG-T-420 T9：`game/beads-game.ts → view/view-model.ts` 已从 `GAME_VIEW_EXCEPTIONS` 摘除
    //（绑定上移到 `ui/play-binding.ts`）⇒ 同一条边重新入扫必须红。
    {
      name: 'L6 T9 已摘除的 game → view 边重新入扫',
      files: [{ file: 'game/beads-game.ts', src: "import { buildBeadsView } from '../view/view-model.js';" }],
      want: 'L6-direction',
    },
    {
      name: 'L6 未登记存档 → view 被拦',
      files: [{ file: 'game/save-probe.ts', src: "import { styleById } from '../view/bead-styles/registry.js';" }],
      want: 'L6-save',
    },
    {
      name: 'L6 运行时循环依赖被拦',
      files: [
        { file: 'game/a.ts', src: "import { b } from './b.js';" },
        { file: 'game/b.ts', src: "export { a } from './a.js';" },
      ],
      want: 'L6-cycle',
    },
    {
      name: 'L6 仅类型回边不构成运行时环',
      files: [
        { file: 'game/a.ts', src: "import { b } from './b.js';" },
        { file: 'game/b.ts', src: "import type { A } from './a.js';" },
      ],
      want: null,
    },
    {
      name: 'L6 普通单向依赖放行',
      files: [
        { file: 'game/a.ts', src: "import { b } from '../systems/b.js';" },
        { file: 'systems/b.ts', src: "import { c } from '../config/c.js';" },
        { file: 'config/c.ts', src: 'export const c = 1;' },
      ],
      want: null,
    },
  ];
  for (const c of dependencyCases) {
    const got = beadsDependencyViolations(c.files).map((v) => v.rule);
    const ok = c.want === null ? got.length === 0 : got.includes(c.want);
    if (ok) pass += 1;
    else fail += 1;
    console.log(`  ${ok ? '✅' : '❌'} ${c.name}${ok ? '' : ` —— got [${got.join(', ')}]`}`);
  }

  const channelCases = [
    { name: 'L2-channel-leak adapter 直调 wx. 被拦', src: 'const info = wx.getWindowInfo();', want: 'L2-channel-leak' },
    { name: 'L2-channel-leak host 直调 tt. 被拦', src: 'tt.createCanvas();', want: 'L2-channel-leak' },
    { name: 'L2-channel-leak globalThis.wx 被拦', src: 'const w = (globalThis as { wx?: any }).wx;', want: 'L2-channel-leak' },
    { name: 'L2-channel-leak 走 EngineHostEnv 放行', src: 'const q = hostEnv.getLaunchQuery();', want: null },
  ];
  for (const c of channelCases) {
    const got = channelLeakViolations(c.src).map((v) => v.rule);
    const ok = c.want === null ? got.length === 0 : got.includes(c.want);
    if (ok) pass += 1;
    else fail += 1;
    console.log(`  ${ok ? '✅' : '❌'} ${c.name}${ok ? '' : ` —— got [${got.join(', ')}]`}`);
  }

  const fwLayerCases = [
    {
      name: 'L0-contracts 引用 L1 被拦',
      files: [{ file: 'contracts/bad.ts', src: "import type { Rng } from '../core/math/rng.js';" }],
      want: 'L0-contracts',
    },
    {
      name: 'L1-toolkit 引用 L2 被拦',
      files: [{ file: 'toolkit/bad.ts', src: "import { GestureRecognizer } from '../gesture/gesture-recognizer.js';" }],
      want: 'L1-toolkit',
    },
    {
      name: 'L2-subsystems 引用 L3 platform 被拦',
      files: [{ file: 'gesture/bad.ts', src: "import { NodePlatform } from '../platform/node.js';" }],
      want: 'L2-subsystems',
    },
    {
      name: 'L3-adapter-isolation adapter 引用 platform 被拦',
      files: [{ file: 'adapters/canvas2d/bad.ts', src: "import { detectPlatform } from '../../platform/index.js';" }],
      want: 'L3-adapter-isolation',
    },
    {
      name: 'L3-platform-isolation platform 引用 adapters 被拦',
      files: [{ file: 'platform/bad.ts', src: "import { Canvas2DRenderer } from '../adapters/canvas2d/canvas2d-renderer.js';" }],
      want: 'L3-platform-isolation',
    },
    {
      name: 'L2-subsystems 依赖 L0 + L1 放行',
      files: [
        { file: 'gesture/good.ts', src: "import type { InputSnapshot } from '../contracts/gesture.js';\nimport { clamp } from '../toolkit/index.js';" },
      ],
      want: null,
    },
  ];
  for (const c of fwLayerCases) {
    const got = frameworkLayerViolations(c.files).map((v) => v.rule);
    const ok = c.want === null ? got.length === 0 : got.includes(c.want);
    if (ok) pass += 1;
    else fail += 1;
    console.log(`  ${ok ? '✅' : '❌'} ${c.name}${ok ? '' : ` —— got [${got.join(', ')}]`}`);
  }

  // ADR-0035 §5.2 S-4: open-data subdomain must stay standalone (wx allowed).
  const opendataCases = [
    {
      name: 'opendata 引用主域被拦',
      src: "import { openLevelRank } from '../../src/systems/rank-panel.js';",
      want: 'ADR-0035/S-4',
    },
    {
      name: 'opendata 引用 framework 被拦',
      src: "import { OPEN_DATA_VERSION } from '@wxgame/framework';",
      want: 'ADR-0035/S-4',
    },
    {
      name: 'opendata 使用 wx 放行',
      src: 'declare const wx: { onMessage(cb: (data: unknown) => void): void };',
      want: null,
    },
    {
      name: 'opendata 使用 Math.random 被拦',
      src: 'const x = Math.random();',
      want: 'L4',
    },
  ];
  for (const c of opendataCases) {
    const got = opendataSourceViolations(c.src).map((v) => v.rule);
    const ok = c.want === null ? got.length === 0 : got.includes(c.want);
    if (ok) pass += 1;
    else fail += 1;
    console.log(`  ${ok ? '✅' : '❌'} ${c.name}${ok ? '' : ` —— got [${got.join(', ')}]`}`);
  }

  // Exact line number preservation after multi-line /* ... */ block comments
  const multiLineSrc = ['/*', ' * line 2', ' * line 3', ' */', "import { x } from '../platform/node.js';"].join('\n');
  const lineHits = frameworkLayerViolations([{ file: 'gesture/line-check.ts', src: multiLineSrc }]);
  const lineOk = lineHits.length === 1 && lineHits[0].line === 5;
  if (lineOk) pass += 1;
  else fail += 1;
  console.log(`  ${lineOk ? '✅' : '❌'} 多行注释后违规行号精确保留${lineOk ? '' : ` —— got line=${lineHits[0]?.line}`}`);

  console.log(`\ncheck-architecture --selftest: PASS=${pass} FAIL=${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

if (AS_SELFTEST) runSelftest();

// ─────────────────────────────────────────────────────────── run the checks

const frameworkSrc = join(ROOT, 'packages/framework/src');
const coreDir = join(frameworkSrc, 'core');
const gamesDir = join(ROOT, 'games');

// engine-free layers (contracts, toolkit, gesture, render, core): full L2/L4 rule set
for (const layerDir of ['contracts', 'toolkit', 'gesture', 'render', 'core']) {
  for (const file of walk(join(frameworkSrc, layerDir), isTs)) {
    scanTs(file, [CC_IMPORT, WX_GLOBAL, DOM_GLOBAL, CORE_LAYER_IMPORT, MATH_RANDOM, RAW_STORAGE]);
  }
}

// 6-layer capability dependency matrix across packages/framework/src/**
{
  const fwFiles = [];
  for (const file of walk(frameworkSrc, isTs)) {
    const rel = relative(frameworkSrc, file).split('\\').join('/');
    const raw = read(file);
    if (raw !== null) fwFiles.push({ file: rel, src: raw });
  }
  for (const v of frameworkLayerViolations(fwFiles)) {
    report(v.rule, join(frameworkSrc, v.file), v.line, v.message);
  }
}

// adapters + platform: may touch engines/hosts, but must not import a game
for (const layer of ['adapters', 'platform', 'compose']) {
  for (const file of walk(join(frameworkSrc, layer), isTs)) {
    const rules = [
      {
        id: 'ADR-0002',
        message: 'framework layer imports game code — dependency must point inward',
        pattern: /from\s+['"][^'"]*\.\.\/\.\.\/\.\.\/games\//,
      },
      {
        id: 'L4',
        message: 'uses Math.random() — use the injected Rng instead',
        pattern: /Math\.random\s*\(/,
      },
    ];
    if (layer === 'adapters') rules.push(CHANNEL_LEAK);
    scanTs(file, rules);
  }
}

// cocos host scripts & game adapters (outside synced framework/platform/**): forbid raw wx./tt.
for (const gameName of safeReaddir(gamesDir)) {
  const hostScripts = join(gamesDir, gameName, 'cocos/assets/scripts');
  if (!existsDir(hostScripts)) continue;
  for (const file of walk(hostScripts, isTs)) {
    const rel = relative(hostScripts, file).split('\\').join('/');
    if (rel.startsWith('framework/platform/')) continue;
    scanTs(file, [CHANNEL_LEAK]);
  }
}

// every game: logic must be engine-free, deterministic, colour-free
for (const gameName of safeReaddir(gamesDir)) {
  const gameSrc = join(gamesDir, gameName, 'src');
  if (!existsDir(gameSrc)) continue;
  for (const file of walk(gameSrc, isTs)) {
    const rules = [GAME_IMPORT_CC, WX_GLOBAL, DOM_GLOBAL, MATH_RANDOM, RAW_STORAGE];
    // Colour literals are allowed only where colour is *data*: the palette
    // module and the config/ data tables (brick colours come from the level
    // legend, which is content, not code).
    const isColourHome = basename(file) === 'palette.ts' || isUnderConfig(file);
    if (!isColourHome) rules.push(HEX_COLOR);
    scanTs(file, rules);
  }
}

// open-data subdomains: separate runtime, must not reach into main game/framework
for (const gameName of safeReaddir(gamesDir)) {
  const opendataDir = join(gamesDir, gameName, 'opendata');
  if (!existsDir(opendataDir)) continue;
  for (const file of walk(opendataDir, isTs)) {
    scanTs(file, [OPENDATA_MAIN_IMPORT, OPENDATA_CC_IMPORT, MATH_RANDOM]);
  }
}

// beads UI: §20 五条守则（ADR-0032 §8 / control-manifest §20）
const beadsSrc = join(gamesDir, 'beads', 'src');
if (existsDir(beadsSrc)) {
  const dependencyFiles = [];
  for (const file of walk(beadsSrc, isTs)) {
    const rel = relative(beadsSrc, file).split('\\').join('/');
    const raw = read(file);
    if (raw === null) continue;
    dependencyFiles.push({ file: rel, src: raw });
    for (const v of beadsUiViolations(rel, raw)) report(v.rule, file, v.line, v.message);
  }
  for (const v of beadsDependencyViolations(dependencyFiles)) {
    report(v.rule, join(beadsSrc, v.file), v.line, v.message);
  }
}

// scenes / prefabs: report (or fail with --strict-scenes) because they are
// editor-generated only and must never be hand-edited (ADR-0003 / L1).
const sceneFiles = [];
for (const gameName of safeReaddir(gamesDir)) {
  const cocosDir = join(gamesDir, gameName, 'cocos');
  if (!existsDir(cocosDir)) continue;
  for (const file of walk(cocosDir, isScene)) sceneFiles.push(relative(ROOT, file));
}
if (sceneFiles.length > 0) {
  (STRICT_SCENES ? report : warn)(
    'L1',
    join(gamesDir, '<game>', 'cocos'),
    0,
    `found ${sceneFiles.length} editor-generated file(s) (.scene/.prefab/.meta). ` +
    'They must only be produced by Cocos Creator — never hand-edited: ' +
    sceneFiles.slice(0, 8).join(', ') +
    (sceneFiles.length > 8 ? ` … (+${sceneFiles.length - 8})` : ''),
  );
}

function warn(rule, file, line, message) {
  warnings.push({ rule, file: relative(ROOT, file), line, message });
}

function safeReaddir(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name))
      .map((e) => e.name);
  } catch {
    return [];
  }
}

function existsDir(dir) {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/** True for `<game>/src/config/**` — the home of authored data tables. */
function isUnderConfig(file) {
  const parts = relative(ROOT, file).split(/[\\/]/);
  const configIndex = parts.lastIndexOf('config');
  return configIndex !== -1 && parts[configIndex + 1] !== undefined;
}

// ─────────────────────────────────────────────────────────── report

if (AS_JSON) {
  console.log(JSON.stringify({ violations, warnings, sceneFiles }, null, 2));
} else {
  for (const w of warnings) {
    console.log(`WARN  [${w.rule}] ${w.file} — ${w.message}`);
  }
  for (const v of violations) {
    console.log(`FAIL  [${v.rule}] ${v.file}:${v.line}\n        ${v.message}`);
  }
  if (violations.length === 0) {
    console.log(
      `check-architecture: OK — no violations` +
      (warnings.length ? ` (${warnings.length} warning${warnings.length === 1 ? '' : 's'})` : ''),
    );
  } else {
    console.log(`\ncheck-architecture: ${violations.length} violation(s) found.`);
  }
}

process.exit(violations.length === 0 ? 0 : 1);

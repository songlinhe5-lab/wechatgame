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
 *   Wave E1 (WXG-T-1399; beads only, ratchet source = tools/scripts/arch-baseline.json):
 *       R-8  generated payload files importable only through the registered facade
 *       R-1  child slices must not import their host (runtime or type; game/state/ type-only exempt)
 *       R-1  same-directory sibling imports forbidden beyond registered legacy edges
 *       R-1  config/entities/systems must not reach game/ui/view beyond registered legacy edges
 *       R-7  dual-dimension size ratchet (lines + estimated tokens, shrink-only)
 *   Wave F0 (WXG-T-1400; beads only):
 *       R-7-long-function  functions/methods/constructors spanning > 120 lines are reported as
 *                          ONE aggregate WARN (observe-only, never FAIL, never enters violations);
 *                          generated payload files are exempt. Splitting itself is Wave F2–F5 work.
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
// `K-003` 同口径：体量棘轮的 token 维度必须复用常驻上下文估算器，⛔ 另写第二套公式。
import { estimateTokens } from './lib/context-tokens.mjs';
// Wave F0（WXG-T-1400）：R-7-long-function 需按 AST 判定函数行跨度（全量 242 文件实测 ≈228ms，不拖慢 verify）。
import ts from 'typescript';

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

// ── Wave E1 双维棘轮与切片/载荷隔离（WXG-T-1399；spec beads-refactor-wave-e1-arch-guardrail §3.2）
// 4 个纯函数供生产扫描与 `--selftest` 共用（K-089 / K-144），基线真源 = tools/scripts/arch-baseline.json。

/** 实现切片目录 → 宿主主文件：目录内（含嵌套子目录）任何导入形态都禁止反引宿主。
 *  Wave F6（WXG-T-1411）追加 8 条对应 §3.1 新目录；更长前缀写在更短前缀之前，避免嵌套目录被上层抢先匹配。 */
const BEADS_SLICE_HOSTS = [
  ['game/beads-game/board-camera/', 'game/beads-game/board-camera-controller.ts'],
  ['game/beads-game/feedback-fx/', 'game/beads-game/feedback-fx.ts'],
  ['game/beads-game/wiring/', 'game/beads-game.ts'],
  ['game/beads-game/', 'game/beads-game.ts'],
  ['game/beads-shell/', 'game/beads-shell.ts'],
  ['game/cloud-sync/', 'game/cloud-sync.ts'],
  ['game/meta-state/', 'game/meta-state.ts'],
  ['view/bead-render/', 'view/bead-render.ts'],
  ['view/meta-layout/', 'view/meta-layout.ts'],
  ['view/play-page/draw-grid/', 'view/play-page/draw-grid.ts'],
  ['view/play-page/', 'view/play-page.ts'],
  ['view/scene-vfx/', 'view/scene-vfx.ts'],
  ['view/skins-content/', 'view/skins-content.ts'],
  ['view/view-model/', 'view/view-model.ts'],
];
/** 纯契约切片：仅禁 runtime 反引，放行既有 `import type` 契约回引。 */
const BEADS_CONTRACT_SLICE = ['game/state/', 'game/state.ts'];
/** R-1-slice-isolation 保护的 17 个业务切片目录（Wave F6 · WXG-T-1411 扩编 8；显式排除 config/tuning）。 */
const BEADS_SLICE_DIRS = new Set([
  'game/beads-game',
  'game/beads-game/board-camera',
  'game/beads-game/feedback-fx',
  'game/beads-game/wiring',
  'game/beads-shell',
  'game/cloud-sync',
  'game/meta-state',
  'game/state',
  'view/bead-render',
  'view/meta-layout',
  'view/play-page',
  'view/play-page/draw-grid',
  'view/scene-vfx',
  'view/skins-content',
  'view/view-model',
  'view/bead-styles',
  'config/skins',
]);
/** R-1-backward 分层编号：config=0、entities=1、systems=2、game=3、ui=4、view=5。 */
const BEADS_BACKWARD_SOURCES = ['config', 'entities', 'systems'];
const BEADS_BACKWARD_TARGETS = ['game', 'ui', 'view'];

const e1EdgeKey = (from, to) => `${from} -> ${to}`;
const e1DirOf = (rel) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '');

/** R-8：生成载荷只允许登记门面直引（含 runtime 与 import type / export...from）。 */
function generatedPayloadViolations(files, baseline) {
  const out = [];
  const gen = new Set(baseline.generatedPayloads.files);
  const allowed = new Set(baseline.generatedPayloads.allowedImporters);
  for (const entry of files) {
    if (allowed.has(entry.file)) continue;
    for (const edge of beadImports(entry.file, entry.src)) {
      if (!gen.has(edge.target)) continue;
      out.push({
        rule: 'R-8-generated-payload',
        file: entry.file,
        line: edge.line,
        message: `生成载荷 ${edge.target} 禁止门面外直引 —— 只允许 ${baseline.generatedPayloads.allowedImporters.join(' / ')} 收口`,
      });
    }
  }
  return out;
}

/** R-1-child-to-host + R-1-slice-isolation：同一遍边扫描产出两类违例。 */
function sliceBoundaryViolations(files, baseline) {
  const out = [];
  const legacy = new Set(baseline.legacySiblingEdges);
  for (const entry of files) {
    const dir = e1DirOf(entry.file);
    const hosts = BEADS_SLICE_HOSTS.filter(([d]) => entry.file.startsWith(d)).map(([, h]) => h);
    const contractHost = entry.file.startsWith(BEADS_CONTRACT_SLICE[0]) ? BEADS_CONTRACT_SLICE[1] : null;
    const protectedDir = BEADS_SLICE_DIRS.has(dir);
    if (hosts.length === 0 && contractHost === null && !protectedDir) continue;
    for (const edge of beadImports(entry.file, entry.src)) {
      if (hosts.includes(edge.target)) {
        out.push({
          rule: 'R-1-child-to-host',
          file: entry.file,
          line: edge.line,
          message: `切片 ${dir}/ 反引宿主 ${edge.target}（${edge.typeOnly ? 'type' : 'runtime'}）—— 宿主只能聚合切片，⛔ 子切片回引`,
        });
      } else if (contractHost !== null && edge.target === contractHost && !edge.typeOnly) {
        out.push({
          rule: 'R-1-child-to-host',
          file: entry.file,
          line: edge.line,
          message: 'game/state/ 运行时反引契约宿主 game/state.ts —— 仅允许 import type 契约回引',
        });
      } else if (protectedDir && e1DirOf(edge.target) === dir && !edge.typeOnly) {
        const self = basename(entry.file);
        const peer = basename(edge.target);
        if (self === 'registry.ts' || self === 'index.ts') continue; // ① 聚合入口
        if (peer === 'types.ts' || edge.target === 'view/play-page/shared.ts') continue; // ② 共享叶模块
        if (legacy.has(e1EdgeKey(entry.file, edge.target))) continue; // ③ 存量登记边（只减不增）
        out.push({
          rule: 'R-1-slice-isolation',
          file: entry.file,
          line: edge.line,
          message: `同级切片横向互引 ${e1EdgeKey(entry.file, edge.target)} —— 新边禁止，存量豁免只减不增`,
        });
      }
    }
  }
  return out;
}

/** R-1-backward：config/entities/systems 禁引 game/ui/view（含 type-only），登记存量边放行。 */
function backwardLayerViolations(files, baseline) {
  const out = [];
  const legacy = new Set(baseline.legacyBackwardEdges);
  for (const entry of files) {
    const srcLayer = entry.file.split('/')[0];
    if (!BEADS_BACKWARD_SOURCES.includes(srcLayer)) continue;
    for (const edge of beadImports(entry.file, entry.src)) {
      const tgtLayer = edge.target.split('/')[0];
      if (!BEADS_BACKWARD_TARGETS.includes(tgtLayer)) continue;
      if (legacy.has(e1EdgeKey(entry.file, edge.target))) continue;
      out.push({
        rule: 'R-1-backward',
        file: entry.file,
        line: edge.line,
        message: `${srcLayer}/ 反向依赖 ${tgtLayer}/（${e1EdgeKey(entry.file, edge.target)}，${edge.typeOnly ? 'type' : 'runtime'}）—— 低层禁止引高层，存量边只减不增`,
      });
    }
  }
  return out;
}

/** R-7：双维体量棘轮（行数 + 估算 tok）；生成载荷跳过，未登记文件吃 newFileLimits。 */
function sizeRatchetViolations(files, baseline) {
  const out = [];
  const gen = new Set(baseline.generatedPayloads.files);
  for (const entry of files) {
    if (gen.has(entry.file)) continue;
    const src = entry.src;
    const lines = src === '' ? 0 : src.replace(/\r\n/g, '\n').split('\n').length;
    const tokens = estimateTokens(src);
    const limit = baseline.fileRatchets[entry.file] ?? baseline.newFileLimits;
    if (lines > limit.maxLines || tokens > limit.maxTokens) {
      out.push({
        rule: 'R-7-size-ratchet',
        file: entry.file,
        line: 1,
        message: `双维体量超棘轮：实测 ${lines} 行 / ${tokens} tok > 上限 ${limit.maxLines} 行 / ${limit.maxTokens} tok —— 只减不增（新文件硬上限 500 行 / 7,500 tok）`,
      });
    }
  }
  return out;
}

/**
 * R-9-tuning-barrel-fan-in（Wave F1 · WXG-T-1410，spec §3.3）：`config/tuning.ts` barrel 的
 * src 侧唯一 importer 文件数棘轮。计数口径与 `analyze-beads-arch.mjs::tuningBarrelFanIn` 对齐：
 * 含 `import type` / `export ... from`，同一文件多行只计 1，barrel 自身不计。
 * 纯函数供生产扫描与 `--selftest` 共用（K-089）。
 */
function tuningBarrelFanInViolations(files, baseline) {
  const importers = new Set();
  for (const entry of files) {
    if (entry.file === 'config/tuning.ts') continue;
    if (importers.has(entry.file)) continue;
    for (const edge of beadImports(entry.file, entry.src)) {
      if (edge.target === 'config/tuning.ts') {
        importers.add(entry.file);
        break;
      }
    }
  }
  const count = importers.size;
  const limit = baseline.tuningBarrelMaxFanIn;
  if (count <= limit) return [];
  return [{
    rule: 'R-9-tuning-barrel-fan-in',
    file: 'config/tuning.ts',
    line: 1,
    message: `tuning barrel 扇入 ${count} > 上限 ${limit}（官方口径 analyze-beads-arch --json tuningBarrelFanIn.count）—— src 侧引用须改到声明符号的 config/tuning/ 叶子文件，名额只减不增`,
  }];
}

/**
 * R-7-long-function（Wave F0 · WXG-T-1400，spec §3.1）：AST 判定带体函数的行跨度 > maxLines。
 * 纯函数供生产扫描与 `--selftest` 共用（K-089：判据与被测面同源，⛔ 两套逻辑各写各的）；
 * 生成载荷（baseline.generatedPayloads.files）整体跳过 —— 豆面数据文件天然超长。
 * 返回值只喂 1 条汇总 WARN（仅观察不阻断），⛔ 不得进 violations。
 */
function longFunctionViolations(files, baseline, maxLines = 120) {
  const out = [];
  const gen = new Set(baseline.generatedPayloads.files);
  for (const entry of files) {
    if (gen.has(entry.file)) continue;
    const sf = ts.createSourceFile(entry.file, entry.src, ts.ScriptTarget.Latest, false);
    const visit = (node) => {
      if (
        (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node)) &&
        node.body
      ) {
        const startLine = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        const endLine = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
        const lines = endLine - startLine + 1;
        if (lines > maxLines) {
          const name = ts.isConstructorDeclaration(node) ? 'constructor' : (node.name?.getText(sf) ?? '(anon)');
          out.push({ rule: 'R-7-long-function', file: entry.file, line: startLine, name, lines });
        }
      }
      node.forEachChild(visit);
    };
    visit(sf);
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

  // ── Wave E1 R-8 / R-1 / R-7 用例（WXG-T-1399 · spec §3.4）
  // 合成基线跑规则腿；真实 arch-baseline.json 只用于结构自检腿（K-144：两机制各证各的）。
  const e1b = {
    newFileLimits: { maxLines: 500, maxTokens: 7500 },
    generatedPayloads: {
      files: ['config/levels-data.ts', 'config/palettes-data.ts', 'config/audioAssets.ts'],
      allowedImporters: ['config/data-facade.ts'],
    },
    legacySiblingEdges: ['game/beads-game/control-map.ts -> game/beads-game/hit-test.ts'],
    legacyBackwardEdges: ['config/levels.ts -> game/misplaced-assembler.ts'],
    fileRatchets: { 'game/__probe__.ts': { maxLines: 10, maxTokens: 20 } },
  };
  const e1Cases = [
    // R-8-generated-payload
    { fn: generatedPayloadViolations, name: 'R-8 非门面 runtime 直引生成载荷被拦', files: [{ file: 'game/probe.ts', src: "import { L } from '../config/levels-data.js';" }], want: 'R-8-generated-payload' },
    { fn: generatedPayloadViolations, name: 'R-8 非门面 import type 直引被拦', files: [{ file: 'view/probe.ts', src: "import type { P } from '../config/palettes-data.js';" }], want: 'R-8-generated-payload' },
    { fn: generatedPayloadViolations, name: 'R-8 非门面 export...from 转发被拦', files: [{ file: 'config/probe.ts', src: "export { A } from './audioAssets.js';" }], want: 'R-8-generated-payload' },
    { fn: generatedPayloadViolations, name: 'R-8 门面 config/data-facade.ts 放行', files: [{ file: 'config/data-facade.ts', src: "import { LEVELS } from './levels-data.js';" }], want: null },
    // R-1-child-to-host
    { fn: sliceBoundaryViolations, name: 'R-1 实现切片 runtime 反引宿主被拦', files: [{ file: 'game/beads-game/probe.ts', src: "import { g } from '../beads-game.js';" }], want: 'R-1-child-to-host' },
    { fn: sliceBoundaryViolations, name: 'R-1 实现切片 type 反引宿主被拦', files: [{ file: 'view/view-model/probe.ts', src: "import type { VM } from '../view-model.js';" }], want: 'R-1-child-to-host' },
    { fn: sliceBoundaryViolations, name: 'R-1 嵌套切片反引上层宿主被拦', files: [{ file: 'game/beads-game/feedback-fx/probe.ts', src: "import { g } from '../../beads-game.js';" }], want: 'R-1-child-to-host' },
    { fn: sliceBoundaryViolations, name: 'R-1 game/state/ runtime 反引契约宿主被拦', files: [{ file: 'game/state/probe.ts', src: "import { s } from '../state.js';" }], want: 'R-1-child-to-host' },
    { fn: sliceBoundaryViolations, name: 'R-1 game/state/ type-only 契约回引放行', files: [{ file: 'game/state/fx.ts', src: "import type { PlaySnapshot } from '../state.js';" }], want: null },
    // R-1-slice-isolation
    { fn: sliceBoundaryViolations, name: 'R-1 新增同级 runtime 互引被拦', files: [{ file: 'game/beads-game/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 registry.ts 聚合入口放行', files: [{ file: 'config/skins/registry.ts', src: "import { cv } from './cool-violet.js';" }], want: null },
    { fn: sliceBoundaryViolations, name: 'R-1 types.ts 共享叶放行', files: [{ file: 'view/bead-styles/alpha.ts', src: "import { T } from './types.js';" }], want: null },
    { fn: sliceBoundaryViolations, name: 'R-1 play-page shared.ts 放行', files: [{ file: 'view/play-page/alpha.ts', src: "import { S } from './shared.js';" }], want: null },
    { fn: sliceBoundaryViolations, name: 'R-1 登记 legacy 同级边放行', files: [{ file: 'game/beads-game/control-map.ts', src: "import { h } from './hit-test.js';" }], want: null },
    { fn: sliceBoundaryViolations, name: 'R-1 config/tuning 排除保护放行', files: [{ file: 'config/tuning/board.ts', src: "import { l } from './layout.js';" }], want: null },
    { fn: sliceBoundaryViolations, name: 'R-1 同级 type-only 互引放行', files: [{ file: 'game/meta-state/alpha.ts', src: "import type { B } from './beta.js';" }], want: null },
    // Wave F6（WXG-T-1411 · spec §3.4）：8 个新目录各补 1 条同级 runtime 互引被拦 + 3 个嵌套目录各补 1 条反引对应宿主被拦。
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · game/beads-game/board-camera 同级 runtime 被拦', files: [{ file: 'game/beads-game/board-camera/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · game/beads-game/wiring 同级 runtime 被拦', files: [{ file: 'game/beads-game/wiring/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · game/cloud-sync 同级 runtime 被拦', files: [{ file: 'game/cloud-sync/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · view/bead-render 同级 runtime 被拦', files: [{ file: 'view/bead-render/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · view/meta-layout 同级 runtime 被拦', files: [{ file: 'view/meta-layout/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · view/play-page/draw-grid 同级 runtime 被拦', files: [{ file: 'view/play-page/draw-grid/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · view/scene-vfx 同级 runtime 被拦', files: [{ file: 'view/scene-vfx/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · view/skins-content 同级 runtime 被拦', files: [{ file: 'view/skins-content/alpha.ts', src: "import { b } from './beta.js';" }], want: 'R-1-slice-isolation' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · game/beads-game/board-camera 反引对应宿主 board-camera-controller.ts 被拦', files: [{ file: 'game/beads-game/board-camera/probe.ts', src: "import { c } from '../board-camera-controller.js';" }], want: 'R-1-child-to-host' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · game/beads-game/wiring 反引对应宿主 beads-game.ts 被拦', files: [{ file: 'game/beads-game/wiring/probe.ts', src: "import { g } from '../../beads-game.js';" }], want: 'R-1-child-to-host' },
    { fn: sliceBoundaryViolations, name: 'R-1 F6 · view/play-page/draw-grid 反引对应宿主 draw-grid.ts 被拦', files: [{ file: 'view/play-page/draw-grid/probe.ts', src: "import { d } from '../draw-grid.js';" }], want: 'R-1-child-to-host' },
    // R-1-backward
    { fn: backwardLayerViolations, name: 'R-1 systems 引 game（type-only）被拦', files: [{ file: 'systems/probe.ts', src: "import type { S } from '../game/state.js';" }], want: 'R-1-backward' },
    { fn: backwardLayerViolations, name: 'R-1 config 引 view 未登记被拦', files: [{ file: 'config/probe.ts', src: "import { p } from '../view/palette.js';" }], want: 'R-1-backward' },
    { fn: backwardLayerViolations, name: 'R-1 登记 legacy 反向边放行', files: [{ file: 'config/levels.ts', src: "import { a } from '../game/misplaced-assembler.js';" }], want: null },
    // R-7-size-ratchet
    { fn: sizeRatchetViolations, name: 'R-7 新文件超 500 行被拦', files: [{ file: 'game/fresh.ts', src: Array.from({ length: 501 }, () => 'const a = 1;').join('\n') }], want: 'R-7-size-ratchet' },
    { fn: sizeRatchetViolations, name: 'R-7 新文件单行高密度超 7,500 tok 被拦', files: [{ file: 'game/fresh2.ts', src: `const d = '${'A'.repeat(30001)}';` }], want: 'R-7-size-ratchet' },
    { fn: sizeRatchetViolations, name: 'R-7 棘轮内文件放行', files: [{ file: 'game/__probe__.ts', src: 'x\n'.repeat(5) }], want: null },
    { fn: sizeRatchetViolations, name: 'R-7 超棘轮上限被拦', files: [{ file: 'game/__probe__.ts', src: 'x\n'.repeat(11) }], want: 'R-7-size-ratchet' },
    { fn: sizeRatchetViolations, name: 'R-7 生成载荷跳过体量棘轮', files: [{ file: 'config/levels-data.ts', src: Array.from({ length: 20000 }, () => 'const l = 1;').join('\n') }], want: null },
    // R-7-long-function（Wave F0 · WXG-T-1400 · spec §3.1）：边界放行 / 函数命中 / 方法+构造器命中 / 生成载荷豁免。
    // K-144：函数声明与方法·构造器是两条不同 AST 判定腿，各配一例；120/121 成对锁 `>` 边界（K-089 反事实敏感）。
    { fn: longFunctionViolations, name: 'R-7-long 恰 120L 函数放行', files: [{ file: 'game/edge.ts', src: ['function f() {', ...Array.from({ length: 118 }, () => '  const a = 1;'), '}'].join('\n') }], want: null },
    { fn: longFunctionViolations, name: 'R-7-long 121L 函数命中', files: [{ file: 'game/over.ts', src: ['function f() {', ...Array.from({ length: 119 }, () => '  const a = 1;'), '}'].join('\n') }], want: 'R-7-long-function' },
    { fn: longFunctionViolations, name: 'R-7-long 方法/构造器 >120L 命中', files: [{ file: 'game/klass.ts', src: ['class K {', '  constructor() {', ...Array.from({ length: 120 }, () => '    const a = 1;'), '  }', '  m() {', ...Array.from({ length: 120 }, () => '    const a = 1;'), '  }', '}'].join('\n') }], want: 'R-7-long-function' },
    { fn: longFunctionViolations, name: 'R-7-long 生成载荷即使超长亦跳过', files: [{ file: 'config/levels-data.ts', src: ['function f() {', ...Array.from({ length: 300 }, () => '  const a = 1;'), '}'].join('\n') }], want: null },
    // R-9-tuning-barrel-fan-in（Wave F1 · WXG-T-1410 · spec §3.3）：低于上限放行 / 超限命中 /
    // import type 计入 / 同文件多行只计 1（K-144：每条口径各配一例，反事实敏感）。
    { fn: tuningBarrelFanInViolations, baseline: { tuningBarrelMaxFanIn: 2 }, name: 'R-9 扇入低于上限放行', files: [{ file: 'systems/a.ts', src: "import { X } from '../config/tuning.js';" }, { file: 'view/b.ts', src: "import { Y } from '../config/tuning.js';" }], want: null },
    { fn: tuningBarrelFanInViolations, baseline: { tuningBarrelMaxFanIn: 2 }, name: 'R-9 扇入超过上限命中', files: [{ file: 'systems/a.ts', src: "import { X } from '../config/tuning.js';" }, { file: 'view/b.ts', src: "import { Y } from '../config/tuning.js';" }, { file: 'game/c.ts', src: "import { Z } from '../config/tuning.js';" }], want: 'R-9-tuning-barrel-fan-in' },
    { fn: tuningBarrelFanInViolations, baseline: { tuningBarrelMaxFanIn: 1 }, name: 'R-9 import type 计入扇入', files: [{ file: 'systems/a.ts', src: "import { X } from '../config/tuning.js';" }, { file: 'view/b.ts', src: "import type { Y } from '../config/tuning.js';" }], want: 'R-9-tuning-barrel-fan-in' },
    { fn: tuningBarrelFanInViolations, baseline: { tuningBarrelMaxFanIn: 1 }, name: 'R-9 同文件多条 barrel 语句只计 1', files: [{ file: 'systems/a.ts', src: "import { X } from '../config/tuning.js';\nimport type { Y } from '../config/tuning.js';" }], want: null },
  ];
  for (const c of e1Cases) {
    const got = c.fn(c.files, c.baseline ?? e1b).map((v) => v.rule);
    const ok = c.want === null ? got.length === 0 : got.includes(c.want);
    if (ok) pass += 1;
    else fail += 1;
    console.log(`  ${ok ? '✅' : '❌'} ${c.name}${ok ? '' : ` —— got [${got.join(', ')}]`}`);
  }

  // arch-baseline.json 结构自检（真实基线件；K-089：基线与实仓脱钩必须红）。
  // P2-1（盲审 WXG-T-1399）维护义务：7/10/42 为精确相等断言 —— 这是 spec §3.1/§3.4
  // 有意锁定的「签发基线快照」，非动态上限。后续还债删边或棘轮缩表时，必须在同一笔
  // 提交里同步改小这里的基准数（⛔ 放宽为 `>`，否则结构自检失去咬合力）。
  const e1BaselinePath = join(ROOT, 'tools/scripts/arch-baseline.json');
  let e1Baseline = null;
  try {
    e1Baseline = JSON.parse(readFileSync(e1BaselinePath, 'utf8'));
  } catch {
    e1Baseline = null;
  }
  const beadsSrcForCheck = join(ROOT, 'games/beads/src');
  const structProblems = [];
  if (e1Baseline === null) {
    structProblems.push('基线缺失或不可解析');
  } else {
    const b = e1Baseline;
    if (b.version !== 1) structProblems.push(`version=${b.version}`);
    if (b.newFileLimits?.maxLines !== 500 || b.newFileLimits?.maxTokens !== 7500) structProblems.push('newFileLimits ≠ 500/7500');
    if (b.generatedPayloads?.files?.length !== 3) structProblems.push('generatedPayloads.files ≠ 3');
    if (JSON.stringify(b.generatedPayloads?.allowedImporters) !== JSON.stringify(['config/data-facade.ts'])) structProblems.push('allowedImporters ≠ [config/data-facade.ts]');
    if (b.legacySiblingEdges?.length !== 7) structProblems.push(`legacySiblingEdges=${b.legacySiblingEdges?.length}`);
    if (b.legacyBackwardEdges?.length !== 10) structProblems.push(`legacyBackwardEdges=${b.legacyBackwardEdges?.length}`);
    if (b.tuningBarrelMaxFanIn !== 40) structProblems.push(`tuningBarrelMaxFanIn=${b.tuningBarrelMaxFanIn}`);
    const ratchetKeys = Object.keys(b.fileRatchets ?? {});
    if (ratchetKeys.length !== 42) structProblems.push(`fileRatchets=${ratchetKeys.length}`);
    if (JSON.stringify(ratchetKeys) !== JSON.stringify([...ratchetKeys].sort())) structProblems.push('fileRatchets 键未字典序');
    const genSet = new Set(b.generatedPayloads?.files ?? []);
    if (ratchetKeys.some((k) => genSet.has(k))) structProblems.push('fileRatchets 混入生成载荷');
    if (new Set(ratchetKeys).size !== ratchetKeys.length) structProblems.push('fileRatchets 键重复');
    for (const k of ratchetKeys) {
      try {
        if (!statSync(join(beadsSrcForCheck, k)).isFile()) structProblems.push(`棘轮键非文件：${k}`);
      } catch {
        structProblems.push(`棘轮键不在磁盘：${k}`);
      }
      const r = b.fileRatchets[k];
      if (!Number.isInteger(r?.maxLines) || r.maxLines <= 0 || !Number.isInteger(r?.maxTokens) || r.maxTokens <= 0) {
        structProblems.push(`棘轮值非法：${k}`);
      }
    }
  }
  const structOk = structProblems.length === 0;
  if (structOk) pass += 1;
  else fail += 1;
  console.log(`  ${structOk ? '✅' : '❌'} arch-baseline.json 结构自检${structOk ? '' : ` —— ${structProblems.join('；')}`}`);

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
/** 覆盖自证计数（K-106）：守卫必须报告它看到了多少文件、锁了多少棘轮。 */
let beadsGuardrailSummary = null;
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

  // Wave E1（WXG-T-1399）：R-8 / R-1×3 / R-7 严格门禁，棘轮真源 = arch-baseline.json。
  const e1BaselinePath = join(ROOT, 'tools/scripts/arch-baseline.json');
  let e1Baseline = null;
  try {
    e1Baseline = JSON.parse(readFileSync(e1BaselinePath, 'utf8'));
  } catch {
    e1Baseline = null;
  }
  if (e1Baseline === null) {
    // 基线缺失/损坏 ⇒ 守卫失去判据，必须红而不是静默放行（K-089）。
    report('R-7-size-ratchet', e1BaselinePath, 0, 'arch-baseline.json 缺失或不可解析 —— Wave E1 守卫无法执行');
  } else {
    for (const v of [
      ...generatedPayloadViolations(dependencyFiles, e1Baseline),
      ...sliceBoundaryViolations(dependencyFiles, e1Baseline),
      ...backwardLayerViolations(dependencyFiles, e1Baseline),
      ...sizeRatchetViolations(dependencyFiles, e1Baseline),
      ...tuningBarrelFanInViolations(dependencyFiles, e1Baseline),
    ]) {
      report(v.rule, join(beadsSrc, v.file), v.line, v.message);
    }
    // 陈旧豁免边：先减债后删表合法 ⇒ 只 WARN 提示清理，不 FAIL。
    // P2-2（盲审 WXG-T-1399）：同级豁免只咬 runtime 边（R-1-slice-isolation 不扫 type-only），
    // 故 stale 判据分双集 —— sibling 腿只看 runtime，改 type 即视为债已还；
    // backward 腿规则本身含 type-only，看全集。
    const liveRuntimeEdges = new Set();
    const liveEdges = new Set();
    for (const entry of dependencyFiles) {
      for (const edge of beadImports(entry.file, entry.src)) {
        const key = e1EdgeKey(entry.file, edge.target);
        liveEdges.add(key);
        if (!edge.typeOnly) liveRuntimeEdges.add(key);
      }
    }
    for (const key of e1Baseline.legacySiblingEdges) {
      if (!liveRuntimeEdges.has(key)) {
        warn('R-1-legacy-stale', join(beadsSrc, key.split(' -> ')[0]), 0, `存量豁免边已消失：${key} —— 请从 arch-baseline.json 删除该条`);
      }
    }
    for (const key of e1Baseline.legacyBackwardEdges) {
      if (!liveEdges.has(key)) {
        warn('R-1-legacy-stale', join(beadsSrc, key.split(' -> ')[0]), 0, `存量豁免边已消失：${key} —— 请从 arch-baseline.json 删除该条`);
      }
    }
    // Wave F0（WXG-T-1400 · 重构规划 §6.2 第 5 条）：>120 行函数仅汇总 1 条 WARN（仿 L1 风格，
    // 不刷屏 verify）；⛔ 不报 FAIL、⛔ 不进 violations —— 拆分由 F2–F5 负责，--json 结构不变。
    const longFnHits = longFunctionViolations(dependencyFiles, e1Baseline);
    if (longFnHits.length > 0) {
      const top5 = [...longFnHits]
        .sort((a, b) => b.lines - a.lines)
        .slice(0, 5)
        .map((h) => `${h.file}:${h.line} ${h.name}(${h.lines}L)`)
        .join(' | ');
      warn('R-7-long-function', beadsSrc, 0, `检测到 ${longFnHits.length} 个 >120 行函数（仅观察不阻断）；Top 5: ${top5}`);
    }
    beadsGuardrailSummary = {
      files: dependencyFiles.length,
      ratchets: Object.keys(e1Baseline.fileRatchets).length,
      exempt: e1Baseline.generatedPayloads.files.length,
    };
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
  if (beadsGuardrailSummary !== null) {
    const s = beadsGuardrailSummary;
    console.log(`beads guardrails: ${s.files} files (${s.ratchets} ratcheted, ${s.exempt} generated-exempt)`);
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

// 用 exitCode 而非 process.exit()：--json 输出 >64KB 时管道写入是异步的，
// 强退会截断未刷新的 stdout（下游 JSON.parse 得到半截件）。
process.exitCode = violations.length === 0 ? 0 : 1;

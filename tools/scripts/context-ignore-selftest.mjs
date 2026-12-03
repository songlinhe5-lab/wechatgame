#!/usr/bin/env node
/**
 * context-ignore-selftest.mjs —— ctx 索引器「`.gitignore` 排除」装置自测（WXG-T-1160）。
 *
 * 根因链（spec §1）：旧 `listMarkdown` 用 `readdirSync` 走盘、不咨询 git / `.gitignore`
 * （判例 K-058）⇒ 被忽略的 `games/<g>/cocos/extensions` 下 README 被当成「已跟踪且干净」
 * 写进 `ctx/index.json`，跨环境重建时来回 ±9045 行抖动。
 *
 * 本自测在 `os.tmpdir()` 合成独立 git 仓验证 S1–S7（spec §6），严格 TDD：S1/S2 在
 * Base Commit 源码上必红（K-089），`listMarkdown` 升级为 git 权威源优先后全绿。
 * 零外部依赖；临时目录一律 `finally` 里 `rmSync` 清理，不污染工作树。
 *
 * 用法：`pnpm run ctx:ignore:selftest`（已挂进 `selftest:fast`，K-181 / K-189）。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { listMarkdown } from './lib/context-index.mjs';

let PASS = 0;
let FAIL = 0;
const check = (name, cond, detail = '') => {
  if (cond) {
    PASS += 1;
    console.log(`  ✅ ${name}`);
  } else {
    FAIL += 1;
    console.log(`  ❌ ${name}${detail ? ` —— ${detail}` : ''}`);
  }
};

/** 在 tmp 下建独立 git 仓（自带 user 配置，不依赖全局）。 */
function makeRepo(label) {
  const dir = mkdtempSync(join(tmpdir(), `ctx-ignore-${label}-`));
  const git = (args) =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(['init', '-q']);
  git(['config', 'user.email', 'selftest@example.invalid']);
  git(['config', 'user.name', 'ctx-ignore-selftest']);
  return { dir, git };
}
const put = (dir, rel, text) => {
  const full = join(dir, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text, 'utf8');
};

// ── S1：.gitignore 忽略目录（含自定义目录名）中的未跟踪 .md 被排除 ──────────
try {
  const { dir, git } = makeRepo('s1');
  try {
    put(dir, '.gitignore', 'games/beads/cocos/extensions/\ncustom-ignored/\n');
    put(dir, 'docs/ok.md', '# ok\n');
    git(['add', '-A']);
    git(['commit', '-qm', 'init']);
    put(dir, 'games/beads/cocos/extensions/plug/README.md', '# plug\n');
    put(dir, 'custom-ignored/note.md', '# note\n');
    const list = listMarkdown(dir);
    check('S1 收录已跟踪 docs/ok.md', list.includes('docs/ok.md'), `实得 ${list.length} 项`);
    check(
      'S1 排除被忽略的 extensions/plug/README.md',
      !list.includes('games/beads/cocos/extensions/plug/README.md'),
    );
    check('S1 排除被忽略的 custom-ignored/note.md', !list.includes('custom-ignored/note.md'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} catch (e) {
  check(`S1 执行异常`, false, String(e?.message ?? e));
}

// ── S2：.gitignore 单文件模式（*.local.md）同样被排除 ──────────────────────
try {
  const { dir, git } = makeRepo('s2');
  try {
    put(dir, '.gitignore', '*.local.md\n');
    put(dir, 'docs/ok.md', '# ok\n');
    git(['add', '-A']);
    git(['commit', '-qm', 'init']);
    put(dir, 'docs/scratch.local.md', '# scratch\n');
    const list = listMarkdown(dir);
    check('S2 收录已跟踪 docs/ok.md', list.includes('docs/ok.md'), `实得 ${list.length} 项`);
    check('S2 排除被忽略的 docs/scratch.local.md', !list.includes('docs/scratch.local.md'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} catch (e) {
  check('S2 执行异常', false, String(e?.message ?? e));
}

// ── S3：受跟踪的 .md 符号链接不入索引（同原 entry.isFile() 口径） ───────────
try {
  const { dir, git } = makeRepo('s3');
  try {
    put(dir, 'docs/real.md', '# real\n');
    mkdirSync(join(dir, 'my-skills', 'demo'), { recursive: true });
    symlinkSync('../../docs/real.md', join(dir, 'my-skills', 'demo', 'ref.md'));
    git(['add', '-A']);
    git(['commit', '-qm', 'init']);
    const list = listMarkdown(dir);
    check('S3 收录真实文件 docs/real.md', list.includes('docs/real.md'));
    check('S3 排除受跟踪软链 my-skills/demo/ref.md', !list.includes('my-skills/demo/ref.md'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} catch (e) {
  check('S3 执行异常', false, String(e?.message ?? e));
}

// ── S4：SKIP_DIRS（archive）与点目录（.cursor）即使已跟踪仍被排除 ───────────
try {
  const { dir, git } = makeRepo('s4');
  try {
    put(dir, 'docs/ok.md', '# ok\n');
    put(dir, 'knowledge/archive/old.md', '# old\n');
    put(dir, '.cursor/rules/r.md', '# r\n');
    git(['add', '-A', '-f']);
    git(['commit', '-qm', 'init']);
    const list = listMarkdown(dir);
    check('S4 排除已跟踪 knowledge/archive/old.md', !list.includes('knowledge/archive/old.md'));
    check('S4 排除已跟踪 .cursor/rules/r.md', !list.includes('.cursor/rules/r.md'));
    check('S4 正例对照：docs/ok.md 在列', list.includes('docs/ok.md'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} catch (e) {
  check('S4 执行异常', false, String(e?.message ?? e));
}

// ── S5：已跟踪但磁盘暂删的 .md 仍在列表（WXG-T-026 HEAD 契约） ──────────────
try {
  const { dir, git } = makeRepo('s5');
  try {
    put(dir, 'docs/deleted-local.md', '# del\n');
    git(['add', '-A']);
    git(['commit', '-qm', 'init']);
    unlinkSync(join(dir, 'docs', 'deleted-local.md'));
    const list = listMarkdown(dir);
    check('S5 保留已跟踪但磁盘暂删的 docs/deleted-local.md', list.includes('docs/deleted-local.md'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} catch (e) {
  check('S5 执行异常', false, String(e?.message ?? e));
}

// ── S6：中文文件名无八进制转义 + 未忽略的未跟踪 .md 正常列出 ────────────────
try {
  const { dir, git } = makeRepo('s6');
  try {
    put(dir, 'docs/中文设计.md', '# 中文\n');
    git(['add', '-A']);
    git(['commit', '-qm', 'init']);
    put(dir, 'docs/draft.md', '# draft（未跟踪、未忽略）\n');
    const list = listMarkdown(dir);
    check('S6 精确收录中文路径 docs/中文设计.md', list.includes('docs/中文设计.md'), `实得 ${JSON.stringify(list)}`);
    check('S6 收录未忽略的未跟踪 docs/draft.md', list.includes('docs/draft.md'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} catch (e) {
  check('S6 执行异常', false, String(e?.message ?? e));
}

// ── S7：非 git 目录自动回退 readdirSync（SKIP_DIRS 含 extensions 保底） ─────
try {
  const parent = mkdtempSync(join(tmpdir(), 'ctx-ignore-s7-'));
  try {
    const nonGit = join(parent, 'plain');
    put(nonGit, 'docs/a.md', '# a\n');
    put(nonGit, 'games/x/cocos/extensions/README.md', '# ext\n');
    put(nonGit, 'knowledge/archive/old.md', '# old\n');
    put(nonGit, '.hidden/h.md', '# h\n');
    // 子进程 + GIT_CEILING_DIRECTORIES（realpath 后设，防 macOS /tmp → /private/tmp 失配）：
    // 阻止 git 向上发现宿主仓 ⇒ git ls-files 必失败 ⇒ 走 readdirSync 回退分支。
    const ceiling = resolve(dirname(nonGit));
    const code =
      "import('./tools/scripts/lib/context-index.mjs').then((m) => process.stdout.write(JSON.stringify(m.listMarkdown(process.argv[1]))))";
    const out = execFileSync('node', ['-e', code, nonGit], {
      cwd: resolve(import.meta.dirname, '..', '..'),
      encoding: 'utf8',
      env: { ...process.env, GIT_CEILING_DIRECTORIES: ceiling },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const list = JSON.parse(out);
    check('S7 非 git 回退仅得 [docs/a.md]', JSON.stringify(list) === JSON.stringify(['docs/a.md']), `实得 ${JSON.stringify(list)}`);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
} catch (e) {
  check('S7 执行异常', false, String(e?.message ?? e));
}

console.log(`结果: PASS=${PASS} FAIL=${FAIL}`);
console.log(`断言 ${PASS}/${PASS + FAIL}`);
process.exit(FAIL > 0 ? 1 : 0);

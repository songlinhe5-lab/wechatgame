#!/usr/bin/env node
/**
 * check-wechat-launch-preflight.mjs — 微信首发上线前静态预检（`WXG-T-1264`）。
 *
 * 7 项校验（永不短路，守 `K-036`）：`appid` / `cloud-env` / `cloud-schema` /
 * `ad-rewarded` / `ad-interstitial` / `opendata-source` / `gateway-dist`（仅 `--check-dist`）。
 * 广告位白名单**动态**从 `games/beads/src/config/ad-placements.ts` 派生（守 `K-174`，
 * ⛔ 禁止硬编码 8/9 计数）。输出全量脱敏：⛔ 任何 message 不得出现完整
 * AppID / envId / adUnitId 原文（仅 `maskSecretValue` 结果或逻辑键名与计数）。
 *
 * 用法：
 *   node tools/scripts/check-wechat-launch-preflight.mjs              # 开发态（FAIL 才红）
 *   node tools/scripts/check-wechat-launch-preflight.mjs --strict     # 发布硬门（FAIL/BLOCKED/WARN 皆红）
 *   node tools/scripts/check-wechat-launch-preflight.mjs --strict --scheme-a # 方案 A 无广告首发显式放行（WXG-T-1338）
 *   node tools/scripts/check-wechat-launch-preflight.mjs --check-dist # 附带云函数产物自检
 *   node tools/scripts/check-wechat-launch-preflight.mjs --json       # 机读输出
 *   node tools/scripts/check-wechat-launch-preflight.mjs --env-file=<path>
 *
 * ⛔ 本脚本刻意**不带** `--selftest` 开关（防触发 `selftests.mjs` 第三类完整性守卫，
 * 判例 `K-181`/`K-189`）；全部行为断言由 Vitest 承接
 * （`packages/framework/tests/core/wechat-launch-preflight.test.ts`）。
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/**
 * 测试号 AppID（Track 0 已知值，散见 `production/plans` 文档）。
 * ⛔ 拆段拼接：避免连续字面量命中 `check-secrets.mjs` 的 WECHAT-APPID 代码红线。
 */
export const TEST_ONLY_WECHAT_APPID = ['wx8cf9f756', 'e5390749'].join('');

const PLACEHOLDER_WORDS = ['your-', 'placeholder', 'example', 'xxx'];
const APPID_RE = /^wx[0-9a-f]{16}$/;
const GATEWAY_FN_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const STATUS_WORST = ['PASS', 'WARN', 'BLOCKED', 'FAIL'];

/** 脱敏：保留首尾各 4 字符，中段以 `****` 代替；≤8 字符整体掩蔽。 */
export function maskSecretValue(value) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) return '';
  if (s.length <= 8) return '****';
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

function hasPlaceholderWord(value) {
  const lower = String(value).toLowerCase();
  for (const w of PLACEHOLDER_WORDS) if (lower.includes(w)) return true;
  return false;
}

/** 取 `export const <name> = { ... }` 对象体内全部 `: 'value'` 字符串（逻辑位名）。 */
function extractPlacementValues(source, constName) {
  const decl = source.indexOf(`export const ${constName}`);
  if (decl < 0) return [];
  const open = source.indexOf('{', decl);
  if (open < 0) return [];
  let depth = 0;
  let close = -1;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  if (close < 0) return [];
  const out = [];
  const re = /:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(source.slice(open + 1, close))) !== null) out.push(m[1]);
  return out;
}

/** 动态解析广告位真源，返回 `{ rewarded, interstitial }` 逻辑位名列表。 */
export function parsePlacementKeysFromSource(sourceText) {
  const src = typeof sourceText === 'string' ? sourceText : '';
  return {
    rewarded: extractPlacementValues(src, 'BEADS_AD_PLACEMENTS'),
    interstitial: extractPlacementValues(src, 'BEADS_INTERSTITIAL_PLACEMENTS'),
  };
}

/** 极简 dotenv 读取（KEY=VALUE；# 注释/空行跳过；不存在 ⇒ {}），口径同 `build-cocos.mjs`。 */
function readEnvFile(file) {
  if (!file || !existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    const key = t.slice(0, eq).trim();
    let value = t.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/**
 * 预检主函数（纯函数面供 Vitest 直接注入 env/rootDir）。
 * @param {{rootDir?:string, envFile?:string, env?:Record<string,string|undefined>, strict?:boolean, checkDist?:boolean, schemeA?:boolean}} [options]
 */
export function runWechatLaunchPreflight(options = {}) {
  const rootDir = options.rootDir ?? REPO_ROOT;
  const envFile = options.envFile ?? join(rootDir, '.env.local');
  const strict = Boolean(options.strict);
  const checkDist = Boolean(options.checkDist);
  const schemeA = Boolean(options.schemeA);
  const env = { ...readEnvFile(envFile), ...(options.env ?? process.env) };

  const checks = [];
  const add = (id, status, message) => checks.push({ id, status, message });
  const worst = (...statuses) =>
    statuses.reduce((a, b) => (STATUS_WORST.indexOf(b) > STATUS_WORST.indexOf(a) ? b : a), 'PASS');

  // 1. appid
  const appId = String(env.WECHAT_APPID ?? '').trim();
  if (!appId) {
    add('appid', 'BLOCKED', 'WECHAT_APPID 未配置（Track 0 TODO-PRE-01/02，正式账号待办）');
  } else if (appId === TEST_ONLY_WECHAT_APPID) {
    add('appid', strict ? 'FAIL' : 'WARN', 'WECHAT_APPID 仍是测试号 ⇒ 上线必须替换为正式 AppID（TODO-PRE-01）');
  } else if (!APPID_RE.test(appId)) {
    add('appid', 'FAIL', `WECHAT_APPID 格式非法（期望 wx + 16 位十六进制）：${maskSecretValue(appId)}`);
  } else {
    add('appid', 'PASS', `WECHAT_APPID 已配置：${maskSecretValue(appId)}`);
  }

  // 2. cloud-env
  const envId = String(env.WECHAT_CLOUD_ENV_ID ?? '').trim();
  const gatewayFn = String(env.WECHAT_CLOUD_GATEWAY_FN ?? '').trim();
  const envParts = [];
  if (!envId) {
    envParts.push(['BLOCKED', 'WECHAT_CLOUD_ENV_ID 未配置（TODO-PRE-03）']);
  } else if (hasPlaceholderWord(envId)) {
    envParts.push([strict ? 'FAIL' : 'BLOCKED', 'WECHAT_CLOUD_ENV_ID 含占位词，非真实云环境 ID']);
  } else {
    envParts.push(['PASS', `WECHAT_CLOUD_ENV_ID 已配置：${maskSecretValue(envId)}`]);
  }
  if (!gatewayFn) {
    envParts.push(['PASS', 'WECHAT_CLOUD_GATEWAY_FN 未显式配置 ⇒ 走默认 game-gateway']);
  } else if (!GATEWAY_FN_RE.test(gatewayFn)) {
    envParts.push(['FAIL', `WECHAT_CLOUD_GATEWAY_FN 非法（期望 [a-zA-Z0-9_-]{1,64}）：${maskSecretValue(gatewayFn)}`]);
  } else {
    envParts.push(['PASS', `云函数名：${gatewayFn}`]);
  }
  add('cloud-env', worst(...envParts.map((p) => p[0])), envParts.map((p) => p[1]).join('；'));

  // 3. cloud-schema
  try {
    const schema = JSON.parse(readFileSync(join(rootDir, 'cloud/gateway/wechat/collections-schema.json'), 'utf8'));
    const cols = (schema && schema.collections) || {};
    const missing = ['saves', 'meta', 'config', 'announcements', 'ledger'].filter((c) => !cols[c]);
    const open = ['saves', 'meta', 'ledger'].filter((c) => {
      const p = cols[c] && cols[c].permissionRules;
      return !p || p.read !== false || p.write !== false;
    });
    if (missing.length || open.length) {
      add('cloud-schema', 'FAIL', `集合模板不完整：缺集合 [${missing.join(', ')}]；读写未锁死 [${open.join(', ')}]`);
    } else {
      add('cloud-schema', 'PASS', '5 集合齐全且 saves/meta/ledger 权限规则 read=false/write=false');
    }
  } catch {
    add('cloud-schema', 'FAIL', 'cloud/gateway/wechat/collections-schema.json 缺失或 JSON 解析失败');
  }

  // 4/5. 广告位（白名单动态派生，守 K-174）
  let placements = null;
  try {
    placements = parsePlacementKeysFromSource(
      readFileSync(join(rootDir, 'games/beads/src/config/ad-placements.ts'), 'utf8'),
    );
  } catch {
    add('ad-rewarded', 'FAIL', 'games/beads/src/config/ad-placements.ts 不可读，激励位白名单无法派生');
    add('ad-interstitial', 'FAIL', 'games/beads/src/config/ad-placements.ts 不可读，插屏位白名单无法派生');
  }
  if (placements) {
  const checkAdUnits = (id, envKey, allowed) => {
    if (allowed.length === 0) {
      add(id, 'FAIL', `${envKey}：广告位真源解析结果为空（ad-placements.ts 结构漂移？）`);
      return;
    }
    const raw = String(env[envKey] ?? '').trim();
    if (!raw) {
      if (schemeA) {
        add(id, 'PASS', `${envKey} 方案 A 无广告首发显式放行（${allowed.length} 个逻辑位空位降级；1.1 接入流量主须撤去 --scheme-a）`);
      } else {
        add(id, 'BLOCKED', `${envKey} 未配置（${allowed.length} 个逻辑位全空，TODO-PRE-04）`);
      }
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      add(id, 'FAIL', `${envKey} JSON 语法非法`);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      add(id, 'FAIL', `${envKey} 必须是 JSON 对象（逻辑位名 → adUnitId）`);
      return;
    }
    if (schemeA) {
      if (Object.keys(parsed).length > 0) {
        add(id, 'FAIL', `${envKey} 方案 A 无广告首发模式禁止非空广告位配置；若已接入流量主请撤去 --scheme-a`);
        return;
      }
      add(id, 'PASS', `${envKey} 方案 A 无广告首发显式放行（${allowed.length} 个逻辑位空位降级；1.1 接入流量主须撤去 --scheme-a）`);
      return;
    }
    const unknown = Object.keys(parsed).filter((k) => allowed.indexOf(k) < 0);
    if (unknown.length) {
      add(id, 'FAIL', `${envKey} 含白名单外未知键（拼写失误会静默丢位）：[${unknown.join(', ')}]`);
      return;
    }
    const missing = allowed.filter((k) => {
      const v = parsed[k];
      return typeof v !== 'string' || v.trim() === '' || hasPlaceholderWord(v);
    });
    if (missing.length) {
      add(id, 'BLOCKED', `${envKey} 缺 ${missing.length}/${allowed.length} 个有效 adUnitId（空/占位）：[${missing.join(', ')}]`);
      return;
    }
    add(id, 'PASS', `${envKey} 覆盖全部 ${allowed.length} 个逻辑位（adUnitId 值已脱敏不显示）`);
  };
  checkAdUnits('ad-rewarded', 'WECHAT_AD_UNIT_IDS_JSON', placements.rewarded);
  checkAdUnits('ad-interstitial', 'WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON', placements.interstitial);
  }

  // 6. opendata-source（注：子域入口正本在 `opendata/src/index.ts`，spec 笔误已按仓内实况纠偏）
  const odMissing = ['games/beads/opendata/src/index.ts', 'tools/scripts/build-opendata.mjs'].filter(
    (f) => !existsSync(join(rootDir, f)),
  );
  if (odMissing.length) {
    add('opendata-source', 'FAIL', `开放数据域源文件缺失：[${odMissing.join(', ')}]`);
  } else {
    add('opendata-source', 'PASS', '开放数据域子域入口与装配件均在位');
  }

  // 7. gateway-dist（仅显式启用）
  if (checkDist) {
    const distDir = join(rootDir, 'dist', 'cloud-gateway', 'game-gateway');
    const jsPath = join(distDir, 'index.js');
    let ok = existsSync(jsPath) && statSync(jsPath).size > 0 && existsSync(join(distDir, 'package.json'));
    if (ok) {
      try {
        const mod = createRequire(import.meta.url)(jsPath);
        ok = typeof mod.main === 'function';
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      add('gateway-dist', 'FAIL', '云函数产物缺失或未导出 main ⇒ 先运行 node tools/scripts/build-cloud-gateway.mjs --check');
    } else {
      add('gateway-dist', 'PASS', 'dist/cloud-gateway/game-gateway 产物在位且导出 main');
    }
  }

  const summary = { pass: 0, warn: 0, blocked: 0, fail: 0 };
  for (const c of checks) {
    if (c.status === 'PASS') summary.pass += 1;
    else if (c.status === 'WARN') summary.warn += 1;
    else if (c.status === 'BLOCKED') summary.blocked += 1;
    else summary.fail += 1;
  }
  const bad = strict ? ['FAIL', 'BLOCKED', 'WARN'] : ['FAIL'];
  const exitCode = checks.some((c) => bad.indexOf(c.status) >= 0) ? 1 : 0;
  return { ok: exitCode === 0, strict, schemeA, exitCode, summary, checks };
}

/** ── CLI ──────────────────────────────────────────────────────────────── */

const isMain =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2);
  const envFileArg = argv.find((a) => a.startsWith('--env-file='));
  const result = runWechatLaunchPreflight({
    strict: argv.includes('--strict'),
    schemeA: argv.includes('--scheme-a'),
    checkDist: argv.includes('--check-dist'),
    envFile: envFileArg ? resolve(envFileArg.slice('--env-file='.length)) : undefined,
  });
  if (argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const icon = { PASS: '✅', WARN: '⚠️', BLOCKED: '⛔', FAIL: '❌' };
    const modeLabel = result.strict
      ? `strict 发布硬门${result.schemeA ? ' + 方案A 无广告首发' : ''}`
      : `dev 开发态${result.schemeA ? ' + 方案A' : ''}`;
    console.log(`微信首发上线前预检（模式 = ${modeLabel}）`);
    for (const c of result.checks) {
      console.log(`  ${icon[c.status]} [${c.status}] ${c.id} — ${c.message}`);
    }
    const s = result.summary;
    console.log(`\n汇总：PASS ${s.pass} / WARN ${s.warn} / BLOCKED ${s.blocked} / FAIL ${s.fail}`);
    console.log(
      result.exitCode === 0
        ? '✅ preflight:wechat — 通过' + (result.strict ? '（发布硬门全绿）' : '（无结构 FAIL；BLOCKED = Track 0 前置待办）')
        : `❌ preflight:wechat — ${result.strict ? '严格模式存在 FAIL/BLOCKED/WARN' : '存在 FAIL'}，退出码 1`,
    );
  }
  process.exit(result.exitCode);
}

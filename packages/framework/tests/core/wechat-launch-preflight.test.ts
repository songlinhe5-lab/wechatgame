/**
 * `[WXG-T-1264]` spec §6 S4：`preflight:wechat` 预检纯函数单测（默认态 / 严格态 / 畸形配置 / 脱敏红线）。
 * 直接 import `tools/scripts/check-wechat-launch-preflight.mjs` 导出面；
 * ⛔ 不读本机 `.env.local`（envFile 指向不存在路径 + 显式 env 注入），不依赖构建时序。
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error tools 脚本无 .d.ts（Vitest 运行期经 esbuild 直连 ESM，无需类型面）
import { TEST_ONLY_WECHAT_APPID, maskSecretValue, parsePlacementKeysFromSource, runWechatLaunchPreflight } from '../../../../tools/scripts/check-wechat-launch-preflight.mjs';

const REPO_ROOT = new URL('../../../..', import.meta.url).pathname;
/** 隔离本机私有配置：envFile 不存在 ⇒ 仅用显式 env。 */
const NO_ENV_FILE = join(REPO_ROOT, '.env.local.__vitest_none__');

function run(
  env: Record<string, string>,
  options: { strict?: boolean; checkDist?: boolean; rootDir?: string; schemeA?: boolean } = {},
) {
  return runWechatLaunchPreflight({
    rootDir: options.rootDir ?? REPO_ROOT,
    envFile: NO_ENV_FILE,
    env,
    strict: options.strict ?? false,
    checkDist: options.checkDist ?? false,
    schemeA: options.schemeA ?? false,
  });
}

type PreflightCheck = { id: string; status: string; message: string };

const statusOf = (
  result: { checks: PreflightCheck[] },
  id: string,
): { status: string; message: string } => {
  const hit = result.checks.find((c: PreflightCheck) => c.id === id);
  if (!hit) throw new Error(`check ${id} 不存在`);
  return { status: hit.status, message: hit.message };
};

/** 拆段拼接：⛔ 测试代码同样不得出现连续 AppID 字面量（check-secrets 代码红线）。 */
const FORMAL_APPID = ['wx01234567', '89abcdef'].join('');
const FORMAL_ENV_ID = 'prod-cloud-0123';
const rewardedJson = JSON.stringify(
  Object.fromEntries(
    ['fail-continue', 'tray-expand', 'stamina-refill', 'powerup-window', 'powerup-random',
      'powerup-tray', 'clear-double-coins', 'material-trial', 'bot-assist', 'daily-prep-swap'].map((k, i) => [
      k,
      `adunit-100000000000000${i}`,
    ]),
  ),
);

describe('check-wechat-launch-preflight (spec §6 S4)', () => {
  it('S4.1 全空环境 + 非严格：结构项 PASS、Track 0 项 BLOCKED、exitCode 0', () => {
    const res = run({});
    expect(res.exitCode).toBe(0);
    expect(res.ok).toBe(true);
    expect(statusOf(res, 'cloud-schema').status).toBe('PASS');
    expect(statusOf(res, 'opendata-source').status).toBe('PASS');
    expect(statusOf(res, 'appid').status).toBe('BLOCKED');
    expect(statusOf(res, 'cloud-env').status).toBe('BLOCKED');
    expect(statusOf(res, 'ad-rewarded').status).toBe('BLOCKED');
    expect(statusOf(res, 'ad-interstitial').status).toBe('BLOCKED');
    // 动态派生口径（K-174）：缺省提示必须来自真源计数（10 激励 / 1 插屏）
    expect(statusOf(res, 'ad-rewarded').message).toContain('10 个逻辑位');
    expect(statusOf(res, 'ad-interstitial').message).toContain('1 个逻辑位');
    // 默认不启用产物腿
    expect(res.checks.some((c: PreflightCheck) => c.id === 'gateway-dist')).toBe(false);
  });

  it('S4.2 全空或测试号 + 严格模式 ⇒ exitCode 1；测试号默认态仅 WARN', () => {
    expect(run({}, { strict: true }).exitCode).toBe(1);
    const testOnly = run({ WECHAT_APPID: TEST_ONLY_WECHAT_APPID });
    expect(testOnly.exitCode).toBe(0);
    expect(statusOf(testOnly, 'appid').status).toBe('WARN');
    const strict = run({ WECHAT_APPID: TEST_ONLY_WECHAT_APPID }, { strict: true });
    expect(strict.exitCode).toBe(1);
    expect(statusOf(strict, 'appid').status).toBe('FAIL');
    // 脱敏：任何 message 不得回显测试号原文
    for (const c of testOnly.checks) expect(c.message).not.toContain(TEST_ONLY_WECHAT_APPID);
  });

  it('S4.3 未知拼写键 / 非法 JSON ⇒ 非严格也 FAIL 且 exitCode 1', () => {
    const typo = run({ WECHAT_AD_UNIT_IDS_JSON: '{"bot-asist":"adunit-1"}' });
    expect(typo.exitCode).toBe(1);
    expect(statusOf(typo, 'ad-rewarded').status).toBe('FAIL');
    expect(statusOf(typo, 'ad-rewarded').message).toContain('bot-asist');
    const broken = run({ WECHAT_AD_UNIT_IDS_JSON: '{not json' });
    expect(broken.exitCode).toBe(1);
    expect(statusOf(broken, 'ad-rewarded').status).toBe('FAIL');
    const arr = run({ WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON: '[]' });
    expect(statusOf(arr, 'ad-interstitial').status).toBe('FAIL');
  });

  it('S4.4 合规全量配置 + 严格模式 ⇒ 全 PASS、exitCode 0、零原文泄漏', () => {
    const res = run(
      {
        WECHAT_APPID: FORMAL_APPID,
        WECHAT_CLOUD_ENV_ID: FORMAL_ENV_ID,
        WECHAT_AD_UNIT_IDS_JSON: rewardedJson,
        WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON: '{"natural-break":"adunit-2000000000000000"}',
      },
      { strict: true },
    );
    expect(res.summary.fail).toBe(0);
    expect(res.summary.warn).toBe(0);
    expect(res.summary.blocked).toBe(0);
    expect(res.exitCode).toBe(0);
    for (const c of res.checks) {
      expect(c.status).toBe('PASS');
      expect(c.message).not.toContain(FORMAL_APPID);
      expect(c.message).not.toContain(FORMAL_ENV_ID);
      expect(c.message).not.toContain('adunit-100000000000000');
      expect(c.message).not.toContain('adunit-2000000000000000');
    }
    // AppID 腿展示脱敏形态
    expect(statusOf(res, 'appid').message).toContain(maskSecretValue(FORMAL_APPID));
  });

  it('格式非法 AppID / 占位 envId / 占位 adUnitId 值：各自定级正确', () => {
    const badAppid = run({ WECHAT_APPID: 'wxZZZ' });
    expect(statusOf(badAppid, 'appid').status).toBe('FAIL');
    const placeholder = run({ WECHAT_CLOUD_ENV_ID: 'your-env-id' });
    expect(statusOf(placeholder, 'cloud-env').status).toBe('BLOCKED');
    expect(run({ WECHAT_CLOUD_ENV_ID: 'your-env-id' }, { strict: true }).exitCode).toBe(1);
    const badFn = run({ WECHAT_CLOUD_GATEWAY_FN: 'bad fn!' });
    expect(statusOf(badFn, 'cloud-env').status).toBe('FAIL');
    const placeholderAd = run({
      WECHAT_AD_UNIT_IDS_JSON: `{"fail-continue":"adunit-xxx","tray-expand":"adunit-1","stamina-refill":"adunit-2","powerup-window":"adunit-3","powerup-random":"adunit-4","powerup-tray":"adunit-5","clear-double-coins":"adunit-6","material-trial":"adunit-7","bot-assist":"adunit-8"}`,
    });
    expect(statusOf(placeholderAd, 'ad-rewarded').status).toBe('BLOCKED');
    expect(statusOf(placeholderAd, 'ad-rewarded').message).toContain('fail-continue');
  });

  it('gateway-dist 仅显式启用：临时桩产物 PASS / 缺产物 FAIL', () => {
    const tmpRoot = join(REPO_ROOT, 'temp', 'wxg-t-1264-preflight-stub');
    const distDir = join(tmpRoot, 'dist', 'cloud-gateway', 'game-gateway');
    mkdirSync(distDir, { recursive: true });
    try {
      writeFileSync(join(distDir, 'index.js'), 'exports.main = async () => ({ ok: true });\n', 'utf8');
      writeFileSync(join(distDir, 'package.json'), '{"name":"game-gateway"}\n', 'utf8');
      const ok = run({}, { checkDist: true, rootDir: tmpRoot });
      // 临时桩 root 无 schema/opendata 文件 ⇒ 仅看 gateway-dist 腿
      expect(statusOf(ok, 'gateway-dist').status).toBe('PASS');
      const missing = run({}, { checkDist: true, rootDir: join(REPO_ROOT, 'temp') });
      expect(statusOf(missing, 'gateway-dist').status).toBe('FAIL');
      expect(statusOf(missing, 'gateway-dist').message).toContain('build-cloud-gateway.mjs --check');
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('T-Fix-02 篡改负例：saves.permissionRules.read=true ⇒ cloud-schema FAIL 且默认态 exitCode 1', () => {
    const tmpRoot = join(REPO_ROOT, 'temp', 'wxg-t-1264-schema-stub');
    const dir = join(tmpRoot, 'cloud', 'gateway', 'wechat');
    mkdirSync(dir, { recursive: true });
    try {
      const schema = JSON.parse(
        readFileSync(join(REPO_ROOT, 'cloud/gateway/wechat/collections-schema.json'), 'utf8'),
      );
      schema.collections.saves.permissionRules.read = true;
      writeFileSync(join(dir, 'collections-schema.json'), JSON.stringify(schema), 'utf8');
      const res = run({}, { rootDir: tmpRoot });
      expect(statusOf(res, 'cloud-schema').status).toBe('FAIL');
      expect(res.exitCode).toBe(1);
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('maskSecretValue 与 parsePlacementKeysFromSource 纯函数口径', () => {
    expect(maskSecretValue('')).toBe('');
    expect(maskSecretValue('short')).toBe('****');
    expect(maskSecretValue('wx01234567' + '89abcdef')).toBe('wx01****cdef');

    const src = readFileSync(join(REPO_ROOT, 'games/beads/src/config/ad-placements.ts'), 'utf8');
    const parsed = parsePlacementKeysFromSource(src);
    expect(parsed.rewarded).toEqual([
      'fail-continue', 'tray-expand', 'stamina-refill', 'powerup-window', 'powerup-random',
      'powerup-tray', 'clear-double-coins', 'material-trial', 'bot-assist', 'daily-prep-swap',
    ]);
    expect(parsed.interstitial).toEqual(['natural-break']);
    // 空输入不抛错
    expect(parsePlacementKeysFromSource('')).toEqual({ rewarded: [], interstitial: [] });
  });

  it('WXG-T-1338 方案 A（schemeA）：strict + 全空 / 空对象 {} ⇒ 两项 PASS、exitCode 0、零泄漏', () => {
    const base = { WECHAT_APPID: FORMAL_APPID, WECHAT_CLOUD_ENV_ID: FORMAL_ENV_ID };
    const empty = run(base, { strict: true, schemeA: true });
    expect(empty.schemeA).toBe(true);
    expect(empty.exitCode).toBe(0);
    expect(empty.summary.fail).toBe(0);
    expect(statusOf(empty, 'ad-rewarded').status).toBe('PASS');
    expect(statusOf(empty, 'ad-interstitial').status).toBe('PASS');
    expect(statusOf(empty, 'ad-rewarded').message).toContain('方案 A 无广告首发显式放行');
    expect(statusOf(empty, 'ad-rewarded').message).toContain('10 个逻辑位空位降级');
    expect(statusOf(empty, 'ad-interstitial').message).toContain('1 个逻辑位空位降级');
    expect(statusOf(empty, 'ad-rewarded').message).toContain('撤去 --scheme-a');
    for (const c of empty.checks) {
      expect(c.message).not.toContain(FORMAL_APPID);
      expect(c.message).not.toContain(FORMAL_ENV_ID);
    }
    const emptyObj = run(
      { ...base, WECHAT_AD_UNIT_IDS_JSON: '{}', WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON: '{}' },
      { strict: true, schemeA: true },
    );
    expect(emptyObj.exitCode).toBe(0);
    expect(statusOf(emptyObj, 'ad-rewarded').status).toBe('PASS');
    expect(statusOf(emptyObj, 'ad-interstitial').status).toBe('PASS');
    expect(statusOf(emptyObj, 'ad-rewarded').message).toContain('方案 A 无广告首发显式放行');
    for (const c of emptyObj.checks) {
      expect(c.message).not.toContain(FORMAL_APPID);
      expect(c.message).not.toContain(FORMAL_ENV_ID);
    }
  });

  it('WXG-T-1338 方案 A（schemeA）：非空键 / 占位 / 非法 JSON / 数组 ⇒ FAIL 且 exitCode 1', () => {
    const base = { WECHAT_APPID: FORMAL_APPID, WECHAT_CLOUD_ENV_ID: FORMAL_ENV_ID };
    const nonEmpty = run(
      { ...base, WECHAT_AD_UNIT_IDS_JSON: '{"fail-continue":"adunit-1"}' },
      { strict: true, schemeA: true },
    );
    expect(nonEmpty.exitCode).toBe(1);
    expect(statusOf(nonEmpty, 'ad-rewarded').status).toBe('FAIL');
    expect(statusOf(nonEmpty, 'ad-rewarded').message).toContain('方案 A 无广告首发模式禁止非空广告位配置');
    expect(statusOf(nonEmpty, 'ad-rewarded').message).toContain('撤去 --scheme-a');
    expect(statusOf(nonEmpty, 'ad-rewarded').message).not.toContain('adunit-1');
    const placeholder = run(
      { ...base, WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON: '{"natural-break":"adunit-xxx"}' },
      { strict: true, schemeA: true },
    );
    expect(statusOf(placeholder, 'ad-interstitial').status).toBe('FAIL');
    expect(placeholder.exitCode).toBe(1);
    const broken = run({ ...base, WECHAT_AD_UNIT_IDS_JSON: '{not json' }, { strict: true, schemeA: true });
    expect(statusOf(broken, 'ad-rewarded').status).toBe('FAIL');
    expect(broken.exitCode).toBe(1);
    const arr = run({ ...base, WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON: '[]' }, { strict: true, schemeA: true });
    expect(statusOf(arr, 'ad-interstitial').status).toBe('FAIL');
    expect(arr.exitCode).toBe(1);
  });

  it('WXG-T-1338 方案 A（schemeA）：省略 schemeA 维持 1.1 严门（BLOCKED + exitCode 1）', () => {
    const res = run({ WECHAT_APPID: FORMAL_APPID, WECHAT_CLOUD_ENV_ID: FORMAL_ENV_ID }, { strict: true });
    expect(res.schemeA).toBe(false);
    expect(res.exitCode).toBe(1);
    expect(statusOf(res, 'ad-rewarded').status).toBe('BLOCKED');
    expect(statusOf(res, 'ad-interstitial').status).toBe('BLOCKED');
    expect(statusOf(res, 'ad-rewarded').message).toContain('未配置');
  });

  it('WXG-T-1338 方案 A（schemeA）：真源白名单为空时 allowed.length===0 守卫恒 FAIL', () => {
    const tmpRoot = join(REPO_ROOT, 'temp', 'wxg-t-1338-empty-placements');
    const dir = join(tmpRoot, 'games', 'beads', 'src', 'config');
    mkdirSync(dir, { recursive: true });
    try {
      writeFileSync(
        join(dir, 'ad-placements.ts'),
        'export const BEADS_AD_PLACEMENTS = {};\nexport const BEADS_INTERSTITIAL_PLACEMENTS = {};\n',
        'utf8',
      );
      const res = run({}, { strict: true, schemeA: true, rootDir: tmpRoot });
      expect(statusOf(res, 'ad-rewarded').status).toBe('FAIL');
      expect(statusOf(res, 'ad-interstitial').status).toBe('FAIL');
      expect(statusOf(res, 'ad-rewarded').message).toContain('广告位真源解析结果为空');
      expect(res.exitCode).toBe(1);
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});

#!/usr/bin/env node
/**
 * build-cocos.mjs — Cocos 构建：前置检查 + **命令行构建** + 产物校验（WXG-T-048 ① / T-049）。
 *
 * ── 能力来源（两轮实测，结论被修正过一次，两轮都记在这里）─────────────────
 * 🚫 **MCP 通道不能构建**（`ADR-0009 §3.2` P2 偏差登记）：`cocos-mcp-server` v1.5.4 的
 *    `project_build_system` 只有 `get_build_settings` / `open_build_panel` /
 *    `check_builder_status` 三个 action，唯一含 `build` 的 `project_manage` 被白名单禁用，
 *    其实现也只 `Editor.Message.request('builder','open')`。
 *    （那条只说明 **MCP** 不可，**不**说明构建不可自动化 —— 见下。）
 * ✅ **编辑器自带 CLI 可以构建**（2026-09-14 实测）：官方手册《命令行发布项目》给出
 *    `CocosCreator --project <proj> --build "platform=<p>;debug=true"`；
 *    本机 `app-asar` 内含 `--project` / `--build` / `buildConfig`；
 *    实测 `platform=web-mobile` **3.9 秒构建成功**，产物含 `index.html` / `cocos-js/` /
 *    `assets/`，日志 `build Task (web-mobile) Finished in (3 s)`，
 *    **且编辑器实例同时开着也不冲突**。
 *
 * ── 副作用与前置（如实声明）──────────────────────────────────────────────
 * · 构建会写 `games/<game>/cocos/build/<platform>/`（已被 `.gitignore` 覆盖）。
 * · 构建日志：`<cocos>/temp/logs/cli-build-<platform>.log`（temp 亦被忽略）。
 * · 本脚本**不碰** AppID / 上传密钥（红线见 `control-manifest §10` / `ADR-0010 §4.2-5`）。
 * · 微信小游戏平台（默认）需要有效 AppID 才能构建成功；仅看渲染/手感用 `--platform=web-mobile`。
 *
 * ── CLI 参数 ────────────────────────────────────────────────────────────
 * （Cocos 的 `--build` 是**分号分隔的 k=v 串**，不是多个 shell 参数。）
 *
 * ── 多游戏调用约定（WXG-T-048）───────────────────────────────────────────
 * 本脚本按游戏声明在各游戏自己的 `package.json`，根层 `pnpm -r` 聚合：
 *   games/<game>/package.json  "build:cocos":     "node ../../tools/scripts/build-cocos.mjs"
 *                              "build:cocos:web": "node ../../tools/scripts/build-cocos.mjs --platform=web-mobile"
 *   package.json               "build:cocos":     "pnpm -r run build:cocos"
 *                              "build:cocos:web": "pnpm -r run build:cocos:web"
 * ⇒ cwd 自带 game 身份（名字不歧义）、新增游戏零改根脚本。
 *
 * ── 用法 ────────────────────────────────────────────────────────────────
 *   node tools/scripts/build-cocos.mjs                       # 默认 platform=wechatgame、**默认 release 档**
 *                                                            # （beads 的 release 档 = 引擎分离，见下）
 *   node tools/scripts/build-cocos.mjs --debug               # 调试档（sourcemap + 不压缩，包体数字不可作基线）
 *   node tools/scripts/build-cocos.mjs --platform=web-mobile # 手机浏览器预览用
 *   node tools/scripts/build-cocos.mjs --no-build            # 只做前置检查，不构建
 *   node tools/scripts/build-cocos.mjs --open-panel          # 改经 MCP 打开构建面板（不构建）
 *   node tools/scripts/build-cocos.mjs --game=breakout       # 显式指定游戏（任意 cwd）
 *   node tools/scripts/build-cocos.mjs --no-separate-engine  # 本次出引擎内联对照包（不套发布档）
 *
 * 退出码：0 = 成功；1 = 前置或构建失败；2 = 用法错误。
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stampReleaseLabel } from './lib/version-label.mjs';
import { bundleOpenData, patchOpenDataContext } from './build-opendata.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const COCOS_APP = '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator';
const MCP_HEALTH = 'http://127.0.0.1:3000/health';
const MCP_ENDPOINT = 'http://127.0.0.1:3000/mcp';

/** 平台 → 产物入口文件（构建成功的最小判据）。 */
const PLATFORM_ENTRY = {
  'web-mobile': 'index.html',
  'web-desktop': 'index.html',
  wechatgame: 'game.js',
  'wechat-mini-game': 'game.js',
};

const argv = process.argv.slice(2);
if (argv.includes('-h') || argv.includes('--help')) {
  printHelp();
  process.exit(0);
}

const gameArg = argv.find((a) => a.startsWith('--game='));
const platform = argv.find((a) => a.startsWith('--platform='))?.slice('--platform='.length) ?? 'wechatgame';
const NO_BUILD = argv.includes('--no-build');
const OPEN_PANEL = argv.includes('--open-panel');
/**
 * 构建档：**默认 release**（= 包体基线档，minify on / sourcemap off）。
 * 旧口径「默认 debug」已于 2026-10-18（WXG-T-292）翻面：debug 产物含 sourcemap 且不压缩，
 * 与 §3 冻结的包体红线/目标无可比性，而产物目录是**覆盖式**输出——旧默认档下「顺手重建一次」
 * 就把在册的 release 基线原地刷成不可基线数字，判例 K-111（WXG-T-256 自伤、WXG-T-271 首测误读 6246 KB）。
 * ⇒ 要调试得显式 `--debug`；`--release` 保留为**显式 release**（与默认同果，旧指令 / 旧文书不会反转）。
 */
const DEBUG = argv.includes('--debug') && !argv.includes('--release');
/**
 * `[WXG-T-1367]` QA 调试腿档：保持 release 的 minify / 分包 / 引擎分离（主包 ≤4096KB 可真机预览），
 * 仅把注入的 `buildEnv` 设为 `{ mode:'dev', debugAllowed:true }` 以挂出 `__resetSave` 等 debug 腿。
 * ⛔ 仅限本机 QA / 验收清档使用，**不得提审或发布**；默认 release 档仍 `debugAllowed:false`。
 * （`--debug` 包不压缩主包 ~11.5MB，会被微信 4096KB 上限直接拒绝预览。）
 */
const QA_DEBUG_LEGS = argv.includes('--qa-debug-legs') && !DEBUG;
/**
 * 引擎分离（`[WXG-T-582]`）：把引擎代码从主包剥离，改走**微信引擎插件**
 * （产物 `game.json` 多出 `plugins.cocos = { version, provider }`，
 * `cocos-js/cc.js` 从 ~1.3 MB 主体退化成 `plugin:cocos/*` 的 required 壳）。
 * 仅 wechatgame 族有意义。
 * ⛔ `provider` 是 16 位十六进制的插件 ID，形同 AppID ⇒ **不入仓**（`check:secrets` 判红线，
 *    ADR-0010 §4.2-5）；需要核对时从产物 `game.json` 的 `plugins.cocos.provider` 读。
 *
 * ⛔ 2026-11-05 实测：CLI **顶层** `separateEngine=true` 无效 —— `--build` 的 `k=v` 按**扁平键**
 *    塞进 build options（传 `packages.wechatgame.separateEngine=true` 只会多出一个同名的
 *    顶层字符串键），而 wechatgame builder 真正消费的是 `packages.<platform>.separateEngine`
 *    （源自 `profiles/v2/packages/<platform>.json`，本工程为 `false`）⇒ 静默覆盖为 false，
 *    产物外观毫无变化（旧实现即此处踩空，`cocos-js` 仍是 1360 KB，日志可证：
 *    顶层 `"separateEngine":"true"` 与 `packages.wechatgame.separateEngine:false` 并存）。
 * ✅ 有效路径 = `configPath=<json>`：该 json **覆盖式合入**构建配置（未写的键仍从 profile 补齐，
 *    实测 `mainBundleCompressionType` / `startScene` 等照旧继承），在里面写
 *    `packages.<platform>.separateEngine = true`（**真 boolean**）⇒ 日志与产物双确认生效。
 *
 * ✅ 定档（WXG-T-583，USER 2026-11-05）：**beads 的 release 档 = 引擎分离**。
 *    声明在 `games/beads/package.json` 的 `cocosRelease.separateEngine: true`（数据驱动，
 *    ⛔ 不把游戏名硬编码进本脚本）⇒ release 构建**无需再传** `--separate-engine`。
 *    · `--no-separate-engine` = 唯一退路（出对照包 / 微信后台插件未就绪时排错）；
 *    · `--debug` 不套发布档（K-111：debug 数字不可作基线，也不要求后台插件）；
 *    · 构建后**强制校验**产物 `game.json` 的 `plugins.cocos.provider`，缺失即失败退出
 *      （防再次出现「以为开了、产物没变」的静默不生效）。
 * ⛔ 未声明发布档的游戏默认关：显式传 `--separate-engine` 才开。
 */
const EXPLICIT_SEPARATE_ENGINE = argv.includes('--separate-engine');
const NO_SEPARATE_ENGINE = argv.includes('--no-separate-engine');
const SEPARATE_ENGINE_SUPPORTED = platform === 'wechatgame' || platform === 'wechat-mini-game';

/** 判定游戏：`--game=` 优先，否则取 cwd 的 basename（per-package 调用的正常路径）。 */
const game = gameArg ? gameArg.slice('--game='.length) : basename(process.cwd());
const gameDir = join(ROOT, 'games', game);
const cocosDir = join(gameDir, 'cocos');

if (!game || !existsSync(gameDir)) {
  console.error(`❌ 无法定位游戏：cwd=${process.cwd()} 推导出 "${game}"，但 ${rel(gameDir)} 不存在。`);
  console.error('   正常用法是经 games/<game>/package.json 的 "build:cocos" 调用；');
  console.error('   手工调用请显式指定：node tools/scripts/build-cocos.mjs --game=breakout');
  process.exit(2);
}
if (!existsSync(COCOS_APP)) {
  console.error(`❌ 未找到 Cocos Creator CLI：${COCOS_APP}`);
  console.error('   安装见 docs/agent/cocos-setup.md §3。');
  process.exit(2);
}

/**
 * 发布档解析（per-game）：`games/<game>/package.json` 的 `cocosRelease`。
 * 只有 **release + wechatgame 族** 才套用；显式 `--separate-engine` 可越档开（含 debug），
 * `--no-separate-engine` 优先级最高。声明缺失 ⇒ 等价 `{}`（默认关）。
 */
const RELEASE_PROFILE = readReleaseProfile(gameDir);
const PROFILE_SEPARATE_ENGINE = RELEASE_PROFILE.separateEngine === true;
const SEPARATE_ENGINE =
  SEPARATE_ENGINE_SUPPORTED &&
  !NO_SEPARATE_ENGINE &&
  (EXPLICIT_SEPARATE_ENGINE || (!DEBUG && PROFILE_SEPARATE_ENGINE));
/**
 * 发布档**分包**（per-game：`cocosRelease.subpackages = ["<bundle 名>", …]`）：把列出的
 * Asset Bundle 挪出主包 → `subpackages/<bundle>/`（§3.8 包体口径 / K-111）。
 * 为何不是构建参数（2026-12-10 四轮实测，均只改声明不挪目录）：
 * · `bundleConfigs[].compressionType='subpackage'` —— builder 收了参数，产物仍落 `assets/`；
 *   且该字段是**权威清单**（只传 textures 一条时该 Bundle 直接从产物里消失）；
 * · `bundleConfigs[].dest` —— 同样不动；
 * · `packages.wechatgame.subpackages` —— 只往 `game.json` 写声明，目录不搬；
 * · 手改 bundle 目录 `.meta` 的 `userData.compressionType`（编辑器 UI 的真源）—— 产物照旧，
 *   且本就走 L1 红线（`.meta` 只能由编辑器签发）。
 * ⇒ 改走**产物侧后置装配**（见 `relocateBundleSubpackages`），与音频分包 `stageExtraAssets`
 * 同类：目录整体搬迁 + 补 `src/settings.json` 的 `assets.subpackages` 名单 + `game.json` 声明。
 * 运行时零改动：3.8.8 产物 `engine-adapter.js` 重注册的 `bundle` 下载项按 basename 查该名单，
 * 命中则先 `wx.loadSubpackage(name)` 再从 `subpackages/<name>/` 取 config 并把 `bundle.base`
 * 改写成同前缀（源码实证：Creator 内置 `downloader.ts` 的 `downloadBundle` 走 `assets/<name>`，
 * 适配层那条 `a0[name]` 分支整段替换了它）。⚠️ 该分支**不加载 bundle 的 `index.js` 脚本腿**，而本装配
 * 写的 `game.js` 又是占位（不 require 分包内 JS）⇒ 只适用于**纯资产 Bundle**（`textures` 已验 config 无
 * `scripts`）；带脚本的 Bundle ⛔ 不要走这条装配（会丢脚本注册），要分包请回编辑器勾。
 * 仅 **release + wechatgame 族** 生效（`--debug` 数字不作基线）。编辑器里若已勾「小游戏分包」
 * （目录本就在 `subpackages/`）⇒ 本装配只补登记不重搬，两条路线共用同一份在册名单。
 */
const SUBPACKAGE_BUNDLES =
  !DEBUG && SEPARATE_ENGINE_SUPPORTED && Array.isArray(RELEASE_PROFILE.subpackages)
    ? RELEASE_PROFILE.subpackages.filter((n) => typeof n === 'string' && n)
    : [];

console.log(`Cocos 构建 — game=${game} platform=${platform}${NO_BUILD ? '（--no-build：仅检查）' : ''}`);
if (SEPARATE_ENGINE || NO_SEPARATE_ENGINE || (DEBUG && PROFILE_SEPARATE_ENGINE)) {
  const tier = DEBUG ? 'debug' : 'release';
  let why = 'debug 档不套发布档';
  if (NO_SEPARATE_ENGINE) why = '--no-separate-engine 显式关闭';
  else if (SEPARATE_ENGINE) why = EXPLICIT_SEPARATE_ENGINE ? '--separate-engine 显式开启' : '发布档 cocosRelease.separateEngine';
  console.log(`  档位：${tier} · ${SEPARATE_ENGINE ? '引擎分离' : '引擎内联'}（${why}）`);
}
console.log('');

const problems = [];
const hints = [];

// ── ① 工程与场景 ────────────────────────────────────────────────────────
if (!existsSync(cocosDir)) {
  problems.push(`${rel(cocosDir)} 不存在 —— 该游戏尚无 Cocos 工程`);
  hints.push('工程创建见 games/<game>/cocos/README.md（编辑器 GUI 步骤）');
} else {
  console.log(`  ✅ Cocos 工程存在：${rel(cocosDir)}`);
  if (existsSync(join(cocosDir, 'assets', 'Main.scene'))) console.log('  ✅ Main.scene 存在');
  else hints.push('未找到 assets/Main.scene —— 起始场景依赖它，先在编辑器里打开并保存');
}

// ── ② 框架/玩法拷贝件是否最新（构建前把可提前发现的漂移先发现）──────────
if (existsSync(cocosDir)) {
  const sync = spawnSync(process.execPath, [join(ROOT, 'tools/scripts/sync-framework-to-cocos.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (sync.status === 0) console.log('  ✅ 框架/玩法拷贝件与源码一致（framework:sync:check）');
  else {
    problems.push('拷贝件与源码不一致 —— 直接构建会编出旧代码');
    hints.push('先跑：pnpm run framework:sync');
  }
}

// ── ③ 编辑器 / MCP 状态（只是提示，不阻断 CLI 构建）──────────────────────
const health = await probeHealth();
console.log(
  health.ok
    ? `  ℹ️  编辑器 MCP 在线（${health.body}）—— 与 CLI 构建可并存（实测）`
    : `  ℹ️  编辑器 MCP 未探测到（${health.reason}）—— CLI 构建不依赖它`,
);

if (problems.length) {
  console.error('');
  console.error('❌ 前置检查未通过：');
  for (const p of problems) console.error(`   · ${p}`);
  for (const h of hints) console.error(`   → ${h}`);
  process.exit(1);
}

// ── ④ 构建（或按要求跳过）───────────────────────────────────────────────
const productDir = join(cocosDir, 'build', platform);
const entry = PLATFORM_ENTRY[platform] ?? null;

if (NO_BUILD) {
  console.log('');
  console.log('✅ 前置检查通过（--no-build：未执行构建）。');
  printNextSteps({ cocosDir, gameDir, platform, productDir });
  process.exit(0);
}

if (OPEN_PANEL) {
  const res = health.ok
    ? await callMcp('project_build_system', { action: 'open_build_panel' })
    : { ok: false, detail: 'MCP 不可达' };
  console.log(res.ok ? `  ✅ 已请求编辑器打开构建面板（${res.detail}）` : `  ⚠️  打开面板失败（${res.detail}）`);
  console.log('');
  console.log('（--open-panel 已生效，不再执行 CLI 构建。）');
  printNextSteps({ cocosDir, gameDir, platform, productDir });
  process.exit(0);
}

const logDir = join(cocosDir, 'temp', 'logs');
const logFile = join(logDir, `cli-build-${platform}${DEBUG ? '-debug' : '-release'}.log`);
mkdirSync(logDir, { recursive: true });

if (DEBUG) {
  console.log('');
  console.log('  ⚠️  --debug：产物含 sourcemap 且不压缩 ⇒ **会覆盖在册的 release 基线产物**，');
  console.log('     本档包体数字不可作基线（`check:size` 会报「疑似 debug」）；排错完成后不带参数重跑即可恢复基线档。');
}
if (QA_DEBUG_LEGS) {
  console.log('');
  console.log('  ⚠️  --qa-debug-legs：release 尺寸档 + buildEnv.debugAllowed=true（挂 __resetSave）；');
  console.log('     ⛔ 仅限 QA / 验收清档，不得提审或发布；用完请不带参数重出 release 基线包。');
}

if (EXPLICIT_SEPARATE_ENGINE && NO_SEPARATE_ENGINE) {
  console.log('  ⚠️  同时传了 --separate-engine 与 --no-separate-engine：以 --no-separate-engine 为准');
} else if (EXPLICIT_SEPARATE_ENGINE && !SEPARATE_ENGINE_SUPPORTED) {
  console.log(`  ⚠️  --separate-engine 只对 wechatgame 族生效，platform=${platform} 忽略该开关`);
}

console.log('');
console.log(
  `  🔨 命令行构建中（${platform}${DEBUG ? ' · debug' : ' · release'}${SEPARATE_ENGINE && SEPARATE_ENGINE_SUPPORTED ? ' · 引擎分离' : ''}）… 日志：${rel(logFile)}`,
);
const started = Date.now();
const buildConfig =
  SEPARATE_ENGINE && SEPARATE_ENGINE_SUPPORTED
    ? separateEngineBuildConfig({ cocosDir, platform, debug: DEBUG, separate: true })
    : NO_SEPARATE_ENGINE && SEPARATE_ENGINE_SUPPORTED
      ? separateEngineBuildConfig({ cocosDir, platform, debug: DEBUG, separate: false })
      : [`platform=${platform}`, `debug=${DEBUG ? 'true' : 'false'}`].join(';');
if (SUBPACKAGE_BUNDLES.length) {
  console.log(`  📦 发布档分包（产物侧装配）：${SUBPACKAGE_BUNDLES.join('、')} → subpackages/`);
}
const run = spawnSync(
  COCOS_APP,
  [
    // `[WXG-T-1231 收尾 · 2026-12-14]` 无 GUI / 受限会话（CI、agent 终端）下 Electron Chromium
    // sandbox 初始化失败（"Operation not permitted" → GPU process 反复崩溃 → FATAL）⇒
    // `COCOS_NO_SANDBOX=1` 显式追加 `--no-sandbox`（Electron 标准 headless 参数；默认不传零影响）。
    ...(process.env.COCOS_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
    '--project', cocosDir, '--build', buildConfig,
  ],
  { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
);
const secs = ((Date.now() - started) / 1000).toFixed(1);
try {
  writeFileSync(logFile, `${run.stdout ?? ''}\n${run.stderr ?? ''}`, 'utf8');
} catch {
  /* 日志写失败不影响结论 */
}

const built = entry ? existsSync(join(productDir, entry)) : existsSync(productDir);
console.log(built ? `  ✅ 构建完成（${secs}s）` : `  ❌ 构建未产出预期入口（${entry ?? '产物目录'}，${secs}s）`);if (!built) {
  console.error('');
  console.error('构建失败的常见原因（按概率）：');
  console.error('  1. AppID 未填 / 无效（platform=wechatgame 必需；先试 --platform=web-mobile 排除平台因素）');
  console.error(`  2. 脚本编译错误 —— 直接看编辑器控制台或 ${rel(join(cocosDir, 'temp', 'logs', 'project.log'))}`);
  console.error('  3. 构建配置缺字段（本工程 cocos/settings/v2/packages/builder.json 目前为空壳）');
  console.error(`  完整 CLI 输出已落 ${rel(logFile)}`);
  process.exit(1);
}

if (SEPARATE_ENGINE) assertSeparateEngineProduct(productDir);
relocateBundleSubpackages(productDir, SUBPACKAGE_BUNDLES);
bumpAndStampVersion({ game, gameDir, productDir, platform });
stageExtraAssets({ gameDir, productDir });
stageShareAssets({ gameDir, productDir });
// [WXG-T-1202] TODO-CLD-03/AD-04：可选构建期宿主生产配置注入（仓内零敏感值，全空 ⇒ 零产物变化）。
// T-Fix-02：仅微信小游戏平台注入（web 预览不消费 globalThis 配置）。
if (platform === 'wechatgame' || platform === 'wechat-mini-game') {
  stagePlatformConfig({ gameDir, productDir, env: process.env });
  // [WXG-T-1272] 首屏并行预取分包（cocosRelease.parallelPreload 声明 ⇒ game.json 键）。
  declareParallelPreload(productDir, RELEASE_PROFILE.parallelPreload);
  // 宽屏 / iPad / 鸿蒙平板横竖屏旋转与 PC 窗口缩放（cocosRelease.resizable 声明 ⇒ game.json.resizable）。
  declareResizable(productDir, RELEASE_PROFILE.resizable);
}
// ADR-0035 §5.2 S-5b：有 opendata 子域的游戏，打包单文件并声明 openDataContext。
if (await bundleOpenData({ gameDir, productDir })) {
  patchOpenDataContext(productDir);
  console.log('  🧩 开放数据域：opendata/index.js + game.json.openDataContext');
}
printSummary({ game, platform, productDir, entry, secs });
printNextSteps({ cocosDir, gameDir, platform, productDir });
process.exit(0);

/**
 * 版本腿（WXG-T-468，USER 2026-10-28 裁定：首发版本 = `1.0.x`，`x` = build 号，
 * **生成最终产物时递增**）。
 * - 真源 = `games/<game>/package.json` 的 `version`（第三段 = build 号）；
 * - 仅 `platform=wechatgame`（族）且 **release 档**（非 `--debug`，K-111：debug 数字不作基线）递增；
 * - 写回用**单行文本替换**（⛔ 不整文件 JSON.stringify——保原 CRLF/键序，diff 只有版本行）；
 * - 同批给产物 `assets/main/index.js` 的 `version_label` 打号：源码基线串里的
 *   `v{旧版}` → `v{新版}`（minify 保留字符串字面量；任一环节对不上 ⇒ warn 不失败，
 *   产物退回显示源码基线值，不挡构建）；
 * - **分环境文案**（USER 2026-10-28 裁 C）：发布产物打号时**连带剥掉状态后缀**（` · 演示版`）
 *   ⇒ 提审包装 `v1.0.3`；源码基线恒留后缀（harness / 金样本 / debug 显「演示版」）。
 *   单源 = `lib/version-label.mjs::stampReleaseLabel`（判别测试 `version-label.test.mjs`）；
 * - web-mobile / debug 构建：不递增不替换（harness 恒显源码基线值）。
 */
function bumpAndStampVersion({ game, gameDir, productDir, platform }) {
  if (game !== 'beads') return; // 版本裁定仅 beads 首发（USER 2026-10-28）；其他游戏领到策略后在此加入
  if (platform !== 'wechatgame' && platform !== 'wechat-mini-game') return;
  if (DEBUG || QA_DEBUG_LEGS) return;
  const pkgPath = join(gameDir, 'package.json');
  const pkgText = readFileSync(pkgPath, 'utf8');
  const m = /"version":\s*"(\d+)\.(\d+)\.(\d+)"/.exec(pkgText);
  if (!m) {
    console.log('  ⚠️ 版本腿：package.json 未解析到 version ⇒ 跳过（不递增不打号）');
    return;
  }
  const oldVer = `${m[1]}.${m[2]}.${m[3]}`;
  const newVer = `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
  writeFileSync(pkgPath, pkgText.replace(`"version": "${oldVer}"`, `"version": "${newVer}"`), 'utf8');
  const tokensPath = join(gameDir, 'src', 'config', 'copy-tokens.ts');
  const tokensText = readFileSync(tokensPath, 'utf8');
  const labelM = /version_label:\s*'([^']+)'/m.exec(tokensText);
  const idxPath = join(productDir, 'assets', 'main', 'index.js');
  if (!labelM || !existsSync(idxPath)) {
    console.log('  ⚠️ 版本腿：源 label 未解析或产物 index.js 缺失 ⇒ 产物显示源码基线值');
    return;
  }
  const baseLabel = labelM[1];
  // ⛔ 不按字面 `v{oldVer}` 找：package.json 每建递增一次，而源 label 基线是静态常量——
  // 第二建起 oldVer 就与 label 漂移（首建后 1.0.1 vs label v1.0.0）⇒ 永不打号（T-473 实测）。
  // 打号 + 剥状态后缀（「· 演示版」）走 lib 单源：源码基线恒留后缀（开发/harness 腿），
  // 发布产物只显 `v{本次build}`（USER 2026-10-28 裁 C：分环境）。
  const stamped = stampReleaseLabel(baseLabel, newVer);
  if (stamped === null) {
    console.log(`  ⚠️ 版本腿：源 label「${baseLabel}」不含 v{MAJOR.MINOR.BUILD} ⇒ 无法打号（源码与 package.json 漂移？）`);
    return;
  }
  const idxText = readFileSync(idxPath, 'utf8');
  if (!idxText.includes(baseLabel)) {
    console.log(`  ⚠️ 版本腿：产物内未见基线串「${baseLabel}」（minify 变形？）⇒ 跳过打号`);
    return;
  }
  writeFileSync(idxPath, idxText.replace(baseLabel, stamped), 'utf8');
  console.log(`  🔖 版本：v${oldVer} → v${newVer}（package.json 递增 + 产物 version_label 打号 ⇒ 「${stamped}」）`);
}

/**
 * 构建期资产装配（WXG-T-203）。**为什么必须显式拷**：Cocos 只打包被场景/预制静态引用、
 * 或位于 `resources/`／声明为 bundle 的目录里的资源；BGM 这类「运行时用相对路径字符串
 * 交给平台原生播放器」的文件不在依赖图里 ⇒ 实测放 `assets/audio/` 构建后产物里 **0 个 mp3**
 * （真机因此完全没背景音乐）。
 * 约定：运行时相对串的唯一真源 = 游戏侧 voice 表的 `assetFile`（现值 = 三首 `subpackages/audio/bgm_{menu,easy,hard}.mp3` [WXG-T-1201]，
 * 见 `games/beads/src/config/audio-voices.ts`）⇒ 本函数从它派生要拷哪些文件、拷到哪：
 *   `games/<game>/audio/x.mp3` ⇒ `build/<platform>/<assetFile 相对串>`，三端一致
 *   （harness 经 `dev/harness/audio` 符号链接读同一份真源，不复制第二份）。
 * ⇒ **把 BGM 挑进分包 = 只改 `assetFile` 一处**（改成 `subpackages/audio/x.mp3`）：
 *   装配目录、`game.json` 的 `subpackages[]` 声明、运行时路径、`check:size` 的分包识别全部自动跟上，
 *   ⛔ 不会出现“路径改了、声明没改”这类分叉（今天 `game.json` 无 `subpackages` 字段 ⇒ 默认零行为变化）。
 * 体积会被 `check:size` 计入产物目录 ⇒ 包体红线自动守住，不靠人记。
 */
function stageExtraAssets({ gameDir, productDir }) {
  /** 从 voice 表抽 `assetFile` 相对串（同 `check-cocos-mask.mjs` 解析 `MASK_ASSETS` 的做法）。 */
  const voicesPath = join(gameDir, 'src', 'config', 'audio-voices.ts');
  const rels = existsSync(voicesPath)
    ? [...readFileSync(voicesPath, 'utf8').matchAll(/assetFile:\s*'([^']+)'/g)].map((m) => m[1])
    : [];
  if (rels.length === 0) return [];
  const staged = [];
  let kb = 0;
  for (const assetRel of rels) {
    // 仓内正本恒在 `games/<game>/audio/<文件名>`（约定）；`assetFile` 只决定**产物落位**，
    // 所以源路径按文件名解析，⛔ 不是按 `assetFile` 的目录前缀（分包前缀在仓内不存在）。
    const src = join(gameDir, 'audio', basename(assetRel));
    if (!existsSync(src)) {
      console.log(`  ❌ 资产装配：${assetRel} 的正本不存在（期望 ${src}）⇒ BGM 不会进包，真机将回退合成路线`);
      continue;
    }
    const dst = join(productDir, assetRel);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    kb += statSync(src).size / 1024;
    staged.push(assetRel);
  }
  if (staged.length > 0) {
    console.log(`  📦 资产装配：${staged.length} 个文件 ≈ ${(kb / 1024).toFixed(2)} MB → ${staged.join('、')}`);
  }
  declareSubpackages(productDir, staged);
  return staged;
}

/**
 * 分享卡等「非引擎资源」装配（WXG-T-590）。
 *
 * 为什么必须单独走这一步：Cocos 构建期的依赖分析只认 `.prefab` / `.scene` / `.mtl` 引用，
 * 运行期字符串路径（`wx.shareAppMessage({ imageUrl })`）**不算**引用 ⇒ 图放 `cocos/assets/`
 * 里要么被剔除、要么落到按 uuid 分桶的目录（路径不可写死）。这与 `check:cocos-mask` 记录的
 * 「存在≠进包」是同一堵墙，解法同 `stageExtraAssets`：构建后从仓内正本补拷。
 *
 * 约定（⛔ 只认这一处）：`games/<game>/share/**` ⇒ 产物根**同名相对路径**。
 *   例：`games/beads/share/share-card.jpg` ⇒ `<产品目录>/share-card.jpg`
 *   运行时 `imageUrl` 直接写包内相对路径（微信 `shareAppMessage` 接受代码包内文件路径）。
 *
 * 无该目录的游戏（如 breakout）零行为变化；体积由 `check:size` 自动计入主包，红线不靠人记。
 */
function stageShareAssets({ gameDir, productDir }) {
  const dir = join(gameDir, 'share');
  if (!existsSync(dir)) return [];
  const staged = [];
  let kb = 0;
  for (const name of readdirSync(dir)) {
    const src = join(dir, name);
    if (!statSync(src).isFile()) continue;
    copyFileSync(src, join(productDir, name));
    kb += statSync(src).size / 1024;
    staged.push(name);
  }
  if (staged.length > 0) {
    console.log(`  🖼️ 分享件装配：${staged.length} 个文件 ≈ ${kb.toFixed(1)} KB → ${staged.join('、')}`);
  }
  return staged;
}

/**
 * 构建期宿主生产配置注入（WXG-T-1202 / TODO-CLD-03 + TODO-AD-04）。
 *
 * 真值（AppID、云 `envId`、流量主 `adUnitId`）**只住本机** `.env.local`（不入仓）或 CI 环境变量；
 * 优先级：`process.env` > `games/<game>/.env.local` > 仓库根 `.env.local`（多游戏独立 AppID/配置）。
 * 构建档判据 `buildEnv` 恒注入（release ⇒ `debugAllowed:false`，debug ⇒ `dev/true`）；
 * 有任一有效值时同写：
 *   1. 产物根写 `platform-config.js`（`globalThis.__WXGAME_PLATFORM_CONFIG__ = {...}`）；
 *   2. 产物 `game.js` 首部幂等插 `require('./platform-config.js');`。
 * `BeadsBootstrap.createPlatformConfig()` 读该
 * 全局并走 `resolveBeadsPlatformConfig` 白名单解析（脏键/空串安全忽略）。
 */
function stagePlatformConfig({ gameDir, productDir, env }) {
  const rootEnv = readEnvLocal(ROOT);
  const gameEnv = gameDir ? readEnvLocal(gameDir) : {};
  const merged = { ...rootEnv, ...gameEnv, ...env };
  const appId = (merged.WECHAT_APPID ?? '').trim();
  const appIdSource = (env?.WECHAT_APPID ?? '').trim()
    ? 'env'
    : (gameEnv.WECHAT_APPID ?? '').trim()
      ? 'games/<game>/.env.local'
      : (rootEnv.WECHAT_APPID ?? '').trim()
        ? 'root .env.local'
        : '';
  if (appId) {
    const projCfgPath = join(productDir, 'project.config.json');
    if (existsSync(projCfgPath)) {
      try {
        const projCfg = JSON.parse(readFileSync(projCfgPath, 'utf8'));
        if (projCfg && typeof projCfg === 'object' && projCfg.appid !== appId) {
          projCfg.appid = appId;
          writeFileSync(projCfgPath, JSON.stringify(projCfg, null, 4));
          console.log(`  🆔 产物 AppID 注入：project.config.json（来源 = ${appIdSource}，已覆盖默认占位）`);
        }
      } catch {
        console.log('  ⚠️ project.config.json 解析失败 ⇒ 未覆盖 appid');
      }
    }
  }
  const envId = (merged.WECHAT_CLOUD_ENV_ID ?? '').trim();
  const gatewayFn = (merged.WECHAT_CLOUD_GATEWAY_FN ?? '').trim();
  const adUnitIds = parseJsonMap(merged.WECHAT_AD_UNIT_IDS_JSON);
  const interstitialAdUnitIds = parseJsonMap(merged.WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON);
  const bannerAdUnitId = (merged.WECHAT_BANNER_AD_UNIT_ID ?? '').trim();
  // `[WXG-T-1365]` 环境判据：构建档随产物注入，release ⇒ debugAllowed=false（线上包 debug 腿零挂载）。
  // `[WXG-T-1367]` `--qa-debug-legs` 例外：release 尺寸档 + debugAllowed=true（仅 QA 清档用）。
  const buildEnv = DEBUG || QA_DEBUG_LEGS
    ? { mode: 'dev', debugAllowed: true }
    : { mode: 'release', debugAllowed: false };
  const raw = {
    buildEnv,
    ...(envId ? { cloudEnvId: envId } : {}),
    ...(gatewayFn ? { cloudGatewayFunction: gatewayFn } : {}),
    ...(Object.keys(adUnitIds).length > 0 ? { adUnitIds } : {}),
    ...(Object.keys(interstitialAdUnitIds).length > 0 ? { interstitialAdUnitIds } : {}),
    ...(bannerAdUnitId ? { bannerAdUnitId } : {}),
  };
  const cfgPath = join(productDir, 'platform-config.js');
  writeFileSync(cfgPath, `// [WXG-T-1202] 构建期注入（源 = .env.local/CI env，⛔ 不入仓）。生成物，勿手改。\nglobalThis.__WXGAME_PLATFORM_CONFIG__ = ${JSON.stringify(raw)};\n`, 'utf8');
  const gameJs = join(productDir, 'game.js');
  if (existsSync(gameJs)) {
    const head = "// [WXG-T-1202] 宿主生产配置（构建期注入）\nrequire('./platform-config.js');\n";
    const text = readFileSync(gameJs, 'utf8');
    if (!text.includes("require('./platform-config.js')")) {
      writeFileSync(gameJs, head + text, 'utf8');
    }
  }
  console.log(`  🔑 平台配置注入：platform-config.js（buildEnv=${DEBUG || QA_DEBUG_LEGS ? 'dev' : 'release'}${QA_DEBUG_LEGS ? '·qa' : ''}、envId=${envId ? '有' : '无'}、激励位 ${Object.keys(adUnitIds).length} 个、插屏位 ${Object.keys(interstitialAdUnitIds).length} 个、Banner位 ${bannerAdUnitId ? '有' : '无'}）`);
}

/** 极简 `.env.local` 读取（KEY=VALUE 行；# 注释与空行跳过；不存在 ⇒ {}）。 */
function readEnvLocal(root) {
  const file = join(root, '.env.local');
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    const key = t.slice(0, eq).trim();
    let value = t.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/** JSON 字符串 → 字符串映射对象；解析失败/非对象 ⇒ {}（构建期宽容，运行期由 resolver 再守）。 */
function parseJsonMap(text) {
  if (typeof text !== 'string' || text.trim() === '') return {};
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const out = {};
      for (const k of Object.keys(v)) {
        if (typeof v[k] === 'string') out[k] = v[k];
      }
      return out;
    }
  } catch {
    console.log('  ⚠️ 平台配置注入：JSON 位表解析失败 ⇒ 按空处理');
  }
  return {};
}

/**
 * 若装配件落在 `subpackages/<name>/` 下，把它补进产物 `game.json` 的 `subpackages[]`。
 * 微信只认这份声明：不声明 ⇒ 文件在盘上但不算分包，也不会被按需下发。
 * Cocos 自己生成的 `game.json` 不含本仓手工装配件 ⇒ 此处就地合并（只动 `subpackages` 键）。
 */
function declareSubpackages(productDir, stagedRels) {
  const roots = new Map();
  for (const rel of stagedRels) {
    const m = /^(subpackages\/[^/]+)\//.exec(rel);
    if (m) roots.set(m[1], m[1].slice('subpackages/'.length));
  }
  if (roots.size === 0) return;
  const cfgPath = join(productDir, 'game.json');
  let cfg = {};
  try {
    if (existsSync(cfgPath)) cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch {
    console.log('  ❌ game.json 解析失败 ⇒ 未写入 subpackages 声明（分包不会被按需下发）');
    return;
  }
  const list = Array.isArray(cfg.subpackages) ? cfg.subpackages : [];
  for (const [root, name] of roots) {
    if (!list.some((s) => s?.root === root)) list.push({ name, root });
    // [WXG-T-1201] 微信平台规则：小游戏**每个分包 root 下必须有 game.js 入口文件**，缺它
    // 开发者工具直接报「could not find "/<root>/game.js"」（2026-12-07 真机调试实测）。
    // 资产型分包（纯 mp3）没有代码 ⇒ 写一个占位入口（内容不会被 require 执行，仅满足
    // 加载器校验；loadSubpackage 预载失败的运行时回退链不变）。
    const entryPath = join(productDir, root, 'game.js');
    if (!existsSync(entryPath)) {
      const hasBundleIndex = existsSync(join(productDir, root, 'index.js'));
      writeFileSync(
        entryPath,
        hasBundleIndex
          ? "require('./index.js');\n"
          : '// [WXG-T-1201] 资产型分包占位入口：微信要求分包 root 含 game.js；本分包只有资源，无代码可执行。\n',
      );
      console.log(`  📦 分包入口占位：${root}/game.js（${hasBundleIndex ? '已加载 index.js' : '平台校验要求'}）`);
    }
  }
  cfg.subpackages = list;
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 4));
  console.log(`  📦 game.json 分包声明：${[...roots.keys()].join('、')}（运行时需 wx.loadSubpackage，见 framework/platform/weapp.ts）`);
}

/**
 * 首屏**并行预取分包**声明（WXG-T-1272，微信官方最佳实践）：`game.json` 写
 * `parallelPreloadSubpackages: [{ name }, …]` ⇒ 小游戏启动时并行下载列出的分包
 * （而非等首帧后再按需串行拉），弱网下省 0.5–2 s 到位时间。
 * 名单 = `cocosRelease.parallelPreload`（per-game 声明，同 subpackages 数据驱动口径）；
 * 只登记已在 `subpackages[]` 里声明的分包（未声明的微信直接报错），全空 ⇒ 零产物变化。
 */
function declareParallelPreload(productDir, names) {
  if (!Array.isArray(names) || names.length === 0) return;
  const cfgPath = join(productDir, 'game.json');
  let cfg = {};
  try {
    if (existsSync(cfgPath)) cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch {
    console.log('  ❌ game.json 解析失败 ⇒ 未写入 parallelPreloadSubpackages');
    return;
  }
  const declared = new Set((Array.isArray(cfg.subpackages) ? cfg.subpackages : []).map((s) => s?.name));
  const picked = names.filter((n) => typeof n === 'string' && declared.has(n));
  const skipped = names.filter((n) => !picked.includes(n));
  if (skipped.length) {
    console.log(`  ⚠️ 并行预取跳过（未在 subpackages 声明）：${skipped.join('、')}`);
  }
  if (picked.length === 0) return;
  cfg.parallelPreloadSubpackages = picked.map((name) => ({ name }));
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 4));
  console.log(`  🚀 game.json 并行预取：parallelPreloadSubpackages = ${picked.join('、')}`);
}

/**
 * 写入 `game.json.resizable`（iPad 横竖屏旋转、平板/折叠屏分屏与 PC 窗口缩放支持）。
 * 名单真源 = `cocosRelease.resizable === true`；每次构建后置合并，避免被 Cocos 构建器覆盖。
 */
function declareResizable(productDir, enabled) {
  if (enabled !== true) return;
  const cfgPath = join(productDir, 'game.json');
  let cfg = {};
  try {
    if (existsSync(cfgPath)) cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch {
    console.log('  ❌ game.json 解析失败 ⇒ 未写入 resizable');
    return;
  }
  cfg.resizable = true;
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 4));
  console.log('  📐 game.json 横竖屏/大屏支持：resizable = true');
}

// ─────────────────────────────────────────────────────────── 报告 ───────────

function printSummary({ game, platform, productDir, entry, secs }) {
  console.log('');
  console.log(`产物：${rel(productDir)}（入口 ${entry}，${secs}s）`);
  if (platform === 'web-mobile' || platform === 'web-desktop') {
    console.log('  手机预览（同 Wi-Fi）：');
    console.log(`    npx --yes serve -l tcp://0.0.0.0:8080 ${productDir}`);
    console.log(`    然后手机开 http://<本机局域网IP>:8080 （取 IP：ipconfig getifaddr en0）`);
  }
  void game;
}

function printNextSteps({ cocosDir, gameDir, platform, productDir }) {
  if (platform === 'wechatgame' || platform === 'wechat-mini-game') {
    console.log('');
    console.log('  微信小游戏后续：');
    console.log(`    · 包体校验：pnpm run check:size ${rel(productDir)}`);
    console.log(`      本脚本**默认即 release 基线档**（minify on / sourcemap off${SEPARATE_ENGINE ? ' · beads 发布档含引擎分离' : ''}）⇒ 直接跑 check:size 即可；`);
    console.log('      ⚠️ 若刚用过 `--debug`，包体数字不可作基线，需不带参数重跑一次再测。');
    if (SEPARATE_ENGINE && SEPARATE_ENGINE_SUPPORTED) {
      console.log('');
      console.log('    ⛔ 引擎分离产物的**硬前提**（未做则开发者工具报 plugin 未注册 / 真机白屏）：');
      console.log('       微信公众平台 → 设置 → 第三方设置 → 插件管理 → 添加「Cocos 引擎」官方插件');
      console.log(`       核对用 ID = 产物 ${rel(productDir)}/game.json 的 plugins.cocos.provider（⛔ 该值不入仓）`);
      console.log('       插件包**不计入主包 4 MB**，但玩家首启仍需下载它 ⇒ 判定口径变好、首屏字节数不变。');
    }
    console.log('    · 真机预览：微信开发者工具打开产物目录 —— 需 AppID + 上传密钥 + IP 白名单');
    console.log('      （密钥严禁入仓；见 control-manifest §10 / ADR-0010 §4.2-5）');
  } else {
    console.log('');
    console.log('  注意：web 平台的产物**不是微信运行时**——没有 wx.* 能力，');
    console.log('        只用于验证渲染/手感/性能档位，不代表微信兼容性。');
  }
  void cocosDir;
}

// ─────────────────────────────────────────────────────────── helpers ────────

/**
 * 读 per-game 发布档声明（`package.json.cocosRelease`）。解析失败 / 缺失 ⇒ `{}`（默认关）；
 * ⛔ 不因坏声明确止构建：发布档只决定「开不开」，真正的门在构建后的产物断言。
 */
function readReleaseProfile(gameDir) {
  try {
    const pkg = JSON.parse(readFileSync(join(gameDir, 'package.json'), 'utf8'));
    return pkg && typeof pkg.cocosRelease === 'object' && pkg.cocosRelease !== null ? pkg.cocosRelease : {};
  } catch {
    return {};
  }
}

/**
 * 发布档产物断言（WXG-T-583）：请求了引擎分离 ⇒ 产物 `game.json` 必须含
 * `plugins.cocos.provider`。直接证据是这份配置，不是主包变小（版本打号也会改变总数）。
 * 缺失 ⇒ **不递增版本号**、exit 1：避免把非发布档产物当发布档提审。
 */
function assertSeparateEngineProduct(productDir) {
  try {
    const cfg = JSON.parse(readFileSync(join(productDir, 'game.json'), 'utf8'));
    const provider = cfg?.plugins?.cocos?.provider;
    if (typeof provider === 'string' && provider.length > 0) {
      console.log('  🧩 发布档校验：产物 game.json 含 plugins.cocos（引擎分离已生效；provider ⛔ 不入仓）');
      return;
    }
  } catch {
    /* 落到失败分支 */
  }
  console.error('');
  console.error('❌ 发布档校验失败：请求了引擎分离，但产物 game.json 无 plugins.cocos.provider。');
  console.error('   ⇒ 该产物不是 beads 发布档，⛔ 不递增版本号、不得提审。');
  console.error('   处置：确认 Cocos 版本 / 平台 profile 接受 separateEngine 后重跑；');
  console.error('        若只想出对照包，显式加 --no-separate-engine（产物退回引擎内联档）。');
  process.exit(1);
}

/**
 * 发布档**分包**的后置装配：把 `cocosRelease.subpackages` 里声明的 Asset Bundle 从
 * `assets/<name>/` 搬进 `subpackages/<name>/`，并同步两处登记：
 * ① `src/settings.json` 的 `assets.subpackages` —— `engine-adapter.js` 的 bundle 下载器只认这份
 *    名单（命中则 `wx.loadSubpackage(name)`，并把 config URL / `base` 改成 `subpackages/<name>/`）；
 *    只挪目录不改名单 = 运行时依旧按 `assets/<name>` 取 ⇒ 静默黑屏降级（K-036：跑过 ≠ 检了）；
 * ② `game.json.subpackages[]` —— 复用 {@link declareSubpackages}，连带沿用音频分包那条旧约定
 *    （单分包 root 必须有 `game.js` 占位入口）。
 * 名单里的 bundle 若在产物里根本不存在 ⇒ exit 1（不递增版本号、不出假基线）。
 */
function relocateBundleSubpackages(productDir, names) {
  if (!names.length) return;
  const settingsPath = join(productDir, 'src', 'settings.json');
  let settings;
  try {
    settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
  } catch {
    console.error(`❌ 分包装配：读不到 ${rel(settingsPath)} ⇒ 无法登记 assets.subpackages。`);
    process.exit(1);
  }
  const moved = [];
  for (const name of names) {
    const src = join(productDir, 'assets', name);
    const dst = join(productDir, 'subpackages', name);
    const inMain = existsSync(join(src, 'config.json'));
    // 编辑器里已勾「小游戏分包」⇒ builder 自己就进了 `subpackages/`，只需补登记；
    // ⛔ 不能当孤儿名单拦下（否则官方那条路线一打开就 exit 1）。
    if (!inMain && existsSync(join(dst, 'config.json'))) {
      moved.push(name);
      continue;
    }
    if (!inMain) {
      console.error('');
      console.error(`❌ 分包装配失败：产物里既无 assets/${name}/ 也无 subpackages/${name}/（cocosRelease.subpackages 列了它）。`);
      console.error('   ⇒ 名单对不上实际产物；本批包体数字不可作发布基线，⛔ 不得提审。');
      console.error('   处置：核对目录名与 `assets/<dir>.meta` 的 bundleName；该目录必须已在编辑器里配成 Asset Bundle。');
      process.exit(1);
    }
    rmSync(dst, { recursive: true, force: true }); // 幂等：重跑不留旧壳（旧壳会被误计成有效分包）
    mkdirSync(dirname(dst), { recursive: true });
    renameSync(src, dst);
    moved.push(name);
  }
  const list = Array.isArray(settings?.assets?.subpackages) ? settings.assets.subpackages : [];
  settings.assets.subpackages = [...new Set([...list, ...moved])];
  writeFileSync(settingsPath, JSON.stringify(settings), 'utf8'); // builder 写的是压成一行体，保持同形
  declareSubpackages(productDir, moved.map((n) => `subpackages/${n}/config.json`));
  // [WXG-T-1222 补] 占位 game.js 不能是空壳：3.8.8 的 loadBundle 仍会
  // `System.import('virtual:///prerequisite-imports/<name>')`，该模块由 bundle 的 index.js 注册；
  // 分包内没人执行 index.js ⇒ 报 “Unable to instantiate … from undefined” ⇒ 位图 0/N 装载（2026-12-10 模拟器实测）。
  // 微信在 loadSubpackage 完成时会执行分包根 `game.js` ⇒ 把 index.js 内容写进去让它完成注册。
  for (const name of moved) {
    const idx = join(productDir, 'subpackages', name, 'index.js');
    const entry = join(productDir, 'subpackages', name, 'game.js');
    if (!existsSync(idx)) continue;
    if (existsSync(entry) && readFileSync(entry, 'utf8').includes('System.register')) continue;
    copyFileSync(idx, entry);
    console.log(`  📦 分包入口：subpackages/${name}/game.js ← index.js（承载 prerequisite-imports 注册）`);
  }
  console.log(`  📦 分包装配：${moved.join('、')} → subpackages/（settings.assets.subpackages + game.json 已登记）`);
}

/**
 * 生成**带引擎分离开关**的 `--build` 串（WXG-T-582；2026-12-10 补 `separate:false` 腿）。
 * 依据见文件头 `SEPARATE_ENGINE` 注释：顶层键静默无效，只有 `configPath` 里的
 * `packages.<platform>.separateEngine` 会被 wechatgame builder 读到。
 * ⚠ build options 持久化沿用上次构建值：`--no-separate-engine` 若只走「不带该键」的
 *   普通串，上次 release 的 `separateEngine=true` 仍生效（2026-12-10 实测）⇒ 内联档
 *   必须**显式传 false 覆盖**。
 * · 落 `cocos/temp/`（`.gitignore` 已覆盖），保留现场便于按构建日志复核；
 * · profile 的平台选项**全量继承**再叠加开关（缺键虽会补齐，显式继承更可读）；
 * · ⛔ 别改写成相对的 `configPath` —— Cocos 侧按进程 cwd 解析，本脚本 cwd=仓库根会指错。
 */
function separateEngineBuildConfig({ cocosDir, platform, debug, separate = true }) {
  const profilePath = join(cocosDir, 'profiles', 'v2', 'packages', `${platform}.json`);
  let platformOptions = {};
  try {
    platformOptions = JSON.parse(readFileSync(profilePath, 'utf8'))?.builder?.options?.[platform] ?? {};
  } catch {
    console.log(`  ℹ️  未读到平台 profile（${rel(profilePath)}）⇒ 只覆盖 separateEngine 一项`);
  }
  const cfgPath = join(cocosDir, 'temp', `build-config-${platform}.json`);
  mkdirSync(dirname(cfgPath), { recursive: true });
  writeFileSync(
    cfgPath,
    `${JSON.stringify({ platform, debug, packages: { [platform]: { ...platformOptions, separateEngine: separate } } }, null, 2)}\n`,
    'utf8',
  );
  console.log(
    `  🧩 引擎分离开关经 configPath 覆盖：${rel(cfgPath)}（packages.${platform}.separateEngine = ${separate}）`,
  );
  return `configPath=${cfgPath}`;
}

/** GET /health（MCP 服务有该端点；`/mcp` 的 GET 恒 404，不可用于探活）。 */
async function probeHealth() {
  try {
    const res = await fetch(MCP_HEALTH, { signal: AbortSignal.timeout(1500) });
    const body = (await res.text()).trim().slice(0, 80);
    return res.ok ? { ok: true, body } : { ok: false, reason: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, reason: err?.name === 'TimeoutError' ? '超时' : '连接被拒' };
  }
}

/** 极简 MCP 调用（initialize → tools/call），仅供 open_build_panel 这类低风险动作。 */
async function callMcp(toolName, args) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  const post = async (payload) => {
    const res = await fetch(MCP_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
    const text = await res.text();
    const jsonLine = text.split('\n').find((l) => l.trim().startsWith('{') || l.startsWith('data:'));
    try {
      return JSON.parse(jsonLine ? jsonLine.replace(/^data:\s*/, '') : text);
    } catch {
      return null;
    }
  };
  try {
    await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'build-cocos', version: '1' } },
    });
    const out = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: toolName, arguments: args } });
    const text = out?.result?.content?.[0]?.text;
    return { ok: !out?.error, detail: out?.error ? out.error.message : String(text ?? '').slice(0, 100) };
  } catch (err) {
    return { ok: false, detail: err?.message ?? String(err) };
  }
}

function rel(p) {
  const r = resolve(p).replace(`${ROOT}/`, '');
  return r.startsWith('/') ? p : r;
}

function printHelp() {
  console.log(`Cocos 构建（前置检查 + 命令行构建 + 产物校验）

用法：
  node tools/scripts/build-cocos.mjs [选项]

  --platform=<p>   构建平台，默认 wechatgame（可选 web-mobile / web-desktop）
  （默认即 **release** 基线档：minify on / sourcemap off，可直接跑 check:size）
  --debug          debug=true（含 sourcemap、不压缩）——仅供看报错；**会覆盖在册 release 基线产物**，
                   其包体数字不可作基线（旧口径「默认 debug」已于 WXG-T-292 翻面）
  --qa-debug-legs  release 尺寸档（可真机预览 ≤4096KB）+ 注入 buildEnv.debugAllowed=true（挂 __resetSave）；
                   ⛔ 仅 QA/验收清档用，不得提审或发布；不递增版本号
  --release        显式 release（与默认同果，仅为兼容旧文书里的 build:cocos -- --release）
  --no-build       只做前置检查，不执行构建
  --open-panel     改经 MCP 打开编辑器构建面板（不执行 CLI 构建）
  --game=<name>    显式指定游戏（默认取 cwd 的 basename —— per-package 调用的正常路径）
  --separate-engine  显式开引擎分离（仅 wechatgame 族），经 configPath 覆盖平台层
                   packages.<platform>.separateEngine —— ⛔ 3.8.8 下**顶层** separateEngine=true 静默无效。
                   beads 的 release 档**已默认开**（games/beads/package.json 的 cocosRelease.separateEngine）；
                   本开关留给未定档的游戏 / debug 档验插件行为。
  --no-separate-engine  仅本次关闭引擎分离（对照包 / 微信后台插件未就绪时排错）；优先级最高。
                   ⛔ 引擎分离需微信后台已添加「Cocos 引擎」插件（provider 见产物 game.json 的
                   plugins.cocos）；定档后构建脚本会强制校验该键，缺失即失败（WXG-T-583）
  -h, --help       本帮助

构建能力来源（两轮实测）：
  🚫 MCP 的 project_build_system 无构建 action（ADR-0009 §3.2 P2 偏差）
  ✅ 编辑器自带 CLI：CocosCreator --project <proj> --build "platform=<p>;debug=false"
     实测 web-mobile 3.9s 成功；编辑器开着也可并存。

多游戏调用：
  per-package 声明（games/<game>/package.json 的 build:cocos / build:cocos:web）
  + 根层 pnpm -r 聚合，见脚本头注释。`);
}

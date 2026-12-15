#!/usr/bin/env node
/**
 * check-golden-registration.mjs — 「先登记后重抓」机械门（WXG-T-1145 回溯盲审 P2-4 的收口单）。
 *
 * 为什么存在：拼豆 UI 金样夹具的处置纪律（K-051 / K-053）要求「改动先有 UX 裁定并在
 * `docs/architecture/ui-architecture-beads.md` §12 登记，再由 `tests/ui-golden-capture.ts` 重抓」，
 * 但此前只有**人工纪律 + 测试失败提示文案**（`ui-golden.test.ts::failMessage`）在守；机械门只查
 * `capturedFrom == HEAD`。1145 批实际就出现了「夹具先入库、登记后补」的顺序倒置（四笔里夹具与
 * §12 分行、且 §12 追认句把 signin 的结构增减并进了「纯色值免另登」口径）。
 *
 * 判据（刻意不做模糊匹配）：
 *   ① 本次暂存里金样夹具的**任一帧 `sha` 变化**（含帧增删）= 视觉基线被改写；
 *      `capturedFrom` / `_readme` / `fixture.*` 等自述字段变化**不算**（锚改指、说明补写无需登记）。
 *   ② 若 ① 成立 ⇒ 同一暂存索引里 §12 必须**新增一条日期戳登记行**（字形 = `**…登记…（YYYY-MM-DD`）。
 *   ③ 只拦「同一次提交内」——登记与重抓同笔入库，正是本门要教的顺序；⛔ 不提供豁免位。
 *   ④ 新增的登记行必须含「**判据复核**」留痕字段（WXG-T-1316 后续批）——答「本次登记有没有同批
 *      回查钉着该界面的兄弟判据」。为何要它：1302 / 1303 / 1288 三笔均已 §12 登记并重抓夹具，
 *      却各自留下钉死旧读数的判据（几何布尔 / 字号字面量 / 目标索引），到下一次全量 vitest 才集中暴红。
 *      该缺口 ⛔ 不可机械前置：`src/config/tuning.js` 单件就被 164 个测试直接 import（「改源 ⇒ 受影响
 *      测试」在这套 barrel 结构下退化为「跑全量」），而钩子里跑测试在**并发共享工作树**下读的是
 *      工作树不是索引（K-045 同族），会把他人在制品的红测拦在本笔门前。故本门只机械核「写了没」
 *      （声明式留痕），写假由盲审追责。
 *
 * 帧级判定只取 `sha`：`ui-golden.test.ts::recordDiffers` 比的是 [proof,total,kinds,background,transform,sha]，
 * 而后五者全在 `sha` 的哈希输入里 ⇒ sha 变 ≡ 基线变，一个字段就够（⛔ 别在门里再抄一份六元组）。
 *
 * 用法：
 *   node tools/scripts/check-golden-registration.mjs --staged    # 读**索引**（pre-commit 用；K-045 口径）
 *   node tools/scripts/check-golden-registration.mjs --selftest   # 合成夹具自证（不碰 git）
 *
 * STATUS 契约（`verify-all.mjs`）：本门只在 pre-commit 跑（需暂存态语义，全量 `verify` 里无索引可读）；
 * 仍按仓内体例打 `STATUS: OK | SKIP | FAIL`。
 */
import { execFileSync } from 'node:child_process';

const FIXTURE = 'games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json';
const DOC = 'docs/architecture/ui-architecture-beads.md';
/** §12 登记行字形：`**视觉变更登记（2026-…` / `**层级契约变更 + 视觉登记（2026-…`。 */
const REG_LINE_RE = /^\+\*\*[^*\n]*登记[^*\n]*（\s*20\d{2}-\d{2}-\d{2}/m;
/** 登记行内的兄弟判据留痕字段（判据 ④）。 */
const CRITERIA_FIELD = '判据复核';

const fail = (msg) => {
  console.error(`❌ ${msg}`);
  console.log('STATUS: FAIL');
  process.exit(1);
};

/**
 * 读 git 侧对象（索引 `:path` / 提交 `rev:path`）。
 * ⚠ 必须显式 `maxBuffer`（判例 K-218）：默认 1 MB 上限越界会抛 ENOBUFS，被兜底成空串 = 假绿。
 */
function gitShow(spec) {
  try {
    return execFileSync('git', ['show', spec], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  } catch {
    return ''; // 路径在该侧不存在（首次入库 / 已删除）⇒ 交由上层按「空对象」判
  }
}

/** 视觉基线漂移帧 = sha 不等或帧名增删（回报用人读的 `record.id`）。返回 [] = 本次夹具改动不含视觉漂移。 */
export function driftedStates(oldJson, newJson) {
  const states = (txt) => {
    try {
      return typeof txt === 'string' ? JSON.parse(txt)?.states ?? {} : txt?.states ?? {};
    } catch {
      return {};
    }
  };
  const a = states(oldJson);
  const b = states(newJson);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys]
    .filter((k) => a[k]?.sha !== b[k]?.sha)
    .map((k) => b[k]?.id ?? a[k]?.id ?? k)
    .sort();
}

/** §12 是否有新增登记行（输入 = `git diff --cached -U0 -- <doc>` 原文）。 */
export function hasNewRegistration(diffText) {
  return REG_LINE_RE.test(diffText);
}

/**
 * 缺「判据复核」留痕的新增登记行（返回行首片段供报错定位）。
 * 登记行 = 单行超长文本（一条登记一行），故按行取即可，⛔ 不必解析段落结构。
 */
export function registrationsMissingCriteriaReview(diffText) {
  return diffText
    .split('\n')
    .filter((line) => REG_LINE_RE.test(line) && !line.includes(CRITERIA_FIELD))
    .map((line) => line.slice(0, 52));
}

const argv = process.argv.slice(2);
if (argv.includes('--selftest')) {
  const wrap = (states) => JSON.stringify({ capturedFrom: 'x', states });
  const S = (id, sha, extra = {}) => ({ [id]: { id, sha, ...extra } });
  const cases = [
    ['仅自述字段变 ⇒ 无漂移', driftedStates(wrap(S('play', 'a')), wrap(S('play', 'a'))).length === 0],
    ['sha 变 ⇒ 该帧漂移', driftedStates(wrap(S('play', 'a')), wrap(S('play', 'b'))).join() === 'play'],
    ['total/kinds 变但 sha 未变 ⇒ 不算（帧内容以 sha 为准）', driftedStates(wrap(S('play', 'a')), wrap(S('play', 'a', { total: 999 }))).length === 0],
    ['新增帧 ⇒ 仅新帧算漂移', driftedStates(wrap(S('play', 'a')), wrap({ ...S('play', 'a'), ...S('rank', 'z') })).join() === 'rank'],
    ['夹具缺失（首次入库，旧侧空）⇒ 全帧视为漂移', driftedStates('', wrap(S('play', 'a'))).join() === 'play'],
    ['登记行匹配：视觉变更登记', hasNewRegistration('+**视觉变更登记（2026-12-05 · WXG-T-1145 · K-051）**：…')],
    ['登记行匹配：契约变更 + 视觉登记', hasNewRegistration('+**层级契约变更 + 视觉登记（2026-12-05 · WXG-T-1）**：…')],
    ['反例：正文提到「无需登记」不算', !hasNewRegistration('+本批夹具无需登记（2026-12-05）')],
    ['反例：无日期戳的旧行不算', !hasNewRegistration('+**视觉变更登记**：历史行没有日期戳')],
    ['反例：上下文行（无前导 +）不算', !hasNewRegistration(' **视觉变更登记（2026-12-05）**：存量')],
    // 判据 ④：登记行必须带「判据复核」留痕（WXG-T-1316 后续批）
    ['留痕齐 ⇒ 无缺口', registrationsMissingCriteriaReview('+**视觉变更登记（2026-12-15 · WXG-T-1 · K-051）**：几何改动。判据复核：`x.test.ts` 13/13').length === 0],
    ['登记行缺留痕 ⇒ 报 1 条', registrationsMissingCriteriaReview('+**视觉变更登记（2026-12-15 · WXG-T-1）**：只写了夹具影响').length === 1],
    ['两条登记行只条一含留痕 ⇒ 只报缺的那条', (() => {
      const gaps = registrationsMissingCriteriaReview('+**视觉变更登记（2026-12-15）**：判据复核：a.test.ts\n+**视觉变更登记（2026-12-14）**：未带字段');
      return gaps.length === 1 && gaps[0].includes('2026-12-14');
    })()],
    ['反例：正文里出现该词但不算登记行 ⇒ 不拉进核对', registrationsMissingCriteriaReview('+本批说句：判据复核从略（2026-12-05）').length === 0],
  ];
  const bad = cases.filter(([, ok]) => !ok);
  for (const [name, ok] of cases) console.log(`${ok ? '✓' : '✗'} ${name}`);
  if (bad.length) fail(`自测失败 ${bad.length}/${cases.length}`);
  console.log(`✅ check-golden-registration 自测 ${cases.length}/${cases.length} 通过`);
  console.log('STATUS: OK');
  process.exit(0);
}

if (!argv.includes('--staged')) fail('缺参数：--staged（读索引）或 --selftest');

const staged = execFileSync('git', ['diff', '--cached', '--name-only'], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);
if (!staged.includes(FIXTURE)) {
  console.log('✅ 本次暂存未含金样夹具 ⇒ 本门不适用');
  console.log('STATUS: OK');
  process.exit(0);
}

const drift = driftedStates(gitShow(`HEAD:${FIXTURE}`), gitShow(`:${FIXTURE}`));
if (!drift.length) {
  console.log('✅ 夹具改动仅自述字段（锚号 / 说明），帧 sha 零漂移 ⇒ 无需 §12 登记');
  console.log('STATUS: OK');
  process.exit(0);
}

const docDiff = execFileSync(
  'git',
  ['diff', '--cached', '--unified=0', '--', DOC],
  { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
);
if (hasNewRegistration(docDiff)) {
  const gaps = registrationsMissingCriteriaReview(docDiff);
  if (!gaps.length) {
    console.log(`✅ 夹具 ${drift.length} 帧漂移 [${drift.join(', ')}]，§12 同批有新增登记行且逐条带「${CRITERIA_FIELD}」留痕`);
    console.log('STATUS: OK');
    process.exit(0);
  }
  console.error(
    `❌ §12 新增登记行缺「${CRITERIA_FIELD}」留痕字段 ${gaps.length} 条：\n` +
    gaps.map((head) => `   · ${head}…`).join('\n') + '\n' +
    `   处置：在该登记行末尾补一句「${CRITERIA_FIELD}：〈同批复核或改判的 tests 文件清单；无兄弟判据则写「无」〉」 —— ` +
    '视觉变更登记须同批复核钉着该界面的判据（WXG-T-1302 / 1303 / 1288 三笔均登记并重抓了夹具，' +
    '但其兄弟判据钉死旧读数、拖到下一次全量 vitest 才集中暴红）。',
  );
  console.log('STATUS: FAIL');
  process.exit(1);
}
console.error(
  `❌ 金样夹具在本次暂存改写了 ${drift.length} 帧视觉基线（sha 变）：[${drift.join(', ')}]，` +
    `但 ${DOC} §12 没有新增登记行。\n` +
    '   处置：① 先确认改动有 UX 裁定，在 §12 补一条 `**视觉变更登记（YYYY-MM-DD · WXG-T-xxxx · …）**：…判据复核：…` 并与夹具**同笔提交**；' +
    '② 夹具只可由 `tests/ui-golden-capture.ts` 在可复现锚重抓，⛔ 手改（K-051 / K-053）；' +
    '③ 若确属「纯色值重映射且 total/kinds 不变」的关卡色批，仍须在 §12 免另登边界条目所指范围内留一句锚号（`ui-architecture-beads.md` §12 · WXG-T-1145）。\n' +
    '   ⛔ 勿用 `--no-verify` 绕过（control-manifest §15）。',
);
console.log('STATUS: FAIL');
process.exit(1);

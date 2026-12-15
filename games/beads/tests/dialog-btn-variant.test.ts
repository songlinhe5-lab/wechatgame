/**
 * §8-⑧ 弹窗底钮档位机械门（`WXG-T-1222 后续` · 用户 2026-12-10 令）。
 *
 * 判据正本 = `docs/architecture/ui-architecture-beads.md §8-⑧`：底钮行的 `variant` **只表配色不表槽位**
 * ⇒ 金面（`confirm`）只给该弹窗内「按下即照此办理」那枚，退出 / 取消 / 关闭一律浅面（`cancel`）。
 * 本门只拦两类漂移：**金面挂纯退出动作** / **浅面挂确定·确认**；⛔ 声称能判语义本身
 * （「查看结果」算不算推进 = 人判，见 §8-⑧ 末注的天花板声明）。
 *
 * 三腿互补（`variant` 槽共 32 处 = 声明即定文案 12 处 + 运行时写文案 20 处）：
 * - **A 声明腿**：扫 `src/view/**` 钮槽字面量，`label` 取字面量或全大写常量（跨文件解析）
 *   ⇒ 覆盖 `gallery` / `rank` / `daily` / `signin` / `skins` 的固定文案槽。
 * - **C 赋值腿**：A 腿留下的空槽在运行时被 `BUF[i]!.label = …` / `setBtnSpec(BUF[i]!, …)` 重写 ⇒
 *   按下标回溯声明档位 + 解表达式内全部文案（字面量 / 三元各支 / `COPY_TOKENS.key` / 全大写常量 /
 *   `vm.<field>` 经对象字面量别名再跳常量）⇒ 覆盖 `buyConfirm` / `giveUpConfirm` / `replay` / `skins` 确认行。
 *   ⚠ 交叉积口径：同一表达式内「多文案 × 多档」不做分支配对（那需要解译器），只要含 `confirm` 档
 *   就拿全部文案校退出词 ⇒ **宁误报不漏报**；误报即说明该三元把两种语义混写，人判后拆开即可。
 * - **B 真帧腿**：`ui-golden` 十一态命令流按**字墨**分档（`WOOD_CONTROL_INK.confirmText` =
 *   金面浅字 / `cancelText` = 浅面深字，`wood-controls.ts::drawWoodActionButton` 单源）
 *   ⇒ 兼作 A/C 两腿的实测反证（声明档位与上屏不一致时这里红）。
 *
 * ⚠ 天花板：语义词表只拦两类漂移。「重玩」算不算推进 = 人判，本门不判；「今日已领完」该不该
 * 弱化档已由用户 2026-12-10 裁定，且自本批起由绘制入口的 `disabled` 腿单点实现（`wood-controls.ts`，
 * 调用方 `variant` 不再改档）⇒ 本腿只校语义↔配色，禁用弱化由 **D 不可用态腿**（直采体力弹窗一帧）
 * 钉住，因为它不在金样十一态内（B 腿拿不到）。C 腿实测解出 19 对，唯一解不出的 `SPRINT_BTN_BUF[0/1]`（走
 * `sprintSettleLabel('again' | 'back')` 拼串）计入 `dynamic` 名单，由 B 腿在 `sprint-settle` 态兜。
 * ⚠ B 腿前提 = 那两档墨目前只被底钮文字使用（11 态实测零他处命中）；将来别处复用同色墨 ⇒
 * 本腿会误报，届时改为按底钮 `rect` 框筛而非按墨色。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { DESIGN_H, DESIGN_W, HEART_AD_GAIN } from '../src/config/tuning.js';
import { metaLayout } from '../src/view/meta-view.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { drawStaminaEmptyPage } from '../src/view/skins-content.js';
import type { MetaViewData } from '../src/view/meta-types.js';
import { buildUiGoldenFrames } from './ui-golden-scenes.js';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

/** 剥注释（口径同 `dialog-template-play.test.ts` / `check-architecture.mjs`：注释里提及不算命中）。 */
const stripComments = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

const SRC = walk(SRC_ROOT).map((p) => ({ rel: p.slice(SRC_ROOT.length + 1), code: stripComments(readFileSync(p, 'utf8')) }));

/** 全大写文案常量表（跨文件解析 `label: RANK_BUTTON_BACK` 这类引用）。 */
const CONSTS: Map<string, string> = new Map();
for (const { code } of SRC) {
  for (const m of code.matchAll(/\b(?:export\s+)?const\s+([A-Z][A-Z0-9_]{2,})\s*=\s*'([^']+)'/g)) {
    if (!CONSTS.has(m[1]!)) CONSTS.set(m[1]!, m[2]!);
  }
}

/** 钮槽字面量：`{ label: <字面量|全大写常量>, ... variant: '<档>' }`（⛔ 匹配类型声明 ⇒ `lookahead` 排 `'a' | 'b'` 联合）。 */
const SLOT = /\{\s*label:\s*(?:'([^']*)'|([A-Z][A-Z0-9_]*))[^}]*?variant:\s*'(confirm|cancel)'(?!\s*\|)/g;

/** 纯退出语义（金面 ⛔ 出现）；`确定放弃` 类二次确认不带这些词 ⇒ 不误伤。 */
const EXIT_WORDS = /取消|关闭|返回|退出|主菜单|主界面/;
/** 肯定动作标记（浅面 ⛔ 打头）。 */
const PRIMARY_WORDS = /^确[定认]/;

type Slot = readonly [file: string, variant: 'confirm' | 'cancel', label: string];

/** 静态腿数据：仅取能解析出非空文案的槽（空槽 = 运行时写，归真帧腿）。 */
function collectSlots(): { resolved: Slot[]; unresolved: string[] } {
  const resolved: Slot[] = [];
  const unresolved: string[] = [];
  for (const { rel, code } of SRC) {
    for (const m of code.matchAll(SLOT)) {
      const variant = m[3] as 'confirm' | 'cancel';
      if (m[1] !== undefined) {
        if (m[1] !== '') resolved.push([rel, variant, m[1]]);
        continue;
      }
      const value = CONSTS.get(m[2]!);
      if (value === undefined) unresolved.push(`${rel}::${m[2]}(${variant})`);
      else resolved.push([rel, variant, value]);
    }
  }
  return { resolved, unresolved };
}

/** 真帧腿数据：某态命令流里落在底钮墨上的文字。 */
const FRAMES = new Map(buildUiGoldenFrames().map((f) => [f.id, f.model.commands]));
function inkTexts(id: string, fill: string): string[] {
  return (FRAMES.get(id) ?? [])
    .filter((c: DrawCommand) => c.kind === 'text' && c.fill === fill)
    .map((c) => (c as { text: string }).text);
}

const COPY: Map<string, string> = new Map();
for (const m of (SRC.find((f) => f.rel === 'config/copy-tokens.ts')?.code ?? '').matchAll(/^\s*([a-z][a-z0-9_]+):\s*'([^']+)'/gm)) {
  if (!COPY.has(m[1]!)) COPY.set(m[1]!, m[2]!);
}

/** `vm.<field>` 一跳别名（对象字面量里 `field: CONST`，如 `confirmYesLabel: FAIL_CONFIRM_YES`）。 */
const ALIAS: Map<string, string> = new Map();
for (const { code } of SRC) {
  for (const m of code.matchAll(/\b([a-z][A-Za-z0-9_]+)\s*:\s*([A-Z][A-Z0-9_]{2,})\b/g)) {
    if (!ALIAS.has(m[1]!)) ALIAS.set(m[1]!, m[2]!);
  }
}

const CJK = /[\u4e00-\u9fff]/;
const noInterp = (s: string): string => s.replace(/\$\{[^}]*\}/g, '');

/** 解一段表达式里出现的全部文案候选（无 CJK 的当参数 / 键名处理，不计入）。 */
function exprLabels(expr: string): string[] {
  const out = new Set<string>();
  for (const m of expr.matchAll(/'([^'\n]*)'/g)) if (CJK.test(m[1]!)) out.add(m[1]!);
  for (const m of expr.matchAll(/`([^`\n]*)`/g)) {
    const v = noInterp(m[1]!);
    if (CJK.test(v)) out.add(v);
  }
  for (const m of expr.matchAll(/COPY_TOKENS\.([a-z][a-z0-9_]+)/g)) {
    const v = COPY.get(m[1]!);
    if (v !== undefined) out.add(v);
  }
  for (const m of expr.matchAll(/\b([A-Z][A-Z0-9_]{2,})\b/g)) {
    const v = CONSTS.get(m[1]!);
    if (v !== undefined && CJK.test(v)) out.add(v);
  }
  for (const m of expr.matchAll(/\.\s*([a-z][A-Za-z0-9_]+)\b/g)) {
    const target = ALIAS.get(m[1]!);
    const v = target === undefined ? undefined : CONSTS.get(target);
    if (v !== undefined && CJK.test(v)) out.add(v);
  }
  return [...out];
}

/** 写槽声明（下标序 = 档位序），用于把 `BUF[i].label = …` 归回它的声明档。 */
const BUF_DECL = /(?:const|let)\s+([A-Z_][A-Z0-9_]*)\s*(?::[^=\n]*)?=\s*\[([\s\S]*?)\];/g;
function slotVariants(name: string): string[] {
  for (const { code } of SRC) {
    for (const m of code.matchAll(BUF_DECL)) {
      if (m[1] === name) return [...m[2]!.matchAll(SLOT)].map((s) => s[3]!);
    }
  }
  return [];
}

type Pair = { readonly at: string; readonly variant: 'confirm' | 'cancel'; readonly label: string };

/** 采集赋值腿配对 + 解不出文案的槽（后者 = 靠 B 腿或人判，⛔ 不计为已校）。 */
function collectAssigned(): { pairs: Pair[]; dynamic: string[] } {
  const pairs: Pair[] = [];
  const dynamic: string[] = [];
  for (const { rel, code } of SRC) {
    for (const m of code.matchAll(/\b([A-Z_][A-Z0-9_]*)\[(\d+)\]!\.label\s*=([^;]+);/g)) {
      const at = `${rel}:${m[1]}[${m[2]}]`;
      const variant = slotVariants(m[1]!)[+m[2]!] as 'confirm' | 'cancel' | undefined;
      const labels = exprLabels(m[3]!);
      if (variant === undefined || labels.length === 0) {
        dynamic.push(at);
        continue;
      }
      for (const label of labels) pairs.push({ at, variant, label });
    }
    for (const m of code.matchAll(/setBtnSpec\(\s*_\w+\[\d+\][\s\S]*?\);/g)) {
      const variants = [...new Set([...m[0].matchAll(/'(confirm|cancel)'/g)].map((x) => x[1]!))];
      const labels = exprLabels(m[0]);
      const at = `${rel}:setBtnSpec`;
      if (variants.length === 0 || labels.length === 0) {
        dynamic.push(at);
        continue;
      }
      for (const variant of variants) {
        for (const label of labels) pairs.push({ at, variant: variant as 'confirm' | 'cancel', label });
      }
    }
  }
  return { pairs, dynamic };
}

describe('§8-⑧ 底钮档位 · C 赋值腿（运行时重写文案的写槽）', () => {
  const { pairs, dynamic } = collectAssigned();
  const at = (v: 'confirm' | 'cancel'): Pair[] => pairs.filter((p) => p.variant === v);

  it('金面槽零纯退出词（含 buyConfirm / giveUpConfirm / replay / skins 确认行）', () => {
    for (const p of at('confirm')) {
      expect(EXIT_WORDS.test(p.label), `${p.at} 金面「${p.label}」`).toBe(false);
    }
  });

  it('浅面槽零「确定 / 确认」打头', () => {
    for (const p of at('cancel')) {
      expect(PRIMARY_WORDS.test(p.label), `${p.at} 浅面「${p.label}」`).toBe(false);
    }
  });

  it('配对下限在册（掉下去 = 写槽换了形态，本腿静默失效）', () => {
    expect(pairs.length, `pairs=${pairs.length} / 未解槽=${dynamic.join(', ')}`).toBeGreaterThanOrEqual(10);
  });
});

describe('§8-⑧ 底钮档位 · A 声明腿（字面文案槽）', () => {
  const { resolved, unresolved } = collectSlots();

  it('全大写文案常量全部可解析（防本腿随重命名静默失效）', () => {
    expect(unresolved, `未解析槽: ${unresolved.join(', ')}`).toEqual([]);
  });

  it('金面槽零纯退出词（⛔ 为凑深浅成对给退出钮上金面）', () => {
    for (const [file, , label] of resolved.filter((s) => s[1] === 'confirm')) {
      expect(EXIT_WORDS.test(label), `${file} 金面「${label}」`).toBe(false);
    }
  });

  it('浅面槽零「确定 / 确认」打头（肯定动作 ⛔ 留浅面）', () => {
    for (const [file, , label] of resolved.filter((s) => s[1] === 'cancel')) {
      expect(PRIMARY_WORDS.test(label), `${file} 浅面「${label}」`).toBe(false);
    }
  });

  it('解析覆盖在册（精简多余关闭钮后 ≥ 9 槽）', () => {
    expect(resolved.length, 'resolved 槽位数').toBeGreaterThanOrEqual(9);
  });
});

describe('§8-⑧ 底钮档位 · B 真帧腿（运行时写文案槽）', () => {
  const WITH_ROW = ['pause', 'signin', 'clear', 'sprint-settle', 'finish'];

  it.each(WITH_ROW)('%s：金面钮零退出词', (id) => {
    for (const text of inkTexts(id, WOOD_CONTROL_INK.confirmText)) {
      expect(EXIT_WORDS.test(text), `${id} 金面「${text}」`).toBe(false);
    }
  });

  it.each(WITH_ROW)('%s：浅面钮零「确定 / 确认」打头', (id) => {
    for (const text of inkTexts(id, WOOD_CONTROL_INK.cancelText)) {
      expect(PRIMARY_WORDS.test(text), `${id} 浅面「${text}」`).toBe(false);
    }
  });

  it('pause 底行档位（a7fef705 裁定：重玩本关改白色基调 ⇒ 底行双浅面，深浅成对豁免）', () => {
    // B 腿前提失效备案（本腿注释 ⚠ 预告的场景）：a7fef705 后 HUD 计时 / 道具数复用
    // `confirmText` 金墨 ⇒ pause 金墨计数不再等价底钮档位，改按**底钮文案**判档：
    // 底双钮（重玩本关 / 回主菜单）必须落在浅面墨上、且零金面墨。
    const gold = inkTexts('pause', WOOD_CONTROL_INK.confirmText);
    const light = inkTexts('pause', WOOD_CONTROL_INK.cancelText);
    for (const label of ['重玩本关', '回主菜单']) {
      expect(light, `pause 底钮「${label}」须浅面墨`).toContain(label);
      expect(gold, `pause 底钮「${label}」⛔ 金面墨`).not.toContain(label);
    }
  });
});

describe('§8-⑧ 底钮档位 · D 不可用态腿（`stamina-empty` 不在十一态 ⇒ 自采一帧）', () => {
  const dataFor = (heartAdsLeft: number): MetaViewData => ({
    stamina: 0, staminaMax: 5, coins: 0, overlay: 'stamina-empty', signinDay: 0, canClaim: false,
    bgmMuted: false, sfxMuted: false, reduceMotion: false, largeText: false, vibrate: true,
    debugInfo: false, debugGuides: false, beadStyle: 'facet-4', beadSize: 'full', skinId: 'tokens',
    levelCount: 0, currentLevelIndex: 0, maxUnlockedLevel: 1, starsByLevel: [],
    wallSlots: [], wallLevels: [], carouselLevel: undefined, heartAdsLeft,
  });
  /** 底钮字墨 = 档位实测（`wood-controls.ts` 单源：金面 `confirmText` / 浅面 `cancelText`）。 */
  const okBtnInk = (heartAdsLeft: number, label: string): string | undefined => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawStaminaEmptyPage(b, dataFor(heartAdsLeft), DEFAULT_PALETTE, metaLayout('stamina-empty'));
    return b.end().commands
      .filter((c) => c.kind === 'text')
      .find((c) => (c as { text: string }).text === label)?.fill;
  };

  it('有余量：「领 N 体力」= 金面（推进语义照旧）', () => {
    expect(okBtnInk(2, `▶ 领 ${HEART_AD_GAIN} 体力`), '可领态字墨').toBe(WOOD_CONTROL_INK.confirmText);
  });

  it('今日已领完：走灰度置灰字墨（⛔ 不得回金面，也不得吃高亮渐变组）', () => {
    expect(okBtnInk(0, '今日已领完'), '不可用态字墨').toBe(WOOD_CONTROL_INK.confirmDisabledText);
  });
});

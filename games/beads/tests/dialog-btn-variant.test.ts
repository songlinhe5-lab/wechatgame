/**
 * §8-⑧ 弹窗底钮档位机械门（`WXG-T-1222 后续` · 用户 2026-12-10 令）。
 *
 * 判据正本 = `docs/architecture/ui-architecture-beads.md §8-⑧`：底钮行的 `variant` **只表配色不表槽位**
 * ⇒ 金面（`confirm`）只给该弹窗内「按下即照此办理」那枚，退出 / 取消 / 关闭一律浅面（`cancel`）。
 * 本门只拦两类漂移：**金面挂纯退出动作** / **浅面挂确定·确认**；⛔ 声称能判语义本身
 * （「查看结果」算不算推进 = 人判，见 §8-⑧ 末注的天花板声明）。
 *
 * 两腿互补（`variant` 槽共 32 处，字面文案 12 处 + 运行时写文案 20 处）：
 * - **A 静态腿**：扫 `src/view/**` 钮槽字面量，`label` 取字面量或全大写常量（跨文件解析）
 *   ⇒ 覆盖 `gallery` / `rank` / `daily` / `signin` / `skins` 的固定文案槽。
 * - **B 真帧腿**：`ui-golden` 十一态命令流按**字墨**分档（`WOOD_CONTROL_INK.confirmText` =
 *   金面浅字 / `cancelText` = 浅面深字，`wood-controls.ts::drawWoodActionButton` 单源）
 *   ⇒ 覆盖 `pause` / `clear` / `finish` / `sprint-settle` 的运行时写文案槽。
 *
 * ⚠ 两腿都够不到的槽（`buyConfirm` / `giveUpConfirm` / `replay` / `skins` 确认行等动态文案）：
 * 文案随快照来，静态无从解析、又不在十一态内 ⇒ 只能靠 §8-⑧ 人判 + 金样对拍兜（不为此加第 12 态，YAGNI）。
 * ⚠ B 腿前提 = 那两档墨目前只被底钮文字使用（11 态实测零他处命中）；将来若别处复用同色墨，
 * 本腿会误报 ⇒ 届时改为按底钮 `rect` 框筛，而非按墨色。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DrawCommand } from '@wxgame/framework';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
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

describe('§8-⑧ 底钮档位 · A 静态腿（字面文案槽）', () => {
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

  it('解析覆盖在册（现 12 槽 ⇒ 掉到个位数说明扫描正则与写槽口径脱节）', () => {
    expect(resolved.length, 'resolved 槽位数').toBeGreaterThanOrEqual(12);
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

  it('pause 底行深浅成对（本批裁定锚：金面恰 1 枚 = 重玩本关）', () => {
    expect(inkTexts('pause', WOOD_CONTROL_INK.confirmText), 'pause 金面数').toHaveLength(1);
  });
});

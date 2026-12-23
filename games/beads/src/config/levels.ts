/**
 * Beads level config — charset mapping, the level table and the BOOT validator.
 *
 * ⚠️ AUTHORITY: content comes from `design/levels/levels-01-08.json` via the
 * generated `./levels-data.ts` (ADR-0004 row-string form). Nothing here may
 * re-declare times, spawn intervals or layouts — those are owned by the data,
 * which in turn is frozen by `design/gdd/systems-index.md §3`.
 *
 * The character ↔ colour-index mapping lives in `./bead-charset.ts` (§3.2 v1.55,
 * 判据 X1) and is only re-exported here.
 *
 * Validation errors use the levels-spec §8 format: `L{id} row{i} col{j}: ...`.
 */

import { BEAD_CHARSET, BEAD_COLOR_MAX, DECOY_COLORS_MAX, GRID_MAX_COLS, GRID_MAX_ROWS, GRID_MIN_COLS, GRID_MIN_ROWS } from './tuning/board-grid.js';
import { stageParamsFor, type StageParams } from './tuning/gameplay-scoring.js';
import { LEVEL_TIME_MIN } from './tuning/gameplay-timer.js';
import { LEVEL_TIME_MAX } from './tuning/gameplay.js';

import {
  BEAD_COLOR_CHARS,
  EMPTY_CHAR,
  LOCKED_CHAR,
  charOfColor,
  colorIndexOfChar,
  isBeadCharsetChar,
} from './bead-charset.js';
import { validateSwaps, validateMisplacedGrid } from '../game/misplaced-assembler.js';
import { LEVELS_DATA, type BeadsLevelRaw, PALETTES } from './data-facade.js';

export type { BeadsLevelRaw };

/**
 * 现池 3 色关的**文档锚点**（用户裁定「关卡色数下限 3→4」的配套）：这 4 关在抬下限前已入关
 * 且只用 3 色（`pattern` 仅含 `1`/`2`/`3`），按「不拒收现池已入关数据」保留其 3 色合法性。
 * 豁免判据采用任务单允许的形态「BOOT 只对新建关收紧」：凡**已带身份 token**（uid 非空 =
 * 现池 / 已通过 `levels:sync` 入关的数据，含测试夹具）一律按旧下限 3 兼容；仅**无身份的新建
 * 草案**（uid === ''，来自 `draftToLevel` / `importLevel`）收紧到新下限 4。防线闭合：Studio
 * 导入通道对新草案自报用色已卡 <4 拒收（`server.mjs::importBlockers`），故不会产生新的 3 色关。
 * ⚠️ 本常量是**核对锚点，不直接参与判据**（判据看 uid 是否为空）；列此供 QA / 真源核对现池哪
 * 4 关是 3 色。豁免形态最终以文策渊在 `systems-index §3.2` 的定义为准，对齐后再收口。
 */
export const LEGACY_THREE_COLOR_UIDS: ReadonlySet<string> = Object.freeze(
  new Set(['L00001', 'L00003', 'L00006', 'L00008']),
);
/** 关卡 `pattern` 实际用色数下限：新建草案 4；已入关数据（uid 非空）兼容旧下限 3。 */
export const LEVEL_COLOR_MIN = 4;

// 字符集映射的唯一真源在 `./bead-charset.ts`（§3.2 v1.55 / 判据 X1：全仓一份解码
// 表，`entities/grid.ts` 与 `game/misplaced-assembler.ts` 同源 import）。
// 本模块继续 re-export，既有调用方（含 tests）API 不变。
export { BEAD_COLOR_CHARS, EMPTY_CHAR, LOCKED_CHAR, charOfColor, colorIndexOfChar, isBeadCharsetChar };

/** Decoy colour characters → palette indices (invalid chars are dropped by the validator first). */
export function decoyColorIndices(level: BeadsLevelRaw): number[] {
  const out: number[] = [];
  for (const ch of level.decoys) {
    const idx = colorIndexOfChar(ch);
    if (typeof idx === 'number') out.push(idx);
  }
  return out;
}

/**
 * The distinct pattern colour indices of a level (ascending).
 *
 * Must convert the Set with `Array.from`; spread syntax is not allowed here: the
 * Cocos ES5 build lowers a spread of a non-array iterable into a concat form that
 * does not expand it, so this returned exactly one colour on device,
 * `validateBeadsLevel` rejected all 8 levels and BOOT never finished
 * (G10 / ADR-0012; guarded by tools/scripts/check-es5-spread.mjs).
 * Note: comments ship inside the bundle, so this one deliberately avoids the
 * literal source forms — they would pollute artifact grep forensics.
 */
export function patternColors(pattern: readonly string[]): number[] {
  const seen = new Set<number>();
  for (const row of pattern) {
    for (const ch of row) {
      const idx = colorIndexOfChar(ch);
      if (typeof idx === 'number') seen.add(idx);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

/** Distinct pattern colours of a single level record. */
export function levelColors(level: BeadsLevelRaw): number[] {
  return patternColors(level.pattern);
}

/**
 * BOOT-level static validation (architecture-beads §6 checklist).
 * Structural rules only — playability/difficulty belongs to the QA script.
 * @returns an array of human-readable errors; empty means valid.
 */
export function validateBeadsLevel(level: BeadsLevelRaw): string[] {
  const errors: string[] = [];
  const tag = `L${level.id}`;

  if (!Array.isArray(level.pattern) || level.pattern.length === 0) {
    errors.push(`${tag}: pattern must be a non-empty array of row strings`);
    return errors;
  }

  const rows = level.pattern.length;
  const cols = level.pattern[0]!.length;

  // Dimensions vs declared metadata (rows is a redundant self-check field).
  if (level.cols !== cols) {
    errors.push(`${tag}: declared cols ${level.cols} ≠ pattern width ${cols}`);
  }
  if (level.rows !== rows) {
    errors.push(`${tag}: declared rows ${level.rows} ≠ pattern height ${rows}`);
  }
  if (cols < GRID_MIN_COLS || cols > GRID_MAX_COLS) {
    errors.push(`${tag}: cols ${cols} outside [${GRID_MIN_COLS}, ${GRID_MAX_COLS}]`);
  }
  if (rows < GRID_MIN_ROWS || rows > GRID_MAX_ROWS) {
    errors.push(`${tag}: rows ${rows} outside [${GRID_MIN_ROWS}, ${GRID_MAX_ROWS}]`);
  }

  // Charset + row width (levels-spec §7.1: anything outside BEAD_CHARSET is an error).
  // ⚠️ 不得在此类字符域判定里展开非数组可迭代对象：见下方 patternColors 的 ADR-0012 事故注。
  let fillable = 0;
  for (let i = 0; i < rows; i++) {
    const row = level.pattern[i]!;
    if (row.length !== cols) {
      errors.push(`${tag} row${i}: width ${row.length} ≠ cols ${cols}`);
    }
    for (let j = 0; j < row.length; j++) {
      const ch = row[j]!;
      if (!isBeadCharsetChar(ch)) {
        errors.push(`${tag} row${i} col${j}: illegal char "${ch}" (charset ${BEAD_CHARSET})`);
        continue;
      }
      const idx = colorIndexOfChar(ch);
      if (typeof idx === 'number' && idx > BEAD_COLOR_MAX) {
        errors.push(
          `${tag} row${i} col${j}: palette index ${idx} > BEAD_COLOR_MAX(${BEAD_COLOR_MAX})`,
        );
      }
      if (idx !== null) fillable++; // both empty slots and colored cells are fillable
    }
  }

  // ≥1 fillable cell (core-loop §6: all-locked/pre-filled levels are rejected).
  if (fillable === 0) {
    errors.push(`${tag}: needs at least one fillable cell`);
  }

  // Colour count ∈ [minColors, BEAD_COLOR_MAX]（levels-spec §2 / §3.2 本批裁定下限 3→4）。
  // 「BOOT 只对新建关收紧」：uid 非空（已入关数据）兼容旧下限 3；uid === '' 的新建草案走 4。
  const colors = patternColors(level.pattern);
  const minColors = level.uid ? 3 : LEVEL_COLOR_MIN;
  if (colors.length < minColors) {
    errors.push(`${tag}: pattern colour count ${colors.length} < ${minColors}`);
  }
  if (colors.length > BEAD_COLOR_MAX) {
    errors.push(`${tag}: pattern colour count ${colors.length} > BEAD_COLOR_MAX(${BEAD_COLOR_MAX})`);
  }

  // v1.40 品牌色板引用（可选，成对字段）：slug 必须在注册表内、色号逐项可解析、
  // 长度 ≥ pattern 最大色索引且 ≤ BEAD_COLOR_MAX。直接引 palettes-data（同层），
  // 不走 view/palette（避免 config → view 反向依赖）。
  const hasSlug = typeof level.palette === 'string';
  const hasCodes = Array.isArray(level.paletteCodes);
  const maxIdx = colors.length ? colors[colors.length - 1]! : 0;
  /**
   * demo 回落色板长度（`LEVELS_DATA.palette` 顶层十色）——**不硬编 10**：
   * 它才是 `view/palette.ts` 回落链的真实边界，将来 demo 色板改动时本校验跟随。
   */
  const demoColorCount = Array.isArray(LEVELS_DATA.palette) ? LEVELS_DATA.palette.length : 0;

  // ── B1（§3.2 v1.55 连带护栏，正本 §2.6-ⓐ / §5-B1）─────────────────────────
  // `BEAD_COLOR_MAX` 从 10 抬到 35 后，旧上限「顺带」挡住的那个组合失去了守卫：
  // 一关的 pattern 出现 **索引 > demo 色板** 的色，却**整对 `palette`/`paletteCodes`
  // 字段缺席** ⇒ 渲染层回落 demo 十色并把越界索引**静默画成炭黑**（`view/palette.ts`
  // `resolveInkHexes` / `beadColorOf`）。「不限制」不得等于「不限制到全黑」。
  // 携了成对字段的关走下方原有校验（其中 `codes.length < maxIdx` 已覆盖长度）。
  if (!hasSlug && !hasCodes && maxIdx > demoColorCount) {
    errors.push(
      `${tag}: pattern 最大色索引 ${maxIdx} > demo 色板 ${demoColorCount} 色 ⇒ 必携 palette + paletteCodes（否则回落 demo 十色、越界索引静默兑炭黑）`,
    );
  }

  if (hasSlug || hasCodes) {
    if (!hasSlug || !hasCodes) {
      errors.push(`${tag}: palette 与 paletteCodes 必须成对出现`);
    } else {
      const entry = PALETTES[level.palette!];
      if (!entry) {
        errors.push(`${tag}: 未知色板 slug "${level.palette}"（注册表无此品牌，检查 art/<slug>.json 与 palettes:sync）`);
      } else {
        const codes = level.paletteCodes!;
        if (codes.length > BEAD_COLOR_MAX) {
          errors.push(`${tag}: paletteCodes ${codes.length} > BEAD_COLOR_MAX(${BEAD_COLOR_MAX})`);
        }
        if (codes.length < maxIdx) {
          errors.push(`${tag}: paletteCodes ${codes.length} < pattern 最大色索引 ${maxIdx}`);
        }
        for (const code of codes) {
          if (typeof code !== 'string' || entry.codes.indexOf(code) < 0) {
            errors.push(`${tag}: 色号 "${String(code)}" 不在色板 ${level.palette} 内`);
          }
        }
      }
    }
  }

  // time ∈ [LEVEL_TIME_MIN, LEVEL_TIME_MAX]（§3.5 v1.23 下沿随 `clamp(k × 45s, 120, 420)`
  // 由 180 放宽到 120；k ≤ 2 的关按定价就是 120 s，旧下沿会把它们全部拒收。
  // 上沿现为 **2500**（§3.5 v1.47 开发期验证档，旧值 420；上线前按 playtest 回调）——
  // 本校验与规模闸共用同一常量，改档零接线。）
  //
  // `Number.isFinite` (not `typeof === 'number'`): NaN **is** a number, and every
  // comparison against it is false, so a NaN would slip through both bounds. The
  // consequence is not cosmetic — a NaN countdown never reaches zero, so the only
  // documented failure condition (timer-gameover §3.5) could never fire.
  if (!Number.isFinite(level.time) || level.time < LEVEL_TIME_MIN || level.time > LEVEL_TIME_MAX) {
    errors.push(`${tag}: time ${level.time} outside [${LEVEL_TIME_MIN}, ${LEVEL_TIME_MAX}]`);
  }

  // ── 错位构造：`misplaced` 全错位初盘（v1.3）优先，否则 `swaps`（levels-spec
  // v1.2 §2.1 + systems-index v1.23 §3.13）。两者互斥：misplaced 存在即忽略 swaps
  // （数据侧 swaps 置空数组占位，不再套 MISPLACED_PAIRS 区间）。
  if (level.misplaced !== undefined && level.misplaced !== null) {
    for (const error of validateMisplacedGrid(tag, level.pattern, level.misplaced)) {
      errors.push(error);
    }
  } else {
    for (const error of validateSwaps(tag, level.pattern, level.swaps, level.cycleProfile)) {
      errors.push(error);
    }
  }

  // Decoys: ≤ DECOY_COLORS_MAX, valid chars, and disjoint from pattern colours.
  if (level.decoys.length > DECOY_COLORS_MAX) {
    errors.push(`${tag}: decoys ${level.decoys.length} > DECOY_COLORS_MAX(${DECOY_COLORS_MAX})`);
  }
  const patternSet = new Set(colors);
  for (const ch of level.decoys) {
    const idx = colorIndexOfChar(ch);
    if (idx === undefined) {
      errors.push(`${tag}: decoy "${ch}" is not in charset ${BEAD_CHARSET}`);
    } else if (typeof idx === 'number' && patternSet.has(idx)) {
      errors.push(`${tag}: decoy "${ch}" overlaps pattern colour ${idx}`);
    }
  }

  // ── EP12-S9 皮肤引用（可选字段，仅在线导入通道携带）：
  // 只做**结构**校验（类型错 = 载荷损坏 ⇒ 拒收）；**未注册 id 不在此拒收**——
  // 皮肤不是玩法载荷，谎报值由 `importLevel` 以本地注册表复验（回落默认 + 告警，
  // K-064「谎报值不采信」），关卡本体照常可玩（`levels-spec §2` 口径零破坏）。
  if (level.skin !== undefined && typeof level.skin !== 'string') {
    errors.push(`${tag}: skin must be a string (skin id reference) when present`);
  }

  return errors;
}

/** Stable framework-facing level id, e.g. `l1` (breakout 判例). */
export function levelIdOf(level: BeadsLevelRaw): string {
  return `l${level.id}`;
}

/** The shipped level table, straight from the design data. */
export const LEVELS: readonly BeadsLevelRaw[] = Object.freeze(LEVELS_DATA.levels);

/** Look up a shipped level by index (0-based). */
export function levelAt(index: number): BeadsLevelRaw | undefined {
  return LEVELS[index];
}

/**
 * 关表的**稳定身份轴**（ADR-0034 **DEC-2 / DEC-3**；判据 = `design/gdd/save-progress.md`
 * v1.3 §2.6.2 **I2** 与 **§8-22**）：第 i 项 = 第 i 关的存档记账 token（生成期由
 * `tools/scripts/sync-levels-data.mjs` 从 `manifest.entries[].uid` 派生并注入为记录**首键**；
 * plate 第 c 格 = `L000NN#c`）。星账的 uid↔index 双向换算**只**吃这条轴。
 *
 * ⚠ 不得改用数值 `id` 反推身份：`id` = 装配下标 + 1（展示 / 几何轴，插删调序会变），
 * 而存档记账轴是内容身份；「按存档数组长度反推关身份」正是 `§8-22-④` 静态臂拒收的形状。
 *
 * 无身份的记录（= dev 调试导入的**未过生成器**外部关，见 `BeadsGame.importLevel`）⇒ 该槽取
 * `''`，双向换算均跳过 ⇒ **不入档**（⛔ 不为本批外的来源发明 token 格式、也不污染他人记录）。
 * 本函数只在 BOOT 与关表重装配处各跑一次（`control-manifest §2` 例外），⛔ 不进热路径。
 */
export function levelIdentityKeys(levels: readonly BeadsLevelRaw[]): string[] {
  const out = new Array<string>(levels.length);
  for (let i = 0; i < levels.length; i += 1) {
    const uid = levels[i]?.uid;
    out[i] = typeof uid === 'string' ? uid : '';
  }
  return out;
}

// ───────────────────────────────────────────────────── sprint stage patterns

/**
 * The sprint pattern pool: the 8 shipped patterns cycled (levels-spec §9 /
 * score-combo §2.3 — no separate library, originals only).
 */
export const STAGE_PATTERN_POOL: readonly string[][] = Object.freeze(
  LEVELS.map((l) => [...l.pattern]),
);

/**
 * Build the pattern for sprint stage `n` (0-based).
 *
 * Mechanism (score-combo §2.3 + levels-spec §9): the pattern *shape* cycles
 * through the 8-pool (`pool[n % 8]`); the C6 colour budget is enforced by a
 * deterministic remap — when the pool pattern uses MORE distinct colours than
 * `stageParamsFor(n).colors`, the surplus colours merge onto the last mapped
 * index; fewer colours are kept as-is (never inventing colours).
 *
 * Documented deviation: C6's `cells` target is reported in `sprint:stage
 * nextParams` (as registered in systems-index §4), but the stage board itself
 * keeps the pool pattern's own shape — the pool is shape-frozen by design, so
 * per-stage cell counts follow the pool, not the formula. Flagged to the
 * design owner via the team lead; §3.10 remains untouched.
 */
export function buildStagePattern(stageIndex: number): { pattern: string[]; colors: number } {
  const n = Number.isFinite(stageIndex) && stageIndex > 0 ? Math.floor(stageIndex) : 0;
  const base = STAGE_PATTERN_POOL[n % STAGE_PATTERN_POOL.length]!;
  const params: StageParams = stageParamsFor(n);
  const colors = patternColors(base);
  const budget = Math.min(params.colors, colors.length);

  // Deterministic remap, only when the pool pattern EXCEEDS the C6 colour
  // budget: sorted distinct colours → 1..budget (surplus merges onto budget).
  // A pattern within budget keeps its own indices — never distort the art.
  const map = new Map<number, number>();
  if (colors.length > budget) {
    colors.forEach((c, i) => {
      map.set(c, Math.min(i + 1, budget));
    });
  }

  const pattern = base.map((row) =>
    // `row` is a **string**, so a spread would collapse the same way (ADR-0012).
    // Contrast with STAGE_PATTERN_POOL above, where the spread operand really is
    // an array and is therefore correct as-is.
    Array.from(row)
      .map((ch) => {
        const idx = colorIndexOfChar(ch);
        return typeof idx === 'number' ? charOfColor(map.get(idx) ?? idx) : ch;
      })
      .join(''),
  );
  return { pattern, colors: patternColors(pattern).length };
}

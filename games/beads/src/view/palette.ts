/**
 * Beads colour palette.
 *
 * UI token（背景/面板/槽位等）与珠色墨水推导的唯一真源。v1.40 起**珠色不再有
 * 全局 10 色常量**：渲染色板 = 关卡数据（`BeadsLevelRaw.paletteHex`，品牌真值，
 * 由 beads-studio 入关写入）⇒ 回落 demo 默认色板（`LEVELS_DATA.palette`，值 = 原
 * art-bible §3.2 十色）。玩法与视图模型只引用索引，hex 仅在本文件与渲染层解析。
 */

import { LEVELS_DATA, type BeadsLevelRaw, PALETTES, type BeadsPaletteEntry } from '../config/data-facade.js';
import { colorIndexOfChar } from '../config/bead-charset.js';

/** 越界 colorIdx 的中性深色兜底（原炭黑珠色，行为与 v1.39 全局表末位一致）。 */
const BEAD_FALLBACK_HEX = '#33333D';

// ───────────────────────── 静默兜底告警（§3.2 v1.55 护栏 B2）─────────────────
//
// 三处兜底此前**全部静默**：无品牌引用 ⇒ 回落 demo 十色、未知色号 ⇒ 兑
// `BEAD_FALLBACK_HEX`、colorIdx 越界 ⇒ 同样兜底。`BEAD_COLOR_MAX = 10` 时第一道
// 顺带遮掉了「索引 >10 且无 `paletteCodes`」的组合；抬到 35 后这个组合不再被任何
// 一层拒收 ⇒ 一关可以完整地跑起来、只是盘面一片炭黑（正本 §2.6-ⓐ）。
// 现由 `levels.ts` B1 在 BOOT 拒收，本处是**第二层**（dev 预览 / 绕过校验器直设关卡
// 时不静默）。三个布尔门先行 ⇒ 命中路径上零分配，不破热路径纪律。
let warnedDemoFallback = false;
let warnedUnknownCode = false;
let warnedIndexOutOfRange = false;

/** **测试专用**：复位一次性告警门（生产不调；仓内同类判例 = `beads-game.ts` 的测试期复位）。 */
export function resetPaletteFallbackWarnings(): void {
  warnedDemoFallback = false;
  warnedUnknownCode = false;
  warnedIndexOutOfRange = false;
}

/** pattern 里的最大色索引（无分配，不建 Set）；非数组 / 空盘 ⇒ 0。 */
function maxPatternColorIndex(pattern: readonly string[] | undefined): number {
  if (!Array.isArray(pattern)) return 0;
  let max = 0;
  for (let r = 0; r < pattern.length; r++) {
    const row = pattern[r];
    if (typeof row !== 'string') continue;
    for (let c = 0; c < row.length; c++) {
      const idx = colorIndexOfChar(row[c]);
      if (typeof idx === 'number' && idx > max) max = idx;
    }
  }
  return max;
}

/** 全部受支持色板（品牌色板）的注册表：slug → { codes, palette, source, note }。
 *  数据同源 `games/beads/design/art/specs/*.json`，与 beads-studio / beads-gen 一致（v1.39）。
 *  v1.40 起 game-10 不再是注册表成员（珠色真源已迁关卡数据）。 */
export { PALETTES };
/** 按 slug 取色板（如 'artkal-s'）；未知 slug → null。
 *  codes[k] 与 palette[k] 同序：品牌色号 ↔ hex。 */
export function getBeadPalette(slug: string): BeadsPaletteEntry | null {
  return PALETTES[slug] ?? null;
}

// ───────────────────────────────── 品牌物理元数据（「候选色系宏」· ADR-0021）──

/**
 * slug → { name, family, mm, dip, colors }：品牌豆径 mm 与每颗标准像素 dip 的**只读派生表**
 *（真源 = `games/beads/design/art/specs/<slug>.json` 的 `beadMm`，dip 由 `tools/scripts/sync-palettes.mjs`
 *  的唯一 `dip(mm)` 在生成期算出；漂移门 `palettes:check`）。
 *
 * ⚠ **不参与渲染几何**：本表是品牌物理口径（照片算珠数 / 成品尺寸 / 未来选档），
 *   游戏内盘面尺寸仍由 §3.3 冻结常量（v1.57 后：**`BEAD_PITCH=32` 冻结 / `GAP=2` /
 *   `BEAD_CELL` 派生 = 30**；旧 50/52 基已推翻）决定，
 *   **不得由 dip 推导**（IMPACT-0020a §7.1 K-A：源图域与渲染域数值相同与否皆不互推；
 *   ⚠ v1.57 后两域在 **5mm 参照档同值 = 32**，但**同值 ≠ 可互推**：dip 仍只在生成期存在，
 *   其它品牌档（2.6mm→16 / 10mm→64）不随渲染基尺搬家，本句约束照旧成立）。
 *   beads-studio 前端读同批生成的 `apps/beads-studio/public/brands.json` —— 两处同一真源。
 */
export { BRANDS, getBeadBrand } from '../config/data-facade.js';
export type { BeadBrand } from '../config/data-facade.js';

// ───────────────────────────────────────────── bead inks（v1.40 关卡色板）──

/**
 * 渲染珠色墨水组：hex 表 + 预烘焙四端点表（§1.9.5）+ 逐色「齐备宣告墨」表
 * （[WXG-T-1211 二十一批] `cueInks`，烘焙期派生，热路径只按下标查表）。
 * 由 {@link beadInksFor} 按关卡解析并缓存，热路径只查表不 mix、零分配。
 */
export interface BeadInks {
  readonly hexes: readonly string[];
  readonly endpoints: readonly BeadEndpoints[];
  /** 逐色「齐备宣告墨」：`relativeLuminance(hex) >= CUE_INK_LIGHT_THRESHOLD ? endpoints[i].shadeMid : TRAY_DOT_INK`。 */
  readonly cueInks: readonly string[];
}

/**
 * [WXG-T-1211 二十一批 · 治 R1/R2「浅珠 lit≈base 零对比」] 浅/中色珠判定阈值（WCAG 相对亮度）：
 * ≥ 此值 ⇒ 宣告墨走既有暗墨 {@link BeadEndpoints.shadeMid}；否则走既有暖白 {@link TRAY_DOT_INK}（声明位见文末）。
 * [2026-12-08 中断点裁决 ① 重锁：~~0.45~~ → **0.27**] `TRAY_DOT_INK`（Y≈0.930）对珠色 3:1 的
 * 解析上界为 Y ≤ 0.2767，取 0.27 留安全余量 ⇒ 品牌色板去重 1,710 枚全过 Cr≥3:1（最差 3.06）
 * 且 ΔL*≥12（最差 12.04），0 失败（0.45 档实测 381 色破对比门、159 色破 ΔL* 门）。⛔ 零新色相。
 */
export const CUE_INK_LIGHT_THRESHOLD = 0.27;

/**
 * 逐色烘焙「齐备宣告墨」（构造期调用，与 {@link bakeEndpoints} 同批；热路径只查表零分配）。
 * 两枚墨都是既有 token：`shadeMid = mix(base,#000,0.68)`（受光族暗端）、`TRAY_DOT_INK` 暖白。
 */
function bakeCueInks(hexes: readonly string[], endpoints: readonly BeadEndpoints[]): readonly string[] {
  const out: string[] = [];
  for (let i = 0; i < hexes.length; i++) {
    out.push(relativeLuminance(hexes[i]) >= CUE_INK_LIGHT_THRESHOLD ? endpoints[i].shadeMid : TRAY_DOT_INK);
  }
  return Object.freeze(out);
}

function bakeEndpoints(hexes: readonly string[]): BeadEndpoints[] {
  const out: BeadEndpoints[] = [];
  for (let i = 0; i < hexes.length; i++) {
    const base = hexes[i];
    out.push({
      base,
      edge: mix(base, -SOCKET_EDGE_DARK_MIX),
      pit: mix(base, -(SOCKET_EDGE_DARK_MIX + SOCKET_PIT_DARKEN)),
      lit: mix(base, SOCKET_LIT_MIX),
      hole: mix(base, -BEAD_HOLE_STROKE_MIX),
      shadeOuter: mix(base, -SOCKET_SHADE_OUTER_MIX),
      shadeMid: mix(base, -SOCKET_SHADE_MID_MIX),
    });
  }
  return out;
}

const inksCache = new WeakMap<object, BeadInks>();

/**
 * 关卡 → 珠色墨水组。色板解析见 {@link resolveInkHexes}（品牌 slug + 色号 →
 * 注册表查 hex；无引用 ⇒ demo 默认十色）。WeakMap 按**关卡对象引用**缓存：
 * `LEVELS_DATA.levels` 成员是稳定引用，关卡加载后首帧烘焙一次，后续每帧零分配
 * （§1.9.5 热路径纪律）。
 */
export function beadInksFor(level: BeadsLevelRaw): BeadInks {
  const hit = inksCache.get(level);
  if (hit) return hit;
  const hexes = resolveInkHexes(level);
  const endpoints = bakeEndpoints(hexes);
  const inks: BeadInks = { hexes, endpoints, cueInks: bakeCueInks(hexes, endpoints) };
  inksCache.set(level, inks);
  return inks;
}

/**
 * `[WXG-T-281]` 未通关 Boss 图置灰墨集（用户裁定：「走马灯中间只展示 Boss 图，未通关置灰」）：
 * 逐色 {@link relativeLuminance} 压进中灰带 64..176 ⇒ 明序保留（图仍可辨成品）但零饱和
 * =「未点亮」。WeakMap 缓存同 {@link beadInksFor} ⇒ 热路径零分配。
 */
const grayInksCache = new WeakMap<object, BeadInks>();

export function beadGrayInksFor(level: BeadsLevelRaw): BeadInks {
  const hit = grayInksCache.get(level);
  if (hit) return hit;
  const hexes = Object.freeze(beadInksFor(level).hexes.map((h) => toGrayHex(h)));
  const endpoints = bakeEndpoints(hexes);
  const inks: BeadInks = { hexes, endpoints, cueInks: bakeCueInks(hexes, endpoints) };
  grayInksCache.set(level, inks);
  return inks;
}

/**
 * 未开启（locked）Boss 图墨集：同 {@link beadGrayInksFor} 再淡一档（灰带 156..220），
 * 拉开与「推关中」的远观差（用户 2026-10-16 裁：两态旧时只差右上 64² 徽标）。
 */
const fadedInksCache = new WeakMap<object, BeadInks>();

export function beadFadedInksFor(level: BeadsLevelRaw): BeadInks {
  const hit = fadedInksCache.get(level);
  if (hit) return hit;
  const hexes = Object.freeze(beadInksFor(level).hexes.map((h) => toGrayHex(h, 156, 64)));
  const endpoints = bakeEndpoints(hexes);
  const inks: BeadInks = { hexes, endpoints, cueInks: bakeCueInks(hexes, endpoints) };
  fadedInksCache.set(level, inks);
  return inks;
}

/**
 * `[2026-11-20 · WXG-T-1006]` 主菜单「未达进度」墨集：**保留每颗珠自己的基础色相**，
 * 向本珠中灰档（{@link toGrayHex} 缺省 64..176）混合 {@link DIM_GRAY_MIX} ⇒ 未点亮区
 * 仍能读出各珠基色，只是整体压灰；⛔ 不统一漂白（`beadFadedInksFor` 的 156..220 档会把
 * 粉蜡色板压成同一种近白灰，用户 2026-11-20：「每个珠面都有自己的基础颜色」）。
 * WeakMap 缓存，热路径零 mix。
 */
const dimInksCache = new WeakMap<object, BeadInks>();
const DIM_GRAY_MIX = 0.62;

export function beadDimInksFor(level: BeadsLevelRaw): BeadInks {
  const hit = dimInksCache.get(level);
  if (hit) return hit;
  const base = beadInksFor(level);
  const hexes = Object.freeze(base.hexes.map((h) => mixTowardHex(h, toGrayHex(h), DIM_GRAY_MIX)));
  const endpoints = bakeEndpoints(hexes);
  const inks: BeadInks = { hexes, endpoints, cueInks: bakeCueInks(hexes, endpoints) };
  dimInksCache.set(level, inks);
  return inks;
}

/** 两色线性混合（`t` = 0 → `a`，1 → `b`）；派生墨集专用，热路径不调用。 */
function mixTowardHex(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const blend = (x: number, y: number): number => Math.round(x + (y - x) * t);
  return toHex(blend(ca.r, cb.r), blend(ca.g, cb.g), blend(ca.b, cb.b));
}

/** 单色置灰：亮度（0..1）→ 灰带 lo..lo+span（缺省中灰 64..176；⛔ 不直取原亮度：粉蜡色亮度高 ⇒ 灰到不可辨）。 */
function toGrayHex(hex: string, lo = 64, span = 112): string {
  const l = relativeLuminance(hex);
  const g = Math.round(lo + Math.min(1, Math.max(0, l)) * span);
  const s = g.toString(16).padStart(2, '0');
  return `#${s}${s}${s}`;
}

/** 防御兑底（`LEVELS_DATA.palette` 缺失时；BOOT 校验会先行拦截，正常不可达）。 */
const BEAD_FALLBACK_LIST: readonly string[] = Object.freeze([BEAD_FALLBACK_HEX]);

/**
 * 关卡色板解析（v1.40，品牌引用制）：`palette`（slug）+ `paletteCodes`（色号，紧凑序）
 * → 从注册表 {@link PALETTES} 查 hex。hex 数据只住品牌生成物，关卡不携带。
 * 未知 slug / 未收录色号 → 炭黑兑底（防御，**不静默**：一次性告警见文件头 B2 段）。
 * 仅关卡加载时调用一次（WeakMap 缓存），非热路径。
 */
function resolveInkHexes(level: BeadsLevelRaw): readonly string[] {
  const slug = level.palette;
  const codes = level.paletteCodes;
  const entry = slug !== undefined ? PALETTES[slug] : undefined;
  if (!entry || !codes || codes.length === 0) {
    // 回落 demo 十色本身是合法路径（现 8 关全部如此），只在**真的会越界**时告警，
    // 否则每次 demo 关加载都刷一条噪声。
    const demoLen = DEMO_BEAD_INKS.hexes.length;
    const need = maxPatternColorIndex(level.pattern);
    if (!warnedDemoFallback && need > demoLen) {
      warnedDemoFallback = true;
      console.warn(
        `[beads] L${level.id} 未携 palette/paletteCodes ⇒ 回落 demo 色板（${demoLen} 色），但 pattern 最大色索引 = ${need} —— 越界格将渲染为炭黑 ${BEAD_FALLBACK_HEX}（§3.2 v1.55 / B1 应已在 BOOT 拒收本关）`,
      );
    }
    return DEMO_BEAD_INKS.hexes;
  }
  const out: string[] = [];
  for (let i = 0; i < codes.length; i++) {
    const k = entry.codes.indexOf(codes[i]!);
    if (k >= 0) {
      out.push(entry.palette[k]!);
    } else {
      if (!warnedUnknownCode) {
        warnedUnknownCode = true;
        console.warn(
          `[beads] L${level.id} 色号 "${String(codes[i])}" 不在色板 ${String(slug)} 内 ⇒ 炭黑兜底（检查 art/<slug>.json 与 palettes:sync）`,
        );
      }
      out.push(BEAD_FALLBACK_HEX);
    }
  }
  return out;
}

/**
 * HEX for a 1-based palette index within `inks`（越上界 → 炭黑兜底，**一次性告警**）。
 * ⚠ `colorIdx <= 0`（无珠色 / void / locked）**不告警**：它是渲染层的常规入参（bead-render
 * 对不可填格也会走到本函数），行为与 v1.54 一致（返 {@link BEAD_FALLBACK_HEX}）；只在
 * **真越上界**（B2 目标缺口）时报，否则每条正常帧都刷噪声。
 */
export function beadColorOf(inks: BeadInks, colorIdx: number): string {
  const hex = inks.hexes[colorIdx - 1];
  if (hex === undefined) {
    warnIndexOutOfRange('beadColorOf', colorIdx, inks.hexes.length);
    return BEAD_FALLBACK_HEX;
  }
  return hex;
}

/** 端点 for a 1-based palette index within `inks`（越上界 → 炭黑兜底，共用上方一次性告警门）。 */
export function endpointOf(inks: BeadInks, colorIdx: number): BeadEndpoints {
  const ep = inks.endpoints[colorIdx - 1];
  if (ep === undefined) {
    warnIndexOutOfRange('endpointOf', colorIdx, inks.endpoints.length);
    return FALLBACK_ENDPOINTS;
  }
  return ep;
}

/** 宣告墨 for a 1-based palette index within `inks`（越上界 → 暖白兜底，共用上方一次性告警门）。 */
export function cueInkOf(inks: BeadInks, colorIdx: number): string {
  const ink = inks.cueInks[colorIdx - 1];
  if (ink === undefined) {
    warnIndexOutOfRange('cueInkOf', colorIdx, inks.cueInks.length);
    return FALLBACK_CUE_INK;
  }
  return ink;
}

/** B2 告警门：只在 `colorIdx > 色板长度` 时报一次（文本包含调用方名以便定位）。 */
function warnIndexOutOfRange(fn: string, colorIdx: number, len: number): void {
  if (colorIdx <= len || warnedIndexOutOfRange) return;
  warnedIndexOutOfRange = true;
  console.warn(
    `[beads] ${fn}: colorIdx ${colorIdx} 越出关卡色板（${len} 色）⇒ 炭黑 ${BEAD_FALLBACK_HEX} 兜底；本条仅告警一次`,
  );
}

export interface BeadsPalette {
  /** Page background. */
  readonly background: string;
  /** Tray panel fill (panel_surface). */
  readonly panel: string;
  /** Panel stroke (panel_border, 1px)。 */
  readonly panelBorder: string;
  /** Empty-slot inner fill + border. */
  readonly slot: string;
  readonly slotBorder: string;
  /**
   * 托盘槽底（slot_fill 的**托盘专用档**，WXG-T-261 · 2026-10-06 用户裁「托盘槽底更深一些」；
   * 同日二批续裁「#BCC2CB 仍太浅 ⇒ 深灰/浅黑」⇒ 定稿 `#4A5060`）。
   * ⛔ **不改 `slot`**：`slot`/`slotBorder` 还被 `meta-view` 与 `view-model` 的**按钮/面板底**大量复用
   * 且带文字 ⇒ 改它会连带把 UI 控件刷深（超出本裁定面）。盘面空格仍用 `slot`。
   * 消费点 = `bead-render.ts::drawEmptySocket` 的 `options.trayZone` 分支（兼作中性受光/坑底 ramp 的锚）。
   */
  readonly traySlot: string;
  /** Expansion-row dashed-slot stroke (slot_dashed)。 */
  readonly slotDashed: string;
  /** Locked-cell hatch colour (art-bible §3.4: #B9B4CC). */
  readonly locked: string;
  readonly text: string;
  readonly textDim: string;
  /** 中性强调 accent_primary（§3.5：主按钮底/结算角标/连击字；v1.3 F6 取代已删除的 textAccent）。 */
  readonly accentPrimary: string;
  /** 设置齿轮紫（§3.1 accent_purple，小面积图标专用，F7②）。 */
  readonly accentPurple: string;
  /** 成功绿（§3.1 success；⚠ 与珠色4 同值待冻结变更，§3.5 登记不改项）。 */
  readonly success: string;
  /** Timer danger colour (§3.5 urgent channel). */
  readonly danger: string;
  /** `hint` / 引导外描边蓝（art-bible §3.4 `accent_blue` #3D7BF5，非珠色）。 */
  readonly hintBlue: string;
  /** Ad-badge placeholder (ADR-0006: badge only, no wx API). */
  readonly adBadge: string;
  /** Banner backdrop plate. */
  readonly bannerBackdrop: string;
  readonly bannerText: string;
  // ───────── [EP12-S2 · 2026-10-07 用户裁 P-3=24 同批] 容器/控件语言 token ────────
  // 真源 = `games/beads/design/art/proposals/ui-style-redesign/tokens.md` §1（定稿）；材质语义 =
  // 「木 = 可交互，纸 = 承载信息，胶囊/描边 = 状态」（art-bible-proposal §4）。
  // ⛔ 不动项边界：本族只服务 UI 容器/控件，**珠面/格面/托盘槽零消费**（art-bible §7）。
  /** 投影/内阴影 α 叠层墨（tokens.md `shadow_ink` 暖可可；原恒定冷墨 `#1E2033` 的
   *  **UI 消费面**暖化——珠面 L0b / 抬起影共用 `BEAD_SHADOW_HEX` 属不动项，不随迁）。 */
  readonly shadowInk: string;
  /** 木面（tokens.md `wood_face` ≡ accent_primary 同值不同名，T3/T4 主钮底）。 */
  readonly woodFace: string;
  /** 木面按下态（tokens.md `wood_face_pressed`，矩阵「按下」列）。 */
  readonly woodFacePressed: string;
  /** 木面禁用态（tokens.md `wood_face_disabled`，可点性消失双通道之一）。 */
  readonly woodFaceDisabled: string;
  /** 木底缘 2px 暗线（tokens.md `wood_edge`，art-bible §4 T3/T4）。 */
  readonly woodEdge: string;
  /** 木顶缘 1px 受光线（tokens.md `wood_sheen`，T3 专属、按下态隐）。 */
  readonly woodSheen: string;
  /** 木面文字/▶（tokens.md `wood_text`，对 wood_face 5.4:1 ✓）。 */
  readonly woodText: string;
  /**
   * 资源条数值墨（WXG-T-595 设计稿对齐）：暖橙 **`#F7C384`**，取自
   * `art/final/prototypes/menu-design-baseline-cat-topbar-final-slotbar-20261102.png`
   * 资源条 `12/20` / `480` 字面像素众数（实测 `(247,195,132)`）。
   *
   * 对比判据（口径 = 文字压住的实际底色，非整条均值）：条体底色均值 `#6B3922` ⇒ **5.86:1** ✓。
   * ⚠ 条体木纹高光局部（`#B98658`）仅 ≈2:1 —— 那是**背板位图固有**的亮纹，现行 `woodText`
   * 在同处也只有 2.96:1，非本批新增风险；换背板须同批复测。
   *
   * ⛔ 不随肤变：资源条背板（v2 烘图）与肤无关 ⇒ 冷紫灰肤给**同值**（配同一暖棕条体）。
   */
  readonly barValue: string;
  /**
   * `[WXG-T-597]` **橱窗木牌关名墨**（稿 `#563113`）：对牌面亮木 `#E9A45C` = **5.38:1** ✓。
   * 稿实测 `(86,49,19)`，比旧用的 `wood_edge #5E3B1E` 更暗更偏红 —— 关名字号放大后色差变显眼，故单独立令牌。
   */
  readonly plateTitleInk: string;
  /**
   * `[WXG-T-597]` **橱窗木牌次行墨**：稿实测 `(230,204,144)` = `#E6CC90`，但它压稿的胶囊
   * `#8D491D`/`#795127` 只有 **4.44:1** ⇒ 提亮 9/255 到 **`#E8D098`** 得 **4.61:1** ✓
   * （与稿色 RGB 距离 9.2，肉眼不可辨；28px 属 WCAG 大字号本只需 3:1，此处多留余量）。
   * ⚠ **必须配 {@link platePill} 一起用**：该墨压牌面亮木只有 **1.35:1**，胶囊缺失即不可读。
   */
  readonly plateSubInk: string;
  /**
   * `[WXG-T-597]` **橱窗木牌次行胶囊底**（稿实测 `(121,81,39)` = `#795127`）。
   * 它是次行墨的**唯一合法地色**（见 {@link plateSubInk}）；旧法用 `wood_face #8A5B34` 偏亮偏灰。
   */
  readonly platePill: string;
  /** `[WXG-T-949]` 结算·过关面板（Figma 过关结算 269:44）四档墨色。 */
  readonly clearTitleInk: string;
  readonly clearTextInk: string;
  readonly clearRewardInk: string;
  readonly clearMenuInk: string;
  /** `[WXG-T-1170]` 暂停托管钮副行墨（Figma 暂停对话框 654:74 稿实测 `(107,71,36)`）。 */
  readonly pauseAssistSubInk: string;
  /** 纸钮/纸卡按下态面（tokens.md `card_pressed`）。 */
  readonly cardPressed: string;
  /** 纸钮禁用态面（tokens.md `card_disabled`）。 */
  readonly cardDisabled: string;
  /** 纸钮禁用态描边（tokens.md `card_disabled_border`）。 */
  readonly cardDisabledBorder: string;
  /** 纸面禁用态字（tokens.md `text_disabled`，对比豁免登记于 risks R-8）。 */
  readonly textDisabled: string;
  // ───── L4 门楣价目牌族（`menu-architecture §5.1b-2` 第九批设计 / 第十一批落码）─────
  // 三枚值 = **定稿图门楣梁面图内实测**（⛔ 不是 `wood_*` 族的推导值：该族服务扁平矢量
  // 主钮，牌面要贴画面里的梁木 ⇒ 同色相不同档）。数值字墨**复用 `woodText`**（实测奶油
  // `#FCF6EB` 与之差 ΔE 不可辨 ⇒ 零新 hex）。资产卡 = `art/menu-showcase-asset-spec.md` B4。
  /** 牌面（定稿图门楣**下缘描边**实测 `(140,92,42)`；深牌浅字 ⇒ 对 `woodText` 对比 5.3:1 ✓）。 */
  readonly plaqueFace: string;
  /** 牌体描边（比牌面再暗一档 `(96,60,26)`，同 `wood_edge` 的「底缘暗线」语义）。 */
  readonly plaqueEdge: string;
  /** 牌体上沿受光线 + 两端铆钉（= 梁顶亮部实测 `(247,205,157)`，同 `wood_sheen` 语义）。 */
  readonly plaqueBevel: string;
}

export const DEFAULT_PALETTE: BeadsPalette = {
  // [WXG-T-268 · 2026-10-07 用户裁 D-2 甲案「暖纸拼豆台」] UI 基础色板换值批：
  // 真源 = `games/beads/design/art/proposals/ui-style-redesign/tokens.md` §1（定稿）⇒ 回写 `art-bible §3.1`（R-7），
  // 本对象为其消费副本。冷紫灰底（v1.3 丙案「双色温对撞」）整体作废，对撞轴改「暖纸静底 × 糖果珠」。
  // ⚠ 换值 5 项：bg_base / panel / panel_border / accent_primary（并入木色）/ ad_badge（= wood_face 引用值）；
  //   `text_primary #2A2E43` 不改 ⇒ `PANEL_SCRIM_RGB (42,46,67)` 零变动（ux v1.16 口径不破）；
  //   `shadow_ink #3D2E1E`（暖化）需新 token + 新消费面（BEAD_SHADOW_HEX 与珠面 L0b 共用、属不动项）⇒ 归 EP12-S2 容器语言批，不在本批。
  //   〔EP12-S2 已落（2026-10-07 用户裁 P-3=24 同批）：`shadowInk`/wood/card 族 11 枚入表，见下方 token 组注。〕
  background: '#F1E8D8', // bg_base 暖米纸（初稿 #f6efe2 与奶白珠 ΔL 2.7%<4% 不可辨阈作废；冷紫灰 #ECEAF3 作废）
  panel: '#FFFCF6', // panel_surface 暖纸白（原 #FFFFFF）
  panelBorder: '#E6DAC3', // panel_border 1px 暖沙（原 #E2DFF0）
  slot: '#F7F6FB', // slot_fill（v1.2 暖 #EDE7DA 作废）
  slotBorder: '#D8D5E6', // slot_border（v1.2 暖 #D8D0C0 作废）
  traySlot: '#4A5060', // 托盘槽底（WXG-T-261 二批定稿：#F7F6FB → #BCC2CB 用户仍判「太浅」→ 深灰；⛔ 不影响盘面空格）
  slotDashed: '#C9C5DA', // slot_dashed 扩展行虚线
  locked: '#B9B4CC',
  text: '#2A2E43', // text_primary 深藏青（v1.2 #33333D=珠色10 作废，避免与炭黑珠混）
  textDim: '#6E7288', // text_secondary：28px 白底标签 4.74:1 达标（F7④ a11y 假绿根治；v1.2 暖 #8B8578≈3.7:1 作废）
  // F6 路由（view-model 阶段落地）：textAccent（=珠色3 活力橙）已删除——按消费语义
  // 逐处分流到 accentPrimary（主按钮/角标/连击字，§3.5）/ hintBlue（选中点，环状 ≤8px）/
  // STAR_GOLD（结算星/缎带，资产色）等；暖橙自此仅存在于珠子本体。
  // [WXG-T-268] accent_primary 并入木色 wood_face（tokens.md §1「换」；主按钮底/滑轨已选段/
  // 角标/连击字同槽全换——消费点零改动，纯值替换）。白 ▶ 对它 5.4:1 ✓（art-bible §3.1）。
  accentPrimary: '#8A5B34', // accent_primary = wood_face（原 #2A2E43 深藏青；F6 路由语义不变）
  accentPurple: '#7C6FD9', // accent_purple 设置齿轮（F7②）
  success: '#3FBF6B', // success（⚠ 珠色4 同值待冻结变更，§3.5 登记不改项）
  danger: '#E8434A', // danger（对齐 art-bible §3.1；v1.2 #E84C3D=珠色5 作废，避免与玫红珠混）
  hintBlue: '#3D7BF5',
  adBadge: '#8A5B34', // ad_badge = wood_face 引用值（tokens.md §1「换」；白 ▶ 对比 5.4:1，原深藏青作废）
  bannerBackdrop: '#33333D',
  bannerText: '#FDF6E9',
  // [EP12-S2 · 控件语言批] 新 token 组（真源 tokens.md §1「新」行逐值对齐；
  // ui-warm-paper-tokens.test.ts 加锁）。色表锁 35 → **46** 条走 art 单同步快照通道
  //（§1.9.7① 判例 = v1.5-r21 / WXG-T-256）。
  shadowInk: '#3D2E1E', // shadow_ink 暖可可（仅 UI 容器投影/内阴影；⛔ 珠面影不随迁）
  woodFace: '#8A5B34', // wood_face（≡ accent_primary 引用值，tokens.md 同一枚木）
  woodFacePressed: '#7E5230', // wood_face_pressed
  woodFaceDisabled: '#C7B299', // wood_face_disabled
  woodEdge: '#5E3B1E', // wood_edge 底缘 2px
  woodSheen: '#B98A5C', // wood_sheen 顶缘 1px 受光线
  woodText: '#FFF6E8', // wood_text 米白字（对 wood_face 5.4:1 ✓）
  barValue: '#F7C384', // bar_value 资源条数值暖橙（WXG-T-595 设计稿实测；对条体均值 5.86:1 ✓）
  plateTitleInk: '#563113', // plate_title_ink 木牌关名墨（WXG-T-597 稿实测；对牌面 5.38:1 ✓）
  plateSubInk: '#E8D098', // plate_sub_ink 木牌次行墨（稿 #E6CC90 提亮 9/255 换 4.61:1 ✓；配 plate_pill）
  platePill: '#795127', // plate_pill 木牌次行胶囊底（WXG-T-597 稿实测；plate_sub_ink 的唯一合法地色）
  clearTitleInk: '#F9D8A7', // `[WXG-T-949]` 过关结算标题（Figma #F9D8A7）
  clearTextInk: '#FFF4DC', // `[WXG-T-949]` 用时 / 主钮字（Figma #FFF4DC）
  clearRewardInk: '#F9D86B', // `[WXG-T-949]` 豆奖励（Figma #F9D86B）
  clearMenuInk: '#3D2E1E', // `[WXG-T-949]` 次钮字（Figma #3D2E1E）
  pauseAssistSubInk: '#6B4724', // `[WXG-T-1170]` 暂停托管钮副行（Figma 654:74 #6B4724）
  cardPressed: '#F4EAD7', // card_pressed
  cardDisabled: '#F7F2E6', // card_disabled
  cardDisabledBorder: '#EAE0CC', // card_disabled_border
  textDisabled: '#B4A98F', // text_disabled（R-8 对比豁免）
  // L4 门楣牌族（2026-10-13 用户裁「牌面色是加令牌」⇒ 入表；真源 tokens.md §1「新」行）。
  plaqueFace: '#8C5C2A', // 牌面（门楣下缘实测）
  plaqueEdge: '#603C1A', // 牌体描边
  plaqueBevel: '#F7CD9D', // 上沿受光线 + 铆钉（梁顶亮部实测）
};

/**
 * 局内特效固定暖白（提示光环衬晕 / 烫纸 / 蒸汽 / 融釉 / 飞萤 / 错填交叉线 / 屏外徽章底）。
 * 独立于台面垫 `palette.panel`，避免切换粉/青/灰桌垫时把局内特效染偏色。
 */
export const VFX_WARM_WHITE = DEFAULT_PALETTE.panel;

/**
 * Blend a `#rrggbb` colour toward black or white.
 * @param amount -1 → black, 0 → unchanged, +1 → white.
 */
export function mix(hex: string, amount: number): string {
  const { r, g, b } = parseHex(hex);
  const target = amount >= 0 ? 255 : 0;
  const t = Math.abs(amount);
  const blend = (c: number) => Math.round(c + (target - c) * t);
  return toHex(blend(r), blend(g), blend(b));
}

/** Apply an opacity to a hex colour by returning an rgba() string. */
export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Linear interpolation between two HEX colours — the `mix(A, B, t)` of
 * `assets-spec.md` §0 (`t` is the weight of `B`: 0 → A, 1 → B).
 *
 * Distinct from {@link mix}, which only walks a single colour toward black/white.
 * Pass the *backdrop* as `A` to composite a translucent ink over it.
 */
export function mixWith(a: string, b: string, t: number): string {
  const x = parseHex(a);
  const y = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  const lerp = (p: number, q: number) => Math.round(p + (q - p) * k);
  return toHex(lerp(x.r, y.r), lerp(x.g, y.g), lerp(x.b, y.b));
}

/**
 * Perceived brightness of a `#rrggbb` colour, 0..1 (Rec. 601 luma).
 *
 * This is the 「亮度」 of `assets-spec.md` §1.1 L5 — that rule is
 * `亮度 > 0.6 → 深色墨`, so this definition is pinned by that threshold (do not
 * swap it for {@link relativeLuminance} without re-deriving the symbol inks).
 */
export function luminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** WCAG relative luminance (0..1) — the basis of {@link contrastRatio}. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio (1..21) between two **opaque** `#rrggbb` colours. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// ─────────────────────────── bead parameter card colours (assets-spec §1.1) ──
//
// These are the only `#rrggbb` literals the bead card needs. They live here (not
// in `view/bead-render.ts`) so that `view/` holds no colour literals at all
// (control-manifest §3 self-check: hex literals appear only in `palette.ts`).

/** L0b drop shadow (`#1E2033`). */
export const BEAD_SHADOW_HEX = '#1E2033';
export const BEAD_SHADOW_ALPHA = 0.15;
/** L0b shadow while `selected` (§1.2: α 0.15 → 0.25). */
/**
 * **[WXG-T-242 · 2026-10-04 用户裁「阴影本身也要加深」]** `0.25 → 0.40`
 * —— 选中态珠体自身的 L0 落影（与 `LIFT_SHADOW_ALPHA` 是**两条独立通道**：那条画「珠投在槽里」的
 * 分离影，这条画珠体自身的接触影）。
 */
export const BEAD_SHADOW_ALPHA_SELECTED = 0.40;
/**
 * L0a 接触阴影（v1.3 十层卡 · F4）：贴底窄条让珠「坐」在面上；墨色复用 {@link BEAD_SHADOW_HEX}。
 */
export const BEAD_CONTACT_SHADOW_ALPHA = 0.12;
/** L4 软高光墨色（`#FFFFFF`）——v1.3 三层 L4a/b/c 复用。 */
export const BEAD_HIGHLIGHT_HEX = '#FFFFFF';
/**
 * DEBUG 虚线轮廓墨（`BeadsGame.setDebugOutlines`）：仅诊断用，不参与正常渲染配色。
 * 品红 = 底图 tile（固定 `BEAD_PITCH`）；青 = 珠/槽轮廓（相机缩放 `gridCell`）。
 * 放此处而非 bead-render：arch §3「色值只进 palette」。
 */
export const DEBUG_OUTLINE_TILE_HEX = '#FF2BD6';
export const DEBUG_OUTLINE_SOCKET_HEX = '#26E0FF';
/**
 * v1.3 十层卡以 L4a/b/c 三层递减 α 软高光取代硬边单高光条（F4）。
 * @deprecated 保留仅供 §1.2 empty/locked「无高光」断言与迁移期引用；bead-render 不再发射 α0.38 单条。
 */
export const BEAD_HIGHLIGHT_ALPHA = 0.38;
/** L4a/b/c 软高光三层不透明度（外扩递减、中心递增；累计中心 ≈0.48 / 边缘 ≈0.08）。 */
export const BEAD_SOFT_HIGHLIGHT_ALPHAS: readonly number[] = Object.freeze([0.08, 0.16, 0.3]);
/**
 * L2 / L3 倒角混色。**「06 珐琅·金属包边」材质主题（bead-visual-style-spec 附录 A.4 #1，
 * 2026-09-23 采纳为盘面默认）**：亮受光面 +0.20 → **+0.28**（更金属的提亮），暗倒角 −0.26
 * 维持不动（保住「光从左上」的凹凸对比不被抹平）。属 §1.9.7 允许自由换的倒角系数面（零新 hex、
 * base 不动）。
 */
export const BEAD_BEVEL_DARK_MIX = -0.26;
export const BEAD_BEVEL_LIGHT_MIX = 0.28;
/** L3b rim 光混色（v1.3 新增上内缘单线；「06 金属包边」把 `mix(base,#FFF)` 0.38 → **0.50** 提亮金属包边）。 */
export const BEAD_RIM_MIX = 0.5;

// ───────── [已退役 · WXG-T-256] container plate + glow band / background layers (§1.7/§1.8) ──
//
// [WXG-T-256 · 用户 2026-10-05 拍板] 原「v1.3 丙案三组叠层」墨色 `GLOW_WARM_HEX` /
// `BG_DEPTH_HEX` / `BG_LIFT_HEX` 随 §1.7 容器板与 §1.8 背景层退役（几何/α 常量同批见
// `config/tuning.ts`）。现口径 = 全屏单层底色 `background`（bg_base 冷紫灰），由宿主消费
// `model.background` 铺满屏；正本 = ADR-0030 §5.2 裁②′。
/** 结算星/缎带金（资产色判例：v1.3 §3.1 无金 token，按 `POWERUP_INK_STAR` 同判例固定；
 *  珠色2 柠黄同值但**语义不同源**——结算场景珠面不在场，无 §3.5 冲突）。 */
export const STAR_GOLD = '#FFD23F';

/**
 * G6 结算彩带 5 色子集（`assets-spec §1.6.6`；全部引用既有 token，**零新 hex**）。
 * 显式排除：珠色3 暖橙 `#F59B23`（§3.5「暖橙仅珠子本体」）、珠色2 柠黄（与
 * STAR_GOLD 同值——取 STAR_GOLD 语义）、珠色1 奶白（与 panel 近重）、珠色8/9/10 暗档（落白面板读作污渍）。
 * 消费方按 `idx mod 5` 取色（星形/圆点不参与，无编码职能，A5 装饰层）。 */
export const CONFETTI_COLORS: readonly string[] = Object.freeze([
  DEFAULT_PALETTE.panel, // panel_surface #FFFFFF
  STAR_GOLD, // #FFD23F（结算语义同源，非珠色2）
  '#3FBF6B', // 珠色4 草绿（v1.40 内联：全局 BEAD_PALETTE 已删，色值不变）
  '#E84C3D', // 珠色5 玫红（同上）
  '#8E6FD9', // 珠色6 丁香紫（同上）
]);

// ─────────────────────────── empty-socket target-colour hint (assets-spec §1.2 E1/E4) ──
//
// Two §3.8 冻结常量（`systems-index.md` §3.8，WXG-T-080 裁定）——「同色入格」可玩性
// 的第一道视觉解锁：空槽显示目标色底 + 幽灵符号，使未填态即可读出该格要填的颜色。

/**
 * E1 目标色底混合权重（⛔ v1.22 作废，WXG-T-130/131：empty 改目标色**纯色直填**
 * 四层凹陷卡 ⇒ 本常量零消费方。死值保留 —— 清槽玩法复活时随 E4 幽灵符号一并恢复。
 * §3.8 作废条目（v1.22 冻结变更，WXG-T-130）。
 */
export const EMPTY_TINT_MIX = 0.42;
/**
 * E4 幽灵符号不透明度。沿革：v1.22 作废（WXG-T-130，用户 2026-09-16 裁定
 * 「暂时不需要支持色盲玩家」）⇒ **v1.23 转正为设置开关**（WXG-T-138 提案 Q5，
 * 用户拍板 A）：E4 绘制由设置项 `ghostSymbol` 控制，**默认关**（质感裁定不变），
 * 值 0.32 恢复有效。WXG-T-434 落码（MVP 验收线「幽灵符号设置开关」）。
 * 数值真源 = `systems-index §3.8`（v1.23 行）。
 */
export const EMPTY_GHOST_ALPHA = 0.32;

// ──────────────────────────────────────── symbol ink (assets-spec L5) ──
//
// L5 符号墨色族：E4 幽灵符号（空槽）与其同源。v1.22 随 E4 一并停用、v1.23 随
// 开关转正由 `view/symbols.ts` 消费（WXG-T-434 恢复；本批未改任何值）。
/** Ink used on a bright bead: `mix(base, #000, 0.55)` → the mix amount. */
export const SYMBOL_INK_DARK_MIX = -0.55;
/**
 * Ink used on a dark bead: 纯白 `@ 0.90`。
 * ⛔ **复用** `BEAD_HIGHLIGHT_HEX` 的同一色值（palette 是色值单源，⛔ 不新增第二个 `#FFFFFF`
 * 字面量 ⇒ 「色表锁」hex 条数保持 49 不变）；两者语义正交（这里 = L5 符号亮墨，不是高光通道）。
 */
export const SYMBOL_INK_LIGHT = BEAD_HIGHLIGHT_HEX;
export const SYMBOL_INK_LIGHT_ALPHA = 0.9;
/** §1.1 L5 threshold on {@link luminance}: above it, ink goes dark. */
export const SYMBOL_INK_LUMA_THRESHOLD = 0.6;
/**
 * Hard floor from `accessibility.md` B2 (「符号对珠面 ≥ 3:1」). Binding where it
 * disagrees with the L5 threshold — see `symbolInk()` for the one colour affected.
 */
export const SYMBOL_CONTRAST_MIN = 3;

// ───────────── 凹陷坑 / 珠垫 端点（v1.5 质感语言 · assets-spec §1.9，WXG-T-131/143）──
//
// 「纯色底 + 光影材质」的同色相端点推导（§1.9.2）：L+ 明端 / L− 暗端 / pit 坑底。
// 模块级**预烘焙**成查找表（§1.9.5）：`buildRenderModel` 每帧只查表，零字符串分配。

/** S1 暗缘框 / L11 垫墨色：`mix(底色, #000, 0.30)`（与珠卡 L2 暗端同族但独立冻结）。 */
export const SOCKET_EDGE_DARK_MIX = 0.3;
/** S2 坑底：同色相再暗一档（`−0.14`，§1.9.2「轻档」——深棕/炭黑读感由验收项钉住）。 */
export const SOCKET_PIT_DARKEN = 0.14;
/** S4 下内缘受光亮线：`mix(底色, #FFF, 0.38)`（复用珠卡 rim 端点 §1.9.2）。 */
export const SOCKET_LIT_MIX = 0.38;
/**
 * B14 孔边线墨（用户 2026-09-28 三裁，推翻 2026-09-27 二裁的恒定阴影墨）：
 * `mix(base, #000, 0.58)` = 沿 0.30 → 0.44 的 +0.14 步进节奏再暗一档，
 * 随珠色走族 ⇒ 恒定墨的 d 比值逐色漂移问题消失，tint mask（ADR-0028）可固化孔环。
 */
export const BEAD_HOLE_STROKE_MIX = 0.58;
/**
 * **槽内一周内阴影的外两层墨档**（用户 2026-09-28 裁定：槽不做描边，改「内边阴影」；
 * 阶梯 = `shadeOuter −0.80` → `shadeMid −0.68` → 复用 `hole −0.58`，最内接坑底 `pit −0.44`）。
 * ⏱ 沿既有 +0.14 / +0.12 / +0.14 步进节奏再往外推两档；⛔ 三层仍只居暗端
 * ⇒ ADR-0028 §2.1 的 d 通道（multiply）可表达，`base·d` 语义不变。
 * ⚠ 最内层**复用** `hole` 端点（同 −0.58 档）⇒ 改 `hole` 档即连带改本阶梯末档（耦合已知、已登记）。
 */
export const SOCKET_SHADE_OUTER_MIX = 0.8;
export const SOCKET_SHADE_MID_MIX = 0.68;

/**
 * 十色端点查找表（预烘焙，§1.9.5）：索引 0..9 ↔ 珠色 1..10。
 * 每项 `{ base, edge, pit, lit, hole, shadeOuter, shadeMid }` —— `buildRenderModel` 热路径只查表不 mix。
 */
export interface BeadEndpoints {
  readonly base: string;
  /** S1 暗缘框 / L11 垫：`mix(base, #000, 0.30)`。 */
  readonly edge: string;
  /** S2 坑底：`mix(base, #000, 0.30 + 0.14)`（坑底在暗缘之内再暗一档）。 */
  readonly pit: string;
  /** S4 受光亮线：`mix(base, #FFF, 0.38)`。 */
  readonly lit: string;
  /** B14 孔边线：`mix(base, #000, 0.58)`——比外框/坑底（0.44）再暗一档，随珠色走族（2026-09-28 三裁）。 */
  readonly hole: string;
  /** 槽内阴影**最外层**：`mix(base, #000, 0.80)`（2026-09-28 裁定，替代 S1 暗缘框）。 */
  readonly shadeOuter: string;
  /** 槽内阴影**中层**：`mix(base, #000, 0.68)`（阶梯中段）。 */
  readonly shadeMid: string;
}

/** 越界 colorIdx 的端点兑底（炭黑，同 {@link beadColorOf} 行为）。模块级预烘焙，声明于 SOCKET_* 之后。 */
const FALLBACK_ENDPOINTS: BeadEndpoints = Object.freeze({
  base: BEAD_FALLBACK_HEX,
  edge: mix(BEAD_FALLBACK_HEX, -SOCKET_EDGE_DARK_MIX),
  pit: mix(BEAD_FALLBACK_HEX, -(SOCKET_EDGE_DARK_MIX + SOCKET_PIT_DARKEN)),
  lit: mix(BEAD_FALLBACK_HEX, SOCKET_LIT_MIX),
  hole: mix(BEAD_FALLBACK_HEX, -BEAD_HOLE_STROKE_MIX),
  shadeOuter: mix(BEAD_FALLBACK_HEX, -SOCKET_SHADE_OUTER_MIX),
  shadeMid: mix(BEAD_FALLBACK_HEX, -SOCKET_SHADE_MID_MIX),
});


// ⚠ v1.5-r8（2026-09-23 用户拍板）：L5 符号层连同本段 symbol-ink 常量整批删除
// （目标侧改由连续目标色底图承担区分职责）。删除理由与色盲口径见
// art/accessibility.md 末条修订；不可复活为死常量。

// ───────────────────────────────────── powerup icon inks (assets-spec §1.4)
/**
 * The three powerup glyphs carry **fixed** inks in §1.4 — they are assets, not
 * theme tokens, so they are not read off `BeadsPalette`. They live in this file
 * because `view/palette.ts` is the only `view/` module allowed to hold hex
 * literals (control-manifest §3 self-check).
 */
/** 魔法棒 stick (`item_area_clear`). */
export const POWERUP_INK_WAND = '#8E6FD9';
/** 星 / 刷毛 (`item_area_clear` star, `item_tray_clear` bristles). */
export const POWERUP_INK_STAR = '#FFD23F';
/** 扫帚柄 (`item_tray_clear`). */
export const POWERUP_INK_STRAW = '#A5652C';
/** 磁铁本体 (`item_random_clear`). */
export const POWERUP_INK_MAGNET = '#E84C3D';
/** 磁极端帽 (`item_random_clear`, §1.4「白/浅蓝端帽」). */
export const POWERUP_INK_CAP = '#D8D5E6';
/** 角标 `ad_badge` 里的白色 ▶（§1.4「白色 ▶（边 10px）」）。 */
export const POWERUP_BADGE_GLYPH = '#FFFFFF';
/** 卡片投影 α（§1.4「投影 α0.10」）——墨色复用 {@link BEAD_SHADOW_HEX}。 */
export const POWERUP_SHADOW_ALPHA = 0.1;

// ─────────────────────────────── btn_expand 资产色（`assets-spec §1.3`）
/**
 * 与道具图标同判例：§1.3 写定的固定色属于**资产参数**而非主题 token，
 * 不进 `BeadsPalette`（本文件是 `view/` 下唯一允许持有 hex 字面量的模块）。
 */
/** `btn_expand` 胶囊底（[EP12-S3] §1.3 旧固定色 `#2A2E43` 作废 → 木化改读
 *  `palette.woodFace`；本 token 退役保留为测试锚参照，消费点 = feedback-vfx 用例）。 */
export const EXPAND_BTN_INK = '#8A5B34';
/** `btn_expand` 的 ▶ 与「扩展」字（[EP12-S3] 白 → `wood_text #FFF6E8`，改读 `palette.woodText`）。 */
export const EXPAND_BTN_TEXT = '#FFF6E8';

/**
 * [WXG-T-1146 TODO-FLOW-01 · 计划 §3.3] 托盘「可直清组」首槽暖白微光点的固定墨。
 * ⛔ **不随肤变**（同 `POWERUP_BADGE_GLYPH` 判例：资产参数而非主题 token）——
 * 曾误读 `palette.woodText`（肤 B = 纯白）⇒ 托盘带珠体族命令随肤漂移，破 EP12-S8 铁律。
 * ⚠ 声明位 = 色表锁锚（`bead-render.test.ts` ④：59 枚 hex 顺序 sha1 `3ced7c3efd04`）⇒ ⛔ 勿移动；
 * [WXG-T-1211] 兼作齐备宣告墨的暗/中珠档（`bakeCueInks` 查此值，见文件上方阈值注记）。
 */
export const TRAY_DOT_INK = '#FFF6E8';
/** 越界色号兜底宣告墨（与 `BEAD_FALLBACK_HEX` 炭黑同族 ⇒ 暖白；⛔ 无 hex 字面量，守色表锁）。 */
export const FALLBACK_CUE_INK = TRAY_DOT_INK;

/** demo 默认墨水组（顶层 `LEVELS_DATA.palette` 十色；预烘焙一次，模块级复用零分配。
 *  [WXG-T-1211] 声明位下移至此：IIFE 于模块初始化期即调 `bakeCueInks` → 需 `TRAY_DOT_INK` 先声明避 TDZ；
 *  本块零 hex 字面量 ⇒ 色表锁顺序不变。 */
export const DEMO_BEAD_INKS: BeadInks = (() => {
  const hexes = LEVELS_DATA.palette ?? BEAD_FALLBACK_LIST;
  const endpoints = bakeEndpoints(hexes);
  return { hexes, endpoints, cueInks: bakeCueInks(hexes, endpoints) };
})();

function parseHex(hex: string): { r: number; g: number; b: number } {
  let h = hex.replace('#', '');
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const n = Number.parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r: number, g: number, b: number): string {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

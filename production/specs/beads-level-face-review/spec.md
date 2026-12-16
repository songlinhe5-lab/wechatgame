# 关卡豆面确认与单关精修流水线 Spec

- **Feature**: `beads-level-face-review`
- **Task ID**: `WXG-T-1322`
- **Target**: `tools`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `f46f1bad6b7b79a84123f1e282a550d5690141f4`
- **Authoritative Sources**:
  - `games/beads/design/levels/pattern-legibility.md`（T1–T7 豆面可读性；v1.4 单豆口径）
  - `games/beads/design/levels/pattern-legibility.md §7 / §8`（诚实登记 + 单豆豁免登记位置；v1.4）
  - `games/beads/design/levels/levels-spec.md §1 / §2`（`pattern` / `misplaced` / `swaps` / `palette` / `paletteCodes` 数据契约与色索引）
  - `production/TASKS-DETAIL.md` `WXG-T-1317`（珠面精修批 + 单豆口径反转）
  - `knowledge/lessons/patterns.md` 命中 `K-222`（pattern↔misplaced 每色守恒）、`K-196`（不造把合法内容判红的弱门禁）
- **修订（2026-12-16，用户授权执行端越白名单回改本件）**：§6 场景2 demo 关 L00001→L00102（L00001 实为 artkal-s 品牌关）；§3.2 明示 entries 含 `kind:'boss'` 23 关不过滤。
- **修订2（2026-12-16，用户拍板方案 A）**：台账路径 `levels/face-review.json` → `levels/review/face-review.json`——原路径撞既有门禁不变量「levels 顶层仅 manifest+palette json」（`sync-levels-data.mjs --check` 与 `levels-dir-pipeline.test.ts` P1③），子目录不扫描、零门禁改动。

## 1. Why

现池 207 关（`games/beads/design/levels/singles/L00001..L00207`）的豆面效果需要**逐关人工确认**：用户已在 2026-12-16 裁定「单豆（孤点）不再全库一刀切清除，改为体验后单关反馈调整」。现状只有 CLI 指标报告（`pattern-legibility.mjs --report`）与全库批修脚本，缺三件东西：

1. 逐关可看的**确认载体**（207 关豆面 + 开局错位盘 + 指标 + 逐关通过/问题标注）；
2. 可持久化的**反馈台账**（每关状态：待确认 / 已确认通过 / 待精修 / 已精修待复核）；
3. 明确的**单关精修 SOP**（反馈驱动的修法、守恒/重定价/门禁命令、禁止全池批修）。

本单只交付「确认工具 + 反馈台账 + 精修 SOP」，**不改任何现有 207 关数据**；实际逐关精修在用户导出反馈后按单关执行。

## 2. What Changes

- `tools/scripts/level-face-review.mjs`（新增）：读取 manifest/chapters/singles/palette/品牌色板 + legibility 判定，生成自包含本地 HTML 豆面审阅页；CLI 默认输出 `temp/level-face-review/index.html`，stdout 一行 JSON 摘要。
- `tools/scripts/level-face-review.test.mjs`（新增）：`node --test` 覆盖 §6 正常/边界/异常场景。
- `games/beads/design/levels/face-review.md`（新增）：确认→反馈→单关精修→复核 SOP（含状态机、修法、命令、禁止项）。
- `games/beads/design/levels/review/face-review.json`（可选新增）：反馈台账（`FaceReviewLedger`）；首次导出后落盘，未落盘时全部视为 `pending`。
- `package.json`（修改）：根 `test` 脚本显式 `node --test` 追加 `tools/scripts/level-face-review.test.mjs`。
- `production/TASKS.md` / `production/TASKS-DETAIL.md`（修改）：台账占位与收尾回填。

## 3. 接口、数据与数值契约

### 3.1 反馈台账 schema（HTML 导出 JSON 与 `face-review.json` 同一形状）

```ts
export const FACE_REVIEW_SCHEMA_VERSION = 1;
export const FACE_REVIEW_STATUSES = ['pending', 'confirmed', 'issue', 'refined'] as const;
export type FaceReviewStatus = (typeof FACE_REVIEW_STATUSES)[number];
export interface FaceReviewEntry {
  status: FaceReviewStatus; // pending 待确认 / confirmed 已确认通过 / issue 待精修 / refined 已精修待复核
  note: string;             // issue 时为用户问题描述；refined 时保留原 note 并可追加精修说明
  updatedAt: string;        // ISO 8601；pending 可为 ''
}
export interface FaceReviewLedger {
  schemaVersion: 1;
  gameId: 'beads';
  updatedAt: string; // ISO 8601
  levels: Record<string, FaceReviewEntry>; // 键 = uid（如 'L00001'），覆盖全部在册关卡
}
```

- 台账路径：`games/beads/design/levels/review/face-review.json`（缺文件合法 = 全部 `pending`）。
- 导出：页面按钮下载同名 JSON，`levels` 含全部在册 uid（按 uid 升序），2 空格缩进 + 末尾换行。
- 未知 uid 忽略；`status` 非法或缺失 ⇒ 该关回退 `pending`、`note` 保留字符串化默认 `''`；JSON 解析失败 ⇒ CLI exit 2 + stderr 原因，不产出半坏 HTML。

### 3.2 生成器模块契约

`tools/scripts/level-face-review.mjs`（ESM，零第三方依赖；仅 Node 内置模块 + 仓内 `pattern-legibility.mjs`）：

```ts
export function loadFaceReviewModel(opts?: {
  root?: string;        // 仓库根，默认脚本推导的 repo root
  game?: string;        // 默认 'beads'
  ledgerPath?: string;  // 默认 <root>/games/<game>/design/levels/review/face-review.json
}): FaceReviewModel;

export function renderReviewHtml(model: FaceReviewModel): string;

export function runFaceReviewCli(argv?: string[]): {
  exitCode: number;
  outPath: string;
  summary: { total: number; pending: number; confirmed: number; issue: number; refined: number; warnLegibility: number };
};
```

`FaceReviewModel` 锁定字段（供模板与测试消费）。关卡全集 = `manifest.entries` **全量**（实测 `kind:'single'` 184 + `kind:'boss'` 23 = 207，均指向 `singles/*.json`；⛔ 不按 `kind` 过滤，「207 关」为硬判据）：

```ts
interface ReviewLevel {
  uid: string;             // 'L00001'
  name: string;            // 关卡 JSON 的 name
  order: number;           // manifest entries[].order
  chapterId: string;       // 无归属时 ''
  chapterTitle: string;    // 无归属时 ''
  cols: number; rows: number;
  colorCount: number;      // pattern 去重色字符数（不含 . / x）
  beadCount: number;       // pattern 可填格数
  misplacedCount: number;  // misplaced 与 pattern 同格不同色计数
  pattern: string[];       // 行串原样
  misplaced: string[];     // 行串原样（缺省/空 ⇒ 内部按 pattern 应用 swaps 推出）
  palette: string | null;  // 关卡 palette slug；无则 null
  hexes: string[];         // 色索引 1 → hexes[0]；已按 3.4 规则解析
  legibility: { ok: boolean; hits: string[] }; // judge(analyze(pattern))；hits 为命中的 T 编号（如 ['T3','T5']）
}
interface FaceReviewModel {
  schemaVersion: 1;
  gameId: 'beads';
  generatedAt: string;     // ISO 8601
  levels: ReviewLevel[];   // 按 chapter 顺序 + manifest.order 升序
  chapters: { id: string; title: string; levelUids: string[] }[];
  ledger: FaceReviewLedger;
}
```

### 3.3 CLI

```bash
node tools/scripts/level-face-review.mjs [--game=beads] [--out=temp/level-face-review/index.html] [--ledger=games/beads/design/levels/review/face-review.json]
```

- 默认 `--out` = `temp/level-face-review/index.html`（相对仓库根，自动建目录；`temp/` 属运行产物不提交）。
- 成功：exit 0；写出单文件 HTML；stdout 仅打印一行 JSON 摘要（字段同 `runFaceReviewCli.summary`）。
- 台账 JSON 非法：exit 2，stderr 打印 `[level-face-review] 台账解析失败: <原因>`，不写半成品。
- 参数未知：exit 2，stderr 打印用法。

### 3.4 色值解析（必须与游戏侧 `view/palette.ts::resolveInkHexes` 同口径，页面不写游戏逻辑）

- 字符 → 色索引：`.`=空位、`x`=锁定格；`1`–`9` = 1–9，`A`–`Z` = 10–35（大小写敏感，`X`=33）。
- 色索引 `i`（1-based）→ 墨水色 `hexes[i-1]`：
  - 关卡同时有 `palette` slug 与 `paletteCodes` 数组 ⇒ 读 `games/beads/design/art/specs/<slug>.json`：`k = codes.indexOf(paletteCodes[i-1])`，`hexes[i-1] = palette[k]`；查不到 ⇒ `#33333D`（炭黑兜底，不抛错）。
  - 否则（无 `palette` / 无 `paletteCodes`）⇒ 读 `games/beads/design/levels/palette.json` 的 `palette` 数组（demo 色板，第 1 色 = 数组成员 0）。
- 页面展示用色块必须来自上述 `hexes`（⛔ 不新增裸 hex 色表；页面 chrome 中性灰除外）。

### 3.5 HTML 审阅页行为契约

单文件自包含（内联 CSS/JS/数据；零外部网络请求、无 CDN/外部字体；`file://` 直接可开）。

- 顶栏：标题；进度统计（总数 / 待确认 / 已确认通过 / 待精修 / 已精修待复核）；筛选：状态页签（全部 + 4 状态）、章下拉（全部章 + 每章标题）、搜索框（uid / name 子串）；按钮「导出反馈 JSON」与「导入已有反馈」。
- 每关卡片：
  - 标题行：`L000xx`、`name`、章标题、`cols×rows`、`C 色`、`N 珠`、legibility 徽标（ok ⇒「豆面指标通过」；非 ok ⇒「提示：T#…」——仅提示，不阻断确认）。
  - 主画布（`data-canvas="pattern"`）：目标豆面，逐格按 3.4 色值实心绘制；`.` 画中性底色；`x` 画可区分的灰/斜纹；canvas 逻辑分辨率 `cols×8 × rows×8`，CSS `width:100%; image-rendering: pixelated`。
  - `<details>` 展开区（`data-canvas="misplaced"`）：开局错位盘，逐格绘制 `misplaced` 珠色；对 `misplaced[r][c] !== pattern[r][c]` 的错位格叠加可辨识标记（如 1px 白色/深色内描边或内点，固定一种即可，需与珠色对比清晰）。
  - 状态控件：`待确认 / 通过 / 有问题` 三个真实 `<button>`；选「有问题」显示 `textarea` 备注（占位提示：写清哪格/什么问题/期望效果）；`refined` 状态显示「已精修·待复核」徽标 + 「通过」「仍有问题」按钮。
- 状态持久化：
  - 初始状态 = 生成时嵌入的 `ledger`。
  - 交互变更即时存 `localStorage` 键 `beads-level-face-review:v1`，值 `{ baseGeneratedAt, ledger }`；刷新时仅当 `baseGeneratedAt === 当前嵌入 ledger/generatedAt` 才恢复草稿，否则丢弃旧草稿用嵌入台账（防陈旧覆盖）。
  - 「导出反馈 JSON」= 下载 `face-review.json`（`FaceReviewLedger`，`updatedAt` = 当前时间 ISO，全部在册 uid 升序）。
  - 「导入已有反馈」= `<input type="file" accept=".json">` 读取并校验 `schemaVersion === 1` 后替换内存台账并重绘计数/卡片；文件非法时页面内显示错误文字，不崩溃。
- 可访问性：真实 `button`/`input`/`label`，键盘可操作；字体用系统栈；无动画依赖。

### 3.6 单关精修 SOP 契约（`face-review.md` 必含条款）

- 状态机：`pending → confirmed | issue`；`issue → refined`（工程师精修并验证后）；`refined → confirmed`（用户复核通过）或 `issue`（复核不过）。
- 只在用户把某关标为 `issue`（含备注）后**单关**执行精修；⛔ 不执行全池批量吞孤点/批量修复；⛔ 不自动改未反馈关。
- 单关修法：
  1. 判读：`node tools/scripts/lib/pattern-legibility.mjs --report --json` 查看该关 T1–T7 命中与分型。
  2. 设计需要的单豆（孤点）被 T-1317 吞掉：`git show 5970cbb16^:games/beads/design/levels/singles/<uid>.json` 取原 `pattern`，**仅还原反馈指出的单豆格**（不撤销该关其它细丝/内孔修复，除非用户明确要求整关回滚）；配平 `misplaced` 保持每色珠数守恒 + 错位 ≥1（可借 `pattern-legibility.mjs::repairLevel` 的配平逻辑）；在 `pattern-legibility.md §7` 追加豁免登记（uid / 日期 / 说明）。
  3. `structure` 类碎块/细丝/孤点（用户不要求保留）：只对该关调用 `repairLevel`（⛔ 不批跑全池）。
  4. `sizing` 类（T5–T7）或需重画图案：不调门限/不自动改，回报用户确认是否换盘或重生成（beads-studio）。
  5. 主观图案问题：手工改 `pattern`（行数=rows、行宽=cols、字符 ∈ `.x1-9A-Z`、色数 [4,16] 含 legacy 4 关白名单），并配平 `misplaced`。
  6. 写回 `games/beads/design/levels/singles/<uid>.json`（`swaps: []` 保持占位）。
  7. 重定价：`node --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/beads-bot.ts games/beads/design/levels/singles/<uid>.json --patch`（按 `beads-bot.ts` 头注用法）。
  8. 产物与门禁：`pnpm run levels:sync` → `pnpm run levels:check` → `pnpm run framework:sync` → `pnpm run verify`；重跑 legibility 报告核对本关。
  9. 台账：该关置 `refined`（保留原 note，追加精修说明），重新生成审阅页交用户复核。
- 禁止项：⛔ 调 T1–T7 门限凑绿（K-012）；⛔ 手改 `levels-data.ts`（只由 levels:sync 生成）；⛔ 手改金样/`.meta`；⛔ 破了 pattern↔misplaced 每色守恒（K-222）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `tools/scripts/level-face-review.mjs`
- `tools/scripts/level-face-review.test.mjs`
- `games/beads/design/levels/face-review.md`
- `games/beads/design/levels/review/face-review.json`（可选；首次导出/初始化时落盘）
- `production/specs/beads-level-face-review/tasks.md`
- `production/specs/beads-level-face-review/checklist.md`
- 运行产物：`temp/level-face-review/index.html`（不入库）

### 允许修改
- `package.json`（仅根 `test` 脚本追加 `node --test` 的 `tools/scripts/level-face-review.test.mjs` 一项）
- `production/TASKS.md`
- `production/TASKS-DETAIL.md`

### 明确禁止触碰
- ⛔ 任何 `games/beads/design/levels/singles/*.json` / `chapters/*.json` / `manifest.json` / `palette.json` / `games/beads/design/art/specs/*.json`
- ⛔ `games/beads/src/**`（含 `config/levels-data.ts`，本单不改关卡数据）、Cocos 镜像 `games/beads/cocos/assets/scripts/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/**`、其他游戏目录
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量、`pattern-legibility.md` T1–T7 门限
- ⛔ 金样/夹具/测试快照

## 5. Out of Scope（明确不做）

- ❌ 不修改现有 207 关的 `pattern` / `misplaced` / `time` / `pricing`（不还原单豆、不吞孤点、不重定价）。
- ❌ 不做全池批量精修、不做自动精修。
- ❌ 不跑真实游戏渲染 / harness 截图；审阅页用逻辑色块画布（非游戏 UI，不走 UI 金样与 harness 实拍）。
- ❌ 不接入 `apps/beads-studio`、不新增服务端接口/部署、不做登录鉴权。
- ❌ 不新增 npm 依赖、不引第三方 CDN / 外部字体。
- ❌ 不实现 `/api` 直写台账；台账由页面导出 JSON 后覆盖仓库路径。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常生成 207 关审阅页
- **WHEN** 在仓库根执行 `node tools/scripts/level-face-review.mjs --out=temp/level-face-review/index.html`
- **THEN** exit 0；stdout 最后一行为合法 JSON 摘要，`total === 207` 且 `pending+confirmed+issue+refined === 207`；HTML 存在且含全部 207 个 uid、每关卡片结构（`data-canvas="pattern"` 与 `<details>` 内 `data-canvas="misplaced"`）、状态按钮与筛选/进度/导出/导入控件；HTML 无外链脚本/样式/CDN。

### Scenario: 豆面与错位盘渲染数据
- **WHEN** 生成后检查 L00102（demo 色板，无 `palette` slug；此类共 37 关）与 L00012（`palette: 'artkal-s'` + `paletteCodes`；注：L00001 实为 `artkal-s` 品牌关，非 demo）
- **THEN** L00102 的 `hexes` 与 `games/beads/design/levels/palette.json` 的 `palette` 一致；L00012 的每个 `hexes[i]` 等于 `art/specs/artkal-s.json` 中 `palette[codes.indexOf(paletteCodes[i])]`；`misplacedCount === 0` 的关卡不显示错位标记、正常关卡至少 1 处错位标记；`.` / `x` 不当作颜色索引。

### Scenario: 台账预载与摘要
- **WHEN** 传入 `--ledger=<tmp>/face-review.json`，其中 L00001 为 `confirmed`、L00002 为 `issue` 且 note「左耳单豆要保留」
- **THEN** HTML 内嵌该台账（上述 status/note 可见），摘要计数 `confirmed>=1, issue>=1` 且与台账一致；导出/导入 schema 与 §3.1 完全一致，导出含全部 207 uid 升序。

### Scenario: 边界 / 空状态 / 越界输入
- **WHEN** 台账文件不存在
- **THEN** exit 0，全部关卡 `pending`，不抛错、不写空台账。
- **WHEN** 台账含未知 uid（如 `L99999`）、缺失 uid、非法 status、`note` 非字符串
- **THEN** 未知 uid 忽略；缺失 uid 补 `pending`；非法 status 回退 `pending`；非字符串 note 归一 `''`；其余关正常，exit 0。
- **WHEN** 关卡 `paletteCodes` 含色板中不存在的色号
- **THEN** 对应 `hexes` 用 `#33333D` 兜底，不抛错。

### Scenario: 异常状态
- **WHEN** 台账 JSON 语法非法或非对象
- **THEN** exit 2，stderr 含 `[level-face-review] 台账解析失败`，不写出 HTML 文件。
- **WHEN** 传入未知参数（如 `--foo`）
- **THEN** exit 2，stderr 打印用法。

### Scenario: 测试与全量门禁
- **WHEN** 执行 `node --test tools/scripts/level-face-review.test.mjs` 与 `pnpm run verify`
- **THEN** 新增用例全绿（覆盖以上正常/边界/异常场景）；`pnpm run test` 已包含该测试文件；`verify` 全部步骤 PASS；`check:links`、`check:tasks` 通过。

# 25 关非全错豆重新生图配色预审批 Spec（Figma AI 路线）

- **Feature**: `beads-level-full-derange`
- **Task ID**: `WXG-T-1326`（v2 修订；v1 本地改色方案被用户否决，未提交施工已回滚）
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（本单只产出 25 关重新生图候选与预览拍板，不改关卡数据/代码）
- **Base Commit**: `c486fcefbfd2070fb67c6c1d60ec1cbff7bc5c9f`
- **路径锁定**：执行端 = **Cursor + Figma AI（Figma MCP `generate_vector_illustration` / `use_figma` / `get_screenshot`）**；不调用 Token Plan
- **Authoritative Sources**:
  - `games/beads/design/levels/prompt-tier-spec.md` §0 选材、§1 档位矩阵、§4 提示词自检（只取造型/提示词纪律；N/色带以 `gameplay.ts` 现值为准）
  - `games/beads/design/ai-workflows/figma-bead-pipeline.md` + `figma-to-bead.py` + `level-art-preflight.py`（Figma 矢量→量化→去碎点→预览）
  - `.trae/skills/wxgame-bead-level-gen/SKILL.md`（阶段 1/2/3B/4；不经阶段 3A）
  - `games/beads/design/gdd/systems-index.md §3`、`games/beads/src/config/tuning/gameplay.ts`（`BEAD_COLOR_MAX=16`、`COLOR_TIER_MAX_C=[5,8,11]`、`TIER_N_MIN/MAX=[180,300,450,660]/[300,450,660,960]`、`LEVEL_TIME_MAX=900`；本单不改冻结值）
  - `games/beads/design/levels/pattern-legibility.md`（T1–T7；G12 主导色面积 ≤50% 可全错位，设计目标 ≤40%）
  - `knowledge/lessons/`：`K-012`（不调门限）、`K-037`/`K-134`（生图选材与提示词）、`K-046`（领号防撞）、`K-051`/`K-053`（金样纪律；本单不触金样）、`K-222`（每色守恒）

## 1. Why & 方案修订

- 现池 25 关非全错豆（`F=N−M>0`，19 关错豆率 `<95%`），根因是单一主导色占比 `50.1%–68.2% > 50%`，仅靠重排 `misplaced` 无法全错豆。
- v1 方案（保留原图，本地把主色边界扩张到其它色）在试施工中 B1 效果被用户否决：「几个图效果颜色都不行」。
- 用户 2026-12-17 新拍板：**25 关全部重新生图、改变配色，从根源解决多色均匀度问题**；先在 Cursor 用 Figma AI 出图并给用户看效果拍板，**拍板前不得覆写 `singles` 或联动测试/台账**。

## 2. What Changes（仅 Stage A：出图预审）

- 新增提案目录 `games/beads/design/art/proposals/levels-full-derange-regen-20261217/`：
  - `README.md`：25 关清单、逐关目标（C/N/色比）、候选路径、量化指标、拍板状态（待拍板/待改）
  - `prompts/<uid>.md`：逐关 Figma AI 提示词与锁定配色 HEX（现有 C 色，面积目标均衡）
  - `candidates/<uid>-vN.png`：Figma 导出的最终候选矢量图（每关 1 张选定候选）
  - `candidates/<uid>-vN.stats.json`：`figma-to-bead.py` 量化体检指标（N/C/parts/soloPattern/各色占比/legibility）
  - `candidates/<uid>-vN-bead.png`：量化后豆面预览图
  - `contact-sheet.html`：25 关原图 vs 新候选对照（含每色占比条与是否达标徽章）
- 临时 Figma 导出/迭代稿放 `temp/beads-full-derange-1326/`（不入库）。
- **不修改** 任何 `games/beads/design/levels/singles/*.json`、台账、`levels-data`、测试、金样、工具或源码。

## 3. 接口、数据与数值契约（Stage A）

### 3.1 25 关固定清单（题材/章节/位次不变；C 与 palette 模式不变）

| 批 | uid | 名称 | 章-位 | base | C | 目标 N（现 N） | 现主色占比 |
|---|---|---|---|---:|---:|---:|---:|
| B1 | L00001 | 爱心 | mandala P1 | 19 | 4 | 233 | 52.8% |
| B1 | L00002 | 小花 | mandala P2 | 27 | 4 | 264 | 58.0% |
| B1 | L00004 | 太阳帽 | mandala P4 | 30 | 4 | 295 | 60.0% |
| B1 | L00022 | 棕熊 | A02 P2 | 22 | 4 | 276 | 62.3% |
| B1 | L00024 | 兔子 | A02 P4 | 24 | 4 | 274 | 62.0% |
| B2 | L00035 | 海龟 | A03 P6 | 40 | 9 | 555 | 50.1% |
| B2 | L00042 | 孔雀 | A04 P4 | 25 | 4 | 286 | 68.2% |
| B2 | L00051 | 蜻蜓 | A05 P4 | 27 | 4 | 275 | 59.6% |
| B2 | L00058 | 甜甜圈 | A06 P2 | 25 | 5 | 267 | 62.9% |
| B2 | L00064 | 曲奇 | A06 P8 | 34 | 9 | 499 | 51.5% |
| B3 | L00067 | 香蕉 | A07 P2 | 28 | 4 | 236 | 61.4% |
| B3 | L00069 | 草莓 | A07 P4 | 27 | 4 | 266 | 62.8% |
| B3 | L00075 | 蜡笔盒 | A08 P1 | 26 | 5 | 248 | 58.1% |
| B3 | L00076 | 橡皮 | A08 P2 | 30 | 4 | 217 | 51.6% |
| B3 | L00094 | 圣诞树 | A10 P2 | 35 | 5 | 278 | 61.2% |
| B4 | L00096 | 中国结 | A10 P4 | 31 | 4 | 219 | 50.2% |
| B4 | L00121 | 月亮 | A13 P2 | 29 | 4 | 257 | 61.1% |
| B4 | L00132 | 三角龙 | A14 P4 | 25 | 5 | 269 | 59.5% |
| B4 | L00134 | 霸王龙 | A14 P6 | 42 | 9 | 520 | 51.3% |
| B4 | L00147 | 玉米 | A16 P1 | 28 | 4 | 246 | 53.3% |
| B5 | L00150 | 麦穗 | A16 P4 | 34 | 5 | 269 | 65.4% |
| B5 | L00156 | 棉花糖 | A17 P1 | 26 | 4 | 264 | 62.1% |
| B5 | L00166 | 沙发 | A18 P2 | 25 | 4 | 255 | 58.8% |
| B5 | L00176 | 茶壶 | A19 P3 | 33 | 6 | 399 | 51.6% |
| B5 | L00202 | 披萨 | A22 P2 | 24 | 4 | 278 | 61.5% |

### 3.2 提示词与配色契约（逐关 `<uid>.md`）

- **题材不变**：保留原关名/主题与章节风格；允许重新构图与**重新配色**，但必须是可辨认的实体扁平矢量插画。
- **拓扑/画风**：单一 4 连通主体（`parts=1`）、无悬浮零件；纯平涂矢量为准：无描边、无渐变、无柔光/高光条、无透明/烟雾；特征用 ≥3 格厚实块面。
- **背景**：纯黑 `#000000`，主体收在画面中央 `76%×74%`，四边留 ≥12% 黑边。
- **色数与色板**：保持该关现有 `C` 不变（读取该关 `palette`/`paletteCodes` 或 demo 调色板）；从该关当前色板体系内选 C 个色并写明 HEX/色码；禁止新增色板定义/改 palette 文件；T0/T1 任两色 ΔE≥28、全档 ≥22（φ 近色检查口径）。
- **均匀度硬写进提示词**：明确每个色块面积目标 **单色 15%–35%（主色 ≤35%）**；禁止任何单色超过 40% 设计占比；色块必须是相互嵌合的粗大致密分区（不是孤立小点）。
- **提示词自检**：`prompt-tier-spec.md §4` 清单逐项列于 `<uid>.md` 末尾（可见实体结构/禁氛围词/拓扑贴合/特征数量厚度/部位绑定 HEX/黑底留白）。

### 3.3 Figma AI + 量化预览契约（每关选定候选）

1. 在 Figma 草图页用 `generate_vector_illustration` 按 `<uid>.md` 生成矢量草图；`get_screenshot` 导出 PNG（512px 以上）至 `temp/beads-full-derange-1326/`。
2. 运行 `games/beads/design/ai-workflows/figma-to-bead.py` 量化（`--tier` 按 C 映射：C≤5→0 / 6–8→1 / 9–11→2；`--base <上表>`；`--colors <上表C>`；`--target-n <上表N>`；特征保留按需 `--keep-chars`），输出到提案目录 `candidates/`：
   - 豆面预览 PNG：`<uid>-vN-bead.png`（供目视）
   - 量化 JSON：`<uid>-vN.stats.json`（须含 `N/C/base/parts/soloPattern/colorCounts/maxShare/legibility`，可由脚本输出后补字段，但数值必须来自真实量化网格/`pattern-legibility` 的 `analyze/judge`）
3. 选定候选须同时满足：
   - `N ∈` 当前档位合法区间（T0 180–300 / T1 300–450 / T2 450–660，按 `gameplay.ts` 真源），且与目标 N 偏差记录在 stats；**`C` 与上表一致**；
   - `parts === 1`；`soloPattern === 0`（目标盘无 8 邻同色孤点）；
   - **主色占比 ≤45% 为放行线**（设计目标 ≤40%，提示词目标主色 ≤35%）；`>45%` 必须回 Prompt/改配色重出，不得带入拍板；
   - `pattern-legibility` `fails` 不高于旧盘基线（能清零更好，允许保留既有 WARN；⛔ 不调门限）；
   - 目视可辨认原主题、各色块连续厚实、不出现明显噪声/孤立杂点。
4. 连续失败 ≥3 轮或无法在保持可辨认前提下做到 ≤45%：在 `README.md` 标 `待用户决断` 并写阻塞原因，不硬凑。

### 3.4 对照预览与交付

- `contact-sheet.html`（自包含、离线可开）逐关展示：原目标盘 vs 新候选图/豆面预览；标注 `uid/名称/章-位/C/N/主色占比 前→后/parts/soloPattern/legibility/状态`；支持按状态筛选（全部/达标/待决断）。
- `README.md` 顶部汇总：25 关达标数、待决断清单、总览图路径、用户拍板栏位（待填）。
- **硬门**：交付后必须停下请用户拍板；未经用户明确确认，不得进入写盘中关卡/生成全错豆/bot/台账/测试/金样（Stage B 另开单）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/design/art/proposals/levels-full-derange-regen-20261217/**`（README、prompts、candidates 选定候选 PNG/JSON/豆面预览、contact-sheet.html）
- `temp/beads-full-derange-1326/**`（临时 Figma 导出/迭代稿，不入库）

### 允许修改
- `production/specs/beads-level-full-derange/spec.md`、`tasks.md`、`checklist.md`
- `production/TASKS.md`、`production/TASKS-DETAIL.md`（仅 `WXG-T-1326` 进度/状态回填）
- `docs/architecture/ui-architecture-beads.md`（**唯一明文例外**：仅允许 §12 与 Stage B 回滚提交 `2092ceaaa` 同笔保留一条金样复原登记行，以满足 `.githooks/pre-commit` 的 `check-golden-registration` 机械门；禁止改动该文件其它任何行）

### 明确禁止触碰
- ⛔ `games/beads/design/levels/singles/*.json`、`chapters/*.json`、`manifest.json`、`review/face-review.json`
- ⛔ `games/beads/src/**`（含 `levels-data.ts`）、`cocos/**`、`packages/framework/**`、`tools/scripts/**`
- ⛔ 测试、金样夹具、`ui-architecture-beads.md`（除 §12 上述唯一回滚复原登记行外）、`systems-index.md`、`levels-spec.md`、`prompt-tier-spec.md`、`pattern-legibility.md`、任何门限/冻结常量
- ⛔ `games/breakout/**`、`.scene/.prefab/.meta`、Token Plan 台账（未走管线 A）
- ⛔ `Math.random()`、外部生图 API、手工改 stats/假图充数

## 5. Out of Scope

- ❌ 本单不写任何关卡 JSON、不跑 `levels:sync`/`beads-bot`、不改台账/测试/金样。
- ❌ 不做全错豆面生成、独豆修复、重定价、门禁与回归测试（待用户拍板新图后另开 Stage B 交接单）。
- ❌ 不调整色带/档位/N 区间/时长上限/可读性门限；不改其他 182 关任何内容；不修其它既有正位独豆。
- ❌ 不新增游戏功能、UI、音效或调色板 spec。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（25 关出图预审可拍板）
- **WHEN** 25 关 prompts、选定候选图、量化 stats、豆面预览与 contact-sheet 全部产出。
- **THEN** 每关有 1 份 `prompts/<uid>.md`+候选 PNG+stats+豆面预览；25 关 `C` 与清单一致、`N` 在档位区间、`parts=1`、`soloPattern=0`、`maxShare≤45%`、`legibility fails` 不新增；contact-sheet 可离线查看且含全部指标与前后对照；工作树中 `singles/*.json`、测试、台账、`levels-data` 零改动；`README.md` 标注「待用户拍板」。

### Scenario: 边界值
- **WHEN** 候选量化后主色占比恰好 45%，或 N 恰好落在档位上下界。
- **THEN** 45% 与合法边界均判通过并记录实测；45.1% 判不达标必须重出；N 越界必须重出不得放宽区间。

### Scenario: 异常 / 不可解
- **WHEN** Cursor 中 Figma MCP 工具不可用，或某关连续多轮仍无法在可辨认前提下满足 `maxShare≤45%`/`soloPattern=0`。
- **THEN** 不伪造候选/指标，不修改白名单外文件；在 `README.md` 记录阻塞原因与已试版本，停止并回报用户决断。

### Scenario: 拍板门（禁止越权）
- **WHEN** Stage A 自检完成。
- **THEN** 执行端停下并输出交接卡与 contact-sheet 路径，等待用户拍板；不得自行把候选写入 `singles` 或启动 Stage B。

---

## 7. Stage B 放行与写盘契约（2026-12-18 用户拍板）

- **授权**：用户在 `/temp/level-face-review/index.html` 导出 `derange-review.json`（留档 `temp/beads-full-derange-1326/user-decisions.json`）：采用新图 **15 关**、待定 **10 关**、保持原图 0 关；随后用户指令「仅对 15 关采用项启动 Stage B」，并裁定 7 关带 `legFails` 候选「写盘前结构精修」。
- **范围**：
  - 采用 15 关：`L00067 L00069 L00075 L00076 L00094 L00096 L00121 L00132 L00134 L00147 L00150 L00156 L00166 L00176 L00202`。
  - 待定 10 关：`L00001 L00002 L00004 L00022 L00024 L00035 L00042 L00051 L00058 L00064`，**保持原 `singles` 零改动**。
- **写盘管线**：
  1. 8 关无 legFails（`L00067/L00069/L00076/L00094/L00121/L00132/L00156/L00166`）按候选 `stats.pattern` 写盘；7 关带 legFails（`L00075/L00096/L00134/L00147/L00150/L00176/L00202`）先做结构精修（以 `pattern-legibility` 判定为靶：吞孤点/并细丝 + 同色碎块与块数合并），清空 `T1–T4` 后写盘。
  2. pattern 字符编码：`artkal-s` 用 `palette + paletteCodes`；demo 色板（`L00121`）不写 `palette` 字段，pattern 按 `stats.paletteCodes`（`1/2/4/7`）编码，禁止 `solvedToRowstrings` 重映射非连续色。
  3. 全错豆：`rowstringsToSolved` → `derangeCell flat 'full'` → 按原字符集编码 `misplaced`；要求 `F=0`、`M=N`、K-222 守恒、零固定点。
  4. `beads-bot.ts --patch` 重定价（15 关 `blockers=[]`、`cleared=true`）→ `pnpm run levels:sync` → `pnpm run framework:sync`（同步 Cocos 镜像）。
  5. 门禁修正：`L00067` 减 1 珠（225→224，`5,3` 色 2）消除门禁⑥ DI 与 L00103 并列；`L00134` 色码 `S122→S143`、`L00166` `S139→SE05` 消除 `closeΔE<22/<28` 硬闸近色对；`L00134` 精修按 maxShare≤0.24 均衡上限保持 `Ceff≥7`。
  6. 台账：`face-review.json` 15 关置 `refined` 并追加 `【重绘 WXG-T-1326 Stage B 2026-12-18】` 备注，等待用户复核确认。
- **Stage B 文件白名单（仅此增量；仅覆盖 §4/§5 对以下路径的 Stage A 冻结）**：
  - 允许修改：`games/beads/design/levels/singles/{15 adopted uids}.json`、`games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`、`games/beads/design/levels/review/face-review.json`、`games/beads/design/art/proposals/levels-full-derange-regen-20261217/README.md`、`production/specs/beads-level-full-derange/{spec,tasks,checklist}.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`（及钩子自动生成的 `ctx/*`）。
  - 仍禁止：10 关待定 `singles`、其余关卡、`chapters/`、`manifest.json`、测试、金样、工具、`games/beads/src/**`（`levels-data.ts` 生成物除外）、`packages/framework/src/**`、冻结常量；`docs/architecture/ui-architecture-beads.md` 保持仅 §12 既有登记行。
- **验收**：`levels:check` OK；`pnpm run verify` 27/27 PASS；15 关 `M=N/F=0`、`legibility fails=[]`、`parts=1`、`solo=0`、C 不变；门禁⑪硬闸零新增；软 WARN 如实记录（如 `L00147` 精修后 maxShare 50%、`L00166` N=261 > T0 软目标 240）。

---

## 8. Stage C 错豆独豆全库程序化修复（2026-12-18 用户令）

- **授权**：用户令「现在正位独豆都暂不处理，程序性修正错豆独豆」，并在范围确认中选择「**全库 106 关一起修**」。
- **范围与口径**：
  - 目标 `pattern` 全库零改动（正位独豆不处理）；仅改 `misplaced` 错位盘颜色排列。
  - 修复前全库 106 关 `misplaced` 8邻独豆共 198 颗（错豆孤立 197 颗 + `L00035` 正确位孤珠 1 颗；全错豆 101 关 + 非全错豆 5 关）；修复后全库**错豆孤立 = 0**，仅 `L00035` 保留 1 颗正确位孤珠（`M_max=554` 固定点约束，属正位独豆暂不处理）。
  - 约束：仅允许在错误珠位置之间换色；保持错位标记（不新增固定点；全错豆 `M=N/F=0`）、K-222 色数守恒、珠位 mask 不变；非全错豆 M 保持 `M_max`；门禁⑧/⑪/⑫/⑥ 全部通过。
  - 特例：`L00035`（非全错豆）仅修 1 颗错豆独豆，M 保持 554（保留 1 颗正确位孤珠，未改目标盘）；`L00176` 改用候选 `(8,18)↔(15,22)` 使 `time=278`、`t2=222=111×2` 过 A19 跃迁硬闸；`L00030`/`L00028`/`L00067`/`L00099` 额外换色消除门禁⑥ DI 并列（G 21→22 / 49→50 / 22→23 / 37→38），其中 `L00067` 原无独豆亦计入 Stage C 共 107 关、364 格。
  - 重定价与同步：107 关 `beads-bot --patch` 全部 `cleared=true/blockers=[]`；`levels:sync` + `framework:sync`。
  - 夹具重录：`games/beads/tests/difficulty.test.ts` 第一章重锚 `L1/L3/L8/L9`（真源重录，非放宽断言）；`games/beads/tests/powerups-account.test.ts` 同口径重跑 108000 次重录 `DW_12`/`DW_CAP`/`DM_12` 并追加追补注记。
- **Stage C 文件白名单（增量）**：`games/beads/design/levels/singles/*.json`（107 关改 `misplaced`）、`games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`、`games/beads/design/levels/review/face-review.json`、`games/beads/tests/difficulty.test.ts`、`games/beads/tests/powerups-account.test.ts`、`games/beads/design/art/proposals/levels-full-derange-regen-20261217/README.md`、`production/specs/beads-level-full-derange/{spec,tasks,checklist}.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`（及钩子自动生成的 `ctx/*`）。仍禁止：`pattern` 改动、冻结常量、工具、framework/core。
- **验收**：全库 207 关 `misplaced` 错豆独豆=0、`pattern` 零改动、K-222 全绿（仅 `L00035` 保留 1 颗正确位孤珠）；`levels:check` OK；定向 vitest 51/51；`pnpm run verify` 27/27 PASS；台账 107 关追加备注（状态保留，不改为 refined）。

---

## 9. Stage D 重绘计划：25 关重新生图生珠面（2026-12-18 用户令 · 仅计划，待拍板执行）

- **授权**：用户令「①错豆独豆 1 / ①正位独豆 15 / ③非全错豆 10，这些关卡重新生图生珠面，提示词要设计避免正位独豆和非全错豆，规划生图计划」。本阶段**只落计划**；写盘仍须候选预审 + 用户拍板（skill 安全铁律：⛔ 未经拍板禁止覆盖 `singles/*.json`）。
- **精修无效判定（计划前提，已实测）**：
  - ③非全错豆 10 关：`pattern` 最大色频 `m/N = 0.50–0.68`（C=4–5，主体单色过大）。鸽笼原理 ⇒ 全错豆（M=N/F=0）**数学不可达**，当前 M 已钉在理论上界 `M_max=2(N−m)`；换色精修无法修复，只能重做豆面。
  - ①错豆独豆 `L00035`：强制固定点 `(36,29)` 由 `m=278>N/2` 锁死；固定点迁移、邻位借色、深度 beam（≤6 层 wrong↔wrong）均**无解**（0 解）⇒ 归入重绘。
  - ①正位独豆 15 关：`pattern` 上单颗点缀/1 珠细丝部件（共 24 颗），属造型结构缺陷，换色精修改不了目标盘 ⇒ 归入重绘。
- **目标清单（并集 25 关，`L00035` 双命中）**：
  - D1 非全错·前期小盘：`L00001 爱心(0.53) L00002 小花(0.58) L00004 太阳帽(0.60) L00022 棕熊(0.62) L00024 兔子(0.62)`
  - D2 非全错·中大盘：`L00035 海龟(0.50+错豆独豆) L00042 孔雀(0.68) L00051 蜻蜓(0.60) L00058 甜甜圈(0.63) L00064 曲奇(0.52)`
  - D3 正位独豆·第一章组：`L00003 星星×3 L00017 荷花×1 L00028 小狼×3 L00030 小鱼×1 L00033 章鱼×1`
  - D4 正位独豆·中期组：`L00044 企鹅×1 L00062 马卡龙×2 L00111 小汽车×2 L00126 火箭×1 L00168 时钟×1`
  - D5 正位独豆·恐龙/后期组：`L00133 翼龙×2 L00135 迅猛龙×1 L00144 小龙×1 L00188 琥珀×3 L00208 拉面×1`
- **提示词新增硬约束（写入每条 Prompt，按 `prompt-tier-spec.md` §4 自检追加）**：
  1. **主色占比封顶（防非全错）**：最大单色 ≤ **45%** 盘面（设计目标 30–40%）；主体过大必须用副色分区/条纹/甲片/花瓣带切分色区，禁止整块单色大饼。留 `m ≤ N/2` 的安全余量。
  2. **零孤珠拓扑（防正位独豆）**：每颗珠 8 邻域内必须有同色珠——禁止单颗点缀、1 珠宽细丝、悬空单点；籽/斑/花纹等点缀一律写成 **≥3 珠成簇或 2×2 块**并紧贴母体。
  3. **沿用既有自检**：单一 4 连通无浮豆、纯黑 `#000000` mask + 四边留白、ΔE≥28 避近色对、N/C/AR 落档、同章轮廓错峰。
- **量化预检机械断言（preflight 后逐候选硬验，不过即重出/精修）**：
  - `pattern` 8邻独豆数 = 0；
  - 最大色频 `m ≤ floor(N/2)`；
  - `derangeCell full` 成功 ⇒ `M=N`、`F=0`、K-222 守恒；
  - `misplaced` 8邻独豆 = 0（Stage C 修复管线兜底，仍卡住则该候选判废重出）。
- **管线与批次**：默认 **Token Plan 管线**（Stage B 先例：`dashscope-generate.py --profile token-plan` 2048×2048 → `level-art-preflight.py` 量化体检 → 候选归档 → contact-sheet 拍板）；逐批 D1→D5，每批 5 关；调用记 `production/qa/token-plan-usage-ledger.md`。候选归档目录：`games/beads/design/art/proposals/levels-struct-regen-20261218/`。
- **编码注意**：`L00133/L00135/L00144` 为 demo 色板关（不写 `palette` 字段，pattern 用实际 demo 索引字符，Stage B `L00121` 先例）；其余 22 关 `palette:"artkal-s"` + `paletteCodes`。
- **写盘后收口（每批拍板执行时）**：主题名/档位区间/章内位置不变；`beads-bot --patch` 重定价（过门禁⑫ 跃迁，必要时选候选控 `t2` 比值）；门禁⑥ DI 全池唯一；`levels:sync` + `framework:sync`；`difficulty`/`powerups-account` 夹具按新真源重录；台账置 `refined`；`pnpm run verify` 27/27。
- **Stage D 文件白名单（增量，执行时生效）**：25 关 `singles/*.json`（pattern+misplaced+pricing/time）、`levels-data.ts`×2、`face-review.json`、新提案目录、夹具两件套、本交接包与 `production/TASKS*.md`（及钩子自动 `ctx/*`）。仍禁止：framework/core、冻结常量、伪造编辑器产物。
- **验收（Stage D 完成定义）**：25 关新豆面全部满足 `pattern` 零独豆、`m ≤ floor(N/2)`、全错豆 `M=N/F=0`、`misplaced` 零独豆；全库 ①正位独豆=0、①错豆独豆=0、③非全错豆=0；`levels:check` 无新增硬红；`verify` 27/27 PASS。

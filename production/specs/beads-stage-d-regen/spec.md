# Stage D 25 关重绘生珠面（Figma 矢量管线）Spec

- **Feature**: `beads-stage-d-regen`
- **Task ID**: `WXG-T-1327`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `2cc324bcf6361f2576c232db5d554314af1160d8`（develop）
- **Authoritative Sources**:
  - `production/specs/beads-level-full-derange/spec.md §9`（Stage D 计划正本：清单/约束/断言出处）
  - `games/beads/design/levels/prompt-tier-spec.md`（§0 选材 / §1 四档矩阵 / §2–§4 提示词模板与自检）
  - `games/beads/design/art/specs/artkal-s.json`（210 色板；默认剔除对 `#000000` ΔE<20 近黑珠）
  - `games/beads/design/levels/palette.json`（16 色回落板，仅 demo 色板关）
  - `games/beads/design/ai-workflows/figma-bead-pipeline.md` + `figma-to-bead.py`（管线 B 正本）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源）
  - `knowledge/lessons/toolchain-bead.md`（命中：**K-236** 主色<50% 才有 F=0，固定点下界 2·maxFreq−N；K-235 拆色按物理分区整片双色⛔细条纹；K-232 众数采样吞 <1 格最薄件；K-233 像素层先重映射色板 hex 再限色；K-234 档位错配补远族色⛔裁 N；K-227 卡边关只准拆色；K-229 装饰先存在于母版；K-238 黑 mask 用亮度阈值；K-239 碎簇用贪心碎点求解器）

## 1. Why

Stage C 后全库审阅页仍报三类结构问题：**①错豆独豆 1（L00035）+ ①正位独豆 15 关 + ③非全错豆 10 关**（并集 25 关）。已实测精修无效：非全错 = 主色占比 0.50–0.68 鸽笼不可达（M 已钉 `M_max`，K-236）；`L00035` 强制固定点 beam 0 解；正位独豆为目标盘造型缺陷。用户令（2026-12-18）：这 25 关**重新生图生珠面**，提示词从源头避免两类问题；管线拍板 = **Figma 矢量管线**，范围 = **25 关全包**，主色上限 = **≤45%**。

## 2. What Changes

- `games/beads/design/art/proposals/levels-struct-regen-20261218/`: 新增——Figma 画板链接、导出 PNG、量化候选 `candidates/*.stats.json`、contact-sheet 预审页、四断言结果。
- `games/beads/design/levels/singles/*.json`（25 关）: 拍板后替换 `pattern`（新豆面）+ 重生成 `misplaced`（全错豆）+ `beads-bot --patch` 重定价 `pricing/time`；主题名/uid/章内位置/档位区间不变。
- `games/beads/src/config/levels-data.ts` + `games/beads/cocos/assets/scripts/game/config/levels-data.ts`: `levels:sync` + `framework:sync` 再生。
- `games/beads/design/levels/review/face-review.json`: 25 关拍板后置 `refined` 并追加 Stage D 备注。
- `games/beads/tests/{difficulty,powerups-account}.test.ts`: 按新真源重录锚定夹具（合法真源变化重锚，⛔ 放宽断言）。

## 3. 接口、数据与数值契约

### 3.1 目标清单（25 关，`L00035` 双命中；share = 现盘最大色频占比）

| 批 | uid | name | 盘 | N | C | share | 问题 |
|---|---|---|---|---|---|---|---|
| D1 | L00001 | 爱心 | 18×19 | 233 | 4 | 0.53 | 非全错 |
| D1 | L00002 | 小花 | 27×27 | 264 | 4 | 0.58 | 非全错 |
| D1 | L00004 | 太阳帽 | 30×30 | 295 | 4 | 0.60 | 非全错 |
| D1 | L00022 | 棕熊 | 22×22 | 276 | 4 | 0.62 | 非全错 |
| D1 | L00024 | 兔子 | 24×24 | 274 | 4 | 0.62 | 非全错 |
| D2 | L00035 | 海龟 | 40×40 | 555 | 9 | 0.50 | 非全错+错豆独豆 |
| D2 | L00042 | 孔雀 | 25×25 | 286 | 4 | 0.68 | 非全错 |
| D2 | L00051 | 蜻蜓 | 27×27 | 275 | 4 | 0.60 | 非全错 |
| D2 | L00058 | 甜甜圈 | 25×25 | 267 | 5 | 0.63 | 非全错 |
| D2 | L00064 | 曲奇 | 34×34 | 499 | 9 | 0.52 | 非全错 |
| D3 | L00003 | 星星 | 27×27 | 349 | 6 | 0.46 | 正位独豆×3 |
| D3 | L00017 | 荷花 | 35×35 | 520 | 10 | 0.30 | 正位独豆×1 |
| D3 | L00028 | 小狼 | 36×36 | 468 | 9 | 0.36 | 正位独豆×3 |
| D3 | L00030 | 小鱼 | 24×24 | 200 | 4 | 0.38 | 正位独豆×1 |
| D3 | L00033 | 章鱼 | 24×24 | 232 | 4 | 0.37 | 正位独豆×1 |
| D4 | L00044 | 企鹅 | 40×40 | 555 | 9 | 0.49 | 正位独豆×1 |
| D4 | L00062 | 马卡龙 | 34×34 | 528 | 9 | 0.32 | 正位独豆×2 |
| D4 | L00111 | 小汽车 | 27×27 | 247 | 5 | 0.34 | 正位独豆×2 |
| D4 | L00126 | 火箭 | 31×31 | 368 | 8 | 0.32 | 正位独豆×1 |
| D4 | L00168 | 时钟 | 25×25 | 248 | 5 | 0.44 | 正位独豆×1 |
| D5 | L00133 | 翼龙 | 30×30 | 337 | 6 | 0.42 | 正位独豆×2（demo 色板） |
| D5 | L00135 | 迅猛龙 | 34×34 | 405 | 8 | 0.35 | 正位独豆×1（demo 色板） |
| D5 | L00144 | 小龙 | 31×31 | 388 | 8 | 0.34 | 正位独豆×1（demo 色板） |
| D5 | L00188 | 琥珀 | 35×35 | 535 | 9 | 0.26 | 正位独豆×3 |
| D5 | L00208 | 拉面 | 39×39 | 524 | 10 | 0.22 | 正位独豆×1 |

> **注记（T-Fix-03，2026-12-18 修复结案）**：`L00188` 心流偏离已修复而非豁免——同图（flare-a 拍板稿）`base 30` 重量化 24×24→30×30（N 312→472）+ 主色 S86 上半整片拆色 S45（C 8→9，K-235 物理分区；ΔE_min 67.6），bot `time=420`、A20 `L00187→L00188` 跃迁 **2.00× 边界过闸**（L00176 先例同口径），档位 **T1→T2** 回归 pos6 心流期望；A1–A4 全绿、K-222 守恒、`make-final-stats` 25/25 PASS。原「档位豁免接受」裁定作废；`level-flow-quality` T0/T1 计数夹具 139→138 重锚。

### 3.2 提示词硬约束（每关 Prompt 必含，追加进 `prompt-tier-spec.md` §4 自检面）

1. **主色占比 ≤45%**（防非全错，K-236 留 5pp 余量）：最大单色 ≤ `floor(0.45N)`；主体过大用副色**物理分区整片双色**切分（K-235，⛔ 细条纹/棋盘）；D1/D2 批 C=4–5 关必须增色或分区（K-234 优先补远族色）。
2. **零孤珠拓扑**（防正位独豆）：每颗珠 8 邻域必有同色珠；籽/斑/花纹等点缀一律 **≥3 珠成簇或 2×2 块**且紧贴母体（K-229）；禁 1 珠宽细丝、悬空单点（K-232：<1 格件会被量化吞成孤点或消失）。
3. **既有自检全保留**：单一 4 连通无浮豆、纯黑 `#000000` mask + 中央 76%×74% + 四边 ≥12% 留白、T0–T1 避 3 组 ΔE<28 近色对、N/C/AR 落 §1 档位区间、同章轮廓错峰。

### 3.3 管线 B（Figma）执行契约

- 前置：读 `figma-use` + `figma-generate-design` 技能；`FIGMA_API_KEY` 走 REST（`wxgame-figma` 口径，不需 MCP 座位）。
- 每关：`generate_vector_illustration`（按 §3.2 Prompt）→ `get_screenshot` 导出 PNG → `figma-to-bead.py`（`--target-n` 等比对齐、`mode + notrim=1`、保留最大 4 连通主体、`≤2` 碎点同化 4 邻域主色、`--keep-chars` 保护母版已有点缀）→ 豆面写回 `512×512` `BeadGrid` 画板（`bead_<r>_<c>_<#HEX>`）供目视微调。
- 色板：22 关 `palette:"artkal-s"` + `paletteCodes`（字符 1..C 连续）；`L00133/L00135/L00144` demo 色板关**不写** `palette` 字段、pattern 用实际 demo 索引字符（`L00121` 先例）。
- **偏差裁定（T-Fix-05，2026-12-18）**：实际执行管线 = Figma AI `generate_image`（gpt-image-2.5-flare）三槽光栅抽卡 + REST 导出 + `figma-to-bead.py` 重量化（用户 2026-12-18 拍板模型锁定，见 `memory/MEMORY.md`「拼豆 Stage D Figma 三槽抽卡模型锁定」+ `GACHA-WORKFLOW.md`）；纯矢量 `generate_vector_illustration` 仅产出 D1/D2 早期草稿（非终版）。四断言 A1–A4 与写盘收口契约不变，终版证据链 = `candidates/<uid>-final.stats.json`（T-Fix-02）。
- **偏差裁定（T-Fix-04，用户 2026-12-18 拍板追认）**：`L00133/L00135/L00144` 已转 `palette:"artkal-s"` + `paletteCodes`（6/7/8 色），方向 = 色板统一，**追认**本条「demo 色板不写 palette」对这三关不再适用；demo 色板先例仅存 `L00121`。

### 3.4 preflight 四断言（每候选硬验，任一不过 ⇒ 判废重出/画布精修）

- A1 `pattern` 8邻独豆数 = 0；
- A2 最大色频 `m ≤ floor(N/2)`（设计线 ≤0.45N）；
- A3 `derangeCell(flat,'full')` 成功 ⇒ `M=N`、`F=0`、K-222 色数守恒；
- A4 `misplaced` 8邻独豆 = 0（Stage C 修复管线兜底；仍卡住 ⇒ 候选判废）。

### 3.5 写盘后收口契约（每批拍板执行时）

- `beads-bot --patch` 重定价全部 `cleared=true/blockers=[]`；门禁⑥ DI 全池唯一；门禁⑫ 章内跃迁 ≤2.0×（边界关挑候选控 `t2`）；门禁⑧/⑪ 无新增硬红。
- `pnpm run levels:sync` + `pnpm run framework:sync`；`difficulty`/`powerups-account` 夹具按新真源重录（同 Stage C 口径）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `production/specs/beads-stage-d-regen/{spec,tasks,checklist}.md`
- `games/beads/design/art/proposals/levels-struct-regen-20261218/**`（候选/断言结果/contact-sheet/画板链接账）

### 允许修改
- `games/beads/design/levels/singles/*.json`（**仅 §3.1 的 25 关**）
- `games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`（仅经 sync 脚本再生）
- `games/beads/design/levels/review/face-review.json`
- `games/beads/tests/difficulty.test.ts`、`games/beads/tests/powerups-account.test.ts`（仅夹具数值重录）
- `games/beads/tests/level-flow-quality.test.ts`、`games/beads/tests/menu-thumb-primitives.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`、`memory/*`（T-Fix-01 补正：仅限随 25 关数据漂移的最小联动——金样重抓 + K-051 视觉变更登记 + 夹具重锚，⛔ 不得借道改断言本体或 src）
- `production/TASKS.md`、`production/TASKS-DETAIL.md`（台账回填）
- `ctx/*`（钩子自动生成）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）；⛔ 伪造编辑器产物
- ⛔ `packages/framework/src/core/**`（L2）、`games/beads/src` 玩法代码（本单纯数据）
- ⛔ `systems-index.md §3` 冻结常量、`prompt-tier-spec.md`、`artkal-s.json`、`palette.json`、`figma-to-bead.py` 等工具正本（需改工具 = 停下开例外单）
- ⛔ §3.1 之外 182 关 singles；`games/breakout/**`
- ⛔ 未经用户逐批拍板覆盖 `singles/*.json`（skill 安全铁律）

## 5. Out of Scope（明确不做）

- ❌ 其余 182 关（含 Stage B/C 已收口关）的任何改动
- ❌ 定价公式、档位系数、门禁阈值调整
- ❌ 珠面纹理/装扮馆接线（`wxgame-bead-surface` 域）
- ❌ 运行时/渲染/UI 代码改动；音频/美术圣经
- ❌ Token Plan 生图（本单管线 = Figma；Token Plan 仅留作例外回退，须用户另行批准）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（逐批）
- **WHEN** 某批 5 关按 §3.2 Prompt 生矢量图并经 `figma-to-bead.py` 出豆，四断言 A1–A4 全过且目视造型可辨
- **THEN** 候选 + 断言读数归档 `levels-struct-regen-20261218/candidates/`，contact-sheet 可离线打开筛选；用户拍板后写盘，bot `cleared=true/blockers=[]`，`levels:check` 无新增硬红

### Scenario: 边界 / 卡线
- **WHEN** 候选 share 落在 0.44–0.50 或 N 距档界 <0.2（K-227）
- **THEN** share>0.45 记 WARN 并优先重出；卡边关只准拆色不准补珠凑色；`m=floor(N/2)` 恰线候选须 A3 实测通过才收

### Scenario: 异常 / 不兼容
- **WHEN** Figma API 失败、矢量图出透明/渐变件、碎簇贪心不可收敛、或 A1–A4 连续 2 次重出仍不过
- **THEN** 该关挂 `blocked` 记录原因于 checklist，⛔ 不得放宽断言或跳过写盘；全批收口时向用户申报例外（转 Token Plan 或换主题需拍板）

### Scenario: 全量收口
- **WHEN** 25 关全部拍板写盘完成
- **THEN** 全库扫描 ①正位独豆=0、①错豆独豆=0、③非全错豆=0；`pnpm run verify` 27/27 PASS；`face-review.json` 25 关 `refined`；台账/文档回填；commit + push 取证

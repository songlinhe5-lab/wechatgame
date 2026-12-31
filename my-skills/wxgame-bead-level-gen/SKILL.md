---
name: wxgame-bead-level-gen
description: 拼豆关卡从主题选材、提示词撰写、生图（Token Plan 或 Figma 矢量）到量化出豆与去碎点精修的完整双管线执行技能。触发：用 token plan 生成珠面、用 figma 生成珠面、生成拼豆关卡、做一组豆面、新大关生豆。
---

# 拼豆关卡双管线制作流程（Token Plan & Figma）

本 skill 将「选主题 → 写提示词 → 生图 → 出豆量化 → 精修验收」固化为两条可随时切换的执行管线。当用户指定**用哪套管线**、**生成哪些主题/小关珠面**时，按本 skill 端到端执行。

## 0. 开工路由与真源

| 项 | 内容 |
|---|---|
| **选材与提示词正本** | `games/beads/design/levels/prompt-tier-spec.md`（§0 选材规范、§1 四档矩阵、§2–§4 提示词模板与自检） |
| **品牌色板直出** | `games/beads/design/art/specs/artkal-s.json`（210 色，默认剔除对 `#000000` $\Delta E < 20$ 的近黑珠；关卡写 `palette: "artkal-s"` + `paletteCodes`） |
| **16 色回落板** | `games/beads/design/levels/palette.json`（仅 `--palette 16` 兼容回落时用） |
| **量化体检脚本** | `games/beads/design/ai-workflows/level-art-preflight.py`（`cellmode=mode` + `notrim=1`） |
| **管线 A（Token Plan）** | `games/beads/design/ai-workflows/dashscope-generate.py --profile token-plan`（`qwen-image-3.0-pro`）+ `production/qa/token-plan-usage-ledger.md` |
| **管线 B（Figma）** | `games/beads/design/ai-workflows/figma-bead-pipeline.md` + `games/beads/design/ai-workflows/figma-to-bead.py` |
| **安全铁律** | 未经用户明确确认覆写，**禁止直接覆盖** `games/beads/design/levels/singles/*.json`；先出对比预览或归档备选集 |

**路线选择**：
- 用户说 **「用 Token Plan 生成…」** → 走 **阶段 1 → 阶段 2 → 阶段 3A → 阶段 4**
- 用户说 **「用 Figma 生成…」** → 走 **阶段 1 → 阶段 2 → 阶段 3B → 阶段 4**
- 用户未指定时，向用户确认走 Figma（矢量可逐颗微调、零 Token 消耗）还是 Token Plan（云端 `2048×2048` 出图）。

---

## 阶段 1：主题选材与小关内容规划（双管线共用）

开工前先按 `prompt-tier-spec.md` §0 过选材关，避免源头结构就容易碎裂：
1. **主题筛选**：优先「清晰大剪影 + 自然分区色块 + 高饱和对比色」题材；透明/发光/烟雾/散点题材必须先转译为**实心不透明几何色块**；细长/多悬空分叉物体必须加**自然伴随物紧贴增密**。
2. **小关梯度分配（以 9 关一章为例）**：
   - **T0 简单（`base 20–26` · `4–5 色` · `N 140–240`）**：1–2 个大块厚实主体（单块占 `15%–38%`）。
   - **T1 中等（`base 26–32` · `6–8 色` · `N 250–380`）**：主物 + 切半/配角自然紧贴。
   - **T2 难（`base 32–38` · `9–12 色` · `N 400–560`）**：3–5 个多部件由粗枝或底座连成单一整体。
   - **T3 Boss（`base 38–44` · `13–16 色` · `N 600–850` · `boardFill ≥ 0.44`）**：容器/底座满溢群像。
3. **同章轮廓错峰**：相邻小关避开相似外轮廓（禁止连出多个换色圆饼）。
4. **装裱收集视角核验**：按 `prompt-tier-spec.md §0.3` 检视 1:1 橡木相框饱满度（`AR ∈ [0.85, 1.25]`、外缘厚实）、内部深色重心锚点（防四款浅色静底垫+玻璃反光发飘）、无珠缝烫平态内部色距（`RGB dist ≥ 38`）及 3×3 整章策展协调度。

---

## 阶段 2：提示词撰写与自检（双管线共用）

每条 Prompt 必须通过 `prompt-tier-spec.md` §4 自检清单：
1. **只写可见实体结构，禁氛围词**（禁「梦幻、治愈、高级感、柔光、质感」）。
2. **写死拓扑贴合**：明确哪几个部件边缘直接相接成单一 4 连通整体（无白缝、无悬浮零件）。
3. **写死特征数量与厚度**：籽粒、斑点、条纹、花瓣写明数量与 `≥3` 格厚实块面（如「3 颗大粒深棕瓜籽」）。
4. **部位绑定 HEX + 占比**：对照 `palette.json`，T0–T1 避开 3 组近色对（`ΔE < 28`），主体最暗只用 `#33333D` 或 `#6B3E1E`。
5. **纯黑 `#000000` mask + 留白**：结尾固定锁死「整组收在画面中央 `76%×74%` 范围内，四边各留 `≥12%` 纯黑 `#000000` 背景，不触边缘」。

---

## 阶段 3A：Token Plan 管线（云端生图 → 抠图 → 量化入关）

1. **云端生图**：调用 `dashscope-generate.py --profile token-plan`（`qwen-image-3.0-pro`，`2048*2048`），记录调用台账到 `production/qa/token-plan-usage-ledger.md`。
2. **本地抠图与体检**：用 `level-art-preflight.py` 做 `#000000` mask floodfill 抠透明，按 `cellmode=mode` + `notrim=1` 量化并检查 `N / C / C_eff / adj / isl / comps=1 / AR / circularBadgeRisk`。
3. **重绘或局部修豆**：若 `isl` 超标或轮廓偏薄，优先收紧 Prompt 重出；零星边缘飞豆用精修脚本同化到 4 邻域主色（保留必要点缀）。

---

## 阶段 3B：Figma 管线（矢量草图 → 自动转豆去碎点 → 画布精修）

1. **准备画布与色板**：在目标 Figma 文件（`use_figma` 先读 `figma-use` + `figma-generate-design` 技能）建草图 Page，并放置 Artkal S 210 色板 / 16 色生产色板。
2. **生成矢量草图**：调用 `generate_vector_illustration` 按阶段 2 Prompt 逐关生成矢量图，再用 `get_screenshot` 导出 PNG。
3. **自动对齐、出豆与去碎点**：运行 `games/beads/design/ai-workflows/figma-to-bead.py`（支持单图或 `--batch`）：
   - 自动识别 `#000000` mask → 按 `--target-n` 等比对齐 → `mode + notrim=1` 采样 → 保留最大 4 连通主体 → 将边缘/非特征 `≤2` 颗碎点同化到 4 邻域多数主色（`--keep-chars` 保护瓜籽/草莓籽/小花等点缀）。
4. **回写 Figma 可编辑画板**：用 `use_figma` 将豆面写回 `512×512` `BeadGrid`（每颗豆子为独立圆角矩形 `bead_<r>_<c>_<#HEX>`），`get_screenshot` 验收无重叠裁切后供人工点选微调。

---

## 阶段 4：质量验收与产物交付

1. **量化门禁核验**：
   - `fgComponents == 1`（单连通无浮豆）
   - `islandRatio`：T0–T1 `≤ 2.0%`，T2–T3 `≤ 5.0%`（目标尽量 `≤ 1.6%`）
   - `colorAdjacency`：T0–T1 `≥ 78%`，T2 `≥ 75%`，T3 `≥ 72%`
   - `N / C / AR` 全部落在 `prompt-tier-spec.md` §1 对应档位区间内。
2. **视觉并排验收**：输出预览拼图（含逐关 `N / C / 邻接 / 碎点`）并通过 `read_file` 目视确认造型清晰可辨；同时用 `node tools/scripts/level-face-review.mjs` 复核「装裱烫豆详情尺 + 3×3 墙缩略尺 + 四款桌垫底色」下的成品观感。
3. **交付落位**：
   - 先交付预览报告 / 备选归档（或 Figma 画布节点链接）；
   - 经用户明确拍板后，再写入 `games/beads/design/levels/singles/*.json` 并按协作纪律 `commit + push`。

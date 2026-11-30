# Figma 矢量草图 → 豆面量化与精修标准流程

> 适用于在 Figma 内直接用 AI 生成扁平矢量草图，自动对齐目标珠数 `N`、去除抗锯齿碎点，并回写为可逐颗编辑的 Figma 豆面画板（已在 A07 九关验证：平均邻接率 `85.4%`、平均碎点率 `0.39%`）。

---

## 流程总览（5 步闭环）

```
1. Figma 矢量生图 (prompt-tier-spec v2 + #000000 mask)
        ↓
2. 截图导出 (get_screenshot)
        ↓
3. 自动出豆与去碎点 (figma-to-bead.py: N对齐 + mode众数 + 单连通 + 碎点同化)
        ↓
4. 回写 Figma 可编辑豆面画板 (use_figma 生成 bead_r_c_#HEX 节点，手工微调)
        ↓
5. 体检验收与双版本留档 (level-art-preflight.py → 入关或保留备选方案)
```

---

## Step 0：主题选材与小关规划（先过选材关再写 Prompt）

- 开新大关或挑小关前，先按 [`prompt-tier-spec.md`](../levels/prompt-tier-spec.md) §0 执行选材自检：
  - **大关主题**：优先高色块友好题材；透明/发光/烟雾/细长悬空题材必须先结构化转译为实心贴合色块。
  - **9 个小关分配**：按 `T0 (1–2 大块)` → `T1 (主物+切半/配角)` → `T2 (多部件紧凑组合)` → `T3 Boss (容器/底座满溢群像)` 梯度选材，且相邻关错开外轮廓。

## Step 1：在 Figma 生成矢量草图

- 选中草图页（如 `豆面草图 · A07 范式`），调用 `generate_vector_illustration`。
- Prompt 严格套用 [`prompt-tier-spec.md`](../levels/prompt-tier-spec.md) §4 及「提示词撰写自检清单」：
  - 只写可见实体结构、**直接相接拓扑**与**特征数量/厚度**（如「3 颗大粒瓜籽」「≥3 格厚条纹」），不写氛围词；
  - 平涂矢量插画风格，**无描边、无渐变、无柔光阴影、无高光条**；
  - 背景纯黑 `#000000`（中央 `76%×74%` 留白），主体最暗色用 `#33333D` / `#6B3E1E`。
- 同画布放置 **Artkal S 硬豆 210 色板 / 16 色生产色板** 作为吸管参考。

## Step 2–3：自动对齐 `N`、众数采样与去碎点

使用 [`figma-to-bead.py`](./figma-to-bead.py) 执行量化与精修：

```bash
# 单关转换（示例：L00069 草莓，T0，22x22，4色，目标N=195，保留黄籽 '2'）
python3 games/beads/design/ai-workflows/figma-to-bead.py \
  path/to/figma_export.png \
  --tier 0 --base 22 --colors 4 --target-n 195 --keep-chars 2 \
  --out-json out/L00069.json --out-preview out/L00069.png

# 批量转换（传入 manifest.json）
python3 games/beads/design/ai-workflows/figma-to-bead.py \
  --batch manifest.json --out-dir out_dir/
```

脚本内部依次执行：
1. **抠图**：识别 `#000000` mask（或透明底）得到纯前景 RGBA；
2. **`N` 对齐**：若初始珠数偏小，按 $\sqrt{N_{\text{目标}} / N_{\text{现值}}}$ 等比缩放前景并保持画布安全留白；
3. **众数采样**：调用 `level-art-preflight.py` 的 `quantize_mode_grid(..., trim=False)`（`cellmode=mode` + `notrim=1`），消除缩放插值混色；
4. **单连通与碎点同化**：保留最大 4 连通前景主体，将边缘/非特征 `≤2` 颗孤立碎点同化到 4 邻域多数主色，同时通过 `--keep-chars` 保留最多 3 处内部特征点缀（如瓜籽、草莓籽、小花）。

## Step 4：回写 Figma 画布做可编辑终修

- 通过 `use_figma` 在目标 Frame（如 `512×512` `BeadGrid`）内批量创建圆角矩形豆子 `bead_<r>_<c>_<#HEX>`。
- 美术/策划可在 Figma 画布内直接**点选单颗豆子改色**、**删豆**或**补豆**，再用 `get_screenshot` 验收效果。

## Step 5：双版本留档与参考产物

- 现行生产关卡位于 `games/beads/design/levels/singles/*.json`。
- 若需保留 Figma 备选方案做对照或后续切换，可归档至 `games/beads/design/levels/figma-a07-alt/patterns.json`（示例见 [`figma-a07-alt/patterns.json`](../levels/figma-a07-alt/patterns.json)）。

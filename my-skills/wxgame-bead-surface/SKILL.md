---
name: wxgame-bead-surface
description: 珠面持续设计双轨工作流（Studio 参数化光照生成 + AI 生图转 128×128 RGBA tint 掩码），并给出装扮馆与运行时纹理接线清单。当用户需要设计新珠面材质、生成珠面纹理、或将新珠面接入装扮馆时使用。
---

# wxgame-bead-surface — 珠面持续设计双轨工作流

> 所有珠面最终统一落为 **128×128 RGBA tint 掩码双档**（`holed` + `holeless`），运行时走 `tint 臂` 单条 `blit` 绘制，**禁止新增纯程序化矢量珠面**。

## 1. 工具入口

脚本正本：`games/beads/design/ai-workflows/bead-surface-gen.py`（仅依赖 `numpy` / `PIL`）。

### 轨道 A · Studio 参数化设计（零网络、零 Token、即时迭代）

适合磨砂、果冻、珠光、棱面、木纹等可控物理光照质感：

```bash
python3 games/beads/design/ai-workflows/bead-surface-gen.py \
  --mode studio --style <styleId> --variant <jelly-v1|jelly-v2|jelly-v3|pearl-v1|pearl-v2|pearl-v3|matte-v1|matte-v2|matte-v3>

# 批量生成全部 3 材质 × 3 样式 × 有孔/无孔（18 张掩码 + 双行对照预览）
python3 games/beads/design/ai-workflows/bead-surface-gen.py --mode batch-all
```

### 轨道 B · AI 生图设计（Token Plan `qwen-image-3.0-pro` + 通道提取）

适合复杂天然材质（琥珀、裂纹釉、琉璃、大理石纹等）：

```bash
# 调用阿里云 Token Plan 生图并自动裁剪提取 R/G/B 通道
python3 games/beads/design/ai-workflows/bead-surface-gen.py \
  --mode ai --style <styleId> --prompt "<材质描述>" --seed 42

# 或从已有原画图直接提取掩码
python3 games/beads/design/ai-workflows/bead-surface-gen.py \
  --mode ai --style <styleId> --src <raw.png>
```

> ⚠ 调用 `dashscope-generate.py` 的云端生图步骤后，须按惯例将本次 Token Plan 用量追加记入 `production/qa/token-plan-usage-ledger.md`。

## 2. 产物规范与预览验收

产物默认落入 `games/beads/design/art/final/assets/beads/tint-masks/`（造型与经典四棱亮面一致：`holed` = 26dp 圆角 8dp + ⌀12dp 真透孔，`holeless` = 24dp 圆角 7dp 实心）：
- `bead-<style>-holed-tint-128-mask.png`（有孔：`R=d 暗系数, G=l 亮系数, B=shape(孔区0), A=255`）
- `bead-<style>-holeless-tint-128-mask.png`（无孔：`B` 通道实心无孔，表面材质与有孔版完全同源）
- `preview-<style>.png`（红/黄/蓝/绿四色 `out = base·d + (1−base)·l` 双行对照预览图，上行有孔、下行无孔）

## 3. 接入工程与装扮馆清单

1. **导入纹理与 `.meta`（铁律 L1）**：在 Cocos 编辑器将 `holed` / `holeless` 两张 PNG 拖入 `games/beads/cocos/assets/textures/` 生成 `.meta`（⛔ 禁止手工伪造 `.meta`）。
2. **注册 ID 与价目**：
   - `games/beads/src/config/tuning/bead-style.ts`：追加 `<ID>_STYLE_ID`、`BEAD_STYLE_LABELS` 中文名、`BEAD_STYLE_PRICES_COINS` 解锁豆子价；
   - `games/beads/src/config/bead-styles/registry.ts`：将新 ID 加入 `STYLE_IDS`；
   - `games/beads/src/view/bead-tint-mask.ts`：将新 ID 加入 `MASK_ID_TABLE` / `MASK_TILE_ID_TABLE` 预建白名单。
3. **同步镜像与验证**：运行 `node tools/scripts/sync-framework-to-cocos.mjs`、`tsc --noEmit` 与相关单测。

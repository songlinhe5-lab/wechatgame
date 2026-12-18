# WXG-T-1327 · Stage D 25 关重绘生珠面（Figma 矢量管线）

- **交接包**：`production/specs/beads-stage-d-regen/`
- **Base Commit**：`2cc324bcf6361f2576c232db5d554314af1160d8`
- **Figma 文件**：`PBIK3RbfGlfzFsAnd97ZsP`（页 `821:71` AI拼豆图库 · Stage D 区）
- **预审四断言**：`stage-d-assert.mjs`（A1 pattern 8邻独豆=0 / A2 `maxShare≤0.45` 且 `m≤⌊N/2⌋` / A3 `derangeCell full` M=N F=0 / A4 misplaced 独豆=0）
- **临时导出**：`temp/beads-stage-d-1327/`（gitignore）

## 批次进度

| 批 | 状态 | 备注 |
|---|---|---|
| T0 | ✅ 完成 | HEAD `5ddcdbc8`、工作树净、`level-face-review` 基线 207/33 warn |
| T1 D1 | ✅ 完成 | 定稿 `D1-lock.json`（22/24 用 v2） |
| T2 D2 | ✅ 完成 | 定稿 `D2-lock.json`（64→v3） |
| T3–T5 | 待开工 | D3 正位独豆五关 |
| T6–T8 | 待拍板后 | ⛔ 未拍板不写 `singles` |
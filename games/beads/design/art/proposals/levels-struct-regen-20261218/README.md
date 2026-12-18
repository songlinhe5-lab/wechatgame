# WXG-T-1327 · Stage D 25 关重绘生珠面（Figma AI 管线 · Flare 光栅抽卡 + 重量化）

- **交接包**：`production/specs/beads-stage-d-regen/`
- **Base Commit**：`2cc324bcf6361f2576c232db5d554314af1160d8`
- **Figma 文件**：`PBIK3RbfGlfzFsAnd97ZsP`（页 `821:71` AI拼豆图库 · Stage D 区）
- **预审四断言**：`stage-d-assert.mjs`（A1 pattern 8邻独豆=0 / A2 `maxShare≤0.45` 且 `m≤⌊N/2⌋` / A3 `derangeCell full` M=N F=0 / A4 misplaced 独豆=0）
- **临时导出**：`temp/beads-stage-d-1327/`（gitignore）
- **管线实录（T-Fix-05 口径修正）**：实际执行 = **Figma AI `generate_image`（gpt-image-2.5-flare）三槽光栅抽卡** → 用户拍板 `gacha-selection.json` → REST 导出 PNG → `figma-to-bead.py` **重量化** → `enrich-stats.mjs` / `stage-d-assert.mjs`（详见 `GACHA-WORKFLOW.md`）。spec §3.3 原契约的纯矢量 `generate_vector_illustration` 仅用于 D1/D2 早期草稿（`*-v*.stats.json`，非终版）；终版证据链 = `candidates/<uid>-final.stats.json`（写盘现值重算，T-Fix-02）。

## 批次进度

| 批 | 状态 | 备注 |
|---|---|---|
| T0 | ✅ 完成 | HEAD `5ddcdbc8`、工作树净、`level-face-review` 基线 207/33 warn |
| T1 D1 | ✅ 完成 | 定稿 `D1-lock.json`（stats 已指 final 终版；矢量草稿留档非终版） |
| T2 D2 | ✅ 完成 | 定稿 `D2-lock.json`（同上） |
| T3 D3 | ✅ 完成 | Flare 抽卡拍板 + 写盘；定稿 `D3-lock.json` |
| T4 D4 | ✅ 完成 | 同上，`D4-lock.json` |
| T5 D5 | ✅ 完成 | 同上，`D5-lock.json`；demo 色板三关转码偏差待拍板（T-Fix-04） |
| T6 | ✅ 完成 | 用户经抽卡预审页拍板 25/25（`gacha-selection.json`） |
| T7 | ✅ 完成 | 25 关写盘 + `beads-bot --patch` + sync + 夹具重录（commit `10a02ed92`） |
| T8 | 进行中 | 终验 `pnpm run verify` + 台账回填（Review Fix Queue 收口后） |
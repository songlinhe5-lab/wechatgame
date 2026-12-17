# Checklist: 25 关非全错豆重新生图配色预审（Figma AI · Stage A）

> 关联：`production/specs/beads-level-full-derange/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1326`（v2 修订）

## 1. 契约与白名单
- [ ] 只新增提案目录 `levels-full-derange-regen-20261217/**` 与 `temp/beads-full-derange-1326/**`；仅改本交接包与台账
- [ ] `games/beads/design/levels/singles/*.json` 零改动；`chapters/manifest/face-review/levels-data/测试/金样/工具/源码` 全部零改动
- [ ] 25 关 Prompt 均含：题材不变、纯黑 `#000000` 背景与 76%×74% 留白、平涂无描边/无渐变/无高光、单色 15%–35%（主色≤35%）、C 色 HEX/色码、`prompt-tier-spec §4` 自检
- [ ] 配色未引入新色板文件，保持该关当前色板体系与 C；T0/T1 近色对 ΔE≥28、全档≥22
- [ ] 25 关各有 1 份锁定候选 PNG + 豆面预览 PNG + `.stats.json`，stats 数值来自真实量化与 `pattern-legibility`（非手填）
- [ ] 候选逐关满足：`C` 与清单一致、`N` 在档位区间、`parts===1`、`soloPattern===0`、`maxShare≤45%`、legibility fails 不高于旧基线
- [ ] 不达标候选已回炉/递增版本；失败 ≥3 轮或不可解关已标 `待用户决断` 并写明原因
- [ ] 未用 Token Plan、未触碰 `.scene/.prefab/.meta`、未使用 `Math.random()`
- [ ] **拍板门**：Stage A 完成后已停下；未改 `singles`、未跑 bot/levels:sync、未启动 Stage B

## 2. 工程红线（L1–L5）
- [ ] L1：未编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：未改 `packages/framework/src/core/**` 与 `games/beads/src/**`
- [ ] L4：脚本/数据未用 `Math.random()`；确定性量化
- [ ] L5：未改渲染/UI 状态代码；未改冻结常量/门限

## 3. 自动化门禁与自检
- [ ] 逐批 stats 不变量脚本检查通过（25/25 均有记录）
- [ ] `pnpm run check:tasks` 通过
- [ ] `pnpm run check:links` 通过
- [ ] `pnpm run verify` 27/27 PASS（无 SKIP/FAIL 未说明）
- [ ] `git status --short` 仅白名单文件；无未追踪废稿落入 `singles/`、`tools/`、`src/`

## 4. 视觉 / 预览产物
- [ ] `contact-sheet.html` 自包含离线可开，覆盖 25 关原图 vs 新候选 + 豆面预览 + 主色占比前后对比 + 状态徽章
- [ ] 目视复核：25 关主题仍可辨认、色块厚实连续、构图无明显噪声/孤立杂点；不达标者已重出
- [ ] `README.md` 顶部含 25 关达标统计、待决断清单、候选索引与「待用户拍板」栏
- [ ] 未手改/伪造任何生成图、stats、legibility 判读

## 5. 收尾闭环（Stage A，等待拍板）
- [ ] 本交接包 `tasks.md` 已勾选完成项，`checklist.md` 已回填
- [ ] `production/TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1326` 进度（仍为规划/预审阶段，不改业务状态）
- [ ] 输出工具调用清单 + 交付卡（contact-sheet 路径、达标/待决断清单）
- [ ] 明确提示用户「请拍板新图；确认后才开 Stage B 写盘/全错豆/bot/门禁/金样」，并等待用户指令
